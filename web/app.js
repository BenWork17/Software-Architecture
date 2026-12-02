import {
  escapeHTML,
  uiBadge,
  uiButton,
  uiEmptyState,
  uiFilterBar,
  uiStatCard,
  uiStatusBadge,
  uiTable,
} from '/ui-kit.js';

const icons = {
  box: '<path d="M21 8v8a2 2 0 0 1-1 1.72l-7 4a2 2 0 0 1-2 0l-7-4A2 2 0 0 1 3 16V8a2 2 0 0 1 1-1.72l7-4a2 2 0 0 1 2 0l7 4A2 2 0 0 1 21 8Z"/><path d="m3.3 7 8.7 5 8.7-5M12 12v10M7.5 4.3l9 5.2"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  user: '<circle cx="12" cy="7" r="4"/><path d="M4 22v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/>',
  shield: '<path d="M12 22s7-3 7-9V5l-7-3-7 3v8c0 6 7 9 7 9Z"/><path d="m9 12 2 2 4-4"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  clipboard: '<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6m-6 4h6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/><path d="M9 21v-7h6v7"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z"/>',
  calendarPlus: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M12 14v4M10 16h4"/>',
  packageCheck: '<path d="m16 16 2 2 4-4"/><path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14"/><path d="m7.5 4.27 9 5.15M3.29 7 12 12l8.71-5M12 22V12"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  barChart: '<path d="M4 19h16M7 16V9m5 7V5m5 11v-6"/>',
  download: '<path d="M12 3v12m0 0 4-4m-4 4-4-4M4 19h16"/>',
  arrowRight: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
};

const views = {
  'tong-quan': 'Tổng quan',
  'phieu-muon': 'Phiếu mượn',
  'bao-cao': 'Báo cáo',
  'thong-bao': 'Thông báo',
  'tai-khoan': 'Tài khoản',
};

const categories = {
  all: 'Tất cả',
  imaging: 'Ghi hình',
  audio: 'Âm thanh',
  accessories: 'Phụ kiện',
  storage: 'Lưu trữ',
};

const categoryDays = {
  imaging: 3,
  audio: 3,
  accessories: 7,
  storage: 7,
};

const statusLabels = {
  pending: 'Chờ duyệt',
  approved: 'Chờ bàn giao',
  rejected: 'Đã từ chối',
  borrowed: 'Đang mượn',
  returned: 'Đã trả',
  cancelled: 'Đã hủy',
};

const unitStatusLabels = {
  reserved: 'Giữ chỗ',
  borrowed: 'Đang mượn',
  returned_good: 'Trả tốt',
  returned_maintenance: 'Bảo trì',
  released: 'Đã bỏ giữ chỗ',
};

const issueTypeLabels = {
  damaged: 'Hỏng thiết bị',
  missing_accessories: 'Thiếu phụ kiện',
  both: 'Hỏng & thiếu phụ kiện',
};

const loanFilterDefinitions = [
  ['all', 'Tất cả'],
  ['pending', 'Chờ duyệt'],
  ['approved', 'Chờ bàn giao'],
  ['borrowed', 'Đang mượn'],
  ['overdue', 'Quá hạn'],
  ['extension', 'Chờ gia hạn'],
  ['returned', 'Đã trả'],
  ['rejected', 'Đã từ chối'],
  ['cancelled', 'Đã hủy'],
];

const actionLabels = {
  approve: ['Duyệt', 'Đã duyệt và giữ chỗ thiết bị.'],
  reject: ['Từ chối', 'Đã từ chối phiếu mượn.'],
  cancel: ['Hủy phiếu', 'Đã hủy phiếu mượn.'],
};

const loanHistoryLabels = {
  request: 'Gửi yêu cầu',
  approve: 'Duyệt phiếu',
  reject: 'Từ chối phiếu',
  cancel: 'Hủy phiếu',
  handover: 'Bàn giao',
  partial_return: 'Nhận trả một phần',
  return: 'Nhận trả hoàn tất',
  extension_request: 'Gửi yêu cầu gia hạn',
  extension_approve: 'Duyệt gia hạn',
  extension_reject: 'Từ chối gia hạn',
  migration: 'Chuyển dữ liệu cũ',
};
const roleLabels = { student: 'Sinh viên', staff: 'Thủ kho', admin: 'Quản trị viên' };
const dateTime = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
const byId = (id) => document.getElementById(id);
const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const normalize = (text) => text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd').trim();
const empty = (message) => uiEmptyState(message);
const dateLabel = (date) => dateTime.format(new Date(date));
const isOverdueLoan = (loan) => Boolean(loan.summary?.isOverdue);

const rolePicker = document.querySelector('.role-picker');
const navigation = document.querySelector('.floating-nav');
const loanDialog = byId('loan-dialog');
const loanForm = byId('loan-form');
const loanDetailDialog = byId('loan-detail');
const loanDecisionForm = byId('loan-decision-form');
const loanDecisionNote = byId('loan-decision-note');
const handoverDialog = byId('handover-dialog');
const handoverForm = byId('handover-form');
const returnDialog = byId('return-dialog');
const returnForm = byId('return-form');
const extensionDialog = byId('extension-dialog');
const extensionForm = byId('extension-form');
const extensionReviewDialog = byId('extension-review-dialog');

const allDialogs = [loanDialog, loanDetailDialog, handoverDialog, returnDialog, extensionDialog, extensionReviewDialog];

let currentRole = 'student';
let dashboard;
let category = 'all';
let loanFilter = 'all';
let notificationFilter = 'all';
let highlightedLoanId = null;
let highlightTimer;
let reportData = null;
let reportFilter = { from: '', to: '', category: 'all' };
let draftLines = [];
let activeDecision;
let activeHandoverLoan = null;
let activeReturnLoan = null;
let activeExtensionLoan = null;
let activeReviewLoan = null;
let busy = false;
let toastTimer;

for (const element of document.querySelectorAll('[data-icon]')) {
  element.innerHTML = icon(element.dataset.icon);
}

byId('categories').innerHTML = uiFilterBar({
  items: Object.entries(categories).map(([key, label]) => ({ key, label })),
  activeKey: 'all',
  dataAttr: 'data-category',
});

function formatLoanTitle(loan) {
  if (!loan.lines?.length) return loan.equipmentName;
  return loan.lines
    .map((line) => (line.quantity > 1 ? `${line.equipmentName} ×${line.quantity}` : line.equipmentName))
    .join(' + ');
}

function canViewReports() {
  return Boolean(dashboard?.roleDashboard?.canViewReports);
}

function pageFromHash() {
  const key = location.hash.slice(1);
  if (!Object.hasOwn(views, key)) return 'tong-quan';
  if (key === 'bao-cao' && dashboard && !canViewReports()) return 'tong-quan';
  if (key === 'tai-khoan' && currentRole !== 'admin') return 'tong-quan';
  return key;
}

