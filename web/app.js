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
  mapPin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  layers: '<path d="m12 2 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
  pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
  play: '<polygon points="6 4 20 12 6 20 6 4"/>',
  barChart: '<path d="M4 19h16M7 16V9m5 7V5m5 11v-6"/>',
  download: '<path d="M12 3v12m0 0 4-4m-4 4-4-4M4 19h16"/>',
  arrowRight: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
};

const views = {
  'tong-quan': 'Tổng quan',
  'phieu-muon': 'Phiếu mượn',
  'bao-tri': 'Bảo trì',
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
  available: 'Có sẵn',
  reserved: 'Đang giữ chỗ',
  borrowed: 'Đang cho mượn',
  maintenance: 'Đang bảo trì',
  retired: 'Ngừng sử dụng',
  returned_good: 'Trả tốt',
  returned_maintenance: 'Bảo trì',
  released: 'Đã bỏ giữ chỗ',
};

const issueTypeLabels = {
  damaged: 'Hỏng thiết bị',
  missing_accessories: 'Thiếu phụ kiện',
  both: 'Hỏng & thiếu phụ kiện',
  preventive: 'Bảo trì định kỳ',
};

const maintenanceStatusLabels = {
  pending: 'Chờ lập phiếu',
  in_progress: 'Đang bảo trì',
  resolved: 'Đã hoàn tất',
};

const maintenanceFilterDefinitions = [
  ['all', 'Tất cả'],
  ['pending', 'Chờ lập phiếu'],
  ['in_progress', 'Đang bảo trì'],
  ['resolved', 'Đã hoàn tất'],
];

const presetPhotoSet = new Set(['camera', 'gimbal', 'recorder', 'ssd']);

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
const catalogDialog = byId('catalog-dialog');
const catalogForm = byId('catalog-form');
const unitsDialog = byId('units-dialog');
const addUnitForm = byId('add-unit-form');
const unitHistoryDialog = byId('unit-history-dialog');
const maintenanceDialog = byId('maintenance-dialog');
const maintenanceForm = byId('maintenance-form');

const allDialogs = [
  loanDialog,
  loanDetailDialog,
  handoverDialog,
  returnDialog,
  extensionDialog,
  extensionReviewDialog,
  catalogDialog,
  unitsDialog,
  unitHistoryDialog,
  maintenanceDialog,
];

let currentRole = 'student';
let dashboard;
let catalogQuery = { q: '', category: 'all', unitStatus: 'all', availability: 'all', page: 1, pageSize: 4 };
let catalogData = null;
let maintenanceFilter = 'all';
let maintenanceSearch = '';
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
let activeCatalogEditId = null;
let activeUnitsEquipmentId = null;
let activeUnitHistory = null;
let activeHistoryTab = 'all';
let activeMaintenanceModal = null;
let searchDebounceTimer;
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
  if (key === 'bao-tri' && !['staff', 'admin'].includes(currentRole)) return 'tong-quan';
  if (key === 'bao-cao' && dashboard && !canViewReports()) return 'tong-quan';
  if (key === 'tai-khoan' && currentRole !== 'admin') return 'tong-quan';
  return key;
}

