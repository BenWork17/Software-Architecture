const DUE_SOON_MS = 24 * 60 * 60 * 1000;

function formatLoanTitle(loan) {
  if (!loan.lines?.length) return loan.equipmentName;
  return loan.lines
    .map((line) => (line.quantity > 1 ? `${line.equipmentName} ×${line.quantity}` : line.equipmentName))
    .join(' + ');
}

function dueUrgency(dueAt, nowMs) {
  if (!dueAt) return { status: 'none', hoursRemaining: null };
  const diffMs = Date.parse(dueAt) - nowMs;
  const hoursRemaining = Math.ceil(diffMs / 3_600_000);
  if (diffMs < 0) return { status: 'overdue', hoursRemaining };
  if (diffMs <= DUE_SOON_MS) return { status: 'due_soon', hoursRemaining };
  return { status: 'upcoming', hoursRemaining };
}

/**
 * Strategy dựng dữ liệu Dashboard cho Sinh viên:
 * tập trung vào thiết bị đang mượn và hạn trả sắp tới.
 */
export class StudentDashboardStrategy {
  role = 'student';

  build({ equipment, loans, now }) {
    const nowMs = now.getTime();
    const availableUnits = equipment.reduce((sum, item) => sum + item.available, 0);
    const activeBorrowedLoans = loans.filter(
      (loan) => loan.status === 'borrowed' && (loan.summary?.unreturnedUnits ?? 0) > 0
    );

    const borrowedItems = [];
    for (const loan of activeBorrowedLoans) {
      const urgency = dueUrgency(loan.dueAt, nowMs);
      for (const item of loan.items) {
        if (item.status !== 'borrowed') continue;
        borrowedItems.push({
          loanId: loan.id,
          loanTitle: formatLoanTitle(loan),
          unitCode: item.unitCode,
          equipmentId: item.equipmentId,
          equipmentName: item.equipmentName,
          category: item.category,
          dueAt: loan.dueAt,
          urgency: urgency.status,
          hoursRemaining: urgency.hoursRemaining,
        });
      }
    }

    const upcomingDueLoans = activeBorrowedLoans
      .map((loan) => {
        const urgency = dueUrgency(loan.dueAt, nowMs);
        return {
          loanId: loan.id,
          title: formatLoanTitle(loan),
          unreturnedUnits: loan.summary?.unreturnedUnits ?? 0,
          unitCodes: loan.items.filter((item) => item.status === 'borrowed').map((item) => item.unitCode),
          dueAt: loan.dueAt,
          urgency: urgency.status,
          hoursRemaining: urgency.hoursRemaining,
          canRequestExtension: Boolean(loan.summary?.canRequestExtension),
        };
      })
      .sort((a, b) => Date.parse(a.dueAt ?? 0) - Date.parse(b.dueAt ?? 0));

    const dueSoonCount = upcomingDueLoans.filter((loan) => loan.urgency === 'due_soon').length;
    const overdueCount = upcomingDueLoans.filter((loan) => loan.urgency === 'overdue').length;
    const trackingLoansCount = loans.filter((loan) => ['pending', 'approved', 'borrowed'].includes(loan.status)).length;

    return {
      role: this.role,
      canViewReports: false,
      metrics: {
        availableUnits,
        activeBorrowedUnits: borrowedItems.length,
        trackingLoansCount,
        dueSoonCount,
        overdueCount,
      },
      borrowedItems,
      upcomingDueLoans,
    };
  }
}

/**
 * Strategy dựng dữ liệu Dashboard cho Thủ kho:
 * tập trung vào phiếu cần duyệt, phiếu quá hạn và thiết bị đang bảo trì.
 */
export class StaffDashboardStrategy {
  role = 'staff';

  build({ equipment, loans, maintenance, now }) {
    const nowMs = now.getTime();
    const availableUnits = equipment.reduce((sum, item) => sum + item.available, 0);
    const pendingApprovalLoans = loans.filter((loan) => loan.status === 'pending');
    const pendingHandoverLoans = loans.filter((loan) => loan.status === 'approved');
    const pendingExtensionLoans = loans.filter((loan) => Boolean(loan.summary?.pendingExtension));
    const overdueLoans = loans.filter((loan) => Boolean(loan.summary?.isOverdue));
    const openMaintenance = maintenance.filter((record) => record.status !== 'resolved');
    const maintenanceUnitsCount = equipment.reduce((sum, item) => sum + (item.maintenanceCount ?? 0), 0);

    const priorityLoans = [...overdueLoans, ...pendingApprovalLoans, ...pendingExtensionLoans]
      .filter((loan, index, list) => list.findIndex((other) => other.id === loan.id) === index)
      .slice(0, 6)
      .map((loan) => {
        const urgency = dueUrgency(loan.dueAt, nowMs);
        return {
          loanId: loan.id,
          title: formatLoanTitle(loan),
          borrowerName: loan.borrowerName,
          status: loan.status,
          dueAt: loan.dueAt,
          isOverdue: Boolean(loan.summary?.isOverdue),
          hasPendingExtension: Boolean(loan.summary?.pendingExtension),
          urgency: urgency.status,
        };
      });

    return {
      role: this.role,
      canViewReports: true,
      metrics: {
        availableUnits,
        pendingApprovalCount: pendingApprovalLoans.length,
        pendingHandoverCount: pendingHandoverLoans.length,
        pendingExtensionCount: pendingExtensionLoans.length,
        overdueCount: overdueLoans.length,
        maintenanceCount: Math.max(openMaintenance.length, maintenanceUnitsCount),
      },
      priorityLoans,
      maintenancePreview: openMaintenance.slice(0, 5),
    };
  }
}

/**
 * Strategy dựng dữ liệu Dashboard cho Quản trị viên (sẵn sàng tích hợp khi Minh mở vai trò admin).
 */
export class AdminDashboardStrategy {
  role = 'admin';

  build(context) {
    const staffView = new StaffDashboardStrategy().build(context);
    return {
      ...staffView,
      role: this.role,
      canViewReports: true,
      metrics: {
        ...staffView.metrics,
        totalLoans: context.loans.length,
        totalEquipmentTypes: context.equipment.length,
      },
    };
  }
}

const dashboardStrategies = {
  student: new StudentDashboardStrategy(),
  staff: new StaffDashboardStrategy(),
  admin: new AdminDashboardStrategy(),
};

export function resolveDashboardStrategy(role) {
  return dashboardStrategies[role] ?? dashboardStrategies.student;
}
