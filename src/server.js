import { existsSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AccountService } from './application/account-service.js';
import { AuthFacade } from './application/auth-facade.js';
import { LoanService } from './application/loan-service.js';
import { connectMongo } from './data/mongo-account-repository.js';
import { SqliteRepository } from './data/sqlite-repository.js';
import {
  AccountEvents,
  auditLogObserver,
  sessionRevocationObserver,
  userDirectorySyncObserver,
} from './domain/account-events.js';
import { LoanEvents, notificationObserver } from './domain/loan-events.js';
import { createInventoryModule } from './inventory/cqrs/index.js';
import { buildAuthChain } from './presentation/auth-middleware.js';
import { createHttpHandler } from './presentation/http.js';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

if (!process.env.MONGODB_URI) {
  console.error('Thiếu biến môi trường MONGODB_URI (xem .env.example).');
  process.exit(1);
}

const filename = process.env.EQUIPMENT_DB_PATH
  ? resolve(process.env.EQUIPMENT_DB_PATH)
  : fileURLToPath(new URL('../data/equipment.sqlite', import.meta.url));

mkdirSync(dirname(filename), { recursive: true });
const repository = new SqliteRepository(filename);
const events = new LoanEvents();
events.subscribe(notificationObserver(repository));
const loanService = new LoanService(repository, events);
const inventoryModule = createInventoryModule(repository);

// --- Tài khoản & phiên: MongoDB ---
const mongo = await connectMongo(process.env.MONGODB_URI, process.env.MONGODB_DB ?? 'kho_thiet_bi');
const accountEvents = new AccountEvents();
accountEvents.subscribe(sessionRevocationObserver(mongo.sessions));
accountEvents.subscribe(userDirectorySyncObserver(repository));
accountEvents.subscribe(auditLogObserver(mongo.audit));

const accounts = new AccountService(mongo.accounts, accountEvents);
if (await accounts.seedDemo()) console.log('Đã tạo tài khoản demo trên MongoDB.');
for (const account of await mongo.accounts.search('')) repository.upsertUser(account);

const facade = new AuthFacade(mongo.accounts, mongo.sessions, {
  ttlMinutes: Number(process.env.SESSION_TTL_MINUTES ?? 30),
});
const auth = { facade, accounts, chain: buildAuthChain(facade, mongo.sessions) };

const reminderIntervalMs = Number(process.env.REMINDER_INTERVAL_MS ?? 60_000);
const stopReminders = loanService.reminders.startScheduler(reminderIntervalMs);

const server = createServer(createHttpHandler(loanService, auth, inventoryModule));
server.listen(Number(process.env.PORT ?? 4173), '127.0.0.1', () => {
  console.log(`Kho Thiết Bị · http://127.0.0.1:${server.address().port}`);
});

function stop() {
  stopReminders();
  server.close(async () => {
    repository.close();
    await mongo.client.close();
  });
}

process.once('SIGINT', stop);
process.once('SIGTERM', stop);
