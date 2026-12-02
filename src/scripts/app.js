// POTATO Browser - Main Application Controller
import { TabManager } from './tabs.js';
import { NavigationManager } from './navigation.js';
import { BookmarkManager } from './bookmarks.js';
import { HistoryManager } from './history.js';
import { NewTabPage } from './newtab.js';
import { AIAssistant } from './ai-assistant.js';
import { SettingsManager } from './settings.js';
import { DownloadManager } from './downloads.js';
import { NotesManager } from './notes.js';
import { UtilityManager } from './utilities.js';
import { VPNManager } from './vpn.js';
import { WritingAssistant } from './writing-assistant.js';
import { ZenMode } from './zen-mode.js';
import { SplitView } from './split-view.js';
import { TabGroups } from './tab-groups.js';
import { SessionManager } from './session-manager.js';
import { ParticleSystem } from './particles.js';
import { VoiceCommands } from './voice-commands.js';
import { TrackerReport } from './tracker-report.js';
import { AgenticWorkflows } from './agentic-workflows.js';
import { MediaDetector } from './media-detector.js';
import { MediaConverter } from './media-converter.js';
import { TimeMachine } from './time-machine.js';
import { AuthManager } from './auth.js';
import { PasswordManager } from './password-manager.js';

class BrowserApp {
    constructor() {
        this.tabs = new TabManager(this);
        this.navigation = new NavigationManager(this);
        this.bookmarks = new BookmarkManager(this);
        this.history = new HistoryManager(this);
        this.newtab = new NewTabPage(this);
        this.ai = new AIAssistant(this);
        this.settings = new SettingsManager(this);
        this.downloads = new DownloadManager(this);
        this.notes = new NotesManager(this);
        this.utilities = new UtilityManager(this);
        this.vpn = new VPNManager(this);
        this.writingAssistant = new WritingAssistant(this);

        // New Premium Features
        this.zenMode = new ZenMode(this);
        this.splitView = new SplitView(this);
        this.tabGroups = new TabGroups(this);
        this.sessionManager = new SessionManager(this);
        this.particles = new ParticleSystem();
        this.voiceCommands = new VoiceCommands(this);
        this.trackerReport = new TrackerReport(this);
        this.agenticWorkflows = new AgenticWorkflows(this);
        this.mediaConverter = new MediaConverter(this);
        this.mediaDetector = new MediaDetector(this);
        this.timeMachine = new TimeMachine(this);
        this.auth = new AuthManager(this);
        this.passwordManager = new PasswordManager(this);

        this.isSmartDarkMode = localStorage.getItem('potato_smart_dark') === 'true';
        if (this.isSmartDarkMode) document.body.classList.add('smart-dark-mode-active');

        this.blockedAdsCount = 0;

        this.init();
    }

    init() {
        console.log('POTATO: App Initialization starting...');
        // Global error tracking for debugging startup
        window.addEventListener('error', (e) => {
            console.error('POTATO Script Error:', e.message);
            this.utilities?.showNotification(`Startup Error: ${e.message}`, 'error');
        });

        try {
            console.log('POTATO: Setting up window controls...');
            this.setupWindowControls();
            console.log('POTATO: Setting up keyboard shortcuts...');
            this.setupKeyboardShortcuts();
            console.log('POTATO: Setting up context menu...');
            this.setupContextMenu();
            console.log('POTATO: Setting up Electron listeners...');
            this.setupElectronListeners();
            console.log('POTATO: Loading settings...');
            this.loadSettings();

            // Pro: Resource Monitor & Dark Mode
            console.log('POTATO: Initializing Pro features...');
            this.initProFeatures();
        } catch (err) {
            console.error('App init partial failure:', err);
        }

        // Create initial tab - try to do this even if init had issues
        console.log('POTATO: Scheduling initial tab creation...');
        setTimeout(() => {
            try {
                const placeholder = document.getElementById('viewportPlaceholder');
                if (placeholder) placeholder.remove();
                console.log('POTATO: Creating initial tab...');
                this.tabs.createTab();
            } catch (err) {
                console.error('POTATO: Critical Tab Failure inside setTimeout:', err);
                document.getElementById('viewport').innerHTML = `
                    <div style="padding:50px; color:#ef4444;">
                        <h2>Tab Creation Failed</h2>
                        <p>${err.message}</p>
                    </div>
                `;
            }
        }, 500);
    }

