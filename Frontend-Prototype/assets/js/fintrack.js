/* FinTrack global UI helpers: theme, shared profile/avatar and currency preferences. */
(() => {
  'use strict';

  const PROFILE_KEY = 'fintrack-profile-v1';
  const PHOTO_KEY = 'fintrack-profile-photo-v1';
  const THEME_KEY = 'fintrack-theme';
  const PREFERENCES_KEY = 'fintrack-preferences-v1';
  const DEFAULT_PROFILE = { name: 'Aditya Rizky', email: 'aditya@example.com', phone: '0812 0000 1234' };
  const DEFAULT_PREFERENCES = { numberFormat: 'space', reduceMotion: false };

  const safeRead = (key, fallback) => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || 'null');
      return value && typeof value === 'object' && !Array.isArray(value) ? { ...fallback, ...value } : { ...fallback };
    } catch {
      return { ...fallback };
    }
  };

  const readSavedProfile = () => safeRead(PROFILE_KEY, DEFAULT_PROFILE);
  const readSavedPreferences = () => safeRead(PREFERENCES_KEY, DEFAULT_PREFERENCES);
  const readSavedPhoto = () => {
    try { return localStorage.getItem(PHOTO_KEY) || ''; } catch { return ''; }
  };

  function profileInitials(name) {
    return String(name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2)
      .map((part) => part[0].toLocaleUpperCase('id-ID')).join('') || 'FT';
  }

  function renderAvatar(element, initials, photo) {
    if (!element) return;
    if (photo) {
      let image = element.querySelector(':scope > img[data-profile-avatar]');
      if (!image) {
        image = document.createElement('img');
        image.dataset.profileAvatar = 'true';
        image.alt = 'Foto profil';
        image.decoding = 'async';
        element.replaceChildren(image);
      }
      if (image.src !== photo) image.src = photo;
      element.classList.add('has-profile-photo');
      element.setAttribute('aria-label', 'Foto profil pengguna');
    } else {
      element.classList.remove('has-profile-photo');
      element.removeAttribute('aria-label');
      element.textContent = initials;
    }
  }

  function applyProfile(profile = readSavedProfile(), photo = readSavedPhoto()) {
    if (!profile || typeof profile !== 'object') return;
    const name = String(profile.name || DEFAULT_PROFILE.name);
    const initials = profileInitials(name);
    document.querySelectorAll('.sidebar-user .user-copy strong, .topbar-profile-copy strong')
      .forEach((element) => { element.textContent = name; });
    document.querySelectorAll('.user-avatar, .workspace-avatar')
      .forEach((element) => renderAvatar(element, initials, photo));
  }

  function applyTheme(theme, announce = false) {
    const normalized = theme === 'dark' ? 'dark' : 'light';
    document.body?.setAttribute('data-theme', normalized);
    const icon = document.querySelector('#themeToggle i');
    if (icon) icon.className = normalized === 'dark' ? 'bi bi-sun' : 'bi bi-moon-stars';
    document.querySelectorAll('[data-set-theme]').forEach((button) => {
      button.classList.toggle('active', button.dataset.setTheme === normalized);
      button.setAttribute('aria-pressed', String(button.dataset.setTheme === normalized));
    });
    if (announce) showToast(`Tema ${normalized === 'dark' ? 'gelap' : 'terang'} diaktifkan.`);
  }

  function applyPreferences(preferences = readSavedPreferences()) {
    const normalized = { ...DEFAULT_PREFERENCES, ...(preferences || {}) };
    document.body?.setAttribute('data-reduce-motion', normalized.reduceMotion ? 'true' : 'false');
    document.body?.setAttribute('data-number-format', normalized.numberFormat || 'space');
  }

  function numberPart(value) {
    return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Number(value) || 0);
  }

  function formatCurrency(value) {
    const number = numberPart(value);
    const mode = readSavedPreferences().numberFormat;
    if (mode === 'compact') return `Rp${number}`;
    if (mode === 'suffix') return `${number} IDR`;
    return `Rp ${number}`;
  }

  function formatCompactCurrency(value) {
    const amount = Number(value) || 0;
    const prefs = readSavedPreferences();
    const prefix = prefs.numberFormat === 'compact' ? 'Rp' : prefs.numberFormat === 'suffix' ? '' : 'Rp ';
    const suffix = prefs.numberFormat === 'suffix' ? ' IDR' : '';
    const compact = (number) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(number);
    if (Math.abs(amount) >= 1_000_000_000) return `${prefix}${compact(amount / 1_000_000_000)} M${suffix}`;
    if (Math.abs(amount) >= 1_000_000) return `${prefix}${compact(amount / 1_000_000)} jt${suffix}`;
    if (Math.abs(amount) >= 1_000) return `${prefix}${compact(amount / 1_000)} rb${suffix}`;
    return formatCurrency(amount);
  }

  function showToast(message) {
    const toastElement = document.getElementById('appToast');
    const text = document.getElementById('toastMessage');
    if (!toastElement || !window.bootstrap?.Toast) {
      if (message) window.alert(message);
      return;
    }
    if (text) text.textContent = message;
    window.bootstrap.Toast.getOrCreateInstance(toastElement, { delay: 3200 }).show();
  }

  function setTheme(theme) {
    const normalized = theme === 'dark' ? 'dark' : 'light';
    try { localStorage.setItem(THEME_KEY, normalized); } catch (error) { console.warn('Tema tidak dapat disimpan.', error); }
    applyTheme(normalized, true);
    window.dispatchEvent(new CustomEvent('fintrack:theme-updated', { detail: normalized }));
  }

  function updateTodayLabel() {
    const today = document.getElementById('todayLabel');
    if (today) today.textContent = new Intl.DateTimeFormat('id-ID', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    }).format(new Date());
  }

  document.addEventListener('DOMContentLoaded', () => {
    let theme = 'light';
    try { theme = localStorage.getItem(THEME_KEY) || 'light'; } catch { /* use default */ }
    applyTheme(theme);
    applyPreferences();
    applyProfile();
    updateTodayLabel();

    window.addEventListener('fintrack:profile-updated', (event) => applyProfile(event.detail || readSavedProfile()));
    window.addEventListener('fintrack:profile-photo-updated', () => applyProfile());
    window.addEventListener('fintrack:preferences-updated', (event) => applyPreferences(event.detail || readSavedPreferences()));

    window.addEventListener('storage', (event) => {
      if ([PROFILE_KEY, PHOTO_KEY].includes(event.key)) applyProfile();
      if (event.key === THEME_KEY) applyTheme(event.newValue || 'light');
      if (event.key === PREFERENCES_KEY) applyPreferences();
    });

    document.getElementById('themeToggle')?.addEventListener('click', () => {
      const current = document.body.getAttribute('data-theme') || 'light';
      setTheme(current === 'dark' ? 'light' : 'dark');
    });
    document.querySelectorAll('[data-set-theme]').forEach((button) => {
      button.addEventListener('click', () => setTheme(button.dataset.setTheme));
    });
    document.querySelectorAll('[data-demo-action]').forEach((button) => {
      button.addEventListener('click', () => showToast(button.dataset.demoAction));
    });
    document.querySelectorAll('[data-auth-demo]').forEach((button) => {
      button.addEventListener('click', () => { window.location.href = 'index.html'; });
    });
    document.getElementById('authForm')?.addEventListener('submit', (event) => {
      event.preventDefault();
      showToast('Ini masih tampilan demo. Autentikasi akan dihubungkan ke ASP.NET Core Identity.');
    });
    initSettingsNav();
  });

  function initSettingsNav() {
    const links = [...document.querySelectorAll('.settings-nav-link')];
    if (!links.length) return;
    links.forEach((link) => link.addEventListener('click', () => {
      links.forEach((item) => item.classList.toggle('active', item === link));
    }));
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!visible) return;
        links.forEach((link) => link.classList.toggle('active', link.hash === `#${visible.target.id}`));
      }, { rootMargin: '-15% 0px -65% 0px', threshold: [0, 0.2, 0.5] });
      links.forEach((link) => {
        const section = document.querySelector(link.hash);
        if (section) observer.observe(section);
      });
    }
  }

  window.FinTrack = {
    applyProfile,
    applyTheme,
    applyPreferences,
    setTheme,
    formatNumber: numberPart,
    formatCurrency,
    formatCompactCurrency,
    showToast
  };
  window.showToast = showToast;
})();