function showPage(focus = false) {
  const page = pageFromHash();
  for (const id of Object.keys(views)) byId(id).hidden = !dashboard || id !== page;
  for (const link of navigation.querySelectorAll('a')) {
    if (link.hash === `#${page}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  byId('mobile-nav-label').textContent = views[page];

  if (page === 'bao-cao' && dashboard && canViewReports() && !reportData) {
    loadReport();
  }

  if (focus && dashboard) {
    (page === 'tong-quan' ? byId('main') : byId(page).querySelector('h1')).focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

class SessionExpiredError extends Error {}

async function api(path, { method = 'GET', payload } = {}) {
  const response = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  const result = await response.json();
  if (response.status === 401 && path !== '/auth/login') {
    showLogin(result.message);
    throw new SessionExpiredError(result.message);
  }
  if (response.status === 403 && /khóa/i.test(result.message ?? '')) {
    showLogin(result.message);
    throw new SessionExpiredError(result.message);
  }
  if (!response.ok) throw new Error(result.message);
  return result;
}

// ---- Đăng nhập / đăng xuất ----
function showLogin(message = '') {
  dashboard = null;
  loanFilter = 'all';
  notificationFilter = 'all';
  reportData = null;
  byId('loan-search').value = '';
  document.body.classList.add('logged-out');
  byId('login-view').hidden = false;
  for (const id of Object.keys(views)) byId(id).hidden = true;
  byId('load-status').hidden = true;
  for (const dialogEl of allDialogs) if (dialogEl.open) dialogEl.close();
  const error = byId('login-error');
  error.textContent = message;
  error.hidden = !message;
  byId('login-username').focus();
}

function hideLogin() {
  document.body.classList.remove('logged-out');
  byId('login-view').hidden = true;
}

function notify(message, isError = false) {
  const toast = byId('toast');
  toast.textContent = message;
  toast.classList.toggle('error', isError);
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 5000);
}

function renderEquipment() {
  if (!dashboard) return;

  const query = normalize(byId('search').value);
  const filtered = dashboard.equipment.filter((item) =>
    (category === 'all' || item.category === category) && normalize(`${item.name} ${item.id}`).includes(query)
  );
  const staff = currentRole !== 'student';
  byId('catalog-count').textContent = `Hiển thị ${filtered.length} / ${dashboard.equipment.length} loại thiết bị`;
  for (const button of byId('categories').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', button.dataset.category === category);
  }

  byId('equipment-list').innerHTML = filtered.map((item) => {
    const available = item.available > 0;
    const maintenanceTag = item.maintenanceCount > 0
      ? `<div class="maintenance-tag">${item.maintenanceCount} chiếc đang bảo trì</div>`
      : '';
    return `<article class="equipment-card">
      <div class="equipment-photo ${escapeHTML(item.photo)}" aria-hidden="true"></div>
      <span class="badge ${available ? 'good' : 'attention'}"><span class="badge-dot"></span>${available ? 'Còn thiết bị' : 'Đang hết'}</span>
      <div class="equipment-info">
        <div class="metadata"><span>${categories[item.category]} · ${categoryDays[item.category]} ngày</span><span>${item.available}/${item.quantity} sẵn</span></div>
        <h3>${escapeHTML(item.name)}</h3>
        ${maintenanceTag}
        <p>${escapeHTML(item.description)}</p>
        ${staff ? '' : `<button type="button" class="button secondary small" data-request="${escapeHTML(item.id)}" ${available && !busy ? '' : 'disabled'}>${icon('plus')} Yêu cầu mượn</button>`}
      </div>
    </article>`;
  }).join('') || empty('Không tìm thấy thiết bị phù hợp.');
}

function formatRemainingLabel(hoursRemaining) {
  if (hoursRemaining === null || hoursRemaining === undefined) return '';
  if (hoursRemaining < 0) {
    const overdueHours = Math.abs(hoursRemaining);
    return overdueHours >= 24
      ? `Quá hạn ${Math.floor(overdueHours / 24)} ngày`
      : `Quá hạn ${overdueHours} giờ`;
  }
  if (hoursRemaining <= 24) {
    return hoursRemaining <= 1 ? 'Còn dưới 1 giờ' : `Còn khoảng ${hoursRemaining} giờ`;
  }
  return `Còn khoảng ${Math.ceil(hoursRemaining / 24)} ngày`;
}

function renderMetrics() {
  const roleData = dashboard.roleDashboard;
  const metrics = roleData?.metrics ?? {};
  const isManager = roleData?.role === 'staff' || roleData?.role === 'admin';

  const cards = isManager
    ? [
        { iconHtml: icon('clipboard'), value: metrics.pendingApprovalCount ?? 0, label: 'Phiếu cần duyệt' },
        { iconHtml: icon('clock'), value: metrics.overdueCount ?? 0, label: 'Phiếu quá hạn' },
        { iconHtml: icon('wrench'), value: metrics.maintenanceCount ?? 0, label: 'Thiết bị đang bảo trì' },
        { iconHtml: icon('box'), value: metrics.availableUnits ?? 0, label: 'Thiết bị sẵn sàng' },
      ]
    : [
        { iconHtml: icon('box'), value: metrics.activeBorrowedUnits ?? 0, label: 'Thiết bị đang mượn' },
        { iconHtml: icon('clock'), value: metrics.dueSoonCount ?? 0, label: 'Sắp đến hạn (≤ 24h)' },
        { iconHtml: icon('clock'), value: metrics.overdueCount ?? 0, label: 'Phiếu quá hạn' },
        { iconHtml: icon('grid'), value: metrics.availableUnits ?? 0, label: 'Thiết bị sẵn sàng' },
      ];

  const metricsEl = byId('metrics');
  metricsEl.classList.add('four-col');
  metricsEl.innerHTML = cards.map((card) => uiStatCard(card)).join('');
}

function renderRoleDashboard() {
  const container = byId('role-dashboard');
  const roleData = dashboard.roleDashboard;
  if (!roleData) {
    container.innerHTML = '';
    return;
  }

  if (roleData.role === 'student') {
    const borrowedList = roleData.borrowedItems.length
      ? `<div class="role-list">${roleData.borrowedItems.map((item) => `
          <div class="role-row">
            <div class="role-row-main">
              <div class="role-row-title">
                <code>${escapeHTML(item.unitCode)}</code>
                <span>${escapeHTML(item.equipmentName)}</span>
                ${uiStatusBadge(item.urgency, 'urgency')}
              </div>
              <div class="role-row-meta">Phiếu #${item.loanId} · Hạn trả ${dateLabel(item.dueAt)} (${formatRemainingLabel(item.hoursRemaining)})</div>
            </div>
            ${uiButton({
              label: 'Xem phiếu',
              variant: 'secondary',
              size: 'small',
              attrs: { 'data-jump-loan': item.loanId },
            })}
          </div>
        `).join('')}</div>`
      : uiEmptyState('Bạn hiện chưa mượn thiết bị nào.');

    const upcomingList = roleData.upcomingDueLoans.length
      ? `<div class="role-list">${roleData.upcomingDueLoans.map((loan) => `
          <div class="role-row">
            <div class="role-row-main">
              <div class="role-row-title">
                <span class="loan-id-tag">#${loan.loanId}</span>
                <span>${escapeHTML(loan.title)}</span>
                ${uiStatusBadge(loan.urgency, 'urgency')}
              </div>
              <div class="role-row-meta">
                Còn ${loan.unreturnedUnits} chiếc (${escapeHTML(loan.unitCodes.join(', '))}) · Hạn ${dateLabel(loan.dueAt)}
              </div>
            </div>
            ${uiButton({
              label: 'Mở phiếu',
              variant: 'secondary',
              size: 'small',
              attrs: { 'data-jump-loan': loan.loanId },
            })}
          </div>
        `).join('')}</div>`
      : uiEmptyState('Không có hạn trả nào sắp tới.');

    container.innerHTML = `<div class="role-grid">
      <section class="role-panel">
        <div class="role-panel-head">
          <div>
            <h2>Thiết bị bạn đang mượn</h2>
            <p>Danh sách từng chiếc thiết bị vật lý hiện đang giữ.</p>
          </div>
          ${uiBadge({ label: `${roleData.borrowedItems.length} chiếc`, tone: 'soft' })}
        </div>
        ${borrowedList}
      </section>
      <section class="role-panel">
        <div class="role-panel-head">
          <div>
            <h2>Hạn trả sắp tới</h2>
            <p>Ưu tiên phiếu quá hạn hoặc sắp đến hạn trong 24 giờ.</p>
          </div>
          <a class="button secondary small" href="#phieu-muon">Tất cả phiếu</a>
        </div>
        ${upcomingList}
      </section>
    </div>`;
    return;
  }

  // Dashboard cho Thủ kho (staff) và Quản trị viên (admin)
  const priorityList = roleData.priorityLoans.length
    ? `<div class="role-list">${roleData.priorityLoans.map((loan) => {
        const badge = loan.isOverdue
          ? uiStatusBadge('overdue', 'loan')
          : loan.hasPendingExtension
            ? uiBadge({ label: 'Chờ duyệt gia hạn', tone: 'attention' })
            : uiStatusBadge(loan.status, 'loan');
        return `<div class="role-row">
          <div class="role-row-main">
            <div class="role-row-title">
              <span class="loan-id-tag">#${loan.loanId}</span>
              <span>${escapeHTML(loan.title)}</span>
              ${badge}
            </div>
            <div class="role-row-meta">Người mượn: ${escapeHTML(loan.borrowerName)}${loan.dueAt ? ` · Hạn ${dateLabel(loan.dueAt)}` : ''}</div>
          </div>
          ${uiButton({
            label: 'Xử lý',
            variant: 'secondary',
            size: 'small',
            attrs: { 'data-jump-loan': loan.loanId },
          })}
        </div>`;
      }).join('')}</div>`
    : uiEmptyState('Hiện không có phiếu chờ duyệt hay quá hạn nào.');

  const maintenanceList = roleData.maintenancePreview.length
    ? `<div class="role-list">${roleData.maintenancePreview.map((record) => `
        <div class="role-row">
          <div class="role-row-main">
            <div class="role-row-title">
              <code>${escapeHTML(record.unitCode)}</code>
              <span>${escapeHTML(record.equipmentName)}</span>
              ${uiBadge({ label: issueTypeLabels[record.issueType] ?? record.issueType, tone: 'attention' })}
            </div>
            <div class="role-row-meta">${escapeHTML(record.description)} · Từ phiếu #${record.loanId}</div>
          </div>
        </div>
      `).join('')}</div>`
    : uiEmptyState('Không có thiết bị nào đang chờ bảo trì.');

  const { pendingHandoverCount = 0, pendingExtensionCount = 0 } = roleData.metrics;
  container.innerHTML = `<div class="role-grid">
    <section class="role-panel">
      <div class="role-panel-head">
        <div>
          <h2>Phiếu cần xử lý</h2>
          <p>Chờ duyệt, quá hạn và yêu cầu gia hạn · ${pendingHandoverCount} chờ bàn giao, ${pendingExtensionCount} chờ gia hạn.</p>
        </div>
        <a class="button secondary small" href="#phieu-muon">Quản lý phiếu</a>
      </div>
      ${priorityList}
    </section>
    <section class="role-panel">
      <div class="role-panel-head">
        <div>
          <h2>Bảo trì &amp; Báo cáo nhanh</h2>
          <p>Theo dõi thiết bị hỏng/thiếu phụ kiện và thống kê mượn trả.</p>
        </div>
        <a class="button primary small" href="#bao-cao">${icon('barChart')} Xem báo cáo</a>
      </div>
      ${maintenanceList}
    </section>
  </div>`;
}

function matchesLoanFilter(loan, filterKey) {
  if (filterKey === 'all') return true;
  if (filterKey === 'overdue') return isOverdueLoan(loan);
  if (filterKey === 'extension') return Boolean(loan.summary?.pendingExtension);
  return loan.status === filterKey;
}

function renderLoanFilters() {
  byId('loan-filters').innerHTML = uiFilterBar({
    items: loanFilterDefinitions.map(([key, label]) => {
      const count = dashboard.loans.filter((loan) => matchesLoanFilter(loan, key)).length;
      return { key, label, count: key === 'all' || count > 0 ? count : undefined };
    }),
    activeKey: loanFilter,
    dataAttr: 'data-loan-filter',
  });
}

function renderExtensionBox(loan, staff) {
  const ext = loan.summary?.latestExtension;
  if (!ext) return '';

  if (ext.status === 'pending') {
    return `<div class="extension-box pending">
      <div class="extension-box-head">
        <span>Yêu cầu gia hạn +${ext.extraDays} ngày · Đang chờ duyệt</span>
        <span>Hạn đề xuất: ${dateLabel(ext.proposedDueAt)}</span>
      </div>
      <p><strong>Lý do:</strong> ${escapeHTML(ext.reason)}</p>
      ${staff ? '' : '<p>Thủ kho sẽ xem xét và thông báo kết quả.</p>'}
    </div>`;
  }

  if (ext.status === 'approved') {
    return `<div class="extension-box approved">
      <div class="extension-box-head">
        <span>Đã duyệt gia hạn +${ext.extraDays} ngày</span>
        <span>${ext.reviewedAt ? dateLabel(ext.reviewedAt) : ''}</span>
      </div>
      <p><strong>Lý do:</strong> ${escapeHTML(ext.reason)}${ext.reviewNote ? ` · <strong>Ghi chú thủ kho:</strong> ${escapeHTML(ext.reviewNote)}` : ''}</p>
    </div>`;
  }

  return `<div class="extension-box rejected">
    <div class="extension-box-head">
      <span>Yêu cầu gia hạn bị từ chối</span>
      <span>${ext.reviewedAt ? dateLabel(ext.reviewedAt) : ''}</span>
    </div>
    <p><strong>Lý do gửi:</strong> ${escapeHTML(ext.reason)}${ext.reviewNote ? ` · <strong>Phản hồi:</strong> ${escapeHTML(ext.reviewNote)}` : ''}</p>
  </div>`;
}

function renderLoans() {
  const staff = currentRole === 'staff';
  const student = currentRole === 'student';
  const descriptions = {
    staff: 'Duyệt phiếu, kiểm tra bàn giao theo mã thiết bị, xử lý gia hạn và nhận trả từng chiếc.',
    student: 'Theo dõi hạn trả, tình trạng từng thiết bị và kết quả gia hạn của bạn.',
    admin: 'Xem phiếu mượn, hạn trả và lịch sử xử lý của toàn kho.',
  };
  byId('loan-description').textContent = descriptions[currentRole];
  byId('check-overdue').hidden = !staff;
  byId('new-loan').hidden = !student;
  byId('loan-search').closest('label').hidden = student;

  renderLoanFilters();
  const search = student ? '' : normalize(byId('loan-search').value);
  const filteredLoans = dashboard.loans.filter((loan) => {
    if (!matchesLoanFilter(loan, loanFilter)) return false;
    if (!search) return true;
    const keys = [
      loan.borrowerName, `#${loan.id}`,
      ...loan.lines.flatMap(({ equipmentId, equipmentName }) => [equipmentId, equipmentName]),
      ...loan.items.map(({ unitCode }) => unitCode),
    ];
    return normalize(keys.join(' ')).includes(search);
  });

  byId('loans-list').innerHTML = filteredLoans.map((loan) => {
    const summary = loan.summary ?? {};
    const late = isOverdueLoan(loan);
    const tone = late || loan.status === 'rejected'
      ? 'attention'
      : ['approved', 'returned'].includes(loan.status) ? 'good' : '';

    const badges = [
      `<span class="badge ${tone}">${late ? 'Quá hạn' : statusLabels[loan.status]}</span>`,
    ];
    if (loan.status === 'borrowed' && summary.returnedUnits > 0) {
      badges.push(`<span class="badge soft">Đã trả ${summary.returnedUnits}/${summary.totalUnits} chiếc</span>`);
    }
    if (summary.pendingExtension) {
      badges.push('<span class="badge attention">Chờ duyệt gia hạn</span>');
    } else if (summary.extensionCountApproved > 0) {
      badges.push('<span class="badge good">Đã gia hạn</span>');
    } else if (summary.latestExtension?.status === 'rejected') {
      badges.push('<span class="badge soft">Từ chối gia hạn</span>');
    }

    const unitChips = loan.items.length
      ? `<div class="unit-chips">${loan.items.map((item) => {
          const chipClass = item.status === 'returned_good'
            ? 'good'
            : item.status === 'returned_maintenance'
              ? 'maintenance'
              : item.status === 'borrowed' ? 'borrowed' : '';
          const noteHint = item.returnNote || item.handoverNote;
          return `<span class="unit-chip ${chipClass}" title="${escapeHTML(noteHint || item.equipmentName)}">
            <code>${escapeHTML(item.unitCode)}</code>
            <span>${unitStatusLabels[item.status] ?? item.status}</span>
          </span>`;
        }).join('')}</div>`
      : '';

    const dates = [`<span>Gửi lúc ${dateLabel(loan.createdAt)}</span>`];
    if (loan.handedOverAt) {
      dates.push(`<span>Bàn giao ${dateLabel(loan.handedOverAt)}</span>`);
    }
    if (loan.dueAt) {
      const duePrefix = loan.originalDueAt
        ? `<span class="due-strike">${dateLabel(loan.originalDueAt)}</span> `
        : '';
      dates.push(`<span class="${late ? 'late' : ''}">Hạn trả ${duePrefix}${dateLabel(loan.dueAt)}</span>`);
    } else if (loan.status === 'approved' && summary.policyDays) {
      dates.push(`<span>Chính sách hạn trả: ${summary.policyDays} ngày (${escapeHTML(summary.policyLabel)})</span>`);
    }
    if (loan.returnedAt) {
      dates.push(`<span>Hoàn tất ${dateLabel(loan.returnedAt)}</span>`);
    }

    const buttons = [
      `<button type="button" class="button small secondary" data-open-detail="${loan.id}" aria-label="Chi tiết phiếu #${loan.id}" ${busy ? 'disabled' : ''}>Chi tiết</button>`,
    ];
    if (staff) {
      if (loan.actions.includes('approve')) {
        buttons.push(`<button type="button" class="button small primary" data-action="approve" data-loan="${loan.id}" ${busy ? 'disabled' : ''}>Duyệt</button>`);
        buttons.push(`<button type="button" class="button small secondary" data-action="reject" data-loan="${loan.id}" ${busy ? 'disabled' : ''}>Từ chối</button>`);
      } else if (loan.status === 'approved') {
        buttons.push(`<button type="button" class="button small primary" data-open-handover="${loan.id}" ${busy ? 'disabled' : ''}>${icon('packageCheck')} Bàn giao</button>`);
      } else if (loan.status === 'borrowed') {
        buttons.push(`<button type="button" class="button small primary" data-open-return="${loan.id}" ${busy ? 'disabled' : ''}>${icon('check')} Nhận trả</button>`);
        if (summary.pendingExtension) {
          buttons.push(`<button type="button" class="button small secondary" data-open-review="${loan.id}" ${busy ? 'disabled' : ''}>${icon('calendarPlus')} Xử lý gia hạn</button>`);
        }
      }
    } else if (student && summary.canRequestExtension) {
      buttons.push(`<button type="button" class="button small secondary" data-open-extension="${loan.id}" ${busy ? 'disabled' : ''}>${icon('calendarPlus')} Xin gia hạn</button>`);
    }
    if ((staff || student) && loan.actions.includes('cancel')) {
      buttons.push(`<button type="button" class="button small secondary" data-action="cancel" data-loan="${loan.id}" ${busy ? 'disabled' : ''}>Hủy phiếu</button>`);
    }

    return `<article id="loan-card-${loan.id}" data-loan-card="${loan.id}" class="list-item ${late ? 'overdue-card' : ''} ${highlightedLoanId === loan.id ? 'loan-highlight' : ''}">
      <span class="item-icon ${late ? 'attention' : ''}" data-icon>${icon(late ? 'clock' : 'clipboard')}</span>
      <div class="item-content">
        <div class="item-title">
          <span class="loan-id-tag">#${loan.id}</span>
          <h2>${escapeHTML(formatLoanTitle(loan))}</h2>
          ${badges.join('')}
        </div>
        <p>${staff ? `<strong>${escapeHTML(loan.borrowerName)}</strong> · ` : ''}${escapeHTML(loan.purpose)}</p>
        ${unitChips}
        <p class="dates">${dates.join('')}</p>
        ${renderExtensionBox(loan, staff)}
      </div>
      ${buttons.length ? `<div class="list-actions">${buttons.join('')}</div>` : ''}
    </article>`;
  }).join('') || empty('Không có phiếu mượn nào phù hợp bộ lọc.');

  renderMaintenance();
}