function showPage(focus = false) {
  const page = pageFromHash();
  for (const id of Object.keys(views)) byId(id).hidden = !dashboard || id !== page;
  byId('nav-maintenance').hidden = !['staff', 'admin'].includes(currentRole);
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

async function fetchCatalog() {
  const params = new URLSearchParams({
    q: catalogQuery.q,
    category: catalogQuery.category,
    unitStatus: catalogQuery.unitStatus,
    availability: catalogQuery.availability,
    page: String(catalogQuery.page),
    pageSize: String(catalogQuery.pageSize),
  });
  return api(`/catalog?${params.toString()}`);
}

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
  catalogData = null;
  loanFilter = 'all';
  maintenanceFilter = 'all';
  maintenanceSearch = '';
  notificationFilter = 'all';
  reportData = null;
  catalogQuery = { q: '', category: 'all', unitStatus: 'all', availability: 'all', page: 1, pageSize: 4 };
  byId('search').value = '';
  byId('filter-unit-status').value = 'all';
  byId('filter-availability').value = 'all';
  byId('filter-page-size').value = '4';
  byId('loan-search').value = '';
  byId('maintenance-search').value = '';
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

function renderPhoto(item) {
  if (presetPhotoSet.has(item.photo)) {
    return `<div class="equipment-photo ${escapeHTML(item.photo)}" aria-hidden="true"></div>`;
  }
  return `<img class="equipment-photo-img" src="${escapeHTML(item.photo)}" alt="${escapeHTML(item.name)}" loading="lazy">`;
}

function hasActiveCatalogFilters() {
  return Boolean(
    catalogQuery.q.trim() ||
    catalogQuery.category !== 'all' ||
    catalogQuery.unitStatus !== 'all' ||
    catalogQuery.availability !== 'all'
  );
}

function renderPagination(pagination) {
  const nav = byId('catalog-pagination');
  if (!pagination || pagination.totalItems === 0) {
    nav.hidden = true;
    nav.innerHTML = '';
    return;
  }

  nav.hidden = false;
  const start = (pagination.page - 1) * pagination.pageSize + 1;
  const end = Math.min(pagination.totalItems, pagination.page * pagination.pageSize);
  const pageButtons = [];

  for (let p = 1; p <= pagination.totalPages; p += 1) {
    pageButtons.push(
      `<button type="button" class="page-button" data-catalog-page="${p}" ${p === pagination.page ? 'aria-current="page"' : ''}>${p}</button>`
    );
  }

  nav.innerHTML = `
    <span class="pagination-info">Hiển thị ${start}–${end} / ${pagination.totalItems} loại thiết bị · Trang ${pagination.page}/${pagination.totalPages}</span>
    <div class="pagination-controls">
      <button type="button" class="page-button" data-catalog-page="${pagination.page - 1}" ${pagination.hasPrev ? '' : 'disabled'}>Trước</button>
      ${pageButtons.join('')}
      <button type="button" class="page-button" data-catalog-page="${pagination.page + 1}" ${pagination.hasNext ? '' : 'disabled'}>Sau</button>
    </div>
  `;
}

function renderEquipment() {
  if (!dashboard || !catalogData) return;

  const isStaff = currentRole === 'staff';
  const isStudent = currentRole === 'student';
  const canInspectHistory = isStaff || currentRole === 'admin';
  const { items, pagination, summary } = catalogData;

  byId('add-equipment-btn').hidden = !isStaff;
  byId('reset-catalog-filters').hidden = !hasActiveCatalogFilters();
  byId('catalog-count').textContent = `${pagination.totalItems} / ${summary.totalCatalogs} loại thiết bị · ${summary.availableUnits}/${summary.totalUnits} chiếc sẵn sàng`;

  for (const button of byId('categories').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', button.dataset.category === catalogQuery.category);
  }

  byId('equipment-list').innerHTML = items.map((item) => {
    const paused = Boolean(item.isBorrowingPaused);
    const available = item.available > 0;
    const badgeClass = paused ? 'soft' : available ? 'good' : 'attention';
    const badgeText = paused ? 'Tạm ngừng cho mượn' : available ? 'Còn thiết bị' : 'Đang hết';
    const matchedSet = new Set(item.matchedUnitCodes ?? []);

    const sortedUnits = [...(item.units ?? [])].sort((a, b) => {
      const aMatch = matchedSet.has(a.code) ? 0 : 1;
      const bMatch = matchedSet.has(b.code) ? 0 : 1;
      return aMatch - bMatch || a.code.localeCompare(b.code);
    });
    const visibleUnits = sortedUnits.slice(0, 6);
    const remainingUnits = Math.max(0, sortedUnits.length - visibleUnits.length);

    const statusNotes = [];
    if (item.maintenanceCount > 0) statusNotes.push(`<span class="maintenance-pill">${item.maintenanceCount} bảo trì</span>`);
    if (item.retiredCount > 0) statusNotes.push(`<span>${item.retiredCount} ngừng dùng</span>`);
    if (item.reservedCount > 0) statusNotes.push(`<span>${item.reservedCount} giữ chỗ</span>`);
    if (item.borrowedCount > 0) statusNotes.push(`<span>${item.borrowedCount} đang mượn</span>`);

    const unitPreview = visibleUnits.length
      ? `<div class="equipment-unit-preview">${visibleUnits.map((unit) => {
          const isMatched = matchedSet.has(unit.code);
          const cls = `${unit.status}${isMatched ? ' matched' : ''}`;
          if (canInspectHistory) {
            return `<button type="button" class="unit-chip-button ${cls}" data-open-unit-history="${escapeHTML(unit.code)}" title="Xem lịch sử ${escapeHTML(unit.code)} (${unitStatusLabels[unit.status] ?? unit.status})"><code>${escapeHTML(unit.code)}</code></button>`;
          }
          return `<span class="unit-chip-button ${cls}" title="${unitStatusLabels[unit.status] ?? unit.status}"><code>${escapeHTML(unit.code)}</code></span>`;
        }).join('')}${remainingUnits > 0 && isStaff
          ? `<button type="button" class="unit-chip-button" data-open-units="${escapeHTML(item.id)}">+${remainingUnits} chiếc</button>`
          : remainingUnits > 0 ? `<span class="unit-chip-button">+${remainingUnits}</span>` : ''}</div>`
      : '';

    const actions = isStaff
      ? `<div class="equipment-card-actions">
          <button type="button" class="button secondary small" data-open-units="${escapeHTML(item.id)}" ${busy ? 'disabled' : ''}>${icon('layers')} Từng chiếc</button>
          <button type="button" class="button secondary small" data-edit-equipment="${escapeHTML(item.id)}" ${busy ? 'disabled' : ''}>${icon('edit')} Sửa</button>
          <button type="button" class="button secondary small" data-toggle-pause="${escapeHTML(item.id)}" data-next-paused="${!paused}" ${busy ? 'disabled' : ''}>${icon(paused ? 'play' : 'pause')} ${paused ? 'Mở lại' : 'Tạm ngừng'}</button>
        </div>`
      : isStudent
        ? `<div class="equipment-card-actions">
            <button type="button" class="button secondary small" data-request="${escapeHTML(item.id)}" ${item.canBorrow && !busy ? '' : 'disabled'}>${icon('plus')} ${paused ? 'Tạm ngừng' : 'Yêu cầu mượn'}</button>
          </div>`
        : '';

    return `<article class="equipment-card ${paused ? 'paused-card' : ''}">
      ${renderPhoto(item)}
      <span class="badge ${badgeClass}"><span class="badge-dot"></span>${badgeText}</span>
      <div class="equipment-info">
        <div class="metadata"><span>${escapeHTML(item.id)} · ${categories[item.category]} · ${categoryDays[item.category]} ngày</span><span>${item.available}/${item.totalUnits} sẵn</span></div>
        <h3>${escapeHTML(item.name)}</h3>
        <div class="equipment-location">${icon('mapPin')}<span>${escapeHTML(item.storageLocation || 'Chưa cập nhật vị trí kho')}</span></div>
        ${statusNotes.length ? `<div class="equipment-status-summary">${statusNotes.join(' · ')}</div>` : ''}
        <p>${escapeHTML(item.description)}</p>
        ${unitPreview}
        ${actions}
      </div>
    </article>`;
  }).join('') || empty('Không tìm thấy thiết bị phù hợp với từ khóa hoặc bộ lọc hiện tại.');

  renderPagination(pagination);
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
              <button type="button" class="unit-chip-button ${escapeHTML(record.unitStatus ?? 'maintenance')}" data-open-unit-history="${escapeHTML(record.unitCode)}" title="Xem lịch sử ${escapeHTML(record.unitCode)}"><code>${escapeHTML(record.unitCode)}</code></button>
              <span>${escapeHTML(record.equipmentName)}</span>
              ${uiBadge({ label: issueTypeLabels[record.issueType] ?? record.issueType, tone: 'attention' })}
            </div>
            <div class="role-row-meta">${escapeHTML(record.description)} · ${record.loanId ? `Từ phiếu #${record.loanId}` : 'Bảo trì chủ động tại kho'}</div>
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
        <div class="section-actions">
          <a class="button secondary small" href="#bao-tri">${icon('wrench')} Bảo trì</a>
          <a class="button primary small" href="#bao-cao">${icon('barChart')} Xem báo cáo</a>
        </div>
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
          if (staff || currentRole === 'admin') {
            return `<button type="button" class="unit-chip ${chipClass}" data-open-unit-history="${escapeHTML(item.unitCode)}" title="Xem lịch sử ${escapeHTML(item.unitCode)}">
              <code>${escapeHTML(item.unitCode)}</code>
              <span>${unitStatusLabels[item.status] ?? item.status}</span>
            </button>`;
          }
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

function renderMaintenanceCard(record) {
  const isStaff = currentRole === 'staff';
  const statusTone = record.status === 'resolved'
    ? 'good'
    : record.status === 'in_progress' ? '' : 'attention';
  const ticketTag = record.ticketCode
    ? `<span class="loan-id-tag">${escapeHTML(record.ticketCode)}</span>`
    : '<span class="loan-id-tag">Chưa lập phiếu</span>';

  const actions = [];
  if (isStaff && record.status === 'pending') {
    actions.push(`<button type="button" class="button small primary" data-maint-start="${record.id}" ${busy ? 'disabled' : ''}>${icon('wrench')} Lập phiếu</button>`);
    actions.push(`<button type="button" class="button small secondary" data-maint-complete="${record.id}" ${busy ? 'disabled' : ''}>${icon('check')} Đưa về kho</button>`);
  } else if (isStaff && record.status === 'in_progress') {
    actions.push(`<button type="button" class="button small secondary" data-maint-progress="${record.id}" ${busy ? 'disabled' : ''}>${icon('edit')} Ghi xử lý</button>`);
    actions.push(`<button type="button" class="button small primary" data-maint-complete="${record.id}" ${busy ? 'disabled' : ''}>${icon('check')} Đưa về kho</button>`);
  }
  actions.push(`<button type="button" class="button small secondary" data-open-unit-history="${escapeHTML(record.unitCode)}" ${busy ? 'disabled' : ''}>${icon('history')} Lịch sử</button>`);

  const outcomeBadge = record.outcome === 'returned_to_stock'
    ? '<span class="badge good">Đã đưa về kho (+1 sẵn sàng)</span>'
    : record.outcome === 'retired'
      ? '<span class="badge soft">Đã ngừng sử dụng</span>'
      : '';

  const resolutionHtml = record.resolutionNote
    ? `<div class="resolution-box ${record.status === 'resolved' ? 'resolved' : ''}"><strong>Nội dung xử lý:</strong> ${escapeHTML(record.resolutionNote)}</div>`
    : '';

  const originText = record.loanId
    ? `Từ phiếu #${record.loanId} (${escapeHTML(record.borrowerName ?? '')})`
    : 'Bảo trì chủ động tại kho';

  const dates = [
    `<span>${originText}</span>`,
    `<span>Ghi nhận bởi ${escapeHTML(record.reportedByName)} lúc ${dateLabel(record.reportedAt)}</span>`,
  ];
  if (record.startedAt) {
    dates.push(`<span>Lập phiếu ${dateLabel(record.startedAt)}${record.handledByName ? ` (${escapeHTML(record.handledByName)})` : ''}</span>`);
  }
  if (record.resolvedAt) {
    dates.push(`<span>Hoàn tất ${dateLabel(record.resolvedAt)}</span>`);
  }

  return `<article class="list-item">
    <span class="item-icon ${record.status === 'resolved' ? '' : 'attention'}" data-icon>${icon('wrench')}</span>
    <div class="item-content">
      <div class="item-title">
        ${ticketTag}
        <button type="button" class="unit-chip-button ${record.unitStatus}" data-open-unit-history="${escapeHTML(record.unitCode)}"><code>${escapeHTML(record.unitCode)}</code></button>
        <h2>${escapeHTML(record.equipmentName)}</h2>
        <span class="badge attention">${escapeHTML(issueTypeLabels[record.issueType] ?? record.issueType)}</span>
        <span class="badge ${statusTone}">${escapeHTML(maintenanceStatusLabels[record.status] ?? record.status)}</span>
        ${outcomeBadge}
      </div>
      <p>${escapeHTML(record.description)}</p>
      ${resolutionHtml}
      <p class="dates">${dates.join('')}</p>
    </div>
    <div class="list-actions">${actions.join('')}</div>
  </article>`;
}

function renderMaintenance() {
  const section = byId('maintenance-section');
  const canView = currentRole === 'staff' || currentRole === 'admin';
  const isStaff = currentRole === 'staff';
  section.hidden = !canView;
  byId('new-maintenance-btn').hidden = !isStaff;
  if (!canView) return;

  const allRecords = dashboard.maintenance ?? [];
  const openRecords = allRecords.filter((record) => record.status !== 'resolved');

  const navDot = byId('maintenance-nav-dot');
  navDot.hidden = openRecords.length === 0;

  const countBadge = byId('maintenance-count-badge');
  countBadge.hidden = openRecords.length === 0;
  countBadge.textContent = `${openRecords.length} thiết bị đang mở`;

  byId('maintenance-list').innerHTML = openRecords.map(renderMaintenanceCard).join('')
    || empty('Hiện không có thiết bị nào đang chờ hoặc đang bảo trì.');

  renderBaoTriPage(allRecords);
}

function renderBaoTriPage(allRecords) {
  byId('maintenance-filters').innerHTML = maintenanceFilterDefinitions.map(([key, label]) => {
    const count = key === 'all'
      ? allRecords.length
      : allRecords.filter((record) => record.status === key).length;
    const countText = key === 'all' || count > 0 ? ` (${count})` : '';
    return `<button type="button" class="filter" data-maint-filter="${key}" aria-pressed="${maintenanceFilter === key}">${label}${countText}</button>`;
  }).join('');

  const q = normalize(maintenanceSearch);
  const filtered = allRecords.filter((record) => {
    if (maintenanceFilter !== 'all' && record.status !== maintenanceFilter) return false;
    if (!q) return true;
    return normalize(`${record.ticketCode ?? ''} ${record.unitCode} ${record.equipmentName} ${record.description} ${record.resolutionNote ?? ''}`).includes(q);
  });

  byId('bao-tri-list').innerHTML = filtered.map(renderMaintenanceCard).join('')
    || empty('Chưa có phiếu bảo trì nào phù hợp bộ lọc.');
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
  const nextDashboard = await api('/dashboard');
  const nextCatalog = await fetchCatalog();
  dashboard = nextDashboard;
  catalogData = nextCatalog;
  reportData = null;
  catalogQuery.page = nextCatalog.pagination.page;
  renderDashboard();
}

async function reloadCatalogOnly() {
  catalogData = await fetchCatalog();
  catalogQuery.page = catalogData.pagination.page;
  renderEquipment();
  syncBusyButtons();
}

function handleCatalogError(error) {
  if (!(error instanceof SessionExpiredError)) notify(error.message, true);
}

function syncBusyButtons() {
  const controls = document.querySelectorAll(
    '#logout-btn, [data-action], [data-open-detail], [data-open-handover], [data-open-return], [data-open-extension], [data-open-review], [data-open-units], [data-edit-equipment], [data-toggle-pause], [data-save-unit], [data-open-unit-history], [data-maint-start], [data-maint-progress], [data-maint-complete], [data-close-dialog], [data-mark-read], [data-open-loan], #new-loan, #add-equipment-btn, #new-maintenance-btn, #check-overdue, #read-all, #export-csv-btn, #report-reset-btn, #approve-extension-btn, #reject-extension-btn, dialog button[type="submit"]'
  );
  for (const button of controls) button.disabled = busy;
  if (dashboard) {
    for (const button of document.querySelectorAll('[data-request]')) {
      const item = dashboard.equipment.find((equipment) => equipment.id === button.dataset.request);
      button.disabled = busy || !item?.canBorrow;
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
  const availableItems = dashboard.equipment.filter((item) => item.canBorrow);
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
  const available = dashboard?.equipment.filter((item) => item.canBorrow).length ?? 0;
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

function openCatalogDialog(item = null) {
  catalogForm.reset();
  byId('catalog-form-error').hidden = true;
  activeCatalogEditId = item ? item.id : null;

  const isEdit = Boolean(item);
  byId('catalog-dialog-title').textContent = isEdit ? `Chỉnh sửa loại thiết bị ${item.id}` : 'Thêm loại thiết bị mới';
  byId('catalog-submit-btn').textContent = isEdit ? 'Lưu thay đổi' : 'Thêm vào danh mục';
  byId('cat-initial-units-wrap').hidden = isEdit;

  const idInput = byId('cat-id');
  idInput.value = item?.id ?? '';
  idInput.disabled = isEdit;
  byId('cat-name').value = item?.name ?? '';
  byId('cat-category').value = item?.category ?? 'imaging';
  byId('cat-location').value = item?.storageLocation ?? '';
  byId('cat-description').value = item?.description ?? '';
  byId('cat-initial-units').value = '1';

  const photoPreset = byId('cat-photo-preset');
  const customWrap = byId('cat-custom-photo-wrap');
  const customInput = byId('cat-photo-url');
  if (item && !presetPhotoSet.has(item.photo)) {
    photoPreset.value = 'custom';
    customInput.value = item.photo;
    customWrap.hidden = false;
  } else {
    photoPreset.value = item?.photo ?? 'camera';
    customInput.value = '';
    customWrap.hidden = true;
  }

  catalogDialog.showModal();
  (isEdit ? byId('cat-name') : idInput).focus();
}

function renderUnitsDialogContent(detail) {
  const paused = Boolean(detail.isBorrowingPaused);
  byId('units-dialog-title').textContent = `${detail.name} (${detail.id})`;
  byId('units-dialog-meta').innerHTML = `Nhóm: <strong>${categories[detail.category]}</strong> · Vị trí kho: <strong>${escapeHTML(detail.storageLocation || 'Chưa gắn')}</strong> · ${paused ? '<span class="badge soft">Tạm ngừng cho mượn</span>' : '<span class="badge good">Đang mở cho mượn</span>'}`;
  byId('units-summary-bar').innerHTML = `<strong>Tổng hợp từ ${detail.totalUnits} thiết bị vật lý:</strong> ` +
    `<strong>${detail.available}</strong> có sẵn · ` +
    `<strong>${detail.reservedCount}</strong> giữ chỗ · ` +
    `<strong>${detail.borrowedCount}</strong> đang mượn · ` +
    `<strong>${detail.maintenanceCount}</strong> bảo trì · ` +
    `<strong>${detail.retiredCount}</strong> ngừng sử dụng.`;

  byId('units-list').innerHTML = (detail.units ?? []).map((unit) => {
    const lockedByLoan = unit.status === 'reserved' || unit.status === 'borrowed';
    const lockedByMaint = unit.status === 'maintenance' && Boolean(unit.openMaintenanceId);
    const statusLocked = lockedByLoan || lockedByMaint;
    const lockHint = lockedByLoan
      ? 'Đang gắn với phiếu mượn — trạng thái tự cập nhật theo luồng bàn giao / nhận trả.'
      : lockedByMaint
        ? 'Đang có phiếu bảo trì mở — hãy xác nhận đưa về kho trong mục Bảo trì.'
        : '';

    const statusOptions = [
      ['available', 'Có sẵn'],
      ['maintenance', 'Đang bảo trì'],
      ['retired', 'Ngừng sử dụng'],
    ];
    if (statusLocked && !statusOptions.some(([key]) => key === unit.status)) {
      statusOptions.unshift([unit.status, unitStatusLabels[unit.status] ?? unit.status]);
    }

    return `<div class="inspection-card unit-manage-row" data-unit-code="${escapeHTML(unit.code)}">
      <div class="inspection-header">
        <div>
          <strong><code>${escapeHTML(unit.code)}</code></strong>
          <span class="badge ${unit.status === 'available' ? 'good' : unit.status === 'maintenance' ? 'attention' : 'soft'}">${unitStatusLabels[unit.status] ?? unit.status}</span>
        </div>
        <button type="button" class="button secondary small" data-open-unit-history="${escapeHTML(unit.code)}">${icon('history')} Lịch sử chiếc</button>
      </div>
      ${lockHint ? `<p class="inspection-sub">${lockHint}</p>` : ''}
      <div class="unit-manage-controls">
        <select data-unit-field="status" aria-label="Trạng thái ${escapeHTML(unit.code)}" ${statusLocked ? 'disabled' : ''}>
          ${statusOptions.map(([key, label]) => `<option value="${key}" ${unit.status === key ? 'selected' : ''}>${label}</option>`).join('')}
        </select>
        <input type="text" data-unit-field="conditionNote" value="${escapeHTML(unit.conditionNote ?? '')}" maxlength="240" placeholder="Ghi chú tình trạng riêng của chiếc này" aria-label="Tình trạng ${escapeHTML(unit.code)}">
        <button type="button" class="button primary small" data-save-unit="${escapeHTML(unit.code)}" ${busy ? 'disabled' : ''}>Lưu</button>
      </div>
    </div>`;
  }).join('') || empty('Loại thiết bị này chưa có thiết bị vật lý nào. Hãy thêm chiếc đầu tiên ở biểu mẫu phía trên.');
}

async function openUnitsDialog(equipmentId) {
  activeUnitsEquipmentId = equipmentId;
  addUnitForm.reset();
  byId('add-unit-error').hidden = true;
  byId('units-dialog-error').hidden = true;

  await perform(async () => {
    const detail = await api(`/catalog/${encodeURIComponent(equipmentId)}`);
    renderUnitsDialogContent(detail);
    if (!unitsDialog.open) unitsDialog.showModal();
  });
}

function renderUnitHistoryBody() {
  if (!activeUnitHistory) return;
  const { timeline, loans, maintenanceRecords } = activeUnitHistory;

  for (const btn of byId('unit-history-tabs').querySelectorAll('[data-history-tab]')) {
    btn.setAttribute('aria-pressed', btn.dataset.historyTab === activeHistoryTab ? 'true' : 'false');
  }

  const container = byId('unit-history-body');

  if (activeHistoryTab === 'loans') {
    container.innerHTML = loans.length
      ? `<ol class="history-timeline">${loans.map((loan) => `<li class="timeline-item ${loan.itemStatus === 'returned_maintenance' ? 'damage' : ''}">
          <div class="timeline-head">
            <strong>Phiếu #${loan.loanId} · ${escapeHTML(loan.borrowerName)}</strong>
            <time>${dateLabel(loan.handedOverAt ?? loan.loanCreatedAt)}</time>
          </div>
          <p>${escapeHTML(loan.purpose)}</p>
          <p class="timeline-detail">
            Trạng thái mục: <strong>${unitStatusLabels[loan.itemStatus] ?? loan.itemStatus}</strong>
            ${loan.returnedAt ? ` · Trả lúc ${dateLabel(loan.returnedAt)}` : ''}
            ${loan.returnNote ? ` · Ghi chú trả: ${escapeHTML(loan.returnNote)}` : ''}
          </p>
        </li>`).join('')}</ol>`
      : empty('Thiết bị này chưa có lượt mượn nào.');
    return;
  }

  if (activeHistoryTab === 'maintenance') {
    container.innerHTML = maintenanceRecords.length
      ? `<ol class="history-timeline">${maintenanceRecords.map((record) => `<li class="timeline-item ${record.status === 'resolved' ? 'resolved' : 'maintenance'}">
          <div class="timeline-head">
            <strong>${escapeHTML(record.ticketCode ?? `Bản ghi #${record.id}`)} · ${escapeHTML(issueTypeLabels[record.issueType] ?? record.issueType)}</strong>
            <time>${dateLabel(record.reportedAt)}</time>
          </div>
          <p>${record.loanId ? `Ghi nhận từ phiếu #${record.loanId} (${escapeHTML(record.borrowerName ?? '')}) · ` : 'Bảo trì tại kho · '}Báo cáo bởi ${escapeHTML(record.reportedByName)}</p>
          <p class="timeline-detail"><strong>Mô tả sự cố:</strong> ${escapeHTML(record.description)}</p>
          ${record.resolutionNote ? `<p class="timeline-detail"><strong>Nội dung xử lý:</strong> ${escapeHTML(record.resolutionNote)}</p>` : ''}
          <p>Trạng thái: <strong>${maintenanceStatusLabels[record.status] ?? record.status}</strong>${record.resolvedAt ? ` · Hoàn tất lúc ${dateLabel(record.resolvedAt)} (${record.outcome === 'retired' ? 'Ngừng sử dụng' : 'Đưa về kho +1'})` : ''}</p>
        </li>`).join('')}</ol>`
      : empty('Thiết bị này chưa có ghi nhận hỏng hay lần bảo trì nào.');
    return;
  }

  container.innerHTML = timeline.length
    ? `<ol class="history-timeline">${timeline.map((entry) => {
        const cls = entry.kind === 'damage_reported'
          ? 'damage'
          : entry.kind === 'maintenance_resolved'
            ? 'resolved'
            : entry.kind === 'maintenance_started' ? 'maintenance' : '';
        return `<li class="timeline-item ${cls}">
          <div class="timeline-head">
            <strong>${escapeHTML(entry.title)}</strong>
            <time>${dateLabel(entry.occurredAt)}</time>
          </div>
          <p>Thực hiện: ${escapeHTML(entry.actor)} · ${escapeHTML(entry.summary)}</p>
          ${entry.detail ? `<p class="timeline-detail">${escapeHTML(entry.detail)}</p>` : ''}
        </li>`;
      }).join('')}</ol>`
    : empty('Chưa có sự kiện lịch sử nào cho mã thiết bị này.');
}

async function openUnitHistoryDialog(unitCode) {
  if (!['staff', 'admin'].includes(currentRole)) return;
  await perform(async () => {
    const history = await api(`/units/${encodeURIComponent(unitCode)}/history`);
    activeUnitHistory = history;
    activeHistoryTab = 'all';

    const { unit, stats } = history;
    byId('unit-history-title').textContent = `Chi tiết & lịch sử thiết bị ${unit.code}`;
    byId('unit-history-header').innerHTML = `<strong>${escapeHTML(unit.equipmentName)}</strong> (${escapeHTML(unit.equipmentId)}) · Vị trí: <strong>${escapeHTML(unit.storageLocation || 'Chưa gắn')}</strong> · Trạng thái: <span class="badge ${unit.status === 'available' ? 'good' : unit.status === 'maintenance' ? 'attention' : 'soft'}">${unitStatusLabels[unit.status] ?? unit.status}</span>${unit.conditionNote ? `<br>Tình trạng hiện tại: ${escapeHTML(unit.conditionNote)}` : ''}`;
    byId('unit-history-stats').innerHTML = `
      <div class="history-stat"><strong>${stats.loanCount}</strong><small>Lượt mượn</small></div>
      <div class="history-stat"><strong>${stats.damageReportCount}</strong><small>Ghi nhận hỏng</small></div>
      <div class="history-stat"><strong>${stats.maintenanceCount}</strong><small>Phiếu bảo trì</small></div>
      <div class="history-stat"><strong>${stats.completedMaintenanceCount}</strong><small>Đã đưa về kho / xong</small></div>
    `;
    renderUnitHistoryBody();
    unitHistoryDialog.showModal();
  });
}

async function openMaintenanceDialog(mode, record = null) {
  activeMaintenanceModal = { mode, record };
  maintenanceForm.reset();
  byId('maintenance-form-error').hidden = true;

  const createFields = byId('maint-create-fields');
  const outcomeWrap = byId('maint-outcome-wrap');
  const callout = byId('maintenance-dialog-callout');
  const resolutionLabel = byId('maint-resolution-label');
  const resolutionInput = byId('maint-resolution');
  const submitBtn = byId('maintenance-submit-btn');

  createFields.hidden = mode !== 'create';
  outcomeWrap.hidden = mode !== 'complete';
  callout.hidden = true;

  if (mode === 'create') {
    byId('maintenance-dialog-title').textContent = 'Lập phiếu bảo trì chủ động';
    byId('maintenance-dialog-meta').textContent = 'Chọn một thiết bị vật lý đang có sẵn tại kho để đưa vào kiểm tra / bảo trì.';
    resolutionLabel.textContent = 'Ghi chú kế hoạch xử lý (tùy chọn)';
    resolutionInput.required = false;
    byId('maint-description').required = true;
    submitBtn.textContent = 'Lập phiếu bảo trì';

    await perform(async () => {
      const fullCatalog = await api('/catalog?page=1&pageSize=50');
      const eligibleUnits = [];
      for (const eq of fullCatalog.items) {
        for (const unit of eq.units ?? []) {
          if ((unit.status === 'available' || unit.status === 'maintenance') && !unit.openMaintenanceId) {
            eligibleUnits.push({ ...unit, equipmentName: eq.name });
          }
        }
      }
      if (!eligibleUnits.length) {
        notify('Không có thiết bị khả dụng nào cần lập phiếu bảo trì chủ động.', true);
        return;
      }
      byId('maint-unit-select').innerHTML = eligibleUnits.map((unit) =>
        `<option value="${escapeHTML(unit.code)}">${escapeHTML(unit.code)} — ${escapeHTML(unit.equipmentName)} (${unitStatusLabels[unit.status]})</option>`
      ).join('');
      maintenanceDialog.showModal();
      byId('maint-description').focus();
    });
    return;
  }

  byId('maint-description').required = false;
  byId('maintenance-dialog-meta').innerHTML = `Thiết bị <strong><code>${escapeHTML(record.unitCode)}</code></strong> · ${escapeHTML(record.equipmentName)} · Sự cố: <strong>${escapeHTML(issueTypeLabels[record.issueType] ?? record.issueType)}</strong><br>Mô tả ghi nhận: ${escapeHTML(record.description)}`;
  resolutionInput.value = record.resolutionNote ?? '';

  if (mode === 'start') {
    byId('maintenance-dialog-title').textContent = 'Lập phiếu bảo trì từ ghi nhận hỏng';
    resolutionLabel.textContent = 'Ghi chú kiểm tra / hướng xử lý ban đầu (tùy chọn)';
    resolutionInput.required = false;
    callout.hidden = false;
    callout.innerHTML = 'Xác nhận tiếp nhận thiết bị hỏng và cấp mã phiếu bảo trì (<code>BT-xxxx</code>) để theo dõi quá trình xử lý.';
    submitBtn.textContent = 'Lập phiếu bảo trì';
  } else if (mode === 'progress') {
    byId('maintenance-dialog-title').textContent = `Ghi nội dung xử lý (${record.ticketCode ?? `#${record.id}`})`;
    resolutionLabel.textContent = 'Nội dung xử lý bảo trì';
    resolutionInput.required = true;
    submitBtn.textContent = 'Lưu nội dung xử lý';
  } else if (mode === 'complete') {
    byId('maintenance-dialog-title').textContent = `Xác nhận đưa thiết bị về kho (${record.ticketCode ?? `#${record.id}`})`;
    resolutionLabel.textContent = 'Nội dung xử lý đã thực hiện (bắt buộc)';
    resolutionInput.required = true;
    byId('maint-outcome').value = 'returned_to_stock';
    byId('maint-unit-condition').value = '';
    callout.hidden = false;
    callout.innerHTML = '<strong>Xác nhận đưa về kho:</strong> Khi hoàn tất bảo trì, thiết bị sẽ chuyển từ <strong>Đang bảo trì</strong> về <strong>Có sẵn</strong>, làm tồn khả dụng tăng đúng <strong>+1 chiếc</strong> và lưu vĩnh viễn vào lịch sử của thiết bị.';
    submitBtn.textContent = 'Xác nhận hoàn tất bảo trì';
  }

  maintenanceDialog.showModal();
  resolutionInput.focus();
}

byId('browse-catalog').addEventListener('click', () => {
  byId('catalog-heading').focus({ preventScroll: true });
  byId('catalog').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
});

byId('search').addEventListener('input', (event) => {
  catalogQuery.q = event.target.value;
  catalogQuery.page = 1;
  clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(() => {
    reloadCatalogOnly().catch(handleCatalogError);
  }, 180);
});

byId('categories').addEventListener('click', (event) => {
  const button = event.target.closest('[data-category]');
  if (!button) return;
  catalogQuery.category = button.dataset.category;
  catalogQuery.page = 1;
  reloadCatalogOnly().catch(handleCatalogError);
});

byId('filter-unit-status').addEventListener('change', (event) => {
  catalogQuery.unitStatus = event.target.value;
  catalogQuery.page = 1;
  reloadCatalogOnly().catch(handleCatalogError);
});

byId('filter-availability').addEventListener('change', (event) => {
  catalogQuery.availability = event.target.value;
  catalogQuery.page = 1;
  reloadCatalogOnly().catch(handleCatalogError);
});

byId('filter-page-size').addEventListener('change', (event) => {
  catalogQuery.pageSize = Number(event.target.value) || 4;
  catalogQuery.page = 1;
  reloadCatalogOnly().catch(handleCatalogError);
});

byId('reset-catalog-filters').addEventListener('click', () => {
  catalogQuery = { ...catalogQuery, q: '', category: 'all', unitStatus: 'all', availability: 'all', page: 1 };
  byId('search').value = '';
  byId('filter-unit-status').value = 'all';
  byId('filter-availability').value = 'all';
  reloadCatalogOnly().catch(handleCatalogError);
});

byId('catalog-pagination').addEventListener('click', (event) => {
  const button = event.target.closest('[data-catalog-page]');
  if (!button || button.disabled) return;
  catalogQuery.page = Number(button.dataset.catalogPage);
  reloadCatalogOnly().catch(handleCatalogError);
});

byId('add-equipment-btn').addEventListener('click', () => openCatalogDialog(null));

byId('cat-photo-preset').addEventListener('change', (event) => {
  const isCustom = event.target.value === 'custom';
  byId('cat-custom-photo-wrap').hidden = !isCustom;
  if (isCustom) byId('cat-photo-url').focus();
});

catalogForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const error = byId('catalog-form-error');
  error.hidden = true;

  const photoPreset = byId('cat-photo-preset').value;
  const photo = photoPreset === 'custom' ? byId('cat-photo-url').value.trim() : photoPreset;

  const payload = {
    name: byId('cat-name').value,
    category: byId('cat-category').value,
    storageLocation: byId('cat-location').value,
    photo,
    description: byId('cat-description').value,
  };

  perform(async () => {
    if (activeCatalogEditId) {
      await api(`/catalog/${encodeURIComponent(activeCatalogEditId)}`, { method: 'PATCH', payload });
      catalogDialog.close();
      await updateDashboardAfterChange(`Đã cập nhật loại thiết bị ${activeCatalogEditId}.`);
    } else {
      const idValue = byId('cat-id').value.trim();
      if (idValue) payload.id = idValue;
      payload.initialUnits = Number(byId('cat-initial-units').value || 0);
      const created = await api('/catalog', { method: 'POST', payload });
      catalogDialog.close();
      await updateDashboardAfterChange(`Đã thêm ${created.name} (${created.id}) vào danh mục.`);
    }
  }, (failure) => {
    error.textContent = failure.message;
    error.hidden = false;
  });
});

addUnitForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!activeUnitsEquipmentId) return;
  const error = byId('add-unit-error');
  error.hidden = true;

  const payload = {
    code: byId('new-unit-code').value.trim() || undefined,
    status: byId('new-unit-status').value,
    conditionNote: byId('new-unit-note').value,
  };

  perform(async () => {
    const result = await api(`/catalog/${encodeURIComponent(activeUnitsEquipmentId)}/units`, {
      method: 'POST',
      payload,
    });
    addUnitForm.reset();
    const detail = await api(`/catalog/${encodeURIComponent(activeUnitsEquipmentId)}`);
    renderUnitsDialogContent(detail);
    await updateDashboardAfterChange(`Đã thêm thiết bị vật lý ${result.unit.code}.`);
  }, (failure) => {
    error.textContent = failure.message;
    error.hidden = false;
  });
});

