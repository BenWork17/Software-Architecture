import { NotificationObserver } from '../domain/loan-events.js';
import { backfillLoanHistory, unitCodePrefix } from './migrations.js';

const items = [
  ['TB-001', 'Máy ảnh Sony A6400', 'imaging', 'Máy ảnh không gương lật với ống kính 16–50 mm.', 'camera', 5, 'Tủ chống ẩm A1'],
  ['TB-002', 'Gimbal DJI Ronin-SC', 'accessories', 'Gimbal 3 trục cho máy ảnh nhỏ gọn.', 'gimbal', 3, 'Kệ phụ kiện B2'],
  ['TB-003', 'Máy ghi âm Zoom H5', 'audio', 'Máy ghi âm cầm tay kèm micro stereo.', 'recorder', 1, 'Tủ âm thanh A2'],
  ['TB-004', 'Ổ cứng SanDisk Extreme', 'storage', 'Ổ SSD di động 1 TB, kết nối USB-C.', 'ssd', 4, 'Ngăn lưu trữ C1'],
  ['TB-005', 'Micro không dây Rode Wireless GO II', 'audio', 'Bộ micro thu âm 2 kênh nhỏ gọn cho phỏng vấn hiện trường.', 'recorder', 2, 'Tủ âm thanh A3'],
  ['TB-006', 'Chân máy ảnh Benro Tripod', 'accessories', 'Chân máy hợp kim nhôm chịu tải 4 kg kèm đầu bi xoay.', 'gimbal', 3, 'Kệ phụ kiện B1'],
];

