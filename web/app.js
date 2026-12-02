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
};

const views = {
  'tong-quan': 'Tổng quan',
  'phieu-muon': 'Phiếu mượn',
  'thong-bao': 'Thông báo',
};

const categories = {
  all: 'Tất cả',
  imaging: 'Ghi hình',
  audio: 'Âm thanh',
  accessories: 'Phụ kiện',
  storage: 'Lưu trữ',
};

const statusLabels = {
  pending: 'Chờ duyệt',
  approved: 'Chờ nhận',
  rejected: 'Đã từ chối',
  borrowed: 'Đang mượn',
  returned: 'Đã trả',
  cancelled: 'Đã hủy',
};

const actionLabels = {
  approve: ['Duyệt', 'Đã duyệt phiếu mượn.'],
  reject: ['Từ chối', 'Đã từ chối phiếu mượn.'],
  handover: ['Bàn giao', 'Đã xác nhận bàn giao.'],
  return: ['Nhận trả', 'Đã xác nhận trả thiết bị.'],
  cancel: ['Hủy phiếu', 'Đã hủy phiếu mượn.'],
};

const roleLabels = { student: 'Sinh viên', staff: 'Nhân viên' };
const dateTime = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
const byId = (id) => document.getElementById(id);
const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);
const normalize = (text) => text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd').trim();
const empty = (message) => `<p class="empty">${escapeHTML(message)}</p>`;
const overdue = (loan) => loan.status === 'borrowed' && Date.parse(loan.dueAt) < Date.now();
const dateLabel = (date) => dateTime.format(new Date(date));

const rolePicker = document.querySelector('.role-picker');
const navigation = document.querySelector('.floating-nav');
const dialog = byId('loan-dialog');
const form = byId('loan-form');
let currentRole = localStorage.getItem('equipment-demo-role') === 'staff' ? 'staff' : 'student';
let dashboard;
let category = 'all';
let selectedEquipment;
let busy = false;
let toastTimer;

for (const element of document.querySelectorAll('[data-icon]')) element.innerHTML = icon(element.dataset.icon);

byId('categories').innerHTML = Object.entries(categories).map(([key, label]) =>
  `<button type="button" class="filter" data-category="${key}" aria-pressed="${key === 'all'}">${label}</button>`
).join('');