byId('units-list').addEventListener('click', (event) => {
  const saveBtn = event.target.closest('[data-save-unit]');
  if (!saveBtn || busy) return;
  const unitCode = saveBtn.dataset.saveUnit;
  const row = saveBtn.closest('[data-unit-code]');
  const error = byId('units-dialog-error');
  error.hidden = true;

  const payload = {
    status: row.querySelector('[data-unit-field="status"]').value,
    conditionNote: row.querySelector('[data-unit-field="conditionNote"]').value,
  };

  perform(async () => {
    await api(`/units/${encodeURIComponent(unitCode)}`, { method: 'PATCH', payload });
    const detail = await api(`/catalog/${encodeURIComponent(activeUnitsEquipmentId)}`);
    renderUnitsDialogContent(detail);
    await updateDashboardAfterChange(`Đã cập nhật thiết bị ${unitCode}.`);
  }, (failure) => {
    error.textContent = failure.message;
    error.hidden = false;
  });
});

byId('unit-history-tabs').addEventListener('click', (event) => {
  const tab = event.target.closest('[data-history-tab]');
  if (!tab) return;
  activeHistoryTab = tab.dataset.historyTab;
  renderUnitHistoryBody();
});

byId('maintenance-filters').addEventListener('click', (event) => {
  const btn = event.target.closest('[data-maint-filter]');
  if (!btn) return;
  maintenanceFilter = btn.dataset.maintFilter;
  renderBaoTriPage(dashboard?.maintenance ?? []);
});

