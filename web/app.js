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

const historyLabels = {
  request: 'Gửi yêu cầu',
  approve: 'Duyệt phiếu',
  reject: 'Từ chối phiếu',
  handover: 'Bàn giao thiết bị',
  return: 'Nhận trả thiết bị',
  cancel: 'Hủy phiếu',
  migration: 'Chuyển dữ liệu cũ',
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
const loanItems = byId('loan-items');
const detailDialog = byId('loan-detail');
const actionForm = byId('loan-action-form');
const actionNote = byId('loan-action-note');
let currentRole = localStorage.getItem('equipment-demo-role') === 'staff' ? 'staff' : 'student';
let dashboard;
let category = 'all';
let detailLoan;
let detailAction;
let busy = false;
let toastTimer;

for (const element of document.querySelectorAll('[data-icon]')) element.innerHTML = icon(element.dataset.icon);

byId('categories').innerHTML = Object.entries(categories).map(([key, label]) =>
  `<button type="button" class="filter" data-category="${key}" aria-pressed="${key === 'all'}">${label}</button>`
).join('');

for (const [status, label] of Object.entries({ all: 'Tất cả trạng thái', ...statusLabels, overdue: 'Quá hạn' })) {
  byId('loan-status').add(new Option(label, status));
}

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

function loanBadge(loan) {
  const late = overdue(loan);
  const tone = late || loan.status === 'rejected' ? 'attention' : ['approved', 'returned'].includes(loan.status) ? 'good' : '';
  return `<span class="badge ${tone}">${late ? 'Quá hạn' : statusLabels[loan.status]}</span>`;
}

function loanButtons(loan) {
  return loan.actions.map((action) =>
    `<button type="button" class="button small ${['approve', 'handover', 'return'].includes(action) ? 'primary' : 'secondary'}" data-action="${action}" data-loan="${loan.id}" ${busy ? 'disabled' : ''}>${actionLabels[action][0]}</button>`
  ).join('');
}

function renderLoans() {
  if (!dashboard) return;
  const staff = currentRole === 'staff';
  byId('loan-description').textContent = staff
    ? 'Duyệt yêu cầu, xác nhận bàn giao và nhận trả thiết bị.'
    : 'Theo dõi yêu cầu và hạn trả thiết bị của bạn.';
  byId('check-overdue').hidden = !staff;
  byId('new-loan').hidden = staff;
  const search = byId('loan-search');
  search.placeholder = staff ? 'Tìm người mượn hoặc mã thiết bị' : 'Tìm mã phiếu hoặc mã thiết bị';
  search.setAttribute('aria-label', search.placeholder);

  const query = normalize(search.value);
  const status = byId('loan-status').value;
  const filtered = dashboard.loans.filter((loan) => {
    if (status === 'overdue' && !overdue(loan)) return false;
    if (!['all', 'overdue'].includes(status) && loan.status !== status) return false;
    const equipment = loan.items.flatMap((item) => [item.equipmentId, item.equipmentName, ...item.unitCodes]);
    return normalize([`#${loan.id}`, staff ? loan.borrowerName : '', ...equipment].join(' ')).includes(query);
  });
  byId('loan-count').textContent = `${filtered.length} / ${dashboard.loans.length} phiếu`;

  byId('loans-list').innerHTML = filtered.map((loan) => {
    const summary = loan.items.map((item) => `${escapeHTML(item.equipmentName)} ×${item.quantity}`).join(' · ');
    return `<article class="list-item">
      <span class="item-icon" data-icon>${icon('clipboard')}</span>
      <div class="item-content">
        <div class="item-title"><h2>${summary}</h2><span class="loan-number">#${loan.id}</span>${loanBadge(loan)}</div>
        <p>${staff ? `${escapeHTML(loan.borrowerName)} · ` : ''}${escapeHTML(loan.purpose)}</p>
        <p class="dates"><span>Gửi lúc ${dateLabel(loan.createdAt)}</span>${loan.dueAt ? `<span class="${overdue(loan) ? 'late' : ''}">Hạn trả ${dateLabel(loan.dueAt)}</span>` : ''}</p>
      </div>
      <div class="list-actions">
        <button type="button" class="button secondary small" data-detail="${loan.id}" aria-label="Chi tiết phiếu #${loan.id}" ${busy ? 'disabled' : ''}>Chi tiết</button>
        ${loanButtons(loan)}
      </div>
    </article>`;
  }).join('') || empty(dashboard.loans.length ? 'Không tìm thấy phiếu phù hợp.' : 'Chưa có phiếu mượn.');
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
  const controls = document.querySelectorAll(
    '[data-role], [data-action], [data-detail], #new-loan, #check-overdue, #read-all, #close-dialog, #close-loan-detail, #back-loan-action, #confirm-loan-action'
  );
  for (const button of controls) button.disabled = busy;
  for (const button of document.querySelectorAll('[data-request]')) {
    button.disabled = busy || !dashboard.equipment.find((item) => item.id === button.dataset.request)?.available;
  }
  syncLoanRows();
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

function availableEquipment() {
  return dashboard?.equipment.filter((item) => item.available > 0) ?? [];
}

function syncLoanRows() {
  const choices = availableEquipment();
  const selects = [...loanItems.querySelectorAll('select')];
  const selected = new Set(selects.map((select) => select.value));
  for (const select of selects) {
    for (const option of select.options) option.disabled = option.value !== select.value && selected.has(option.value);
    select.disabled = busy;
    const row = select.closest('.loan-row');
    const quantity = row.querySelector('input');
    const available = choices.find((item) => item.id === select.value)?.available ?? 0;
    quantity.max = available;
    quantity.disabled = busy;
    row.querySelector('button').disabled = busy || selects.length === 1;
    row.querySelector('.loan-row-stock').textContent = `${select.value} · ${available} chiếc sẵn`;
  }
  byId('add-loan-item').disabled = busy || selects.length >= choices.length;
  form.querySelector('[type="submit"]').disabled = busy || selects.length === 0;
}

function addLoanRow(equipmentId) {
  const choices = availableEquipment();
  const used = new Set([...loanItems.querySelectorAll('select')].map((select) => select.value));
  const item = choices.find((choice) => choice.id === equipmentId && !used.has(choice.id))
    ?? choices.find((choice) => !used.has(choice.id));
  if (!item) return;

  const row = document.createElement('div');
  row.className = 'loan-row';
  row.innerHTML = `
    <label>Loại thiết bị<select required></select></label>
    <label>Số lượng<input type="number" required min="1" step="1" value="1"></label>
    <button type="button" class="icon-button" aria-label="Xóa dòng thiết bị">${icon('close')}</button>
    <small class="loan-row-stock"></small>
  `;
  const select = row.querySelector('select');
  for (const choice of choices) {
    select.add(new Option(choice.name, choice.id));
  }
  select.value = item.id;
  loanItems.append(row);
  syncLoanRows();
  return select;
}

function openLoanDialog(equipmentId) {
  form.reset();
  byId('form-error').hidden = true;
  loanItems.replaceChildren();
  const first = addLoanRow(equipmentId);
  if (!first) {
    notify('Kho hiện không có thiết bị khả dụng.', true);
    return;
  }
  dialog.showModal();
  first.focus();
}

function setDetailError(message) {
  const error = byId('loan-detail-error');
  error.textContent = message;
  error.hidden = !message;
}

function showActionForm(action) {
  detailAction = action;
  actionForm.hidden = !action;
  byId('loan-detail-actions').hidden = Boolean(action);
  actionNote.value = '';
  actionNote.required = action === 'reject';
  byId('loan-action-label').textContent = actionNote.required ? 'Lý do từ chối' : 'Ghi chú hủy phiếu (không bắt buộc)';
  byId('confirm-loan-action').textContent = action ? actionLabels[action][0] : 'Xác nhận';
  setDetailError('');
  if (action) actionNote.focus();
}

function renderLoanDetail(loan) {
  detailLoan = loan;
  byId('loan-detail-title').textContent = `Chi tiết phiếu #${loan.id}`;
  const items = loan.items.map((item) => `<li>
    <strong>${escapeHTML(item.equipmentName)} ×${item.quantity}</strong>
    <small>${escapeHTML(item.equipmentId)}${item.unitCodes.length ? ` · ${item.unitCodes.map(escapeHTML).join(', ')}` : ''}</small>
  </li>`).join('');
  const history = loan.history.map((event) => {
    const from = event.fromStatus ? `${statusLabels[event.fromStatus]} → ` : '';
    return `<li>
      <strong>${historyLabels[event.action]}</strong>
      <small>${from}${statusLabels[event.toStatus]}${event.actorName ? ` · ${escapeHTML(event.actorName)}` : ''}</small>
      <time datetime="${escapeHTML(event.occurredAt)}">${dateLabel(event.occurredAt)}</time>
      ${event.note ? `<p>${escapeHTML(event.note)}</p>` : ''}
    </li>`;
  }).join('');

  byId('loan-detail-body').innerHTML = `
    <p class="detail-meta">${loanBadge(loan)} <strong>${escapeHTML(loan.borrowerName)}</strong>
      ${loan.dueAt ? `<span>Hạn trả ${dateLabel(loan.dueAt)}</span>` : ''}</p>
    <div class="detail-section"><h3>Mục đích mượn</h3><p class="loan-purpose">${escapeHTML(loan.purpose)}</p></div>
    <div class="detail-section"><h3>Thiết bị trong phiếu</h3><ul class="detail-lines">${items}</ul></div>
    <div class="detail-section"><h3>Lịch sử xử lý</h3><ol class="detail-lines">${history}</ol></div>
  `;
  byId('loan-detail-actions').innerHTML = loanButtons(loan);
  showActionForm(null);
}

function openLoanDetail(id, action) {
  return perform(async () => {
    renderLoanDetail(await api(`/loans/${id}`));
    detailDialog.showModal();
    if (action && detailLoan.actions.includes(action)) showActionForm(action);
    else byId('loan-detail-title').focus();
  });
}

function submitLoanAction(id, action, note) {
  const showError = (error) => {
    if (detailDialog.open) setDetailError(error.message);
    else notify(error.message, true);
  };
  return perform(async () => {
    setDetailError('');
    await api(`/loans/${id}/actions`, { method: 'POST', payload: { action, note } });
    await updateDashboardAfterChange(actionLabels[action][1]);
    if (!detailDialog.open) return;

    try {
      renderLoanDetail(await api(`/loans/${id}`));
      byId('loan-detail-title').focus();
    } catch {
      detailDialog.close();
      notify(`${actionLabels[action][1]} Mở lại chi tiết để xem dữ liệu mới.`, true);
    }
  }, showError);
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
    byId('loan-search').value = '';
    byId('loan-status').value = 'all';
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
  if (item?.available) openLoanDialog(item.id);
});

byId('new-loan').addEventListener('click', () => openLoanDialog());
byId('add-loan-item').addEventListener('click', () => addLoanRow()?.focus());
loanItems.addEventListener('change', (event) => {
  if (!event.target.matches('select')) return;
  event.target.closest('.loan-row').querySelector('input').value = 1;
  syncLoanRows();
});
loanItems.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  button.closest('.loan-row').remove();
  syncLoanRows();
  byId('add-loan-item').focus();
});

