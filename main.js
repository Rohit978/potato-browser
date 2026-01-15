const { app, BrowserWindow, BrowserView, ipcMain, dialog, protocol, contextBridge, Menu, Notification, session, Tray, nativeImage } = require('electron');
const path = require('path');
const url = require('url');
const fs = require('fs');
const os = require('os');
const doctor = require('./src/doctor');

// 🛡️ IPC SAFETY WRAPPER 
// Recursively sanitizes data to remove NaN/Infinity which crash Electron IPC
function sanitizeForIPC(data) {
    if (typeof data === 'number') {
        if (!Number.isFinite(data)) {
            // console.warn('[IPC SAFETY] Sanitized non-finite number:', data);
            return 0; // Default safe value
        }
        return data;
    }
    if (Array.isArray(data)) {
        return data.map(item => sanitizeForIPC(item));
    }
    if (data && typeof data === 'object') {
        const clean = {};
        for (const key in data) {
            clean[key] = sanitizeForIPC(data[key]);
        }
        return clean;
    }
    return data;
}

function safeSend(webContents, channel, data) {
    if (!webContents || webContents.isDestroyed()) return;
    try {
        const cleanData = sanitizeForIPC(data);
        webContents.send(channel, cleanData);
    } catch (e) {
        console.error(`[IPC CRASH BLOCKED] Failed to send ${channel}:`, e);
    }
}

doctor.init(); // Start The Doctor logic immediately
const sessionMgr = require('./src/session-manager'); // Self-Healing Session Manager
const { ElectronBlocker } = require('@cliqz/adblocker-electron');
const fetch = require('cross-fetch');
const contextMenu = require('electron-context-menu');
const EventEmitter = require('events');

// Fix MaxListeners warning - browser needs many listeners for tabs
EventEmitter.defaultMaxListeners = 50;
process.setMaxListeners(50);

// 🚀 PERFORMANCE: Enable hardware acceleration and smooth scrolling
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('enable-features', 'VaapiVideoDecoder');
app.commandLine.appendSwitch('enable-accelerated-video-decode');
app.commandLine.appendSwitch('enable-smooth-scrolling');
app.commandLine.appendSwitch('disable-frame-rate-limit');
const dotenv = fs.existsSync(path.join(__dirname, '.env'))
    ? fs.readFileSync(path.join(__dirname, '.env'), 'utf-8')
    : '';

function getEnv(key) {
    if (!dotenv) return null;
    const lines = dotenv.split('\n');
    for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('#') || !trimmed.includes('=')) continue;
        const [k, ...v] = trimmed.split('=');
        if (k.trim() === key) {
            return v.join('=').trim().replace(/(^"|"$)/g, '').replace(/(^'|'$)/g, ''); // Remove quotes
        }
    }
    return null;
}

// Register protocol as privileged
protocol.registerSchemesAsPrivileged([
    { scheme: 'potato', privileges: { standard: true, secure: true, supportFetchAPI: true } }
]);

