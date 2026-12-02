import { notificationObserver } from '../domain/loan-events.js';
import { initializeEquipmentUnits } from './legacy-loans.js';

const items = [
  ['TB-001', 'Máy ảnh Sony A6400', 'imaging', 'Máy ảnh không gương lật với ống kính 16–50 mm.', 'camera', 5],
  ['TB-002', 'Gimbal DJI Ronin-SC', 'accessories', 'Gimbal 3 trục cho máy ảnh nhỏ gọn.', 'gimbal', 3],
  ['TB-003', 'Máy ghi âm Zoom H5', 'audio', 'Máy ghi âm cầm tay kèm micro stereo.', 'recorder', 1],
  ['TB-004', 'Ổ cứng SanDisk Extreme', 'storage', 'Ổ SSD di động 1 TB, kết nối USB-C.', 'ssd', 4],
];

export function seedDatabase(database, repository) {
  repository.transaction(() => {
    if (database.prepare('SELECT 1 FROM users LIMIT 1').get()) return;

    const insertUser = database.prepare('INSERT INTO users (id, name, role) VALUES (?, ?, ?)');
    insertUser.run('demo-student', 'Minh Anh', 'student');
    insertUser.run('demo-staff', 'Thanh Hà', 'staff');
    insertUser.run('sample-student', 'Hoàng Nam', 'student');

    const insertEquipment = database.prepare('INSERT INTO equipment VALUES (?, ?, ?, ?, ?, ?)');
    for (const item of items) insertEquipment.run(...item);
    initializeEquipmentUnits(database);

    const date = (daysAgo) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();
    const fixtures = [
      ['TB-001', 'demo-student', 'Quay video bài tập nhóm.', 'borrowed', date(2), date(1), date(-2)],
      ['TB-003', 'demo-student', 'Thu âm phỏng vấn cho bài cuối kỳ.', 'borrowed', date(6), date(4), date(1)],
      ['TB-001', 'sample-student', 'Chụp ảnh sự kiện của khoa.', 'approved', date(1), date(1), null],
      ['TB-002', 'sample-student', 'Quay tư liệu buổi thực hành.', 'borrowed', date(3), date(2), date(-5)],
      ['TB-004', 'demo-student', 'Sao lưu tư liệu bài tập.', 'pending', date(0), date(0), null],
    ];

    for (const [equipmentId, borrowerId, purpose, status, createdAt, updatedAt, dueAt] of fixtures) {
      const id = repository.addLoan({ items: [{ equipmentId, quantity: 1 }], borrowerId, purpose, createdAt });
      repository.addLoanHistory({ id, actorId: borrowerId, action: 'request', toStatus: 'pending', occurredAt: createdAt });
      if (status === 'pending') continue;

      const actorId = 'demo-staff';
      repository.allocateUnits(id, equipmentId, repository.availableUnitCodes(equipmentId, 1));
      repository.addLoanHistory({
        id, actorId, action: 'approve', fromStatus: 'pending', toStatus: 'approved', occurredAt: updatedAt,
      });
      if (status === 'borrowed') {
        repository.addLoanHistory({
          id, actorId, action: 'handover', fromStatus: 'approved', toStatus: 'borrowed', occurredAt: updatedAt,
        });
      }
      repository.updateLoan(id, status, updatedAt, dueAt);
    }

    const notify = notificationObserver(repository);
    const loan = repository.findLoan(1);
    notify({ type: 'borrowed', loan, occurredAt: loan.updatedAt });
  });
}
