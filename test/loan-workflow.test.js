import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { SqliteRepository } from '../src/data/sqlite-repository.js';

const demoServer = `
  import { createServer } from 'node:http';
  import { LoanService } from './src/application/loan-service.js';
  import { SqliteRepository } from './src/data/sqlite-repository.js';
  import { LoanEvents, notificationObserver } from './src/domain/loan-events.js';
  import { createHttpHandler } from './src/presentation/http.js';

  const repository = new SqliteRepository(process.env.EQUIPMENT_DB_PATH);
  const events = new LoanEvents();
  events.subscribe(notificationObserver(repository));
  const server = createServer(createHttpHandler(new LoanService(repository, events)));
  server.listen(0, '127.0.0.1', () => process.send(server.address().port));
`;

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'equipment-test-'));
  const path = join(dir, 'equipment.sqlite');
  const servers = [];

  t.after(async () => {
    for (const { child, exit } of servers) {
      if (child.exitCode === null && child.signalCode === null) child.kill();
      await exit;
    }
    for (const suffix of ['', '-wal', '-shm']) rmSync(path + suffix, { force: true });
    rmdirSync(dir);
  });

  return {
    path,
    async start() {
      const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '--input-type=module', '--eval', demoServer], {
        env: { ...process.env, EQUIPMENT_DB_PATH: path },
        stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
      });
      const exit = once(child, 'exit');
      servers.push({ child, exit });
      const [port] = await Promise.race([
        once(child, 'message'),
        exit.then(([code]) => { throw new Error(`Máy chủ kết thúc sớm với mã ${code}.`); }),
      ]);

      return async (route, { role = 'student', payload } = {}) => {
        const response = await fetch(`http://127.0.0.1:${port}/api${route}`, {
          method: payload === undefined ? 'GET' : 'POST',
          headers: { 'X-Demo-Role': role, 'Content-Type': 'application/json' },
          body: payload === undefined ? undefined : JSON.stringify(payload),
        });
        return { status: response.status, data: await response.json() };
      };
    },
  };
}

const item = (equipmentId, quantity = 1) => ({ equipmentId, quantity });
const create = (call, items) => call('/loans', { payload: { purpose: 'Bài thực hành', items } });
const action = (call, id, name, { role = 'staff', note } = {}) =>
  call(`/loans/${id}/actions`, { role, payload: { action: name, note } });
const detail = (call, id, role) => call(`/loans/${id}`, { role });
const stock = async (call, id) => (await call('/dashboard')).data.equipment.find((entry) => entry.id === id).available;

test('Hai lượt duyệt đồng thời tranh chiếc cuối và cả phiếu thất bại được hoàn tác', async (t) => {
  const db = fixture(t);
  const first = await db.start();
  const second = await db.start();

  assert.equal((await action(first, 2, 'return')).status, 200);
  const cameraStock = await stock(first, 'TB-001');
  const [requestA, requestB] = await Promise.all([first, second].map((call) =>
    create(call, [item('TB-001'), item('TB-003')])
  ));
  assert.equal(requestA.status, 201);
  assert.equal(requestB.status, 201);
  assert.equal(await stock(first, 'TB-001'), cameraStock);
  assert.equal(await stock(first, 'TB-003'), 1);

  const attempts = await Promise.all([
    action(first, requestA.data.id, 'approve'),
    action(second, requestB.data.id, 'approve'),
  ]);
  assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 409]);
  const success = attempts.find(({ status }) => status === 200).data;
  const failure = attempts.find(({ status }) => status === 409).data;
  const otherId = success.id === requestA.data.id ? requestB.data.id : requestA.data.id;
  assert.match(failure.message, /TB-003.*còn 0/);
  assert.deepEqual(success.items.filter(({ equipmentId }) => equipmentId === 'TB-003')
    .map(({ unitCode }) => unitCode), ['AUD-001']);
  assert.equal(await stock(first, 'TB-001'), cameraStock - 1);
  assert.equal(await stock(first, 'TB-003'), 0);

  const other = await detail(first, otherId);
  assert.equal(other.data.status, 'pending');
  assert.equal(other.data.items.length, 0);
  assert.deepEqual(other.data.history.map(({ action }) => action), ['request']);
  const approvedCount = (await first('/dashboard')).data.notifications
    .filter(({ type, loanId }) => type === 'approved' && [requestA.data.id, requestB.data.id].includes(loanId)).length;
  assert.equal(approvedCount, 1);
});