export function seedDatabase(database, repository) {
  repository.transaction(() => {
    if (database.prepare('SELECT 1 FROM users LIMIT 1').get()) return;

    const insertUser = database.prepare('INSERT INTO users (id, name, role) VALUES (?, ?, ?)');
    insertUser.run('demo-student', 'Minh Anh', 'student');
    insertUser.run('demo-staff', 'Thanh Hà', 'staff');
    insertUser.run('sample-student', 'Hoàng Nam', 'student');

    const date = (daysAgo) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();
    const initialTime = date(7);

    const insertEquipment = database.prepare(`
      INSERT INTO equipment (id, name, category, description, photo, quantity, storage_location, is_borrowing_paused)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0)
    `);
    const insertUnit = database.prepare(`
      INSERT INTO equipment_units (code, equipment_id, status, condition_note, updated_at)
      VALUES (?, ?, 'available', '', ?)
    `);

    const unitIdsByCode = new Map();
    for (const item of items) {
      insertEquipment.run(...item);
      const [id, , category, , , quantity] = item;
      const prefix = unitCodePrefix(id, category);
      for (let index = 1; index <= quantity; index += 1) {
        const code = `${prefix}-${String(index).padStart(3, '0')}`;
        const result = insertUnit.run(code, id, initialTime);
        unitIdsByCode.set(code, Number(result.lastInsertRowid));
      }
    }

    const insertLoan = database.prepare(`
      INSERT INTO loans (
        id, equipment_id, borrower_id, purpose, status,
        created_at, updated_at, due_at, original_due_at, handed_over_at, returned_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertLine = database.prepare('INSERT INTO loan_lines (loan_id, equipment_id, quantity) VALUES (?, ?, ?)');
    const insertItem = database.prepare(`
      INSERT INTO loan_items (
        loan_id, equipment_id, unit_id, status,
        handover_accessories_ok, handover_condition, handover_note, handed_over_at, handed_over_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const setUnitStatus = database.prepare('UPDATE equipment_units SET status = ?, updated_at = ? WHERE id = ?');

    // Phiếu #1: 2 chiếc TB-001 đang mượn (còn hạn 2 ngày) — kiểm thử trả từng chiếc & xin gia hạn
    insertLoan.run(1, 'TB-001', 'demo-student', 'Quay video bài tập nhóm với hai góc máy.', 'borrowed', date(2), date(1), date(-2), null, date(1), null);
    insertLine.run(1, 'TB-001', 2);
    for (const [code, note] of [
      ['CAM-001', 'Đủ pin, sạc, dây đeo và thẻ nhớ 64 GB.'],
      ['CAM-002', 'Đủ pin, sạc, nắp ống kính và túi đựng.'],
    ]) {
      const unitId = unitIdsByCode.get(code);
      setUnitStatus.run('borrowed', date(1), unitId);
      insertItem.run(1, 'TB-001', unitId, 'borrowed', 1, 'good', note, date(1), 'demo-staff');
    }

    // Phiếu #2: 1 chiếc TB-003 đang mượn và đã quá hạn 1 ngày — kiểm thử nhãn quá hạn & overdue-check
    insertLoan.run(2, 'TB-003', 'demo-student', 'Thu âm phỏng vấn cho bài cuối kỳ.', 'borrowed', date(6), date(4), date(1), null, date(4), null);
    insertLine.run(2, 'TB-003', 1);
    {
      const unitId = unitIdsByCode.get('AUD-001');
      setUnitStatus.run('borrowed', date(4), unitId);
      insertItem.run(2, 'TB-003', unitId, 'borrowed', 1, 'good', 'Đủ đầu micro XY và bông lọc gió.', date(4), 'demo-staff');
    }

    // Phiếu #3: Đã duyệt chờ bàn giao, đa nhóm (1 Ghi hình 3 ngày + 1 Phụ kiện 7 ngày) — kiểm thử bàn giao & Strategy hạn ngắn nhất
    insertLoan.run(3, 'TB-001', 'sample-student', 'Chụp ảnh và quay chống rung sự kiện của khoa.', 'approved', date(1), date(1), null, null, null, null);
    insertLine.run(3, 'TB-001', 1);
    insertLine.run(3, 'TB-002', 1);
    {
      const cam3 = unitIdsByCode.get('CAM-003');
      const gmb1 = unitIdsByCode.get('GMB-001');
      setUnitStatus.run('reserved', date(1), cam3);
      setUnitStatus.run('reserved', date(1), gmb1);
      insertItem.run(3, 'TB-001', cam3, 'reserved', null, null, '', null, null);
      insertItem.run(3, 'TB-002', gmb1, 'reserved', null, null, '', null, null);
    }

    // Phiếu #4: Đang mượn Gimbal (còn hạn 5 ngày) kèm yêu cầu gia hạn đang chờ thủ kho duyệt
    insertLoan.run(4, 'TB-002', 'sample-student', 'Quay tư liệu buổi thực hành.', 'borrowed', date(3), date(0.5), date(-5), null, date(2), null);
    insertLine.run(4, 'TB-002', 1);
    {
      const gmb2 = unitIdsByCode.get('GMB-002');
      setUnitStatus.run('borrowed', date(2), gmb2);
      insertItem.run(4, 'TB-002', gmb2, 'borrowed', 1, 'good', 'Đủ đế tháo nhanh, cáp USB-C và chân mini.', date(2), 'demo-staff');
    }
    const extResult = database.prepare(`
      INSERT INTO loan_extensions (
        loan_id, requested_by, reason, extra_days, previous_due_at, proposed_due_at, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
    `).run(
      4,
      'sample-student',
      'Nhóm cần quay bổ sung cảnh ngoài trời do thời tiết mưa hôm nay.',
      7,
      date(-5),
      date(-12),
      date(0.5)
    );

    // Phiếu #5: Chờ duyệt — kiểm thử duyệt/từ chối/hủy phiếu
    insertLoan.run(5, 'TB-004', 'demo-student', 'Sao lưu tư liệu bài tập.', 'pending', date(0), date(0), null, null, null, null);
    insertLine.run(5, 'TB-004', 1);

    const observer = new NotificationObserver(repository);
    const loan1 = repository.findLoan(1);
    observer.update({ type: 'borrowed', loan: loan1, occurredAt: loan1.handedOverAt });

    const loan4 = repository.findLoan(4);
    const extension4 = repository.findExtension(4, Number(extResult.lastInsertRowid));
    observer.update({ type: 'extension_requested', loan: loan4, extension: extension4, occurredAt: extension4.createdAt });
    backfillLoanHistory(database);
  });
}