function pageFromHash() {
  const key = location.hash.slice(1);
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

async function api(path, { method = 'GET', payload, role = currentRole } = {}) {
  const response = await fetch(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Demo-Role': role },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message);
  return result;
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
  const staff = currentRole === 'staff';
  byId('catalog-count').textContent = `Hiển thị ${filtered.length} / ${dashboard.equipment.length} loại thiết bị`;
  for (const button of byId('categories').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', button.dataset.category === category);
  }

  byId('equipment-list').innerHTML = filtered.map((item) => {
    const available = item.available > 0;
    return `<article class="equipment-card">
      <div class="equipment-photo ${escapeHTML(item.photo)}" aria-hidden="true"></div>
      <span class="badge ${available ? 'good' : 'attention'}"><span class="badge-dot"></span>${available ? 'Còn thiết bị' : 'Đang hết'}</span>
      <div class="equipment-info">
        <div class="metadata"><span>${categories[item.category]} · ${escapeHTML(item.id)}</span><span>${item.available}/${item.quantity} sẵn</span></div>
        <h3>${escapeHTML(item.name)}</h3>
        <p>${escapeHTML(item.description)}</p>
        ${staff ? '' : `<button type="button" class="button secondary small" data-request="${escapeHTML(item.id)}" ${available && !busy ? '' : 'disabled'}>${icon('plus')} Yêu cầu mượn</button>`}
      </div>
    </article>`;
  }).join('') || empty('Không tìm thấy thiết bị phù hợp.');
}

function renderMetrics() {
  const available = dashboard.equipment.reduce((total, item) => total + item.available, 0);
  const pending = dashboard.loans.filter((loan) => loan.status === 'pending').length;
  const late = dashboard.loans.filter(overdue).length;

  byId('metrics').innerHTML = [
    ['box', available, 'Thiết bị sẵn sàng'],
    ['clipboard', pending, 'Phiếu chờ duyệt'],
    ['clock', late, 'Phiếu quá hạn'],
  ].map(([name, count, label]) =>
    `<article class="metric"><span class="metric-icon" data-icon>${icon(name)}</span><div><strong>${count}</strong><small>${label}</small></div></article>`
  ).join('');
}

function renderLoans() {
  const staff = currentRole === 'staff';
  byId('loan-description').textContent = staff
    ? 'Duyệt yêu cầu, xác nhận bàn giao và nhận trả thiết bị.'
    : 'Theo dõi yêu cầu và hạn trả thiết bị của bạn.';
  byId('check-overdue').hidden = !staff;

  byId('loans-list').innerHTML = dashboard.loans.map((loan) => {
    const late = overdue(loan);
    const tone = late || loan.status === 'rejected' ? 'attention' : ['approved', 'returned'].includes(loan.status) ? 'good' : '';
    const actions = staff
      ? ({ pending: ['approve', 'reject'], approved: ['handover'], borrowed: ['return'] })[loan.status] ?? []
      : loan.status === 'pending' ? ['cancel'] : [];

    return `<article class="list-item">
      <span class="item-icon" data-icon>${icon('clipboard')}</span>
      <div class="item-content">
        <div class="item-title"><h2>${escapeHTML(loan.equipmentName)}</h2><span class="badge ${tone}">${late ? 'Quá hạn' : statusLabels[loan.status]}</span></div>
        <p>${staff ? `${escapeHTML(loan.borrowerName)} · ` : ''}${escapeHTML(loan.purpose)}</p>
        <p class="dates"><span>Gửi lúc ${dateLabel(loan.createdAt)}</span>${loan.dueAt ? `<span class="${late ? 'late' : ''}">Hạn trả ${dateLabel(loan.dueAt)}</span>` : ''}</p>
      </div>
      ${actions.length ? `<div class="list-actions">${actions.map((action) =>
        `<button type="button" class="button small ${['approve', 'handover', 'return'].includes(action) ? 'primary' : 'secondary'}" data-action="${action}" data-loan="${loan.id}" ${busy ? 'disabled' : ''}>${actionLabels[action][0]}</button>`
      ).join('')}</div>` : ''}
    </article>`;
  }).join('') || empty('Chưa có phiếu mượn.');
}

function renderNotifications() {
  const unread = dashboard.notifications.filter((notice) => !notice.readAt).length;
  byId('read-all').hidden = unread === 0;
  byId('notification-description').textContent = unread ? `${unread} thông báo chưa đọc.` : 'Bạn đã xem hết thông báo.';
  for (const indicator of document.querySelectorAll('.unread-indicator')) indicator.hidden = !unread;
  document.querySelector('.header-bell').setAttribute('aria-label', unread ? `Thông báo, ${unread} chưa đọc` : 'Thông báo');

  byId('notifications-list').innerHTML = dashboard.notifications.map((notice) =>
    `<article class="list-item notification ${notice.readAt ? '' : 'unread'}">
      <span class="item-icon" data-icon>${icon(notice.type === 'overdue' ? 'clock' : 'bell')}</span>
      <div class="item-content">
        <div class="item-title"><h2>${escapeHTML(notice.title)}</h2>${notice.readAt ? '' : '<span class="badge good">Chưa đọc</span>'}</div>
        <p>${escapeHTML(notice.message)}</p><p class="dates">${dateLabel(notice.createdAt)}</p>
      </div>
    </article>`
  ).join('') || empty('Chưa có thông báo.');
}

function renderDashboard() {
  const { name, role } = dashboard.user;
  byId('user-name').textContent = name;
  byId('user-role').textContent = roleLabels[role];
  byId('avatar').textContent = name.split(' ').map((word) => word[0]).join('');
  rolePicker.querySelector('summary').setAttribute('aria-label', `${name}, ${roleLabels[role]}. Đổi tài khoản demo`);
  for (const button of rolePicker.querySelectorAll('[data-role]')) {
    button.setAttribute('aria-pressed', button.dataset.role === role ? 'true' : 'false');
  }
  renderMetrics();
  renderEquipment();
  renderLoans();
  renderNotifications();
  byId('load-status').hidden = true;
  showPage();
}

async function refresh() {
  dashboard = await api('/dashboard');
  renderDashboard();
}

function syncBusyButtons() {
  const controls = document.querySelectorAll('[data-role], [data-action], #check-overdue, #read-all, #close-dialog, #loan-form button[type="submit"]');
  for (const button of controls) button.disabled = busy;
  for (const button of document.querySelectorAll('[data-request]')) {
    button.disabled = busy || !dashboard.equipment.find((item) => item.id === button.dataset.request)?.available;
  }
}

async function perform(work, onError = (error) => notify(error.message, true)) {
  if (busy) return;
  busy = true;
  syncBusyButtons();
  try {
    await work();
  } catch (error) {
    onError(error);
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

function openLoanDialog(item) {
  selectedEquipment = item;
  form.reset();
  byId('form-error').hidden = true;
  byId('dialog-equipment').textContent = `${item.id} · ${item.name}`;
  dialog.showModal();
  byId('purpose').focus();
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
});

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
  const button = event.target.closest('[data-role]');
  if (!button) return;
  rolePicker.open = false;
  rolePicker.querySelector('summary').focus();

  const role = button.dataset.role;
  if (role === currentRole) return;
  perform(async () => {
    const nextDashboard = await api('/dashboard', { role });
    currentRole = role;
    localStorage.setItem('equipment-demo-role', role);
    dashboard = nextDashboard;
    renderDashboard();
    notify(`Đang xem với vai trò ${roleLabels[role].toLowerCase()}.`);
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

byId('equipment-list').addEventListener('click', (event) => {
  const button = event.target.closest('[data-request]');
  if (!button || busy) return;
  const item = dashboard.equipment.find((equipment) => equipment.id === button.dataset.request);
  if (item?.available) openLoanDialog(item);
});

byId('close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const error = byId('form-error');
  error.hidden = true;

  perform(async () => {
    const payload = { equipmentId: selectedEquipment.id, purpose: byId('purpose').value };
    await api('/loans', { method: 'POST', payload });
    dialog.close();
    await updateDashboardAfterChange('Đã gửi yêu cầu mượn.');
    location.hash = 'phieu-muon';
  }, (failure) => {
    error.textContent = failure.message;
    error.hidden = false;
  });
});

byId('loans-list').addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { loan, action } = button.dataset;

  perform(async () => {
    await api(`/loans/${loan}/actions`, { method: 'POST', payload: { action } });
    await updateDashboardAfterChange(actionLabels[action][1]);
  });
});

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