function renderMaintenance() {
  const section = byId('maintenance-section');
  const staff = currentRole !== 'student';
  section.hidden = !staff;
  if (!staff) return;

  const records = dashboard.maintenance ?? [];
  const countBadge = byId('maintenance-count-badge');
  countBadge.hidden = records.length === 0;
  countBadge.textContent = `${records.length} thiết bị`;

  byId('maintenance-list').innerHTML = records.map((record) => `<article class="list-item">
    <span class="item-icon attention" data-icon>${icon('wrench')}</span>
    <div class="item-content">
      <div class="item-title">
        <span class="loan-id-tag">${escapeHTML(record.unitCode)}</span>
        <h2>${escapeHTML(record.equipmentName)}</h2>
        <span class="badge attention">${escapeHTML(issueTypeLabels[record.issueType] ?? record.issueType)}</span>
        <span class="badge soft">Chờ bảo trì</span>
      </div>
      <p>${escapeHTML(record.description)}</p>
      <p class="dates">
        <span>Từ phiếu #${record.loanId} (${escapeHTML(record.borrowerName)})</span>
        <span>Ghi nhận bởi ${escapeHTML(record.reportedByName)} lúc ${dateLabel(record.reportedAt)}</span>
      </p>
    </div>
  </article>`).join('') || empty('Hiện chưa có thiết bị nào chờ bảo trì.');
}