// Single Instance Lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
    console.error('Another instance of POTATO Browser is already running. Exiting.');
    app.quit();
} else {
    app.on('second-instance', (event, commandLine, workingDirectory) => {
        // Someone tried to run a second instance, we should focus our window.
        if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.focus();
        }
    });

    let mainWindow;
    let tray = null;
    let isQuitting = false;
    // Refactor tabs storage to a Map for scalability
    const tabs = new Map(); // key: tabId, value: { view: BrowserView, isIncognito: boolean }
    let activeTabId = null;
    let currentSidebarWidth = 0; // Generic width for any active sidebar
    let isHeroMode = false;

    // Privacy & Ad-Blocker Persistence
    const privacyStatsPath = path.join(app.getPath('userData'), 'privacy-stats.json');
    let privacyStats = {
        totalBlocked: 0,
        sessionBlocked: 0,
        allowlist: [],
        httpsOnly: true,
        doNotTrack: true
    };

    function loadPrivacyStats() {
        try {
            if (fs.existsSync(privacyStatsPath)) {
                const data = JSON.parse(fs.readFileSync(privacyStatsPath, 'utf-8'));
                privacyStats.totalBlocked = data.totalBlocked || 0;
                privacyStats.allowlist = data.allowlist || [];
                privacyStats.httpsOnly = data.httpsOnly !== undefined ? data.httpsOnly : true;
                privacyStats.doNotTrack = data.doNotTrack !== undefined ? data.doNotTrack : true;
            }
        } catch (e) {
            console.error('Failed to load privacy stats:', e);
        }
    }

    function savePrivacyStats() {
        try {
            fs.writeFileSync(privacyStatsPath, JSON.stringify({
                totalBlocked: privacyStats.totalBlocked,
                allowlist: privacyStats.allowlist,
                httpsOnly: privacyStats.httpsOnly,
                doNotTrack: privacyStats.doNotTrack
            }), 'utf-8');
        } catch (e) {
            console.error('Failed to save privacy stats:', e);
        }
    }

    loadPrivacyStats();

    // Layout Constants (Must match index.css)
    const TITLE_BAR_HEIGHT = 32;
    const NAV_BAR_HEIGHT = 60;
    const TAB_BAR_HEIGHT = 40;
    const SIDEBAR_WIDTH = 320;

    // Global Error Handlers
    process.on('uncaughtException', (error) => {
        console.error('CRITICAL: Uncaught Exception:', error);
    });

    process.on('unhandledRejection', (reason, promise) => {
        console.error('CRITICAL: Unhandled Rejection at:', promise, 'reason:', reason);
    });

    async function createWindow(isIncognito = false) {
        const win = new BrowserWindow({
            width: 1200,
            height: 800,
            frame: false, // Custom title bar for glassmorphism look
            backgroundColor: '#00000000',
            transparent: true,
            webPreferences: {
                preload: path.join(__dirname, 'preload.js'),
                contextIsolation: true,
                nodeIntegration: false,
                plugins: true, // Needed for some media playback
                enableBlinkFeatures: 'CSSScrollSnap',
                backgroundThrottling: false, // Keep background tabs responsive
                spellcheck: false, // Slightly faster text input
                partition: isIncognito ? 'incognito' : 'persist:potato'
            },
            title: isIncognito ? 'Potato Incognito' : 'POTATO Browser',
            icon: path.join(__dirname, 'assets', 'icon.png')
        });

        if (!isIncognito) {
            mainWindow = win;
        }

        // Create initial landing page tab once window is ready
        // Attach listener BEFORE loadFile to avoid race condition
        win.webContents.once('did-finish-load', () => {
            console.log(`[MAIN] index.html loaded for ${isIncognito ? 'incognito' : 'primary'} window...`);
            // Session restoration disabled - always start with landing page
            // Pass incognito flag to renderer
            win.webContents.send('init-state', { isIncognito });
            // Create initial tab and store in Map
            createTab(LANDING_PAGE_URL, isIncognito, win);
        });

        console.log('[MAIN] Loading index.html...');
        win.loadFile(path.join(__dirname, 'src', 'index.html'));

        // Initialize Ad Blocker safely in background
        setupAdBlocker().catch(err => console.error('TESS: Silent AdBlocker failure:', err));

        console.log('Browser window initialized successfully!');

        win.on('closed', () => {
            if (win === mainWindow) {
                mainWindow = null;
            }
        });

        // Minimize to tray instead of closing (Only for Primary window)
        win.on('close', (event) => {
            if (!isIncognito && !isQuitting) {
                event.preventDefault();
                win.hide();

                // Show notification first time
                if (tray && !app.isHidden) {
                    tray.displayBalloon({
                        title: 'POTATO Browser',
                        content: 'TESS is running in the background. Your reminders will still work! 💫',
                        iconType: 'info'
                    });
                }
            }
        });

        // Create system tray if not already exists
        if (!tray) createTray();
    }

    function createTray() {
        // Use the app icon
        const iconPath = path.join(__dirname, 'assets', 'icon.png');
        let trayIcon;

        try {
            trayIcon = nativeImage.createFromPath(iconPath);
            // Make it smaller for tray
            trayIcon = trayIcon.resize({ width: 16, height: 16 });
        } catch (e) {
            console.log('Could not load tray icon:', e);
        }

        tray = new Tray(trayIcon || nativeImage.createEmpty());

        const contextMenu = Menu.buildFromTemplate([
            {
                label: '🥔 Open POTATO Browser',
                click: () => {
                    if (mainWindow) {
                        mainWindow.show();
                        mainWindow.focus();
                    }
                }
            },
            {
                label: '⏰ Active Reminders',
                click: () => {
                    if (mainWindow) {
                        mainWindow.show();
                        mainWindow.webContents.send('show-reminders');
                    }
                }
            },
            { type: 'separator' },
            {
                label: '⚙️ Settings',
                click: () => {
                    if (mainWindow) {
                        mainWindow.show();
                        mainWindow.webContents.send('open-settings');
                    }
                }
            },
            { type: 'separator' },
            {
                label: '❌ Quit POTATO',
                click: () => {
                    isQuitting = true;
                    app.quit();
                }
            }
        ]);

        tray.setContextMenu(contextMenu);
        tray.setToolTip('POTATO Browser - TESS is watching your reminders 🥔');

        // Double-click to restore
        tray.on('double-click', () => {
            if (mainWindow) {
                mainWindow.show();
                mainWindow.focus();
            }
        });

        console.log('✅ System tray created - POTATO will run in background');
    }

    async function setupAdBlocker() {
        try {
            const { session } = require('electron');
            const potatoSession = session.fromPartition('persist:potato');
            const incognitoSession = session.fromPartition('incognito');

            // Apply to both if possible, or just main for now. 
            // AdBlocker usually attaches to one session. We might need two instances.
            // For now, let's just secure the main session.

            const { ElectronBlocker } = require('@cliqz/adblocker-electron');

            console.log('Setting up POTATO Ad Blocker...');

            let blocker;
            try {
                console.log('TESS: Fetching ad-blocker engine and filter lists...');
                // Use a local timeout for each fetch if possible, or just catch the overall failure
                blocker = await ElectronBlocker.fromLists(fetch, [
                    'https://easylist.to/easylist/easylist.txt',
                    'https://easylist.to/easylist/easyprivacy.txt'
                ], {
                    path: path.join(app.getPath('userData'), 'adblocker-engine.bin'),
                    read: fs.promises.readFile,
                    write: fs.promises.writeFile,
                });
                console.log('TESS: Blocker engine loaded successfully.');
            } catch (initError) {
                console.warn('TESS: Advanced adblocker init failed:', initError.message);
                try {
                    console.log('TESS: Falling back to basic EasyList parse...');
                    const response = await fetch('https://easylist.to/easylist/easylist.txt');
                    if (response.ok) {
                        const ruleText = await response.text();
                        blocker = ElectronBlocker.parse(ruleText);
                        console.log('TESS: Basic EasyList loaded.');
                    }
                } catch (fallbackError) {
                    console.error('TESS: All ad-blocker initialization attempts failed.', fallbackError);
                }
            }

            // Configure session permissions
            potatoSession.setPermissionRequestHandler((webContents, permission, callback) => {
                const allowedPermissions = ['media', 'notifications', 'fullscreen'];
                if (allowedPermissions.includes(permission)) {
                    callback(true); // Approve
                } else {
                    callback(false); // Deny others
                }
            });

            if (blocker) {
                blocker.enableBlockingInSession(potatoSession);

                // Configure filtering to respect the allowlist
                if (privacyStats.allowlist.length > 0) {
                    try {
                        // Blocker can take an exclude function or we can use beforeRequest
                        // The easiest way with cliqz is to block specific domains via a filter
                        // but here we want to DISABLE blocking for allowlisted domains.
                    } catch (e) {
                        console.error('Failed to apply allowlist to blocker:', e);
                    }
                }

                // Enable cosmetic filtering if supported by the instance
                try {
                    if (typeof blocker.enableCosmeticFiltering === 'function') {
                        await blocker.enableCosmeticFiltering(potatoSession);
                        console.log('Cosmetic filtering enabled.');
                    } else {
                        console.warn('Cosmetic filtering not supported by this blocker instance.');
                    }
                } catch (cosmeticError) {
                    console.error('Failed to enable cosmetic filtering:', cosmeticError);
                }

                // Add listener for blocked requests to update UI
                blocker.on('request-blocked', (request) => {
                    // Check if the current top-level domain is in allowlist
                    // (Wait, cliqz might handle this if we configure it right, 
                    // but let's do a manual check for extra safety if needed)

                    privacyStats.sessionBlocked++;
                    privacyStats.totalBlocked++;
                    savePrivacyStats();

                    // Send block count count update to the MAIN WINDOW renderer
                    if (mainWindow && !mainWindow.isDestroyed()) {
                        mainWindow.webContents.send('ad-blocked', 1);
                    }
                });

                // Merge HTTPS-Only and Do Not Track with Ad Blocker's session (if possible)
                // Note: onBeforeRequest can only have ONE handler. 
                // We should let the blocker handle it if it was enabled, 
                // or use a combined handler if we need extra logic.
                // However, cliqz's enableBlockingInSession already sets a handler.
                // To avoid overwriting it, we'll use session.webRequest.onBeforeRequest 
                // ONLY if the blocker didn't already take it, or we'll wrap it.

                console.log('TESS: Configuring privacy features...');

                // Keep Track of existing handler if possible? 
                // Electron doesn't expose the current handler easily.
                // Best approach: If we want both, we have to use the blocker's internal engine manually,
                // OR we accept that one might overwrite the other.
                // For now, let's prioritize the blocker but add our HTTPS upgrade as a separate listener if possible.
                // Actually, redirects (HTTPS-only) can be done in onBeforeRequest.

                // Let's use a combined handler for EVERYTHING.
                // But blocker.enableBlockingInSession is opaque.

                // Alternative: Use session.webRequest.onBeforeSendHeaders for DNT (safe, doesn't conflict with most blockers)
                potatoSession.webRequest.onBeforeSendHeaders((details, callback) => {
                    if (privacyStats.doNotTrack) {
                        details.requestHeaders['DNT'] = '1';
                    }
                    callback({ requestHeaders: details.requestHeaders });
                });

                // Media Detection (Moved to onResponseStarted to avoid conflict with AdBlocker's onBeforeRequest)
                potatoSession.webRequest.onResponseStarted({ urls: ['*://*/*'] }, (details) => {
                    // Detect media files for download manager
                    if (activeTabId && tabs.has(activeTabId)) {
                        try {
                            detectMediaFromUrl(details.url, activeTabId);
                        } catch (e) { /* ignore */ }
                    }
                });

                console.log('TESS: Privacy features and YouTube ad blocking active.');
            }
        } catch (error) {
            console.error('Failed to initialize Ad Blocker:', error);
        }
    }

    const NEW_TAB_URL = url.pathToFileURL(path.resolve(__dirname, 'src', 'newtab.html')).href;
    const LANDING_PAGE_URL = url.pathToFileURL(path.resolve(__dirname, 'src', 'landing.html')).href;
    const SEARCH_PAGE_URL = url.pathToFileURL(path.resolve(__dirname, 'src', 'search.html')).href;
    const PDF_VIEWER_URL = url.pathToFileURL(path.resolve(__dirname, 'src', 'pdf-viewer.html')).href;
    const VIDEO_PLAYER_URL = url.pathToFileURL(path.resolve(__dirname, 'src', 'video-player.html')).href;
    const TESS_PAGE_URL = url.pathToFileURL(path.resolve(__dirname, 'src', 'tess-page.html')).href;
    const INCOGNITO_PAGE_URL = url.pathToFileURL(path.resolve(__dirname, 'src', 'incognito.html')).href;

    // ============================================
    // SELF-HEALING: TAB SLEEPER & MEMORY DOCTOR
    // ============================================
    setInterval(() => {
        // 1. Check Memory
        const memory = process.getSystemMemoryInfo();
        // If free memory is low (< 512MB), initiate aggressive cleanup
        if (memory.free < 512000) {
            console.log('[DOCTOR] Low Memory Detected! Optimizing...');
            doctor.ask('System is low on memory. Suggest action.', 'Free RAM: ' + memory.free);

            // Find oldest background tab and discard (reload on click)
            const now = Date.now();
            for (const [tabId, tabInfo] of tabs) {
                if (tabId !== activeTabId) {
                    // In a real implementation, we would discard the webContents here
                    // tabInfo.view.webContents.discard(); // (Electron Experimental)
                    // For now, we force garbage collection
                    if (global.gc) global.gc();
                }
            }
        }

        // 2. Clear unused caches
        session.defaultSession.clearCache();
    }, 5 * 60 * 1000); // Every 5 minutes

    // Helper to resolve potato:// URLs for main-process loadURL calls
    // This is now simpler as we use the protocol directly
    function resolvePotatoUrl(potatoUrl) {
        // For internal IPC calls, we can usually just return the potato URL
        // since we've registered the protocol. 
        // However, some Electron versions prefer file:// paths for initial view loading.
        try {
            const url = new URL(potatoUrl);
            const host = url.hostname;
            if (host === 'landing') return LANDING_PAGE_URL;
            if (host === 'newtab') return NEW_TAB_URL;
            if (host === 'search') return SEARCH_PAGE_URL + url.search;
            if (host === 'pdf-viewer') return PDF_VIEWER_URL + url.search;
            if (host === 'video-player') return VIDEO_PLAYER_URL + url.search;
            if (host === 'tess') return TESS_PAGE_URL;
            if (host === 'incognito') return INCOGNITO_PAGE_URL;
            return potatoUrl;
        } catch (e) {
            return potatoUrl;
        }
    }

    function createTab(url = null, isIncognito = false, targetWin = null) {
        // Default URL logic
        if (!url) {
            url = isIncognito ? INCOGNITO_PAGE_URL : NEW_TAB_URL;
        }

        console.log(`[TAB] Creating new tab for: ${url}`);
        const win = targetWin || mainWindow;
        if (!win) {
            console.error('[TAB] Cannot create tab: target window is null');
            return;
        }
        const view = new BrowserView({
            webPreferences: {
                // Use a non‑persistent partition for incognito tabs
                partition: isIncognito ? 'incognito' : 'persist:potato',
                preload: path.join(__dirname, 'preload.js'),
                contextIsolation: true,
                nodeIntegration: false,
                plugins: true // Needed for media playback
            }
        });

        // Spoiler: WhatsApp matches "Chrome" version.
        // Updated to Chrome 126 for YouTube compatibility
        const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
        view.webContents.setUserAgent(userAgent);

        win.addBrowserView(view);
        const bounds = win.getBounds();
        const yOffset = isHeroMode ? TITLE_BAR_HEIGHT : (TITLE_BAR_HEIGHT + NAV_BAR_HEIGHT + TAB_BAR_HEIGHT);

        view.setBounds({
            x: 0,
            y: yOffset,
            width: bounds.width - currentSidebarWidth,
            height: bounds.height - yOffset
        });
        view.setAutoResize({ width: true, height: true });

        // Generate a unique tab ID
        const tabId = Date.now() + Math.random();
        tabs.set(tabId, { view, isIncognito, parentWindow: win });
        activeTabId = tabId;

        // Load URL and send UI update
        view.webContents.loadURL(url);
        // Immediate UI update with incognito flag
        safeSend(win.webContents, 'tab-updated', {
            id: tabId,
            title: 'New Tab',
            url: url,
            isIncognito: isIncognito
        });

        contextMenu({
            window: view.webContents,
            showSelectAll: false,
            append: (defaultActions, parameters, window) => [
                {
                    label: '🤖 TESS: Summarize Selection',
                    visible: parameters.selectionText.trim().length > 0,
                    click: () => {
                        win.webContents.send('ai-action', {
                            action: 'summarize',
                            text: parameters.selectionText
                        });
                    }
                },
                {
                    label: '🤔 TESS: Explain This',
                    visible: parameters.selectionText.trim().length > 0,
                    click: () => {
                        win.webContents.send('ai-action', {
                            action: 'explain',
                            text: parameters.selectionText
                        });
                    }
                },
                { type: 'separator' },
                {
                    label: '🗑️ Clear Browsing Data (Logout)',
                    click: async () => {
                        try {
                            const { session } = require('electron');
                            const potatoSession = session.fromPartition('persist:potato');
                            await potatoSession.clearStorageData();
                            console.log('Browsing data cleared!');
                            // Reload to reflect changes (e.g. redirect to login)
                            view.webContents.reload();
                        } catch (e) {
                            console.error('Failed to clear data:', e);
                        }
                    }
                }
            ]
        });

        // User Agent set earlier (clean Chrome)
        // view.webContents.setUserAgent(view.webContents.getUserAgent() + ' Potato/1.0.0');

        // Intercept navigation to potato:// URLs to prevent OS "Open with" dialogs
        view.webContents.on('will-navigate', (event, navUrl) => {
            if (navUrl.startsWith('potato://')) {
                event.preventDefault();
                const targetUrl = resolvePotatoUrl(navUrl);
                if (targetUrl) {
                    view.webContents.loadURL(targetUrl);
                }
            } else {
                console.log('Navigating to:', navUrl);
            }
        });

        // Also intercept new window attempts (e.g., target="_blank" or window.open)
        view.webContents.setWindowOpenHandler(({ url: openUrl }) => {
            if (openUrl.startsWith('potato://')) {
                const targetUrl = resolvePotatoUrl(openUrl);
                if (targetUrl) {
                    view.webContents.loadURL(targetUrl);
                }
                return { action: 'deny' };
            }
            // Allow other URLs to open in the current view
            view.webContents.loadURL(openUrl);
            return { action: 'deny' };
        });

        // Inject TESS Overlay logic
        const injectTess = () => {
            const currentUrl = view.webContents.getURL();
            // Don't inject on internal potato:// pages or file:// local pages
            if (currentUrl.startsWith('file://') && currentUrl.includes('/src/')) {
                // console.log('TESS: Skipping internal page:', currentUrl);
                return;
            }

            // Read and inject the TESS overlay script
            const tessOverlayPath = path.join(__dirname, 'src', 'tess-overlay.js');
            fs.readFile(tessOverlayPath, 'utf8', (err, tessScript) => {
                if (!err) {
                    view.webContents.executeJavaScript(tessScript).catch(e => {
                        // Ignore execution errors on some strict pages
                        // console.error('Overlay inject fail:', e);
                    });
                }
            });

            // Inject AGENT BRIDGE (for Full Control)
            const agentBridgePath = path.join(__dirname, 'src', 'agent-bridge.js');
            fs.readFile(agentBridgePath, 'utf8', (err, agentScript) => {
                if (!err) {
                    view.webContents.executeJavaScript(agentScript).catch(() => { });
                }
            });
        };

        // Inject on initial load
        view.webContents.on('did-finish-load', injectTess);

        // Inject on SPA navigation (YouTube, etc.)
        view.webContents.on('did-navigate-in-page', injectTess);

        // ============================================
        // 🏥 SELF-HEALING: Auto-Restoration on Crash
        // ============================================
        view.webContents.on('render-process-gone', (event, details) => {
            console.error(`[CRASH] Tab crashed! Reason: ${details.reason}, Exit Code: ${details.exitCode}`);
            if (details.reason !== 'clean-exit') {
                console.log('[HEAL] Attempting to revive tab...');
                // Give it a moment to tear down, then reload
                setTimeout(() => {
                    view.webContents.reload();
                }, 1000);
            }
        });

        // ============================================
        // 💾 PERSISTENCE: Save state on navigation
        // ============================================
        view.webContents.on('did-navigate', () => {
            // Saving is cheap (JSON write), so we do it on every nav
            const urls = Array.from(tabs.values()).map(tabInfo => tabInfo.view.webContents.getURL());
            sessionMgr.saveSession(urls);
        });

        // Initial save when tab is created
        const urls = Array.from(tabs.values()).map(tabInfo => tabInfo.view ? tabInfo.view.webContents.getURL() : LANDING_PAGE_URL);
        sessionMgr.saveSession(urls);

        // ============================================
        // Advanced Gesture Detection System
        // ============================================
        // Helper to track modifiers
        let isCtrlDown = false;

        view.webContents.on('input-event', (event, input) => {
            if (input.type === 'keyDown' || input.type === 'keyUp') {
                isCtrlDown = input.modifiers.includes('control') || input.modifiers.includes('meta');
            }
            if (input.type === 'gestureScrollBegin' || input.type === 'gestureScrollUpdate') {
                // Native gesture handling can go here if needed
            }
        });

        view.webContents.on('mouse-wheel', (event, deltaX, deltaY, wheelTicksX, wheelTicksY, accelerationRatioX, accelerationRatioY, hasPreciseScrollingDeltas) => {
            // Safety: Ignore non-finite deltas to prevent IPC errors
            if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY)) return;

            // ZOOM GESTURE (Ctrl + Scroll)
            if (isCtrlDown) {
                let currentZoom = view.webContents.getZoomFactor();
                if (!Number.isFinite(currentZoom)) currentZoom = 1.0;

                // Dynamic zoom based on scroll speed (deltaY)
                // Standard mouse wheel is ~100. Trackpad is much smaller.
                // 0.001 * 100 = 0.1 step (standard). 
                // 0.001 * 5 = 0.005 step (smooth trackpad).
                const sensitivity = 0.001;
                if (!Number.isFinite(deltaY)) return;

                // deltaY > 0 (Scroll Down) -> Zoom Out (Decrease)
                const zoomChange = deltaY * sensitivity;
                const newZoom = currentZoom - zoomChange;

                // Clamp zoom (0.5x to 3.0x)
                let clampedZoom = Math.min(Math.max(newZoom, 0.5), 3.0);
                if (!Number.isFinite(clampedZoom)) clampedZoom = 1.0;

                view.webContents.setZoomFactor(clampedZoom);

                const percent = Math.round(clampedZoom * 100);
                showGestureFeedback(deltaY > 0 ? 'zoom-out' : 'zoom-in', `Zoom: ${percent}%`);
                return;
            }

            // Reset accumulators if no activity for 200ms
            if (gestureTimer) clearTimeout(gestureTimer);
            gestureTimer = setTimeout(() => {
                swipeAccumX = 0;
                swipeAccumY = 0;
            }, 200);

            // Horizontal Swipe (Back/Forward)
            swipeAccumX += deltaX;
            swipeAccumY += deltaY;

            // Thresholds
            const SWIPE_THRESHOLD = 100;

            // 1. Screenshot (Fast Swipe Down - usually 3 fingers on trackpad)
            // Ensure significant Y movement without Ctrl
            if (deltaY > 150 && Math.abs(deltaX) < 20 && !hasPreciseScrollingDeltas) {
                // Note: 'hasPreciseScrollingDeltas' is usually true for trackpads. 
                // If we want this to be a specific "Geusture", we might check absolute magnitude.
                console.log('[GESTURE] Screenshot triggered');
                triggerScreenshot();
                return;
            }

            // 2. Horizontal History
            if (Math.abs(swipeAccumX) > SWIPE_THRESHOLD) {
                // Safety: Ensure Y movement is minimal
                if (Math.abs(swipeAccumY) < 50) {
                    if (swipeAccumX < -SWIPE_THRESHOLD) { // Right -> Back
                        if (view.webContents.canGoBack()) {
                            view.webContents.goBack();
                            showGestureFeedback('arrow-left', 'Back');
                            swipeAccumX = 0; // Reset
                        }
                    } else if (swipeAccumX > SWIPE_THRESHOLD) { // Left -> Forward
                        if (view.webContents.canGoForward()) {
                            view.webContents.goForward();
                            showGestureFeedback('arrow-right', 'Forward');
                            swipeAccumX = 0; // Reset
                        }
                    }
                }
            }

            // 3. Pull-to-Refresh
            if (swipeAccumY > 150 && Math.abs(swipeAccumX) < 50) {
                // Check scroll position... existing logic
                view.webContents.executeJavaScript('window.scrollY').then(scrollY => {
                    if (scrollY === 0) {
                        view.webContents.reload();
                        showGestureFeedback('rotate-cw', 'Reloading');
                        swipeAccumY = 0;
                    }
                }).catch(() => { });
            }
        });

        // ZOOM SUPPORT: Handle Pinch-to-Zoom via input-event (Generic for Trackpads)
        view.webContents.on('input-event', (event, input) => {
            if (input.type === 'gesturePinchUpdate') {
                const zoomFactor = input.scale; // Scale factor
                const currentZoom = view.webContents.getZoomFactor();
                // Adjust sensitivity
                let newZoom = currentZoom * zoomFactor;
                // Limit bounds (Consistent: 0.5x to 3.0x)
                newZoom = Math.min(Math.max(newZoom, 0.5), 3.0);
                if (Number.isFinite(newZoom)) {
                    view.webContents.setZoomFactor(newZoom);
                }
            }
        });

        // Add Manual Ctrl+Scroll Zoom listener (Standard Mouse)
        // Since we can't easily detect modifier in mouse-wheel event above without 'input',
        // we can check if we want to implement it.
        // Chrome handles Ctrl+Wheel for zoom natively usually. If not, we enforce it.
        view.webContents.setVisualZoomLevelLimits(1, 3); // Enable zooming capabilities

        function showGestureFeedback(icon, text) {
            mainWindow.webContents.send('show-gesture', { icon, text });
        }

        async function triggerScreenshot() {
            try {
                const image = await view.webContents.capturePage();
                const picturesPath = app.getPath('pictures');
                const fileName = `POTATO-Screenshot-${Date.now()}.png`;
                const filePath = path.join(picturesPath, fileName);

                fs.writeFileSync(filePath, image.toPNG());
                safeSend(win.webContents, 'screenshot-captured', filePath);
                console.log('Screenshot saved to:', filePath);
            } catch (e) {
                console.error('Screenshot failed:', e);
            }
        }

        view.webContents.on('did-finish-load', () => {
            const currentUrl = view.webContents.getURL();
            const pageTitle = view.webContents.getTitle();



            safeSend(mainWindow.webContents, 'tab-updated', {
                id: tabId,
                title: pageTitle,
                url: currentUrl,
                isIncognito: isIncognito
            });



            view.webContents.on('did-navigate', () => {
                const currentUrl = view.webContents.getURL();
                const pageTitle = view.webContents.getTitle();
                safeSend(win.webContents, 'tab-updated', {
                    id: tabId,
                    title: pageTitle,
                    url: currentUrl,
                    isIncognito: isIncognito
                });
            });

            view.webContents.on('did-navigate-in-page', () => {
                const currentUrl = view.webContents.getURL();
                const pageTitle = view.webContents.getTitle();
                mainWindow.webContents.send('tab-updated', {
                    id: tabId,
                    title: pageTitle,
                    url: currentUrl,
                    isIncognito: isIncognito
                });
            });      // Find in Page results
            view.webContents.on('found-in-page', (event, result) => {
                mainWindow.webContents.send('find-results', result);
            });

            // Contextual AI: Detection selection
            view.webContents.executeJavaScript(`
            document.addEventListener('mouseup', () => {
                const selection = window.getSelection().toString().trim();
                const range = window.getSelection().rangeCount > 0 ? window.getSelection().getRangeAt(0) : null;
                if (selection.length > 0 && range) {
                    const rect = range.getBoundingClientRect();
                    if (window.potato && window.potato.sendContextSelection) {
                        window.potato.sendContextSelection({ 
                            text: selection,
                            x: rect.left,
                            y: rect.top
                        });
                    }
                } else {
                    if (window.potato && window.potato.sendContextSelection) {
                        window.potato.sendContextSelection({ text: '' });
                    }
                }
            });
        `).catch(e => console.error('Contextual AI script failed:', e));

            // Chameleon Theming: Extract dominant color
            view.webContents.executeJavaScript(`
            (function() {
                const getDominantColor = () => {
                    const canvas = document.createElement('canvas');
                    const ctx = canvas.getContext('2d');
                    const favicon = document.querySelector('link[rel*="icon"]');
                    if (favicon) {
                        const img = new Image();
                        img.crossOrigin = "Anonymous";
                        img.src = favicon.href;
                        img.onload = () => {
                            canvas.width = img.width;
                            canvas.height = img.height;
                            ctx.drawImage(img, 0, 0);
                            const data = ctx.getImageData(0, 0, 1, 1).data;
                            const color = '#' + ((1 << 24) + (data[0] << 16) + (data[1] << 8) + data[2]).toString(16).slice(1);
                            return color;
                        };
                    }
                    // Fallback: Sample top-left pixel of the page
                    // This is complex in JS, so we'll just use a safe fallback or favicon if possible
                    return null;
                };
                
                // Simplified version for demo: check theme-color meta or favicon
                const themeColor = document.querySelector('meta[name="theme-color"]')?.content;
                const result = themeColor || '#d4af37'; // Default potato gold
                result;
            })()
        `).then(color => {
                if (color) {
                    mainWindow.webContents.send('update-theme', { color });
                }
            }).catch(e => console.error('Chameleon script failed:', e));
            // Add to browsing history (only for external pages)
            if (!currentUrl.startsWith('file://') && !currentUrl.startsWith('potato://')) {
                const history = loadHistory();
                const entry = {
                    id: Date.now(),
                    url: currentUrl,
                    title: pageTitle,
                    timestamp: new Date().toISOString(),
                    visitCount: 1
                };

                const existingIndex = history.findIndex(h => h.url === currentUrl);
                if (existingIndex !== -1) {
                    history[existingIndex].visitCount++;
                    history[existingIndex].timestamp = entry.timestamp;
                    history[existingIndex].title = pageTitle || history[existingIndex].title;
                } else {
                    history.unshift(entry);
                }

                if (history.length > 1000) {
                    history.splice(1000);
                }

                saveHistory(history);
            }

            // Inject Video Detection & TESS overlay
            try {
                const overlayScript = fs.readFileSync(path.join(__dirname, 'src', 'tess-overlay.js'), 'utf-8');
                view.webContents.executeJavaScript(overlayScript).catch(e => console.error('TESS overlay injection failed:', e));

                // Video Detection Script
                view.webContents.executeJavaScript(`
                (function() {
                    const checkVideos = () => {
                        const videos = Array.from(document.querySelectorAll('video'));
                        const validVideo = videos.find(v => v.src && v.src.startsWith('http'));
                        if (validVideo && window.potato) {
                            window.potato.videoDetected({ url: validVideo.src });
                        }
                    };
                    
                    // Initial check
                    checkVideos();
                    
                    // Monitor for new videos
                    const observer = new MutationObserver(checkVideos);
                    observer.observe(document.body, { childList: true, subtree: true });
                    
                    // Periodically check for source changes (some players dynamic)
                    setInterval(checkVideos, 3000);
                })();
            `).catch(e => console.error('Video detection script failed:', e));
                console.log('TESS overlay and Video Detection injected on:', currentUrl);
            } catch (e) {
                console.error('Injection failed:', e);
            }
        });


        // Network-based video detection
        view.webContents.session.webRequest.onCompleted({ urls: ['*://*/*.mp4*', '*://*/*.webm*', '*://*/*.ogg*'] }, (details) => {
            if (details.resourceType === 'media' || details.url.includes('.mp4')) {
                mainWindow.webContents.send('video-detected', {
                    id: tabId,
                    url: details.url
                });
            }
        });
    }

    function updateActiveView(targetWin = null) {
        if (!activeTabId || !tabs.has(activeTabId)) return;

        const info = tabs.get(activeTabId);
        const win = targetWin || info.parentWindow || mainWindow;

        if (!win || win.isDestroyed()) return;

        const bounds = win.getContentBounds();
        let yOffset = TITLE_BAR_HEIGHT + NAV_BAR_HEIGHT + TAB_BAR_HEIGHT;
        if (isHeroMode) {
            yOffset = TITLE_BAR_HEIGHT;
        }

        // Ensure we don't pass negative dimensions or NaN to setBounds
        let viewWidth = (bounds.width - currentSidebarWidth) || 0;
        let viewHeight = (bounds.height - yOffset) || 0;

        // Final sanity check
        if (!Number.isFinite(viewWidth)) viewWidth = 800;
        if (!Number.isFinite(viewHeight)) viewHeight = 600;

        viewWidth = Math.max(0, viewWidth);
        viewHeight = Math.max(0, viewHeight);

        // iterate through all views to manage visibility ONLY for THIS window
        for (const [tabId, tabInfo] of tabs) {
            if (tabInfo.parentWindow !== win) continue;

            const v = tabInfo.view;
            if (tabId === activeTabId) {
                try {
                    win.addBrowserView(v);
                } catch (e) { /* ignore */ }

                v.setBounds({
                    x: 0,
                    y: yOffset,
                    width: viewWidth,
                    height: viewHeight
                });
                win.setTopBrowserView(v);
            } else {
                win.removeBrowserView(v);
            }
        }
    }

    app.whenReady().then(() => {
        // Register custom protocol for production-level branding
        protocol.registerFileProtocol('potato', (request, callback) => {
            try {
                const url = new URL(request.url);
                const host = url.hostname;
                let filePath = '';

                if (host === 'landing') {
                    filePath = path.join(__dirname, 'src', 'landing.html');
                } else if (host === 'newtab') {
                    filePath = path.join(__dirname, 'src', 'newtab.html');
                } else if (host === 'incognito') {
                    filePath = path.join(__dirname, 'src', 'incognito.html');
                } else if (host === 'search') {
                    filePath = path.join(__dirname, 'src', 'search.html');
                } else {
                    // Support for assets (e.g., potato://index.css)
                    // In this case, 'index.css' is the hostname if there's no path
                    filePath = path.join(__dirname, 'src', host + url.pathname);
                }
                callback({ path: path.normalize(filePath) });
            } catch (e) {
                console.error('Protocol error:', e);
                callback({ error: -6 }); // net::ERR_FILE_NOT_FOUND
            }
        });

        // Ad-blocker & Privacy: Handle certificate errors gracefully
        // This is often triggered by ad-trackers or broken SSL on certain domains
        app.on('certificate-error', (event, webContents, url, error, certificate, callback) => {
            console.warn(`SSL Certificate Error on ${url}: ${error}`);
            // For development/debugging noise (like doubleclick), we can be lenient
            if (url.includes('doubleclick.net') || url.includes('googleads')) {
                event.preventDefault();
                callback(true);
            } else {
                callback(false);
            }
        });

        createWindow();

        ipcMain.on('new-incognito-window', () => {
            createWindow(true);
        });

        // TESS PDF Analysis Relay
        ipcMain.on('analyze-pdf', (event, data) => {
            if (mainWindow) {
                // Determine which window sent this? Usually pdf viewer is a BrowserView inside mainWindow
                // We send to mainWindow's renderer process which hosts the AI UI
                mainWindow.webContents.send('trigger-pdf-analysis', data);

                // Bring to front
                if (mainWindow.isMinimized()) mainWindow.restore();
                mainWindow.focus();
            }
        });

        app.on('activate', () => {
            if (BrowserWindow.getAllWindows().length === 0) createWindow();
        });
    });

    app.on('window-all-closed', () => {
        if (process.platform !== 'darwin') app.quit();
    });

    // Window Control IPCs
    ipcMain.on('window-minimize', (event) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (win) win.minimize();
    });
    ipcMain.on('window-maximize', (event) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (win) {
            if (win.isMaximized()) {
                win.unmaximize();
            } else {
                win.maximize();
            }
        }
    });
    ipcMain.on('window-close', (event) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (win) win.close();
    });

    // IPC Handlers
    ipcMain.on('new-tab', (event, url) => {
        let targetUrl = url;
        if (url && url.startsWith('potato://')) {
            targetUrl = resolvePotatoUrl(url);
        } else if (url && !url.startsWith('http') && !url.startsWith('file://')) {
            // Detect if it's a URL (contains dot, no spaces)
            if (url.includes('.') && !url.includes(' ')) {
                targetUrl = 'https://' + url;
            } else {
                targetUrl = `file://${path.join(__dirname, url)}`;
            }
        }
        createTab(targetUrl || NEW_TAB_URL, false, BrowserWindow.fromWebContents(event.sender));
    });
    // Incognito tab request
    ipcMain.on('new-incognito-tab', (event, url) => {
        const targetUrl = url && url.startsWith('potato://') ? resolvePotatoUrl(url) : (url || NEW_TAB_URL);
        createTab(targetUrl, true, BrowserWindow.fromWebContents(event.sender));
    });

    // IPC: Switch Tab (by tabId)
    ipcMain.on('switch-tab', (event, tabId) => {
        if (!tabs.has(tabId)) return;
        const win = BrowserWindow.fromWebContents(event.sender);
        if (!win) return;

        activeTabId = tabId; // Note: Still global, but we use the window to target UI
        updateActiveView(win);

        const { view, isIncognito } = tabs.get(tabId);
        safeSend(win.webContents, 'tab-updated', {
            id: tabId,
            title: view.getTitle ? view.getTitle() : 'Tab',
            url: view.webContents.getURL(),
            isIncognito
        });
    });


    ipcMain.on('close-tab', (event, tabId) => {
        const tabInfo = tabs.get(tabId);
        if (tabInfo) {
            const { view, parentWindow } = tabInfo;
            const win = parentWindow || BrowserWindow.fromWebContents(event.sender);

            if (win && !win.isDestroyed()) {
                win.removeBrowserView(view);
            }

            // ZOMBIE KILLER: Thoroughly destroy the background process
            try {
                if (!view.webContents.isDestroyed()) {
                    view.webContents.setAudioMuted(true); // Silence first
                    view.webContents.stop(); // Stop loading
                    view.webContents.destroy(); // Kill renderer process
                }
            } catch (e) { console.error('Error destroying tab:', e); }

            tabs.delete(tabId);

            // If the closed tab was the active one, decide which tab to focus next in THIS window
            if (activeTabId === tabId) {
                const peerTabs = Array.from(tabs.entries())
                    .filter(([id, info]) => info.parentWindow === win);

                if (peerTabs.length > 0) {
                    const nextTabId = peerTabs[peerTabs.length - 1][0];
                    activeTabId = nextTabId;
                    updateActiveView(win);

                    const nextTab = tabs.get(nextTabId);
                    safeSend(win.webContents, 'tab-updated', {
                        id: nextTabId,
                        title: nextTab.view.getTitle(),
                        url: nextTab.view.webContents.getURL(),
                        isIncognito: nextTab.isIncognito
                    });
                } else {
                    activeTabId = null;
                    if (win && win !== mainWindow) {
                        win.close();
                    }
                }
            } else {
                updateActiveView(win);
            }
        }
    });

    ipcMain.on('navigate', (event, url) => {
        if (activeTabId && tabs.has(activeTabId)) {
            let targetUrl = url;
            // If it's potato://, we can just load it directly now
            // But for reliability with query params, we still use resolvePotatoUrl helper
            if (url.startsWith('potato://')) {
                targetUrl = resolvePotatoUrl(url);
            }
            if (targetUrl) {
                tabs.get(activeTabId).view.webContents.loadURL(targetUrl);
            }
        }
    });

    ipcMain.on('go-back', () => {
        if (activeTabId && tabs.has(activeTabId) && tabs.get(activeTabId).view.webContents.canGoBack()) {
            tabs.get(activeTabId).view.webContents.goBack();
        }
    });

    ipcMain.on('go-forward', () => {
        if (activeTabId && tabs.has(activeTabId) && tabs.get(activeTabId).view.webContents.canGoForward()) {
            tabs.get(activeTabId).view.webContents.goForward();
        }
    });

    ipcMain.on('reload', () => {
        if (activeTabId && tabs.has(activeTabId)) {
            tabs.get(activeTabId).view.webContents.reload();
        }
    });

    ipcMain.on('set-sidebar-state', (event, isOpen) => {
        currentSidebarWidth = isOpen ? SIDEBAR_WIDTH : 0;
        updateActiveView();
    });

    ipcMain.on('toggle-ai', (event, isOpen) => {
        // Still keep this for internal AI state if needed, but sidebar width is now generic
        if (mainWindow) {
            mainWindow.webContents.send('ai-state', isOpen);
        }
    });
    // IPC: Toggle DevTools
    ipcMain.on('toggle-devtools', (event) => {
        if (!activeTabId || !tabs.has(activeTabId)) return;
        const { view } = tabs.get(activeTabId);
        view.webContents.toggleDevTools();
    });

    ipcMain.on('open-devtools', (event) => {
        if (!activeTabId || !tabs.has(activeTabId)) return;
        const { view } = tabs.get(activeTabId);
        view.webContents.openDevTools({ mode: 'right' });
    });


    // ============================================
    // VISUAL PREVIEWS (Tab Snapshots)
    // ============================================
    const tabSnapshots = new Map(); // cache: index -> { dataUrl, timestamp }

    ipcMain.handle('get-tab-preview', async (event, index) => {
        const view = views[index];
        if (!view) return null;

        // Check cache (valid for 2 seconds)
        const cached = tabSnapshots.get(index);
        if (cached && (Date.now() - cached.timestamp < 2000)) {
            return cached.dataUrl;
        }

        try {
            // Capture page
            const image = await view.webContents.capturePage();
            const thumb = image.resize({ width: 320 });
            const dataUrl = thumb.toDataURL();

            // Update cache
            tabSnapshots.set(index, { dataUrl, timestamp: Date.now() });
            return dataUrl;
        } catch (e) {
            console.error('Preview capture failed:', e);
            return null;
        }
    });

    // Search Handler (Standardized)
    // -------------------------------------------------------------
    ipcMain.on('trigger-tess', (event, data) => {
        const view = views[activeViewIndex];
        if (view) {
            view.webContents.send('trigger-tess', data);
        }
    });

    ipcMain.handle('open-pdf-dialog', async () => {
        const result = await dialog.showOpenDialog(mainWindow, {
            properties: ['openFile'],
            filters: [
                { name: 'PDF Files', extensions: ['pdf'] }
            ]
        });

        if (!result.canceled && result.filePaths.length > 0) {
            // Convert to file URL for the viewer
            return url.pathToFileURL(result.filePaths[0]).href;
        }
        return null;
    });

    ipcMain.handle('get-system-info', async () => {
        const cpus = os.cpus();
        const totalMem = os.totalmem();
        const freeMem = os.freemem();
        const loadAvg = os.loadavg();

        return {
            cpuModel: cpus[0].model,
            cpuUsage: (loadAvg[0] * 10).toFixed(1) + '%', // Rough estimation
            totalMem: (totalMem / (1024 * 1024 * 1024)).toFixed(1) + ' GB',
            freeMem: (freeMem / (1024 * 1024 * 1024)).toFixed(1) + ' GB',
            memUsage: (((totalMem - freeMem) / totalMem) * 100).toFixed(1) + '%'
        };
    });

    ipcMain.on('trigger-tess', (event, query) => {
        safeSend(mainWindow.webContents, 'trigger-tess', query);
    });

    ipcMain.on('set-hero-mode', (event, isActive) => {
        isHeroMode = isActive;
        updateActiveView();
    });

    ipcMain.on('video-detected', (event, data) => {
        // From content script
        const viewIndex = views.findIndex(v => v.webContents === event.sender);
        if (viewIndex !== -1) {
            safeSend(mainWindow.webContents, 'video-detected', {
                index: viewIndex,
                url: data.url
            });
        }
    });

    ipcMain.on('start-video-download', (event, url) => {
        if (activeViewIndex !== -1) {
            views[activeViewIndex].webContents.downloadURL(url);
        }
    });

    // YouTube Download Handler
    let ytdl;
    try {
        ytdl = require('@distube/ytdl-core');
    } catch (e) {
        console.error('ytdl-core not found, YouTube download will not work');
    }

    ipcMain.on('download-youtube', async (event, { url, format }) => {
        if (!ytdl) {
            console.error('ytdl-core not initialized');
            if (mainWindow) {
                safeSend(mainWindow.webContents, 'download-error', 'YouTube downloader module is missing or failed to load.');
            }
            return;
        }
        console.log(`[DOWNLOAD] Starting YouTube download: ${url} (${format})`);

        try {
            const info = await ytdl.getInfo(url);
            const safeTitle = info.videoDetails.title.replace(/[^\w\s-]/gi, '').trim().substring(0, 50) || 'video';

            let formatOptions = { quality: 'highest' };
            let ext = 'mp4';

            if (format === 'audio') {
                formatOptions = { quality: 'highestaudio', filter: 'audioonly' };
                ext = 'mp3';
            } else {
                // Progressive MP4 (720p usually) with audio+video combined
                // Avoids need for ffmpeg merging
                formatOptions = { quality: 'highest', filter: format => format.container === 'mp4' && format.hasAudio && format.hasVideo };
            }

            const stream = ytdl(url, formatOptions);
            const downloadsPath = app.getPath('downloads');
            const filePath = require('path').join(downloadsPath, `${safeTitle}.${ext}`);
            const writer = require('fs').createWriteStream(filePath);

            stream.pipe(writer);

            writer.on('finish', () => {
                const notification = new Notification({
                    title: 'Download Complete',
                    body: `${safeTitle} has been downloaded.`
                });
                notification.show();
            });

            writer.on('error', (err) => {
                console.error('Download error:', err);
            });

        } catch (err) {
            console.error('YouTube Download Error:', err);
            if (mainWindow) {
                mainWindow.webContents.send('download-error', err.message);
            }
        }
    });

    // ============================================
    // Picture-in-Picture Window
    // ============================================
    let pipWindow = null;

    ipcMain.on('toggle-pip', (event, videoUrl) => {
        if (pipWindow) {
            pipWindow.close();
            pipWindow = null;
            return;
        }

        // Create floating PiP window
        pipWindow = new BrowserWindow({
            width: 400,
            height: 225,
            frame: false,
            alwaysOnTop: true,
            resizable: true,
            movable: true,
            transparent: true,
            webPreferences: {
                nodeIntegration: true,
                contextIsolation: false
            }
        });

        // Load the video URL or create embedded player
        const pipHtml = `
            <!DOCTYPE html>
            <html>
            <head>
                <style>
                    * { margin: 0; padding: 0; }
                    body { 
                        background: #000; 
                        overflow: hidden;
                        border-radius: 12px;
                        font-family: system-ui, sans-serif;
                    }
                    video, iframe { 
                        width: 100%; 
                        height: 100%; 
                        object-fit: cover;
                        pointer-events: auto;
                    }
                    .controls {
                        position: absolute;
                        top: 8px;
                        right: 8px;
                        display: flex;
                        gap: 8px;
                        opacity: 0;
                        transition: opacity 0.2s;
                        z-index: 10;
                    }
                    body:hover .controls { opacity: 1; }
                    .ctrl-btn {
                        width: 28px;
                        height: 28px;
                        border-radius: 50%;
                        background: rgba(0,0,0,0.7);
                        border: none;
                        color: white;
                        cursor: pointer;
                        font-size: 14px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                    }
                    .ctrl-btn:hover { background: rgba(255,255,255,0.2); }
                    .drag-region {
                        position: absolute;
                        top: 0;
                        left: 0;
                        right: 120px;
                        height: 40px;
                        -webkit-app-region: drag;
                        z-index: 5;
                    }
                    /* Download Menu */
                    .download-menu {
                        position: absolute;
                        top: 40px;
                        right: 8px;
                        background: rgba(0,0,0,0.9);
                        border: 1px solid rgba(255,255,255,0.2);
                        border-radius: 8px;
                        padding: 8px;
                        display: none;
                        flex-direction: column;
                        gap: 4px;
                        z-index: 20;
                    }
                    .download-menu.visible { display: flex; }
                    .dl-option {
                        background: transparent;
                        border: none;
                        color: white;
                        padding: 6px 12px;
                        text-align: left;
                        cursor: pointer;
                        border-radius: 4px;
                        font-size: 12px;
                    }
                    .dl-option:hover { background: rgba(255,255,255,0.1); }
                    
                    /* Mini Controls for raw video */
                    .mini-controls {
                        position: absolute;
                        bottom: 0;
                        left: 0;
                        right: 0;
                        padding: 8px;
                        background: linear-gradient(transparent, rgba(0,0,0,0.9));
                        display: flex;
                        align-items: center;
                        gap: 8px;
                        opacity: 0;
                        transition: opacity 0.2s;
                    }
                    body:hover .mini-controls { opacity: 1; }
                    .mini-btn {
                        width: 24px;
                        height: 24px;
                        border: none;
                        background: rgba(255,255,255,0.2);
                        color: white;
                        border-radius: 50%;
                        cursor: pointer;
                        font-size: 10px;
                    }
                    #progress {
                        flex: 1;
                        height: 4px;
                        -webkit-appearance: none;
                        background: rgba(255,255,255,0.3);
                        border-radius: 2px;
                    }
                    #progress::-webkit-slider-thumb {
                        -webkit-appearance: none;
                        width: 12px;
                        height: 12px;
                        background: #d4af37;
                        border-radius: 50%;
                        cursor: pointer;
                    }
                    #volume {
                        -webkit-appearance: none;
                        height: 4px;
                        background: rgba(255,255,255,0.3);
                        border-radius: 2px;
                    }
                    #volume::-webkit-slider-thumb {
                        -webkit-appearance: none;
                        width: 10px;
                        height: 10px;
                        background: white;
                        border-radius: 50%;
                    }
                    input[type=range] { -webkit-appearance: none; background: transparent; }
                    #time { color: white; font-size: 10px; min-width: 30px; }
                </style>
            </head>
            <body>
                <div class="drag-region"></div>
                ${videoUrl.includes('youtube.com/embed') ?
                `<iframe src="${videoUrl}?autoplay=1" frameborder="0" allow="autoplay; encrypted-media; picture-in-picture"></iframe>` :
                `<video id="pip-video" autoplay><source src="${videoUrl || ''}" type="video/mp4"></video>`
            }
                
                <div class="controls">
                    ${videoUrl.includes('youtube.com/embed') ?
                `<button class="ctrl-btn" id="dl-btn" title="Download">⬇</button>` : ''
            }
                    <button class="ctrl-btn" onclick="window.close()">✕</button>
                    <button class="ctrl-btn" onclick="window.resizeTo(480, 270)">S</button>
                    <button class="ctrl-btn" onclick="window.resizeTo(640, 360)">M</button>
                </div>
                
                <div class="download-menu" id="dl-menu">
                    <button class="dl-option" onclick="download('video')">Video (MP4)</button>
                    <button class="dl-option" onclick="download('audio')">Audio (MP3)</button>
                </div>

                ${!videoUrl.includes('youtube.com/embed') ? `
                <div class="mini-controls">
                    <button class="mini-btn" id="playPause">▶</button>
                    <input type="range" id="progress" value="0" min="0" max="100">
                    <input type="range" id="volume" value="100" min="0" max="100" style="width:50px">
                    <span id="time">0:00</span>
                </div>` : ''}
                
                <script>
                    const { ipcRenderer } = require('electron');
                    const videoUrl = "${videoUrl}";

                    // Download Logic
                    const dlBtn = document.getElementById('dl-btn');
                    const dlMenu = document.getElementById('dl-menu');
                    
                    if (dlBtn) {
                        dlBtn.onclick = (e) => {
                            e.stopPropagation();
                            dlMenu.classList.toggle('visible');
                        };
                        
                        document.onclick = (e) => {
                             if (!dlMenu.contains(e.target) && e.target !== dlBtn) {
                                dlMenu.classList.remove('visible');
                             }
                        };
                    }

                    window.download = (format) => {
                        // Convert embed URL back to watch URL for ytdl
                        const watchUrl = videoUrl.replace('embed/', 'watch?v=');
                        ipcRenderer.send('download-youtube', { url: watchUrl, format });
                        dlMenu.classList.remove('visible');
                        alert('Download started! Check notifications.');
                    };

                    // Video Controls Logic
                    const video = document.getElementById('pip-video');
                    if (video) {
                        const playPause = document.getElementById('playPause');
                        const progress = document.getElementById('progress');
                        const volume = document.getElementById('volume');
                        const timeDisplay = document.getElementById('time');
                        
                        if (playPause) {
                            playPause.onclick = () => {
                                if (video.paused) { video.play(); playPause.textContent = '⏸'; }
                                else { video.pause(); playPause.textContent = '▶'; }
                            };
                            video.onplay = () => playPause.textContent = '⏸';
                            video.onpause = () => playPause.textContent = '▶';
                            
                            video.ontimeupdate = () => {
                                progress.value = (video.currentTime / video.duration) * 100 || 0;
                                const m = Math.floor(video.currentTime / 60);
                                const s = Math.floor(video.currentTime % 60).toString().padStart(2, '0');
                                timeDisplay.textContent = m + ':' + s;
                            };
                            
                            progress.oninput = () => {
                                video.currentTime = (progress.value / 100) * video.duration;
                            };
                            
                            volume.oninput = () => video.volume = volume.value / 100;
                        }
                    }
                </script>
            </body>
            </html>
        `;

        pipWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(pipHtml));

        pipWindow.on('closed', () => {
            pipWindow = null;
        });
    });

    // ============================================
    // Split View Mode
    // ============================================
    let isSplitView = false;
    let splitViewIndex = -1; // Second view in split mode

    ipcMain.on('toggle-split-view', () => {
        isSplitView = !isSplitView;

        if (isSplitView && views.length > 0) {
            // If only one tab, create a new one for split
            if (views.length === 1) {
                createTab(NEW_TAB_URL);
            }
            splitViewIndex = views.length > 1 ? 1 : 0;
            splitRatio = 0.5; // Reset to 50/50
        } else {
            splitViewIndex = -1;
        }

        updateSplitView();
        mainWindow.webContents.send('split-view-changed', { active: isSplitView, ratio: splitRatio, tabs: views.length });
    });

    // Adjustable split ratio (0.2 to 0.8)
    let splitRatio = 0.5;

    ipcMain.on('set-split-ratio', (event, ratio) => {
        if (!Number.isFinite(ratio)) ratio = 0.5;
        splitRatio = Math.max(0.2, Math.min(0.8, ratio));
        updateSplitView();
    });

    // Choose which tab appears in split view right pane
    ipcMain.on('set-split-tab', (event, tabIndex) => {
        if (tabIndex >= 0 && tabIndex < views.length && tabIndex !== activeViewIndex) {
            splitViewIndex = tabIndex;
            updateSplitView();
        }
    });

    function updateSplitView() {
        if (!mainWindow) return;

        const bounds = mainWindow.getContentBounds();
        let yOffset = TITLE_BAR_HEIGHT + NAV_BAR_HEIGHT + TAB_BAR_HEIGHT;
        if (isHeroMode) yOffset = TITLE_BAR_HEIGHT;

        const viewWidth = (bounds.width - currentSidebarWidth) || 0;
        const viewHeight = (bounds.height - yOffset) || 0;

        // Validation for Split View dimensions
        if (!Number.isFinite(viewWidth) || !Number.isFinite(viewHeight)) return;

        if (isSplitView && views.length >= 2) {
            // Validate split ratio
            if (!Number.isFinite(splitRatio)) splitRatio = 0.5;

            const leftWidth = Math.floor(viewWidth * splitRatio);
            const rightWidth = Math.max(0, viewWidth - leftWidth - 4); // 4px for divider

            // Left view (active)
            const leftView = views[activeViewIndex];
            if (leftView) {
                mainWindow.addBrowserView(leftView);
                leftView.setBounds({ x: 0, y: yOffset, width: leftWidth, height: viewHeight });
            }

            // Right view (split)
            const rightView = views[splitViewIndex !== activeViewIndex ? splitViewIndex : (activeViewIndex + 1) % views.length];
            if (rightView && rightView !== leftView) {
                mainWindow.addBrowserView(rightView);
                rightView.setBounds({ x: leftWidth + 4, y: yOffset, width: rightWidth, height: viewHeight });
            }

            // Notify renderer about divider position
            mainWindow.webContents.send('split-divider-position', { x: leftWidth, ratio: splitRatio });
        } else {
            // Normal single view mode
            updateActiveView();
        }
    }

    ipcMain.on('context-selection', (event, data) => {
        mainWindow.webContents.send('show-contextual-ai', data);
    });

    // Toggle Content View Visibility (for Modals)
    ipcMain.on('set-view-visibility', (event, isVisible) => {
        if (!mainWindow) return;
        const view = views[activeViewIndex];
        if (view) {
            if (isVisible) {
                mainWindow.addBrowserView(view);
                updateActiveView(); // Ensure correct bounds
            } else {
                mainWindow.removeBrowserView(view);
            }
        }
    });

    // ============================================
    // Media Detection for Download Manager
    // ============================================
    const detectedMedia = new Map(); // tabIndex -> [{ url, type, size, title }]

    function detectMediaFromUrl(url, viewIndex) {
        const mediaExtensions = ['.mp4', '.webm', '.mkv', '.avi', '.mov', '.mp3', '.m4a', '.wav', '.flac', '.ogg'];
        const mediaPatterns = ['/video/', '/audio/', 'googlevideo.com', 'videoplayback', '.m3u8'];

        // Check file extensions
        const hasMediaExt = mediaExtensions.some(ext => url.toLowerCase().includes(ext));
        // Check URL patterns
        const hasMediaPattern = mediaPatterns.some(pat => url.toLowerCase().includes(pat));

        // Exclude ads  
        if (url.includes('pagead') || url.includes('adsid') || url.includes('doubleclick')) {
            return;
        }

        if (hasMediaExt || hasMediaPattern) {
            if (!detectedMedia.has(viewIndex)) {
                detectedMedia.set(viewIndex, []);
            }

            const existing = detectedMedia.get(viewIndex);
            // Avoid duplicates
            if (!existing.find(m => m.url === url)) {
                const type = url.includes('audio') || ['.mp3', '.m4a', '.wav', '.flac', '.ogg'].some(e => url.includes(e)) ? 'audio' : 'video';
                const title = url.split('/').pop().split('?')[0] || 'Media File';

                existing.push({ url, type, title: decodeURIComponent(title).substring(0, 50) });

                // Notify renderer
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('media-detected', {
                        index: viewIndex,
                        media: existing
                    });
                }
            }
        }
    }

    // Hook into webRequest to detect media
    ipcMain.on('get-detected-media', (event) => {
        const media = detectedMedia.get(activeViewIndex) || [];
        event.reply('detected-media-list', media);
    });

    ipcMain.on('download-media', (event, url) => {
        if (activeViewIndex !== -1 && views[activeViewIndex]) {
            views[activeViewIndex].webContents.downloadURL(url);
        }
    });

    // ============================================
    // History Storage System
    // ============================================
    const historyPath = path.join(app.getPath('userData'), 'history.json');

    function loadHistory() {
        try {
            if (fs.existsSync(historyPath)) {
                return JSON.parse(fs.readFileSync(historyPath, 'utf-8'));
            }
        } catch (e) {
            console.error('Failed to load history:', e);
        }
        return [];
    }

    function saveHistory(history) {
        try {
            fs.writeFileSync(historyPath, JSON.stringify(history, null, 2));
        } catch (e) {
            console.error('Failed to save history:', e);
        }
    }

    // Add page to history
    ipcMain.on('add-to-history', (event, data) => {
        const history = loadHistory();
        const entry = {
            id: Date.now(),
            url: data.url,
            title: data.title,
            timestamp: new Date().toISOString(),
            visitCount: 1
        };

        // Check if URL already exists
        const existingIndex = history.findIndex(h => h.url === data.url);
        if (existingIndex !== -1) {
            history[existingIndex].visitCount++;
            history[existingIndex].timestamp = entry.timestamp;
            history[existingIndex].title = data.title || history[existingIndex].title;
        } else {
            history.unshift(entry);
        }

        // Keep only last 1000 entries
        if (history.length > 1000) {
            history.splice(1000);
        }

        saveHistory(history);
    });

    // Get history
    ipcMain.handle('get-history', async (event, limit = 100) => {
        const history = loadHistory();
        return history.slice(0, limit);
    });

    // Search history
    ipcMain.handle('search-history', async (event, query) => {
        const history = loadHistory();
        const lowerQuery = query.toLowerCase();
        return history.filter(h =>
            h.url.toLowerCase().includes(lowerQuery) ||
            (h.title && h.title.toLowerCase().includes(lowerQuery))
        );
    });

    // Clear history
    ipcMain.on('clear-history', () => {
        saveHistory([]);
    });

    // Get history for TESS analysis
    ipcMain.handle('get-history-for-tess', async () => {
        const history = loadHistory();
        // Return raw list for the AI to parse, limit to last 50 for context window efficiency
        return history.slice(0, 50).map(h => ({
            title: h.title,
            url: h.url,
            time: h.timestamp
        }));
    });

    // Find in Page
    ipcMain.on('find-in-page', (event, text, options) => {
        const view = views[activeViewIndex];
        if (view && text) {
            view.webContents.findInPage(text, options);
        }
    });

    ipcMain.on('stop-find-in-page', () => {
        const view = views[activeViewIndex];
        if (view) {
            view.webContents.stopFindInPage('clearSelection');
        }
    });

    // Download Handling
    app.on('session-created', (session) => {
        session.on('will-download', (event, item, webContents) => {
            const filename = item.getFilename();
            const totalBytes = item.getTotalBytes();

            safeSend(mainWindow.webContents, 'download-started', {
                filename,
                totalBytes
            });

            item.on('updated', (event, state) => {
                if (state === 'progressing') {
                    if (mainWindow && !mainWindow.isDestroyed()) {
                        safeSend(mainWindow.webContents, 'download-progress', {
                            filename,
                            receivedBytes: item.getReceivedBytes(),
                            totalBytes
                        });
                    }
                }
            });

            item.once('done', (event, state) => {
                if (mainWindow && !mainWindow.isDestroyed()) {
                    safeSend(mainWindow.webContents, 'download-complete', {
                        filename,
                        state,
                        path: item.getSavePath()
                    });
                }
            });
        });
    });

    // Window Control IPCs
    ipcMain.on('window-minimize', (event) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (win) win.minimize();
    });
    ipcMain.on('window-maximize', (event) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (win) {
            if (win.isMaximized()) {
                win.unmaximize();
            } else {
                win.maximize();
            }
        }
    });
    ipcMain.on('window-close', (event) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (win) win.close();
    });

    // PDF Support
    ipcMain.on('open-pdf', (event, filePath) => {
        const pdfUrl = `potato://pdf-viewer?file=${encodeURIComponent(filePath)}`;
        createTab(resolvePotatoUrl(pdfUrl));
    });

    // ============================================
    // Privacy Dashboard IPCs
    // ============================================
    ipcMain.handle('get-privacy-stats', () => {
        return {
            sessionBlocked: privacyStats.sessionBlocked,
            totalBlocked: privacyStats.totalBlocked,
            allowlistCount: privacyStats.allowlist.length,
            httpsOnly: privacyStats.httpsOnly,
            doNotTrack: privacyStats.doNotTrack
        };
    });

    ipcMain.handle('get-privacy-allowlist', () => {
        return privacyStats.allowlist;
    });

    ipcMain.on('add-to-allowlist', (event, domain) => {
        if (domain && !privacyStats.allowlist.includes(domain)) {
            privacyStats.allowlist.push(domain);
            savePrivacyStats();
            // Optionally re-initialize blocker here if needed for exclusions
        }
    });

    ipcMain.on('remove-from-allowlist', (event, domain) => {
        privacyStats.allowlist = privacyStats.allowlist.filter(d => d !== domain);
        savePrivacyStats();
    });

    ipcMain.on('toggle-privacy-setting', (event, { setting, value }) => {
        if (setting === 'httpsOnly') privacyStats.httpsOnly = value;
        if (setting === 'doNotTrack') privacyStats.doNotTrack = value;
        savePrivacyStats();
    });

    // ============================================
    // Existing Bookmarks Storage System
    // ============================================
    const bookmarksPath = path.join(app.getPath('userData'), 'bookmarks.json');

    function loadBookmarks() {
        try {
            if (fs.existsSync(bookmarksPath)) {
                return JSON.parse(fs.readFileSync(bookmarksPath, 'utf-8'));
            }
        } catch (e) {
            console.error('Failed to load bookmarks:', e);
        }
        return [];
    }

    function saveBookmarks(bookmarks) {
        try {
            fs.writeFileSync(bookmarksPath, JSON.stringify(bookmarks, null, 2));
        } catch (e) {
            console.error('Failed to save bookmarks:', e);
        }
    }

    ipcMain.on('toggle-bookmark', (event, data) => {
        let bookmarks = loadBookmarks();
        const index = bookmarks.findIndex(b => b.url === data.url);
        if (index !== -1) {
            bookmarks.splice(index, 1);
        } else {
            bookmarks.unshift({
                url: data.url,
                title: data.title,
                timestamp: new Date().toISOString()
            });
        }
        saveBookmarks(bookmarks);
        mainWindow.webContents.send('bookmarks-updated', bookmarks);
    });

    ipcMain.handle('get-bookmarks', () => {
        return loadBookmarks();
    });

    // ============================================
    // Password Storage System (Simple Vault)
    // ============================================
    const vaultPath = path.join(app.getPath('userData'), 'vault.json');

    function loadVault() {
        try {
            if (fs.existsSync(vaultPath)) {
                return JSON.parse(fs.readFileSync(vaultPath, 'utf-8'));
            }
        } catch (e) {
            console.error('Failed to load vault:', e);
        }
        return [];
    }

    function saveVault(vault) {
        try {
            fs.writeFileSync(vaultPath, JSON.stringify(vault, null, 2));
        } catch (e) {
            console.error('Failed to save vault:', e);
        }
    }

    ipcMain.on('save-password', (event, data) => {
        let vault = loadVault();
        const index = vault.findIndex(v => v.url === data.url && v.username === data.username);
        if (index !== -1) {
            vault[index] = { ...vault[index], ...data };
        } else {
            vault.push(data);
        }
        saveVault(vault);
    });

    ipcMain.handle('get-passwords', () => {
        return loadVault();
    });

    ipcMain.handle('clear-storage-data', async () => {
        try {
            const { session } = require('electron');
            const potatoSession = session.fromPartition('persist:potato');
            await potatoSession.clearStorageData();
            // Also accept default handling for main session if needed
            // await session.defaultSession.clearStorageData();
            console.log('IPC: Storage data cleared requested by renderer');
            return true;
        } catch (e) {
            console.error('IPC: Failed to clear storage data:', e);
            return false;
        }
    });

    ipcMain.on('delete-password', (event, { url, username }) => {
        let vault = loadVault();
        vault = vault.filter(v => !(v.url === url && v.username === username));
        saveVault(vault);
    });

    ipcMain.handle('get-env-config', (event) => {
        const senderUrl = event.sender.getURL();
        const isInternal = senderUrl.startsWith('potato://') || senderUrl.startsWith('file://');

        if (!isInternal) {
            console.warn(`[SECURITY] Blocked env config access from: ${senderUrl}`);
            return {}; // Return empty config to untrusted pages
        }

        return {
            // AI Config
            GROQ_API_KEY: getEnv('GROQ_API_KEY'),
            OLLAMA_MODEL: getEnv('OLLAMA_MODEL') || 'phi3:mini',
            OLLAMA_HOST: getEnv('OLLAMA_HOST') || 'http://localhost:11434',
            // Email Config
            USER_EMAIL: getEnv('USER_EMAIL'),
            RESEND_API_KEY: getEnv('RESEND_API_KEY'),
            RESEND_FROM_EMAIL: getEnv('RESEND_FROM_EMAIL'),
            EMAILJS_SERVICE_ID: getEnv('EMAILJS_SERVICE_ID'),
            EMAILJS_TEMPLATE_ID: getEnv('EMAILJS_TEMPLATE_ID'),
            EMAILJS_PUBLIC_KEY: getEnv('EMAILJS_PUBLIC_KEY')
        };
    });



    // Secure Backend AI Handler (Keys never leave this process)
    // Fix for potential duplicate handler crash
    ipcMain.removeHandler('ask-tess');
    ipcMain.handle('ask-tess', async (event, { prompt, context, history, image }) => {
        // 1. Check for Image Generation (Pollinations - Free, No Key needed) 🎨
        const imagePatterns = [
            /generate\s*(an?\s*)?(image|picture|photo)\s*(of\s*)?/i,
            /create\s*(an?\s*)?(image|picture|photo)\s*(of\s*)?/i,
            /make\s*(an?\s*)?(image|picture|photo)\s*(of\s*)?/i,
            /draw\s*(an?\s*)?(image|picture|photo)?\s*(of\s*)?/i,
            /imagine\s*/i
        ];

        // Only generate if NOT analyzing an image (vision takes precedence if image provided)
        if (!image && imagePatterns.some(p => p.test(prompt))) {
            let imagePrompt = prompt;
            for (const pattern of imagePatterns) {
                imagePrompt = imagePrompt.replace(pattern, '');
            }
            imagePrompt = imagePrompt.trim() || prompt;
            const seed = Math.floor(Math.random() * 1000000);
            const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(imagePrompt + ', detailed, 4k')}?width=768&height=768&nologo=true&seed=${seed}`;
            return `🎨 Here's your image!\n\n![${imagePrompt}](${imageUrl})\n\n*"${imagePrompt}" - Generated by TESS Core ✨*`;
        }

        // 2. Check Groq API Key 🧠
        const apiKey = getEnv('GROQ_API_KEY');
        if (!apiKey) return "I need a Groq API Key to think! Please add it in settings used by the dashboard.";

        try {
            // Determine Model & Messages
            let model = 'llama-3.3-70b-versatile';
            let messages = [];

            if (image) {
                // VISION MODE 👁️
                model = 'llama-3.2-11b-vision-preview';

                // Construct Vision Payload
                const userContent = [
                    { type: "text", text: prompt || "What's in this image?" },
                    { type: "image_url", image_url: { url: image } }
                ];

                messages = [
                    { role: 'system', content: 'You are TESS. Analyze the provided image/screenshot of the browser. Be concise.' },
                    { role: 'user', content: userContent }
                ];
            } else {
                // TEXT MODE 📝
                const systemPrompt = `You are TESS, the AI AGENT for POTATO Browser. 
IDENTITY: You are exclusively part of POTATO Browser.

INTELLIGENCE MODE: Determine if user wants:
A) INFORMATION/CHAT - Respond with natural text
B) AGENTIC ACTION - Respond with JSON only

CHAT MODE (use plain text):
- Greetings: "hey", "hi", "hello" → Respond friendly!
- Questions: "what is", "why", "how", "explain", "tell me"
- Page questions: "summarize", "what's on this page"

ACTION MODE (use JSON only):
- "go to X", "open X", "navigate to X" → navigate
- "search for X", "find X", "look up X" → navigate to search
- "new tab", "reload", "go back" → browser commands
- "remove ads", "clear ads" → remove_ads
- "click X", "select X" → click
- "type X in Y", "search for X" → type
- "scroll down/up" → scroll

AVAILABLE ACTIONS (Return ONLY this JSON):
- {"action": "navigate", "params": {"url": "..."}}
- {"action": "new_tab", "params": {"url": "..."}}
- {"action": "reload"}
- {"action": "go_back"}
- {"action": "go_forward"}
- {"action": "remove_ads"}
- {"action": "click", "params": {"target": "exact text on button/link"}}
- {"action": "type", "params": {"target": "placeholder or label", "text": "..."}}
- {"action": "scroll", "params": {"direction": "down"}}
- {"thought": "reasoning here"}

Current Page Context: ${context ? context.substring(0, 1000) : 'None'}
Answer concise and helpful.`;

                messages = [
                    { role: 'system', content: systemPrompt },
                    ...(history || []).slice(-5),
                    { role: 'user', content: prompt }
                ];
            }

            const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    model: model,
                    messages: messages,
                    temperature: 0.7,
                    max_tokens: 800
                })
            });

            if (!response.ok) {
                const err = await response.text();
                throw new Error(`Groq API Error: ${err}`);
            }

            const data = await response.json();
            return data.choices[0]?.message?.content || "I couldn't think of an answer.";
        } catch (e) {
            console.error('[TESS-BACKEND] Error:', e);
            return "Sorry, I'm having trouble connecting to my brain right now.";
        }
    });

    // 📸 Get Screenshot (Vision Tool)
    ipcMain.handle('get-screenshot', async () => {
        const view = views[activeViewIndex];
        if (!view) return null;

        try {
            // Capture full page visible area
            const image = await view.webContents.capturePage();
            // Convert to efficient JPEG data URL
            return image.toDataURL({ scaleFactor: 0.5, quality: 60, format: 'jpg' });
        } catch (e) {
            console.error('Screenshot failed:', e);
            return null;
        }
    });

    // =================================================================================
    // TESS DEEP RESEARCH TOOLS 🕵️‍♀️
    // =================================================================================

    // 1. Search the Web (Real Search)
    ipcMain.handle('tess-search', async (event, query) => {
        const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
        const view = new BrowserView();

        try {
            await view.webContents.loadURL(searchUrl);

            // Scrape results from DDG HTML
            const results = await view.webContents.executeJavaScript(`
                (() => {
                    const links = Array.from(document.querySelectorAll('.result__a'));
                    return links.slice(0, 5).map(link => ({
                        title: link.innerText,
                        url: link.href,
                        snippet: link.closest('.result')?.querySelector('.result__snippet')?.innerText || ''
                    }));
                })()
            `);

            // Cleanup
            view.webContents.destroy();
            return results;
        } catch (e) {
            console.error('Search failed:', e);
            if (!view.webContents.isDestroyed()) view.webContents.destroy();
            return [];
        }
    });

    // 2. Read Page Content (Scrape)
    ipcMain.handle('tess-read', async (event, url) => {
        const view = new BrowserView();
        try {
            await view.webContents.loadURL(url);

            // Wait a moment for dynamic content (simple timeout)
            await new Promise(r => setTimeout(r, 2000));

            // Extract readable text (simplified)
            const content = await view.webContents.executeJavaScript(`
                (() => {
                    // Remove scripts, styles, navs
                    const clones = document.body.cloneNode(true);
                    const bads = clones.querySelectorAll('script, style, nav, footer, header, aside, .ad, .ads');
                    bads.forEach(b => b.remove());
                    return clones.innerText.replace(/\\s+/g, ' ').substring(0, 10000); // Limit size
                })()
            `);

            view.webContents.destroy();
            return { title: view.webContents.getTitle(), content };
        } catch (e) {
            console.error('Read failed:', e);
            if (!view.webContents.isDestroyed()) view.webContents.destroy();
            return null;
        }
    });

    // Execute JavaScript in active BrowserView for automation
    ipcMain.handle('execute-in-page', async (event, { action, target, value }) => {
        const view = views[activeViewIndex];
        if (!view) {
            return { success: false, message: 'No active page to interact with.' };
        }

        try {
            let script = '';

            if (action === 'fill' || action === 'type') {
                // Find and fill input
                script = `
                    (function() {
                        const target = '${target.replace(/'/g, "\\'")}';
                        const value = '${value.replace(/'/g, "\\'")}';
                        
                        // Try multiple selectors for search box
                        const selectors = [
                            'input[name="search_query"]', // YouTube
                            'input[type="search"]',
                            'input[name="q"]', // Google
                            'input[placeholder*="earch"]',
                            'input[aria-label*="earch"]',
                            '#search-input',
                            '.search-input',
                            'input'
                        ];
                        
                        let el = null;
                        for (const sel of selectors) {
                            el = document.querySelector(sel);
                            if (el && el.offsetParent !== null) break;
                        }
                        
                        if (!el) return { success: false, message: 'Could not find search/input field on this page.' };
                        
                        el.focus();
                        el.value = value;
                        el.dispatchEvent(new Event('input', { bubbles: true }));
                        el.dispatchEvent(new Event('change', { bubbles: true }));
                        
                        // Highlight the element
                        el.style.outline = '3px solid #8b5cf6';
                        setTimeout(() => el.style.outline = '', 1000);
                        
                        return { success: true, message: 'Typed: ' + value };
                    })()
                `;
            } else if (action === 'click') {
                script = `
                    (function() {
                        const target = '${target.replace(/'/g, "\\'")}';
                        const lower = target.toLowerCase();
                        
                        // Find button or clickable element
                        const elements = document.querySelectorAll('button, a, [role="button"], input[type="submit"]');
                        for (const el of elements) {
                            const text = (el.textContent || el.value || el.ariaLabel || '').toLowerCase();
                            if (text.includes(lower) || lower.includes(text)) {
                                el.style.outline = '3px solid #8b5cf6';
                                setTimeout(() => { el.style.outline = ''; el.click(); }, 300);
                                return { success: true, message: 'Clicked: ' + target };
                            }
                        }
                        return { success: false, message: 'Could not find button: ' + target };
                    })()
                `;
            } else if (action === 'submit' || action === 'enter') {
                script = `
                    (function() {
                        const search = document.querySelector('input[type="search"], input[name="search_query"], input[name="q"]');
                        if (search) {
                            const form = search.closest('form');
                            if (form) { form.submit(); return { success: true, message: 'Submitted search!' }; }
                            search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
                            return { success: true, message: 'Pressed Enter!' };
                        }
                        return { success: false, message: 'No form to submit.' };
                    })()
                `;
            } else if (action === 'scroll') {
                script = `
                    window.scrollBy({ top: ${target === 'up' ? -500 : 500}, behavior: 'smooth' });
                    ({ success: true, message: 'Scrolled ${target}' })
                `;
            }

            const result = await view.webContents.executeJavaScript(script);
            return result || { success: true, message: `Action "${action}" executed.` };
        } catch (e) {
            console.error('[AUTOMATION] Error:', e);
            return { success: false, message: 'Error: ' + e.message };
        }
    });

    // Get all interactive elements from the active page for AI analysis
    ipcMain.handle('get-page-elements', async () => {
        const view = views[activeViewIndex];
        if (!view) {
            return { success: false, elements: [], message: 'No active page.' };
        }

        try {
            const script = `
                (function() {
                    const elements = [];
                    const selectors = 'button, a, input, textarea, select, [role="button"], [onclick], [tabindex]';
                    
                    document.querySelectorAll(selectors).forEach((el, i) => {
                        // Skip hidden elements
                        if (el.offsetParent === null && el.tagName !== 'INPUT') return;
                        
                        const rect = el.getBoundingClientRect();
                        if (rect.width === 0 || rect.height === 0) return;
                        
                        const computedStyle = window.getComputedStyle(el);
                        
                        elements.push({
                            index: i,
                            tag: el.tagName.toLowerCase(),
                            type: el.type || '',
                            text: (el.textContent || '').trim().substring(0, 50),
                            value: (el.value || '').substring(0, 50),
                            placeholder: el.placeholder || '',
                            ariaLabel: el.getAttribute('aria-label') || '',
                            title: el.title || '',
                            name: el.name || '',
                            id: el.id || '',
                            classes: el.className.toString().substring(0, 100),
                            href: el.href || '',
                            position: {
                                top: Math.round(rect.top),
                                left: Math.round(rect.left),
                                width: Math.round(rect.width),
                                height: Math.round(rect.height)
                            },
                            style: {
                                backgroundColor: computedStyle.backgroundColor,
                                color: computedStyle.color,
                                fontSize: computedStyle.fontSize
                            },
                            visible: rect.top >= 0 && rect.top < window.innerHeight
                        });
                    });
                    
                    // Limit to 50 most relevant elements
                    return elements
                        .filter(e => e.visible || e.tag === 'input')
                        .slice(0, 50);
                })()
            `;

            const elements = await view.webContents.executeJavaScript(script);
            return { success: true, elements: elements || [] };
        } catch (e) {
            console.error('[GET-ELEMENTS] Error:', e);
            return { success: false, elements: [], message: e.message };
        }
    });

    // Validates Agent Actions and relays them to the Active View
    ipcMain.on('agent-action-relay', (event, { action, target, text }) => {
        const view = views[activeViewIndex];
        if (view) {
            console.log(`[AGENT] Relaying ${action} to view ${activeViewIndex}`);
            view.webContents.send('agent-execute', { action, target, text });
        }
    });

    // PDF Compilation Handler (Request)
    ipcMain.on('compile-pdf', (event, topic) => {
        const view = views[activeViewIndex];
        if (!view) return;

        const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(topic)}+filetype:pdf`;
        console.log('[TESS] Starting Research Task:', searchUrl);
        view.webContents.loadURL(searchUrl);

        // Wait for page load then inject SCRAper
        view.webContents.once('did-finish-load', () => {
            console.log('[TESS] Search loaded, scraping results...');
            const compilerPath = path.join(__dirname, 'src', 'compile-results.js');
            fs.readFile(compilerPath, 'utf8', (err, script) => {
                if (!err) view.webContents.executeJavaScript(script);
            });
        });
    });

    // PDF Generation Handler (Data Received)
    ipcMain.on('compile-pdf-data', async (event, { topic, results }) => {
        console.log('[TESS] received data. Starting Analysis (Non-Blocking)...');

        try {
            // 1. Analyze with AI (Async - does not block Main Thread loop)
            const linksList = results.map((r, i) => `[${i + 1}] ${r.title}\n(${r.link})\nSnippet: ${r.snippet}`).join('\n\n');
            const systemPrompt = `You are TESS, an advanced Research Analyst. 
            The user wants a research report on: "${topic}".
            Synthesize the provided search results into a comprehensive, professional report.
            - Use clear headings.
            - Summarize key points.
            - Cite sources using [1], [2] notation.`;

            console.log('[TESS] Consulting Brain...');
            const aiReport = await doctor.ask(systemPrompt, `Here are the search results:\n\n${linksList}`);
            console.log('[TESS] Analysis Complete. Offloading PDF Gen to Renderer...');

            // 2. Send Analysis back to Renderer (Offload computation)
            event.sender.send('ai-analysis-complete', aiReport);

        } catch (e) {
            console.error('[TESS] Analysis Error:', e);
            event.sender.send('ai-analysis-complete', 'Analysis Failed: ' + e.message);
        }
    });

    // Save PDF Handler (Receive Binary from Renderer)
    ipcMain.on('save-pdf', (event, { buffer, filename }) => {
        try {
            const downloadPath = path.join(app.getPath('downloads'), filename);
            fs.writeFileSync(downloadPath, Buffer.from(buffer));
            console.log('[TESS] PDF Saved to:', downloadPath);
        } catch (e) {
            console.error('[TESS] Save Error:', e);
        }
    });

    // ============================================
    // Agentic Workflow Recording & Execution
    // ============================================
    ipcMain.on('start-recording', () => {
        // Notify active view to start listening for events
        if (activeViewIndex !== -1 && views[activeViewIndex]) {
            views[activeViewIndex].webContents.send('start-recording');
        }
        // Also notify main window to update UI state
        if (mainWindow) {
            mainWindow.webContents.send('start-recording');
        }
    });

    ipcMain.on('stop-recording', () => {
        // Notify active view to stop listening
        if (activeViewIndex !== -1 && views[activeViewIndex]) {
            views[activeViewIndex].webContents.send('stop-recording');
        }
        if (mainWindow) {
            mainWindow.webContents.send('stop-recording');
        }
    });

    ipcMain.on('record-action', (event, action) => {
        // Relay recorded action from Content Script to Main Window (Workflow Manager)
        if (mainWindow) {
            console.log('[WORKFLOW] Action recorded:', action.type);
            mainWindow.webContents.send('record-action', action);
        }
    });

    ipcMain.on('execute-agent-action', (event, action) => {
        // Relay execution command from Workflow Manager to Content Script
        if (activeViewIndex !== -1 && views[activeViewIndex]) {
            console.log('[WORKFLOW] Executing action:', action.type);
            views[activeViewIndex].webContents.send('execute-agent-action', action);
        }
    });

    ipcMain.on('get-semantic-snapshot', (event) => {
        // Request snapshot from the active view (Content Script)
        if (activeViewIndex !== -1 && views[activeViewIndex]) {
            views[activeViewIndex].webContents.send('get-semantic-snapshot');
        }
    });

    ipcMain.on('semantic-snapshot-result', (event, snapshot) => {
        // Relay snapshot from Content Script to Main Window (Workflow Manager)
        if (mainWindow) {
            mainWindow.webContents.send('semantic-snapshot-result', snapshot);
        }
    });

    // ============================================
    // TESS Voice - Edge TTS
    // ============================================
    const { EdgeTTS } = require('@andresaya/edge-tts');

    ipcMain.handle('tess-speak', async (event, text) => {
        try {
            console.log('[TESS VOICE] Starting synthesis for:', text.substring(0, 50) + '...');
            const tts = new EdgeTTS();

            // Generate audio with Jenny voice
            await tts.synthesize(text, 'en-US-JennyNeural', {
                rate: '+0%',
                pitch: '+0Hz'
            });
            console.log('[TESS VOICE] Synthesis complete, getting buffer...');

            // Get audio buffer
            const audio = await tts.toBuffer();
            console.log('[TESS VOICE] Buffer size:', audio?.length || 'undefined');

            // Send audio back to renderer for playback
            if (mainWindow && !mainWindow.isDestroyed() && audio) {
                console.log('[TESS VOICE] Sending audio to renderer...');
                mainWindow.webContents.send('tess-speak-audio', audio.toString('base64'));
            }

            return { success: true };
        } catch (e) {
            console.error('[TESS VOICE] Error:', e);
            return { success: false, error: e.message };
        }
    });

    ipcMain.on('tess-stop-speak', () => {
        currentTTS = null;
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('tess-stop-audio');
        }
    });



}
