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
};

const views = {
  'tong-quan': 'Tổng quan',
  'phieu-muon': 'Phiếu mượn',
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
const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);
const normalize = (text) => text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd').trim();
const empty = (message) => `<p class="empty">${escapeHTML(message)}</p>`;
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

byId('categories').innerHTML = Object.entries(categories).map(([key, label]) =>
  `<button type="button" class="filter" data-category="${key}" aria-pressed="${key === 'all'}">${label}</button>`
).join('');

function formatLoanTitle(loan) {
  if (!loan.lines?.length) return loan.equipmentName;
  return loan.lines
    .map((line) => (line.quantity > 1 ? `${line.equipmentName} ×${line.quantity}` : line.equipmentName))
    .join(' + ');
}

function pageFromHash() {
  const key = location.hash.slice(1);
  if (key === 'tai-khoan' && currentRole !== 'admin') return 'tong-quan';
  return Object.hasOwn(views, key) ? key : 'tong-quan';
}

function showPage(focus = false) {
  const page = pageFromHash();
  for (const id of Object.keys(views)) byId(id).hidden = !dashboard || id !== page;
  for (const link of navigation.querySelectorAll('a')) {
    if (link.hash === `#${page}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  byId('mobile-nav-label').textContent = views[page];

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

function renderMetrics() {
  const staff = currentRole !== 'student';
  const available = dashboard.equipment.reduce((total, item) => total + item.available, 0);
  const pendingOrHandover = dashboard.loans.filter((loan) =>
    loan.status === 'pending' || loan.status === 'approved' || Boolean(loan.summary?.pendingExtension)
  ).length;
  const late = dashboard.loans.filter(isOverdueLoan).length;
  const maintenanceCount = (dashboard.maintenance ?? []).filter((record) => record.status !== 'resolved').length;

  const cards = staff
    ? [
        ['box', available, 'Thiết bị sẵn sàng'],
        ['clipboard', pendingOrHandover, 'Cần duyệt / bàn giao'],
        ['clock', late, 'Phiếu quá hạn'],
        ['wrench', maintenanceCount, 'Chờ bảo trì'],
      ]
    : [
        ['box', available, 'Thiết bị sẵn sàng'],
        ['clipboard', dashboard.loans.filter((loan) => ['pending', 'approved', 'borrowed'].includes(loan.status)).length, 'Phiếu đang theo dõi'],
        ['clock', late, 'Phiếu quá hạn'],
      ];

  const metricsEl = byId('metrics');
  metricsEl.classList.toggle('four-col', staff);
  metricsEl.innerHTML = cards.map(([name, count, label]) =>
    `<article class="metric"><span class="metric-icon" data-icon>${icon(name)}</span><div><strong>${count}</strong><small>${label}</small></div></article>`
  ).join('');
}

function matchesLoanFilter(loan, filterKey) {
  if (filterKey === 'all') return true;
  if (filterKey === 'overdue') return isOverdueLoan(loan);
  if (filterKey === 'extension') return Boolean(loan.summary?.pendingExtension);
  return loan.status === filterKey;
}

function renderLoanFilters() {
  byId('loan-filters').innerHTML = loanFilterDefinitions.map(([key, label]) => {
    const count = dashboard.loans.filter((loan) => matchesLoanFilter(loan, key)).length;
    const countText = key === 'all' || count > 0 ? ` (${count})` : '';
    return `<button type="button" class="filter" data-loan-filter="${key}" aria-pressed="${loanFilter === key}">${label}${countText}</button>`;
  }).join('');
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

    return `<article class="list-item ${late ? 'overdue-card' : ''}">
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

function renderNotifications() {
  const unread = dashboard.notifications.filter((notice) => !notice.readAt).length;
  byId('read-all').hidden = unread === 0;
  byId('notification-description').textContent = unread ? `${unread} thông báo chưa đọc.` : 'Bạn đã xem hết thông báo.';
  for (const indicator of document.querySelectorAll('.unread-indicator')) indicator.hidden = !unread;
  document.querySelector('.header-bell').setAttribute('aria-label', unread ? `Thông báo, ${unread} chưa đọc` : 'Thông báo');

  byId('notifications-list').innerHTML = dashboard.notifications.map((notice) =>
    `<article class="list-item notification ${notice.readAt ? '' : 'unread'}">
      <span class="item-icon ${notice.type === 'overdue' ? 'attention' : ''}" data-icon>${icon(notice.type === 'overdue' ? 'clock' : 'bell')}</span>
      <div class="item-content">
        <div class="item-title"><h2>${escapeHTML(notice.title)}</h2>${notice.readAt ? '' : '<span class="badge good">Chưa đọc</span>'}</div>
        <p>${escapeHTML(notice.message)}</p><p class="dates">${dateLabel(notice.createdAt)}</p>
      </div>
    </article>`
  ).join('') || empty('Chưa có thông báo.');
}

function renderDashboard() {
  const { name, role, username, studentCode } = dashboard.user;
  currentRole = role;
  hideLogin();
  byId('user-name').textContent = name;
  byId('user-role').textContent = roleLabels[role];
  byId('avatar').textContent = name.split(' ').map((word) => word[0]).join('').slice(0, 3);
  byId('account-detail').textContent = `@${username}${studentCode ? ` · ${studentCode}` : ''}`;
  rolePicker.querySelector('summary').setAttribute('aria-label', `${name}, ${roleLabels[role]}. Mở menu tài khoản`);
  byId('nav-accounts').hidden = role !== 'admin';
  renderMetrics();
  renderEquipment();
  renderLoans();
  renderNotifications();
  byId('load-status').hidden = true;
  showPage();
  if (role === 'admin') loadAccounts();
}

async function refresh() {
  dashboard = await api('/dashboard');
  renderDashboard();
}

function syncBusyButtons() {
  const controls = document.querySelectorAll(
    '#logout-btn, [data-action], [data-open-detail], [data-open-handover], [data-open-return], [data-open-extension], [data-open-review], [data-close-dialog], #new-loan, #check-overdue, #read-all, #approve-extension-btn, #reject-extension-btn, dialog button[type="submit"]'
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
  const { count } = await api('/loans/overdue-check', { method: 'POST' });
  await updateDashboardAfterChange(count ? `Đã gửi ${count} thông báo quá hạn.` : 'Không có phiếu quá hạn mới.');
}));

byId('read-all').addEventListener('click', () => perform(async () => {
  await api('/notifications/read', { method: 'POST' });
  await updateDashboardAfterChange('Đã đánh dấu thông báo là đã đọc.');
}));

function loadDashboard() {
  return perform(refresh, () => {
    const status = byId('load-status');
    status.innerHTML = 'Không tải được dữ liệu kho. <button class="button secondary small" type="button">Thử lại</button>';
    status.querySelector('button').addEventListener('click', loadDashboard);
  });
}

loadDashboard();
