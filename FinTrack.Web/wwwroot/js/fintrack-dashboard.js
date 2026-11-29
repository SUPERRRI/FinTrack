(() => {
    'use strict';
    const dataElement = document.getElementById('dashboardChartData');
    if (!dataElement) return;
    let dashboardData = { cashflow: [], categories: [] };
    try { dashboardData = JSON.parse(dataElement.textContent || '{}'); }
    catch (error) { console.error('Data grafik Dashboard tidak dapat dibaca.', error); }

    const formatAxis = (value) => {
        const amount = Number(value) || 0;
        if (Math.abs(amount) >= 1_000_000_000) return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(amount / 1_000_000_000)} M`;
        if (Math.abs(amount) >= 1_000_000) return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(amount / 1_000_000)} jt`;
        if (Math.abs(amount) >= 1_000) return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(amount / 1_000)} rb`;
        return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(amount);
    };

    const cashflowSelect = document.getElementById('cashflowPeriod');
    cashflowSelect?.addEventListener('change', () => renderCashflow(Number(cashflowSelect.value) === 12 ? 12 : 7));
    renderCashflow(7);
    renderExpenseDonut();
    renderTodayLabel();

    function renderTodayLabel() {
        const label = document.getElementById('todayLabel');
        if (label) label.textContent = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
    }
    function renderCashflow(monthCount) {
        const points = (dashboardData.cashflow || []).slice(-monthCount);
        const svg = document.getElementById('cashflowSvg');
        const yHost = document.getElementById('cashflowYAxisLabels');
        const xHost = document.getElementById('cashflowMonthLabels');
        if (!svg || !yHost || !xHost) return;
        const incomes = points.map(point => Number(point.income) || 0);
        const expenses = points.map(point => Number(point.expense) || 0);
        const axisMax = niceAxisMax(Math.max(1, ...incomes, ...expenses));
        yHost.innerHTML = [1, .75, .5, .25, 0].map(fraction => `<span>${escapeHtml(formatAxis(axisMax * fraction))}</span>`).join('');
        xHost.innerHTML = points.map(point => `<span>${escapeHtml(point.monthLabel || '')}</span>`).join('');
        const incomePoints = chartPoints(incomes, axisMax, points.length);
        const expensePoints = chartPoints(expenses, axisMax, points.length);
        const baseline = 206;
        svg.innerHTML = `
            <defs>
              <linearGradient id="incomeFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#6c63f5" stop-opacity=".20"/><stop offset="1" stop-color="#6c63f5" stop-opacity="0"/></linearGradient>
              <linearGradient id="expenseFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#20b99a" stop-opacity=".16"/><stop offset="1" stop-color="#20b99a" stop-opacity="0"/></linearGradient>
            </defs>
            <path d="${areaPath(incomePoints, baseline)}" fill="url(#incomeFill)"/>
            <path d="${pathForPoints(incomePoints)}" fill="none" stroke="#6c63f5" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="${areaPath(expensePoints, baseline)}" fill="url(#expenseFill)"/>
            <path d="${pathForPoints(expensePoints)}" fill="none" stroke="#20b99a" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
            ${incomePoints.map(point => `<circle cx="${point.x}" cy="${point.y}" r="3.3" fill="#6c63f5" stroke="var(--surface)" stroke-width="1.5"/>`).join('')}
            ${expensePoints.map(point => `<circle cx="${point.x}" cy="${point.y}" r="3.3" fill="#20b99a" stroke="var(--surface)" stroke-width="1.5"/>`).join('')}`;
        svg.setAttribute('aria-label', `Grafik pemasukan dan pengeluaran ${monthCount} bulan terakhir`);
    }
    function renderExpenseDonut() {
        const chart = document.getElementById('expenseDonut');
        if (!chart) return;
        const categories = dashboardData.categories || [];
        const total = categories.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
        if (total <= 0) { chart.style.background = 'conic-gradient(var(--line) 0 100%)'; return; }
        let offset = 0;
        const segments = categories.map(item => {
            const start = offset;
            offset += (Number(item.amount) || 0) / total * 100;
            const color = /^#[0-9a-f]{6}$/i.test(item.color || '') ? item.color : '#7168ec';
            return `${color} ${start.toFixed(2)}% ${offset.toFixed(2)}%`;
        });
        chart.style.background = `conic-gradient(${segments.join(',')})`;
    }
    function chartPoints(values, axisMax, count) {
        const left = 4, right = 716, top = 16, bottom = 206;
        return values.map((value, index) => ({ x: count <= 1 ? (left + right) / 2 : left + (right - left) * index / (count - 1), y: bottom - (Number(value) || 0) / axisMax * (bottom - top) }));
    }
    function pathForPoints(points) { return points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' '); }
    function areaPath(points, baseline) {
        if (!points.length) return '';
        return `M${points[0].x.toFixed(1)} ${baseline} ${points.map(point => `L${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ')} L${points[points.length - 1].x.toFixed(1)} ${baseline} Z`;
    }
    function niceAxisMax(value) {
        if (value <= 0) return 1_000_000;
        const power = Math.pow(10, Math.floor(Math.log10(value)));
        const normalized = value / power;
        const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
        return nice * power;
    }
    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
    }
})();
