import { AppError } from './errors.js';

export const MS_PER_DAY = 86_400_000;

export class FixedDaysDueDateStrategy {
  constructor(days, label) {
    this.days = days;
    this.label = label;
  }

  getDays() {
    return this.days;
  }

  calculate(fromDate) {
    return new Date(fromDate.getTime() + this.days * MS_PER_DAY);
  }
}

export const shortLoanStrategy = new FixedDaysDueDateStrategy(3, 'Ghi hình / Âm thanh (3 ngày)');
export const standardLoanStrategy = new FixedDaysDueDateStrategy(7, 'Phụ kiện / Lưu trữ (7 ngày)');

export const categoryDueDateStrategies = {
  imaging: shortLoanStrategy,
  audio: shortLoanStrategy,
  accessories: standardLoanStrategy,
  storage: standardLoanStrategy,
};

export function loanCategories(loan) {
  if (loan.items?.length) return loan.items.map((item) => item.category);
  if (loan.lines?.length) return loan.lines.map((line) => line.category);
  return loan.category ? [loan.category] : [];
}

/**
 * Strategy selector: for a loan spanning multiple equipment categories,
 * always apply the shortest due-date policy among all items on the loan.
 */
export function resolveLoanDueDateStrategy(categoriesOrCategory) {
  const categories = Array.isArray(categoriesOrCategory) ? categoriesOrCategory : [categoriesOrCategory];
  if (!categories.length) {
    throw new AppError(400, 'Phiếu mượn không có thiết bị để tính hạn trả.');
  }

  let shortest = null;
  for (const category of categories) {
    const strategy = categoryDueDateStrategies[category];
    if (!strategy) {
      throw new AppError(400, `Nhóm thiết bị không hợp lệ: ${category}`);
    }
    if (!shortest || strategy.getDays() < shortest.getDays()) {
      shortest = strategy;
    }
  }
  return shortest;
}

export function calculateLoanDurationDays(categoriesOrCategory) {
  return resolveLoanDueDateStrategy(categoriesOrCategory).getDays();
}

export function calculateDueDate(categoriesOrCategory, fromDate) {
  return resolveLoanDueDateStrategy(categoriesOrCategory).calculate(fromDate).toISOString();
}
