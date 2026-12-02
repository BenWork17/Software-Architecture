import { NotificationObserver } from '../domain/loan-events.js';
import { unitCodePrefix } from './migrations.js';

export const DEMO_EQUIPMENT = [
  {
    _id: 'TB-001',
    name: 'Máy ảnh Sony A6400',
    category: 'imaging',
    description: 'Máy ảnh không gương lật với ống kính 16–50 mm.',
    photo: 'camera',
    quantity: 5,
    storageLocation: 'Tủ chống ẩm A1',
    isBorrowingPaused: false,
  },
  {
    _id: 'TB-002',
    name: 'Gimbal DJI Ronin-SC',
    category: 'accessories',
    description: 'Gimbal 3 trục cho máy ảnh nhỏ gọn.',
    photo: 'gimbal',
    quantity: 3,
    storageLocation: 'Kệ phụ kiện B2',
    isBorrowingPaused: false,
  },
  {
    _id: 'TB-003',
    name: 'Máy ghi âm Zoom H5',
    category: 'audio',
    description: 'Máy ghi âm cầm tay kèm micro stereo.',
    photo: 'recorder',
    quantity: 1,
    storageLocation: 'Tủ âm thanh A2',
    isBorrowingPaused: false,
  },
  {
    _id: 'TB-004',
    name: 'Ổ cứng SanDisk Extreme',
    category: 'storage',
    description: 'Ổ SSD di động 1 TB, kết nối USB-C.',
    photo: 'ssd',
    quantity: 4,
    storageLocation: 'Ngăn lưu trữ C1',
    isBorrowingPaused: false,
  },
];

const DEMO_USERS = [
  { id: 'demo-student', name: 'Minh Anh', role: 'student' },
  { id: 'demo-staff', name: 'Thanh Hà', role: 'staff' },
  { id: 'sample-student', name: 'Hoàng Nam', role: 'student' },
];

function buildUnitDocs(initialTime) {
  const unitIdsByCode = new Map();
  const unitDocs = [];
  let unitSeq = 0;

  for (const item of DEMO_EQUIPMENT) {
    const prefix = unitCodePrefix(item._id, item.category);
    for (let index = 1; index <= item.quantity; index += 1) {
      unitSeq += 1;
      const code = `${prefix}-${String(index).padStart(3, '0')}`;
      unitIdsByCode.set(code, unitSeq);
      unitDocs.push({
        _id: unitSeq,
        code,
        equipmentId: item._id,
        status: 'available',
        conditionNote: '',
        updatedAt: initialTime,
      });
    }
  }

  return { unitDocs, unitIdsByCode, unitSeq };
}

function buildDemoLoans(date) {
  return [
    {
      _id: 1,
      equipmentId: 'TB-001',
      borrowerId: 'demo-student',
      purpose: 'Quay video bài tập nhóm với hai góc máy.',
      status: 'borrowed',
      createdAt: date(2),
      updatedAt: date(1),
      dueAt: date(-2),
      originalDueAt: null,
      handedOverAt: date(1),
      returnedAt: null,
      lines: [{ id: 1, equipmentId: 'TB-001', quantity: 2 }],
    },
    {
      _id: 2,
      equipmentId: 'TB-003',
      borrowerId: 'demo-student',
      purpose: 'Thu âm phỏng vấn cho bài cuối kỳ.',
      status: 'borrowed',
      createdAt: date(6),
      updatedAt: date(4),
      dueAt: date(1),
      originalDueAt: null,
      handedOverAt: date(4),
      returnedAt: null,
      lines: [{ id: 2, equipmentId: 'TB-003', quantity: 1 }],
    },
    {
      _id: 3,
      equipmentId: 'TB-001',
      borrowerId: 'sample-student',
      purpose: 'Chụp ảnh và quay chống rung sự kiện của khoa.',
      status: 'approved',
      createdAt: date(1),
      updatedAt: date(1),
      dueAt: null,
      originalDueAt: null,
      handedOverAt: null,
      returnedAt: null,
      lines: [
        { id: 3, equipmentId: 'TB-001', quantity: 1 },
        { id: 4, equipmentId: 'TB-002', quantity: 1 },
      ],
    },
    {
      _id: 4,
      equipmentId: 'TB-002',
      borrowerId: 'sample-student',
      purpose: 'Quay tư liệu buổi thực hành.',
      status: 'borrowed',
      createdAt: date(3),
      updatedAt: date(0.5),
      dueAt: date(-5),
      originalDueAt: null,
      handedOverAt: date(2),
      returnedAt: null,
      lines: [{ id: 5, equipmentId: 'TB-002', quantity: 1 }],
    },
    {
      _id: 5,
      equipmentId: 'TB-004',
      borrowerId: 'demo-student',
      purpose: 'Sao lưu tư liệu bài tập.',
      status: 'pending',
      createdAt: date(0),
      updatedAt: date(0),
      dueAt: null,
      originalDueAt: null,
      handedOverAt: null,
      returnedAt: null,
      lines: [{ id: 6, equipmentId: 'TB-004', quantity: 1 }],
    },
  ];
}

