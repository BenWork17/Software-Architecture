import { notificationObserver } from '../domain/loan-events.js';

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

    const date = (daysAgo) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();
    const insertLoan = database.prepare(`
      INSERT INTO loans (id, equipment_id, borrower_id, purpose, status, created_at, updated_at, due_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertLoan.run(1, 'TB-001', 'demo-student', 'Quay video bài tập nhóm.', 'borrowed', date(2), date(1), date(-2));
    insertLoan.run(2, 'TB-003', 'demo-student', 'Thu âm phỏng vấn cho bài cuối kỳ.', 'borrowed', date(6), date(4), date(1));
    insertLoan.run(3, 'TB-001', 'sample-student', 'Chụp ảnh sự kiện của khoa.', 'approved', date(1), date(1), null);
    insertLoan.run(4, 'TB-002', 'sample-student', 'Quay tư liệu buổi thực hành.', 'borrowed', date(3), date(2), date(-5));
    insertLoan.run(5, 'TB-004', 'demo-student', 'Sao lưu tư liệu bài tập.', 'pending', date(0), date(0), null);

    const notify = notificationObserver(repository);
    const loan = repository.findLoan(1);
    notify({ type: 'borrowed', loan, occurredAt: loan.updatedAt });
  });
}
