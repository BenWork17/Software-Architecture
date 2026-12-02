import { AppError } from './errors.js';

export const MS_PER_DAY = 86_400_000;

/**
 * Strategy Pattern - Lớp chiến lược cơ sở để tính hạn trả thiết bị.
 */
export class DueDateStrategy {
  constructor(days, label) {
    this.days = days;
    this.label = label;
  }

  getDays() {
    return this.days;
  }

  getLabel() {
    return this.label;
  }

  calculate(fromDate) {
    return new Date(fromDate.getTime() + this.days * MS_PER_DAY);
  }
}

/**
 * Concrete Strategy 1: Hạn ngắn 3 ngày cho thiết bị ghi hình và âm thanh.
 */
export class ShortLoanStrategy extends DueDateStrategy {
  constructor() {
    super(3, 'Ghi hình / Âm thanh (3 ngày)');
  }
}

/**
 * Concrete Strategy 2: Hạn tiêu chuẩn 7 ngày cho phụ kiện và thiết bị lưu trữ.
 */
export class StandardLoanStrategy extends DueDateStrategy {
  constructor() {
    super(7, 'Phụ kiện / Lưu trữ (7 ngày)');
  }
}

export const shortLoanStrategy = new ShortLoanStrategy();
export const standardLoanStrategy = new StandardLoanStrategy();

/**
 * Factory Method - Trả về Concrete Strategy phù hợp với từng nhóm thiết bị.
 */
export class DueDateStrategyFactory {
  static create(category) {
    switch (category) {
      case 'imaging':
      case 'audio':
        return new ShortLoanStrategy();
      case 'accessories':
      case 'storage':
        return new StandardLoanStrategy();
      default:
        throw new AppError(400, `Nhóm thiết bị không hợp lệ: ${category}`);
    }
  }
}

/**
 * Context của Strategy Pattern: với phiếu gồm nhiều nhóm thiết bị,
 * chọn chiến lược có số ngày ngắn nhất để tính hạn trả và ngày gia hạn.
 */
export class DueDateCalculator {
  resolveStrategy(categoriesOrCategory) {
    const categories = Array.isArray(categoriesOrCategory) ? categoriesOrCategory : [categoriesOrCategory];
    if (!categories.length) {
      throw new AppError(400, 'Phiếu mượn không có thiết bị để tính hạn trả.');
    }

    let shortest = null;
    for (const category of categories) {
      const strategy = DueDateStrategyFactory.create(category);
      if (!shortest || strategy.getDays() < shortest.getDays()) {
        shortest = strategy;
      }
    }
    return shortest;
  }

  getDurationDays(categoriesOrCategory) {
    return this.resolveStrategy(categoriesOrCategory).getDays();
  }

  calculateDueDate(categoriesOrCategory, fromDate) {
    return this.resolveStrategy(categoriesOrCategory).calculate(fromDate).toISOString();
  }
}

export const dueDateCalculator = new DueDateCalculator();

export function loanCategories(loan) {
  if (loan.items?.length) return loan.items.map((item) => item.category);
  if (loan.lines?.length) return loan.lines.map((line) => line.category);
  return loan.category ? [loan.category] : [];
}

export function resolveLoanDueDateStrategy(categoriesOrCategory) {
  return dueDateCalculator.resolveStrategy(categoriesOrCategory);
}

export function calculateLoanDurationDays(categoriesOrCategory) {
  return dueDateCalculator.getDurationDays(categoriesOrCategory);
}

export function calculateDueDate(categoriesOrCategory, fromDate) {
  return dueDateCalculator.calculateDueDate(categoriesOrCategory, fromDate);
}
