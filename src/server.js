import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LoanService } from './application/loan-service.js';
import { SqliteRepository } from './data/sqlite-repository.js';
import { LoanEvents, notificationObserver } from './domain/loan-events.js';
import { createHttpHandler } from './presentation/http.js';

const filename = process.env.EQUIPMENT_DB_PATH
  ? resolve(process.env.EQUIPMENT_DB_PATH)
  : fileURLToPath(new URL('../data/equipment.sqlite', import.meta.url));

mkdirSync(dirname(filename), { recursive: true });
const repository = new SqliteRepository(filename);
const events = new LoanEvents();
events.subscribe(notificationObserver(repository));

const service = new LoanService(repository, events);
const reminderIntervalMs = Number(process.env.REMINDER_INTERVAL_MS ?? 60_000);
const stopReminders = service.reminders.startScheduler(reminderIntervalMs);

const server = createServer(createHttpHandler(service));
server.listen(Number(process.env.PORT ?? 4173), '127.0.0.1', () => {
  console.log(`Kho Thiết Bị · http://127.0.0.1:${server.address().port}`);
});

function stop() {
  stopReminders();
  server.close(() => repository.close());
}

process.once('SIGINT', stop);
process.once('SIGTERM', stop);
