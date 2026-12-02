import { AppError } from '../domain/errors.js';
import { resolveReportExportStrategy } from '../domain/report-strategies.js';

export const REPORT_CATEGORIES = {
  all: 'Tất cả nhóm',
  imaging: 'Ghi hình',
  audio: 'Âm thanh',
  accessories: 'Phụ kiện',
  storage: 'Lưu trữ',
};

const STATUS_LABELS = {
  pending: 'Chờ duyệt',
  approved: 'Chờ bàn giao',
  rejected: 'Đã từ chối',
  borrowed: 'Đang mượn',
  returned: 'Đã trả',
  cancelled: 'Đã hủy',
};

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function parseBoundaryDate(value, isEnd) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return { raw: '', ms: null };
  }
  const trimmed = String(value).trim();
  const isoCandidate = DATE_ONLY_REGEX.test(trimmed)
    ? `${trimmed}T${isEnd ? '23:59:59.999' : '00:00:00.000'}+07:00`
    : trimmed;
  const ms = Date.parse(isoCandidate);
  if (Number.isNaN(ms)) {
    throw new AppError(400, `Ngày lọc không hợp lệ: ${trimmed}.`);
  }
  return { raw: trimmed, ms };
}

export function normalizeReportFilter(input = {}) {
  const category = String(input.category ?? 'all').trim() || 'all';
  if (!Object.hasOwn(REPORT_CATEGORIES, category)) {
    throw new AppError(400, `Nhóm thiết bị lọc không hợp lệ: ${category}.`);
  }

  const from = parseBoundaryDate(input.from, false);
  const to = parseBoundaryDate(input.to, true);
  if (from.ms !== null && to.ms !== null && from.ms > to.ms) {
    throw new AppError(400, 'Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.');
  }

  return {
    from: from.raw,
    to: to.raw,
    fromMs: from.ms,
    toMs: to.ms,
    category,
    categoryLabel: REPORT_CATEGORIES[category],
  };
}

function isLoanOverdue(loan, nowMs) {
  if (!loan.dueAt) return false;
  const dueMs = Date.parse(loan.dueAt);
  if (loan.status === 'borrowed') {
    const hasUnreturned = loan.items.some((item) => item.status === 'borrowed');
    return hasUnreturned && dueMs < nowMs;
  }
  if (loan.status === 'returned' && loan.returnedAt) {
    return Date.parse(loan.returnedAt) > dueMs;
  }
  return false;
}

/**
 * Dịch vụ tổng hợp báo cáo mượn trả thiết bị.
 * Lọc và tính toán số liệu 1 lần duy nhất rồi chuyển cho Export Strategy (JSON hoặc CSV),
 * đảm bảo báo cáo trên màn hình và tệp CSV luôn áp dụng cùng bộ lọc và cho cùng số liệu.
 */
export class ReportService {
  #repository;
  #clock;

  constructor(repository, clock = () => new Date()) {
    this.#repository = repository;
    this.#clock = clock;
  }

  async buildReportData(rawFilter = {}) {
    const filter = normalizeReportFilter(rawFilter);
    const now = this.#clock();
    const nowMs = now.getTime();
    const allLoans = await this.#repository.listAllLoans();

    const filteredLoans = [];
    const equipmentStats = new Map();
    const byStatus = {
      pending: 0,
      approved: 0,
      borrowed: 0,
      returned: 0,
      rejected: 0,
      cancelled: 0,
    };

    let totalUnitsRequested = 0;
    let overdueLoans = 0;
    let currentlyOverdueLoans = 0;

    for (const loan of allLoans) {
      const createdMs = Date.parse(loan.createdAt);
      if (filter.fromMs !== null && createdMs < filter.fromMs) continue;
      if (filter.toMs !== null && createdMs > filter.toMs) continue;

      const lines = loan.lines.length
        ? loan.lines
        : [{ equipmentId: loan.equipmentId, equipmentName: loan.equipmentName, category: loan.category, quantity: 1 }];

      const matchingLines = filter.category === 'all'
        ? lines
        : lines.filter((line) => line.category === filter.category);

      if (!matchingLines.length) continue;

      const overdue = isLoanOverdue(loan, nowMs);
      const currentlyOverdue =
        loan.status === 'borrowed' &&
        Boolean(loan.dueAt) &&
        Date.parse(loan.dueAt) < nowMs &&
        loan.items.some((item) => item.status === 'borrowed');

      if (overdue) overdueLoans += 1;
      if (currentlyOverdue) currentlyOverdueLoans += 1;
      if (Object.hasOwn(byStatus, loan.status)) byStatus[loan.status] += 1;

      const distinctCategories = [...new Set(matchingLines.map((line) => line.category))];
      const equipmentSummary = matchingLines
        .map((line) => (line.quantity > 1 ? `${line.equipmentName} ×${line.quantity}` : line.equipmentName))
        .join(' + ');

      for (const line of matchingLines) {
        totalUnitsRequested += line.quantity;
        const current = equipmentStats.get(line.equipmentId) ?? {
          equipmentId: line.equipmentId,
          equipmentName: line.equipmentName,
          category: line.category,
          categoryLabel: REPORT_CATEGORIES[line.category] ?? line.category,
          loanCount: 0,
          totalQuantity: 0,
        };
        current.loanCount += 1;
        current.totalQuantity += line.quantity;
        equipmentStats.set(line.equipmentId, current);
      }

      filteredLoans.push({
        id: loan.id,
        borrowerName: loan.borrowerName,
        purpose: loan.purpose,
        equipmentSummary,
        categories: distinctCategories,
        categoryLabels: distinctCategories.map((cat) => REPORT_CATEGORIES[cat] ?? cat),
        status: loan.status,
        statusLabel: STATUS_LABELS[loan.status] ?? loan.status,
        createdAt: loan.createdAt,
        dueAt: loan.dueAt,
        returnedAt: loan.returnedAt,
        isOverdue: overdue,
      });
    }

    const totalLoans = filteredLoans.length;
    const overdueRate = totalLoans ? Number(((overdueLoans / totalLoans) * 100).toFixed(1)) : 0;

    const topEquipment = Array.from(equipmentStats.values()).sort(
      (a, b) =>
        b.loanCount - a.loanCount ||
        b.totalQuantity - a.totalQuantity ||
        a.equipmentId.localeCompare(b.equipmentId)
    );

    return {
      generatedAt: now.toISOString(),
      filter: {
        from: filter.from,
        to: filter.to,
        category: filter.category,
        categoryLabel: filter.categoryLabel,
      },
      summary: {
        totalLoans,
        totalUnitsRequested,
        activeLoans: byStatus.borrowed,
        returnedLoans: byStatus.returned,
        pendingLoans: byStatus.pending + byStatus.approved,
        overdueLoans,
        currentlyOverdueLoans,
        overdueRate,
      },
      byStatus,
      topEquipment,
      loans: filteredLoans,
    };
  }

  async generateReport(user, rawFilter = {}, format = 'json') {
    if (!['staff', 'admin'].includes(user.role)) {
      throw new AppError(403, 'Chỉ thủ kho hoặc quản trị viên có quyền xem và xuất báo cáo.');
    }
    const reportData = await this.buildReportData(rawFilter);
    const strategy = resolveReportExportStrategy(format);
    return strategy.export(reportData);
  }
}