function notificationIconMeta(type) {
  if (type === 'overdue' || type === 'due_soon') return { iconName: 'clock', tone: 'attention' };
  if (['approved', 'returned', 'extension_approved'].includes(type)) return { iconName: 'check', tone: '' };
  if (['rejected', 'extension_rejected'].includes(type)) return { iconName: 'close', tone: 'attention' };
  return { iconName: 'bell', tone: '' };
}

function renderNotifications() {
  const allNotices = dashboard.notifications ?? [];
  const unread = allNotices.filter((notice) => !notice.readAt).length;
  byId('read-all').hidden = unread === 0;
  byId('notification-description').textContent = unread
    ? `${unread} thông báo chưa đọc trong tổng số ${allNotices.length} thông báo. Bấm vào thông báo để mở nhanh phiếu tương ứng.`
    : 'Bạn đã xem hết thông báo. Bấm vào thông báo bất kỳ để mở phiếu tương ứng.';

  const badgeText = unread > 99 ? '99+' : String(unread);
  for (const badge of document.querySelectorAll('[data-unread-badge]')) {
    badge.hidden = unread === 0;
    badge.textContent = badgeText;
  }
  document.querySelector('.header-bell').setAttribute('aria-label', unread ? `Thông báo, ${unread} chưa đọc` : 'Thông báo');

  byId('notification-filters').innerHTML = uiFilterBar({
    items: [
      { key: 'all', label: 'Tất cả', count: allNotices.length },
      { key: 'unread', label: 'Chưa đọc', count: unread },
    ],
    activeKey: notificationFilter,
    dataAttr: 'data-notification-filter',
  });

  const visibleNotices = notificationFilter === 'unread'
    ? allNotices.filter((notice) => !notice.readAt)
    : allNotices;

  byId('notifications-list').innerHTML = visibleNotices.map((notice) => {
    const { iconName, tone } = notificationIconMeta(notice.type);
    const readButton = notice.readAt
      ? ''
      : uiButton({
          label: 'Đánh dấu đã đọc',
          variant: 'secondary',
          size: 'small',
          iconHtml: icon('check'),
          disabled: busy,
          attrs: { 'data-mark-read': notice.id },
        });
    const openLoanButton = notice.loanId
      ? uiButton({
          label: `Mở phiếu #${notice.loanId}`,
          variant: 'secondary',
          size: 'small',
          iconHtml: icon('arrowRight'),
          disabled: busy,
          attrs: { 'data-open-loan': notice.loanId, 'data-open-notice': notice.id },
        })
      : '';

    return `<article class="list-item notification notification-clickable ${notice.readAt ? '' : 'unread'}" data-notice-card="${notice.id}" data-loan-id="${notice.loanId ?? ''}">
      <span class="item-icon ${tone}" data-icon>${icon(iconName)}</span>
      <div class="item-content">
        <div class="item-title">
          <h2>${escapeHTML(notice.title)}</h2>
          ${notice.readAt ? uiBadge({ label: 'Đã đọc', tone: 'soft' }) : uiBadge({ label: 'Chưa đọc', tone: 'good' })}
        </div>
        <p>${escapeHTML(notice.message)}</p>
        <p class="dates"><span>${dateLabel(notice.createdAt)}</span>${notice.loanId ? `<span>Phiếu #${notice.loanId}</span>` : ''}</p>
        <div class="notification-actions">
          ${openLoanButton}
          ${readButton}
        </div>
      </div>
    </article>`;
  }).join('') || empty(notificationFilter === 'unread' ? 'Không có thông báo chưa đọc.' : 'Chưa có thông báo.');
}

function buildReportQueryString(filter = reportFilter) {
  const params = new URLSearchParams();
  if (filter.from) params.set('from', filter.from);
  if (filter.to) params.set('to', filter.to);
  if (filter.category && filter.category !== 'all') params.set('category', filter.category);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

function renderReport() {
  const errorEl = byId('report-error');
  if (!reportData) return;
  errorEl.hidden = true;

  const { filter, summary, topEquipment, loans } = reportData;
  const rangeText = filter.from || filter.to
    ? `${filter.from || 'Đầu kỳ'} → ${filter.to || 'Hiện tại'}`
    : 'Toàn thời gian';
  byId('report-filter-caption').textContent = `Bộ lọc đang áp dụng: ${rangeText} · ${filter.categoryLabel}.`;

  byId('report-summary').innerHTML = [
    uiStatCard({ iconHtml: icon('clipboard'), value: summary.totalLoans, label: 'Tổng lượt mượn' }),
    uiStatCard({ iconHtml: icon('box'), value: summary.totalUnitsRequested, label: 'Thiết bị đăng ký mượn' }),
    uiStatCard({
      iconHtml: icon('clock'),
      value: summary.overdueLoans,
      label: 'Số phiếu quá hạn',
      sublabel: `Tỷ lệ ${summary.overdueRate}%`,
    }),
    uiStatCard({
      iconHtml: icon('check'),
      value: `${summary.activeLoans} / ${summary.returnedLoans}`,
      label: 'Đang mượn / Đã trả',
    }),
  ].join('');

  const maxLoans = Math.max(1, ...topEquipment.map((item) => item.loanCount));
  byId('report-top-equipment').innerHTML = uiTable({
    ariaLabel: 'Bảng thiết bị được mượn nhiều nhất',
    emptyMessage: 'Không có lượt mượn nào trong bộ lọc này.',
    columns: [
      { key: 'equipmentId', label: 'Mã loại', render: (row) => `<code>${escapeHTML(row.equipmentId)}</code>` },
      {
        key: 'equipmentName',
        label: 'Thiết bị',
        render: (row) => {
          const width = Math.max(12, Math.round((row.loanCount / maxLoans) * 100));
          return `<div class="rank-cell"><strong>${escapeHTML(row.equipmentName)}</strong><div class="rank-bar"><div class="rank-bar-fill" style="width:${width}%"></div></div></div>`;
        },
      },
      { key: 'categoryLabel', label: 'Nhóm', render: (row) => uiBadge({ label: row.categoryLabel, tone: 'soft' }) },
      { key: 'loanCount', label: 'Lượt mượn', align: 'right', render: (row) => `<strong>${row.loanCount}</strong>` },
      { key: 'totalQuantity', label: 'Tổng chiếc', align: 'right', render: (row) => `${row.totalQuantity}` },
    ],
    rows: topEquipment,
  });

  byId('report-loans-table').innerHTML = uiTable({
    ariaLabel: 'Danh sách phiếu trong bộ lọc báo cáo',
    emptyMessage: 'Không có phiếu mượn nào trong bộ lọc này.',
    columns: [
      {
        key: 'id',
        label: 'Phiếu',
        render: (row) => uiButton({
          label: `#${row.id}`,
          variant: 'secondary',
          size: 'small',
          attrs: { 'data-jump-loan': row.id },
        }),
      },
      { key: 'borrowerName', label: 'Người mượn' },
      { key: 'equipmentSummary', label: 'Thiết bị' },
      {
        key: 'status',
        label: 'Trạng thái',
        render: (row) => (row.isOverdue ? uiStatusBadge('overdue', 'loan') : uiStatusBadge(row.status, 'loan')),
      },
      { key: 'createdAt', label: 'Ngày tạo', render: (row) => dateLabel(row.createdAt) },
      { key: 'dueAt', label: 'Hạn trả', render: (row) => (row.dueAt ? dateLabel(row.dueAt) : '—') },
    ],
    rows: loans,
  });
}

async function loadReport() {
  if (!canViewReports()) return;
  const errorEl = byId('report-error');
  try {
    reportData = await api(`/reports${buildReportQueryString()}`);
    errorEl.hidden = true;
    renderReport();
  } catch (failure) {
    errorEl.textContent = failure.message;
    errorEl.hidden = false;
  }
}

async function exportReportCsv() {
  if (!canViewReports()) return;
  const errorEl = byId('report-error');
  errorEl.hidden = true;
  const response = await fetch(`/api/reports/export.csv${buildReportQueryString()}`, {
    credentials: 'same-origin',
  });
  if (!response.ok) {
    const failed = await response.json().catch(() => ({ message: 'Không thể xuất tệp CSV.' }));
    if (response.status === 401 || (response.status === 403 && /khóa/i.test(failed.message ?? ''))) {
      showLogin(failed.message);
      throw new SessionExpiredError(failed.message);
    }
    throw new Error(failed.message);
  }
  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const match = /filename="([^"]+)"/i.exec(disposition);
  const filename = match ? match[1] : 'bao-cao-muon-tra.csv';

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  notify(`Đã xuất tệp ${filename}.`);
}

