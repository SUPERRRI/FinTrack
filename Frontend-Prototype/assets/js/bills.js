/* FinTrack — Bill reminders (frontend prototype)
 * Bills use localStorage in this browser. Paying a bill creates an expense
 * transaction in the shared FinTrack transaction store so wallet balances,
 * transaction history, and budget calculations stay in sync.
 * Replace this storage layer with ASP.NET Core MVC + SQL Server for production.
 */
(() => {
  'use strict';

  const BILL_KEY = 'fintrack-bills-v1';
  const TRANSACTION_KEY = 'fintrack-transactions-v1';
  const WALLET_KEY = 'fintrack-wallets-v1';

  const CATEGORY_STORAGE_KEY = 'fintrack-categories-v1';
  const DEFAULT_BILL_CATEGORIES = [
    'Rumah tangga', 'Utilitas', 'Internet & komunikasi', 'Hiburan',
    'Pendidikan', 'Kesehatan', 'Keuangan', 'Lainnya'
  ];
  let CATEGORIES = loadSharedBillCategories();

  function loadSharedBillCategories() {
    try {
      const raw = localStorage.getItem(CATEGORY_STORAGE_KEY);
      if (raw === null) return [...DEFAULT_BILL_CATEGORIES];
      const rows = JSON.parse(raw);
      if (!Array.isArray(rows)) return [...DEFAULT_BILL_CATEGORIES];
      const names = [...new Set(rows.filter((item) => item?.type === 'bill' && typeof item.name === 'string' && item.name.trim()).map((item) => item.name.trim()))];
      return names.length ? names : [...DEFAULT_BILL_CATEGORIES];
    } catch { return [...DEFAULT_BILL_CATEGORIES]; }
  }

  const SEED_WALLETS = [
    { id: 'wallet-bca', name: 'BCA', type: 'bank', initialBalance: 12785000, lastFour: '2841', note: '' },
    { id: 'wallet-gopay', name: 'GoPay', type: 'ewallet', initialBalance: 3877000, lastFour: '', note: '' },
    { id: 'wallet-cash', name: 'Tunai', type: 'cash', initialBalance: 1580000, lastFour: '', note: '' }
  ];

  const SEED_TRANSACTIONS = [
    { id: 'seed-001', type: 'expense', name: 'Kopi dan makan siang', note: 'Transaksi harian', amount: 85000, category: 'Makanan', date: '2026-11-17', wallet: 'GoPay' },
    { id: 'seed-002', type: 'income', name: 'Gaji bulanan', note: 'Pemasukan rutin', amount: 6500000, category: 'Gaji', date: '2026-11-15', wallet: 'BCA' },
    { id: 'seed-003', type: 'expense', name: 'Transportasi', note: 'Perjalanan', amount: 42000, category: 'Transportasi', date: '2026-11-14', wallet: 'GoPay' },
    { id: 'seed-004', type: 'expense', name: 'Belanja kebutuhan', note: 'Keperluan rumah', amount: 230000, category: 'Belanja', date: '2026-11-12', wallet: 'Tunai' },
    { id: 'seed-005', type: 'expense', name: 'Tagihan listrik', note: 'Pembayaran bulanan', amount: 285000, category: 'Tagihan', date: '2026-11-10', wallet: 'BCA' },
    { id: 'seed-006', type: 'income', name: 'Hadiah proyek', note: 'Pemasukan tambahan', amount: 750000, category: 'Lainnya', date: '2026-11-08', wallet: 'BCA' }
  ];

  const SEED_BILLS = [
    { id: 'bill-seed-internet', name: 'Internet rumah', category: 'Internet & komunikasi', amount: 350000, dueDate: '2026-11-19', wallet: 'BCA', reminderDays: 3, reminderEnabled: true, note: 'Pembayaran internet bulanan', status: 'pending', paidAt: null, transactionId: null, createdAt: '2026-11-01T00:00:00.000Z' },
    { id: 'bill-seed-electricity', name: 'Listrik bulanan', category: 'Utilitas', amount: 280000, dueDate: '2026-11-22', wallet: 'BCA', reminderDays: 3, reminderEnabled: true, note: '', status: 'pending', paidAt: null, transactionId: null, createdAt: '2026-11-01T00:00:00.000Z' },
    { id: 'bill-seed-music', name: 'Langganan musik', category: 'Hiburan', amount: 55000, dueDate: '2026-11-25', wallet: 'GoPay', reminderDays: 3, reminderEnabled: true, note: 'Langganan bulanan', status: 'pending', paidAt: null, transactionId: null, createdAt: '2026-11-01T00:00:00.000Z' },
    { id: 'bill-seed-data', name: 'Paket data', category: 'Internet & komunikasi', amount: 100000, dueDate: '2026-11-27', wallet: 'GoPay', reminderDays: 1, reminderEnabled: true, note: '', status: 'pending', paidAt: null, transactionId: null, createdAt: '2026-11-01T00:00:00.000Z' },
    { id: 'bill-seed-home', name: 'Iuran lingkungan', category: 'Rumah tangga', amount: 280000, dueDate: '2026-11-05', wallet: 'Tunai', reminderDays: 3, reminderEnabled: true, note: 'Iuran lingkungan bulan November', status: 'paid', paidAt: '2026-11-05', transactionId: 'bill-payment-seed-home-2026-11-05', createdAt: '2026-11-01T00:00:00.000Z' }
  ];

  const $ = (id) => document.getElementById(id);
  const rupiah = (value) => window.FinTrack?.formatCurrency(value) || new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value) || 0);
  const shortRupiah = (value) => window.FinTrack?.formatCurrency(value) || `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Number(value) || 0)}`;
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const makeId = (prefix) => `${prefix}-${window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
  const localDate = () => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const currentMonth = () => localDate().slice(0, 7);
  const isValidDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  };
  const formatDate = (value, options = { day: '2-digit', month: 'short', year: 'numeric' }) => {
    if (!isValidDate(value)) return value || 'Belum ditentukan';
    return new Intl.DateTimeFormat('id-ID', options).format(new Date(`${value}T00:00:00`));
  };
  const daysUntil = (dateValue) => {
    if (!isValidDate(dateValue)) return null;
    const [year, month, day] = localDate().split('-').map(Number);
    const today = new Date(year, month - 1, day);
    const [dueYear, dueMonth, dueDay] = dateValue.split('-').map(Number);
    const due = new Date(dueYear, dueMonth - 1, dueDay);
    return Math.round((due - today) / 86400000);
  };

  let bills = [];
  let transactions = [];
  let wallets = [];
  let editingBillId = null;
  let billModalInstance = null;
  let useFallbackModal = false;

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    if (!$('billsList') || !$('billForm')) return;

    initializeWallets();
    wallets = readArray(WALLET_KEY, SEED_WALLETS, isWallet);
    transactions = loadTransactions();
    bills = loadBills();

    const modal = $('billModal');
    if (modal && window.bootstrap?.Modal) {
      billModalInstance = bootstrap.Modal.getOrCreateInstance(modal);
      modal.addEventListener('hidden.bs.modal', resetForm);
    } else if (modal) {
      useFallbackModal = true;
      modal.querySelectorAll('[data-bill-dismiss]').forEach((button) => button.addEventListener('click', closeModal));
      modal.addEventListener('click', (event) => { if (event.target === modal) closeModal(); });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && modal.classList.contains('show')) closeModal();
      });
    }

    document.querySelectorAll('[data-open-bill-modal]').forEach((button) => {
      button.addEventListener('click', () => openCreateForm());
    });
    $('billForm').addEventListener('submit', handleSubmit);
    $('billsList').addEventListener('click', handleBillAction);
    $('billSearch')?.addEventListener('input', renderList);
    $('billStatusFilter')?.addEventListener('change', renderList);
    $('billCategoryFilter')?.addEventListener('change', renderList);
    $('billMonthFilter')?.addEventListener('change', renderList);
    $('billResetFilters')?.addEventListener('click', resetFilters);
    $('exportBillsCsv')?.addEventListener('click', exportCsv);

    populateWalletOptions();
    populateCategoryFilter();
    if ($('billMonthFilter')) $('billMonthFilter').value = currentMonth();
    render();
  }

  function initializeWallets() {
    try {
      if (localStorage.getItem(WALLET_KEY) === null) localStorage.setItem(WALLET_KEY, JSON.stringify(SEED_WALLETS));
    } catch (error) {
      console.error('FinTrack: gagal menyiapkan rekening untuk tagihan.', error);
    }
  }

  function isWallet(item) {
    return item && typeof item.id === 'string' && typeof item.name === 'string' && item.name.trim();
  }

  function readArray(key, fallback, validator = () => true) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return [...fallback];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error(`Format ${key} tidak valid.`);
      return parsed.filter(validator);
    } catch (error) {
      console.error(`FinTrack: gagal membaca ${key}.`, error);
      return [...fallback];
    }
  }

  function loadTransactions() {
    try {
      const raw = localStorage.getItem(TRANSACTION_KEY);
      if (raw === null) {
        localStorage.setItem(TRANSACTION_KEY, JSON.stringify(SEED_TRANSACTIONS));
        return [...SEED_TRANSACTIONS];
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('Format transaksi tidak valid.');
      return parsed.filter((item) => item && typeof item.id === 'string' &&
        ['income', 'expense'].includes(item.type) && Number(item.amount) > 0 && typeof item.date === 'string');
    } catch (error) {
      console.error('FinTrack: gagal membaca transaksi.', error);
      notify('Data transaksi tidak dapat dibaca. Pembayaran tagihan mungkin tidak dapat disinkronkan.');
      return [];
    }
  }

  function loadBills() {
    try {
      const raw = localStorage.getItem(BILL_KEY);
      if (raw === null) {
        // Seed a historically paid bill and its matching expense once, keeping
        // the example wallet balance and transaction history internally consistent.
        const seededBills = [...SEED_BILLS];
        const paidSeed = seededBills.find((item) => item.id === 'bill-seed-home');
        if (paidSeed && !transactions.some((item) => item.id === paidSeed.transactionId || item.billId === paidSeed.id)) {
          transactions = [...transactions, {
            id: paidSeed.transactionId,
            type: 'expense',
            name: `Pembayaran tagihan: ${paidSeed.name}`,
            note: paidSeed.note || 'Pembayaran tagihan',
            amount: paidSeed.amount,
            category: 'Tagihan',
            date: paidSeed.paidAt,
            wallet: paidSeed.wallet,
            billId: paidSeed.id,
            createdAt: '2026-11-05T08:00:00.000Z'
          }];
          if (!persist(TRANSACTION_KEY, transactions)) return [];
        }
        localStorage.setItem(BILL_KEY, JSON.stringify(seededBills));
        return seededBills;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('Format tagihan tidak valid.');
      return parsed.filter(isBill);
    } catch (error) {
      console.error('FinTrack: gagal membaca data tagihan.', error);
      notify('Data tagihan tidak dapat dibaca. Periksa penyimpanan browser.');
      return [];
    }
  }

  function isBill(item) {
    return item && typeof item.id === 'string' && typeof item.name === 'string' &&
      CATEGORIES.includes(item.category) && Number.isSafeInteger(Number(item.amount)) && Number(item.amount) > 0 &&
      isValidDate(item.dueDate) && typeof item.wallet === 'string' &&
      ['pending', 'paid'].includes(item.status || 'pending');
  }

  function persist(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.error(`FinTrack: gagal menyimpan ${key}.`, error);
      notify('Data belum tersimpan. Periksa ruang penyimpanan atau pengaturan browser.');
      return false;
    }
  }

  function persistBatch(entries) {
    const previous = [];
    try {
      entries.forEach(([key]) => previous.push([key, localStorage.getItem(key)]));
      entries.forEach(([key, value]) => localStorage.setItem(key, JSON.stringify(value)));
      return true;
    } catch (error) {
      previous.forEach(([key, value]) => {
        try {
          if (value === null) localStorage.removeItem(key);
          else localStorage.setItem(key, value);
        } catch (rollbackError) {
          console.error(`FinTrack: gagal memulihkan ${key}.`, rollbackError);
        }
      });
      console.error('FinTrack: gagal menyimpan perubahan tagihan.', error);
      notify('Perubahan belum tersimpan. Coba lagi.');
      return false;
    }
  }

  function populateWalletOptions(selected = '') {
    const select = $('billWallet');
    if (!select) return;
    const available = wallets.filter(isWallet);
    select.innerHTML = '<option value="">Pilih rekening atau dompet</option>' + available.map((wallet) =>
      `<option value="${escapeHtml(wallet.name)}">${escapeHtml(wallet.name)}</option>`
    ).join('');
    if (selected && available.some((wallet) => wallet.name === selected)) select.value = selected;
    else if (available.length) select.value = available[0].name;
    select.disabled = available.length === 0;
    if ($('billWalletHint')) $('billWalletHint').textContent = available.length
      ? 'Pembayaran akan dicatat sebagai pengeluaran dari rekening ini.'
      : 'Tambahkan rekening terlebih dahulu di menu Rekening & Dompet.';
  }

  function populateCategoryFilter(selectedValue = '') {
    CATEGORIES = loadSharedBillCategories();
    const select = $('billCategoryFilter');
    const formSelect = $('billCategory');
    const selected = select?.value || 'all';
    if (select) {
      select.innerHTML = '<option value="all">Semua kategori</option>' + CATEGORIES.map((category) =>
        `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`
      ).join('');
      select.value = CATEGORIES.includes(selected) ? selected : 'all';
    }
    if (formSelect) {
      const previous = selectedValue || formSelect.value;
      formSelect.innerHTML = '<option value="">Pilih kategori</option>' + CATEGORIES.map((category) =>
        `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`
      ).join('');
      if (CATEGORIES.includes(previous)) formSelect.value = previous;
    }
  }

  function render() {
    renderSummary();
    renderReminderPanel();
    renderList();
  }

  function renderSummary() {
    const month = currentMonth();
    const monthBills = bills.filter((bill) => bill.dueDate.startsWith(month));
    const pending = monthBills.filter((bill) => bill.status !== 'paid');
    const paid = monthBills.filter((bill) => bill.status === 'paid');
    const overdue = bills.filter((bill) => bill.status !== 'paid' && daysUntil(bill.dueDate) < 0);
    setText('billTotalAmount', rupiah(monthBills.reduce((sum, bill) => sum + Number(bill.amount), 0)));
    setText('billTotalCount', `${monthBills.length} tagihan terjadwal`);
    setText('billPendingCount', `${pending.length} tagihan`);
    setText('billPendingAmount', rupiah(pending.reduce((sum, bill) => sum + Number(bill.amount), 0)));
    setText('billPaidCount', `${paid.length} tagihan`);
    setText('billPaidAmount', rupiah(paid.reduce((sum, bill) => sum + Number(bill.amount), 0)));
    setText('billOverdueCount', `${overdue.length} tagihan`);
    setText('billOverdueAmount', rupiah(overdue.reduce((sum, bill) => sum + Number(bill.amount), 0)));
  }

  function renderReminderPanel() {
    const panel = $('billReminderPanel');
    const list = $('billReminderList');
    if (!panel || !list) return;
    let globalReminderEnabled = true;
    try {
      const preferences = JSON.parse(localStorage.getItem('fintrack-notification-settings-v1') || 'null');
      if (preferences && typeof preferences.billReminders === 'boolean') globalReminderEnabled = preferences.billReminders;
    } catch (error) {
      console.warn('FinTrack: preferensi pengingat belum dapat dibaca.', error);
    }
    if (!globalReminderEnabled) {
      panel.classList.remove('has-reminders');
      setText('billReminderCount', 'Pengingat dinonaktifkan');
      list.innerHTML = '<div class="bill-reminder-empty"><i class="bi bi-bell-slash"></i><span><strong>Pengingat tagihan dinonaktifkan.</strong> Aktifkan kembali melalui menu Pengaturan jika ingin melihat pengingat jatuh tempo.</span></div>';
      return;
    }
    const reminders = bills.filter((bill) => {
      if (bill.status === 'paid' || bill.reminderEnabled === false) return false;
      const remaining = daysUntil(bill.dueDate);
      return remaining !== null && (remaining < 0 || remaining <= Number(bill.reminderDays ?? 3));
    }).sort((a, b) => daysUntil(a.dueDate) - daysUntil(b.dueDate));

    setText('billReminderCount', `${reminders.length} perlu perhatian`);
    if (!reminders.length) {
      panel.classList.remove('has-reminders');
      list.innerHTML = '<div class="bill-reminder-empty"><i class="bi bi-check-circle"></i><span><strong>Semua aman.</strong> Belum ada tagihan yang mendekati jatuh tempo.</span></div>';
      return;
    }
    panel.classList.add('has-reminders');
    list.innerHTML = reminders.slice(0, 4).map((bill) => {
      const remaining = daysUntil(bill.dueDate);
      const phrase = remaining < 0 ? `Terlambat ${Math.abs(remaining)} hari` : remaining === 0 ? 'Jatuh tempo hari ini' : `${remaining} hari lagi`;
      return `<div class="bill-reminder-item">
        <span class="bill-reminder-icon ${remaining < 0 ? 'danger' : 'warning'}"><i class="bi ${remaining < 0 ? 'bi-exclamation-circle' : 'bi-calendar-event'}"></i></span>
        <span class="bill-reminder-copy"><strong>${escapeHtml(bill.name)}</strong><small>${escapeHtml(phrase)} · ${escapeHtml(formatDate(bill.dueDate))}</small></span>
        <strong class="bill-reminder-amount">${shortRupiah(bill.amount)}</strong>
      </div>`;
    }).join('');
  }

  function getFilteredBills() {
    const query = String($('billSearch')?.value || '').trim().toLocaleLowerCase('id-ID');
    const status = $('billStatusFilter')?.value || 'all';
    const category = $('billCategoryFilter')?.value || 'all';
    const month = $('billMonthFilter')?.value || '';

    return bills.filter((bill) => {
      const remaining = daysUntil(bill.dueDate);
      const derivedStatus = bill.status === 'paid' ? 'paid' : remaining < 0 ? 'overdue' : bill.reminderEnabled !== false && remaining <= Number(bill.reminderDays ?? 3) ? 'soon' : 'pending';
      const searchable = [bill.name, bill.category, bill.wallet, bill.note, bill.dueDate].join(' ').toLocaleLowerCase('id-ID');
      return (!query || searchable.includes(query)) &&
        (status === 'all' || derivedStatus === status || (status === 'pending' && bill.status !== 'paid')) &&
        (category === 'all' || bill.category === category) &&
        (!month || bill.dueDate.startsWith(month));
    }).sort((a, b) => {
      if (a.status === 'paid' && b.status !== 'paid') return 1;
      if (a.status !== 'paid' && b.status === 'paid') return -1;
      return a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name, 'id');
    });
  }

  function renderList() {
    const filtered = getFilteredBills();
    const list = $('billsList');
    const empty = $('emptyBills');
    if (!list) return;
    setText('billListCount', `${filtered.length} dari ${bills.length} tagihan`);
    if (!filtered.length) {
      list.innerHTML = '';
      empty?.classList.remove('d-none');
      return;
    }
    empty?.classList.add('d-none');
    list.innerHTML = filtered.map(renderBillRow).join('');
  }

  function renderBillRow(bill) {
    const remaining = daysUntil(bill.dueDate);
    const paid = bill.status === 'paid';
    let statusLabel = 'Terjadwal';
    let statusClass = 'neutral';
    let dueLabel = `${remaining} hari lagi`;
    if (paid) {
      statusLabel = 'Lunas';
      statusClass = 'success';
      dueLabel = `Dibayar ${formatDate(bill.paidAt || bill.dueDate)}`;
    } else if (remaining < 0) {
      statusLabel = 'Terlambat';
      statusClass = 'danger';
      dueLabel = `Terlambat ${Math.abs(remaining)} hari`;
    } else if (remaining === 0) {
      statusLabel = 'Jatuh tempo hari ini';
      statusClass = 'warning';
      dueLabel = 'Hari ini';
    } else if (bill.reminderEnabled !== false && remaining <= Number(bill.reminderDays ?? 3)) {
      statusLabel = 'Segera jatuh tempo';
      statusClass = 'warning';
    }

    const iconMeta = getCategoryIcon(bill.category);
    const walletName = escapeHtml(bill.wallet || 'Rekening tidak tersedia');
    const actions = paid
      ? `<button class="btn btn-outline-secondary btn-sm" type="button" data-bill-action="undo-payment" data-id="${escapeHtml(bill.id)}" title="Batalkan status pembayaran"><i class="bi bi-arrow-counterclockwise me-1"></i>Batalkan</button>`
      : `<button class="btn btn-primary btn-sm" type="button" data-bill-action="pay" data-id="${escapeHtml(bill.id)}"><i class="bi bi-check2 me-1"></i>Tandai bayar</button>
         <button class="bill-icon-action" type="button" data-bill-action="edit" data-id="${escapeHtml(bill.id)}" aria-label="Edit ${escapeHtml(bill.name)}" title="Edit"><i class="bi bi-pencil"></i></button>`;

    return `<article class="bill-row ${paid ? 'is-paid' : ''}" data-bill-id="${escapeHtml(bill.id)}">
      <div class="bill-brand ${iconMeta.theme}"><i class="bi ${iconMeta.icon}" aria-hidden="true"></i></div>
      <div class="bill-info"><strong>${escapeHtml(bill.name)}</strong><small>${escapeHtml(bill.category)} · ${walletName}</small>${bill.note ? `<small class="bill-row-note">${escapeHtml(bill.note)}</small>` : ''}</div>
      <div class="bill-due"><strong>${escapeHtml(formatDate(bill.dueDate))}</strong><small>${escapeHtml(dueLabel)}</small></div>
      <div class="bill-amount"><strong>${shortRupiah(bill.amount)}</strong><span class="badge-soft ${statusClass}">${escapeHtml(statusLabel)}</span></div>
      <div class="bill-actions">${actions}<button class="bill-icon-action danger" type="button" data-bill-action="delete" data-id="${escapeHtml(bill.id)}" aria-label="Hapus ${escapeHtml(bill.name)}" title="Hapus"><i class="bi bi-trash"></i></button></div>
    </article>`;
  }

  function getCategoryIcon(category) {
    const map = {
      'Rumah tangga': ['home', 'bi-house'],
      'Utilitas': ['electricity', 'bi-lightning-charge'],
      'Internet & komunikasi': ['internet', 'bi-wifi'],
      'Hiburan': ['music', 'bi-music-note-beamed'],
      'Pendidikan': ['education', 'bi-mortarboard'],
      'Kesehatan': ['health', 'bi-heart-pulse'],
      'Keuangan': ['finance', 'bi-credit-card'],
      'Lainnya': ['other', 'bi-receipt']
    };
    const [theme, icon] = map[category] || map.Lainnya;
    return { theme, icon };
  }

  function openCreateForm() {
    editingBillId = null;
    const form = $('billForm');
    form.reset();
    form.dataset.mode = 'create';
    setText('billModalTitle', 'Tambah tagihan');
    setText('billModalDescription', 'Catat tagihan dan atur kapan kamu ingin diingatkan.');
    setText('saveBillButton', 'Simpan tagihan');
    populateWalletOptions();
    populateCategoryFilter();
    form.elements.dueDate.value = localDate();
    form.elements.reminderDays.value = '3';
    form.elements.reminderEnabled.checked = true;
    showModal();
    setTimeout(() => form.elements.name?.focus(), 100);
  }

  function openEditForm(bill) {
    if (bill.status === 'paid') return notify('Tagihan yang sudah dibayar tidak dapat diedit. Batalkan pembayaran terlebih dahulu jika ingin mengubahnya.');
    editingBillId = bill.id;
    const form = $('billForm');
    form.reset();
    form.dataset.mode = 'edit';
    setText('billModalTitle', 'Edit tagihan');
    setText('billModalDescription', 'Perbarui nominal, rekening, atau tanggal jatuh tempo.');
    setText('saveBillButton', 'Simpan perubahan');
    populateWalletOptions(bill.wallet);
    populateCategoryFilter(bill.category);
    form.elements.name.value = bill.name;
    form.elements.category.value = bill.category;
    form.elements.amount.value = String(bill.amount);
    form.elements.dueDate.value = bill.dueDate;
    form.elements.wallet.value = bill.wallet;
    form.elements.reminderDays.value = String(bill.reminderDays ?? 3);
    form.elements.reminderEnabled.checked = bill.reminderEnabled !== false;
    form.elements.note.value = bill.note || '';
    showModal();
    setTimeout(() => form.elements.name?.focus(), 100);
  }

  function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const category = String(data.get('category') || '');
    const amount = Number(data.get('amount'));
    const dueDate = String(data.get('dueDate') || '');
    const wallet = String(data.get('wallet') || '');
    const reminderDays = Number(data.get('reminderDays'));
    const reminderEnabled = form.elements.reminderEnabled.checked;
    const note = String(data.get('note') || '').trim();

    if (name.length < 2) return notify('Nama tagihan minimal terdiri dari 2 karakter.');
    if (!CATEGORIES.includes(category)) return notify('Pilih kategori tagihan yang valid.');
    if (!Number.isSafeInteger(amount) || amount <= 0) return notify('Nominal harus berupa angka rupiah positif.');
    if (!isValidDate(dueDate)) return notify('Pilih tanggal jatuh tempo yang valid.');
    if (!wallets.some((item) => item.name === wallet)) return notify('Pilih rekening atau dompet yang masih tersedia.');
    if (![0, 1, 3, 7].includes(reminderDays)) return notify('Pilih jadwal pengingat yang tersedia.');

    const now = new Date().toISOString();
    if (editingBillId) {
      const index = bills.findIndex((item) => item.id === editingBillId);
      if (index < 0) return notify('Tagihan yang ingin diubah tidak ditemukan.');
      if (bills[index].status === 'paid') return notify('Tagihan yang sudah dibayar tidak dapat diedit.');
      const previous = bills[index];
      const updated = { ...previous, name, category, amount, dueDate, wallet, reminderDays, reminderEnabled, note, updatedAt: now };
      const nextBills = bills.map((item) => item.id === editingBillId ? updated : item);
      if (!persist(BILL_KEY, nextBills)) return;
      bills = nextBills;
      closeModal();
      render();
      notify('Tagihan berhasil diperbarui.');
      return;
    }

    const bill = {
      id: makeId('bill'), name, category, amount, dueDate, wallet,
      reminderDays, reminderEnabled, note, status: 'pending', paidAt: null,
      transactionId: null, createdAt: now, updatedAt: now
    };
    const nextBills = [...bills, bill];
    if (!persist(BILL_KEY, nextBills)) return;
    bills = nextBills;
    closeModal();
    render();
    notify('Tagihan berhasil ditambahkan.');
  }

  function handleBillAction(event) {
    const button = event.target.closest('[data-bill-action]');
    if (!button) return;
    const bill = bills.find((item) => item.id === button.dataset.id);
    if (!bill) return notify('Tagihan tidak ditemukan.');
    const action = button.dataset.billAction;
    if (action === 'edit') openEditForm(bill);
    else if (action === 'pay') markAsPaid(bill);
    else if (action === 'undo-payment') undoPayment(bill);
    else if (action === 'delete') deleteBill(bill);
  }

  function markAsPaid(bill) {
    if (bill.status === 'paid') return notify('Tagihan ini sudah ditandai lunas.');
    if (!wallets.some((wallet) => wallet.name === bill.wallet)) {
      return notify('Rekening pembayaran tidak ditemukan. Edit tagihan dan pilih rekening yang masih tersedia.');
    }
    const confirmation = [
      `Tandai "${bill.name}" sebagai lunas?`,
      '',
      `Nominal: ${rupiah(bill.amount)}`,
      `Rekening: ${bill.wallet}`,
      `Tanggal pembayaran: ${formatDate(localDate())}`,
      '',
      'FinTrack akan membuat transaksi pengeluaran kategori Tagihan agar saldo rekening dan anggaran ikut diperbarui.'
    ].join('\n');
    if (!window.confirm(confirmation)) return;

    const now = new Date().toISOString();
    const transaction = {
      id: makeId('bill-payment'),
      type: 'expense',
      name: `Pembayaran tagihan: ${bill.name}`,
      note: bill.note || `Pembayaran tagihan ${bill.name}`,
      amount: Number(bill.amount),
      category: 'Tagihan',
      date: localDate(),
      wallet: bill.wallet,
      billId: bill.id,
      createdAt: now
    };
    const updatedBill = { ...bill, status: 'paid', paidAt: localDate(), transactionId: transaction.id, updatedAt: now };
    const nextBills = bills.map((item) => item.id === bill.id ? updatedBill : item);
    const nextTransactions = [...transactions, transaction];
    if (!persistBatch([[BILL_KEY, nextBills], [TRANSACTION_KEY, nextTransactions]])) return;
    bills = nextBills;
    transactions = nextTransactions;
    render();
    notify(`${bill.name} berhasil ditandai lunas dan dicatat sebagai pengeluaran.`);
  }

  function undoPayment(bill) {
    if (bill.status !== 'paid') return notify('Tagihan ini belum dibayar.');
    const confirmation = [
      `Batalkan status pembayaran "${bill.name}"?`,
      '',
      'Transaksi pengeluaran yang dibuat saat tagihan dibayar juga akan dihapus dari riwayat transaksi.',
      'Tindakan ini akan mengembalikan saldo rekening dan perhitungan anggaran.'
    ].join('\n');
    if (!window.confirm(confirmation)) return;

    const nextTransactions = transactions.filter((item) => item.id !== bill.transactionId && item.billId !== bill.id);
    const nextBills = bills.map((item) => item.id === bill.id
      ? { ...item, status: 'pending', paidAt: null, transactionId: null, updatedAt: new Date().toISOString() }
      : item);
    if (!persistBatch([[BILL_KEY, nextBills], [TRANSACTION_KEY, nextTransactions]])) return;
    bills = nextBills;
    transactions = nextTransactions;
    render();
    notify('Pembayaran dibatalkan. Transaksi pengeluaran dan perubahan saldo sudah dipulihkan.');
  }

  function deleteBill(bill) {
    const paid = bill.status === 'paid';
    const message = paid
      ? `Hapus tagihan "${bill.name}"?\n\nTagihan akan dihapus dari daftar pengingat, tetapi transaksi pembayaran yang sudah tercatat akan tetap ada di riwayat transaksi agar catatan keuangan tidak berubah.`
      : `Hapus tagihan "${bill.name}"?\n\nTagihan ini akan dihapus dari daftar pengingat. Tindakan ini tidak dapat dibatalkan.`;
    if (!window.confirm(message)) return;
    const nextBills = bills.filter((item) => item.id !== bill.id);
    if (!persist(BILL_KEY, nextBills)) return;
    bills = nextBills;
    render();
    notify('Tagihan berhasil dihapus.');
  }

  function resetFilters() {
    if ($('billSearch')) $('billSearch').value = '';
    if ($('billStatusFilter')) $('billStatusFilter').value = 'all';
    if ($('billCategoryFilter')) $('billCategoryFilter').value = 'all';
    if ($('billMonthFilter')) $('billMonthFilter').value = currentMonth();
    renderList();
  }

  function exportCsv() {
    const rows = getFilteredBills();
    if (!rows.length) return notify('Tidak ada tagihan untuk diekspor.');
    const columns = [
      ['Nama tagihan', (bill) => bill.name],
      ['Kategori', (bill) => bill.category],
      ['Nominal', (bill) => bill.amount],
      ['Jatuh tempo', (bill) => bill.dueDate],
      ['Rekening', (bill) => bill.wallet],
      ['Status', (bill) => bill.status === 'paid' ? 'Lunas' : daysUntil(bill.dueDate) < 0 ? 'Terlambat' : 'Belum dibayar'],
      ['Tanggal dibayar', (bill) => bill.paidAt || ''],
      ['Pengingat aktif', (bill) => bill.reminderEnabled === false ? 'Tidak' : 'Ya'],
      ['Catatan', (bill) => bill.note || '']
    ];
    const escapeCsv = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const csv = [columns.map(([label]) => escapeCsv(label)).join(','), ...rows.map((bill) => columns.map(([, getter]) => escapeCsv(getter(bill))).join(','))].join('\r\n');
    const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fintrack-tagihan-${localDate()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    notify('File CSV tagihan berhasil diunduh.');
  }

  function showModal() {
    const modal = $('billModal');
    if (!modal) return;
    if (billModalInstance) {
      billModalInstance.show();
      return;
    }
    modal.style.display = 'block';
    modal.removeAttribute('aria-hidden');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('role', 'dialog');
    modal.classList.add('show');
    document.body.classList.add('modal-open');
    document.body.style.overflow = 'hidden';
    if (!document.querySelector('[data-bill-backdrop]')) {
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop fade show';
      backdrop.dataset.billBackdrop = 'true';
      backdrop.addEventListener('click', closeModal);
      document.body.appendChild(backdrop);
    }
  }

  function closeModal() {
    const modal = $('billModal');
    if (!modal) return;
    if (billModalInstance) {
      billModalInstance.hide();
      return;
    }
    modal.classList.remove('show');
    modal.style.display = 'none';
    modal.setAttribute('aria-hidden', 'true');
    modal.removeAttribute('aria-modal');
    modal.removeAttribute('role');
    document.querySelectorAll('[data-bill-backdrop]').forEach((backdrop) => backdrop.remove());
    document.body.classList.remove('modal-open');
    document.body.style.overflow = '';
    resetForm();
  }

  function resetForm() {
    editingBillId = null;
    const form = $('billForm');
    if (!form) return;
    form.reset();
    form.dataset.mode = 'create';
  }

  function setText(id, value) {
    const node = $(id);
    if (node) node.textContent = value;
  }

  function notify(message) {
    if (typeof window.showToast === 'function' && window.bootstrap?.Toast) {
      window.showToast(message);
      return;
    }
    const toast = $('appToast');
    const text = $('toastMessage');
    if (toast && text) {
      text.textContent = message;
      toast.classList.add('show');
      setTimeout(() => toast.classList.remove('show'), 3200);
    } else {
      console.info(`FinTrack: ${message}`);
    }
  }
})();
