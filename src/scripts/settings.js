// POTATO Browser - Settings Manager
class SettingsManager {
    constructor(app) {
        this.app = app;
        this.storageKey = 'potato_settings';
        this.settings = {};

        this.modal = document.getElementById('settingsModal');
        this.closeBtn = document.getElementById('settingsClose');

        this.init();
    }

    init() {
        this.load();

        // Menu button opens settings
        document.getElementById('menuBtn').addEventListener('click', () => {
            this.open();
        });

        this.closeBtn.addEventListener('click', () => {
            this.close();
        });

        // Close on backdrop click
        this.modal.addEventListener('click', (e) => {
            if (e.target === this.modal) {
                this.close();
            }
        });

        // Theme setting
        document.getElementById('themeSetting').addEventListener('change', (e) => {
            this.set('theme', e.target.value);
            this.applyTheme(e.target.value);
        });

        // Accent color
        document.getElementById('accentColor').addEventListener('change', (e) => {
            this.set('accentColor', e.target.value);
            document.documentElement.style.setProperty('--accent', e.target.value);
        });

        // Search engine
        document.getElementById('searchEngine').addEventListener('change', (e) => {
            this.set('searchEngine', e.target.value);
        });

        // Ad blocker toggle
        document.getElementById('adBlockEnabled').addEventListener('change', (e) => {
            this.set('adBlockEnabled', e.target.checked);
        });

        // HTTPS only
        document.getElementById('httpsOnly').addEventListener('change', (e) => {
            this.set('httpsOnly', e.target.checked);
        });

        // Do Not Track
        document.getElementById('doNotTrack').addEventListener('change', (e) => {
            this.set('doNotTrack', e.target.checked);
        });

        // Sakura petals toggle
        const sakuraToggle = document.getElementById('sakuraEnabled');
        if (sakuraToggle) {
            sakuraToggle.addEventListener('change', (e) => {
                this.set('sakuraEnabled', e.target.checked);
                if (window.app?.sakura) {
                    if (e.target.checked) {
                        window.app.sakura.start();
                    } else {
                        window.app.sakura.stop();
                    }
                }
            });
        }

        // Clear data
        document.getElementById('clearData').addEventListener('click', () => {
            if (confirm('This will clear all browsing data including history, bookmarks, and settings. Continue?')) {
                this.clearAllData();
            }
        });

        // Gemini API Key
        const geminiKeyInput = document.getElementById('geminiApiKey');
        const saveGeminiBtn = document.getElementById('saveGeminiKey');
        const geminiLink = document.getElementById('geminiLink');

        if (geminiKeyInput) {
            // Load existing key
            const savedKey = localStorage.getItem('potato_gemini_key') || '';
            geminiKeyInput.value = savedKey ? '••••••••••••' : '';
        }

        if (saveGeminiBtn) {
            saveGeminiBtn.addEventListener('click', () => {
                const key = geminiKeyInput.value;
                if (key && !key.includes('•')) {
                    this.app.ai?.aiEngine?.setGeminiKey(key);
                    geminiKeyInput.value = '••••••••••••';
                    this.app.utilities?.showNotification('✅ Gemini API key saved!', 'success');
                    this.updateAIStatus();
                }
            });
        }

        if (geminiLink) {
            geminiLink.addEventListener('click', (e) => {
                e.preventDefault();
                this.app.tabs?.createTab('https://aistudio.google.com/app/apikey', true);
                this.close();
            });
        }

        this.applySettings();
    }

    load() {
        try {
            const data = localStorage.getItem(this.storageKey);
            this.settings = data ? JSON.parse(data) : this.getDefaults();
        } catch (e) {
            this.settings = this.getDefaults();
        }
    }

    save() {
        localStorage.setItem(this.storageKey, JSON.stringify(this.settings));
    }

    getDefaults() {
        return {
            theme: 'dark',
            accentColor: '#6366f1',
            searchEngine: 'google',
            homepage: 'newtab',
            adBlockEnabled: true,
            httpsOnly: false,
            doNotTrack: true,
            sakuraEnabled: true
        };
    }

    get(key) {
        return this.settings[key] ?? this.getDefaults()[key];
    }

    set(key, value) {
        this.settings[key] = value;
        this.save();
    }

    getAll() {
        return { ...this.getDefaults(), ...this.settings };
    }

    applySettings() {
        const settings = this.getAll();

        // Apply to form elements
        document.getElementById('themeSetting').value = settings.theme;
        document.getElementById('accentColor').value = settings.accentColor;
        document.getElementById('searchEngine').value = settings.searchEngine;
        document.getElementById('adBlockEnabled').checked = settings.adBlockEnabled;
        document.getElementById('httpsOnly').checked = settings.httpsOnly;
        document.getElementById('doNotTrack').checked = settings.doNotTrack;

        const sakuraToggle = document.getElementById('sakuraEnabled');
        if (sakuraToggle) {
            sakuraToggle.checked = settings.sakuraEnabled;
        }

        // Apply theme
        this.applyTheme(settings.theme);

        // Apply accent color
        document.documentElement.style.setProperty('--accent', settings.accentColor);
    }

    applyTheme(theme) {
        if (theme === 'light') {
            document.body.setAttribute('data-theme', 'light');
        } else if (theme === 'system') {
            const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            document.body.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
        } else {
            document.body.removeAttribute('data-theme');
        }
    }

    open() {
        this.modal.classList.add('open');
        this.updateAIStatus();
    }

    updateAIStatus() {
        const indicator = document.getElementById('aiStatusIndicator');
        if (!indicator) return;

        const mode = this.app.ai?.aiEngine?.getMode() || 'simulation';

        const statusMap = {
            'ollama': { text: '🦙 Llama 3 (Local)', color: '#10b981' },
            'gemini': { text: '✨ Gemini (Cloud)', color: '#6366f1' },
            'simulation': { text: '🎭 Simulation', color: '#f59e0b' },
            'checking': { text: '⏳ Checking...', color: '#6b7280' }
        };

        const status = statusMap[mode] || statusMap['simulation'];
        indicator.textContent = status.text;
        indicator.style.color = status.color;
        indicator.style.fontWeight = '600';
    }

    close() {
        this.modal.classList.remove('open');
    }

    clearAllData() {
        localStorage.clear();
        this.settings = this.getDefaults();
        this.save();
        this.applySettings();

        // Reload to reset everything
        location.reload();
    }
}

export { SettingsManager };