function jumpToLoan(loanId) {
  if (!dashboard) return;
  const target = dashboard.loans.find((loan) => loan.id === loanId);
  if (!target) {
    notify(`Không tìm thấy phiếu #${loanId} trong danh sách hiện tại.`, true);
    return;
  }
  if (!matchesLoanFilter(target, loanFilter)) {
    loanFilter = 'all';
  }
  highlightedLoanId = loanId;
  clearTimeout(highlightTimer);
  highlightTimer = setTimeout(() => {
    highlightedLoanId = null;
    document.querySelector('.loan-highlight')?.classList.remove('loan-highlight');
  }, 4500);

  if (location.hash !== '#phieu-muon') {
    location.hash = 'phieu-muon';
  } else {
    showPage();
  }
  renderLoans();
  requestAnimationFrame(() => {
    const card = byId(`loan-card-${loanId}`);
    card?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' });
  });
}

function renderDashboard() {
  const { name, role, username, studentCode } = dashboard.user;
  currentRole = role;
  hideLogin();
  byId('user-name').textContent = name;
  byId('user-role').textContent = roleLabels[role] ?? role;
  byId('avatar').textContent = name.split(' ').map((word) => word[0]).join('').slice(0, 3);
  byId('account-detail').textContent = `@${username}${studentCode ? ` · ${studentCode}` : ''}`;
  rolePicker.querySelector('summary').setAttribute('aria-label', `${name}, ${roleLabels[role] ?? role}. Mở menu tài khoản`);
  byId('nav-reports').hidden = !canViewReports();
  byId('nav-accounts').hidden = role !== 'admin';
  renderMetrics();
  renderRoleDashboard();
  renderEquipment();
  renderLoans();
  renderNotifications();
  byId('load-status').hidden = true;
  showPage();
  if (pageFromHash() === 'bao-cao' && canViewReports()) loadReport();
  if (role === 'admin') loadAccounts();
}

async function refresh() {
  dashboard = await api('/dashboard');
  renderDashboard();
}

function syncBusyButtons() {
  const controls = document.querySelectorAll(
    '#logout-btn, [data-action], [data-open-detail], [data-open-handover], [data-open-return], [data-open-extension], [data-open-review], [data-close-dialog], [data-mark-read], [data-open-loan], #new-loan, #check-overdue, #read-all, #export-csv-btn, #report-reset-btn, #approve-extension-btn, #reject-extension-btn, dialog button[type="submit"]'
  );
  for (const button of controls) button.disabled = busy;
  if (dashboard) {
    for (const button of document.querySelectorAll('[data-request]')) {
      button.disabled = busy || !dashboard.equipment.find((item) => item.id === button.dataset.request)?.available;
    }
  }
  syncAddLoanLine();
}

async function perform(work, onError = (error) => notify(error.message, true)) {
  if (busy) return;
  busy = true;
  syncBusyButtons();
  try {
    await work();
  } catch (error) {
    if (!(error instanceof SessionExpiredError)) onError(error);
  } finally {
    busy = false;
    syncBusyButtons();
  }
}

async function updateDashboardAfterChange(message) {
  try {
    await refresh();
    notify(message);
  } catch {
    notify(`${message} Tải lại trang để cập nhật dữ liệu.`, true);
  }
}

function renderDraftLines() {
  const availableItems = dashboard.equipment.filter((item) => item.available > 0);
  const selectedIds = new Set(draftLines.map((line) => line.equipmentId));
  byId('loan-lines-builder').innerHTML = draftLines.map((line, index) => {
    const selected = dashboard.equipment.find((item) => item.id === line.equipmentId) ?? availableItems[0];
    const maxQty = Math.min(50, selected?.available ?? 1);
    const options = availableItems.map((item) =>
      `<option value="${escapeHTML(item.id)}" ${item.id === line.equipmentId ? 'selected' : selectedIds.has(item.id) ? 'disabled' : ''}>${escapeHTML(item.name)}</option>`
    ).join('');
    return `<div class="line-row" data-line-index="${index}">
      <select data-line-equipment aria-label="Chọn thiết bị">${options}</select>
      <input type="number" data-line-qty required min="1" max="${maxQty}" value="${Math.min(line.quantity, maxQty)}" aria-label="Số lượng">
      <button type="button" class="icon-button small-icon" data-remove-line="${index}" aria-label="Xóa dòng" ${draftLines.length === 1 ? 'disabled' : ''}>${icon('trash')}</button>
      <small class="loan-line-stock">${escapeHTML(line.equipmentId)} · ${selected.available} chiếc khả dụng</small>
    </div>`;
  }).join('');

  const daysList = draftLines
    .map((line) => dashboard.equipment.find((item) => item.id === line.equipmentId))
    .filter(Boolean)
    .map((item) => categoryDays[item.category]);
  const shortestDays = daysList.length ? Math.min(...daysList) : 0;
  byId('loan-policy-preview').textContent = shortestDays
    ? `Hạn trả dự kiến khi bàn giao: ${shortestDays} ngày`
    : '';
  syncAddLoanLine();
}

function syncAddLoanLine() {
  const available = dashboard?.equipment.filter((item) => item.available > 0).length ?? 0;
  byId('add-loan-line').disabled = busy || draftLines.length >= available;
}

function openLoanDialog(item) {
  if (!item) {
    notify('Kho hiện không có thiết bị khả dụng.', true);
    return;
  }
  loanForm.reset();
  byId('form-error').hidden = true;
  draftLines = [{ equipmentId: item.id, quantity: 1 }];
  renderDraftLines();
  loanDialog.showModal();
  byId('purpose').focus();
}

function renderLoanDetail(loan) {
  byId('loan-detail-title').textContent = `Chi tiết phiếu #${loan.id}`;
  const lines = loan.lines.map((line) => {
    const codes = loan.items.filter((item) => item.equipmentId === line.equipmentId)
      .map((item) => escapeHTML(item.unitCode));
    return `<li><strong>${escapeHTML(line.equipmentName)} ×${line.quantity}</strong>
      <small>${escapeHTML(line.equipmentId)}${codes.length ? ` · ${codes.join(', ')}` : ''}</small></li>`;
  }).join('');
  const history = loan.history.map((entry) => {
    const state = entry.fromStatus && entry.fromStatus !== entry.toStatus
      ? `${statusLabels[entry.fromStatus]} → ${statusLabels[entry.toStatus]}` : statusLabels[entry.toStatus];
    return `<li><strong>${loanHistoryLabels[entry.action]}</strong>
      <small>${state}${entry.actorName ? ` · ${escapeHTML(entry.actorName)}` : ''}</small>
      <time datetime="${escapeHTML(entry.occurredAt)}">${dateLabel(entry.occurredAt)}</time>
      ${entry.note ? `<p>${escapeHTML(entry.note)}</p>` : ''}</li>`;
  }).join('');

  byId('loan-detail-body').innerHTML = `
    <p><strong>${statusLabels[loan.status]}</strong> · ${escapeHTML(loan.borrowerName)}</p>
    <p>${escapeHTML(loan.purpose)}</p>
    <section class="loan-detail-section"><h3>Thiết bị trong phiếu</h3><ul class="loan-detail-lines">${lines}</ul></section>
    <section class="loan-detail-section"><h3>Lịch sử xử lý</h3><ol class="loan-detail-lines">${history}</ol></section>`;
}

function openLoanDetail(id, action) {
  return perform(async () => {
    const loan = await api(`/loans/${id}`);
    renderLoanDetail(loan);
    activeDecision = loan.actions.includes(action) ? { id, action } : null;
    loanDecisionForm.reset();
    loanDecisionForm.hidden = !activeDecision;
    byId('loan-decision-error').hidden = true;
    loanDecisionNote.required = action === 'reject';
    byId('loan-decision-label').textContent = loanDecisionNote.required ? 'Lý do từ chối' : 'Ghi chú hủy phiếu (không bắt buộc)';
    byId('loan-decision-submit').textContent = action ? actionLabels[action][0] : 'Xác nhận';
    loanDetailDialog.showModal();
    (activeDecision ? loanDecisionNote : byId('loan-detail-title')).focus();
  });
}

