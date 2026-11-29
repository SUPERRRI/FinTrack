/* FinTrack — Wallet and transfer management (frontend prototype)
 * Wallets, transactions, and transfers are stored locally in this browser.
 * Replace this storage layer with ASP.NET Core MVC + SQL Server for production.
 */
(() => {
  'use strict';

  const WALLET_KEY = 'fintrack-wallets-v1';
  const TRANSACTION_KEY = 'fintrack-transactions-v1';
  const TRANSFER_KEY = 'fintrack-transfers-v1';

  const SEED_TRANSACTIONS = [
    { id: 'seed-001', type: 'expense', name: 'Kopi dan makan siang', note: 'Transaksi harian', amount: 85000, category: 'Makanan', date: '2026-11-17', wallet: 'GoPay' },
    { id: 'seed-002', type: 'income', name: 'Gaji bulanan', note: 'Pemasukan rutin', amount: 6500000, category: 'Gaji', date: '2026-11-15', wallet: 'BCA' },
    { id: 'seed-003', type: 'expense', name: 'Transportasi', note: 'Perjalanan', amount: 42000, category: 'Transportasi', date: '2026-11-14', wallet: 'GoPay' },
    { id: 'seed-004', type: 'expense', name: 'Belanja kebutuhan', note: 'Keperluan rumah', amount: 230000, category: 'Belanja', date: '2026-11-12', wallet: 'Tunai' },
    { id: 'seed-005', type: 'expense', name: 'Tagihan listrik', note: 'Pembayaran bulanan', amount: 285000, category: 'Tagihan', date: '2026-11-10', wallet: 'BCA' },
    { id: 'seed-006', type: 'income', name: 'Hadiah proyek', note: 'Pemasukan tambahan', amount: 750000, category: 'Lainnya', date: '2026-11-08', wallet: 'BCA' }
  ];

  // Opening balances are calibrated so the sample accounts display the balances
  // shown in the original static prototype after sample transactions/transfers.
  const SEED_WALLETS = [
    { id: 'wallet-bca', name: 'BCA', type: 'bank', initialBalance: 12785000, lastFour: '2841', note: '', createdAt: '2026-11-01T00:00:00.000Z' },
    { id: 'wallet-gopay', name: 'GoPay', type: 'ewallet', initialBalance: 3877000, lastFour: '', note: '', createdAt: '2026-11-01T00:00:00.000Z' },
    { id: 'wallet-cash', name: 'Tunai', type: 'cash', initialBalance: 1580000, lastFour: '', note: '', createdAt: '2026-11-01T00:00:00.000Z' }
  ];

  const SEED_TRANSFERS = [
    { id: 'transfer-seed-001', fromWalletId: 'wallet-bca', toWalletId: 'wallet-gopay', amount: 500000, date: '2026-11-11', note: 'Pindah dana tabungan', createdAt: '2026-11-11T10:00:00.000Z' },
    { id: 'transfer-seed-002', fromWalletId: 'wallet-bca', toWalletId: 'wallet-cash', amount: 750000, date: '2026-11-05', note: 'Isi saldo dompet', createdAt: '2026-11-05T10:00:00.000Z' }
  ];

  const TYPE_META = {
    bank: { label: 'BANK', detail: 'Rekening bank', icon: 'bi-bank', cardClass: 'wallet-card--bank' },
    ewallet: { label: 'E-WALLET', detail: 'Dompet digital', icon: 'bi-phone', cardClass: 'wallet-card--ewallet' },
    cash: { label: 'TUNAI', detail: 'Uang tunai', icon: 'bi-cash-stack', cardClass: 'wallet-card--cash' },
    other: { label: 'LAINNYA', detail: 'Rekening lainnya', icon: 'bi-wallet2', cardClass: 'wallet-card--other' }
  };

  const $ = (id) => document.getElementById(id);
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const rupiah = (value) => window.FinTrack?.formatCurrency(value) || new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value) || 0);
  const shortRupiah = (value) => window.FinTrack?.formatCurrency(value) || `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Number(value) || 0)}`;
  const makeId = (prefix) => `${prefix}-${window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
  const localDate = () => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const formatDate = (value) => {
    const parsed = new Date(`${value}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(parsed);
  };
  const currentMonth = () => localDate().slice(0, 7);

  let wallets = [];
  let transfers = [];
  let transactions = [];
  let editingWalletId = null;
  let walletModalInstance = null;
  let transferModalInstance = null;

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    if (!$('walletsGrid')) return;
    initializeStorage();
    wallets = readArray(WALLET_KEY, SEED_WALLETS);
    transfers = readArray(TRANSFER_KEY, SEED_TRANSFERS);
    transactions = readArray(TRANSACTION_KEY, SEED_TRANSACTIONS);

    const walletModal = $('walletModal');
    const transferModal = $('transferModal');
    if (window.bootstrap?.Modal) {
      if (walletModal) walletModalInstance = bootstrap.Modal.getOrCreateInstance(walletModal);
      if (transferModal) transferModalInstance = bootstrap.Modal.getOrCreateInstance(transferModal);
    }

    document.querySelectorAll('[data-open-wallet-modal]').forEach((button) => {
      button.addEventListener('click', () => openWalletForm());
    });
    document.querySelectorAll('[data-open-transfer-modal]').forEach((button) => {
      button.addEventListener('click', () => openTransferForm());
    });
    document.querySelectorAll('[data-show-transfers]').forEach((button) => {
      button.addEventListener('click', () => $('transferHistoryPanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    });

    $('walletForm')?.addEventListener('submit', handleWalletSubmit);
    $('transferForm')?.addEventListener('submit', handleTransferSubmit);
    $('transferFrom')?.addEventListener('change', updateTransferOptions);
    $('walletsGrid')?.addEventListener('click', handleWalletAction);
    $('transfersTableBody')?.addEventListener('click', handleTransferAction);

    if (walletModal && !window.bootstrap?.Modal) {
      walletModal.querySelectorAll('[data-bs-dismiss="modal"]').forEach((button) => button.addEventListener('click', () => hideFallbackModal(walletModal)));
    }
    if (transferModal && !window.bootstrap?.Modal) {
      transferModal.querySelectorAll('[data-bs-dismiss="modal"]').forEach((button) => button.addEventListener('click', () => hideFallbackModal(transferModal)));
    }

    render();
  }

  function initializeStorage() {
    if (!localStorage.getItem(WALLET_KEY)) localStorage.setItem(WALLET_KEY, JSON.stringify(SEED_WALLETS));
    if (!localStorage.getItem(TRANSACTION_KEY)) localStorage.setItem(TRANSACTION_KEY, JSON.stringify(SEED_TRANSACTIONS));
    if (!localStorage.getItem(TRANSFER_KEY)) localStorage.setItem(TRANSFER_KEY, JSON.stringify(SEED_TRANSFERS));
  }

  function readArray(key, fallback) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || 'null');
      return Array.isArray(parsed) ? parsed : [...fallback];
    } catch (error) {
      console.error(`FinTrack: gagal membaca ${key}.`, error);
      return [...fallback];
    }
  }

  function persist(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.error(`FinTrack: gagal menyimpan ${key}.`, error);
      toast('Data tidak dapat disimpan di browser. Periksa ruang penyimpanan atau pengaturan browser.');
      return false;
    }
  }

  // Save related collections together. If one write fails, restore the previous
  // values so a wallet cannot be removed while its linked records remain behind.
  function persistBatch(entries) {
    const previousValues = [];
    try {
      for (const [key] of entries) previousValues.push([key, localStorage.getItem(key)]);
      for (const [key, value] of entries) localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      for (const [key, previousValue] of previousValues) {
        try {
          if (previousValue === null) localStorage.removeItem(key);
          else localStorage.setItem(key, previousValue);
        } catch (rollbackError) {
          console.error(`FinTrack: gagal memulihkan ${key}.`, rollbackError);
        }
      }
      console.error('FinTrack: gagal menyimpan penghapusan rekening.', error);
      toast('Rekening belum dihapus karena data tidak berhasil disimpan. Coba lagi.');
      return false;
    }
  }

  function getWalletBalance(walletId) {
    const wallet = wallets.find((item) => item.id === walletId);
    if (!wallet) return 0;
    const transactionTotal = transactions.reduce((total, item) => {
      if (item.wallet !== wallet.name) return total;
      return total + (item.type === 'income' ? 1 : -1) * Number(item.amount || 0);
    }, 0);
    const transferTotal = transfers.reduce((total, item) => {
      if (item.toWalletId === walletId) return total + Number(item.amount || 0);
      if (item.fromWalletId === walletId) return total - Number(item.amount || 0);
      return total;
    }, 0);
    return Number(wallet.initialBalance || 0) + transactionTotal + transferTotal;
  }

  function getTotalBalance() {
    return wallets.reduce((total, wallet) => total + getWalletBalance(wallet.id), 0);
  }

  function render() {
    renderWalletCards();
    renderSummary();
    renderTransfers();
  }

  function renderSummary() {
    const activeWallets = wallets.filter((wallet) => !wallet.archivedAt);
    const monthTransfers = transfers.filter((item) => item.date?.startsWith(currentMonth()));
    const totalTransfer = monthTransfers.reduce((total, item) => total + Number(item.amount || 0), 0);
    if ($('totalWalletBalance')) $('totalWalletBalance').textContent = rupiah(getTotalBalance());
    if ($('activeWalletCount')) $('activeWalletCount').textContent = `${activeWallets.length} rekening`;
    if ($('monthlyTransferTotal')) $('monthlyTransferTotal').textContent = rupiah(totalTransfer);
    if ($('monthlyTransferCount')) $('monthlyTransferCount').textContent = `${monthTransfers.length} aktivitas transfer`;
  }

  function renderWalletCards() {
    const container = $('walletsGrid');
    if (!container) return;
    if (!wallets.length) {
      container.innerHTML = `<div class="col-12"><div class="empty-state wallet-empty-state"><i class="bi bi-wallet2"></i><strong>Belum ada rekening atau dompet</strong><span>Tambahkan rekening pertamamu untuk mulai mengelola saldo.</span><button class="btn btn-primary mt-3" type="button" data-open-wallet-modal><i class="bi bi-plus-lg me-1"></i>Tambah rekening</button></div></div>`;
      return;
    }

    container.innerHTML = wallets.map((wallet) => {
      const meta = TYPE_META[wallet.type] || TYPE_META.other;
      const numberLabel = wallet.lastFour ? `•••• •••• ${escapeHtml(wallet.lastFour)}` : meta.detail;
      const safeName = escapeHtml(wallet.name);
      const balance = getWalletBalance(wallet.id);
      return `<div class="col-12 col-md-6 col-xl-4">
        <article class="wallet-card ${meta.cardClass}" data-wallet-id="${escapeHtml(wallet.id)}">
          <div class="wallet-card-top">
            <span class="wallet-brand"><i class="bi ${meta.icon} me-1"></i>${safeName}</span>
            <div class="wallet-card-top-actions">
              <span class="wallet-chip">${meta.label}</span>
              <button class="wallet-card-icon-btn" type="button" data-wallet-action="edit" data-id="${escapeHtml(wallet.id)}" aria-label="Edit ${safeName}" title="Edit rekening"><i class="bi bi-pencil"></i></button>
              <button class="wallet-card-icon-btn wallet-card-icon-btn-danger" type="button" data-wallet-action="delete" data-id="${escapeHtml(wallet.id)}" aria-label="Hapus ${safeName}" title="Hapus rekening"><i class="bi bi-trash3"></i></button>
            </div>
          </div>
          <div class="wallet-number">${numberLabel}</div>
          <small>Saldo saat ini</small>
          <strong>${rupiah(balance)}</strong>
          <div class="wallet-card-bottom"><span>Aditya Rizky</span><span class="wallet-type">${meta.detail}</span></div>
        </article>
      </div>`;
    }).join('');
  }

  function renderTransfers() {
    const body = $('transfersTableBody');
    const empty = $('transfersEmpty');
    const table = $('transfersTable');
    if (!body) return;

    const rows = [...transfers].sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    if (!rows.length) {
      body.innerHTML = '';
      if (table) table.classList.add('d-none');
      if (empty) empty.classList.remove('d-none');
      return;
    }
    if (table) table.classList.remove('d-none');
    if (empty) empty.classList.add('d-none');
    body.innerHTML = rows.map((transfer) => {
      const from = wallets.find((wallet) => wallet.id === transfer.fromWalletId);
      const to = wallets.find((wallet) => wallet.id === transfer.toWalletId);
      return `<tr>
        <td><div class="transaction-primary"><span class="transaction-symbol other"><i class="bi bi-arrow-left-right"></i></span><div><strong>${escapeHtml(transfer.note || 'Transfer antar rekening')}</strong><small>Transfer internal · Berhasil</small></div></div></td>
        <td>${escapeHtml(from?.name || 'Rekening dihapus')}</td>
        <td>${escapeHtml(to?.name || 'Rekening dihapus')}</td>
        <td>${escapeHtml(formatDate(transfer.date))}</td>
        <td class="text-end amount-negative">${shortRupiah(transfer.amount)}</td>
        <td class="text-end"><button class="table-more" type="button" data-transfer-delete="${escapeHtml(transfer.id)}" aria-label="Hapus transfer"><i class="bi bi-trash3"></i></button></td>
      </tr>`;
    }).join('');
  }

  function openWalletForm(wallet = null) {
    const form = $('walletForm');
    if (!form) return;
    editingWalletId = wallet?.id || null;
    form.reset();
    $('walletModalTitle').textContent = wallet ? 'Edit rekening' : 'Tambah rekening';
    $('walletModalDescription').textContent = wallet ? 'Perbarui informasi rekening atau dompetmu.' : 'Tambahkan tempat penyimpanan uang baru.';
    $('saveWalletButton').textContent = wallet ? 'Simpan perubahan' : 'Simpan rekening';
    form.elements.walletName.value = wallet?.name || '';
    form.elements.walletType.value = wallet?.type || 'bank';
    form.elements.walletInitialBalance.value = wallet ? String(wallet.initialBalance) : '0';
    form.elements.walletLastFour.value = wallet?.lastFour || '';
    form.elements.walletNote.value = wallet?.note || '';
    showModal($('walletModal'), walletModalInstance);
    setTimeout(() => form.elements.walletName?.focus(), 120);
  }

  function handleWalletSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('walletName') || '').trim();
    const type = String(data.get('walletType') || '');
    const initialBalance = Number(data.get('walletInitialBalance'));
    const lastFour = String(data.get('walletLastFour') || '').replace(/\D/g, '').slice(-4);
    const note = String(data.get('walletNote') || '').trim();

    if (name.length < 2) return toast('Nama rekening minimal 2 karakter.');
    if (!['bank', 'ewallet', 'cash', 'other'].includes(type)) return toast('Pilih jenis rekening yang valid.');
    if (!Number.isSafeInteger(initialBalance) || initialBalance < 0) return toast('Saldo awal harus berupa angka rupiah nol atau lebih.');
    if (wallets.some((item) => item.id !== editingWalletId && item.name.toLocaleLowerCase('id-ID') === name.toLocaleLowerCase('id-ID'))) {
      return toast('Nama rekening sudah digunakan. Gunakan nama yang berbeda.');
    }

    const now = new Date().toISOString();
    if (editingWalletId) {
      const index = wallets.findIndex((item) => item.id === editingWalletId);
      if (index < 0) return toast('Rekening yang ingin diubah tidak ditemukan.');
      const previous = wallets[index];
      const updated = { ...previous, name, type, initialBalance, lastFour, note, updatedAt: now };
      const nextWallets = [...wallets];
      nextWallets[index] = updated;

      // Keep existing transactions linked to the account when its display name changes.
      let nextTransactions = transactions;
      if (previous.name !== name) {
        nextTransactions = transactions.map((item) => item.wallet === previous.name ? { ...item, wallet: name } : item);
      }
      if (!persist(WALLET_KEY, nextWallets)) return;
      if (previous.name !== name && !persist(TRANSACTION_KEY, nextTransactions)) {
        // Roll back the wallet rename if the linked transaction update fails.
        persist(WALLET_KEY, wallets);
        return;
      }
      wallets = nextWallets;
      transactions = nextTransactions;
      hideModal($('walletModal'), walletModalInstance);
      render();
      toast('Rekening berhasil diperbarui. Saldo telah dihitung ulang.');
      return;
    }

    const wallet = { id: makeId('wallet'), name, type, initialBalance, lastFour, note, createdAt: now };
    const nextWallets = [...wallets, wallet];
    if (!persist(WALLET_KEY, nextWallets)) return;
    wallets = nextWallets;
    hideModal($('walletModal'), walletModalInstance);
    render();
    toast('Rekening baru berhasil ditambahkan.');
  }

  function handleWalletAction(event) {
    const button = event.target.closest('[data-wallet-action]');
    if (!button) return;
    const wallet = wallets.find((item) => item.id === button.dataset.id);
    if (!wallet) return toast('Rekening tidak ditemukan.');
    if (button.dataset.walletAction === 'edit') openWalletForm(wallet);
    if (button.dataset.walletAction === 'delete') deleteWallet(wallet);
  }

  function deleteWallet(wallet) {
    // Transactions currently link to wallets by display name. Also support walletId
    // so the handler remains compatible with a future ID-based data model.
    const linkedTransactions = transactions.filter((item) =>
      item.wallet === wallet.name || item.walletId === wallet.id
    );
    const linkedTransfers = transfers.filter((item) =>
      item.fromWalletId === wallet.id || item.toWalletId === wallet.id
    );
    const currentBalance = getWalletBalance(wallet.id);

    const impactLines = [
      `Saldo saat ini: ${rupiah(currentBalance)}`,
      `${linkedTransactions.length} transaksi terkait akan ikut dihapus.`,
      `${linkedTransfers.length} riwayat transfer terkait akan ikut dihapus.`,
      'Saldo rekening lain yang terlibat dalam transfer akan dihitung ulang.'
    ];
    const message = [
      `Hapus rekening "${wallet.name}"?`,
      '',
      'Dampak penghapusan:',
      ...impactLines.map((line) => `• ${line}`),
      '',
      'Penghapusan ini permanen dan tidak dapat dibatalkan.'
    ].join('\n');

    if (!window.confirm(message)) return;

    const nextWallets = wallets.filter((item) => item.id !== wallet.id);
    const nextTransactions = transactions.filter((item) =>
      item.wallet !== wallet.name && item.walletId !== wallet.id
    );
    const nextTransfers = transfers.filter((item) =>
      item.fromWalletId !== wallet.id && item.toWalletId !== wallet.id
    );

    // Keep the wallet, transaction, and transfer stores in sync.
    if (!persistBatch([
      [WALLET_KEY, nextWallets],
      [TRANSACTION_KEY, nextTransactions],
      [TRANSFER_KEY, nextTransfers]
    ])) return;

    wallets = nextWallets;
    transactions = nextTransactions;
    transfers = nextTransfers;
    render();
    toast(`Rekening ${wallet.name} berhasil dihapus beserta ${linkedTransactions.length} transaksi dan ${linkedTransfers.length} riwayat transfer terkait.`);
  }

  function openTransferForm() {
    if (wallets.length < 2) return toast('Tambahkan minimal dua rekening untuk melakukan transfer.');
    const form = $('transferForm');
    if (!form) return;
    form.reset();
    form.elements.transferDate.value = localDate();
    form.elements.transferAmount.value = '';
    populateTransferSelects();
    updateTransferOptions();
    showModal($('transferModal'), transferModalInstance);
    setTimeout(() => form.elements.transferAmount?.focus(), 120);
  }

  function populateTransferSelects() {
    const from = $('transferFrom');
    const to = $('transferTo');
    const options = wallets.map((wallet) => `<option value="${escapeHtml(wallet.id)}">${escapeHtml(wallet.name)} · ${shortRupiah(getWalletBalance(wallet.id))}</option>`).join('');
    if (from) from.innerHTML = options;
    if (to) to.innerHTML = options;
    if (from && wallets.length) from.value = wallets[0].id;
    if (to && wallets.length > 1) to.value = wallets[1].id;
  }

  function updateTransferOptions() {
    const from = $('transferFrom');
    const to = $('transferTo');
    const available = $('transferAvailable');
    if (!from || !to) return;
    const fromId = from.value;
    const currentTo = to.value;
    const fromWallet = wallets.find((item) => item.id === fromId);
    if (available) available.textContent = `Saldo tersedia: ${rupiah(fromWallet ? getWalletBalance(fromWallet.id) : 0)}`;
    to.innerHTML = wallets.filter((wallet) => wallet.id !== fromId)
      .map((wallet) => `<option value="${escapeHtml(wallet.id)}">${escapeHtml(wallet.name)} · ${shortRupiah(getWalletBalance(wallet.id))}</option>`).join('');
    if (wallets.some((wallet) => wallet.id === currentTo && currentTo !== fromId)) to.value = currentTo;
    else if (to.options.length) to.selectedIndex = 0;
  }

  function handleTransferSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const fromWalletId = String(data.get('transferFrom') || '');
    const toWalletId = String(data.get('transferTo') || '');
    const amount = Number(data.get('transferAmount'));
    const date = String(data.get('transferDate') || '');
    const note = String(data.get('transferNote') || '').trim();

    if (!fromWalletId || !toWalletId) return toast('Pilih rekening asal dan tujuan.');
    if (fromWalletId === toWalletId) return toast('Rekening asal dan tujuan harus berbeda.');
    if (!Number.isSafeInteger(amount) || amount <= 0) return toast('Nominal transfer harus berupa angka rupiah positif.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T00:00:00`).getTime())) return toast('Pilih tanggal transfer yang valid.');
    const fromWallet = wallets.find((item) => item.id === fromWalletId);
    const toWallet = wallets.find((item) => item.id === toWalletId);
    if (!fromWallet || !toWallet) return toast('Rekening yang dipilih tidak tersedia.');
    const available = getWalletBalance(fromWalletId);
    if (amount > available) return toast(`Saldo ${fromWallet.name} tidak mencukupi. Saldo tersedia ${rupiah(available)}.`);

    const transfer = { id: makeId('transfer'), fromWalletId, toWalletId, amount, date, note, createdAt: new Date().toISOString() };
    const nextTransfers = [...transfers, transfer];
    if (!persist(TRANSFER_KEY, nextTransfers)) return;
    transfers = nextTransfers;
    hideModal($('transferModal'), transferModalInstance);
    render();
    toast(`Transfer ${rupiah(amount)} dari ${fromWallet.name} ke ${toWallet.name} berhasil dicatat.`);
  }

  function handleTransferAction(event) {
    const button = event.target.closest('[data-transfer-delete]');
    if (!button) return;
    const transfer = transfers.find((item) => item.id === button.dataset.transferDelete);
    if (!transfer) return toast('Riwayat transfer tidak ditemukan.');
    const from = wallets.find((item) => item.id === transfer.fromWalletId)?.name || 'rekening asal';
    const to = wallets.find((item) => item.id === transfer.toWalletId)?.name || 'rekening tujuan';
    if (!window.confirm(`Hapus transfer ${rupiah(transfer.amount)} dari ${from} ke ${to}? Saldo kedua rekening akan dihitung ulang.`)) return;
    const nextTransfers = transfers.filter((item) => item.id !== transfer.id);
    if (!persist(TRANSFER_KEY, nextTransfers)) return;
    transfers = nextTransfers;
    render();
    toast('Riwayat transfer dihapus dan saldo diperbarui.');
  }

  function showModal(element, instance) {
    if (!element) return;
    if (instance) {
      instance.show();
      return;
    }
    showFallbackModal(element);
  }

  function hideModal(element, instance) {
    if (!element) return;
    if (instance) {
      instance.hide();
      return;
    }
    hideFallbackModal(element);
  }

  function showFallbackModal(element) {
    element.style.display = 'block';
    element.removeAttribute('aria-hidden');
    element.setAttribute('aria-modal', 'true');
    element.setAttribute('role', 'dialog');
    element.classList.add('show');
    document.body.classList.add('modal-open');
    document.body.style.overflow = 'hidden';
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop fade show';
    backdrop.dataset.walletModalBackdrop = 'true';
    backdrop.addEventListener('click', () => hideFallbackModal(element));
    document.body.appendChild(backdrop);
  }

  function hideFallbackModal(element) {
    if (!element) return;
    element.classList.remove('show');
    element.style.display = 'none';
    element.setAttribute('aria-hidden', 'true');
    element.removeAttribute('aria-modal');
    element.removeAttribute('role');
    document.querySelectorAll('[data-wallet-modal-backdrop]').forEach((backdrop) => backdrop.remove());
    document.body.classList.remove('modal-open');
    document.body.style.overflow = '';
  }

  function toast(message) {
    if (typeof window.showToast === 'function') {
      window.showToast(message);
      return;
    }
    const toastElement = $('appToast');
    const toastMessage = $('toastMessage');
    if (toastElement && window.bootstrap?.Toast) {
      if (toastMessage) toastMessage.textContent = message;
      bootstrap.Toast.getOrCreateInstance(toastElement, { delay: 3200 }).show();
      return;
    }
    window.alert(message);
  }
})();