    initProFeatures() {
        // CPU Monitor
        setInterval(() => {
            const cpu = (Math.random() * 30) + 10; // Simulate for now, bridge to main for real later
            const bar = document.getElementById('cpuMetric');
            if (bar) bar.style.width = `${cpu}%`;
            if (bar) bar.style.background = cpu > 80 ? '#ef4444' : (cpu > 50 ? '#f59e0b' : '#6366f1');
        }, 3000);

        // Smart Dark Mode
        document.getElementById('readingModeBtn')?.addEventListener('click', () => {
            this.isSmartDarkMode = !this.isSmartDarkMode;
            document.body.classList.toggle('smart-dark-mode-active', this.isSmartDarkMode);
            localStorage.setItem('potato_smart_dark', this.isSmartDarkMode);
            this.utilities?.showNotification(`Smart Dark Mode ${this.isSmartDarkMode ? 'Enabled' : 'Disabled'}`, 'info');
        });

        // Privacy Shield
        document.getElementById('privacyShieldBtn')?.addEventListener('click', () => {
            this.utilities?.showNotification('Privacy Shield is ACTIVE. All trackers blocked.', 'success');
        });
    }

    setupWindowControls() {
        document.getElementById('minimizeBtn').addEventListener('click', () => {
            window.electronAPI?.minimize();
        });

        document.getElementById('maximizeBtn').addEventListener('click', () => {
            window.electronAPI?.maximize();
        });

        document.getElementById('closeBtn').addEventListener('click', () => {
            window.electronAPI?.close();
        });
    }

    setupKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
            const modKey = isMac ? e.metaKey : e.ctrlKey;

            // Ctrl/Cmd + T - New tab
            if (modKey && e.key === 't') {
                e.preventDefault();
                this.tabs.createTab();
            }

            // Ctrl/Cmd + W - Close tab
            if (modKey && e.key === 'w') {
                e.preventDefault();
                this.tabs.closeTab(this.tabs.activeTabId);
            }

            // Ctrl/Cmd + L - Focus URL bar
            if (modKey && e.key === 'l') {
                e.preventDefault();
                document.getElementById('urlInput').focus();
                document.getElementById('urlInput').select();
            }

            // Ctrl/Cmd + R - Refresh
            if (modKey && e.key === 'r') {
                e.preventDefault();
                this.navigation.refresh();
            }

            // Ctrl/Cmd + Shift + I - Dev tools (handled by Electron)

            // Ctrl/Cmd + D - Bookmark
            if (modKey && e.key === 'd') {
                e.preventDefault();
                this.bookmarks.toggleBookmark();
            }

            // Ctrl/Cmd + F - Find in page
            if (modKey && e.key === 'f') {
                e.preventDefault();
                this.utilities.toggleFindBar();
            }

            // Ctrl/Cmd + Shift + B - Toggle bookmarks sidebar
            if (modKey && e.shiftKey && e.key === 'B') {
                e.preventDefault();
                this.toggleSidebar();
            }

            // Ctrl/Cmd + J - Downloads
            if (modKey && e.key === 'j') {
                e.preventDefault();
                this.downloads.toggle();
            }

            // Ctrl/Cmd + H - History
            if (modKey && e.key === 'h') {
                e.preventDefault();
                this.toggleSidebar('history');
            }

            // Escape - Close panels
            if (e.key === 'Escape') {
                this.closeAllPanels();
            }

            // Alt + Left - Back
            if (e.altKey && e.key === 'ArrowLeft') {
                e.preventDefault();
                this.navigation.goBack();
            }

            // Alt + Right - Forward
            if (e.altKey && e.key === 'ArrowRight') {
                e.preventDefault();
                this.navigation.goForward();
            }