function openHandoverDialog(loan) {
  activeHandoverLoan = loan;
  byId('handover-error').hidden = true;
  byId('handover-meta').innerHTML = `Phiếu <strong>#${loan.id}</strong> · Người mượn: <strong>${escapeHTML(loan.borrowerName)}</strong> · ${escapeHTML(loan.purpose)}`;
  const policyDays = loan.summary?.policyDays ?? 3;
  const distinctCategories = [...new Set(loan.items.map((item) => `${categories[item.category]} (${categoryDays[item.category]} ngày)`))];
  byId('handover-policy').innerHTML = `<strong>Chính sách hạn trả (Strategy):</strong> Áp dụng <strong>${policyDays} ngày</strong> kể từ lúc bàn giao` +
    (distinctCategories.length > 1
      ? ` — lấy hạn ngắn nhất giữa các nhóm: ${escapeHTML(distinctCategories.join(', '))}.`
      : ` (${escapeHTML(distinctCategories[0] ?? '')}).`);

  const reserved = loan.items.filter((item) => item.status === 'reserved');
  byId('handover-items').innerHTML = reserved.map((item) => `<div class="inspection-card" data-handover-item="${item.id}">
    <div class="inspection-header">
      <strong><code>${escapeHTML(item.unitCode)}</code> · ${escapeHTML(item.equipmentName)}</strong>
      <span class="badge soft">${categories[item.category]} · ${categoryDays[item.category]} ngày</span>
    </div>
    <div class="inspection-fields">
      <div class="full-span">
        <label class="checkbox-inline">
          <input type="checkbox" data-field="accessoriesOk" checked>
          <span>Đã kiểm tra đủ phụ kiện đi kèm</span>
        </label>
      </div>
      <div>
        <label>Tình trạng trước khi giao
          <select data-field="condition">
            <option value="good">Tốt · Nguyên vẹn</option>
            <option value="minor_wear">Trầy xước nhẹ · Vẫn dùng tốt</option>
          </select>
        </label>
      </div>
      <div>
        <label>Ghi chú bàn giao
          <input type="text" data-field="note" maxlength="240" placeholder="Ví dụ: Đủ pin, sạc, túi đựng">
        </label>
      </div>
    </div>
  </div>`).join('');

  handoverDialog.showModal();
}

function updateReturnDialogVisuals() {
  if (!activeReturnLoan) return;
  const unreturned = activeReturnLoan.items.filter((item) => item.status === 'borrowed');
  const cards = returnDialog.querySelectorAll('[data-return-item]');
  let selectedCount = 0;
  let goodCount = 0;
  let maintenanceCount = 0;

  for (const card of cards) {
    const checked = card.querySelector('[data-field="selected"]').checked;
    card.classList.toggle('unchecked', !checked);
    const fields = card.querySelector('.inspection-fields');
    fields.hidden = !checked;
    const noteInput = card.querySelector('[data-field="note"]');

    if (!checked) {
      noteInput.required = false;
      continue;
    }
    selectedCount += 1;

    const accessoriesStatus = card.querySelector('[data-field="accessoriesStatus"]').value;
    const condition = card.querySelector('[data-field="condition"]').value;
    const needsMaintenance = condition === 'damaged' || accessoriesStatus === 'missing';
    const destPill = card.querySelector('[data-destination-pill]');

    if (needsMaintenance) {
      maintenanceCount += 1;
      destPill.className = 'badge attention';
      destPill.textContent = '→ Chuyển bảo trì (không cộng tồn)';
      noteInput.required = true;
      noteInput.placeholder = 'Bắt buộc ghi rõ lỗi hỏng hoặc phụ kiện bị thiếu';
    } else {
      goodCount += 1;
      destPill.className = 'badge good';
      destPill.textContent = '→ Về kho sẵn sàng (+1 tồn)';
      noteInput.required = false;
      noteInput.placeholder = 'Ghi chú tùy chọn khi nhận trả';
    }
  }

  const remainingAfter = unreturned.length - selectedCount;
  const bar = byId('return-summary-bar');
  if (selectedCount === 0) {
    bar.innerHTML = '<strong>Chưa chọn thiết bị nào.</strong> Hãy tích chọn ít nhất 1 mã thiết bị đang nhận trả.';
  } else if (remainingAfter === 0) {
    bar.innerHTML = `<strong>Hoàn tất phiếu:</strong> Nhận trả ${selectedCount}/${unreturned.length} chiếc cuối cùng (${goodCount} về kho, ${maintenanceCount} chuyển bảo trì). Phiếu sẽ chuyển sang <strong>Đã trả</strong>.`;
  } else {
    bar.innerHTML = `<strong>Nhận trả một phần:</strong> Xử lý ${selectedCount}/${unreturned.length} chiếc (${goodCount} về kho, ${maintenanceCount} chuyển bảo trì). Còn ${remainingAfter} chiếc chưa trả nên phiếu giữ trạng thái <strong>Đang mượn</strong>.`;
  }
}

function openReturnDialog(loan) {
  activeReturnLoan = loan;
  byId('return-error').hidden = true;
  const unreturned = loan.items.filter((item) => item.status === 'borrowed');
  const returned = loan.items.filter((item) => item.status !== 'borrowed');

  byId('return-meta').innerHTML = `Phiếu <strong>#${loan.id}</strong> · Người mượn: <strong>${escapeHTML(loan.borrowerName)}</strong> · Còn <strong>${unreturned.length}/${loan.items.length}</strong> chiếc chưa trả.`;

  byId('return-items').innerHTML = unreturned.map((item) => `<div class="inspection-card" data-return-item="${item.id}">
    <div class="inspection-header">
      <label class="inspection-toggle">
        <input type="checkbox" data-field="selected" checked>
        <code>${escapeHTML(item.unitCode)}</code>
        <span>${escapeHTML(item.equipmentName)}</span>
      </label>
      <span class="badge good" data-destination-pill>→ Về kho sẵn sàng (+1 tồn)</span>
    </div>
    ${item.handoverNote ? `<p class="inspection-sub">Ghi chú lúc bàn giao: ${escapeHTML(item.handoverNote)}</p>` : ''}
    <div class="inspection-fields">
      <div>
        <label>Phụ kiện khi trả
          <select data-field="accessoriesStatus">
            <option value="complete">Đủ phụ kiện</option>
            <option value="missing">Thiếu phụ kiện</option>
          </select>
        </label>
      </div>
      <div>
        <label>Tình trạng thiết bị
          <select data-field="condition">
            <option value="good">Hoạt động tốt</option>
            <option value="damaged">Hỏng / Lỗi</option>
          </select>
        </label>
      </div>
      <div class="full-span">
        <label>Ghi chú tình trạng / phụ kiện thiếu
          <input type="text" data-field="note" maxlength="240" placeholder="Ghi chú tùy chọn khi nhận trả">
        </label>
      </div>
    </div>
  </div>`).join('');

  const alreadyEl = byId('return-already-done');
  if (returned.length > 0) {
    alreadyEl.hidden = false;
    alreadyEl.innerHTML = `<strong>Đã xử lý trước đó:</strong> ${returned.map((item) =>
      `${escapeHTML(item.unitCode)} (${unitStatusLabels[item.status] ?? item.status})`
    ).join(', ')}`;
  } else {
    alreadyEl.hidden = true;
  }

  updateReturnDialogVisuals();
  returnDialog.showModal();
}

function openExtensionDialog(loan) {
  activeExtensionLoan = loan;
  extensionForm.reset();
  byId('extension-error').hidden = true;
  const extraDays = loan.summary?.policyDays ?? 3;
  const projected = new Date(Date.parse(loan.dueAt) + extraDays * 86_400_000).toISOString();
  const codes = loan.items.map((item) => item.unitCode).join(', ');

  byId('extension-meta').innerHTML = `Phiếu <strong>#${loan.id}</strong> (${escapeHTML(codes)}) · ${escapeHTML(formatLoanTitle(loan))}`;
  byId('extension-policy').innerHTML = `<strong>Hạn trả hiện tại:</strong> ${dateLabel(loan.dueAt)}<br>` +
    `<strong>Hạn mới dự kiến (+${extraDays} ngày theo Strategy):</strong> ${dateLabel(projected)}<br>` +
    `Mỗi phiếu được gia hạn tối đa 1 lần và cần gửi trước hạn trả.`;

  extensionDialog.showModal();
  byId('extension-reason').focus();
}

function openExtensionReviewDialog(loan) {
  const ext = loan.summary?.pendingExtension;
  if (!ext) return;
  activeReviewLoan = { loan, extension: ext };
  byId('extension-review-error').hidden = true;
  byId('extension-review-note').value = '';
  const codes = loan.items.map((item) => item.unitCode).join(', ');

  byId('extension-review-meta').innerHTML = `Phiếu <strong>#${loan.id}</strong> · Người mượn: <strong>${escapeHTML(loan.borrowerName)}</strong> (${escapeHTML(codes)})`;
  byId('extension-review-detail').innerHTML = `<strong>Lý do sinh viên gửi:</strong> ${escapeHTML(ext.reason)}<br>` +
    `<strong>Hạn hiện tại:</strong> ${dateLabel(ext.previousDueAt)} → <strong>Hạn đề xuất (+${ext.extraDays} ngày):</strong> ${dateLabel(ext.proposedDueAt)}`;

  extensionReviewDialog.showModal();
  byId('extension-review-note').focus();
}

function setNavExpanded(expanded) {
  navigation.classList.toggle('expanded', expanded);
  byId('nav-toggle').setAttribute('aria-expanded', String(expanded));
}

byId('nav-toggle').addEventListener('click', () => setNavExpanded(!navigation.classList.contains('expanded')));
byId('nav-links').addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (link) {
    setNavExpanded(false);
    if (link.hash === location.hash) showPage(true);
  }
});

document.addEventListener('click', (event) => {
  if (!navigation.contains(event.target)) setNavExpanded(false);
  if (!rolePicker.contains(event.target)) rolePicker.open = false;

  const closeBtn = event.target.closest('[data-close-dialog]');
  if (closeBtn && !busy) {
    byId(closeBtn.dataset.closeDialog)?.close();
  }
});

