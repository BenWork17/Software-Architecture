/**
 * Mô-đun giao diện riêng cho 4 luồng nghiệp vụ của Bảo:
 * 1. Bàn giao thiết bị theo mã vật lý (áp dụng hạn trả ngắn nhất theo Strategy)
 * 2. Nhận trả từng chiếc (trả tốt cộng +1 tồn / hỏng hoặc thiếu phụ kiện chuyển bảo trì)
 * 3. Sinh viên gửi yêu cầu gia hạn (trước hạn, tối đa 1 lần duyệt)
 * 4. Thủ kho duyệt hoặc từ chối yêu cầu gia hạn
 *
 * Dùng Dependency Injection (initBaoWorkflows) nhận các helper từ app.js để dễ đọc và dễ debug độc lập.
 */
export function initBaoWorkflows({
  api,
  byId,
  escapeHTML,
  dateLabel,
  categories,
  categoryDays,
  unitStatusLabels,
  formatLoanTitle,
  perform,
  updateDashboardAfterChange,
}) {
  const handoverDialog = byId('handover-dialog');
  const handoverForm = byId('handover-form');
  const returnDialog = byId('return-dialog');
  const returnForm = byId('return-form');
  const extensionDialog = byId('extension-dialog');
  const extensionForm = byId('extension-form');
  const extensionReviewDialog = byId('extension-review-dialog');

  let activeHandoverLoan = null;
  let activeReturnLoan = null;
  let activeExtensionLoan = null;
  let activeReviewLoan = null;

  function showFormError(elementId, message) {
    const errorEl = byId(elementId);
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  function clearFormError(elementId) {
    byId(elementId).hidden = true;
  }

  // ---- 1. Hộp thoại bàn giao thiết bị ----

  function renderHandoverCard(item) {
    return `<div class="inspection-card" data-handover-item="${item.id}">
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
    </div>`;
  }

  function openHandoverDialog(loan) {
    activeHandoverLoan = loan;
    clearFormError('handover-error');

    byId('handover-meta').innerHTML =
      `Phiếu <strong>#${loan.id}</strong> · Người mượn: <strong>${escapeHTML(loan.borrowerName)}</strong> · ${escapeHTML(loan.purpose)}`;

    const policyDays = loan.summary?.policyDays ?? 3;
    const distinctCategories = [
      ...new Set(loan.items.map((item) => `${categories[item.category]} (${categoryDays[item.category]} ngày)`)),
    ];
    byId('handover-policy').innerHTML =
      `<strong>Chính sách hạn trả (Strategy):</strong> Áp dụng <strong>${policyDays} ngày</strong> kể từ lúc bàn giao` +
      (distinctCategories.length > 1
        ? ` — lấy hạn ngắn nhất giữa các nhóm: ${escapeHTML(distinctCategories.join(', '))}.`
        : ` (${escapeHTML(distinctCategories[0] ?? '')}).`);

    const reserved = loan.items.filter((item) => item.status === 'reserved');
    byId('handover-items').innerHTML = reserved.map(renderHandoverCard).join('');
    handoverDialog.showModal();
  }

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

  handoverForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!activeHandoverLoan) return;
    clearFormError('handover-error');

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
    }, (failure) => showFormError('handover-error', failure.message));
  });

  // ---- 2. Hộp thoại nhận trả theo từng thiết bị ----

  function renderReturnCard(item) {
    return `<div class="inspection-card" data-return-item="${item.id}">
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
    </div>`;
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
      card.querySelector('.inspection-fields').hidden = !checked;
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
    clearFormError('return-error');

    const unreturned = loan.items.filter((item) => item.status === 'borrowed');
    const returned = loan.items.filter((item) => item.status !== 'borrowed');

    byId('return-meta').innerHTML =
      `Phiếu <strong>#${loan.id}</strong> · Người mượn: <strong>${escapeHTML(loan.borrowerName)}</strong> · Còn <strong>${unreturned.length}/${loan.items.length}</strong> chiếc chưa trả.`;

    byId('return-items').innerHTML = unreturned.map(renderReturnCard).join('');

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

  byId('return-items').addEventListener('change', updateReturnDialogVisuals);

  returnForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!activeReturnLoan) return;
    clearFormError('return-error');

    const items = Array.from(byId('return-items').querySelectorAll('[data-return-item]'))
      .filter((card) => card.querySelector('[data-field="selected"]').checked)
      .map((card) => ({
        loanItemId: Number(card.dataset.returnItem),
        accessoriesStatus: card.querySelector('[data-field="accessoriesStatus"]').value,
        condition: card.querySelector('[data-field="condition"]').value,
        note: card.querySelector('[data-field="note"]').value,
      }));

    if (!items.length) {
      showFormError('return-error', 'Vui lòng chọn ít nhất một thiết bị để nhận trả.');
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
    }, (failure) => showFormError('return-error', failure.message));
  });

  // ---- 3. Hộp thoại sinh viên gửi yêu cầu gia hạn ----

  function openExtensionDialog(loan) {
    activeExtensionLoan = loan;
    extensionForm.reset();
    clearFormError('extension-error');

    const extraDays = loan.summary?.policyDays ?? 3;
    const projected = new Date(Date.parse(loan.dueAt) + extraDays * 86_400_000).toISOString();
    const codes = loan.items.map((item) => item.unitCode).join(', ');

    byId('extension-meta').innerHTML =
      `Phiếu <strong>#${loan.id}</strong> (${escapeHTML(codes)}) · ${escapeHTML(formatLoanTitle(loan))}`;
    byId('extension-policy').innerHTML =
      `<strong>Hạn trả hiện tại:</strong> ${dateLabel(loan.dueAt)}<br>` +
      `<strong>Hạn mới dự kiến (+${extraDays} ngày theo Strategy):</strong> ${dateLabel(projected)}<br>` +
      'Mỗi phiếu được gia hạn tối đa 1 lần và cần gửi trước hạn trả.';

    extensionDialog.showModal();
    byId('extension-reason').focus();
  }

  extensionForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!activeExtensionLoan) return;
    clearFormError('extension-error');

    perform(async () => {
      await api(`/loans/${activeExtensionLoan.id}/extensions`, {
        method: 'POST',
        payload: { reason: byId('extension-reason').value },
      });
      extensionDialog.close();
      await updateDashboardAfterChange('Đã gửi yêu cầu gia hạn cho thủ kho.');
    }, (failure) => showFormError('extension-error', failure.message));
  });

  // ---- 4. Hộp thoại thủ kho duyệt / từ chối gia hạn ----

  function openExtensionReviewDialog(loan) {
    const ext = loan.summary?.pendingExtension;
    if (!ext) return;
    activeReviewLoan = { loan, extension: ext };
    clearFormError('extension-review-error');
    byId('extension-review-note').value = '';

    const codes = loan.items.map((item) => item.unitCode).join(', ');
    byId('extension-review-meta').innerHTML =
      `Phiếu <strong>#${loan.id}</strong> · Người mượn: <strong>${escapeHTML(loan.borrowerName)}</strong> (${escapeHTML(codes)})`;
    byId('extension-review-detail').innerHTML =
      `<strong>Lý do sinh viên gửi:</strong> ${escapeHTML(ext.reason)}<br>` +
      `<strong>Hạn hiện tại:</strong> ${dateLabel(ext.previousDueAt)} → <strong>Hạn đề xuất (+${ext.extraDays} ngày):</strong> ${dateLabel(ext.proposedDueAt)}`;

    extensionReviewDialog.showModal();
    byId('extension-review-note').focus();
  }

  function submitExtensionReview(decision) {
    if (!activeReviewLoan) return;
    clearFormError('extension-review-error');

    perform(async () => {
      const { loan, extension } = activeReviewLoan;
      const updated = await api(`/loans/${loan.id}/extensions/${extension.id}/review`, {
        method: 'POST',
        payload: { decision, reviewNote: byId('extension-review-note').value },
      });
      extensionReviewDialog.close();
      const message = decision === 'approve'
        ? `Đã duyệt gia hạn phiếu #${updated.id}. Hạn trả mới: ${dateLabel(updated.dueAt)}.`
        : `Đã từ chối yêu cầu gia hạn phiếu #${updated.id}.`;
      await updateDashboardAfterChange(message);
    }, (failure) => showFormError('extension-review-error', failure.message));
  }

  byId('approve-extension-btn').addEventListener('click', () => submitExtensionReview('approve'));
  byId('reject-extension-btn').addEventListener('click', () => submitExtensionReview('reject'));

  return {
    dialogs: [handoverDialog, returnDialog, extensionDialog, extensionReviewDialog],
    openHandoverDialog,
    openReturnDialog,
    openExtensionDialog,
    openExtensionReviewDialog,
  };
}
