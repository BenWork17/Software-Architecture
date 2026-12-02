import { AppError } from './errors.js';

const dateFormatter = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function formatDateTime(iso) {
  return iso ? dateFormatter.format(new Date(iso)) : '';
}

function escapeCsvCell(value) {
  const raw = value === null || value === undefined ? '' : String(value);
  // Chống CSV formula injection khi mở bằng Excel
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function toCsvLine(cells) {
  return cells.map(escapeCsvCell).join(',');
}

/**
 * Strategy xuất báo cáo định dạng JSON cho giao diện web.
 */
export class JsonReportStrategy {
  formatName = 'json';
  contentType = 'application/json; charset=utf-8';

  export(reportData) {
    return {
      contentType: this.contentType,
      body: JSON.stringify(reportData),
      data: reportData,
    };
  }
}

/**
 * Strategy xuất báo cáo định dạng CSV (UTF-8 BOM để mở trực tiếp bằng Excel không lỗi font tiếng Việt).
 * Nhận chính đối tượng reportData đã lọc và tổng hợp để đảm bảo 100% khớp số liệu với màn hình.
 */
export class CsvReportStrategy {
  formatName = 'csv';
  contentType = 'text/csv; charset=utf-8';

  export(reportData) {
    const { filter, summary, topEquipment, loans } = reportData;
    const lines = [
      toCsvLine(['BÁO CÁO MƯỢN TRẢ THIẾT BỊ']),
      toCsvLine(['Từ ngày', filter.from || 'Tất cả']),
      toCsvLine(['Đến ngày', filter.to || 'Tất cả']),
      toCsvLine(['Nhóm thiết bị', filter.categoryLabel]),
      '',
      toCsvLine(['CHỈ SỐ TỔNG HỢP', 'GIÁ TRỊ']),
      toCsvLine(['Tổng lượt mượn', summary.totalLoans]),
      toCsvLine(['Tổng thiết bị đăng ký mượn', summary.totalUnitsRequested]),
      toCsvLine(['Phiếu đang mượn', summary.activeLoans]),
      toCsvLine(['Phiếu đã hoàn tất trả', summary.returnedLoans]),
      toCsvLine(['Số phiếu quá hạn', summary.overdueLoans]),
      toCsvLine(['Tỷ lệ quá hạn (%)', summary.overdueRate]),
      '',
      toCsvLine(['THIẾT BỊ ĐƯỢC MƯỢN NHIỀU NHẤT']),
      toCsvLine(['Mã thiết bị', 'Tên thiết bị', 'Nhóm', 'Số lượt mượn', 'Tổng số lượng mượn']),
      ...topEquipment.map((item) => toCsvLine([
        item.equipmentId,
        item.equipmentName,
        item.categoryLabel,
        item.loanCount,
        item.totalQuantity,
      ])),
      '',
      toCsvLine(['DANH SÁCH PHIẾU TRONG BỘ LỌC']),
      toCsvLine(['Mã phiếu', 'Người mượn', 'Thiết bị', 'Nhóm', 'Trạng thái', 'Ngày tạo', 'Hạn trả', 'Quá hạn']),
      ...loans.map((loan) => toCsvLine([
        `#${loan.id}`,
        loan.borrowerName,
        loan.equipmentSummary,
        loan.categoryLabels.join(' / '),
        loan.statusLabel,
        formatDateTime(loan.createdAt),
        formatDateTime(loan.dueAt),
        loan.isOverdue ? 'Có' : 'Không',
      ])),
    ];

    const dateTag = (filter.to || reportData.generatedAt.slice(0, 10)).replace(/[^0-9-]/g, '');
    const categoryTag = filter.category || 'all';
    const filename = `bao-cao-muon-tra-${categoryTag}-${dateTag}.csv`;

    return {
      contentType: this.contentType,
      filename,
      body: `\uFEFF${lines.join('\r\n')}`,
      data: reportData,
    };
  }
}

const exportStrategies = {
  json: new JsonReportStrategy(),
  csv: new CsvReportStrategy(),
};

export function resolveReportExportStrategy(format = 'json') {
  const key = String(format).toLowerCase();
  const strategy = exportStrategies[key];
  if (!strategy) {
    throw new AppError(400, `Định dạng xuất báo cáo không hợp lệ: ${format}.`);
  }
  return strategy;
}