for (const dialogEl of allDialogs) {
  dialogEl.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (navigation.classList.contains('expanded')) {
    setNavExpanded(false);
    byId('nav-toggle').focus();
  }
  if (rolePicker.open) {
    rolePicker.open = false;
    rolePicker.querySelector('summary').focus();
  }
});

window.addEventListener('hashchange', () => showPage(true));
document.querySelector('.skip-link').addEventListener('click', (event) => {
  event.preventDefault();
  byId('main').focus();
});

rolePicker.addEventListener('click', (event) => {
  const button = event.target.closest('#logout-btn');
  if (!button) return;
  rolePicker.open = false;
  perform(async () => {
    await api('/auth/logout', { method: 'POST' });
    showLogin();
    notify('Bạn đã đăng xuất.');
  });
});

byId('login-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const error = byId('login-error');
  error.hidden = true;
  const submit = event.target.querySelector('button[type="submit"]');
  submit.disabled = true;
  (async () => {
    try {
      await api('/auth/login', {
        method: 'POST',
        payload: { username: byId('login-username').value, password: byId('login-password').value },
      });
      byId('login-password').value = '';
      location.hash = '';
      await refresh();
      notify(`Xin chào ${dashboard.user.name}.`);
    } catch (failure) {
      error.textContent = failure.message;
      error.hidden = false;
      byId('login-password').select();
    } finally {
      submit.disabled = false;
    }
  })();
});

// ---- Quản lý tài khoản (quản trị viên) ----
let accountSearchTimer;
async function loadAccounts() {
  try {
    const list = await api(`/accounts?q=${encodeURIComponent(byId('account-search').value)}`);
    renderAccounts(list);
  } catch (error) {
    if (!(error instanceof SessionExpiredError)) notify(error.message, true);
  }
}

function renderAccounts(list) {
  const meId = dashboard?.user.id;
  byId('account-count').textContent = `${list.length} tài khoản`;
  byId('accounts-list').innerHTML = list.map((acc) => {
    const locked = acc.status === 'locked';
    const self = acc.id === meId;
    const roleOptions = Object.entries(roleLabels)
      .map(([key, label]) => `<option value="${key}" ${key === acc.role ? 'selected' : ''}>${label}</option>`).join('');
    return `<article class="list-item account-row ${locked ? 'locked' : ''}">
      <span class="item-icon ${locked ? 'attention' : ''}" data-icon>${icon(acc.role === 'student' ? 'user' : 'shield')}</span>
      <div class="item-content">
        <div class="item-title">
          <h2>${escapeHTML(acc.name)}</h2>
          <span class="badge ${locked ? 'attention' : 'good'}"><span class="badge-dot"></span>${locked ? 'Đã khóa' : 'Hoạt động'}</span>
          ${self ? '<span class="badge soft">Bạn</span>' : ''}
        </div>
        <p class="dates"><span>@${escapeHTML(acc.username)}</span>${acc.studentCode ? `<span>MSSV ${escapeHTML(acc.studentCode)}</span>` : ''}<span>${roleLabels[acc.role]}</span></p>
      </div>
      <div class="list-actions">
        <select class="account-role" data-account-role="${escapeHTML(acc.id)}" aria-label="Vai trò của ${escapeHTML(acc.name)}" ${self ? 'disabled' : ''}>${roleOptions}</select>
        ${self ? '' : `<button type="button" class="button small secondary" data-account-${locked ? 'unlock' : 'lock'}="${escapeHTML(acc.id)}">${locked ? 'Mở khóa' : 'Khóa'}</button>`}
      </div>
    </article>`;
  }).join('') || empty('Không tìm thấy tài khoản phù hợp.');
}

byId('account-search').addEventListener('input', () => {
  clearTimeout(accountSearchTimer);
  accountSearchTimer = setTimeout(loadAccounts, 250);
});

byId('accounts-list').addEventListener('click', (event) => {
  const lockBtn = event.target.closest('[data-account-lock]');
  const unlockBtn = event.target.closest('[data-account-unlock]');
  const target = lockBtn ?? unlockBtn;
  if (!target) return;
  const id = lockBtn ? lockBtn.dataset.accountLock : unlockBtn.dataset.accountUnlock;
  if (lockBtn && !confirm('Khóa tài khoản này? Mọi phiên đang mở của tài khoản sẽ mất quyền truy cập.')) return;
  perform(async () => {
    const acc = await api(`/accounts/${encodeURIComponent(id)}/${lockBtn ? 'lock' : 'unlock'}`, { method: 'POST' });
    notify(lockBtn ? `Đã khóa tài khoản ${acc.name}.` : `Đã mở khóa tài khoản ${acc.name}.`);
    await loadAccounts();
  });
});

byId('accounts-list').addEventListener('change', (event) => {
  const select = event.target.closest('[data-account-role]');
  if (!select) return;
  perform(async () => {
    const acc = await api(`/accounts/${encodeURIComponent(select.dataset.accountRole)}/role`, {
      method: 'POST', payload: { role: select.value },
    });
    notify(`Đã đổi vai trò của ${acc.name} thành ${roleLabels[acc.role].toLowerCase()}.`);
  }, (error) => notify(error.message, true)).finally(loadAccounts);
});

byId('account-new-role').addEventListener('change', () => {
  byId('account-new-code-field').hidden = byId('account-new-role').value !== 'student';
});

byId('account-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const error = byId('account-form-error');
  error.hidden = true;
  const form = event.target;
  perform(async () => {
    const acc = await api('/accounts', {
      method: 'POST',
      payload: {
        username: byId('account-new-username').value,
        name: byId('account-new-name').value,
        role: byId('account-new-role').value,
        studentCode: byId('account-new-role').value === 'student' ? byId('account-new-code').value : null,
        password: byId('account-new-password').value,
      },
    });
    form.reset();
    byId('account-new-code-field').hidden = false;
    notify(`Đã tạo tài khoản ${acc.username}.`);
    await loadAccounts();
  }, (failure) => {
    error.textContent = failure.message;
    error.hidden = false;
  });
});

byId('browse-catalog').addEventListener('click', () => {
  byId('catalog-heading').focus({ preventScroll: true });
  byId('catalog').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
});
byId('search').addEventListener('input', renderEquipment);
byId('categories').addEventListener('click', (event) => {
  const button = event.target.closest('[data-category]');
  if (!button) return;
  category = button.dataset.category;
  renderEquipment();
});

byId('loan-filters').addEventListener('click', (event) => {
  const button = event.target.closest('[data-loan-filter]');
  if (!button) return;
  loanFilter = button.dataset.loanFilter;
  renderLoans();
});
byId('loan-search').addEventListener('input', renderLoans);
byId('new-loan').addEventListener('click', () => openLoanDialog(dashboard.equipment.find((item) => item.available > 0)));

byId('equipment-list').addEventListener('click', (event) => {
  const button = event.target.closest('[data-request]');
  if (!button || busy) return;
  const item = dashboard.equipment.find((equipment) => equipment.id === button.dataset.request);
  if (item?.available) openLoanDialog(item);
});

byId('add-loan-line').addEventListener('click', () => {
  const availableItems = dashboard.equipment.filter((item) => item.available > 0);
  if (!availableItems.length) return;
  const usedIds = new Set(draftLines.map((line) => line.equipmentId));
  const next = availableItems.find((item) => !usedIds.has(item.id));
  if (!next) return;
  draftLines.push({ equipmentId: next.id, quantity: 1 });
  renderDraftLines();
});

byId('loan-lines-builder').addEventListener('change', (event) => {
  const row = event.target.closest('[data-line-index]');
  if (!row) return;
  const index = Number(row.dataset.lineIndex);
  if (event.target.matches('[data-line-qty]')) {
    draftLines[index].quantity = event.target.valueAsNumber;
    return;
  }
  draftLines[index] = {
    equipmentId: row.querySelector('[data-line-equipment]').value,
    quantity: 1,
  };
  renderDraftLines();
  byId('loan-lines-builder').querySelectorAll('[data-line-equipment]')[index].focus();
});

byId('loan-lines-builder').addEventListener('click', (event) => {
  const removeBtn = event.target.closest('[data-remove-line]');
  if (!removeBtn || draftLines.length <= 1) return;
  draftLines.splice(Number(removeBtn.dataset.removeLine), 1);
  renderDraftLines();
});

loanForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const error = byId('form-error');
  error.hidden = true;

  const items = Array.from(byId('loan-lines-builder').querySelectorAll('[data-line-index]')).map((row) => ({
    equipmentId: row.querySelector('[data-line-equipment]').value,
    quantity: Number(row.querySelector('[data-line-qty]').value),
  }));

  perform(async () => {
    await api('/loans', {
      method: 'POST',
      payload: { items, purpose: byId('purpose').value },
    });
    loanDialog.close();
    loanFilter = 'all';
    await updateDashboardAfterChange('Đã gửi yêu cầu mượn.');
    location.hash = 'phieu-muon';
  }, (failure) => {
    error.textContent = failure.message;
    error.hidden = false;
  });
});