byId('maintenance-search').addEventListener('input', (event) => {
  maintenanceSearch = event.target.value;
  renderBaoTriPage(dashboard?.maintenance ?? []);
});

byId('new-maintenance-btn').addEventListener('click', () => openMaintenanceDialog('create'));

function handleMaintenanceListClick(event) {
  const startBtn = event.target.closest('[data-maint-start]');
  if (startBtn) {
    const record = (dashboard?.maintenance ?? []).find((item) => item.id === Number(startBtn.dataset.maintStart));
    if (record) openMaintenanceDialog('start', record);
    return;
  }

  const progressBtn = event.target.closest('[data-maint-progress]');
  if (progressBtn) {
    const record = (dashboard?.maintenance ?? []).find((item) => item.id === Number(progressBtn.dataset.maintProgress));
    if (record) openMaintenanceDialog('progress', record);
    return;
  }

  const completeBtn = event.target.closest('[data-maint-complete]');
  if (completeBtn) {
    const record = (dashboard?.maintenance ?? []).find((item) => item.id === Number(completeBtn.dataset.maintComplete));
    if (record) openMaintenanceDialog('complete', record);
  }
}

byId('maintenance-list').addEventListener('click', handleMaintenanceListClick);
byId('bao-tri-list').addEventListener('click', handleMaintenanceListClick);

maintenanceForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!activeMaintenanceModal) return;
  const error = byId('maintenance-form-error');
  error.hidden = true;

  const { mode, record } = activeMaintenanceModal;

  perform(async () => {
    if (mode === 'create') {
      const result = await api('/maintenance', {
        method: 'POST',
        payload: {
          unitCode: byId('maint-unit-select').value,
          issueType: byId('maint-issue-type').value,
          description: byId('maint-description').value,
          resolutionNote: byId('maint-resolution').value,
        },
      });
      maintenanceDialog.close();
      await updateDashboardAfterChange(`Đã lập phiếu bảo trì ${result.maintenance.ticketCode} cho ${result.unit.code}.`);
    } else if (mode === 'start') {
      const result = await api(`/maintenance/${record.id}/start`, {
        method: 'POST',
        payload: { resolutionNote: byId('maint-resolution').value },
      });
      maintenanceDialog.close();
      await updateDashboardAfterChange(`Đã lập phiếu bảo trì ${result.maintenance.ticketCode} cho ${result.unit.code}.`);
    } else if (mode === 'progress') {
      const result = await api(`/maintenance/${record.id}`, {
        method: 'PATCH',
        payload: { resolutionNote: byId('maint-resolution').value },
      });
      maintenanceDialog.close();
      await updateDashboardAfterChange(`Đã lưu nội dung xử lý cho phiếu ${result.maintenance.ticketCode}.`);
    } else if (mode === 'complete') {
      const outcome = byId('maint-outcome').value;
      const result = await api(`/maintenance/${record.id}/complete`, {
        method: 'POST',
        payload: {
          resolutionNote: byId('maint-resolution').value,
          outcome,
          conditionNote: byId('maint-unit-condition').value,
        },
      });
      maintenanceDialog.close();
      const msg = outcome === 'returned_to_stock'
        ? `Đã hoàn tất ${result.maintenance.ticketCode} và đưa ${result.unit.code} về kho (tồn khả dụng: ${result.equipment.available}).`
        : `Đã hoàn tất ${result.maintenance.ticketCode} và chuyển ${result.unit.code} sang ngừng sử dụng.`;
      await updateDashboardAfterChange(msg);
    }
  }, (failure) => {
    error.textContent = failure.message;
    error.hidden = false;
  });
});

