/* FinTrack Dashboard — shared live summary and quick transaction entry.
 * Prototype persistence uses the same localStorage collections as each module.
 * Production persistence will move to ASP.NET Core MVC + SQL Server.
 */
(() => {
  'use strict';

  const KEYS = {
    transactions: 'fintrack-transactions-v1',
    wallets: 'fintrack-wallets-v1',
    transfers: 'fintrack-transfers-v1',
    budgets: 'fintrack-budgets-v1',
    goals: 'fintrack-savings-goals-v1',
    contributions: 'fintrack-savings-contributions-v1',
    bills: 'fintrack-bills-v1',
    categories: 'fintrack-categories-v1'
  };

  const COLORS = ['#7168ec', '#25b99a', '#f2b45f', '#79a8ef', '#d47eaa', '#8c9aad', '#d18a55', '#66a6a1'];
  const DEFAULT_CATEGORIES = [
    { id: 'cat-income-salary', name: 'Gaji', type: 'income', icon: 'bi-briefcase', isDefault: true },
    { id: 'cat-income-freelance', name: 'Freelance', type: 'income', icon: 'bi-laptop', isDefault: true },
    { id: 'cat-income-investment', name: 'Investasi', type: 'income', icon: 'bi-graph-up-arrow', isDefault: true },
    { id: 'cat-income-gift', name: 'Hadiah', type: 'income', icon: 'bi-gift', isDefault: true },
    { id: 'cat-income-other', name: 'Lainnya', type: 'income', icon: 'bi-three-dots', isDefault: true },
    { id: 'cat-expense-food', name: 'Makanan', type: 'expense', icon: 'bi-cup-hot', isDefault: true },
    { id: 'cat-expense-transport', name: 'Transportasi', type: 'expense', icon: 'bi-car-front', isDefault: true },
    { id: 'cat-expense-shopping', name: 'Belanja', type: 'expense', icon: 'bi-bag', isDefault: true },
    { id: 'cat-expense-bills', name: 'Tagihan', type: 'expense', icon: 'bi-receipt', isDefault: true },
    { id: 'cat-expense-health', name: 'Kesehatan', type: 'expense', icon: 'bi-heart-pulse', isDefault: true },
    { id: 'cat-expense-education', name: 'Pendidikan', type: 'expense', icon: 'bi-mortarboard', isDefault: true },
    { id: 'cat-expense-entertainment', name: 'Hiburan', type: 'expense', icon: 'bi-controller', isDefault: true },
    { id: 'cat-expense-other', name: 'Lainnya', type: 'expense', icon: 'bi-three-dots', isDefault: true }
  ];

  const SEED_TRANSACTIONS = [
    { id: 'seed-001', type: 'expense', name: 'Kopi dan makan siang', note: 'Transaksi harian', amount: 85000, category: 'Makanan', date: '2026-11-17', wallet: 'GoPay' },
    { id: 'seed-002', type: 'income', name: 'Gaji bulanan', note: 'Pemasukan rutin', amount: 6500000, category: 'Gaji', date: '2026-11-15', wallet: 'BCA' },
    { id: 'seed-003', type: 'expense', name: 'Transportasi', note: 'Perjalanan', amount: 42000, category: 'Transportasi', date: '2026-11-14', wallet: 'GoPay' },
    { id: 'seed-004', type: 'expense', name: 'Belanja kebutuhan', note: 'Keperluan rumah', amount: 230000, category: 'Belanja', date: '2026-11-12', wallet: 'Tunai' },
    { id: 'seed-005', type: 'expense', name: 'Tagihan listrik', note: 'Pembayaran bulanan', amount: 285000, category: 'Tagihan', date: '2026-11-10', wallet: 'BCA' },
    { id: 'seed-006', type: 'income', name: 'Hadiah proyek', note: 'Pemasukan tambahan', amount: 750000, category: 'Lainnya', date: '2026-11-08', wallet: 'BCA' }
  ];
  const SEED_WALLETS = [
    { id: 'wallet-bca', name: 'BCA', type: 'bank', initialBalance: 12785000, lastFour: '2841', note: '', createdAt: '2026-11-01T00:00:00.000Z' },
    { id: 'wallet-gopay', name: 'GoPay', type: 'ewallet', initialBalance: 3877000, lastFour: '', note: '', createdAt: '2026-11-01T00:00:00.000Z' },
    { id: 'wallet-cash', name: 'Tunai', type: 'cash', initialBalance: 1580000, lastFour: '', note: '', createdAt: '2026-11-01T00:00:00.000Z' }
  ];
  const SEED_TRANSFERS = [
    { id: 'transfer-seed-001', fromWalletId: 'wallet-bca', toWalletId: 'wallet-gopay', amount: 500000, date: '2026-11-11', note: 'Pindah dana tabungan', createdAt: '2026-11-11T10:00:00.000Z' },
    { id: 'transfer-seed-002', fromWalletId: 'wallet-bca', toWalletId: 'wallet-cash', amount: 750000, date: '2026-11-05', note: 'Isi saldo dompet', createdAt: '2026-11-05T10:00:00.000Z' }
  ];
  const SEED_GOALS = [
    { id: 'goal-seed-laptop', name: 'Beli laptop baru', category: 'Gadget', targetAmount: 15000000, targetDate: '2027-04-30', note: 'Prioritas untuk menunjang belajar dan produktivitas.', createdAt: '2026-08-01T00:00:00.000Z' },
    { id: 'goal-seed-travel', name: 'Liburan akhir tahun', category: 'Perjalanan', targetAmount: 10000000, targetDate: '2027-12-15', note: 'Dana untuk perjalanan dan pengalaman baru.', createdAt: '2026-08-05T00:00:00.000Z' },
    { id: 'goal-seed-emergency', name: 'Dana darurat', category: 'Dana darurat', targetAmount: 5000000, targetDate: '2027-12-31', note: 'Cadangan untuk kebutuhan tidak terduga.', createdAt: '2026-08-10T00:00:00.000Z' }
  ];
  const SEED_CONTRIBUTIONS = [
    { id: 'contribution-seed-laptop-1', goalId: 'goal-seed-laptop', amount: 3500000, date: '2026-09-01', note: 'Setoran awal', createdAt: '2026-09-01T08:00:00.000Z' },
    { id: 'contribution-seed-laptop-2', goalId: 'goal-seed-laptop', amount: 2500000, date: '2026-10-01', note: 'Tabungan bulanan', createdAt: '2026-10-01T08:00:00.000Z' },
    { id: 'contribution-seed-laptop-3', goalId: 'goal-seed-laptop', amount: 3750000, date: '2026-11-17', note: 'Tambahan tabungan', createdAt: '2026-11-17T08:00:00.000Z' },
    { id: 'contribution-seed-travel-1', goalId: 'goal-seed-travel', amount: 1500000, date: '2026-10-15', note: 'Mulai menabung untuk liburan', createdAt: '2026-10-15T08:00:00.000Z' },
    { id: 'contribution-seed-travel-2', goalId: 'goal-seed-travel', amount: 3500000, date: '2026-11-05', note: 'Setoran tabungan', createdAt: '2026-11-05T08:00:00.000Z' },
    { id: 'contribution-seed-emergency-1', goalId: 'goal-seed-emergency', amount: 1000000, date: '2026-10-20', note: 'Setoran dana darurat', createdAt: '2026-10-20T08:00:00.000Z' },
    { id: 'contribution-seed-emergency-2', goalId: 'goal-seed-emergency', amount: 1500000, date: '2026-11-16', note: 'Setoran bulanan', createdAt: '2026-11-16T08:00:00.000Z' }
  ];
  const SEED_BILLS = [
    { id: 'bill-seed-internet', name: 'Internet rumah', category: 'Internet & komunikasi', amount: 350000, dueDate: '2026-11-19', wallet: 'BCA', reminderDays: 3, reminderEnabled: true, note: 'Pembayaran internet bulanan', status: 'pending', paidAt: null, transactionId: null, createdAt: '2026-11-01T00:00:00.000Z' },
    { id: 'bill-seed-electricity', name: 'Listrik bulanan', category: 'Utilitas', amount: 280000, dueDate: '2026-11-22', wallet: 'BCA', reminderDays: 3, reminderEnabled: true, note: '', status: 'pending', paidAt: null, transactionId: null, createdAt: '2026-11-01T00:00:00.000Z' },
    { id: 'bill-seed-music', name: 'Langganan musik', category: 'Hiburan', amount: 55000, dueDate: '2026-11-25', wallet: 'GoPay', reminderDays: 3, reminderEnabled: true, note: 'Langganan bulanan', status: 'pending', paidAt: null, transactionId: null, createdAt: '2026-11-01T00:00:00.000Z' },
    { id: 'bill-seed-data', name: 'Paket data', category: 'Internet & komunikasi', amount: 100000, dueDate: '2026-11-27', wallet: 'GoPay', reminderDays: 1, reminderEnabled: true, note: '', status: 'pending', paidAt: null, transactionId: null, createdAt: '2026-11-01T00:00:00.000Z' },
    { id: 'bill-seed-home', name: 'Iuran lingkungan', category: 'Rumah tangga', amount: 280000, dueDate: '2026-11-05', wallet: 'Tunai', reminderDays: 3, reminderEnabled: true, note: 'Iuran lingkungan bulan November', status: 'paid', paidAt: '2026-11-05', transactionId: 'bill-payment-seed-home-2026-11-05', createdAt: '2026-11-01T00:00:00.000Z' }
  ];

  const $ = (id) => document.getElementById(id);
  const localDate = () => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const currentMonth = () => localDate().slice(0, 7);
  const safeParse = (raw, fallback) => {
    try { const parsed = JSON.parse(raw); return parsed ?? fallback; } catch { return fallback; }
  };
  const readArray = (key) => {
    const value = safeParse(localStorage.getItem(key), []);
    return Array.isArray(value) ? value : [];
  };
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
  const formatCurrency = (value) => window.FinTrack?.formatCurrency(value) || new Intl.NumberFormat('id-ID', {
    style: 'currency', currency: 'IDR', maximumFractionDigits: 0
  }).format(Number(value) || 0);
  const formatCompact = (value) => window.FinTrack?.formatCompactCurrency(value) || formatCurrency(value);
  const formatNumber = (value) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Number(value) || 0);
  const formatDate = (value, options = { day: '2-digit', month: 'short', year: 'numeric' }) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return 'Tanggal tidak tersedia';
    return new Intl.DateTimeFormat('id-ID', options).format(new Date(`${value}T00:00:00`));
  };
  const makeId = () => window.crypto?.randomUUID?.() || `tx-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const setText = (id, value) => { const element = $(id); if (element) element.textContent = value; };

  let state = { transactions: [], wallets: [], transfers: [], budgets: [], goals: [], contributions: [], bills: [] };
  let transactionModal = null;

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    if (!$('dashboardRecentTransactions')) return;
    initializeDemoCollections();
    bindQuickTransaction();
    $('cashflowPeriod')?.addEventListener('change', renderCashflow);
    $('dashboardDetailsLink')?.addEventListener('click', () => { window.location.href = 'reports.html'; });
    $('balanceMoreButton')?.addEventListener('click', () => { window.location.href = 'wallets.html'; });
    renderDashboard();

    window.addEventListener('storage', (event) => {
      if (!event.key || Object.values(KEYS).includes(event.key)) {
        loadState();
        renderDashboard();
        refreshTransactionOptions();
      }
    });
    window.addEventListener('pageshow', () => { loadState(); renderDashboard(); refreshTransactionOptions(); });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) { loadState(); renderDashboard(); refreshTransactionOptions(); }
    });
    window.addEventListener('fintrack:data-updated', () => { loadState(); renderDashboard(); refreshTransactionOptions(); });
  }

  // Seed only missing collections. Existing empty arrays are respected as user data.
  function initializeDemoCollections() {
    const setIfMissing = (key, value) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(value));
    };
    try {
      const billsWereMissing = localStorage.getItem(KEYS.bills) === null;
      setIfMissing(KEYS.transactions, SEED_TRANSACTIONS);
      setIfMissing(KEYS.wallets, SEED_WALLETS);
      setIfMissing(KEYS.transfers, SEED_TRANSFERS);
      setIfMissing(KEYS.budgets, seedBudgets());
      setIfMissing(KEYS.goals, SEED_GOALS);
      setIfMissing(KEYS.contributions, SEED_CONTRIBUTIONS);
      setIfMissing(KEYS.bills, SEED_BILLS);
      setIfMissing(KEYS.categories, DEFAULT_CATEGORIES);

      // Match bills.js behaviour: the historical paid sample bill has one
      // corresponding expense transaction, but never create it twice.
      if (billsWereMissing) {
        const transactions = readArray(KEYS.transactions);
        const paidBill = SEED_BILLS.find((bill) => bill.status === 'paid' && bill.transactionId);
        if (paidBill && !transactions.some((item) => item.id === paidBill.transactionId || item.billId === paidBill.id)) {
          transactions.push({
            id: paidBill.transactionId, type: 'expense', name: `Pembayaran tagihan: ${paidBill.name}`,
            note: paidBill.note || 'Pembayaran tagihan', amount: paidBill.amount,
            category: 'Tagihan', date: paidBill.paidAt, wallet: paidBill.wallet,
            billId: paidBill.id, createdAt: '2026-11-05T08:00:00.000Z'
          });
          localStorage.setItem(KEYS.transactions, JSON.stringify(transactions));
        }
      }
    } catch (error) {
      console.error('FinTrack Dashboard: inisialisasi data demo gagal.', error);
    }
  }

  function seedBudgets() {
    const month = currentMonth();
    return [
      { id: 'budget-seed-food', category: 'Makanan', month, limitAmount: 2000000, note: '' },
      { id: 'budget-seed-transport', category: 'Transportasi', month, limitAmount: 750000, note: '' },
      { id: 'budget-seed-shopping', category: 'Belanja', month, limitAmount: 1000000, note: '' },
      { id: 'budget-seed-bills', category: 'Tagihan', month, limitAmount: 1500000, note: '' },
      { id: 'budget-seed-health', category: 'Kesehatan', month, limitAmount: 500000, note: '' },
      { id: 'budget-seed-education', category: 'Pendidikan', month, limitAmount: 750000, note: '' }
    ];
  }

  function loadState() {
    state = {
      transactions: readArray(KEYS.transactions), wallets: readArray(KEYS.wallets),
      transfers: readArray(KEYS.transfers), budgets: readArray(KEYS.budgets),
      goals: readArray(KEYS.goals), contributions: readArray(KEYS.contributions), bills: readArray(KEYS.bills)
    };
  }

  function walletBalance(wallet) {
    const transactionTotal = state.transactions.reduce((total, transaction) => {
      if (transaction.wallet !== wallet.name) return total;
      const amount = Number(transaction.amount) || 0;
      return total + (transaction.type === 'income' ? amount : transaction.type === 'expense' ? -amount : 0);
    }, 0);
    const transferTotal = state.transfers.reduce((total, transfer) => {
      const amount = Number(transfer.amount) || 0;
      if (transfer.toWalletId === wallet.id) return total + amount;
      if (transfer.fromWalletId === wallet.id) return total - amount;
      return total;
    }, 0);
    return Number(wallet.initialBalance || 0) + transactionTotal + transferTotal;
  }

  function renderDashboard() {
    loadState();
    renderBalanceAndMetrics();
    renderCashflow();
    renderExpenseCategories();
    renderRecentTransactions();
    renderUpcomingBills();
    renderSavingsGoal();
  }

  function renderBalanceAndMetrics() {
    const todayMonth = currentMonth();
    const lastMonth = previousMonth(todayMonth);
    const totalBalance = state.wallets.reduce((sum, wallet) => sum + walletBalance(wallet), 0);
    const activeWalletCount = state.wallets.filter((wallet) => !wallet.archivedAt).length;
    const currentIncome = sumTransactions('income', todayMonth);
    const currentExpense = sumTransactions('expense', todayMonth);
    const previousIncome = sumTransactions('income', lastMonth);
    const previousExpense = sumTransactions('expense', lastMonth);
    const monthBudgets = state.budgets.filter((budget) => budget.month === todayMonth);
    const totalBudget = monthBudgets.reduce((sum, budget) => sum + Number(budget.limitAmount || 0), 0);
    const spentInBudgetCategories = monthBudgets.reduce((sum, budget) => sum + expenseForCategory(budget.category, todayMonth), 0);
    const remainingBudget = totalBudget - spentInBudgetCategories;

    setText('dashboardTotalBalance', formatCurrency(totalBalance));
    setText('dashboardWalletCount', `Total dari ${activeWalletCount} rekening`);
    setText('dashboardBalanceTrend', `${currentExpense > 0 || currentIncome > 0 ? `Arus kas bersih ${formatCompact(currentIncome - currentExpense)} bulan ini` : 'Belum ada transaksi bulan ini'}`);

    setText('dashboardIncome', formatCurrency(currentIncome));
    setText('dashboardExpense', formatCurrency(currentExpense));
    setText('dashboardBudgetRemaining', formatCurrency(remainingBudget));
    setText('dashboardBudgetFoot', totalBudget > 0 ? `Dari total anggaran ${formatCurrency(totalBudget)}` : 'Belum ada anggaran untuk bulan ini');
    renderComparison('dashboardIncomeChange', currentIncome, previousIncome, true);
    renderComparison('dashboardExpenseChange', currentExpense, previousExpense, false);
    const budgetChange = $('dashboardBudgetChange');
    if (budgetChange) {
      budgetChange.className = `metric-change ${remainingBudget >= 0 ? 'positive' : 'negative'}`;
      budgetChange.innerHTML = `<i class="bi ${remainingBudget >= 0 ? 'bi-check-circle' : 'bi-exclamation-circle'}"></i> ${remainingBudget >= 0 ? 'Tersedia' : 'Melebihi batas'}`;
    }
  }

  function sumTransactions(type, month) {
    return state.transactions.reduce((sum, item) => {
      if (item.type !== type || !String(item.date || '').startsWith(month)) return sum;
      return sum + Number(item.amount || 0);
    }, 0);
  }

  function expenseForCategory(category, month) {
    return state.transactions.reduce((sum, item) => {
      if (item.type !== 'expense' || item.category !== category || !String(item.date || '').startsWith(month)) return sum;
      return sum + Number(item.amount || 0);
    }, 0);
  }

  function renderComparison(id, current, previous, higherIsBetter) {
    const element = $(id);
    if (!element) return;
    if (previous <= 0) {
      element.className = 'metric-change neutral';
      element.innerHTML = '<i class="bi bi-dash"></i> Belum ada data lalu';
      return;
    }
    const percent = ((current - previous) / previous) * 100;
    const favorable = higherIsBetter ? percent >= 0 : percent <= 0;
    const icon = percent >= 0 ? 'bi-arrow-up-right' : 'bi-arrow-down-right';
    element.className = `metric-change ${favorable ? 'positive' : 'negative'}`;
    element.innerHTML = `<i class="bi ${icon}"></i> ${Math.abs(percent).toFixed(1).replace('.', ',')}%`;
  }

  function renderCashflow() {
    const period = Number($('cashflowPeriod')?.value || 7);
    const monthCount = period === 12 ? 12 : 7;
    const months = getRecentMonths(monthCount);
    const incomeValues = months.map((month) => sumTransactions('income', month.key));
    const expenseValues = months.map((month) => sumTransactions('expense', month.key));
    const maxValue = Math.max(1, ...incomeValues, ...expenseValues);
    const axisMax = niceAxisMax(maxValue);
    const labels = [0, 0.25, 0.5, 0.75, 1].map((fraction) => formatAxis(axisMax * (1 - fraction)));
    const labelHost = document.querySelector('.chart-y-labels');
    if (labelHost) labelHost.innerHTML = labels.map((label) => `<span>${escapeHtml(label)}</span>`).join('');
    const xHost = $('cashflowMonthLabels');
    if (xHost) xHost.innerHTML = months.map((month) => `<span>${escapeHtml(month.label)}</span>`).join('');

    const svg = $('cashflowSvg');
    if (!svg) return;
    const incomePoints = chartPoints(incomeValues, axisMax, months.length);
    const expensePoints = chartPoints(expenseValues, axisMax, months.length);
    const incomeLine = pathForPoints(incomePoints);
    const expenseLine = pathForPoints(expensePoints);
    const baseline = 206;
    svg.innerHTML = `
      <defs>
        <linearGradient id="incomeFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#6c63f5" stop-opacity=".20"/><stop offset="1" stop-color="#6c63f5" stop-opacity="0"/></linearGradient>
        <linearGradient id="expenseFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#20b99a" stop-opacity=".16"/><stop offset="1" stop-color="#20b99a" stop-opacity="0"/></linearGradient>
      </defs>
      <path d="${areaPath(incomePoints, baseline)}" fill="url(#incomeFill)"/>
      <path d="${incomeLine}" fill="none" stroke="#6c63f5" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${areaPath(expensePoints, baseline)}" fill="url(#expenseFill)"/>
      <path d="${expenseLine}" fill="none" stroke="#20b99a" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      ${incomePoints.map((point) => `<circle cx="${point.x}" cy="${point.y}" r="3.3" fill="#6c63f5" stroke="var(--surface)" stroke-width="1.5"/>`).join('')}
      ${expensePoints.map((point) => `<circle cx="${point.x}" cy="${point.y}" r="3.3" fill="#20b99a" stroke="var(--surface)" stroke-width="1.5"/>`).join('')}
    `;
    svg.setAttribute('aria-label', `Grafik pemasukan dan pengeluaran ${monthCount} bulan terakhir`);
  }

  function chartPoints(values, axisMax, count) {
    const left = 4;
    const right = 716;
    const top = 16;
    const bottom = 206;
    return values.map((value, index) => ({
      x: count === 1 ? (left + right) / 2 : left + (right - left) * index / (count - 1),
      y: bottom - (Number(value) || 0) / axisMax * (bottom - top)
    }));
  }
  function pathForPoints(points) { return points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' '); }
  function areaPath(points, baseline) {
    if (!points.length) return '';
    return `M${points[0].x.toFixed(1)} ${baseline} ${points.map((point) => `L${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ')} L${points[points.length - 1].x.toFixed(1)} ${baseline} Z`;
  }
  function niceAxisMax(value) {
    if (value <= 0) return 1000000;
    const power = Math.pow(10, Math.floor(Math.log10(value)));
    const normalized = value / power;
    const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
    return nice * power;
  }
  function formatAxis(value) {
    if (value >= 1000000000) return `${formatNumber(value / 1000000000)} M`;
    if (value >= 1000000) return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(value / 1000000)} jt`;
    if (value >= 1000) return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(value / 1000)} rb`;
    return formatNumber(value);
  }
  function getRecentMonths(count) {
    const [year, month] = currentMonth().split('-').map(Number);
    return Array.from({ length: count }, (_, index) => {
      const date = new Date(year, month - 1 - (count - 1 - index), 1);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      return { key, label: new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(date) };
    });
  }
  function previousMonth(monthKey) {
    const [year, month] = monthKey.split('-').map(Number);
    const date = new Date(year, month - 2, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  function renderExpenseCategories() {
    const month = currentMonth();
    const totals = new Map();
    state.transactions.forEach((item) => {
      if (item.type !== 'expense' || !String(item.date || '').startsWith(month)) return;
      const category = String(item.category || 'Lainnya');
      totals.set(category, (totals.get(category) || 0) + Number(item.amount || 0));
    });
    const entries = [...totals.entries()].sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((sum, entry) => sum + entry[1], 0);
    const chart = document.querySelector('.donut-chart');
    const center = $('dashboardExpenseDonutTotal');
    const legend = $('dashboardCategoryLegend');
    if (center) center.textContent = total ? formatCompact(total) : 'Belum ada data';
    if (chart) {
      if (!total) chart.style.background = 'conic-gradient(var(--line) 0 100%)';
      else {
        let offset = 0;
        const segments = entries.map((entry, index) => {
          const start = offset;
          offset += entry[1] / total * 100;
          return `${COLORS[index % COLORS.length]} ${start.toFixed(2)}% ${offset.toFixed(2)}%`;
        });
        chart.style.background = `conic-gradient(${segments.join(',')})`;
      }
    }
    if (!legend) return;
    if (!entries.length) {
      legend.innerHTML = '<div class="dashboard-empty-inline">Belum ada pengeluaran pada bulan ini.</div>';
      return;
    }
    const shown = entries.slice(0, 4);
    if (entries.length > 4) shown.push(['Lainnya', entries.slice(4).reduce((sum, entry) => sum + entry[1], 0)]);
    legend.innerHTML = shown.map(([category, amount], index) => `
      <div><span><i class="legend-dot" style="background:${COLORS[index % COLORS.length]}"></i>${escapeHtml(category)}</span><strong>${Math.round(amount / total * 100)}%</strong></div>
    `).join('');
  }

  function renderRecentTransactions() {
    const body = $('dashboardRecentTransactions');
    if (!body) return;
    const rows = [...state.transactions].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).slice(0, 5);
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="5"><div class="dashboard-empty-state">Belum ada transaksi. Tambahkan transaksi pertamamu melalui tombol di atas.</div></td></tr>';
      return;
    }
    body.innerHTML = rows.map((item) => {
      const isIncome = item.type === 'income';
      const icon = iconForCategory(item.category, isIncome);
      const signedAmount = `${isIncome ? '+' : '−'} ${formatCurrency(item.amount)}`;
      return `<tr>
        <td><div class="transaction-primary"><span class="transaction-symbol ${icon.theme}"><i class="bi ${icon.icon}"></i></span><div><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.note || (isIncome ? 'Pemasukan' : 'Pengeluaran'))}</small></div></div></td>
        <td><span class="category-pill">${escapeHtml(item.category || 'Lainnya')}</span></td>
        <td>${escapeHtml(formatDate(item.date))}</td>
        <td>${escapeHtml(item.wallet || '—')}</td>
        <td class="text-end ${isIncome ? 'amount-positive' : 'amount-negative'}">${escapeHtml(signedAmount)}</td>
      </tr>`;
    }).join('');
  }

  function iconForCategory(category, isIncome) {
    const value = String(category || '').toLocaleLowerCase('id-ID');
    if (isIncome) return { icon: value.includes('gaji') ? 'bi-briefcase' : 'bi-arrow-down-left', theme: 'salary' };
    if (value.includes('makan')) return { icon: 'bi-cup-hot', theme: 'food' };
    if (value.includes('transport')) return { icon: 'bi-train-front', theme: 'transport' };
    if (value.includes('belanja')) return { icon: 'bi-bag', theme: 'shopping' };
    if (value.includes('tagihan')) return { icon: 'bi-receipt', theme: 'other' };
    return { icon: 'bi-arrow-up-right', theme: 'other' };
  }

  function renderUpcomingBills() {
    const list = $('dashboardUpcomingBills');
    if (!list) return;
    const pending = state.bills.filter((bill) => bill.status !== 'paid' && /^\d{4}-\d{2}-\d{2}$/.test(bill.dueDate || ''))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 3);
    if (!pending.length) {
      list.innerHTML = '<div class="dashboard-empty-inline">Tidak ada tagihan yang menunggu pembayaran.</div>';
      return;
    }
    list.innerHTML = pending.map((bill) => {
      const days = dayDifference(localDate(), bill.dueDate);
      const dueCopy = days < 0 ? `Terlambat ${Math.abs(days)} hari` : days === 0 ? 'Jatuh tempo hari ini' : `Jatuh tempo ${days} hari lagi`;
      const due = new Date(`${bill.dueDate}T00:00:00`);
      return `<div class="bill-mini">
        <div class="bill-date"><strong>${due.getDate()}</strong><small>${new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(due).toUpperCase()}</small></div>
        <div class="bill-copy"><strong>${escapeHtml(bill.name)}</strong><small>${escapeHtml(dueCopy)}</small></div>
        <strong>${escapeHtml(formatCompact(bill.amount))}</strong>
      </div>`;
    }).join('');
  }

  function dayDifference(fromDate, toDate) {
    const [fy, fm, fd] = fromDate.split('-').map(Number);
    const [ty, tm, td] = toDate.split('-').map(Number);
    return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
  }

  function renderSavingsGoal() {
    const panel = $('dashboardSavingsGoal');
    if (!panel) return;
    const ranked = state.goals.map((goal) => {
      const saved = state.contributions.filter((item) => item.goalId === goal.id).reduce((sum, item) => sum + Number(item.amount || 0), 0);
      const target = Number(goal.targetAmount) || 0;
      return { goal, saved, target, progress: target > 0 ? Math.min(100, saved / target * 100) : 0 };
    }).sort((a, b) => (a.saved >= a.target) - (b.saved >= b.target) || String(a.goal.targetDate).localeCompare(String(b.goal.targetDate)));
    const selected = ranked.find((item) => item.saved < item.target) || ranked[0];
    if (!selected) {
      panel.querySelector('h3').textContent = 'Belum ada target tabungan';
      setText('dashboardGoalTarget', 'Buat target untuk mulai menabung.');
      setText('dashboardGoalSaved', '—');
      setText('dashboardGoalPercent', '0%');
      panel.querySelector('.progress-bar')?.style.setProperty('width', '0%');
      setText('dashboardGoalStatus', 'Belum ada target');
      return;
    }
    const { goal, saved, target, progress } = selected;
    const completed = saved >= target;
    const overdue = !completed && goal.targetDate < localDate();
    panel.querySelector('h3').textContent = goal.name;
    setText('dashboardGoalTarget', `Target ${formatCurrency(target)}`);
    setText('dashboardGoalSaved', formatCurrency(saved));
    setText('dashboardGoalPercent', `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(progress)}%`);
    panel.querySelector('.progress-bar')?.style.setProperty('width', `${progress}%`);
    const status = $('dashboardGoalStatus');
    if (status) {
      status.className = `badge-soft ${completed ? 'success' : overdue ? 'warning' : 'success'}`;
      status.textContent = completed ? 'Tercapai' : overdue ? 'Lewat deadline' : 'Berjalan';
    }
  }

  function bindQuickTransaction() {
    const modal = $('transactionModal');
    const form = $('transactionForm');
    if (!modal || !form) return;
    if (window.bootstrap?.Modal) transactionModal = window.bootstrap.Modal.getOrCreateInstance(modal);

    modal.addEventListener('show.bs.modal', (event) => {
      prepareTransactionForm(event.relatedTarget);
    });

    // Handle the close controls ourselves as well as Bootstrap's data API.
    // This keeps the modal dismissible when the Bootstrap bundle is unavailable
    // (for example, because the CDN cannot be reached or its integrity check fails).
    modal.querySelectorAll('[data-bs-dismiss="modal"]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        hideTransactionModal(modal);
      });
    });

    // Provide the expected Escape/backdrop behavior for the lightweight fallback.
    modal.addEventListener('click', (event) => {
      if (!window.bootstrap?.Modal && event.target === modal) hideTransactionModal(modal);
    });
    document.addEventListener('keydown', (event) => {
      if (!window.bootstrap?.Modal && event.key === 'Escape' && modal.classList.contains('show')) {
        event.preventDefault();
        hideTransactionModal(modal);
      }
    });

    document.querySelectorAll('[data-bs-target="#transactionModal"]').forEach((button) => {
      button.addEventListener('click', () => {
        if (!window.bootstrap?.Modal) {
          prepareTransactionForm(button);
          modal.classList.add('show');
          modal.style.display = 'block';
          modal.removeAttribute('aria-hidden');
          modal.setAttribute('aria-modal', 'true');
          modal.setAttribute('role', 'dialog');
          document.body.classList.add('modal-open');
        }
      });
    });
    form.querySelectorAll('input[name="type"]').forEach((radio) => radio.addEventListener('change', () => refreshCategoryOptions(radio.value)));
    form.addEventListener('submit', handleTransactionSubmit);
    refreshTransactionOptions();
  }

  function hideTransactionModal(modal = $('transactionModal')) {
    if (!modal) return;

    if (window.bootstrap?.Modal) {
      const instance = window.bootstrap.Modal.getInstance(modal) || window.bootstrap.Modal.getOrCreateInstance(modal);
      instance.hide();
      return;
    }

    // Bootstrap-free fallback: return the page to its normal state.
    modal.classList.remove('show');
    modal.style.display = 'none';
    modal.setAttribute('aria-hidden', 'true');
    modal.removeAttribute('aria-modal');
    modal.removeAttribute('role');
    document.body.classList.remove('modal-open');
    document.body.style.removeProperty('overflow');
    document.body.style.removeProperty('padding-right');
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => backdrop.remove());
  }

  function prepareTransactionForm(trigger) {
    const form = $('transactionForm');
    if (!form) return;
    form.reset();
    const triggerType = trigger?.dataset?.transactionType;
    const type = ['income', 'expense'].includes(triggerType) ? triggerType : 'expense';
    const radio = form.querySelector(`input[name="type"][value="${type}"]`);
    if (radio) radio.checked = true;
    const dateInput = form.elements.date;
    if (dateInput) dateInput.value = localDate();
    refreshTransactionOptions(type);
  }

  function refreshTransactionOptions() {
    const type = $('transactionForm')?.querySelector('input[name="type"]:checked')?.value || 'expense';
    refreshCategoryOptions(type);
    refreshWalletOptions();
  }

  function refreshCategoryOptions(type = 'expense') {
    const select = $('transactionForm')?.elements.category;
    if (!select) return;
    const categories = safeParse(localStorage.getItem(KEYS.categories), DEFAULT_CATEGORIES);
    const filtered = Array.isArray(categories)
      ? categories.filter((item) => item && item.type === type && typeof item.name === 'string' && item.name.trim())
      : [];
    const names = [...new Set(filtered.map((item) => item.name.trim()))];
    if (!names.length) {
      const fallback = type === 'income' ? ['Gaji', 'Freelance', 'Investasi', 'Hadiah', 'Lainnya'] : ['Makanan', 'Transportasi', 'Belanja', 'Tagihan', 'Kesehatan', 'Pendidikan', 'Hiburan', 'Lainnya'];
      names.push(...fallback);
    }
    const previous = select.value;
    select.innerHTML = names.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
    if (names.includes(previous)) select.value = previous;
  }

  function refreshWalletOptions() {
    const select = $('transactionForm')?.elements.wallet;
    if (!select) return;
    const current = select.value;
    const activeWallets = readArray(KEYS.wallets).filter((wallet) => wallet && typeof wallet.name === 'string' && !wallet.archivedAt);
    if (!activeWallets.length) {
      select.innerHTML = '<option value="">Belum ada rekening aktif</option>';
      select.disabled = true;
      return;
    }
    select.disabled = false;
    select.innerHTML = activeWallets.map((wallet) => `<option value="${escapeHtml(wallet.name)}">${escapeHtml(wallet.name)}</option>`).join('');
    if (activeWallets.some((wallet) => wallet.name === current)) select.value = current;
  }

  function handleTransactionSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const type = String(data.get('type') || 'expense');
    const name = String(data.get('name') || '').trim();
    const amount = Number(data.get('amount'));
    const date = String(data.get('date') || '');
    const category = String(data.get('category') || '').trim();
    const wallet = String(data.get('wallet') || '').trim();
    if (!['income', 'expense'].includes(type) || !name || !Number.isSafeInteger(amount) || amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !category || !wallet) {
      window.FinTrack?.showToast('Periksa kembali data transaksi. Semua kolom wajib diisi dan nominal harus positif.');
      return;
    }
    const transactions = readArray(KEYS.transactions);
    transactions.push({
      id: makeId(), type, name, amount, date, category, wallet,
      note: String(data.get('note') || '').trim(),
      createdAt: new Date().toISOString()
    });
    try {
      localStorage.setItem(KEYS.transactions, JSON.stringify(transactions));
    } catch (error) {
      console.error('FinTrack Dashboard: transaksi gagal disimpan.', error);
      window.FinTrack?.showToast('Transaksi belum tersimpan. Periksa ruang penyimpanan browser.');
      return;
    }
    hideTransactionModal($('transactionModal'));
    form.reset();
    loadState();
    renderDashboard();
    window.dispatchEvent(new CustomEvent('fintrack:data-updated', { detail: { collection: 'transactions' } }));
    window.FinTrack?.showToast('Transaksi berhasil disimpan. Dashboard diperbarui.');
  }

  // Public refresh hook for future backend integration and browser QA.
  function getSnapshot() {
    loadState();
    const month = currentMonth();
    const budgets = state.budgets.filter((item) => item.month === month);
    const budgetLimit = budgets.reduce((sum, item) => sum + Number(item.limitAmount || 0), 0);
    const budgetSpent = budgets.reduce((sum, item) => sum + expenseForCategory(item.category, month), 0);
    return {
      walletCount: state.wallets.filter((wallet) => !wallet.archivedAt).length,
      totalBalance: state.wallets.reduce((sum, wallet) => sum + walletBalance(wallet), 0),
      income: sumTransactions('income', month), expense: sumTransactions('expense', month),
      budgetLimit, budgetSpent, budgetRemaining: budgetLimit - budgetSpent,
      transactionCount: state.transactions.length, billCount: state.bills.filter((bill) => bill.status !== 'paid').length,
      goalCount: state.goals.length
    };
  }
  window.FinTrackDashboard = { refresh: renderDashboard, getSnapshot };
})();