byId('loans-list').addEventListener('click', (event) => {
  const detailBtn = event.target.closest('[data-open-detail]');
  if (detailBtn) {
    openLoanDetail(detailBtn.dataset.openDetail);
    return;
  }

  const handoverBtn = event.target.closest('[data-open-handover]');
  if (handoverBtn) {
    const loan = dashboard.loans.find((item) => item.id === Number(handoverBtn.dataset.openHandover));
    if (loan) openHandoverDialog(loan);
    return;
  }

  const returnBtn = event.target.closest('[data-open-return]');
  if (returnBtn) {
    const loan = dashboard.loans.find((item) => item.id === Number(returnBtn.dataset.openReturn));
    if (loan) openReturnDialog(loan);
    return;
  }

  const extensionBtn = event.target.closest('[data-open-extension]');
  if (extensionBtn) {
    const loan = dashboard.loans.find((item) => item.id === Number(extensionBtn.dataset.openExtension));
    if (loan) openExtensionDialog(loan);
    return;
  }

  const reviewBtn = event.target.closest('[data-open-review]');
  if (reviewBtn) {
    const loan = dashboard.loans.find((item) => item.id === Number(reviewBtn.dataset.openReview));
    if (loan) openExtensionReviewDialog(loan);
    return;
  }

  const actionBtn = event.target.closest('[data-action]');
  if (!actionBtn) return;
  const { loan, action } = actionBtn.dataset;
  if (action === 'reject' || action === 'cancel') {
    openLoanDetail(loan, action);
    return;
  }

  perform(async () => {
    await api(`/loans/${loan}/actions`, { method: 'POST', payload: { action } });
    await updateDashboardAfterChange(actionLabels[action][1]);
  });
});

loanDecisionForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const { id, action } = activeDecision;
  const error = byId('loan-decision-error');
  error.hidden = true;
  perform(async () => {
    await api(`/loans/${id}/actions`, { method: 'POST', payload: { action, note: loanDecisionNote.value } });
    loanDetailDialog.close();
    await updateDashboardAfterChange(actionLabels[action][1]);
  }, (failure) => {
    error.textContent = failure.message;
    error.hidden = false;
  });
});

handoverForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!activeHandoverLoan) return;
  const error = byId('handover-error');
  error.hidden = true;

  const items = Array.from(byId('handover-items').querySelectorAll('[data-handover-item]')).map((card) => ({
    loanItemId: Number(card.dataset.handoverItem),
    accessoriesOk: card.querySelector('[data-field="accessoriesOk"]').checked,
    condition: card.querySelector('[data-field="condition"]').value,
    note: card.querySelector('[data-field="note"]').value,
  }));

  perform(async () => {
    const updated = await api(`/loans/${activeHandoverLoan.id}/handover`, {
      method: 'POST',
      payload: { items },
    });
    handoverDialog.close();
    await updateDashboardAfterChange(`Đã bàn giao phiếu #${updated.id}. Hạn trả: ${dateLabel(updated.dueAt)}.`);
  }, (failure) => {
    error.textContent = failure.message;
    error.hidden = false;
  });
});

byId('handover-items').addEventListener('change', (event) => {
  const card = event.target.closest('[data-handover-item]');
  if (!card) return;
  const accessoriesOk = card.querySelector('[data-field="accessoriesOk"]').checked;
  const condition = card.querySelector('[data-field="condition"]').value;
  const noteInput = card.querySelector('[data-field="note"]');
  const needNote = !accessoriesOk || condition === 'minor_wear';
  noteInput.placeholder = needNote
    ? 'Bắt buộc ghi rõ tình trạng hoặc phụ kiện trước khi giao'
    : 'Ví dụ: Đủ pin, sạc, túi đựng';
});

byId('return-items').addEventListener('change', updateReturnDialogVisuals);

returnForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!activeReturnLoan) return;
  const error = byId('return-error');
  error.hidden = true;

  const items = Array.from(byId('return-items').querySelectorAll('[data-return-item]'))
    .filter((card) => card.querySelector('[data-field="selected"]').checked)
    .map((card) => ({
      loanItemId: Number(card.dataset.returnItem),
      accessoriesStatus: card.querySelector('[data-field="accessoriesStatus"]').value,
      condition: card.querySelector('[data-field="condition"]').value,
      note: card.querySelector('[data-field="note"]').value,
    }));

  if (!items.length) {
    error.textContent = 'Vui lòng chọn ít nhất một thiết bị để nhận trả.';
    error.hidden = false;
    return;
  }

  perform(async () => {
    const updated = await api(`/loans/${activeReturnLoan.id}/returns`, {
      method: 'POST',
      payload: { items },
    });
    returnDialog.close();
    const message = updated.status === 'returned'
      ? `Đã hoàn tất nhận trả phiếu #${updated.id}.`
      : `Đã nhận trả ${items.length} thiết bị (còn ${updated.summary.unreturnedUnits} chiếc chưa trả).`;
    await updateDashboardAfterChange(message);
  }, (failure) => {
    error.textContent = failure.message;
    error.hidden = false;
  });
});

extensionForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!activeExtensionLoan) return;
  const error = byId('extension-error');
  error.hidden = true;

  perform(async () => {
    await api(`/loans/${activeExtensionLoan.id}/extensions`, {
      method: 'POST',
      payload: { reason: byId('extension-reason').value },
    });
    extensionDialog.close();
    await updateDashboardAfterChange('Đã gửi yêu cầu gia hạn cho thủ kho.');
  }, (failure) => {
    error.textContent = failure.message;
    error.hidden = false;
  });
});

function submitExtensionReview(decision) {
  if (!activeReviewLoan) return;
  const error = byId('extension-review-error');
  error.hidden = true;

  perform(async () => {
    const { loan, extension } = activeReviewLoan;
    const updated = await api(`/loans/${loan.id}/extensions/${extension.id}/review`, {
      method: 'POST',
      payload: { decision, reviewNote: byId('extension-review-note').value },
    });
    extensionReviewDialog.close();
    const msg = decision === 'approve'
      ? `Đã duyệt gia hạn phiếu #${updated.id}. Hạn trả mới: ${dateLabel(updated.dueAt)}.`
      : `Đã từ chối yêu cầu gia hạn phiếu #${updated.id}.`;
    await updateDashboardAfterChange(msg);
  }, (failure) => {
    error.textContent = failure.message;
    error.hidden = false;
  });
}

byId('approve-extension-btn').addEventListener('click', () => submitExtensionReview('approve'));
byId('reject-extension-btn').addEventListener('click', () => submitExtensionReview('reject'));

byId('check-overdue').addEventListener('click', () => perform(async () => {
  const { dueSoonCount, overdueCount, totalCount } = await api('/loans/reminders/check', { method: 'POST' });
  const message = totalCount
    ? `Đã gửi ${dueSoonCount} nhắc trước hạn 24h và ${overdueCount} thông báo quá hạn.`
    : 'Không có thông báo nhắc hạn mới (các phiếu đã được nhắc trước đó).';
  await updateDashboardAfterChange(message);
}));

byId('read-all').addEventListener('click', () => perform(async () => {
  await api('/notifications/read', { method: 'POST' });
  await updateDashboardAfterChange('Đã đánh dấu tất cả thông báo là đã đọc.');
}));

byId('notification-filters').addEventListener('click', (event) => {
  const button = event.target.closest('[data-notification-filter]');
  if (!button) return;
  notificationFilter = button.dataset.notificationFilter;
  renderNotifications();
});

byId('notifications-list').addEventListener('click', (event) => {
  const markBtn = event.target.closest('[data-mark-read]');
  if (markBtn) {
    const id = Number(markBtn.dataset.markRead);
    perform(async () => {
      await api(`/notifications/${id}/read`, { method: 'POST' });
      await updateDashboardAfterChange('Đã đánh dấu thông báo là đã đọc.');
    });
    return;
  }

  const openBtn = event.target.closest('[data-open-loan]');
  const card = openBtn ? null : event.target.closest('[data-notice-card]');
  const loanId = Number(openBtn?.dataset.openLoan || card?.dataset.loanId);
  const noticeId = Number(openBtn?.dataset.openNotice || card?.dataset.noticeCard);
  if (!loanId) return;

  const notice = dashboard.notifications.find((item) => item.id === noticeId);
  if (notice && !notice.readAt) {
    perform(async () => {
      await api(`/notifications/${noticeId}/read`, { method: 'POST' });
      await refresh();
      jumpToLoan(loanId);
    });
  } else {
    jumpToLoan(loanId);
  }
});

document.addEventListener('click', (event) => {
  const jumpBtn = event.target.closest('[data-jump-loan]');
  if (!jumpBtn) return;
  const loanId = Number(jumpBtn.dataset.jumpLoan);
  if (loanId) jumpToLoan(loanId);
});

byId('report-filter-form').addEventListener('submit', (event) => {
  event.preventDefault();
  reportFilter = {
    from: byId('report-from').value,
    to: byId('report-to').value,
    category: byId('report-category').value,
  };
  perform(loadReport);
});

byId('report-reset-btn').addEventListener('click', () => {
  byId('report-from').value = '';
  byId('report-to').value = '';
  byId('report-category').value = 'all';
  reportFilter = { from: '', to: '', category: 'all' };
  perform(loadReport);
});

byId('export-csv-btn').addEventListener('click', () => perform(exportReportCsv, (failure) => {
  const errorEl = byId('report-error');
  errorEl.textContent = failure.message;
  errorEl.hidden = false;
}));

function loadDashboard() {
  return perform(refresh, () => {
    const status = byId('load-status');
    status.innerHTML = 'Không tải được dữ liệu kho. <button class="button secondary small" type="button">Thử lại</button>';
    status.querySelector('button').addEventListener('click', loadDashboard);
  });
}

loadDashboard();