document.addEventListener('click', (event) => {
  const historyBtn = event.target.closest('[data-open-unit-history]');
  if (historyBtn && !busy && ['staff', 'admin'].includes(currentRole)) {
    openUnitHistoryDialog(historyBtn.dataset.openUnitHistory);
  }
});

byId('loan-filters').addEventListener('click', (event) => {
  const button = event.target.closest('[data-loan-filter]');
  if (!button) return;
  loanFilter = button.dataset.loanFilter;
  renderLoans();
});
byId('loan-search').addEventListener('input', renderLoans);
byId('new-loan').addEventListener('click', () => openLoanDialog(dashboard.equipment.find((item) => item.canBorrow)));

byId('equipment-list').addEventListener('click', (event) => {
  const requestBtn = event.target.closest('[data-request]');
  if (requestBtn && !busy) {
    const item = dashboard.equipment.find((equipment) => equipment.id === requestBtn.dataset.request);
    if (item?.canBorrow) openLoanDialog(item);
    return;
  }

  const unitsBtn = event.target.closest('[data-open-units]');
  if (unitsBtn && !busy) {
    openUnitsDialog(unitsBtn.dataset.openUnits);
    return;
  }

  const editBtn = event.target.closest('[data-edit-equipment]');
  if (editBtn && !busy) {
    const item = (catalogData?.items ?? dashboard.equipment).find((equipment) => equipment.id === editBtn.dataset.editEquipment);
    if (item) openCatalogDialog(item);
    return;
  }

  const pauseBtn = event.target.closest('[data-toggle-pause]');
  if (pauseBtn && !busy) {
    const equipmentId = pauseBtn.dataset.togglePause;
    const paused = pauseBtn.dataset.nextPaused === 'true';
    perform(async () => {
      await api(`/catalog/${encodeURIComponent(equipmentId)}/borrowing-status`, {
        method: 'POST',
        payload: { paused },
      });
      await updateDashboardAfterChange(
        paused ? `Đã tạm ngừng cho mượn loại thiết bị ${equipmentId}.` : `Đã mở lại cho mượn loại thiết bị ${equipmentId}.`
      );
    });
  }
});

byId('add-loan-line').addEventListener('click', () => {
  const availableItems = dashboard.equipment.filter((item) => item.canBorrow);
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
