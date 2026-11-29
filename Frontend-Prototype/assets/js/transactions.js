/* FinTrack — Transaction management (frontend prototype)
 * Data is stored in this browser using localStorage. Replace this layer with
 * ASP.NET Core MVC + SQL Server when the backend is implemented.
 */
(() => {
  'use strict';

  const STORAGE_KEY = 'fintrack-transactions-v1';
  const WALLET_STORAGE_KEY = 'fintrack-wallets-v1';
  const PAGE_SIZE = 8;
  const CATEGORY_STORAGE_KEY = 'fintrack-categories-v1';
  const DEFAULT_CATEGORIES = {
    income: ['Gaji', 'Freelance', 'Investasi', 'Hadiah', 'Lainnya'],
    expense: ['Makanan', 'Transportasi', 'Belanja', 'Tagihan', 'Kesehatan', 'Pendidikan', 'Hiburan', 'Lainnya']
  };
  let CATEGORIES = loadSharedCategories();

  function loadSharedCategories() {
    try {
      const raw = localStorage.getItem(CATEGORY_STORAGE_KEY);
      if (raw === null) return { income: [...DEFAULT_CATEGORIES.income], expense: [...DEFAULT_CATEGORIES.expense] };
      const saved = JSON.parse(raw);
      if (!Array.isArray(saved)) throw new Error('Format kategori tidak valid.');
      const result = { income: [], expense: [] };
      saved.forEach((item) => {
        if (item && ['income', 'expense'].includes(item.type) && typeof item.name === 'string' && item.name.trim()) {
          if (!result[item.type].includes(item.name.trim())) result[item.type].push(item.name.trim());
        }
      });
      return {
        income: result.income.length ? result.income : [...DEFAULT_CATEGORIES.income],
        expense: result.expense.length ? result.expense : [...DEFAULT_CATEGORIES.expense]
      };
    } catch (error) {
      console.warn('FinTrack: kategori khusus belum dapat dibaca; menggunakan kategori bawaan.', error);
      return { income: [...DEFAULT_CATEGORIES.income], expense: [...DEFAULT_CATEGORIES.expense] };
    }
  }
  const SEED_TRANSACTIONS = [
    { id: 'seed-001', type: 'expense', name: 'Kopi dan makan siang', note: 'Transaksi harian', amount: 85000, category: 'Makanan', date: '2026-11-17', wallet: 'GoPay' },
    { id: 'seed-002', type: 'income', name: 'Gaji bulanan', note: 'Pemasukan rutin', amount: 6500000, category: 'Gaji', date: '2026-11-15', wallet: 'BCA' },
    { id: 'seed-003', type: 'expense', name: 'Transportasi', note: 'Perjalanan', amount: 42000, category: 'Transportasi', date: '2026-11-14', wallet: 'GoPay' },
    { id: 'seed-004', type: 'expense', name: 'Belanja kebutuhan', note: 'Keperluan rumah', amount: 230000, category: 'Belanja', date: '2026-11-12', wallet: 'Tunai' },
    { id: 'seed-005', type: 'expense', name: 'Tagihan listrik', note: 'Pembayaran bulanan', amount: 285000, category: 'Tagihan', date: '2026-11-10', wallet: 'BCA' },
    { id: 'seed-006', type: 'income', name: 'Hadiah proyek', note: 'Pemasukan tambahan', amount: 750000, category: 'Lainnya', date: '2026-11-08', wallet: 'BCA' }
  ];

  const byId = (id) => document.getElementById(id);
  const formatRupiah = (value) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(value);
  const currentMonth = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  };
  const dateForInput = () => {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  };
  const formatDate = (dateValue) => {
    const date = new Date(`${dateValue}T00:00:00`);
    if (Number.isNaN(date.getTime())) return dateValue;
    return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
  };
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const makeId = () => (window.crypto && typeof window.crypto.randomUUID === 'function')
    ? window.crypto.randomUUID()
    : `tx-${Date.now()}-${Math.random().toString(16).slice(2)}`;

  let transactions = [];
  let filteredTransactions = [];
  let currentPage = 1;
  let editingId = null;
  let modalInstance = null;
  let openActionMenu = null;
  let actionMenuTrigger = null;

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    const table = byId('transactionsTable');
    if (!table) return;

    transactions = loadTransactions();
    if (byId('transactionMonthFilter')) byId('transactionMonthFilter').value = currentMonth();
    const modalElement = byId('transactionModal');
    if (modalElement) {
      // Keep the modal at body level to avoid clipping or stacking-context issues.
      if (modalElement.parentElement !== document.body) {
        document.body.appendChild(modalElement);
      }

      if (window.bootstrap?.Modal) {
        modalInstance = bootstrap.Modal.getOrCreateInstance(modalElement);
        modalElement.addEventListener('show.bs.modal', (event) => {
          if (editingId) return;
          prepareNewForm(event.relatedTarget);
        });
        modalElement.addEventListener('hidden.bs.modal', resetFormState);
      } else {
        // Fallback when Bootstrap's JavaScript bundle is unavailable.
        modalElement.querySelectorAll('[data-bs-dismiss="modal"]').forEach((button) => {
          button.addEventListener('click', closeModal);
        });
        modalElement.addEventListener('click', (event) => {
          if (event.target === modalElement) closeModal();
        });
        document.addEventListener('keydown', (event) => {
          if (event.key === 'Escape' && modalElement.classList.contains('show')) closeModal();
        });
      }

      document.querySelectorAll('[data-open-transaction-modal]').forEach((button) => {
        button.addEventListener('click', () => openNewTransaction(button));
      });
    }

    byId('transactionForm')?.addEventListener('submit', handleSubmit);
    byId('transactionForm')?.querySelectorAll('input[name="type"]').forEach((radio) => {
      radio.addEventListener('change', () => updateFormCategories(radio.value));
    });
    byId('transactionSearch')?.addEventListener('input', () => { currentPage = 1; render(); });
    byId('typeFilter')?.addEventListener('change', () => { currentPage = 1; render(); });
    byId('categoryFilter')?.addEventListener('change', () => { currentPage = 1; render(); });
    byId('transactionMonthFilter')?.addEventListener('change', () => { currentPage = 1; render(); });
    byId('resetFilters')?.addEventListener('click', resetFilters);
    byId('transactionsTableBody')?.addEventListener('click', handleTableAction);
    document.addEventListener('click', handleActionMenuOutsideClick);
    document.addEventListener('keydown', handleActionMenuKeydown);
    document.addEventListener('scroll', closeTransactionMenu, true);
    window.addEventListener('resize', closeTransactionMenu);
    byId('transactionPaginationControls')?.addEventListener('click', handlePagination);
    byId('exportTransactionsCsv')?.addEventListener('click', exportCsv);

    updateCategoryFilterOptions();
    updateFormCategories('expense');
    refreshWalletOptions();
    render();
  }

  function loadTransactions() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === null) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_TRANSACTIONS));
        return [...SEED_TRANSACTIONS];
      }
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) throw new Error('Format data transaksi tidak valid.');
      return parsed.filter((item) => item && typeof item.id === 'string' &&
        ['income', 'expense'].includes(item.type) && Number.isFinite(Number(item.amount)) &&
        Number(item.amount) > 0 && typeof item.date === 'string');
    } catch (error) {
      console.error('FinTrack: gagal membaca penyimpanan transaksi.', error);
      return [...SEED_TRANSACTIONS];
    }
  }

  function saveTransactions() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
      return true;
    } catch (error) {
      console.error('FinTrack: gagal menyimpan transaksi.', error);
      notify('Data tidak dapat disimpan di browser. Periksa ruang penyimpanan atau pengaturan browser.');
      return false;
    }
  }

  function prepareNewForm(trigger) {
    const form = byId('transactionForm');
    if (!form) return;
    editingId = null;
    form.reset();
    refreshWalletOptions();
    form.dataset.mode = 'create';
    form.querySelector('[name="type"][value="expense"]').checked = true;
    byId('transactionModalTitle').textContent = 'Tambah transaksi';
    byId('saveTransactionButton').textContent = 'Simpan transaksi';
    form.elements.date.value = dateForInput();
    updateFormCategories(trigger?.dataset?.transactionType || 'expense');
  }

  function openNewTransaction(trigger) {
    if (modalInstance) {
      modalInstance.show(trigger);
      return;
    }
    prepareNewForm(trigger);
    showFallbackModal();
  }

  function showFallbackModal() {
    const modalElement = byId('transactionModal');
    if (!modalElement || modalElement.classList.contains('show')) return;

    modalElement.style.display = 'block';
    modalElement.removeAttribute('aria-hidden');
    modalElement.setAttribute('aria-modal', 'true');
    modalElement.setAttribute('role', 'dialog');
    modalElement.classList.add('show');
    document.body.classList.add('modal-open');
    document.body.style.overflow = 'hidden';

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop fade show';
    backdrop.dataset.transactionModalBackdrop = 'true';
    backdrop.addEventListener('click', closeModal);
    document.body.appendChild(backdrop);
  }

  function hideFallbackModal() {
    const modalElement = byId('transactionModal');
    if (!modalElement) return;

    modalElement.classList.remove('show');
    modalElement.style.display = 'none';
    modalElement.setAttribute('aria-hidden', 'true');
    modalElement.removeAttribute('aria-modal');
    modalElement.removeAttribute('role');
    document.querySelectorAll('[data-transaction-modal-backdrop]').forEach((backdrop) => backdrop.remove());
    document.body.classList.remove('modal-open');
    document.body.style.overflow = '';
    resetFormState();
  }

  function resetFormState() {
    const form = byId('transactionForm');
    if (!form) return;
    editingId = null;
    form.reset();
    form.dataset.mode = 'create';
    form.querySelector('[name="type"][value="expense"]').checked = true;
    byId('transactionModalTitle').textContent = 'Tambah transaksi';
    byId('saveTransactionButton').textContent = 'Simpan transaksi';
    updateFormCategories('expense');
  }


  function refreshWalletOptions(selectedValue = '') {
    const select = document.querySelector('#transactionForm select[name="wallet"]');
    if (!select) return;
    const previous = selectedValue || select.value;
    let walletNames = ['BCA', 'GoPay', 'Tunai', 'Mandiri', 'DANA'];
    try {
      const saved = JSON.parse(localStorage.getItem(WALLET_STORAGE_KEY) || 'null');
      if (Array.isArray(saved)) {
        walletNames = saved.filter((wallet) => wallet && typeof wallet.name === 'string' && wallet.name.trim())
          .map((wallet) => wallet.name.trim());
      }
    } catch (error) {
      console.warn('FinTrack: daftar rekening belum dapat dibaca; menggunakan opsi bawaan.', error);
    }
    if (previous && !walletNames.includes(previous)) walletNames.push(previous);
    select.innerHTML = walletNames.map((name) =>
      `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`
    ).join('');
    if (previous && walletNames.includes(previous)) select.value = previous;
  }

  function updateFormCategories(type, selectedValue = '') {
    CATEGORIES = loadSharedCategories();
    const select = byId('transactionCategory');
    if (!select) return;
    const values = CATEGORIES[type] || CATEGORIES.expense;
    select.innerHTML = values.map((category) =>
      `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`
    ).join('');
    if (selectedValue && values.includes(selectedValue)) select.value = selectedValue;
  }

  function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const type = String(data.get('type') || 'expense');
    const name = String(data.get('name') || '').trim();
    const amount = Number(data.get('amount'));
    const date = String(data.get('date') || '');
    const category = String(data.get('category') || '');
    const wallet = String(data.get('wallet') || '');
    const note = String(data.get('note') || '').trim();

    if (!name) return notify('Nama transaksi wajib diisi.');
    if (!Number.isSafeInteger(amount) || amount <= 0) return notify('Nominal harus berupa angka rupiah positif.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T00:00:00`).getTime())) {
      return notify('Pilih tanggal transaksi yang valid.');
    }
    if (!['income', 'expense'].includes(type)) return notify('Pilih jenis transaksi.');
    if (!(CATEGORIES[type] || []).includes(category)) return notify('Pilih kategori yang sesuai dengan jenis transaksi.');
    if (!wallet) return notify('Pilih rekening atau dompet.');

    const now = new Date().toISOString();
    if (editingId) {
      const index = transactions.findIndex((item) => item.id === editingId);
      if (index < 0) return notify('Transaksi yang ingin diubah tidak ditemukan.');
      const updated = { ...transactions[index], type, name, amount, date, category, wallet, note, updatedAt: now };
      const previous = transactions[index];
      transactions[index] = updated;
      if (!saveTransactions()) {
        transactions[index] = previous;
        return;
      }
      closeModal();
      render();
      notify('Transaksi berhasil diperbarui.');
      return;
    }

    const newTransaction = { id: makeId(), type, name, amount, date, category, wallet, note, createdAt: now };
    transactions.push(newTransaction);
    if (!saveTransactions()) {
      transactions = transactions.filter((item) => item.id !== newTransaction.id);
      return;
    }
    closeModal();
    currentPage = 1;
    render();
    notify('Transaksi berhasil ditambahkan dan disimpan di browser.');
  }

  function closeModal() {
    if (modalInstance) modalInstance.hide();
    else hideFallbackModal();
  }

  function handleTableAction(event) {
    const trigger = event.target.closest('[data-transaction-menu-toggle]');
    if (!trigger) return;
    event.preventDefault();
    toggleTransactionMenu(trigger);
  }

  function toggleTransactionMenu(trigger) {
    if (actionMenuTrigger === trigger && openActionMenu) {
      closeTransactionMenu();
      return;
    }

    closeTransactionMenu();
    const id = trigger.dataset.id;
    const transaction = transactions.find((item) => item.id === id);
    if (!transaction) return notify('Transaksi tidak ditemukan.');

    const menu = document.createElement('div');
    menu.className = 'transaction-action-menu transaction-action-menu-floating';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', `Aksi untuk ${transaction.name}`);
    menu.innerHTML = `
      <button class="dropdown-item" type="button" role="menuitem" data-transaction-action="edit" data-id="${escapeHtml(id)}">
        <i class="bi bi-pencil me-2" aria-hidden="true"></i>Edit
      </button>
      <button class="dropdown-item text-danger" type="button" role="menuitem" data-transaction-action="delete" data-id="${escapeHtml(id)}">
        <i class="bi bi-trash me-2" aria-hidden="true"></i>Hapus
      </button>`;

    menu.addEventListener('click', (event) => {
      const actionButton = event.target.closest('[data-transaction-action]');
      if (!actionButton) return;
      const action = actionButton.dataset.transactionAction;
      const selectedId = actionButton.dataset.id;
      closeTransactionMenu();
      performTransactionAction(action, selectedId);
    });

    document.body.appendChild(menu);
    openActionMenu = menu;
    actionMenuTrigger = trigger;
    trigger.setAttribute('aria-expanded', 'true');

    // Position the menu in the viewport so table-responsive cannot clip it.
    const triggerRect = trigger.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const edgeGap = 8;
    let left = triggerRect.right - menuRect.width;
    left = Math.max(edgeGap, Math.min(left, window.innerWidth - menuRect.width - edgeGap));

    let top = triggerRect.bottom + 6;
    if (top + menuRect.height > window.innerHeight - edgeGap) {
      top = triggerRect.top - menuRect.height - 6;
    }
    top = Math.max(edgeGap, Math.min(top, window.innerHeight - menuRect.height - edgeGap));

    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    requestAnimationFrame(() => menu.classList.add('is-open'));
  }

  function performTransactionAction(action, id) {
    const transaction = transactions.find((item) => item.id === id);
    if (!transaction) return notify('Transaksi tidak ditemukan.');
    if (action === 'edit') openEditForm(transaction);
    if (action === 'delete') deleteTransaction(transaction);
  }

  function closeTransactionMenu() {
    if (actionMenuTrigger) actionMenuTrigger.setAttribute('aria-expanded', 'false');
    if (openActionMenu) openActionMenu.remove();
    openActionMenu = null;
    actionMenuTrigger = null;
  }

  function handleActionMenuOutsideClick(event) {
    if (!openActionMenu) return;
    if (openActionMenu.contains(event.target) || actionMenuTrigger?.contains(event.target)) return;
    closeTransactionMenu();
  }

  function handleActionMenuKeydown(event) {
    if (event.key === 'Escape' && openActionMenu) {
      closeTransactionMenu();
    }
  }

  function openEditForm(transaction) {
    const form = byId('transactionForm');
    if (!form) return;
    editingId = transaction.id;
    form.reset();
    refreshWalletOptions(transaction.wallet);
    form.dataset.mode = 'edit';
    form.querySelector(`[name="type"][value="${transaction.type}"]`).checked = true;
    form.elements.name.value = transaction.name;
    form.elements.amount.value = String(transaction.amount);
    form.elements.date.value = transaction.date;
    form.elements.wallet.value = transaction.wallet;
    form.elements.note.value = transaction.note || '';
    updateFormCategories(transaction.type, transaction.category);
    byId('transactionModalTitle').textContent = 'Edit transaksi';
    byId('saveTransactionButton').textContent = 'Simpan perubahan';
    if (modalInstance) modalInstance.show();
    else showFallbackModal();
  }

  function deleteTransaction(transaction) {
    const confirmed = window.confirm(`Hapus transaksi "${transaction.name}"? Tindakan ini tidak dapat dibatalkan.`);
    if (!confirmed) return;
    const previous = transactions;
    transactions = transactions.filter((item) => item.id !== transaction.id);
    if (!saveTransactions()) {
      transactions = previous;
      return;
    }
    const pageCount = Math.max(1, Math.ceil(getFilteredTransactions().length / PAGE_SIZE));
    currentPage = Math.min(currentPage, pageCount);
    render();
    notify('Transaksi berhasil dihapus.');
  }

  function getFilteredTransactions() {
    const query = (byId('transactionSearch')?.value || '').trim().toLocaleLowerCase('id-ID');
    const type = byId('typeFilter')?.value || 'all';
    const category = byId('categoryFilter')?.value || 'all';
    const month = byId('transactionMonthFilter')?.value || '';

    return transactions
      .filter((item) => {
        const searchable = [item.name, item.note, item.category, item.wallet, item.date]
          .join(' ').toLocaleLowerCase('id-ID');
        return (!query || searchable.includes(query)) &&
          (type === 'all' || item.type === type) &&
          (category === 'all' || item.category === category) &&
          (!month || item.date.startsWith(month));
      })
      .sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  function render() {
    updateCategoryFilterOptions();
    filteredTransactions = getFilteredTransactions();
    const pageCount = Math.max(1, Math.ceil(filteredTransactions.length / PAGE_SIZE));
    currentPage = Math.min(Math.max(currentPage, 1), pageCount);
    const start = (currentPage - 1) * PAGE_SIZE;
    const pageItems = filteredTransactions.slice(start, start + PAGE_SIZE);
    const tbody = byId('transactionsTableBody');
    const table = byId('transactionsTable');
    const empty = byId('emptyTransactions');

    closeTransactionMenu();
    if (tbody) tbody.innerHTML = pageItems.map(renderRow).join('');
    if (table) table.classList.toggle('d-none', filteredTransactions.length === 0);
    if (empty) empty.classList.toggle('d-none', filteredTransactions.length !== 0);

    const count = byId('visibleCount');
    if (count) count.textContent = String(filteredTransactions.length);
    const pageInfo = byId('transactionPaginationInfo');
    if (pageInfo) pageInfo.textContent = filteredTransactions.length
      ? `Menampilkan ${start + 1}–${Math.min(start + PAGE_SIZE, filteredTransactions.length)} dari ${filteredTransactions.length} transaksi · Halaman ${currentPage} dari ${pageCount}`
      : 'Belum ada transaksi untuk filter ini';

    renderPagination(pageCount);
  }

  function renderRow(item) {
    const isIncome = item.type === 'income';
    const symbol = categorySymbol(item.category);
    const sign = isIncome ? '+' : '−';
    const amountClass = isIncome ? 'amount-positive' : 'amount-negative';
    const statusClass = isIncome ? 'income' : 'expense';
    const label = isIncome ? 'Pemasukan' : 'Pengeluaran';
    const note = item.note || (isIncome ? 'Pemasukan tercatat' : 'Pengeluaran tercatat');

    return `<tr data-id="${escapeHtml(item.id)}" data-type="${item.type}" data-category="${escapeHtml(item.category)}">
      <td><div class="transaction-primary"><span class="transaction-symbol ${symbol.className}"><i class="bi ${symbol.icon}"></i></span><div><strong>${escapeHtml(item.name)}</strong><small title="${escapeHtml(note)}">${escapeHtml(note)}</small></div></div></td>
      <td><span class="status-pill ${statusClass}">${label}</span></td>
      <td><span class="category-pill">${escapeHtml(item.category)}</span></td>
      <td>${escapeHtml(formatDate(item.date))}</td>
      <td>${escapeHtml(item.wallet)}</td>
      <td class="text-end ${amountClass}">${sign} ${window.FinTrack?.formatCurrency(Number(item.amount)) || `Rp ${formatRupiah(Number(item.amount))}`}</td>
      <td><button class="table-more" type="button" data-transaction-menu-toggle data-id="${escapeHtml(item.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="Aksi untuk ${escapeHtml(item.name)}"><i class="bi bi-three-dots"></i></button></td>
    </tr>`;
  }

  function categorySymbol(category) {
    const symbols = {
      Makanan: ['food', 'bi-cup-hot'], Gaji: ['salary', 'bi-briefcase'], Freelance: ['salary', 'bi-laptop'],
      Transportasi: ['transport', 'bi-train-front'], Belanja: ['shopping', 'bi-bag'], Tagihan: ['bill', 'bi-lightning-charge'],
      Hadiah: ['other', 'bi-gift'], Investasi: ['salary', 'bi-graph-up-arrow'], Kesehatan: ['bill', 'bi-heart-pulse'],
      Pendidikan: ['transport', 'bi-mortarboard'], Hiburan: ['shopping', 'bi-controller'], Lainnya: ['other', 'bi-receipt']
    };
    const [className, icon] = symbols[category] || symbols.Lainnya;
    return { className, icon };
  }

  function renderPagination(pageCount) {
    const container = byId('transactionPaginationControls');
    if (!container) return;
    const previousDisabled = currentPage <= 1;
    const nextDisabled = currentPage >= pageCount;
    const buttons = [
      `<button class="pagination-btn" type="button" data-page="prev" ${previousDisabled ? 'disabled' : ''} aria-label="Halaman sebelumnya"><i class="bi bi-chevron-left"></i></button>`
    ];
    for (let page = 1; page <= pageCount; page += 1) {
      buttons.push(`<button class="pagination-btn ${page === currentPage ? 'current' : ''}" type="button" data-page="${page}" ${page === currentPage ? 'aria-current="page"' : ''}>${page}</button>`);
    }
    buttons.push(`<button class="pagination-btn" type="button" data-page="next" ${nextDisabled ? 'disabled' : ''} aria-label="Halaman berikutnya"><i class="bi bi-chevron-right"></i></button>`);
    container.innerHTML = buttons.join('');
  }

  function handlePagination(event) {
    const button = event.target.closest('[data-page]');
    if (!button || button.disabled) return;
    const target = button.dataset.page;
    const pageCount = Math.max(1, Math.ceil(filteredTransactions.length / PAGE_SIZE));
    if (target === 'prev') currentPage -= 1;
    else if (target === 'next') currentPage += 1;
    else currentPage = Number(target);
    currentPage = Math.min(Math.max(currentPage, 1), pageCount);
    render();
  }

  function updateCategoryFilterOptions() {
    CATEGORIES = loadSharedCategories();
    const select = byId('categoryFilter');
    if (!select) return;
    const previous = select.value || 'all';
    const values = [...new Set([...Object.values(CATEGORIES).flat(), ...transactions.map((item) => item.category)])]
      .filter(Boolean).sort((a, b) => a.localeCompare(b, 'id'));
    select.innerHTML = '<option value="all">Semua kategori</option>' + values.map((category) =>
      `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`
    ).join('');
    select.value = values.includes(previous) ? previous : 'all';
  }

  function resetFilters() {
    if (byId('transactionSearch')) byId('transactionSearch').value = '';
    if (byId('typeFilter')) byId('typeFilter').value = 'all';
    if (byId('categoryFilter')) byId('categoryFilter').value = 'all';
    if (byId('transactionMonthFilter')) byId('transactionMonthFilter').value = '';
    currentPage = 1;
    render();
  }

  function exportCsv() {
    const rows = getFilteredTransactions();
    if (!rows.length) return notify('Tidak ada transaksi yang bisa diekspor.');
    const header = ['Tanggal', 'Jenis', 'Nama transaksi', 'Kategori', 'Rekening', 'Nominal (IDR)', 'Catatan'];
    const csvRows = [header, ...rows.map((item) => [
      item.date, item.type === 'income' ? 'Pemasukan' : 'Pengeluaran', item.name,
      item.category, item.wallet, item.amount, item.note || ''
    ])];
    const csv = '\uFEFF' + csvRows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fintrack-transaksi-${dateForInput()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(`${rows.length} transaksi berhasil diekspor ke CSV.`);
  }

  function csvCell(value) {
    const text = String(value ?? '');
    return `"${text.replace(/"/g, '""')}"`;
  }

  function notify(message) {
    if (typeof window.showToast === 'function') window.showToast(message);
    else window.alert(message);
  }
})();
