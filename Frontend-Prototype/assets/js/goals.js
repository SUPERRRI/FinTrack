/* FinTrack — Savings goals (frontend prototype)
 * Goals and contribution history are stored separately in localStorage.
 * Contributions track savings progress only; they do not change wallet balances
 * or create expense transactions. Replace this storage layer with ASP.NET Core
 * MVC + SQL Server when the backend is implemented.
 */
(() => {
  'use strict';

  const GOAL_KEY = 'fintrack-savings-goals-v1';
  const CONTRIBUTION_KEY = 'fintrack-savings-contributions-v1';
  const $ = (id) => document.getElementById(id);

  const localDate = () => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const rupiah = (value) => window.FinTrack?.formatCurrency(value) || new Intl.NumberFormat('id-ID', {
    style: 'currency', currency: 'IDR', maximumFractionDigits: 0
  }).format(Number(value) || 0);
  const shortRupiah = (value) => window.FinTrack?.formatCurrency(value) || `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Number(value) || 0)}`;
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const makeId = (prefix) => `${prefix}-${window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
  const isValidDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  };
  const formatDate = (value, options = { day: 'numeric', month: 'long', year: 'numeric' }) => {
    if (!isValidDate(value)) return value || 'Belum ditentukan';
    return new Intl.DateTimeFormat('id-ID', options).format(new Date(`${value}T00:00:00`));
  };
  const formatPercent = (value) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(Number(value) || 0);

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

  const CATEGORY_META = {
    'Gadget': { icon: 'bi-laptop', theme: 'laptop', label: 'GADGET' },
    'Perjalanan': { icon: 'bi-airplane', theme: 'travel', label: 'PERJALANAN' },
    'Dana darurat': { icon: 'bi-shield-check', theme: 'emergency', label: 'KEAMANAN' },
    'Pendidikan': { icon: 'bi-mortarboard', theme: 'education', label: 'PENDIDIKAN' },
    'Kendaraan': { icon: 'bi-car-front', theme: 'vehicle', label: 'KENDARAAN' },
    'Rumah': { icon: 'bi-house-heart', theme: 'home', label: 'RUMAH' },
    'Lainnya': { icon: 'bi-piggy-bank', theme: 'other', label: 'LAINNYA' }
  };

  let goals = [];
  let contributions = [];
  let editingGoalId = null;
  let activeHistoryGoalId = null;
  const modalInstances = new Map();

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    if (!$('goalsGrid') || !$('goalForm')) return;

    goals = loadCollection(GOAL_KEY, SEED_GOALS, (item) =>
      item && typeof item.id === 'string' && typeof item.name === 'string' &&
      Number.isFinite(Number(item.targetAmount)) && Number(item.targetAmount) > 0 &&
      isValidDate(item.targetDate) && typeof item.category === 'string'
    );
    contributions = loadCollection(CONTRIBUTION_KEY, SEED_CONTRIBUTIONS, (item) =>
      item && typeof item.id === 'string' && typeof item.goalId === 'string' &&
      Number.isFinite(Number(item.amount)) && Number(item.amount) > 0 && isValidDate(item.date)
    );

    ['goalModal', 'contributionModal', 'goalHistoryModal'].forEach((id) => {
      const element = $(id);
      if (!element) return;
      if (window.bootstrap?.Modal) {
        modalInstances.set(id, bootstrap.Modal.getOrCreateInstance(element));
        element.addEventListener('hidden.bs.modal', () => {
          if (id === 'goalModal') resetGoalForm();
          if (id === 'contributionModal') resetContributionForm();
        });
      } else {
        element.querySelectorAll('[data-bs-dismiss="modal"]').forEach((button) => {
          button.addEventListener('click', () => hideFallbackModal(element));
        });
        element.addEventListener('click', (event) => {
          if (event.target === element) hideFallbackModal(element);
        });
      }
    });

    document.querySelectorAll('[data-open-goal-modal]').forEach((button) => {
      button.addEventListener('click', () => openCreateForm());
    });
    $('goalForm').addEventListener('submit', handleGoalSubmit);
    $('contributionForm').addEventListener('submit', handleContributionSubmit);
    $('goalsGrid').addEventListener('click', handleGoalAction);
    $('goalHistoryList')?.addEventListener('click', handleHistoryAction);

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        document.querySelectorAll('.modal.show[data-goal-fallback="true"]').forEach(hideFallbackModal);
      }
    });

    render();
  }

  function loadCollection(key, seed, validator) {
    try {
      const stored = localStorage.getItem(key);
      if (stored === null) {
        localStorage.setItem(key, JSON.stringify(seed));
        return [...seed];
      }
      const parsed = JSON.parse(stored);
      if (!Array.isArray(parsed)) throw new Error(`Format ${key} tidak valid.`);
      return parsed.filter(validator);
    } catch (error) {
      console.error(`FinTrack: gagal membaca ${key}.`, error);
      notify('Data target tabungan tidak dapat dibaca. Periksa penyimpanan browser.');
      return [];
    }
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
      for (const [key] of entries) previous.push([key, localStorage.getItem(key)]);
      for (const [key, value] of entries) localStorage.setItem(key, JSON.stringify(value));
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
      console.error('FinTrack: gagal menyimpan perubahan target tabungan.', error);
      notify('Perubahan belum tersimpan. Coba lagi.');
      return false;
    }
  }

  function contributionsFor(goalId) {
    return contributions.filter((item) => item.goalId === goalId);
  }

  function getSavedAmount(goalId) {
    return contributionsFor(goalId).reduce((total, item) => total + Number(item.amount || 0), 0);
  }

  function getGoalStatus(goal, savedAmount) {
    if (savedAmount >= Number(goal.targetAmount)) return { label: 'Target tercapai', className: 'success' };
    if (goal.targetDate < localDate()) return { label: 'Lewat deadline', className: 'danger' };
    const daysLeft = Math.ceil((new Date(`${goal.targetDate}T00:00:00`) - new Date(`${localDate()}T00:00:00`)) / 86400000);
    if (daysLeft <= 30) return { label: 'Perlu fokus', className: 'warning' };
    return { label: 'On track', className: 'success' };
  }

  function render() {
    renderSummary();
    renderGoalCards();
  }

  function renderSummary() {
    const totalTarget = goals.reduce((total, goal) => total + Number(goal.targetAmount || 0), 0);
    const totalSaved = goals.reduce((total, goal) => total + getSavedAmount(goal.id), 0);
    const activeCount = goals.filter((goal) => getSavedAmount(goal.id) < Number(goal.targetAmount)).length;
    const percentage = totalTarget > 0 ? (totalSaved / totalTarget) * 100 : 0;

    $('totalGoalTarget').textContent = rupiah(totalTarget);
    $('totalGoalSaved').textContent = rupiah(totalSaved);
    $('activeGoalCount').textContent = `${activeCount} target belum tercapai`;
    $('overallGoalPercent').textContent = `${formatPercent(percentage)}% dari seluruh target`;
  }

  function renderGoalCards() {
    const container = $('goalsGrid');
    const empty = $('emptyGoals');
    if (!goals.length) {
      container.innerHTML = '';
      empty.classList.remove('d-none');
      return;
    }
    empty.classList.add('d-none');

    const ordered = [...goals].sort((a, b) => a.targetDate.localeCompare(b.targetDate) || a.name.localeCompare(b.name, 'id'));
    container.innerHTML = ordered.map((goal, index) => {
      const saved = getSavedAmount(goal.id);
      const target = Number(goal.targetAmount);
      const percentage = target > 0 ? (saved / target) * 100 : 0;
      const remaining = Math.max(target - saved, 0);
      const status = getGoalStatus(goal, saved);
      const meta = CATEGORY_META[goal.category] || CATEGORY_META.Lainnya;
      const barClass = percentage >= 100 ? 'goal-progress-complete' : meta.theme === 'travel' ? 'teal' : meta.theme === 'emergency' ? 'amber' : '';
      const contributionCount = contributionsFor(goal.id).length;
      return `<div class="col-12 col-lg-6" data-goal-card="${escapeHtml(goal.id)}">
        <article class="goal-card">
          <div class="goal-art ${meta.theme}">
            <i class="bi ${meta.icon}" aria-hidden="true"></i>
            <span class="goal-art-label">${String(index + 1).padStart(2, '0')} / ${escapeHtml(meta.label)}</span>
            <div class="goal-art-actions">
              <button class="goal-icon-action" type="button" data-goal-action="edit" data-id="${escapeHtml(goal.id)}" aria-label="Edit target ${escapeHtml(goal.name)}" title="Edit target"><i class="bi bi-pencil"></i></button>
              <button class="goal-icon-action danger" type="button" data-goal-action="delete" data-id="${escapeHtml(goal.id)}" aria-label="Hapus target ${escapeHtml(goal.name)}" title="Hapus target"><i class="bi bi-trash3"></i></button>
            </div>
          </div>
          <div class="goal-card-body">
            <div class="goal-card-title-row">
              <div><h3>${escapeHtml(goal.name)}</h3><p>Target: ${escapeHtml(formatDate(goal.targetDate))}</p></div>
              <span class="badge-soft ${status.className}">${status.label}</span>
            </div>
            <div class="goal-value-row"><strong>${rupiah(saved)}</strong><span>dari ${rupiah(target)}</span></div>
            <div class="progress fin-progress ${barClass}" role="progressbar" aria-label="Progres ${escapeHtml(goal.name)}" aria-valuenow="${Math.round(Math.min(percentage, 100))}" aria-valuemin="0" aria-valuemax="100"><div class="progress-bar" style="width:${Math.min(percentage, 100)}%"></div></div>
            <div class="goal-progress-foot"><span>${formatPercent(percentage)}% tercapai</span><strong>${remaining > 0 ? `Kurang ${rupiah(remaining)}` : 'Target tercapai'}</strong></div>
            ${goal.note ? `<p class="goal-note">${escapeHtml(goal.note)}</p>` : ''}
            <div class="goal-card-actions">
              <button class="btn btn-primary flex-grow-1" type="button" data-goal-action="contribute" data-id="${escapeHtml(goal.id)}"><i class="bi bi-plus-circle me-1"></i>Tambah tabungan</button>
              <button class="btn btn-outline-secondary" type="button" data-goal-action="history" data-id="${escapeHtml(goal.id)}" title="Lihat ${contributionCount} riwayat kontribusi"><i class="bi bi-clock-history me-1"></i><span>Riwayat</span></button>
            </div>
          </div>
        </article>
      </div>`;
    }).join('');
  }

  function openCreateForm() {
    editingGoalId = null;
    const form = $('goalForm');
    form.reset();
    form.dataset.mode = 'create';
    $('goalModalTitle').textContent = 'Buat target tabungan';
    $('goalModalDescription').textContent = 'Tentukan tujuan, nominal, dan tanggal yang ingin dicapai.';
    $('saveGoalButton').textContent = 'Simpan target';
    $('goalTargetDate').value = defaultTargetDate();
    showModal('goalModal');
    setTimeout(() => $('goalName')?.focus(), 100);
  }

  function openEditForm(goal) {
    editingGoalId = goal.id;
    const form = $('goalForm');
    form.reset();
    form.dataset.mode = 'edit';
    $('goalModalTitle').textContent = 'Edit target tabungan';
    $('goalModalDescription').textContent = 'Perbarui informasi target. Riwayat kontribusi tetap tersimpan.';
    $('saveGoalButton').textContent = 'Simpan perubahan';
    form.elements.name.value = goal.name;
    form.elements.category.value = goal.category;
    form.elements.targetAmount.value = String(goal.targetAmount);
    form.elements.targetDate.value = goal.targetDate;
    form.elements.note.value = goal.note || '';
    showModal('goalModal');
    setTimeout(() => $('goalName')?.focus(), 100);
  }

  function defaultTargetDate() {
    const now = new Date();
    now.setFullYear(now.getFullYear() + 1);
    const date = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return date.toISOString().slice(0, 10);
  }

  function handleGoalSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const category = String(data.get('category') || '').trim();
    const targetAmount = Number(data.get('targetAmount'));
    const targetDate = String(data.get('targetDate') || '');
    const note = String(data.get('note') || '').trim();

    if (name.length < 2) return notify('Nama target minimal terdiri dari 2 karakter.');
    if (!category || !CATEGORY_META[category]) return notify('Pilih kategori target yang tersedia.');
    if (!Number.isSafeInteger(targetAmount) || targetAmount <= 0) return notify('Nominal target harus berupa angka positif tanpa desimal.');
    if (!isValidDate(targetDate)) return notify('Tanggal target tidak valid.');

    const now = new Date().toISOString();
    const wasEditing = Boolean(editingGoalId);
    let nextGoals;
    if (editingGoalId) {
      const exists = goals.some((goal) => goal.id === editingGoalId);
      if (!exists) return notify('Target yang ingin diubah tidak ditemukan.');
      nextGoals = goals.map((goal) => goal.id === editingGoalId
        ? { ...goal, name, category, targetAmount, targetDate, note, updatedAt: now }
        : goal);
    } else {
      nextGoals = [...goals, { id: makeId('goal'), name, category, targetAmount, targetDate, note, createdAt: now }];
    }

    if (!persist(GOAL_KEY, nextGoals)) return;
    goals = nextGoals;
    hideModal('goalModal');
    render();
    notify(wasEditing ? 'Target tabungan berhasil diperbarui.' : 'Target tabungan berhasil dibuat.');
  }

  function openContributionForm(goal) {
    const form = $('contributionForm');
    form.reset();
    form.elements.goalId.value = goal.id;
    form.elements.amount.value = '';
    form.elements.date.value = localDate();
    $('contributionGoalName').textContent = goal.name;
    $('contributionGoalSummary').textContent = `Target ${rupiah(goal.targetAmount)} · Terkumpul ${rupiah(getSavedAmount(goal.id))}`;
    $('contributionDate').max = localDate();
    showModal('contributionModal');
    setTimeout(() => $('contributionAmount')?.focus(), 100);
  }

  function handleContributionSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const goalId = String(data.get('goalId') || '');
    const amount = Number(data.get('amount'));
    const date = String(data.get('date') || '');
    const note = String(data.get('note') || '').trim();
    const goal = goals.find((item) => item.id === goalId);

    if (!goal) return notify('Target tabungan tidak ditemukan.');
    if (!Number.isSafeInteger(amount) || amount <= 0) return notify('Nominal setoran harus berupa angka positif tanpa desimal.');
    if (!isValidDate(date) || date > localDate()) return notify('Tanggal kontribusi tidak boleh melewati hari ini.');

    const contribution = { id: makeId('contribution'), goalId, amount, date, note, createdAt: new Date().toISOString() };
    const nextContributions = [...contributions, contribution];
    if (!persist(CONTRIBUTION_KEY, nextContributions)) return;
    contributions = nextContributions;
    hideModal('contributionModal');
    render();
    notify(`Setoran ${rupiah(amount)} berhasil ditambahkan ke target “${goal.name}”.`);
  }

  function handleGoalAction(event) {
    const button = event.target.closest('[data-goal-action]');
    if (!button) return;
    const goal = goals.find((item) => item.id === button.dataset.id);
    if (!goal) return notify('Target tabungan tidak ditemukan.');

    switch (button.dataset.goalAction) {
      case 'edit': openEditForm(goal); break;
      case 'delete': deleteGoal(goal); break;
      case 'contribute': openContributionForm(goal); break;
      case 'history': openHistory(goal); break;
      default: break;
    }
  }

  function deleteGoal(goal) {
    const related = contributionsFor(goal.id);
    const saved = related.reduce((total, item) => total + Number(item.amount || 0), 0);
    const confirmed = window.confirm(
      `Hapus target “${goal.name}”?\n\n` +
      `Nominal target: ${rupiah(goal.targetAmount)}\n` +
      `Kontribusi tercatat: ${rupiah(saved)} (${related.length} setoran)\n\n` +
      'Riwayat kontribusi untuk target ini juga akan dihapus. Rekening dan transaksi tidak berubah.'
    );
    if (!confirmed) return;

    const nextGoals = goals.filter((item) => item.id !== goal.id);
    const nextContributions = contributions.filter((item) => item.goalId !== goal.id);
    if (!persistBatch([[GOAL_KEY, nextGoals], [CONTRIBUTION_KEY, nextContributions]])) return;
    goals = nextGoals;
    contributions = nextContributions;
    render();
    notify(`Target “${goal.name}” berhasil dihapus. Rekening dan transaksi tetap tersimpan.`);
  }

  function openHistory(goal) {
    activeHistoryGoalId = goal.id;
    $('goalHistoryTitle').textContent = `Riwayat: ${goal.name}`;
    $('goalHistoryDescription').textContent = `${rupiah(getSavedAmount(goal.id))} terkumpul dari target ${rupiah(goal.targetAmount)}.`;
    renderHistory(goal);
    showModal('goalHistoryModal');
  }

  function renderHistory(goal) {
    const list = $('goalHistoryList');
    const items = contributionsFor(goal.id).sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt)));
    if (!items.length) {
      list.innerHTML = `<div class="goal-history-empty"><i class="bi bi-journal-plus"></i><strong>Belum ada setoran</strong><span>Tambahkan tabungan untuk mulai membangun progres target ini.</span></div>`;
      return;
    }
    list.innerHTML = items.map((item) => `<div class="goal-history-row">
      <span class="goal-history-icon"><i class="bi bi-piggy-bank"></i></span>
      <div class="goal-history-copy"><strong>${escapeHtml(item.note || 'Setoran tabungan')}</strong><small>${escapeHtml(formatDate(item.date))}</small></div>
      <strong class="goal-history-amount">+${rupiah(item.amount)}</strong>
      <button class="goal-icon-action danger" type="button" data-contribution-delete="${escapeHtml(item.id)}" aria-label="Hapus setoran ${rupiah(item.amount)}" title="Hapus setoran"><i class="bi bi-trash3"></i></button>
    </div>`).join('');
  }

  function handleHistoryAction(event) {
    const button = event.target.closest('[data-contribution-delete]');
    if (!button || !activeHistoryGoalId) return;
    const contribution = contributions.find((item) => item.id === button.dataset.contributionDelete && item.goalId === activeHistoryGoalId);
    if (!contribution) return notify('Setoran tidak ditemukan.');
    const confirmed = window.confirm(`Hapus setoran ${rupiah(contribution.amount)} pada ${formatDate(contribution.date)}? Progres target akan dihitung ulang.`);
    if (!confirmed) return;
    const nextContributions = contributions.filter((item) => item.id !== contribution.id);
    if (!persist(CONTRIBUTION_KEY, nextContributions)) return;
    contributions = nextContributions;
    const goal = goals.find((item) => item.id === activeHistoryGoalId);
    if (goal) {
      $('goalHistoryDescription').textContent = `${rupiah(getSavedAmount(goal.id))} terkumpul dari target ${rupiah(goal.targetAmount)}.`;
      renderHistory(goal);
    }
    render();
    notify('Setoran dihapus dan progres target diperbarui.');
  }

  function showModal(id) {
    const element = $(id);
    if (!element) return;
    const instance = modalInstances.get(id);
    if (instance) {
      instance.show();
      return;
    }
    element.style.display = 'block';
    element.removeAttribute('aria-hidden');
    element.setAttribute('aria-modal', 'true');
    element.setAttribute('role', 'dialog');
    element.dataset.goalFallback = 'true';
    element.classList.add('show');
    document.body.classList.add('modal-open');
    document.body.style.overflow = 'hidden';
    if (!document.querySelector('[data-goal-modal-backdrop]')) {
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop fade show';
      backdrop.dataset.goalModalBackdrop = 'true';
      backdrop.addEventListener('click', () => hideFallbackModal(element));
      document.body.appendChild(backdrop);
    }
  }

  function hideModal(id) {
    const instance = modalInstances.get(id);
    if (instance) instance.hide();
    else hideFallbackModal($(id));
  }

  function hideFallbackModal(element) {
    if (!element) return;
    element.classList.remove('show');
    element.style.display = 'none';
    element.setAttribute('aria-hidden', 'true');
    element.removeAttribute('aria-modal');
    delete element.dataset.goalFallback;
    document.querySelectorAll('[data-goal-modal-backdrop]').forEach((backdrop) => backdrop.remove());
    if (!document.querySelector('.modal.show')) {
      document.body.classList.remove('modal-open');
      document.body.style.removeProperty('overflow');
    }
    if (element.id === 'goalModal') resetGoalForm();
    if (element.id === 'contributionModal') resetContributionForm();
  }

  function resetGoalForm() {
    editingGoalId = null;
    $('goalForm')?.reset();
  }

  function resetContributionForm() {
    $('contributionForm')?.reset();
  }

  function notify(message) {
    if (typeof window.showToast === 'function') window.showToast(message);
    else window.alert(message);
  }
})();
