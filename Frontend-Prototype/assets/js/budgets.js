/* FinTrack — Budget management (frontend prototype)
 * Budget limits are stored locally and spending is calculated from the shared
 * FinTrack transaction store. Replace this storage layer with ASP.NET Core MVC
 * + SQL Server when the backend is implemented.
 */
(() => {
  'use strict';

  const BUDGET_KEY = 'fintrack-budgets-v1';
  const TRANSACTION_KEY = 'fintrack-transactions-v1';
  const CATEGORY_STORAGE_KEY = 'fintrack-categories-v1';
  const DEFAULT_PAGE_CATEGORIES = ['Makanan', 'Transportasi', 'Belanja', 'Tagihan', 'Kesehatan', 'Pendidikan', 'Hiburan', 'Lainnya'];
  function getSharedExpenseCategories() {
    try {
      const raw = localStorage.getItem(CATEGORY_STORAGE_KEY);
      if (raw === null) return [...DEFAULT_PAGE_CATEGORIES];
      const rows = JSON.parse(raw);
      if (!Array.isArray(rows)) return [...DEFAULT_PAGE_CATEGORIES];
      const names = [...new Set(rows.filter((item) => item?.type === 'expense' && typeof item.name === 'string' && item.name.trim()).map((item) => item.name.trim()))];
      return names.length ? names : [...DEFAULT_PAGE_CATEGORIES];
    } catch { return [...DEFAULT_PAGE_CATEGORIES]; }
  }
  const SEED_TRANSACTIONS = [
    { id: 'seed-001', type: 'expense', name: 'Kopi dan makan siang', amount: 85000, category: 'Makanan', date: '2026-11-17', wallet: 'GoPay' },
    { id: 'seed-002', type: 'income', name: 'Gaji bulanan', amount: 6500000, category: 'Gaji', date: '2026-11-15', wallet: 'BCA' },
    { id: 'seed-003', type: 'expense', name: 'Transportasi', amount: 42000, category: 'Transportasi', date: '2026-11-14', wallet: 'GoPay' },
    { id: 'seed-004', type: 'expense', name: 'Belanja kebutuhan', amount: 230000, category: 'Belanja', date: '2026-11-12', wallet: 'Tunai' },
    { id: 'seed-005', type: 'expense', name: 'Tagihan listrik', amount: 285000, category: 'Tagihan', date: '2026-11-10', wallet: 'BCA' },
    { id: 'seed-006', type: 'income', name: 'Hadiah proyek', amount: 750000, category: 'Lainnya', date: '2026-11-08', wallet: 'BCA' }
  ];
  const $ = (id) => document.getElementById(id);
  const localDate = () => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const currentMonth = () => localDate().slice(0, 7);
  const rupiah = (value) => window.FinTrack?.formatCurrency(value) || new Intl.NumberFormat('id-ID', {
    style: 'currency', currency: 'IDR', maximumFractionDigits: 0
  }).format(Number(value) || 0);
  const shortRupiah = (value) => window.FinTrack?.formatCurrency(value) || `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Number(value) || 0)}`;
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const makeId = () => `budget-${window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
  const formatMonth = (month) => {
    if (!/^\d{4}-\d{2}$/.test(month || '')) return month || '';
    const [year, number] = month.split('-').map(Number);
    return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(year, number - 1, 1));
  };

  const SEED_BUDGETS = () => {
    const month = currentMonth();
    return [
      { id: 'budget-seed-food', category: 'Makanan', month, limitAmount: 2000000, note: '' },
      { id: 'budget-seed-transport', category: 'Transportasi', month, limitAmount: 750000, note: '' },
      { id: 'budget-seed-shopping', category: 'Belanja', month, limitAmount: 1000000, note: '' },
      { id: 'budget-seed-bills', category: 'Tagihan', month, limitAmount: 1500000, note: '' },
      { id: 'budget-seed-health', category: 'Kesehatan', month, limitAmount: 500000, note: '' },
      { id: 'budget-seed-education', category: 'Pendidikan', month, limitAmount: 750000, note: '' }
    ];
  };

  let budgets = [];
  let transactions = [];
  let editingBudgetId = null;
  let budgetModalInstance = null;

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    if (!$('budgetsGrid') || !$('budgetForm')) return;

    budgets = loadBudgets();
    transactions = loadTransactions();

    const modal = $('budgetModal');
    if (modal && window.bootstrap?.Modal) {
      budgetModalInstance = bootstrap.Modal.getOrCreateInstance(modal);
      modal.addEventListener('hidden.bs.modal', resetForm);
    } else if (modal) {
      modal.querySelectorAll('[data-bs-dismiss="modal"]').forEach((button) => {
        button.addEventListener('click', closeFallbackModal);
      });
      modal.addEventListener('click', (event) => {
        if (event.target === modal) closeFallbackModal();
      });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && modal.classList.contains('show')) closeFallbackModal();
      });
    }

    document.querySelectorAll('[data-open-budget-modal]').forEach((button) => {
      button.addEventListener('click', () => openCreateForm());
    });
    $('budgetForm').addEventListener('submit', handleSubmit);
    $('budgetMonthFilter')?.addEventListener('change', render);
    $('budgetsGrid').addEventListener('click', handleBudgetAction);
    $('budgetResetMonth')?.addEventListener('click', () => {
      $('budgetMonthFilter').value = currentMonth();
      render();
    });

    if ($('budgetMonthFilter')) $('budgetMonthFilter').value = currentMonth();
    populateCategoryOptions();
    render();
  }

  function loadBudgets() {
    try {
      const saved = localStorage.getItem(BUDGET_KEY);
      if (saved === null) {
        const initial = SEED_BUDGETS();
        localStorage.setItem(BUDGET_KEY, JSON.stringify(initial));
        return initial;
      }
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) throw new Error('Format data anggaran tidak valid.');
      return parsed.filter((item) => item && typeof item.id === 'string' &&
        typeof item.category === 'string' && /^\d{4}-\d{2}$/.test(item.month || '') &&
        Number.isFinite(Number(item.limitAmount)) && Number(item.limitAmount) > 0);
    } catch (error) {
      console.error('FinTrack: gagal membaca data anggaran.', error);
      return [];
    }
  }

  function loadTransactions() {
    try {
      const saved = localStorage.getItem(TRANSACTION_KEY);
      if (saved === null) return [...SEED_TRANSACTIONS];
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) throw new Error('Format data transaksi tidak valid.');
      return parsed.filter((item) => item && ['income', 'expense'].includes(item.type) &&
        typeof item.category === 'string' && typeof item.date === 'string' && Number(item.amount) > 0);
    } catch (error) {
      console.error('FinTrack: gagal membaca transaksi untuk perhitungan anggaran.', error);
      return [];
    }
  }

  function persistBudgets(nextBudgets) {
    try {
      localStorage.setItem(BUDGET_KEY, JSON.stringify(nextBudgets));
      budgets = nextBudgets;
      return true;
    } catch (error) {
      console.error('FinTrack: gagal menyimpan anggaran.', error);
      notify('Anggaran belum tersimpan. Periksa ruang penyimpanan atau pengaturan browser.');
      return false;
    }
  }

  function getSelectedMonth() {
    return $('budgetMonthFilter')?.value || currentMonth();
  }

  function getMonthBudgets(month = getSelectedMonth()) {
    return budgets.filter((budget) => budget.month === month)
      .sort((a, b) => a.category.localeCompare(b.category, 'id'));
  }

  function getSpent(category, month = getSelectedMonth()) {
    return transactions.reduce((total, transaction) => {
      if (transaction.type !== 'expense' || transaction.category !== category || !transaction.date?.startsWith(month)) return total;
      return total + Number(transaction.amount || 0);
    }, 0);
  }

  function populateCategoryOptions(selected = '') {
    const select = $('budgetCategory');
    if (!select) return;
    const categories = [...new Set([
      ...getSharedExpenseCategories(),
      ...transactions.filter((item) => item.type === 'expense').map((item) => item.category)
    ])].filter(Boolean).sort((a, b) => a.localeCompare(b, 'id'));
    select.innerHTML = '<option value="">Pilih kategori pengeluaran</option>' + categories.map((category) =>
      `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`
    ).join('');
    if (selected && categories.includes(selected)) select.value = selected;
  }

  function openCreateForm() {
    editingBudgetId = null;
    const form = $('budgetForm');
    form.reset();
    form.dataset.mode = 'create';
    $('budgetModalTitle').textContent = 'Buat anggaran baru';
    $('budgetModalDescription').textContent = 'Tentukan batas pengeluaran untuk satu kategori pada bulan tertentu.';
    $('saveBudgetButton').textContent = 'Simpan anggaran';
    $('budgetMonth').value = getSelectedMonth();
    populateCategoryOptions();
    showModal();
  }

  function openEditForm(budget) {
    editingBudgetId = budget.id;
    const form = $('budgetForm');
    form.reset();
    form.dataset.mode = 'edit';
    $('budgetModalTitle').textContent = 'Edit anggaran';
    $('budgetModalDescription').textContent = 'Perbarui batas pengeluaran dan periode anggaran.';
    $('saveBudgetButton').textContent = 'Simpan perubahan';
    populateCategoryOptions(budget.category);
    form.elements.category.value = budget.category;
    form.elements.month.value = budget.month;
    form.elements.limitAmount.value = String(budget.limitAmount);
    form.elements.note.value = budget.note || '';
    showModal();
  }

  function showModal() {
    const modal = $('budgetModal');
    if (!modal) return;
    if (budgetModalInstance) {
      budgetModalInstance.show();
      return;
    }
    modal.style.display = 'block';
    modal.removeAttribute('aria-hidden');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('role', 'dialog');
    modal.classList.add('show');
    document.body.classList.add('modal-open');
    document.body.style.overflow = 'hidden';
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop fade show';
    backdrop.dataset.budgetModalBackdrop = 'true';
    backdrop.addEventListener('click', closeFallbackModal);
    document.body.appendChild(backdrop);
    window.setTimeout(() => $('budgetCategory')?.focus(), 80);
  }

  function closeFallbackModal() {
    const modal = $('budgetModal');
    if (!modal) return;
    modal.classList.remove('show');
    modal.style.display = 'none';
    modal.setAttribute('aria-hidden', 'true');
    modal.removeAttribute('aria-modal');
    modal.removeAttribute('role');
    document.querySelectorAll('[data-budget-modal-backdrop]').forEach((backdrop) => backdrop.remove());
    document.body.classList.remove('modal-open');
    document.body.style.overflow = '';
    resetForm();
  }

  function resetForm() {
    const form = $('budgetForm');
    if (!form) return;
    editingBudgetId = null;
    form.reset();
    form.dataset.mode = 'create';
    $('budgetModalTitle').textContent = 'Buat anggaran baru';
    $('budgetModalDescription').textContent = 'Tentukan batas pengeluaran untuk satu kategori pada bulan tertentu.';
    $('saveBudgetButton').textContent = 'Simpan anggaran';
  }

  function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const category = String(data.get('category') || '').trim();
    const month = String(data.get('month') || '').trim();
    const limitAmount = Number(data.get('limitAmount'));
    const note = String(data.get('note') || '').trim();

    if (!category) return notify('Pilih kategori pengeluaran terlebih dahulu.');
    if (!/^\d{4}-\d{2}$/.test(month)) return notify('Pilih bulan anggaran yang valid.');
    if (!Number.isFinite(limitAmount) || limitAmount <= 0) return notify('Batas anggaran harus lebih besar dari nol.');

    const duplicate = budgets.find((item) => item.id !== editingBudgetId && item.month === month && item.category.toLocaleLowerCase('id-ID') === category.toLocaleLowerCase('id-ID'));
    if (duplicate) return notify(`Anggaran kategori ${category} untuk ${formatMonth(month)} sudah ada. Edit anggaran yang sudah dibuat.`);

    const now = new Date().toISOString();
    const wasEditing = Boolean(editingBudgetId);
    let nextBudgets;
    if (editingBudgetId) {
      const current = budgets.find((item) => item.id === editingBudgetId);
      if (!current) return notify('Anggaran yang ingin diubah tidak ditemukan.');
      nextBudgets = budgets.map((item) => item.id === editingBudgetId
        ? { ...item, category, month, limitAmount, note, updatedAt: now }
        : item);
    } else {
      nextBudgets = [...budgets, { id: makeId(), category, month, limitAmount, note, createdAt: now }];
    }

    if (!persistBudgets(nextBudgets)) return;
    if ($('budgetMonthFilter')) $('budgetMonthFilter').value = month;
    closeModal();
    render();
    notify(wasEditing ? 'Anggaran berhasil diperbarui.' : 'Anggaran berhasil dibuat.');
  }

  function closeModal() {
    if (budgetModalInstance) budgetModalInstance.hide();
    else closeFallbackModal();
  }

  function handleBudgetAction(event) {
    const button = event.target.closest('[data-budget-action]');
    if (!button) return;
    const budget = budgets.find((item) => item.id === button.dataset.id);
    if (!budget) return notify('Anggaran tidak ditemukan.');

    if (button.dataset.budgetAction === 'edit') {
      openEditForm(budget);
      return;
    }
    if (button.dataset.budgetAction === 'delete') deleteBudget(budget);
  }

  function deleteBudget(budget) {
    const spent = getSpent(budget.category, budget.month);
    const confirmed = window.confirm(
      `Hapus anggaran ${budget.category} untuk ${formatMonth(budget.month)}?\n\n` +
      `Batas anggaran: ${rupiah(budget.limitAmount)}\n` +
      `Pengeluaran tercatat: ${rupiah(spent)}\n\n` +
      'Transaksi tidak akan dihapus; hanya batas anggarannya yang dihapus.'
    );
    if (!confirmed) return;
    const nextBudgets = budgets.filter((item) => item.id !== budget.id);
    if (!persistBudgets(nextBudgets)) return;
    render();
    notify(`Anggaran ${budget.category} berhasil dihapus. Transaksi tetap tersimpan.`);
  }

  function render() {
    const month = getSelectedMonth();
    const monthBudgets = getMonthBudgets(month);
    const totalLimit = monthBudgets.reduce((sum, item) => sum + Number(item.limitAmount), 0);
    const totalSpent = monthBudgets.reduce((sum, item) => sum + getSpent(item.category, month), 0);
    const remaining = totalLimit - totalSpent;
    const percentage = totalLimit > 0 ? (totalSpent / totalLimit) * 100 : 0;

    $('budgetMonthLabel').textContent = formatMonth(month);
    $('totalBudgetAmount').textContent = rupiah(totalLimit);
    $('totalBudgetUsed').textContent = rupiah(totalSpent);
    $('totalBudgetRemaining').textContent = remaining < 0
      ? `Melebihi ${rupiah(Math.abs(remaining))}`
      : `Sisa anggaran ${rupiah(remaining)}`;
    $('totalBudgetPercent').textContent = `${formatPercent(percentage)}%`;
    $('totalBudgetProgress').style.width = `${Math.min(percentage, 100)}%`;
    $('totalBudgetProgress').classList.toggle('budget-over-limit', percentage > 100);
    $('budgetCountLabel').textContent = `${monthBudgets.length} kategori dianggarkan`;

    const side = $('budgetOverviewStatus');
    const sideIcon = $('budgetOverviewStatusIcon');
    const sideTitle = $('budgetOverviewStatusTitle');
    const sideDescription = $('budgetOverviewStatusDescription');
    side.classList.remove('budget-status-warning', 'budget-status-danger');
    let budgetAlertsEnabled = true;
    try {
      const preferences = JSON.parse(localStorage.getItem('fintrack-notification-settings-v1') || 'null');
      if (preferences && typeof preferences.budgetAlerts === 'boolean') budgetAlertsEnabled = preferences.budgetAlerts;
    } catch (error) {
      console.warn('FinTrack: preferensi peringatan anggaran belum dapat dibaca.', error);
    }
    if (monthBudgets.length > 0 && !budgetAlertsEnabled && percentage >= 80) {
      sideIcon.className = 'soft-icon neutral';
      sideIcon.innerHTML = '<i class="bi bi-bell-slash"></i>';
      sideTitle.textContent = 'Peringatan dinonaktifkan';
      sideDescription.textContent = 'Peringatan anggaran sedang dinonaktifkan. Aktifkan kembali melalui menu Pengaturan jika ingin melihat peringatan penggunaan anggaran.';
    } else if (monthBudgets.length === 0) {
      sideIcon.className = 'soft-icon neutral';
      sideIcon.innerHTML = '<i class="bi bi-pie-chart"></i>';
      sideTitle.textContent = 'Belum ada anggaran';
      sideDescription.textContent = 'Buat anggaran pertama untuk mulai memantau batas pengeluaran bulan ini.';
    } else if (percentage > 100) {
      side.classList.add('budget-status-danger');
      sideIcon.className = 'soft-icon danger';
      sideIcon.innerHTML = '<i class="bi bi-exclamation-triangle"></i>';
      sideTitle.textContent = 'Anggaran terlampaui';
      sideDescription.textContent = `Pengeluaran pada kategori beranggaran sudah melebihi batas sebesar ${rupiah(Math.abs(remaining))}.`;
    } else if (percentage >= 80) {
      side.classList.add('budget-status-warning');
      sideIcon.className = 'soft-icon warning';
      sideIcon.innerHTML = '<i class="bi bi-exclamation-circle"></i>';
      sideTitle.textContent = 'Perlu perhatian';
      sideDescription.textContent = `Kamu sudah menggunakan ${formatPercent(percentage)}% dari total batas anggaran.`;
    } else {
      sideIcon.className = 'soft-icon mint';
      sideIcon.innerHTML = '<i class="bi bi-check2-circle"></i>';
      sideTitle.textContent = 'Masih terkendali';
      sideDescription.textContent = `Pengeluaran pada kategori beranggaran masih berada di bawah batas bulan ${formatMonth(month)}.`;
    }

    renderBudgetCards(monthBudgets, month);
  }

  function renderBudgetCards(monthBudgets, month) {
    const container = $('budgetsGrid');
    const empty = $('emptyBudgets');
    if (!monthBudgets.length) {
      container.innerHTML = '';
      empty.classList.remove('d-none');
      return;
    }
    empty.classList.add('d-none');
    container.innerHTML = monthBudgets.map((budget) => {
      const spent = getSpent(budget.category, month);
      const limit = Number(budget.limitAmount);
      const remaining = limit - spent;
      const percentage = limit > 0 ? (spent / limit) * 100 : 0;
      const state = percentage > 100
        ? { label: 'Melebihi batas', className: 'danger' }
        : percentage >= 80
          ? { label: 'Perlu perhatian', className: 'warning' }
          : { label: 'Aman', className: 'success' };
      const icon = categoryIcon(budget.category);
      const progressClass = percentage > 100 ? 'danger' : percentage >= 80 ? 'amber' : icon.progressClass;
      const remainingText = remaining < 0
        ? `Melebihi ${rupiah(Math.abs(remaining))}`
        : `Sisa ${rupiah(remaining)}`;
      return `<div class="col-12 col-md-6" data-budget-card="${escapeHtml(budget.id)}">
        <article class="budget-card">
          <div class="budget-card-head">
            <span class="budget-icon ${icon.colorClass}"><i class="bi ${icon.icon}"></i></span>
            <div class="budget-card-actions">
              <span class="badge-soft ${state.className}">${state.label}</span>
              <button class="budget-action-btn" type="button" data-budget-action="edit" data-id="${escapeHtml(budget.id)}" aria-label="Edit anggaran ${escapeHtml(budget.category)}" title="Edit anggaran"><i class="bi bi-pencil"></i></button>
              <button class="budget-action-btn is-danger" type="button" data-budget-action="delete" data-id="${escapeHtml(budget.id)}" aria-label="Hapus anggaran ${escapeHtml(budget.category)}" title="Hapus anggaran"><i class="bi bi-trash3"></i></button>
            </div>
          </div>
          <h3>${escapeHtml(budget.category)}</h3>
          <div class="budget-amount-row"><strong>${rupiah(spent)}</strong><span>dari ${rupiah(limit)}</span></div>
          <div class="progress fin-progress ${progressClass}" role="progressbar" aria-label="Pemakaian anggaran ${escapeHtml(budget.category)}" aria-valuenow="${Math.round(Math.min(percentage, 100))}" aria-valuemin="0" aria-valuemax="100"><div class="progress-bar" style="width:${Math.min(percentage, 100)}%"></div></div>
          <div class="budget-card-foot"><span>${formatPercent(percentage)}% digunakan</span><strong>${remainingText}</strong></div>
          ${budget.note ? `<p class="budget-note">${escapeHtml(budget.note)}</p>` : ''}
        </article>
      </div>`;
    }).join('');
  }

  function categoryIcon(category) {
    const map = {
      Makanan: { icon: 'bi-cup-hot', colorClass: 'food', progressClass: '' },
      Transportasi: { icon: 'bi-car-front', colorClass: 'transport', progressClass: 'teal' },
      Belanja: { icon: 'bi-bag', colorClass: 'shopping', progressClass: 'amber' },
      Tagihan: { icon: 'bi-lightning-charge', colorClass: 'bills', progressClass: 'blue' },
      Kesehatan: { icon: 'bi-heart-pulse', colorClass: 'health', progressClass: 'teal' },
      Pendidikan: { icon: 'bi-mortarboard', colorClass: 'education', progressClass: 'blue' },
      Hiburan: { icon: 'bi-controller', colorClass: 'entertainment', progressClass: 'amber' },
      Lainnya: { icon: 'bi-grid', colorClass: 'other', progressClass: '' }
    };
    return map[category] || map.Lainnya;
  }

  function formatPercent(value) {
    return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(Number(value) || 0);
  }

  function notify(message) {
    if (typeof window.showToast === 'function') window.showToast(message);
    else window.alert(message);
  }
})();