function buildDemoLoanItems(unitIdsByCode, date) {
  const emptyReturn = {
    returnAccessoriesStatus: null,
    returnCondition: null,
    returnNote: '',
    returnedAt: null,
    returnedBy: null,
  };
  const emptyHandover = {
    handoverAccessoriesOk: null,
    handoverCondition: null,
    handoverNote: '',
    handedOverAt: null,
    handedOverBy: null,
  };

  return [
    {
      _id: 1, loanId: 1, equipmentId: 'TB-001', unitId: unitIdsByCode.get('CAM-001'), unitCode: 'CAM-001',
      status: 'borrowed', handoverAccessoriesOk: true, handoverCondition: 'good',
      handoverNote: 'Đủ pin, sạc, dây đeo và thẻ nhớ 64 GB.', handedOverAt: date(1), handedOverBy: 'demo-staff',
      ...emptyReturn,
    },
    {
      _id: 2, loanId: 1, equipmentId: 'TB-001', unitId: unitIdsByCode.get('CAM-002'), unitCode: 'CAM-002',
      status: 'borrowed', handoverAccessoriesOk: true, handoverCondition: 'good',
      handoverNote: 'Đủ pin, sạc, nắp ống kính và túi đựng.', handedOverAt: date(1), handedOverBy: 'demo-staff',
      ...emptyReturn,
    },
    {
      _id: 3, loanId: 2, equipmentId: 'TB-003', unitId: unitIdsByCode.get('AUD-001'), unitCode: 'AUD-001',
      status: 'borrowed', handoverAccessoriesOk: true, handoverCondition: 'good',
      handoverNote: 'Đủ đầu micro XY và bông lọc gió.', handedOverAt: date(4), handedOverBy: 'demo-staff',
      ...emptyReturn,
    },
    {
      _id: 4, loanId: 3, equipmentId: 'TB-001', unitId: unitIdsByCode.get('CAM-003'), unitCode: 'CAM-003',
      status: 'reserved', ...emptyHandover, ...emptyReturn,
    },
    {
      _id: 5, loanId: 3, equipmentId: 'TB-002', unitId: unitIdsByCode.get('GMB-001'), unitCode: 'GMB-001',
      status: 'reserved', ...emptyHandover, ...emptyReturn,
    },
    {
      _id: 6, loanId: 4, equipmentId: 'TB-002', unitId: unitIdsByCode.get('GMB-002'), unitCode: 'GMB-002',
      status: 'borrowed', handoverAccessoriesOk: true, handoverCondition: 'good',
      handoverNote: 'Đủ đế tháo nhanh, cáp USB-C và chân mini.', handedOverAt: date(2), handedOverBy: 'demo-staff',
      ...emptyReturn,
    },
  ];
}

/**
 * Nạp dữ liệu mẫu cho kho và phiếu mượn trên MongoDB nếu collection equipment đang trống.
 * Hoàn toàn an toàn (idempotent): không ghi đè dữ liệu hiện có.
 */
export async function seedMongoDemo(repo, cols) {
  if ((await cols.equipment.countDocuments()) > 0) return false;

  const date = (daysAgo) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();
  const initialTime = date(7);

  for (const user of DEMO_USERS) {
    await repo.upsertUser(user);
  }

  await cols.equipment.insertMany(DEMO_EQUIPMENT);

  const { unitDocs, unitIdsByCode, unitSeq } = buildUnitDocs(initialTime);
  await cols.units.insertMany(unitDocs);
  await cols.counters.updateOne({ _id: 'equipment_units' }, { $max: { seq: unitSeq } }, { upsert: true });

  const loansToInsert = buildDemoLoans(date);
  await cols.loans.insertMany(loansToInsert);
  await cols.counters.updateOne({ _id: 'loans' }, { $max: { seq: 5 } }, { upsert: true });
  await cols.counters.updateOne({ _id: 'loan_lines' }, { $max: { seq: 6 } }, { upsert: true });

  await cols.loanItems.insertMany(buildDemoLoanItems(unitIdsByCode, date));
  await cols.counters.updateOne({ _id: 'loan_items' }, { $max: { seq: 6 } }, { upsert: true });

  const setUnitStatus = (code, status, updatedAt) =>
    cols.units.updateOne({ _id: unitIdsByCode.get(code) }, { $set: { status, updatedAt } });

  await Promise.all([
    setUnitStatus('CAM-001', 'borrowed', date(1)),
    setUnitStatus('CAM-002', 'borrowed', date(1)),
    setUnitStatus('AUD-001', 'borrowed', date(4)),
    setUnitStatus('CAM-003', 'reserved', date(1)),
    setUnitStatus('GMB-001', 'reserved', date(1)),
    setUnitStatus('GMB-002', 'borrowed', date(2)),
  ]);

  await cols.loanExtensions.insertOne({
    _id: 1,
    loanId: 4,
    requestedBy: 'sample-student',
    reason: 'Nhóm cần quay bổ sung cảnh ngoài trời do thời tiết mưa hôm nay.',
    extraDays: 7,
    previousDueAt: date(-5),
    proposedDueAt: date(-12),
    status: 'pending',
    reviewedBy: null,
    reviewNote: '',
    createdAt: date(0.5),
    reviewedAt: null,
  });
  await cols.counters.updateOne({ _id: 'loan_extensions' }, { $max: { seq: 1 } }, { upsert: true });

  for (const loan of loansToInsert) {
    await repo.addLoanHistory({
      id: loan._id,
      actorId: loan.borrowerId,
      action: 'request',
      toStatus: 'pending',
      occurredAt: loan.createdAt,
    });
    if (loan.status !== 'pending') {
      await repo.addLoanHistory({
        id: loan._id,
        actorId: 'demo-staff',
        action: loan.status === 'approved' ? 'approve' : 'handover',
        fromStatus: loan.status === 'approved' ? 'pending' : 'approved',
        toStatus: loan.status,
        occurredAt: loan.updatedAt,
      });
    }
  }

  const observer = new NotificationObserver(repo);
  const loan1 = await repo.findLoan(1);
  await observer.update({ type: 'borrowed', loan: loan1, occurredAt: loan1.handedOverAt });

  const loan4 = await repo.findLoan(4);
  const ext4 = await repo.findExtension(4, 1);
  await observer.update({ type: 'extension_requested', loan: loan4, extension: ext4, occurredAt: ext4.createdAt });

  return true;
}
