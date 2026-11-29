/* FinTrack — Settings (interactive frontend prototype)
 * Profile, custom categories and notification preferences are stored locally.
 * Password management is intentionally deferred until ASP.NET Core Identity exists.
 */
(() => {
  'use strict';

  const KEYS = {
    profile: 'fintrack-profile-v1',
    photo: 'fintrack-profile-photo-v1',
    categories: 'fintrack-categories-v1',
    notifications: 'fintrack-notification-settings-v1',
    transactions: 'fintrack-transactions-v1',
    budgets: 'fintrack-budgets-v1',
    bills: 'fintrack-bills-v1',
    preferences: 'fintrack-preferences-v1'
  };

  const DEFAULT_PROFILE = {
    name: 'Aditya Rizky',
    email: 'aditya@example.com',
    phone: '0812 0000 1234',
    currency: 'IDR'
  };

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
    { id: 'cat-expense-other', name: 'Lainnya', type: 'expense', icon: 'bi-three-dots', isDefault: true },
    { id: 'cat-bill-household', name: 'Rumah tangga', type: 'bill', icon: 'bi-house', isDefault: true },
    { id: 'cat-bill-utilities', name: 'Utilitas', type: 'bill', icon: 'bi-lightning', isDefault: true },
    { id: 'cat-bill-internet', name: 'Internet & komunikasi', type: 'bill', icon: 'bi-wifi', isDefault: true },
    { id: 'cat-bill-entertainment', name: 'Hiburan', type: 'bill', icon: 'bi-play-circle', isDefault: true },
    { id: 'cat-bill-education', name: 'Pendidikan', type: 'bill', icon: 'bi-mortarboard', isDefault: true },
    { id: 'cat-bill-health', name: 'Kesehatan', type: 'bill', icon: 'bi-heart-pulse', isDefault: true },
    { id: 'cat-bill-finance', name: 'Keuangan', type: 'bill', icon: 'bi-bank', isDefault: true },
    { id: 'cat-bill-other', name: 'Lainnya', type: 'bill', icon: 'bi-three-dots', isDefault: true }
  ];

  const DEFAULT_NOTIFICATIONS = {
    billReminders: true,
    budgetAlerts: true,
    monthlySummary: false
  };

  const DEFAULT_PREFERENCES = { numberFormat: 'space', reduceMotion: false };

  const $ = (id) => document.getElementById(id);
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const makeId = () => `category-${window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;

  let profile = null;
  let savedProfile = null;
  let savedPhotoDataUrl = '';
  let categories = [];
  let notifications = null;
  let preferences = null;
  let editingCategoryId = null;
  let categoryModal = null;
  let pendingPhotoDataUrl = null;

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    if (!$('profileForm')) return;

    profile = loadObject(KEYS.profile, DEFAULT_PROFILE);
    categories = loadCategories();
    notifications = loadObject(KEYS.notifications, DEFAULT_NOTIFICATIONS);
    preferences = loadObject(KEYS.preferences, DEFAULT_PREFERENCES);
    savedProfile = { ...profile };
    try { savedPhotoDataUrl = localStorage.getItem(KEYS.photo) || ''; } catch { savedPhotoDataUrl = ''; }
    pendingPhotoDataUrl = savedPhotoDataUrl;

    categoryModal = window.bootstrap?.Modal && $('categoryModal')
      ? bootstrap.Modal.getOrCreateInstance($('categoryModal')) : null;

    hydrateProfileForm();
    renderProfilePhoto();
    updateProfileDirtyState();
    renderCategories();
    hydrateNotificationControls();
    hydratePreferenceControls();
    bindPreferenceEvents();
    bindProfileEvents();
    bindCategoryEvents();
    bindNotificationEvents();
    bindPhotoEvents();
    bindSecurityEvents();
    showLocalFileWarning();
  }

  function loadObject(key, fallback) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || 'null');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? { ...fallback, ...parsed } : { ...fallback };
    } catch (error) {
      console.warn(`FinTrack: ${key} tidak dapat dibaca.`, error);
      return { ...fallback };
    }
  }

  function loadCategories() {
    try {
      const raw = localStorage.getItem(KEYS.categories);
      if (raw === null) {
        localStorage.setItem(KEYS.categories, JSON.stringify(DEFAULT_CATEGORIES));
        return DEFAULT_CATEGORIES.map((item) => ({ ...item }));
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('Format kategori tidak valid.');
      return parsed.filter((item) => item && typeof item.id === 'string' && typeof item.name === 'string' &&
        ['income', 'expense', 'bill'].includes(item.type) && item.name.trim());
    } catch (error) {
      console.error('FinTrack: kategori gagal dimuat.', error);
      notify('Data kategori tidak dapat dibaca. Kategori bawaan digunakan sementara.');
      return DEFAULT_CATEGORIES.map((item) => ({ ...item }));
    }
  }

  function persist(key, value, successMessage) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      if (successMessage) notify(successMessage);
      return true;
    } catch (error) {
      console.error(`FinTrack: gagal menyimpan ${key}.`, error);
      notify('Penyimpanan browser penuh atau tidak tersedia. Perubahan belum disimpan.');
      return false;
    }
  }

  function hydrateProfileForm() {
    $('profileName').value = profile.name || '';
    $('profileEmail').value = profile.email || '';
    $('profilePhone').value = profile.phone || '';
    updateProfileDirtyState();
  }

  function getProfileDraft() {
    return {
      ...profile,
      name: $('profileName')?.value.trim() || '',
      email: $('profileEmail')?.value.trim() || '',
      phone: $('profilePhone')?.value.trim() || '',
      currency: 'IDR'
    };
  }

  function isProfileDirty() {
    const draft = getProfileDraft();
    return draft.name !== (savedProfile?.name || '') ||
      draft.email !== (savedProfile?.email || '') ||
      draft.phone !== (savedProfile?.phone || '') ||
      pendingPhotoDataUrl !== savedPhotoDataUrl;
  }

  function updateProfileDirtyState() {
    const dirty = isProfileDirty();
    const status = $('profileChangeState');
    const saveButton = $('saveProfileChangesButton');
    const cancelButton = $('discardProfileChangesButton');
    if (status) {
      status.textContent = dirty
        ? 'Ada perubahan profil yang belum disimpan.'
        : 'Semua perubahan profil sudah tersimpan.';
      status.classList.toggle('is-dirty', dirty);
      status.classList.toggle('is-saved', !dirty);
    }
    if (saveButton) saveButton.disabled = !dirty;
    if (cancelButton) cancelButton.disabled = !dirty;
    const photoStatus = $('profilePhotoStatus');
    if (photoStatus) {
      photoStatus.textContent = pendingPhotoDataUrl !== savedPhotoDataUrl
        ? (pendingPhotoDataUrl ? 'Foto baru masih berupa pratinjau. Tekan Simpan perubahan untuk menerapkannya.' : 'Penghapusan foto belum disimpan. Tekan Simpan perubahan untuk menerapkannya.')
        : (savedPhotoDataUrl ? 'Foto profil saat ini sudah tersimpan.' : 'Belum ada foto profil tersimpan.');
    }
  }

  function persistProfileAndPhoto(nextProfile, nextPhoto) {
    let previousProfile = null;
    let previousPhoto = null;
    try {
      previousProfile = localStorage.getItem(KEYS.profile);
      previousPhoto = localStorage.getItem(KEYS.photo);
      localStorage.setItem(KEYS.profile, JSON.stringify(nextProfile));
      if (nextPhoto) localStorage.setItem(KEYS.photo, nextPhoto);
      else localStorage.removeItem(KEYS.photo);
      return true;
    } catch (error) {
      console.error('FinTrack: profil/foto gagal disimpan.', error);
      try {
        if (previousProfile === null) localStorage.removeItem(KEYS.profile);
        else localStorage.setItem(KEYS.profile, previousProfile);
        if (previousPhoto === null) localStorage.removeItem(KEYS.photo);
        else localStorage.setItem(KEYS.photo, previousPhoto);
      } catch (rollbackError) {
        console.error('FinTrack: pemulihan data profil gagal.', rollbackError);
      }
      notify('Profil belum tersimpan. Penyimpanan browser penuh atau tidak tersedia; perubahan sebelumnya dipulihkan.');
      return false;
    }
  }

  function bindProfileEvents() {
    $('profileForm').addEventListener('input', () => {
      renderProfilePhoto();
      updateProfileDirtyState();
    });
    $('profileForm').addEventListener('submit', (event) => {
      event.preventDefault();
      const draft = getProfileDraft();
      if (draft.name.length < 2) return notify('Nama lengkap minimal 2 karakter.');
      if (draft.name.length > 80) return notify('Nama lengkap maksimal 80 karakter.');
      if (!draft.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email)) return notify('Masukkan alamat email yang valid.');
      if (draft.phone && !/^[0-9+() .-]{8,20}$/.test(draft.phone)) return notify('Format nomor telepon belum valid.');
      if (!isProfileDirty()) return notify('Tidak ada perubahan profil untuk disimpan.');

      const next = { ...draft, updatedAt: new Date().toISOString() };
      if (!persistProfileAndPhoto(next, pendingPhotoDataUrl)) return;
      profile = { ...next };
      savedProfile = { ...next };
      savedPhotoDataUrl = pendingPhotoDataUrl;
      renderProfilePhoto();
      updateProfileDirtyState();
      window.dispatchEvent(new CustomEvent('fintrack:profile-updated', { detail: profile }));
      window.dispatchEvent(new CustomEvent('fintrack:profile-photo-updated'));
      notify('Profil dan foto berhasil disimpan. Header FinTrack sudah diperbarui.');
    });

    $('discardProfileChangesButton')?.addEventListener('click', () => {
      profile = { ...savedProfile };
      pendingPhotoDataUrl = savedPhotoDataUrl;
      hydrateProfileForm();
      renderProfilePhoto();
      updateProfileDirtyState();
      notify('Perubahan yang belum disimpan sudah dibatalkan.');
    });
  }

  function bindPhotoEvents() {
    $('profilePhotoInput')?.addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        event.target.value = '';
        return notify('Pilih file gambar untuk foto profil.');
      }
      if (file.size > 2 * 1024 * 1024) {
        event.target.value = '';
        return notify('Ukuran foto maksimal 2 MB.');
      }
      try {
        const dataUrl = await compressPhoto(file);
        pendingPhotoDataUrl = dataUrl;
        renderProfilePhoto();
        updateProfileDirtyState();
        notify('Foto berhasil dipratinjau. Foto di header baru berubah setelah Simpan perubahan ditekan.');
      } catch (error) {
        console.error('FinTrack: foto gagal diproses.', error);
        notify('Foto tidak dapat diproses. Coba gambar lain dengan ukuran lebih kecil.');
      } finally {
        event.target.value = '';
      }
    });
    $('profilePhotoButton')?.addEventListener('click', () => $('profilePhotoInput')?.click());
    $('profilePhotoChoose')?.addEventListener('click', () => $('profilePhotoInput')?.click());
    $('removeProfilePhotoButton')?.addEventListener('click', () => {
      if (!pendingPhotoDataUrl) return notify('Tidak ada foto pratinjau untuk dihapus.');
      pendingPhotoDataUrl = '';
      renderProfilePhoto();
      updateProfileDirtyState();
      notify('Penghapusan foto masih berupa perubahan sementara. Tekan Simpan perubahan untuk menerapkannya.');
    });
  }

  async function compressPhoto(file) {
    const bitmap = await createImageBitmap(file);
    const maxSide = 512;
    const ratio = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * ratio));
    const height = Math.max(1, Math.round(bitmap.height * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas tidak tersedia.');
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    return canvas.toDataURL('image/jpeg', 0.84);
  }

  function renderProfilePhoto() {
    const avatar = $('profileLargeAvatar');
    if (!avatar) return;
    const initials = getInitials($('profileName')?.value || profile?.name || DEFAULT_PROFILE.name);
    let image = avatar.querySelector('img');
    if (pendingPhotoDataUrl) {
      if (!image) {
        image = document.createElement('img');
        image.alt = 'Foto profil';
        avatar.prepend(image);
      }
      image.src = pendingPhotoDataUrl;
      avatar.classList.add('has-profile-photo');
    } else {
      image?.remove();
      avatar.classList.remove('has-profile-photo');
      avatar.dataset.initials = initials;
    }
    const textNode = [...avatar.childNodes].find((node) => node.nodeType === Node.TEXT_NODE);
    if (textNode) textNode.textContent = pendingPhotoDataUrl ? '' : initials;
    else if (!pendingPhotoDataUrl) avatar.insertBefore(document.createTextNode(initials), avatar.firstChild);
    const removeButton = $('removeProfilePhotoButton');
    if (removeButton) removeButton.disabled = !pendingPhotoDataUrl;
  }

  function bindCategoryEvents() {
    $('addCategoryButton')?.addEventListener('click', () => openCategoryForm());
    $('categoryForm')?.addEventListener('submit', saveCategory);
    $('categorySettingsList')?.addEventListener('click', handleCategoryAction);
    $('categoryType')?.addEventListener('change', updateCategoryTypeHint);
    $('categoryModal')?.addEventListener('hidden.bs.modal', resetCategoryForm);
    bindFallbackModalEvents($('categoryModal'));
    bindFallbackModalEvents($('securityInfoModal'));
  }

  function openCategoryForm(category = null) {
    editingCategoryId = category?.id || null;
    const form = $('categoryForm');
    form.reset();
    $('categoryModalTitle').textContent = category ? (category.isDefault ? 'Ubah nama kategori bawaan' : 'Edit kategori') : 'Tambah kategori';
    $('categoryName').value = category?.name || '';
    $('categoryType').value = category?.type || 'expense';
    $('categoryType').disabled = Boolean(category && getCategoryUsage(category) > 0);
    $('categoryTypeHint').textContent = category?.isDefault
      ? (getCategoryUsage(category) > 0 ? 'Nama kategori bawaan boleh diubah. Jenisnya terkunci karena kategori sudah digunakan; kategori bawaan tidak dapat dihapus.' : 'Nama dan jenis kategori bawaan boleh diubah. Kategori bawaan tidak dapat dihapus.')
      : category && getCategoryUsage(category) > 0
        ? 'Jenis kategori tidak dapat diubah karena kategori ini sudah digunakan.'
        : 'Kategori akan tersedia pada menu sesuai jenis yang dipilih.';
    showModal($('categoryModal'));
    $('categoryName')?.focus();
  }

  function saveCategory(event) {
    event.preventDefault();
    const name = $('categoryName').value.trim().replace(/\s+/g, ' ');
    const type = $('categoryType').value;
    if (name.length < 2 || name.length > 40) return notify('Nama kategori harus terdiri dari 2–40 karakter.');
    if (!['income', 'expense', 'bill'].includes(type)) return notify('Pilih jenis kategori yang valid.');

    const duplicate = categories.find((item) => item.type === type && item.name.toLocaleLowerCase('id-ID') === name.toLocaleLowerCase('id-ID') && item.id !== editingCategoryId);
    if (duplicate) return notify('Kategori dengan nama tersebut sudah ada pada jenis yang sama.');

    const oldCategory = categories.find((item) => item.id === editingCategoryId);
    let next;
    if (oldCategory) {
      const changedType = oldCategory.type !== type;
      if (changedType && getCategoryUsage(oldCategory) > 0) return notify('Jenis kategori tidak dapat diubah selama masih digunakan.');
      next = categories.map((item) => item.id === editingCategoryId
        ? { ...item, name, type, icon: item.icon || 'bi-tag', updatedAt: new Date().toISOString() }
        : item);
      if (oldCategory.name !== name && oldCategory.type === type) {
        if (!renameCategoryReferences(oldCategory, name)) return;
      }
    } else {
      next = [...categories, { id: makeId(), name, type, icon: 'bi-tag', isDefault: false, createdAt: new Date().toISOString() }];
    }

    if (!persist(KEYS.categories, next)) return;
    categories = next;
    renderCategories();
    closeCategoryModal();
    notify(oldCategory ? 'Kategori berhasil diperbarui.' : 'Kategori baru berhasil ditambahkan.');
  }

  function renameCategoryReferences(category, newName) {
    const key = category.type === 'income' || category.type === 'expense' ? KEYS.transactions
      : category.type === 'bill' ? KEYS.bills : null;
    const updates = [];
    try {
      if (key && localStorage.getItem(key) !== null) {
        const rows = JSON.parse(localStorage.getItem(key));
        if (Array.isArray(rows)) {
          const changed = rows.map((row) => {
            const relevantType = category.type === 'bill' || row.type === category.type;
            return relevantType && row.category === category.name ? { ...row, category: newName } : row;
          });
          updates.push([key, changed]);
        }
      }
      if (category.type === 'expense' && localStorage.getItem(KEYS.budgets) !== null) {
        const rows = JSON.parse(localStorage.getItem(KEYS.budgets));
        if (Array.isArray(rows)) updates.push([KEYS.budgets, rows.map((row) => row.category === category.name ? { ...row, category: newName } : row)]);
      }
      const previous = updates.map(([storageKey]) => [storageKey, localStorage.getItem(storageKey)]);
      try {
        updates.forEach(([storageKey, rows]) => localStorage.setItem(storageKey, JSON.stringify(rows)));
        return true;
      } catch (error) {
        previous.forEach(([storageKey, raw]) => raw === null ? localStorage.removeItem(storageKey) : localStorage.setItem(storageKey, raw));
        notify('Perubahan nama kategori gagal disimpan. Data sebelumnya dipulihkan.');
        return false;
      }
    } catch (error) {
      console.error('FinTrack: referensi kategori tidak dapat diperbarui.', error);
      notify('Kategori belum dapat diubah karena data terkait tidak dapat dibaca.');
      return false;
    }
  }

  function handleCategoryAction(event) {
    const button = event.target.closest('[data-category-action]');
    if (!button) return;
    const category = categories.find((item) => item.id === button.dataset.id);
    if (!category) return;
    if (button.dataset.categoryAction === 'edit') return openCategoryForm(category);
    if (button.dataset.categoryAction === 'delete') deleteCategory(category);
  }

  function deleteCategory(category) {
    if (category.isDefault) return notify('Kategori bawaan tidak dapat dihapus.');
    const usage = getCategoryUsage(category);
    if (usage > 0) {
      return notify(`Kategori ${category.name} masih digunakan oleh ${usage} data. Ubah atau hapus data terkait terlebih dahulu.`);
    }
    if (!window.confirm(`Hapus kategori ${category.name}?\n\nKategori ini tidak sedang digunakan oleh transaksi, anggaran, atau tagihan.`)) return;
    const next = categories.filter((item) => item.id !== category.id);
    if (!hasAtLeastOnePerType(next)) return notify('Setiap jenis harus memiliki minimal satu kategori.');
    if (!persist(KEYS.categories, next)) return;
    categories = next;
    renderCategories();
    notify(`Kategori ${category.name} berhasil dihapus.`);
  }

  function getCategoryUsage(category) {
    let count = 0;
    const readRows = (key) => {
      try {
        const rows = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(rows) ? rows : [];
      } catch { return []; }
    };
    if (category.type === 'income' || category.type === 'expense') {
      count += readRows(KEYS.transactions).filter((row) => row.type === category.type && row.category === category.name).length;
    }
    if (category.type === 'expense') count += readRows(KEYS.budgets).filter((row) => row.category === category.name).length;
    if (category.type === 'bill') count += readRows(KEYS.bills).filter((row) => row.category === category.name).length;
    return count;
  }

  function hasAtLeastOnePerType(items) {
    return ['income', 'expense', 'bill'].every((type) => items.some((item) => item.type === type));
  }

  function renderCategories() {
    const container = $('categorySettingsList');
    if (!container) return;
    const groups = [
      { type: 'income', label: 'Pemasukan', badge: 'success' },
      { type: 'expense', label: 'Pengeluaran', badge: 'neutral' },
      { type: 'bill', label: 'Tagihan', badge: 'warning' }
    ];
    container.innerHTML = groups.map((group) => {
      const items = categories.filter((item) => item.type === group.type).sort((a, b) => a.name.localeCompare(b.name, 'id'));
      return `<section class="category-settings-group"><div class="category-settings-heading"><strong>${group.label}</strong><span>${items.length} kategori</span></div>${items.map((item) => {
        const usage = getCategoryUsage(item);
        const protectedCategory = Boolean(item.isDefault);
        const badgeText = protectedCategory ? 'Bawaan' : usage ? `${usage} digunakan` : 'Kategori saya';
        const disabled = protectedCategory || usage > 0;
        return `<div class="category-settings-item"><span class="budget-icon ${group.type === 'income' ? 'salary' : group.type === 'bill' ? 'gold' : 'food'}"><i class="bi ${escapeHtml(item.icon || 'bi-tag')}"></i></span><strong>${escapeHtml(item.name)}</strong><span class="badge-soft ${group.badge}">${badgeText}</span><div class="category-settings-actions"><button type="button" class="icon-btn" data-category-action="edit" data-id="${escapeHtml(item.id)}" aria-label="Ubah ${escapeHtml(item.name)}" title="${protectedCategory ? 'Ubah nama kategori bawaan' : 'Edit kategori'}"><i class="bi bi-pencil"></i></button><button type="button" class="icon-btn category-delete-btn" data-category-action="delete" data-id="${escapeHtml(item.id)}" aria-label="Hapus ${escapeHtml(item.name)}" title="${protectedCategory ? 'Kategori bawaan tidak dapat dihapus' : usage ? 'Kategori masih digunakan' : 'Hapus kategori'}" ${disabled ? 'disabled' : ''}><i class="bi bi-trash3"></i></button></div></div>`;
      }).join('') || '<p class="category-empty">Belum ada kategori pada bagian ini.</p>'}</section>`;
    }).join('');
  }

  function updateCategoryTypeHint() {
    $('categoryTypeHint').textContent = 'Kategori akan tersedia pada menu sesuai jenis yang dipilih.';
  }

  function resetCategoryForm() {
    editingCategoryId = null;
    $('categoryForm')?.reset();
    if ($('categoryType')) $('categoryType').disabled = false;
    if ($('categoryModalTitle')) $('categoryModalTitle').textContent = 'Tambah kategori';
  }

  function closeCategoryModal() {
    hideModal($('categoryModal'));
    resetCategoryForm();
  }

  function hydratePreferenceControls() {
    if ($('numberFormatSelect')) $('numberFormatSelect').value = preferences.numberFormat || 'space';
    if ($('reduceMotionToggle')) $('reduceMotionToggle').checked = Boolean(preferences.reduceMotion);
    updateNumberFormatPreview();
    window.FinTrack?.applyPreferences(preferences);
  }

  function bindPreferenceEvents() {
    $('numberFormatSelect')?.addEventListener('change', () => {
      const next = { ...preferences, numberFormat: $('numberFormatSelect').value };
      if (!['space', 'compact', 'suffix'].includes(next.numberFormat)) return notify('Format nominal tidak valid.');
      if (!persist(KEYS.preferences, next)) return hydratePreferenceControls();
      preferences = next;
      updateNumberFormatPreview();
      window.FinTrack?.applyPreferences(preferences);
      window.dispatchEvent(new CustomEvent('fintrack:preferences-updated', { detail: preferences }));
      notify('Format nominal disimpan. Buka ulang halaman lain untuk menerapkan format terbaru.');
    });
    $('reduceMotionToggle')?.addEventListener('change', () => {
      const next = { ...preferences, reduceMotion: $('reduceMotionToggle').checked };
      if (!persist(KEYS.preferences, next)) return hydratePreferenceControls();
      preferences = next;
      window.FinTrack?.applyPreferences(preferences);
      window.dispatchEvent(new CustomEvent('fintrack:preferences-updated', { detail: preferences }));
      notify(next.reduceMotion ? 'Animasi antarmuka dikurangi.' : 'Animasi antarmuka diaktifkan kembali.');
    });
  }

  function updateNumberFormatPreview() {
    const preview = $('numberFormatPreview');
    if (!preview) return;
    const sample = 1000000;
    const formatted = window.FinTrack?.formatCurrency(sample) || `Rp ${new Intl.NumberFormat('id-ID').format(sample)}`;
    preview.textContent = formatted;
  }

  function bindFallbackModalEvents(element) {
    if (!element || element.dataset.fallbackEventsBound === 'true') return;
    element.dataset.fallbackEventsBound = 'true';
    element.addEventListener('click', (event) => {
      if (event.target === element) hideModal(element);
      const dismiss = event.target.closest('[data-bs-dismiss="modal"]');
      if (dismiss && !window.bootstrap?.Modal) {
        event.preventDefault();
        hideModal(element);
      }
    });
  }

  function showModal(element) {
    if (!element) return;
    if (window.bootstrap?.Modal) {
      window.bootstrap.Modal.getOrCreateInstance(element).show();
      return;
    }
    element.style.display = 'block';
    element.classList.add('show');
    element.removeAttribute('aria-hidden');
    element.setAttribute('aria-modal', 'true');
    document.body.classList.add('modal-open');
    if (!document.querySelector('.modal-backdrop[data-fintrack-modal-backdrop]')) {
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop fade show';
      backdrop.dataset.fintrackModalBackdrop = 'true';
      backdrop.addEventListener('click', () => hideModal(element));
      document.body.append(backdrop);
    }
    element.dispatchEvent(new CustomEvent('shown.bs.modal'));
  }

  function hideModal(element) {
    if (!element) return;
    if (window.bootstrap?.Modal) {
      window.bootstrap.Modal.getOrCreateInstance(element).hide();
      return;
    }
    element.classList.remove('show');
    element.style.display = 'none';
    element.setAttribute('aria-hidden', 'true');
    element.removeAttribute('aria-modal');
    document.body.classList.remove('modal-open');
    document.querySelectorAll('.modal-backdrop[data-fintrack-modal-backdrop]').forEach((backdrop) => backdrop.remove());
    element.dispatchEvent(new Event('hidden.bs.modal'));
  }

  function bindSecurityEvents() {
    const button = $('changePasswordButton');
    const modalElement = $('securityInfoModal');
    if (!button) return;
    button.addEventListener('click', () => {
      if (modalElement) showModal(modalElement);
      else notify('Penggantian kata sandi memerlukan autentikasi backend ASP.NET Core Identity.');
    });
  }

  function showLocalFileWarning() {
    const warning = $('localFileWarning');
    if (warning && window.location.protocol === 'file:') warning.classList.remove('d-none');
  }

  function hydrateNotificationControls() {
    const mappings = {
      notificationBills: 'billReminders',
      notificationBudgets: 'budgetAlerts',
      notificationMonthly: 'monthlySummary'
    };
    Object.entries(mappings).forEach(([id, key]) => { if ($(id)) $(id).checked = Boolean(notifications[key]); });
  }

  function bindNotificationEvents() {
    $('testNotificationsButton')?.addEventListener('click', testNotifications);
    ['notificationBills', 'notificationBudgets', 'notificationMonthly'].forEach((id) => {
      $(id)?.addEventListener('change', () => {
        const next = {
          ...notifications,
          billReminders: $('notificationBills')?.checked ?? true,
          budgetAlerts: $('notificationBudgets')?.checked ?? true,
          monthlySummary: $('notificationMonthly')?.checked ?? false
        };
        if (persist(KEYS.notifications, next)) {
          notifications = next;
          notify('Preferensi notifikasi berhasil disimpan.');
        } else hydrateNotificationControls();
      });
    });
  }

  async function testNotifications() {
    const active = [];
    if (notifications.billReminders) active.push('pengingat tagihan');
    if (notifications.budgetAlerts) active.push('peringatan anggaran');
    if (notifications.monthlySummary) active.push('ringkasan bulanan');
    if (!active.length) return notify('Semua jenis notifikasi sedang dimatikan. Aktifkan minimal satu preferensi terlebih dahulu.');

    const body = `Preferensi aktif: ${active.join(', ')}.`;
    if (!('Notification' in window)) return notify(`Uji notifikasi: ${body}`);
    try {
      let permission = Notification.permission;
      if (permission === 'default') permission = await Notification.requestPermission();
      if (permission === 'granted') {
        new Notification('FinTrack — Uji notifikasi', { body, icon: 'assets/img/fintrack-icon.png' });
        notify('Notifikasi percobaan dikirim.');
      } else {
        notify(`Notifikasi browser belum diizinkan. Preferensi tetap tersimpan. ${body}`);
      }
    } catch (error) {
      console.warn('FinTrack: notifikasi browser tidak tersedia.', error);
      notify(`Uji notifikasi lokal: ${body}`);
    }
  }

  function getInitials(name) {
    return String(name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('') || 'FT';
  }

  function notify(message) {
    if (typeof window.showToast === 'function') window.showToast(message);
    else if (window.bootstrap?.Toast && $('appToast')) {
      $('toastMessage').textContent = message;
      bootstrap.Toast.getOrCreateInstance($('appToast'), { delay: 3200 }).show();
    } else window.alert(message);
  }
})();
