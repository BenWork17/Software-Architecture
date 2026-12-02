import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { AccountService } from './application/account-service.js';
import { AuthFacade } from './application/auth-facade.js';
import { LoanService } from './application/loan-service.js';
import { connectMongo } from './data/mongo-account-repository.js';
import {
  AccountEvents,
  auditLogObserver,
  sessionRevocationObserver,
  userDirectorySyncObserver,
} from './domain/account-events.js';
import { LoanEvents, NotificationObserver } from './domain/loan-events.js';
import { createInventoryModule } from './inventory/cqrs/index.js';
import { buildAuthChain } from './presentation/auth-middleware.js';
import { createHttpHandler } from './presentation/http.js';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

if (!process.env.MONGODB_URI) {
  console.error('Thiếu biến môi trường MONGODB_URI (xem .env.example).');
  process.exit(1);
}

// --- Kết nối MongoDB thống nhất cho Tài khoản (Minh), Kho / Danh mục / Bảo trì (Nam) và Mượn trả / Báo cáo (Chương, Bảo, Vũ) ---
const mongo = await connectMongo(process.env.MONGODB_URI, process.env.MONGODB_DB ?? 'kho_thiet_bi');

const accountEvents = new AccountEvents();
accountEvents.subscribe(sessionRevocationObserver(mongo.sessions));
accountEvents.subscribe(userDirectorySyncObserver(mongo.loans));
accountEvents.subscribe(auditLogObserver(mongo.audit));

const accounts = new AccountService(mongo.accounts, accountEvents);
if (await accounts.seedDemo()) console.log('Đã tạo tài khoản demo trên MongoDB.');
if (await mongo.loans.seedDemo()) console.log('Đã tạo dữ liệu thiết bị và phiếu mẫu trên MongoDB.');

const loanEvents = new LoanEvents();
loanEvents.subscribe(new NotificationObserver(mongo.loans));

const facade = new AuthFacade(mongo.accounts, mongo.sessions, {
  ttlMinutes: Number(process.env.SESSION_TTL_MINUTES ?? 30),
});
const auth = { facade, accounts, chain: buildAuthChain(facade, mongo.sessions) };
const loanService = new LoanService(mongo.loans, loanEvents);
const inventoryModule = createInventoryModule(mongo.loans);
const reminderIntervalMs = Number(process.env.REMINDER_INTERVAL_MS ?? 60_000);
const stopReminders = loanService.reminders.startScheduler(reminderIntervalMs);

const server = createServer(createHttpHandler(loanService, auth, inventoryModule));
server.listen(Number(process.env.PORT ?? 4173), '127.0.0.1', () => {
  console.log(`Kho Thiết Bị (MongoDB) · http://127.0.0.1:${server.address().port}`);
});

function stop() {
  stopReminders();
  server.close(async () => {
    await mongo.client.close();
  });
}

process.once('SIGINT', stop);
process.once('SIGTERM', stop);
