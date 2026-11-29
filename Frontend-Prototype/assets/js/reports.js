/* FinTrack — Financial reports (frontend prototype)
 * Reads the shared localStorage collections used by Transactions, Wallets,
 * Budgets and Bills. Transfers are deliberately excluded from income/expense.
 * Replace this browser-side reporting layer with ASP.NET Core MVC + SQL Server.
 */
(() => {
  'use strict';

  const KEYS = {
    transactions: 'fintrack-transactions-v1',
    wallets: 'fintrack-wallets-v1',
    transfers: 'fintrack-transfers-v1',
    budgets: 'fintrack-budgets-v1'
  };
  const COLORS = ['#7168ec', '#25b99a', '#f2b45f', '#79a8ef', '#d47eaa', '#8c9aad', '#d18a55', '#66a6a1'];
  const $ = (id) => document.getElementById(id);
  const rupiah = (value) => window.FinTrack?.formatCurrency(value) || new Intl.NumberFormat('id-ID', {
    style: 'currency', currency: 'IDR', maximumFractionDigits: 0
  }).format(Number(value) || 0);
  const number = (value) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Number(value) || 0);
  const compactNumber = (value) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(Number(value) || 0);
  const shortRupiah = (value) => {
    if (window.FinTrack?.formatCompactCurrency) return window.FinTrack.formatCompactCurrency(value);
    const amount = Number(value) || 0;
    if (amount >= 1000000000) return `Rp ${compactNumber(amount / 1000000000)} M`;
    if (amount >= 1000000) return `Rp ${compactNumber(amount / 1000000)} jt`;
    if (amount >= 1000) return `Rp ${compactNumber(amount / 1000)} rb`;
    return rupiah(amount);
  };
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const localDate = () => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const currentMonth = () => localDate().slice(0, 7);
  const isMonth = (value) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value || '');
  const isDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  };
  const monthDate = (month) => {
    const [year, monthNumber] = month.split('-').map(Number);
    return new Date(year, monthNumber - 1, 1);
  };
  const shiftMonth = (month, offset) => {
    const date = monthDate(month);
    date.setMonth(date.getMonth() + offset);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  };
  const monthLabel = (month, options = { month: 'long', year: 'numeric' }) => {
    if (!isMonth(month)) return month;
    return new Intl.DateTimeFormat('id-ID', options).format(monthDate(month));
  };
  const shortDate = (value) => {
    if (!isDate(value)) return value || '-';
    return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(`${value}T00:00:00`));
  };
  const readArray = (key) => {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.error(`FinTrack: data laporan ${key} tidak dapat dibaca.`, error);
      return [];
    }
  };
  const toast = (message) => {
    if (typeof window.showToast === 'function') window.showToast(message);
    else if (typeof window.alert === 'function') window.alert(message);
  };

  let transactions = [];
  let wallets = [];
  let transfers = [];
  let budgets = [];
  let currentReport = null;

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    if (!$('reportMonthFilter') || !$('reportTransactionsBody')) return;
    loadData();
    populateWalletFilter();
    $('reportMonthFilter').value = currentMonth();
    $('reportMonthFilter').addEventListener('change', render);
    $('reportWalletFilter').addEventListener('change', render);
    $('exportReportPdf')?.addEventListener('click', exportPdf);
    $('exportReportPdfTop')?.addEventListener('click', exportPdf);
    $('exportReportExcel')?.addEventListener('click', exportExcel);
    window.addEventListener('storage', (event) => {
      if (!event.key || Object.values(KEYS).includes(event.key)) {
        loadData();
        populateWalletFilter($('reportWalletFilter').value);
        render();
      }
    });
    render();
  }

  function loadData() {
    transactions = readArray(KEYS.transactions).filter((item) => item &&
      ['income', 'expense'].includes(item.type) && Number.isFinite(Number(item.amount)) &&
      Number(item.amount) > 0 && isDate(item.date));
    wallets = readArray(KEYS.wallets).filter((item) => item && typeof item.name === 'string' && item.name.trim());
    transfers = readArray(KEYS.transfers).filter((item) => item && Number(item.amount) > 0 && isDate(item.date));
    budgets = readArray(KEYS.budgets).filter((item) => item && typeof item.category === 'string' &&
      isMonth(item.month) && Number.isFinite(Number(item.limitAmount)) && Number(item.limitAmount) > 0);
  }

  function populateWalletFilter(selected = '') {
    const select = $('reportWalletFilter');
    if (!select) return;
    const names = [...new Set(wallets.map((wallet) => wallet.name.trim()))].sort((a, b) => a.localeCompare(b, 'id'));
    select.innerHTML = '<option value="">Semua rekening</option>' + names.map((name) =>
      `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
    if (names.includes(selected)) select.value = selected;
  }

  function render() {
    const month = isMonth($('reportMonthFilter').value) ? $('reportMonthFilter').value : currentMonth();
    const walletName = $('reportWalletFilter').value;
    const periodTransactions = transactions.filter((item) => item.date.startsWith(month) && (!walletName || item.wallet === walletName));
    const periodIncome = sum(periodTransactions.filter((item) => item.type === 'income'));
    const periodExpense = sum(periodTransactions.filter((item) => item.type === 'expense'));
    const previousMonth = shiftMonth(month, -1);
    const previousTransactions = transactions.filter((item) => item.date.startsWith(previousMonth) && (!walletName || item.wallet === walletName));
    const previousIncome = sum(previousTransactions.filter((item) => item.type === 'income'));
    const previousExpense = sum(previousTransactions.filter((item) => item.type === 'expense'));
    const net = periodIncome - periodExpense;
    const margin = periodIncome > 0 ? (net / periodIncome) * 100 : 0;
    const expenseCategories = groupByCategory(periodTransactions.filter((item) => item.type === 'expense'));
    const trend = buildTrend(month, walletName);
    const budgetRows = buildBudgetRows(month);
    const sortedTransactions = [...periodTransactions].sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    currentReport = {
      month, walletName, transactions: sortedTransactions, income: periodIncome, expense: periodExpense,
      net, margin, previousIncome, previousExpense, categories: expenseCategories, trend, budgets: budgetRows
    };

    $('reportPeriodLabel').textContent = monthLabel(month);
    $('reportScopeLabel').textContent = walletName ? `Rekening: ${walletName}` : 'Seluruh rekening';
    $('reportTrendSubtitle').textContent = `Pemasukan dan pengeluaran selama 7 bulan hingga ${monthLabel(month)}`;
    $('reportTrendRangeLabel').textContent = '7 bulan';
    $('reportCategorySubtitle').textContent = `Berdasarkan kategori · ${monthLabel(month)}`;
    $('reportBudgetMonthLabel').textContent = monthLabel(month);
    $('reportTransactionSubtitle').textContent = `Transaksi ${monthLabel(month)}${walletName ? ` · ${walletName}` : ''}.`;
    $('reportTransactionCount').textContent = `${sortedTransactions.length} transaksi`;

    setText('reportIncomeTotal', rupiah(periodIncome));
    setText('reportExpenseTotal', rupiah(periodExpense));
    setText('reportNetTotal', rupiah(net));
    $('reportNetTotal').classList.toggle('text-success', net >= 0);
    $('reportNetTotal').classList.toggle('text-danger', net < 0);
    setText('reportNetMargin', `Rasio bersih ${number(margin)}% dari pemasukan`);
    setComparison('reportIncomeCompare', periodIncome, previousIncome, 'pemasukan');
    setComparison('reportExpenseCompare', periodExpense, previousExpense, 'pengeluaran');

    renderTrend(trend);
    renderCategories(expenseCategories, periodExpense);
    renderBudgets(budgetRows);
    renderTransactions(sortedTransactions);
  }

  function sum(items) {
    return items.reduce((total, item) => total + Number(item.amount || 0), 0);
  }

  function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value;
  }

  function setComparison(id, current, previous, label) {
    const element = $(id);
    if (!element) return;
    element.classList.remove('positive', 'negative');
    if (previous <= 0) {
      element.textContent = current > 0 ? `Ada ${label} pada periode ini; belum ada pembanding bulan lalu` : `Belum ada ${label} pada dua periode ini`;
      return;
    }
    const change = ((current - previous) / previous) * 100;
    const increase = change > 0;
    const same = Math.abs(change) < 0.05;
    const favorable = label === 'pemasukan' ? increase : !increase;
    element.classList.add(same ? 'positive' : favorable ? 'positive' : 'negative');
    const icon = same ? 'bi-dash' : increase ? 'bi-arrow-up-right' : 'bi-arrow-down-right';
    const phrase = same ? 'sama dengan' : `${number(Math.abs(change))}% ${increase ? 'lebih tinggi' : 'lebih rendah'} dari`;
    element.innerHTML = `<i class="bi ${icon}"></i> ${phrase} bulan lalu`;
  }

  function buildTrend(endMonth, walletName) {
    const months = Array.from({ length: 7 }, (_, index) => shiftMonth(endMonth, index - 6));
    return months.map((month) => {
      const items = transactions.filter((item) => item.date.startsWith(month) && (!walletName || item.wallet === walletName));
      return {
        month,
        label: monthLabel(month, { month: 'short' }),
        income: sum(items.filter((item) => item.type === 'income')),
        expense: sum(items.filter((item) => item.type === 'expense'))
      };
    });
  }

  function renderTrend(data) {
    const max = Math.max(1, ...data.flatMap((item) => [item.income, item.expense]));
    const roundedMax = niceAxisMax(max);
    const labels = [4, 3, 2, 1, 0].map((step) => roundedMax * step / 4);
    $('reportTrendYAxis').innerHTML = labels.map((value) => `<span>${shortAmount(value)}</span>`).join('');
    $('reportTrendBars').innerHTML = data.map((item) => {
      const incomeHeight = item.income > 0 ? Math.max(2, item.income / roundedMax * 100) : 0;
      const expenseHeight = item.expense > 0 ? Math.max(2, item.expense / roundedMax * 100) : 0;
      return `<div class="bar-group" title="${escapeHtml(item.label)}: pemasukan ${escapeHtml(rupiah(item.income))}, pengeluaran ${escapeHtml(rupiah(item.expense))}">
        <i class="bar income" style="height:${incomeHeight}%" aria-label="Pemasukan ${number(item.income)} rupiah"></i>
        <i class="bar expense" style="height:${expenseHeight}%" aria-label="Pengeluaran ${number(item.expense)} rupiah"></i>
        <small>${escapeHtml(item.label)}</small>
      </div>`;
    }).join('');
  }

  function niceAxisMax(value) {
    if (value <= 0) return 1000000;
    const magnitude = Math.pow(10, Math.floor(Math.log10(value)));
    const fraction = value / magnitude;
    const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
    return nice * magnitude;
  }

  function shortAmount(value) {
    const amount = Number(value) || 0;
    if (amount >= 1000000000) return `${compactNumber(amount / 1000000000)} M`;
    if (amount >= 1000000) return `${compactNumber(amount / 1000000)} jt`;
    if (amount >= 1000) return `${compactNumber(amount / 1000)} rb`;
    return number(amount);
  }

  function groupByCategory(items) {
    const map = new Map();
    items.forEach((item) => {
      const category = String(item.category || 'Lainnya').trim() || 'Lainnya';
      const existing = map.get(category) || { category, count: 0, total: 0 };
      existing.count += 1;
      existing.total += Number(item.amount || 0);
      map.set(category, existing);
    });
    return [...map.values()].sort((a, b) => b.total - a.total || a.category.localeCompare(b.category, 'id'));
  }

  function renderCategories(categories, totalExpense) {
    const chart = $('reportDonutChart');
    const legend = $('reportCategoryLegend');
    const table = $('reportCategoryBody');
    setText('reportDonutTotal', shortRupiah(totalExpense));
    if (!categories.length || totalExpense <= 0) {
      chart.style.background = 'conic-gradient(var(--line) 0 100%)';
      legend.innerHTML = '<div class="report-empty-inline">Belum ada pengeluaran pada periode ini.</div>';
      table.innerHTML = '<tr><td colspan="4" class="text-center py-4 text-muted">Belum ada transaksi pengeluaran pada periode ini.</td></tr>';
      return;
    }
    let cursor = 0;
    const gradient = [];
    categories.forEach((item, index) => {
      const percentage = (item.total / totalExpense) * 100;
      const end = cursor + percentage;
      item.color = COLORS[index % COLORS.length];
      item.percentage = percentage;
      gradient.push(`${item.color} ${cursor.toFixed(3)}% ${end.toFixed(3)}%`);
      cursor = end;
    });
    chart.style.background = `conic-gradient(${gradient.join(',')})`;
    legend.innerHTML = categories.map((item) => `
      <div><span><i class="legend-dot" style="background:${item.color}"></i>${escapeHtml(item.category)}</span><strong>${number(item.percentage)}%</strong></div>
    `).join('');
    table.innerHTML = categories.map((item) => `
      <tr>
        <td><div class="report-category-cell"><i class="legend-dot" style="background:${item.color}"></i><strong>${escapeHtml(item.category)}</strong></div></td>
        <td>${item.count} transaksi</td>
        <td class="text-end fw-semibold">${rupiah(item.total)}</td>
        <td class="text-end">${number(item.percentage)}%</td>
      </tr>
    `).join('');
  }

  function buildBudgetRows(month) {
    const monthBudgets = budgets.filter((item) => item.month === month)
      .sort((a, b) => a.category.localeCompare(b.category, 'id'));
    return monthBudgets.map((budget) => {
      const spent = sum(transactions.filter((item) => item.type === 'expense' && item.date.startsWith(month) && item.category === budget.category));
      const limit = Number(budget.limitAmount) || 0;
      const remaining = limit - spent;
      const percent = limit > 0 ? (spent / limit) * 100 : 0;
      return { category: budget.category, limit, spent, remaining, percent };
    });
  }

  function renderBudgets(rows) {
    const tbody = $('reportBudgetBody');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-muted">Belum ada anggaran untuk bulan ini. Buat anggaran melalui menu Anggaran.</td></tr>';
      return;
    }
    tbody.innerHTML = rows.map((item) => {
      const width = Math.min(100, Math.max(0, item.percent));
      const state = item.percent >= 100 ? 'danger' : item.percent >= 80 ? 'warning' : 'success';
      const remainingText = item.remaining < 0 ? `Lebih ${rupiah(Math.abs(item.remaining))}` : rupiah(item.remaining);
      const remainingClass = item.remaining < 0 ? 'text-danger' : 'text-success';
      return `<tr>
        <td><strong>${escapeHtml(item.category)}</strong></td>
        <td class="text-end">${rupiah(item.limit)}</td>
        <td class="text-end">${rupiah(item.spent)}</td>
        <td class="text-end ${remainingClass}">${remainingText}</td>
        <td><div class="report-progress-row"><div class="progress report-progress"><div class="progress-bar bg-${state}" style="width:${width}%" role="progressbar" aria-valuenow="${Math.round(item.percent)}" aria-valuemin="0" aria-valuemax="100"></div></div><small>${number(item.percent)}%</small></div></td>
      </tr>`;
    }).join('');
  }

  function renderTransactions(items) {
    const tbody = $('reportTransactionsBody');
    if (!items.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">Belum ada transaksi pada periode dan rekening yang dipilih.</td></tr>';
      return;
    }
    tbody.innerHTML = items.map((item) => `
      <tr>
        <td>${shortDate(item.date)}</td>
        <td><div class="report-description"><strong>${escapeHtml(item.name || 'Transaksi')}</strong>${item.note ? `<small>${escapeHtml(item.note)}</small>` : ''}</div></td>
        <td>${escapeHtml(item.category || 'Lainnya')}</td>
        <td>${escapeHtml(item.wallet || '-')}</td>
        <td class="text-end ${item.type === 'income' ? 'text-success fw-semibold' : 'text-muted'}">${item.type === 'income' ? rupiah(item.amount) : '—'}</td>
        <td class="text-end ${item.type === 'expense' ? 'text-danger fw-semibold' : 'text-muted'}">${item.type === 'expense' ? rupiah(item.amount) : '—'}</td>
      </tr>
    `).join('');
  }

  function exportExcel() {
    if (!currentReport) return;
    if (!window.XLSX) {
      exportCsvFallback();
      toast('Library Excel belum termuat. Laporan diunduh sebagai CSV yang bisa dibuka di Excel.');
      return;
    }
    const report = currentReport;
    const XLSXLib = window.XLSX;
    const workbook = XLSXLib.utils.book_new();
    const summary = [
      ['FINTRACK — LAPORAN KEUANGAN'],
      ['Periode', monthLabel(report.month)],
      ['Rekening', report.walletName || 'Semua rekening'],
      [],
      ['Ringkasan', 'Nominal'],
      ['Total pemasukan', report.income],
      ['Total pengeluaran', report.expense],
      ['Selisih bersih', report.net],
      ['Jumlah transaksi', report.transactions.length],
      ['Catatan', 'Transfer antar-rekening tidak dihitung sebagai pemasukan atau pengeluaran.'],
      ['Catatan anggaran', 'Realisasi anggaran memakai seluruh rekening, mengikuti menu Anggaran.']
    ];
    const categoryRows = [['Kategori', 'Jumlah transaksi', 'Total pengeluaran', 'Persentase']]
      .concat(report.categories.map((item) => [item.category, item.count, item.total, item.percentage / 100]));
    const budgetRows = [['Kategori', 'Anggaran', 'Terpakai', 'Sisa / Lebih', 'Persentase terpakai']]
      .concat(report.budgets.map((item) => [item.category, item.limit, item.spent, item.remaining, item.percent / 100]));
    const transactionRows = [['Tanggal', 'Deskripsi', 'Jenis', 'Kategori', 'Rekening', 'Nominal', 'Catatan']]
      .concat(report.transactions.map((item) => [item.date, item.name || '', item.type === 'income' ? 'Pemasukan' : 'Pengeluaran', item.category || 'Lainnya', item.wallet || '', Number(item.amount), item.note || '']));

    appendSheet(XLSXLib, workbook, summary, 'Ringkasan');
    appendSheet(XLSXLib, workbook, categoryRows, 'Kategori');
    appendSheet(XLSXLib, workbook, budgetRows, 'Anggaran');
    appendSheet(XLSXLib, workbook, transactionRows, 'Transaksi');
    const safeMonth = report.month.replace('-', '');
    XLSXLib.writeFile(workbook, `FinTrack-Laporan-${safeMonth}.xlsx`);
    toast('Laporan Excel berhasil diunduh.');
  }

  function exportCsvFallback() {
    if (!currentReport) return;
    const report = currentReport;
    const rows = [
      ['FINTRACK - LAPORAN KEUANGAN'],
      ['Periode', monthLabel(report.month)],
      ['Rekening', report.walletName || 'Semua rekening'],
      [],
      ['RINGKASAN'],
      ['Total pemasukan', report.income],
      ['Total pengeluaran', report.expense],
      ['Selisih bersih', report.net],
      [],
      ['RINGKASAN KATEGORI'],
      ['Kategori', 'Jumlah transaksi', 'Total pengeluaran', 'Persentase'],
      ...report.categories.map((item) => [item.category, item.count, item.total, `${number(item.percentage)}%`]),
      [],
      ['REALISASI ANGGARAN'],
      ['Kategori', 'Anggaran', 'Terpakai', 'Sisa / Lebih', 'Persentase'],
      ...report.budgets.map((item) => [item.category, item.limit, item.spent, item.remaining, `${number(item.percent)}%`]),
      [],
      ['RINCIAN TRANSAKSI'],
      ['Tanggal', 'Deskripsi', 'Jenis', 'Kategori', 'Rekening', 'Nominal', 'Catatan'],
      ...report.transactions.map((item) => [item.date, item.name || '', item.type === 'income' ? 'Pemasukan' : 'Pengeluaran', item.category || 'Lainnya', item.wallet || '', item.amount, item.note || ''])
    ];
    const csv = '\uFEFF' + rows.map((row) => row.map((cell) => {
      const value = String(cell ?? '').replace(/"/g, '""');
      return /[;,"\n]/.test(value) ? `"${value}"` : value;
    }).join(';')).join('\r\n');
    downloadBlob(csv, `FinTrack-Laporan-${report.month.replace('-', '')}.csv`, 'text/csv;charset=utf-8;');
  }

  function downloadBlob(content, filename, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function appendSheet(XLSXLib, workbook, rows, name) {
    const sheet = XLSXLib.utils.aoa_to_sheet(rows);
    sheet['!cols'] = rows[0].map((_, index) => ({ wch: Math.min(42, Math.max(14, ...rows.map((row) => String(row[index] ?? '').length + 2))) }));
    XLSXLib.utils.book_append_sheet(workbook, sheet, name);
  }

  function exportPdf() {
    if (!currentReport) return;
    if (!window.jspdf?.jsPDF || !window.jspdf.jsPDF.API?.autoTable) {
      toast('Library PDF belum termuat. Gunakan dialog cetak browser lalu pilih Simpan sebagai PDF.');
      window.print();
      return;
    }
    const report = currentReport;
    const JsPDF = window.jspdf.jsPDF;
    const doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text('FinTrack - Laporan Keuangan', 14, 18);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(`Periode: ${monthLabel(report.month)} | Rekening: ${report.walletName || 'Semua rekening'}`, 14, 25);
    doc.setFontSize(11);
    doc.text(`Pemasukan: ${rupiah(report.income)}`, 14, 36);
    doc.text(`Pengeluaran: ${rupiah(report.expense)}`, 14, 43);
    doc.text(`Selisih bersih: ${rupiah(report.net)}`, 14, 50);
    doc.setFontSize(8);
    doc.text('Catatan: Transfer antar-rekening tidak dihitung sebagai pemasukan/pengeluaran.', 14, 57);

    const categoryTable = report.categories.map((item) => [item.category, String(item.count), rupiah(item.total), `${number(item.percentage)}%`]);
    doc.autoTable({
      startY: 64,
      head: [['Kategori pengeluaran', 'Transaksi', 'Total', 'Persentase']],
      body: categoryTable.length ? categoryTable : [['Belum ada data', '-', rupiah(0), '0%']],
      theme: 'grid', styles: { fontSize: 8, cellPadding: 2.5 }, headStyles: { fillColor: [91, 84, 190] }
    });
    const budgetTable = report.budgets.map((item) => [item.category, rupiah(item.limit), rupiah(item.spent), rupiah(item.remaining)]);
    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 7,
      head: [['Realisasi anggaran', 'Batas', 'Terpakai', 'Sisa / Lebih']],
      body: budgetTable.length ? budgetTable : [['Belum ada anggaran', '-', '-', '-']],
      theme: 'grid', styles: { fontSize: 7.5, cellPadding: 2.2 }, headStyles: { fillColor: [91, 84, 190] }
    });
    const transactionRows = report.transactions.map((item) => [item.date, item.name || '', item.type === 'income' ? 'Pemasukan' : 'Pengeluaran', item.category || 'Lainnya', item.wallet || '', rupiah(item.amount)]);
    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 7,
      head: [['Tanggal', 'Deskripsi', 'Jenis', 'Kategori', 'Rekening', 'Nominal']],
      body: transactionRows.length ? transactionRows : [['-', 'Belum ada transaksi', '-', '-', '-', '-']],
      theme: 'grid', styles: { fontSize: 7, cellPadding: 2, overflow: 'linebreak' }, headStyles: { fillColor: [91, 84, 190] },
      columnStyles: { 1: { cellWidth: 48 }, 5: { halign: 'right' } }
    });
    const pageCount = doc.internal.getNumberOfPages();
    for (let page = 1; page <= pageCount; page += 1) {
      doc.setPage(page);
      doc.setFontSize(8);
      doc.setTextColor(130);
      doc.text(`FinTrack - Halaman ${page} dari ${pageCount}`, 14, 288);
    }
    doc.save(`FinTrack-Laporan-${report.month.replace('-', '')}.pdf`);
    toast('Laporan PDF berhasil diunduh.');
  }
})();
