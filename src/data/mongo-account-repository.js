// Pattern Repository: tách thao tác MongoDB khỏi nghiệp vụ tài khoản.
// Tầng nghiệp vụ chỉ biết interface (findById, findByUsername, search, save, ...),
// không biết đến collection hay câu truy vấn Mongo.
import { MongoClient } from 'mongodb';
import { Account } from '../domain/account.js';
import { AppError } from '../domain/errors.js';
import { MongoLoanRepository } from './mongo-loan-repository.js';

function toAccount(doc) {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return new Account({ id: _id, ...rest });
}

function toDocument(account) {
  return {
    _id: account.id,
    username: account.username,
    name: account.name,
    studentCode: account.studentCode,
    role: account.role,
    passwordHash: account.passwordHash,
    status: account.status,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  };
}

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class MongoAccountRepository {
  #collection;
  constructor(db) { this.#collection = db.collection('accounts'); }

  async init() {
    await this.#collection.createIndex({ username: 1 }, { unique: true });
    const indexes = await this.#collection.indexes();
    const old = indexes.find((i) => i.name === 'studentCode_1' && !i.partialFilterExpression);
    if (old) await this.#collection.dropIndex('studentCode_1');
    // Chỉ ràng buộc duy nhất khi có mã sinh viên (thủ kho / quản trị viên không có mã).
    await this.#collection.createIndex(
      { studentCode: 1 },
      { unique: true, partialFilterExpression: { studentCode: { $type: 'string' } } }
    );
  }

  async findById(id) { return toAccount(await this.#collection.findOne({ _id: id })); }
  async findByUsername(username) {
    return toAccount(await this.#collection.findOne({ username: String(username).toLowerCase() }));
  }

  async search(query = '') {
    const text = String(query).trim();
    const filter = text
      ? { $or: [{ name: { $regex: escapeRegex(text), $options: 'i' } }, { studentCode: { $regex: escapeRegex(text), $options: 'i' } }, { username: { $regex: escapeRegex(text), $options: 'i' } }] }
      : {};
    const docs = await this.#collection.find(filter).sort({ role: 1, name: 1 }).limit(200).toArray();
    return docs.map(toAccount);
  }

  async existsUsernameOrCode(username, studentCode) {
    const or = [{ username }];
    if (studentCode) or.push({ studentCode });
    return Boolean(await this.#collection.findOne({ $or: or }));
  }

  async count() { return this.#collection.countDocuments(); }
  async save(account) {
    try {
      await this.#collection.replaceOne({ _id: account.id }, toDocument(account), { upsert: true });
    } catch (error) {
      if (error.code === 11000) throw new AppError(409, 'Tên đăng nhập hoặc mã sinh viên đã tồn tại.');
      throw error;
    }
    return account;
  }
}

export class MongoSessionRepository {
  #collection;
  constructor(db) { this.#collection = db.collection('sessions'); }

  async init() {
    // TTL index: MongoDB tự xóa phiên khi quá expiresAt.
    await this.#collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    await this.#collection.createIndex({ accountId: 1 });
  }

  async create(session) {
    const { token, ...rest } = session;
    await this.#collection.insertOne({ _id: token, ...rest });
    return session;
  }
  async find(token) {
    const doc = await this.#collection.findOne({ _id: token });
    return doc ? { token: doc._id, accountId: doc.accountId, createdAt: doc.createdAt, expiresAt: doc.expiresAt } : null;
  }
  async touch(token, expiresAt) { await this.#collection.updateOne({ _id: token }, { $set: { expiresAt } }); }
  async delete(token) { await this.#collection.deleteOne({ _id: token }); }
  async deleteByAccount(accountId) { await this.#collection.deleteMany({ accountId }); }
}

export class MongoAuditRepository {
  #collection;
  constructor(db) { this.#collection = db.collection('account_audit'); }
  async add(entry) { await this.#collection.insertOne(entry); }
}

export async function connectMongo(uri, dbName) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  await client.connect();
  const db = client.db(dbName);
  const accounts = new MongoAccountRepository(db);
  const sessions = new MongoSessionRepository(db);
  const loans = new MongoLoanRepository(client, db);
  await accounts.init();
  await sessions.init();
  await loans.init();
  return { client, db, accounts, sessions, audit: new MongoAuditRepository(db), loans };
}