test('Luồng nhiều thiết bị, quyền hủy, lịch sử và bàn giao dùng cùng State', async (t) => {
  const call = await fixture(t).start();
  const repeated = await create(call, [item('TB-001'), item('TB-001')]);
  assert.equal(repeated.status, 201);
  assert.equal(repeated.data.lines.length, 1);
  assert.equal(repeated.data.lines[0].quantity, 2);
  assert.equal((await create(call, [item('TB-001', 1.5)])).status, 400);
  assert.equal((await detail(call, 3)).status, 404);

  const cameraStock = await stock(call, 'TB-001');
  const request = await create(call, [item('TB-001', 2), item('TB-004')]);
  assert.equal(request.status, 201);
  const { id } = request.data;
  assert.equal((await action(call, id, 'approve', { role: 'student' })).status, 403);
  assert.equal((await action(call, id, 'reject')).status, 400);
  const approved = await action(call, id, 'approve', { note: 'Đã đối chiếu' });
  assert.equal(approved.status, 200);
  const cameraCodes = approved.data.items.filter(({ equipmentId }) => equipmentId === 'TB-001')
    .map(({ unitCode }) => unitCode);
  assert.equal(new Set(cameraCodes).size, 2);
  assert.equal(approved.data.items.filter(({ equipmentId }) => equipmentId === 'TB-004').length, 1);
  assert.equal((await action(call, id, 'cancel', { role: 'student' })).status, 403);

  const handover = await action(call, id, 'handover');
  assert.equal(handover.status, 200);
  assert.equal(Date.parse(handover.data.dueAt) - Date.parse(handover.data.updatedAt), 3 * 86_400_000);
  assert.equal((await action(call, id, 'cancel')).status, 409);
  assert.equal((await action(call, id, 'return')).status, 200);
  assert.equal(await stock(call, 'TB-001'), cameraStock);

  const { history } = (await detail(call, id)).data;
  assert.deepEqual(history.map(({ fromStatus, toStatus }) => [fromStatus, toStatus]), [
    ['borrowed', 'returned'], ['approved', 'borrowed'], ['pending', 'approved'], [null, 'pending'],
  ]);
  assert.equal(history[2].actorId, 'demo-staff');
  assert.equal(history[2].note, 'Đã đối chiếu');

  const next = (await call('/loans', { payload: { equipmentId: 'TB-004', purpose: 'API cũ' } })).data;
  assert.equal((await action(call, next.id, 'approve')).status, 200);
  assert.equal(await stock(call, 'TB-004'), 3);
  assert.equal((await action(call, next.id, 'cancel', { note: 'Đổi lịch' })).status, 200);
  assert.equal(await stock(call, 'TB-004'), 4);
  assert.equal((await detail(call, next.id)).data.items[0].status, 'released');

  const rejected = (await create(call, [item('TB-001')])).data;
  assert.equal((await action(call, rejected.id, 'reject', { note: 'Lịch sử dụng thay đổi' })).status, 200);
  assert.equal((await detail(call, rejected.id)).data.history[0].note, 'Lịch sử dụng thay đổi');

  const cancelled = (await create(call, [item('TB-004')])).data;
  assert.equal((await action(call, cancelled.id, 'cancel', { role: 'student' })).status, 200);
});

test('Nâng cấp dữ liệu cũ giữ trạng thái, tồn kho và thông báo qua lần mở lại', (t) => {
  const { path } = fixture(t);
  const legacy = new DatabaseSync(path);
  legacy.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL) STRICT;
    CREATE TABLE equipment (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, description TEXT NOT NULL,
      photo TEXT NOT NULL, quantity INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE loans (
      id INTEGER PRIMARY KEY, equipment_id TEXT NOT NULL REFERENCES equipment(id),
      borrower_id TEXT NOT NULL REFERENCES users(id), purpose TEXT NOT NULL, status TEXT NOT NULL,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, due_at TEXT
    ) STRICT;
    CREATE INDEX loans_equipment_status ON loans (equipment_id, status);
    CREATE TABLE notifications (
      id INTEGER PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
      loan_id INTEGER NOT NULL REFERENCES loans(id), type TEXT NOT NULL, title TEXT NOT NULL,
      message TEXT NOT NULL, created_at TEXT NOT NULL, read_at TEXT, UNIQUE (loan_id, type)
    ) STRICT;
    INSERT INTO users VALUES ('demo-student', 'Minh Anh', 'student'), ('demo-staff', 'Thanh Hà', 'staff');
    INSERT INTO equipment VALUES ('TB-001', 'Máy ảnh', 'imaging', '', 'camera', 1);
    INSERT INTO loans VALUES (8, 'TB-001', 'demo-student', 'Camera', 'borrowed',
      '2026-12-01T08:00:00.000Z', '2026-12-01T09:00:00.000Z', '2026-12-04T09:00:00.000Z');
    INSERT INTO notifications VALUES (3, 'demo-student', 8, 'borrowed', 'Đã nhận', 'Camera', '2026-12-01T09:00:00.000Z', NULL);
  `);
  legacy.close();

  for (let attempt = 0; attempt < 2; attempt++) {
    const repository = new SqliteRepository(path);
    try {
      const loan = repository.findLoan(8);
      assert.equal(loan.status, 'borrowed');
      assert.equal(loan.dueAt, '2026-12-04T09:00:00.000Z');
      assert.equal(loan.items[0].unitCode, 'CAM-001');
      assert.equal(repository.findEquipment('TB-001').available, 0);
      assert.equal(repository.listNotifications('demo-student')[0].id, 3);
      assert.deepEqual(repository.listLoanHistory(8).map(({ action }) => action), ['migration', 'request']);
    } finally {
      repository.close();
    }
  }
});