byId('close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const error = byId('form-error');
  error.hidden = true;

  perform(async () => {
    const items = [...loanItems.querySelectorAll('.loan-row')].map((row) => ({
      equipmentId: row.querySelector('select').value,
      quantity: row.querySelector('input').valueAsNumber,
    }));
    const payload = { items, purpose: byId('purpose').value };
    await api('/loans', { method: 'POST', payload });
    dialog.close();
    byId('loan-search').value = '';
    byId('loan-status').value = 'all';
    await updateDashboardAfterChange('Đã gửi yêu cầu mượn.');
    location.hash = 'phieu-muon';
  }, (failure) => {
    error.textContent = failure.message;
    error.hidden = false;
  });
});

byId('loan-search').addEventListener('input', renderLoans);
byId('loan-status').addEventListener('change', renderLoans);
byId('loans-list').addEventListener('click', (event) => {
  const details = event.target.closest('[data-detail]');
  if (details) {
    openLoanDetail(details.dataset.detail);
    return;
  }
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { loan, action } = button.dataset;

  if (['reject', 'cancel'].includes(action)) openLoanDetail(loan, action);
  else submitLoanAction(loan, action);
});

byId('close-loan-detail').addEventListener('click', () => detailDialog.close());
detailDialog.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });
byId('loan-detail-actions').addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { loan, action } = button.dataset;
  if (['reject', 'cancel'].includes(action)) showActionForm(action);
  else submitLoanAction(loan, action);
});
byId('back-loan-action').addEventListener('click', () => {
  showActionForm(null);
  byId('loan-detail-actions').querySelector('button')?.focus();
});
actionForm.addEventListener('submit', (event) => {
  event.preventDefault();
  submitLoanAction(detailLoan.id, detailAction, actionNote.value);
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
