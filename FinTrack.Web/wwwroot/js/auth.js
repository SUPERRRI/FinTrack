(() => {
    "use strict";

    const THEME_KEY = "fintrack-theme";
    const root = document.documentElement;
    const themeButton = document.getElementById("authThemeToggle");
    const themeLabel = document.querySelector("[data-theme-label]");
    const themeColorMeta = document.getElementById("authThemeColor");

    function normalizeTheme(theme) {
        return theme === "dark" ? "dark" : "light";
    }

    function applyTheme(theme) {
        const normalized = normalizeTheme(theme);
        root.dataset.theme = normalized;

        if (document.body) {
            document.body.setAttribute("data-theme", normalized);
        }

        const nextThemeLabel = normalized === "dark" ? "Mode terang" : "Mode gelap";
        const accessibleLabel = normalized === "dark" ? "Aktifkan tema terang" : "Aktifkan tema gelap";

        if (themeButton) {
            themeButton.setAttribute("aria-label", accessibleLabel);
            themeButton.setAttribute("aria-pressed", String(normalized === "dark"));
            themeButton.setAttribute("title", accessibleLabel);
        }

        if (themeLabel) {
            themeLabel.textContent = nextThemeLabel;
        }

        if (themeColorMeta) {
            themeColorMeta.setAttribute("content", normalized === "dark" ? "#101725" : "#fbfbfe");
        }
    }

    function saveTheme(theme) {
        const normalized = normalizeTheme(theme);
        applyTheme(normalized);

        try {
            localStorage.setItem(THEME_KEY, normalized);
        } catch (error) {
            console.warn("Preferensi tema tidak dapat disimpan di browser.", error);
        }
        document.cookie = `${THEME_KEY}=${normalized}; path=/; max-age=31536000; SameSite=Lax`;

        window.dispatchEvent(new CustomEvent("fintrack:theme-updated", { detail: normalized }));
    }

    // Sinkronkan kontrol dengan tema yang telah dibaca lebih awal oleh layout.
    const initialTheme = normalizeTheme(root.dataset.theme);
    applyTheme(initialTheme);
    document.cookie = `${THEME_KEY}=${initialTheme}; path=/; max-age=31536000; SameSite=Lax`;

    themeButton?.addEventListener("click", () => {
        const currentTheme = normalizeTheme(root.dataset.theme);
        saveTheme(currentTheme === "dark" ? "light" : "dark");
    });

    // Perubahan tema dari tab FinTrack lain ikut diterapkan pada halaman autentikasi.
    window.addEventListener("storage", (event) => {
        if (event.key === THEME_KEY) {
            applyTheme(event.newValue || "light");
        }
    });

    window.addEventListener("fintrack:theme-updated", (event) => {
        if (event.detail) {
            applyTheme(event.detail);
        }
    });

    document.addEventListener("click", (event) => {
        const toggle = event.target.closest("[data-password-toggle]");
        if (!toggle) return;

        const inputId = toggle.getAttribute("data-password-toggle");
        const input = document.getElementById(inputId);
        if (!input) return;

        const showPassword = input.type === "password";
        input.type = showPassword ? "text" : "password";
        toggle.textContent = showPassword ? "Sembunyikan" : "Lihat";
        toggle.setAttribute("aria-label", showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi");
    });
})();