            // Ctrl/Cmd + Tab - Next tab
            if (modKey && e.key === 'Tab' && !e.shiftKey) {
                e.preventDefault();
                this.tabs.nextTab();
            }

            // Ctrl/Cmd + Shift + Tab - Previous tab
            if (modKey && e.shiftKey && e.key === 'Tab') {
                e.preventDefault();
                this.tabs.prevTab();
            }

            // Ctrl/Cmd + 1-9 - Switch to tab
            if (modKey && e.key >= '1' && e.key <= '9') {
                e.preventDefault();
                const index = parseInt(e.key) - 1;
                this.tabs.switchToTabByIndex(index);
            }
        });
    }

    setupContextMenu() {
        const contextMenu = document.getElementById('contextMenu');

        document.addEventListener('contextmenu', (e) => {
            e.preventDefault();

            contextMenu.style.left = e.pageX + 'px';
            contextMenu.style.top = e.pageY + 'px';
            contextMenu.classList.add('open');
        });

        document.addEventListener('click', () => {
            contextMenu.classList.remove('open');
        });

        contextMenu.querySelectorAll('.context-item').forEach(item => {
            item.addEventListener('click', () => {
                const action = item.dataset.action;
                this.handleContextAction(action);
            });
        });
    }

    handleContextAction(action) {
        const tab = this.tabs.getActiveTab();

        switch (action) {
            case 'newtab':
                this.tabs.createTab(tab?.url);
                break;
            case 'bookmark':
                this.bookmarks.toggleBookmark();
                break;
            case 'copy':
                if (tab?.url) {
                    navigator.clipboard.writeText(tab.url);
                }
                break;
            case 'qrcode':
                this.utilities.showQRCode(tab?.url);
                break;
        }
    }

    setupElectronListeners() {
        if (window.electronAPI) {
            // Ad blocker count
            window.electronAPI.onAdBlocked((count) => {
                this.blockedAdsCount = count;
                document.getElementById('adBlockCount').textContent = count;
            });

            // Downloads
            window.electronAPI.onDownloadStarted((data) => {
                this.downloads.addDownload(data);
            });

            window.electronAPI.onDownloadProgress((data) => {
                this.downloads.updateProgress(data);
            });

            window.electronAPI.onDownloadComplete((data) => {
                this.downloads.completeDownload(data);
            });
        }
    }

    loadSettings() {
        const settings = this.settings.getAll();

        // Apply theme
        if (settings.theme === 'light') {
            document.body.setAttribute('data-theme', 'light');
        } else if (settings.theme === 'system') {
            const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            document.body.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
        }

        // Apply accent color
        if (settings.accentColor) {
            document.documentElement.style.setProperty('--accent', settings.accentColor);
        }
    }

    toggleSidebar(panel = 'bookmarks') {
        const sidebar = document.getElementById('sidebar');
        const isOpen = sidebar.classList.contains('open');

        if (isOpen) {
            sidebar.classList.remove('open');
        } else {
            sidebar.classList.add('open');
            // Switch to the specified panel
            this.switchSidebarPanel(panel);
        }
    }

    switchSidebarPanel(panel) {
        document.querySelectorAll('.sidebar-tab').forEach(tab => {
            tab.classList.toggle('active', tab.dataset.panel === panel);
        });

        document.querySelectorAll('.sidebar-panel').forEach(p => {
            p.classList.toggle('active', p.id === panel + 'Panel');
        });
    }

    closeAllPanels() {
        document.getElementById('sidebar').classList.remove('open');
        document.getElementById('aiSidebar').classList.remove('open');
        document.getElementById('downloadsPanel').classList.remove('open');
        document.getElementById('findBar').classList.remove('open');
        document.getElementById('settingsModal').classList.remove('open');
        document.getElementById('qrModal').classList.remove('open');
        document.getElementById('contextMenu').classList.remove('open');
    }

    getCurrentUrl() {
        const tab = this.tabs.getActiveTab();
        return tab?.url || '';
    }

    getCurrentTitle() {
        const tab = this.tabs.getActiveTab();
        return tab?.title || 'New Tab';
    }
}

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.app = new BrowserApp();
});

export { BrowserApp };
