/**
 * Bộ thành phần giao diện dùng chung (UI Kit) theo design system Kho Thiết Bị.
 * Các thành viên trong nhóm có thể import trực tiếp từ '/ui-kit.js' để tái sử dụng:
 * nút bấm, badge trạng thái, bộ lọc, bảng responsive mobile, thông báo lỗi và thẻ thống kê.
 */

export function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

export const UI_STATUS_META = {
  loan: {
    pending: { label: 'Chờ duyệt', tone: 'neutral' },
    approved: { label: 'Chờ bàn giao', tone: 'good' },
    borrowed: { label: 'Đang mượn', tone: 'neutral' },
    overdue: { label: 'Quá hạn', tone: 'attention' },
    returned: { label: 'Đã trả', tone: 'good' },
    rejected: { label: 'Đã từ chối', tone: 'attention' },
    cancelled: { label: 'Đã hủy', tone: 'soft' },
  },
  urgency: {
    overdue: { label: 'Đã quá hạn', tone: 'attention' },
    due_soon: { label: 'Sắp đến hạn (≤ 24h)', tone: 'attention' },
    upcoming: { label: 'Đang trong hạn', tone: 'good' },
  },
  unit: {
    available: { label: 'Có sẵn', tone: 'good' },
    reserved: { label: 'Giữ chỗ', tone: 'neutral' },
    borrowed: { label: 'Đang mượn', tone: 'neutral' },
    maintenance: { label: 'Bảo trì', tone: 'attention' },
    retired: { label: 'Ngừng sử dụng', tone: 'soft' },
    returned_good: { label: 'Trả tốt', tone: 'good' },
    returned_maintenance: { label: 'Bảo trì', tone: 'attention' },
  },
  maintenance: {
    pending: { label: 'Chờ bảo trì', tone: 'attention' },
    in_progress: { label: 'Đang xử lý', tone: 'neutral' },
    resolved: { label: 'Đã hoàn tất', tone: 'good' },
  },
};

function renderAttrs(attrs = {}) {
  return Object.entries(attrs)
    .filter(([, value]) => value !== undefined && value !== null && value !== false)
    .map(([key, value]) => (value === true ? key : `${key}="${escapeHTML(value)}"`))
    .join(' ');
}

/**
 * Thành phần Nút bấm chuẩn hóa (primary | secondary | danger, cỡ thường hoặc small).
 */
export function uiButton({
  label,
  variant = 'secondary',
  size = '',
  iconHtml = '',
  type = 'button',
  disabled = false,
  className = '',
  attrs = {},
}) {
  const classes = ['button', variant, size, className].filter(Boolean).join(' ');
  const attrString = renderAttrs({ ...attrs, type, disabled });
  return `<button class="${classes}" ${attrString}>${iconHtml}${escapeHTML(label)}</button>`;
}

/**
 * Thành phần Badge trạng thái chuẩn hóa (good | attention | soft | neutral).
 */
export function uiBadge({ label, tone = 'neutral', dot = false }) {
  const toneClass = tone && tone !== 'neutral' ? ` ${tone}` : '';
  const dotHtml = dot ? '<span class="badge-dot"></span>' : '';
  return `<span class="badge${toneClass}">${dotHtml}${escapeHTML(label)}</span>`;
}

export function uiStatusBadge(statusKey, group = 'loan', { dot = false } = {}) {
  const meta = UI_STATUS_META[group]?.[statusKey] ?? { label: statusKey, tone: 'neutral' };
  return uiBadge({ label: meta.label, tone: meta.tone, dot });
}

/**
 * Thành phần Thanh bộ lọc dạng pill chuẩn hóa.
 */
export function uiFilterBar({ items, activeKey, dataAttr }) {
  return items.map((item) => {
    const countSuffix = item.count !== undefined && item.count !== null ? ` (${item.count})` : '';
    const pressed = item.key === activeKey ? 'true' : 'false';
    return `<button type="button" class="filter" ${dataAttr}="${escapeHTML(item.key)}" aria-pressed="${pressed}">${escapeHTML(item.label)}${escapeHTML(countSuffix)}</button>`;
  }).join('');
}

/**
 * Thành phần Thông báo lỗi / cảnh báo / thông tin inline chuẩn hóa.
 */
export function uiAlert({ message = '', tone = 'error', id = '', hidden = false }) {
  const roleAttr = tone === 'error' ? 'role="alert"' : 'role="status"';
  const idAttr = id ? `id="${escapeHTML(id)}"` : '';
  const hiddenAttr = hidden ? 'hidden' : '';
  return `<div ${idAttr} class="ui-alert ${escapeHTML(tone)}" ${roleAttr} ${hiddenAttr}>${escapeHTML(message)}</div>`;
}

/**
 * Thành phần Trạng thái rỗng chuẩn hóa.
 */
export function uiEmptyState(message) {
  return `<p class="empty">${escapeHTML(message)}</p>`;
}

/**
 * Thành phần Thẻ chỉ số Dashboard chuẩn hóa.
 */
export function uiStatCard({ iconHtml, value, label, sublabel = '', tone = '' }) {
  const toneClass = tone ? ` tone-${tone}` : '';
  return `<article class="metric${toneClass}">
    <span class="metric-icon" data-icon>${iconHtml}</span>
    <div>
      <strong>${escapeHTML(value)}</strong>
      <small>${escapeHTML(label)}</small>
      ${sublabel ? `<span class="metric-sub">${escapeHTML(sublabel)}</span>` : ''}
    </div>
  </article>`;
}

/**
 * Thành phần Bảng dữ liệu chuẩn hóa, tự động chuyển bố cục thẻ gọn trên màn hình mobile.
 * columns: [{ key, label, align?, render?(row) }]
 */
export function uiTable({ columns, rows, emptyMessage = 'Không có dữ liệu phù hợp.', ariaLabel = '' }) {
  if (!rows.length) {
    return uiEmptyState(emptyMessage);
  }

  const headHtml = columns.map((col) => {
    const alignClass = col.align ? ` class="align-${col.align}"` : '';
    return `<th scope="col"${alignClass}>${escapeHTML(col.label)}</th>`;
  }).join('');

  const bodyHtml = rows.map((row) => {
    const cells = columns.map((col) => {
      const content = typeof col.render === 'function' ? col.render(row) : escapeHTML(row[col.key] ?? '');
      const alignClass = col.align ? ` class="align-${col.align}"` : '';
      return `<td data-label="${escapeHTML(col.label)}"${alignClass}>${content}</td>`;
    }).join('');
    return `<tr>${cells}</tr>`;
  }).join('');

  const ariaAttr = ariaLabel ? ` aria-label="${escapeHTML(ariaLabel)}"` : '';
  return `<div class="ui-table-wrap">
    <table class="ui-table"${ariaAttr}>
      <thead><tr>${headHtml}</tr></thead>
      <tbody>${bodyHtml}</tbody>
    </table>
  </div>`;
}
