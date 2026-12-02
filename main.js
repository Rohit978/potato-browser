const {
    app,
    BrowserWindow,
    BrowserView,
    ipcMain,
    protocol,
    session,
    shell,
    safeStorage,
    Menu,
    dialog,
    clipboard,
    desktopCapturer
} = require('electron');
const path = require('path');
const url = require('url');
const fs = require('fs');
const fetch = require('cross-fetch');
const contextMenu = require('electron-context-menu');
const EventEmitter = require('events');
const { execFile } = require('child_process');
const { ElectronBlocker, fromElectronDetails } = require('@cliqz/adblocker-electron');
const { parse: parseDomain } = require('tldts-experimental');
const doctor = require('./src/doctor');
const sessionMgr = require('./src/session-manager');
const features = require('./src/browser-features');
const agentServer = require('./src/agent-server');
const mobileTunnel = require('./src/mobile-tunnel');
const nextgen = require('./src/nextgen-features');
let QRCode = null;
try { QRCode = require('qrcode'); } catch (_e) {}
const {
    isYouTubeDomain,
    isYouTubeAdRequest,
    isUniversalAdRequest,
    isAdPopupOrRedirectUrl,
    UNIVERSAL_COSMETIC_CSS,
    YOUTUBE_COSMETIC_CSS,
    YOUTUBE_MAIN_WORLD_SCRIPT
} = require('./src/youtube-shield');

const IS_SMOKE_TEST = process.argv.includes('--smoke-test');
const CHROME_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const FIREFOX_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:131.0) Gecko/20100101 Firefox/131.0';

function isGoogleAuthUrl(rawUrl) {
    if (!rawUrl) return false;
    try {
        const h = new URL(rawUrl).hostname.toLowerCase();
        return h === 'accounts.google.com' || h.endsWith('.accounts.google.com') || h === 'accounts.youtube.com';
    } catch (_e) {
        return false;
    }
}

EventEmitter.defaultMaxListeners = 60;
process.setMaxListeners(60);

// Smooth scrolling & high-speed persistent HTTP/Media Disk Caching (500MB HTTP + 256MB Media)
app.commandLine.appendSwitch('enable-smooth-scrolling');
app.commandLine.appendSwitch('disk-cache-size', '524288000');
app.commandLine.appendSwitch('media-cache-size', '268435456');
app.commandLine.appendSwitch('disable-blink-features', 'AutomationControlled');
app.userAgentFallback = CHROME_USER_AGENT;

// Unpacked Electron in Windows Downloads lacks BUILTIN\Users / AppContainer RX ACLs,
// causing GPU & Renderer processes to fail DLL init with 0xC0000135 (-1073741515) without no-sandbox.
if (!app.isPackaged || IS_SMOKE_TEST) {
    app.commandLine.appendSwitch('no-sandbox');
}

// Optional Chrome DevTools Protocol (CDP) for Playwright / Puppeteer / browser-use
try {
    const preStatsPath = path.join(app.getPath('userData'), 'privacy-stats.json');
    const preStats = fs.existsSync(preStatsPath) ? JSON.parse(fs.readFileSync(preStatsPath, 'utf8')) : {};
    if (preStats.enableCdp || process.argv.includes('--cdp')) {
        app.commandLine.appendSwitch('remote-debugging-port', '9222');
    }
} catch (_e) {}

protocol.registerSchemesAsPrivileged([
    { scheme: 'potato', privileges: { standard: true, secure: true, supportFetchAPI: true } }
]);

function sanitizeForIPC(data) {
    if (typeof data === 'number') return Number.isFinite(data) ? data : 0;
    if (Array.isArray(data)) return data.map(sanitizeForIPC);
    if (data && typeof data === 'object') {
        const clean = {};
        for (const k of Object.keys(data)) clean[k] = sanitizeForIPC(data[k]);
        return clean;
    }
    return data;
}

function safeSend(webContents, channel, data) {
    if (!webContents || webContents.isDestroyed()) return;
    try {
        webContents.send(channel, sanitizeForIPC(data));
    } catch (err) {
        console.error(`[IPC] Failed sending ${channel}:`, err.message);
    }
}

function readDotEnv() {
    const envPath = path.join(__dirname, '.env');
    if (!fs.existsSync(envPath)) return {};
    const out = {};
    const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
        const idx = trimmed.indexOf('=');
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim().replace(/(^"|"$)/g, '').replace(/(^'|'$)/g, '');
        out[key] = val;
    }
    return out;
}

function getEnv(key) {
    const envMap = readDotEnv();
    return envMap[key] || process.env[key] || null;
}

const CORE_FALLBACK_FILTERS = [
    '||googlesyndication.com^',
    '||doubleclick.net^',
    '||googleadservices.com^',
    '||google-analytics.com^',
    '||googletagmanager.com^',
    '||googletagservices.com^',
    '||adservice.google.com^',
    '||pagead2.googlesyndication.com^',
    '||connect.facebook.net^$third-party',
    '||adnxs.com^',
    '||adsrvr.org^',
    '||taboola.com^',
    '||outbrain.com^',
    '||criteo.com^',
    '||criteo.net^',
    '||amazon-adsystem.com^',
    '||rubiconproject.com^',
    '||pubmatic.com^',
    '||openx.net^',
    '||casalemedia.com^',
    '||scorecardresearch.com^',
    '||quantserve.com^',
    '||moatads.com^',
    '||adsafeprotected.com^',
    '||hotjar.com^$third-party',
    '||clarity.ms^$third-party',
    '||ads-twitter.com^',
    '||analytics.tiktok.com^',
    '||bat.bing.com^$third-party',
    '||zedo.com^',
    '||popads.net^',
    '||popcash.net^',
    '||propellerads.com^',
    '||monetag.com^',
    '||adsterra.com^',
    '||highperformanceformat.com^',
    '||effectivegatecpm.com^',
    '||profitablecpmrate.com^',
    '||exoclick.com^',
    '||realsrv.com^',
    '||juicyads.com^',
    '||trafficjunky.net^',
    '||hilltopads.net^',
    '||clickadu.com^',
    '||admaven.com^',
    '||mgid.com^',
    '||revcontent.com^',
    '||teads.tv^',
    '||3lift.com^',
    '||sharethrough.com^',
    '||mediavine.com^',
    '||adthrive.com^',
    '||raptive.com^',
    '||ezoic.net^',
    '||ezodn.com^',
    '||imasdk.googleapis.com^',
    '||doubleverify.com^',
    '||yieldmo.com^',
    '||kargo.com^',
    '||nativo.com^',
    '||gumgum.com^',
    '||33across.com^',
    '||indexww.com^',
    '||lijit.com^',
    '||bidswitch.net^',
    '||smartadserver.com^',
    '||adform.net^',
    '||media.net^',
    '||connatix.com^',
    '||primis.tech^',
    '||spotxchange.com^',
    '||springserve.com^',
    '||aniview.com^',
    '||pubfuture.com^'
].join('\n');

const TRACKING_PARAMS = new Set([
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
    'fbclid', 'gclid', 'dclid', 'msclkid', 'mc_eid', 'igshid', 'twclid', 'yclid', '_hsenc', '_hsmi'
]);

// Layout constants (must match src/index.css)
const TAB_STRIP_HEIGHT = 38;
const TOOLBAR_HEIGHT = 42;
const BASE_CHROME_HEIGHT = TAB_STRIP_HEIGHT + TOOLBAR_HEIGHT; // 80px
const BOOKMARKS_BAR_HEIGHT = 30;
const VERTICAL_TABS_WIDTH = 220;
const FIND_BAR_HEIGHT = 38;
const PASSWORD_BAR_HEIGHT = 40;
const PERMISSION_BAR_HEIGHT = 40;
const AGENT_BANNER_HEIGHT = 36;
const DEFAULT_SIDEBAR_WIDTH = 380;

const NEW_TAB_URL = url.pathToFileURL(path.resolve(__dirname, 'src', 'newtab.html')).href;
const INCOGNITO_PAGE_URL = url.pathToFileURL(path.resolve(__dirname, 'src', 'incognito.html')).href;
const PDF_VIEWER_URL = url.pathToFileURL(path.resolve(__dirname, 'src', 'pdf-viewer.html')).href;
const VIDEO_PLAYER_URL = url.pathToFileURL(path.resolve(__dirname, 'src', 'video-player.html')).href;
const PAGE_HELPER_PATH = path.resolve(__dirname, 'src', 'page-helper.js');

const gotLock = IS_SMOKE_TEST ? true : app.requestSingleInstanceLock();
if (!gotLock) {
    app.quit();
} else {
    if (!IS_SMOKE_TEST) {
        doctor.init();
    }

    let primaryWindow = null;
    let blockerInstance = null;

    const tabs = new Map();
    const winStates = new Map();
    const tabShields = new Map();
    const failedHttpsHosts = new Set();
    const closedTabsStack = []; // Recently closed tabs for Ctrl+Shift+T
    const activeDownloadItems = new Map(); // id -> Electron DownloadItem
    const omnibarPopups = new Map(); // win.id -> child BrowserWindow
    const tabGroups = new Map(); // groupId -> { id, name, color, collapsed }
    const GROUP_COLORS = ['#ea580c', '#2563eb', '#16a34a', '#9333ea', '#db2777', '#d97706'];
    const pendingPermissionRequests = new Map(); // requestId -> { domain, permission, callback, win, timer }

    const getPrivacyPath = () => path.join(app.getPath('userData'), 'privacy-stats.json');
    const getHistoryPath = () => path.join(app.getPath('userData'), 'history.json');
    const getBookmarksPath = () => path.join(app.getPath('userData'), 'bookmarks.json');
    const getReadingListPath = () => path.join(app.getPath('userData'), 'reading-list.json');
    const getDownloadsPath = () => path.join(app.getPath('userData'), 'downloads.json');
    const getPasswordsPath = () => path.join(app.getPath('userData'), 'passwords-vault.json');
    const getLegacyVaultPath = () => path.join(app.getPath('userData'), 'vault.json');
    const getAiCachePath = () => path.join(app.getPath('userData'), 'ai-cache.json');

    const PALETTE_BG = {
        paper: '#f4efe4',
        'paper-dark': '#151210'
    };
    const VALID_PALETTES = new Set(Object.keys(PALETTE_BG));
    function normalizePalette(val) {
        if (VALID_PALETTES.has(val)) return val;
        if (val === 'volcanic' || val === 'noir' || val === 'fjord') return 'paper-dark';
        return 'paper';
    }

    let privacyStats = {
        totalBlocked: 0,
        sessionBlocked: 0,
        allowlist: [],
        blockAdsAndTrackers: true,
        httpsOnly: true,
        stripTrackingParams: true,
        sendPrivacyHeaders: true,
        enableAiCache: true,
        showBookmarksBar: false,
        startupBehavior: 'newtab',
        searchEngine: 'google',
        theme: 'paper'
    };

    function loadPrivacyStats() {
        try {
            const p = getPrivacyPath();
            if (fs.existsSync(p)) {
                const raw = JSON.parse(fs.readFileSync(p, 'utf-8'));
                privacyStats = {
                    ...privacyStats,
                    ...raw,
                    theme: normalizePalette(raw.theme),
                    sessionBlocked: 0,
                    allowlist: Array.isArray(raw.allowlist) ? raw.allowlist : []
                };
            }
        } catch (err) {
            console.error('[SHIELDS] Failed loading privacy stats:', err.message);
        }
    }

    let saveStatsTimer = null;
    function scheduleSavePrivacyStats() {
        if (saveStatsTimer) return;
        saveStatsTimer = setTimeout(() => {
            saveStatsTimer = null;
            try {
                const { sessionBlocked: _ignore, ...persisted } = privacyStats;
                fs.writeFileSync(getPrivacyPath(), JSON.stringify(persisted, null, 2), 'utf-8');
            } catch (err) {
                console.error('[SHIELDS] Failed saving privacy stats:', err.message);
            }
        }, 400);
    }

    // =========================================================================
    // DPAPI Encrypted Password Vault
    // =========================================================================
    function encryptSecret(plainText) {
        const str = String(plainText || '');
        try {
            if (safeStorage.isEncryptionAvailable()) {
                return {
                    data: safeStorage.encryptString(str).toString('base64'),
                    encrypted: true
                };
            }
        } catch (_e) {}
        return {
            data: Buffer.from(str, 'utf-8').toString('base64'),
            encrypted: false
        };
    }

    function decryptSecret(payload, encrypted) {
        if (!payload) return '';
        try {
            const buf = Buffer.from(payload, 'base64');
            if (encrypted && safeStorage.isEncryptionAvailable()) {
                return safeStorage.decryptString(buf);
            }
            return buf.toString('utf-8');
        } catch (_e) {
            return '';
        }
    }

    function loadPasswordVaultRaw() {
        const vaultFile = getPasswordsPath();
        let vault = { entries: [], neverSaveDomains: [] };
        try {
            if (fs.existsSync(vaultFile)) {
                const parsed = JSON.parse(fs.readFileSync(vaultFile, 'utf-8'));
                vault.entries = Array.isArray(parsed.entries) ? parsed.entries : [];
                vault.neverSaveDomains = Array.isArray(parsed.neverSaveDomains) ? parsed.neverSaveDomains : [];
                return vault;
            }
            // Migrate legacy vault.json if present
            const legacyFile = getLegacyVaultPath();
            if (fs.existsSync(legacyFile)) {
                const legacyArr = JSON.parse(fs.readFileSync(legacyFile, 'utf-8'));
                if (Array.isArray(legacyArr)) {
                    vault.entries = legacyArr
                        .filter((x) => x && (x.url || x.domain) && x.password)
                        .map((x, idx) => {
                            const dom = extractDomain(x.url || `https://${x.domain}`);
                            const enc = encryptSecret(x.password);
                            return {
                                id: `pw-${Date.now()}-${idx}`,
                                domain: dom,
                                origin: x.url || `https://${dom}`,
                                username: x.username || '',
                                passwordEnc: enc.data,
                                encrypted: enc.encrypted,
                                updatedAt: new Date().toISOString()
                            };
                        });
                    savePasswordVaultRaw(vault);
                }
            }
        } catch (err) {
            console.error('[VAULT] Load error:', err.message);
        }
        return vault;
    }

    function savePasswordVaultRaw(vault) {
        try {
            fs.writeFileSync(getPasswordsPath(), JSON.stringify(vault, null, 2), 'utf-8');
        } catch (err) {
            console.error('[VAULT] Save error:', err.message);
        }
    }

    function getDecryptedVaultForShell() {
        const raw = loadPasswordVaultRaw();
        return {
            entries: raw.entries.map((e) => ({
                id: e.id,
                domain: e.domain,
                origin: e.origin,
                username: e.username,
                password: decryptSecret(e.passwordEnc, e.encrypted),
                encrypted: Boolean(e.encrypted),
                updatedAt: e.updatedAt
            })),
            neverSaveDomains: raw.neverSaveDomains
        };
    }

    function upsertPasswordEntry({ domain, origin, username, password }) {
        const cleanDomain = (domain || extractDomain(origin)).replace(/^www\./i, '').toLowerCase();
        if (!cleanDomain || !password) return;
        const vault = loadPasswordVaultRaw();
        const normUser = (username || '').trim();
        const enc = encryptSecret(password);
        const now = new Date().toISOString();

        const existingIdx = vault.entries.findIndex(
            (e) => e.domain === cleanDomain && (e.username || '').toLowerCase() === normUser.toLowerCase()
        );

        if (existingIdx !== -1) {
            vault.entries[existingIdx] = {
                ...vault.entries[existingIdx],
                origin: origin || vault.entries[existingIdx].origin,
                username: normUser,
                passwordEnc: enc.data,
                encrypted: enc.encrypted,
                updatedAt: now
            };
        } else {
            vault.entries.unshift({
                id: `pw-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
                domain: cleanDomain,
                origin: origin || `https://${cleanDomain}`,
                username: normUser,
                passwordEnc: enc.data,
                encrypted: enc.encrypted,
                updatedAt: now
            });
        }
        savePasswordVaultRaw(vault);
    }

    function getAccountsForDomain(domain) {
        if (!domain || domain === 'potato://internal') return [];
        const clean = domain.replace(/^www\./i, '').toLowerCase();
        const raw = loadPasswordVaultRaw();
        return raw.entries
            .filter((e) => e.domain === clean)
            .map((e) => ({ id: e.id, domain: e.domain, username: e.username }));
    }

    async function fillCredentialsInWebContents(wc, username, password) {
        if (!wc || wc.isDestroyed()) return { success: false };
        const uJson = JSON.stringify(String(username || ''));
        const pJson = JSON.stringify(String(password || ''));
        try {
            return await wc.executeJavaScript(`
                (() => {
                    const userVal = ${uJson};
                    const passVal = ${pJson};
                    const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
                    const setVal = (el, val) => {
                        if (!el) return;
                        el.focus();
                        if (nativeSetter) nativeSetter.call(el, val);
                        else el.value = val;
                        el.dispatchEvent(new Event('input', { bubbles: true }));
                        el.dispatchEvent(new Event('change', { bubbles: true }));
                    };

                    const pwFields = Array.from(document.querySelectorAll('input[type="password"]'))
                        .filter(el => !el.disabled && el.offsetParent !== null);
                    const pwInput = pwFields[0] || document.querySelector('input[type="password"]');
                    if (!pwInput) return { success: false, message: 'No password field on page' };

                    const scope = pwInput.closest('form') || document;
                    const userCandidates = Array.from(
                        scope.querySelectorAll('input[type="email"], input[type="text"], input[type="tel"], input:not([type])')
                    ).filter(el => !el.disabled && el.type !== 'hidden' && el.offsetParent !== null);

                    const userInput = userCandidates.find(el => {
                        const ac = (el.getAttribute('autocomplete') || '').toLowerCase();
                        const nm = (el.name + ' ' + el.id + ' ' + el.placeholder).toLowerCase();
                        return ac.includes('user') || ac.includes('email') || /user|email|login|account/.test(nm);
                    }) || userCandidates[0];

                    if (userInput && userVal) setVal(userInput, userVal);
                    setVal(pwInput, passVal);
                    return { success: true };
                })()
            `);
        } catch (err) {
            return { success: false, message: err.message };
        }
    }

    // =========================================================================
    // Smart TESS AI Response Cache (LRU on Disk)
    // =========================================================================
    function loadAiCacheMap() {
        try {
            const p = getAiCachePath();
            if (fs.existsSync(p)) {
                const parsed = JSON.parse(fs.readFileSync(p, 'utf-8'));
                return typeof parsed === 'object' && parsed !== null ? parsed : {};
            }
        } catch (_e) {}
        return {};
    }

    function saveAiCacheMap(obj) {
        try {
            fs.writeFileSync(getAiCachePath(), JSON.stringify(obj, null, 2), 'utf-8');
        } catch (_e) {}
    }

    function makeAiCacheKey(pageUrl, promptKey) {
        return `${String(pageUrl || '').split('#')[0]}::${String(promptKey || '').trim().toLowerCase()}`;
    }

    // =========================================================================
    // URL & Layout Helpers
    // =========================================================================
    function extractDomain(rawUrl) {
        if (!rawUrl || typeof rawUrl !== 'string') return '';
        if (rawUrl.startsWith('file://') || rawUrl.startsWith('potato://') || rawUrl.startsWith('data:')) {
            return 'potato://internal';
        }
        try {
            const u = new URL(rawUrl);
            return u.hostname.replace(/^www\./i, '').toLowerCase();
        } catch (_e) {
            return '';
        }
    }

    function isLocalOrPrivateHost(hostname) {
        if (!hostname) return true;
        const h = hostname.toLowerCase();
        if (h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h.endsWith('.local')) return true;
        if (/^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
        return false;
    }

    function isShieldsUpForDomain(domain) {
        if (!privacyStats.blockAdsAndTrackers) return false;
        if (!domain || domain === 'potato://internal') return true;
        const clean = domain.replace(/^www\./i, '').toLowerCase();
        return !privacyStats.allowlist.includes(clean);
    }

    function isInternalSender(event) {
        const u = event?.sender?.getURL?.() || '';
        return u.startsWith('file://') || u.startsWith('potato://');
    }

    function getWinState(win) {
        if (!win || win.isDestroyed()) return null;
        if (!winStates.has(win.id)) {
            winStates.set(win.id, {
                activeTabId: null,
                sidebarOpen: false,
                sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
                findBarOpen: false,
                passwordBarOpen: false,
                htmlFullscreen: false,
                modalOpen: false,
                splitActive: false,
                splitTabId: null,
                splitRatio: 0.5
            });
        }
        return winStates.get(win.id);
    }

    function getWindowTabs(win) {
        if (!win) return [];
        const list = [];
        for (const tab of tabs.values()) {
            if (tab.parentWindow === win && !tab.view.webContents.isDestroyed()) {
                list.push(tab);
            }
        }
        return list;
    }

    function getActiveTab(win) {
        const targetWin = win || BrowserWindow.getFocusedWindow() || primaryWindow;
        if (!targetWin || targetWin.isDestroyed()) return null;
        const st = getWinState(targetWin);
        if (st && st.activeTabId && tabs.has(st.activeTabId)) {
            const t = tabs.get(st.activeTabId);
            if (!t.view.webContents.isDestroyed()) return t;
        }
        const fallback = getWindowTabs(targetWin)[0] || null;
        if (fallback && st) st.activeTabId = fallback.id;
        return fallback;
    }

    function toDisplayUrl(rawUrl) {
        if (!rawUrl) return '';
        if (rawUrl.startsWith('data:text/html')) return '';
        if (rawUrl.includes('/src/newtab.html') || rawUrl.includes('\\src\\newtab.html')) return 'potato://newtab';
        if (rawUrl.includes('/src/incognito.html') || rawUrl.includes('\\src\\incognito.html')) return 'potato://incognito';
        if (rawUrl.includes('/src/pdf-viewer.html')) return 'potato://pdf-viewer';
        if (rawUrl.includes('/src/video-player.html')) return 'potato://video-player';
        return rawUrl;
    }

    function resolvePotatoUrl(inputUrl) {
        if (!inputUrl) return NEW_TAB_URL;
        try {
            if (inputUrl.startsWith('potato://')) {
                const parsed = new URL(inputUrl);
                const host = parsed.hostname;
                if (host === 'newtab' || host === 'landing') return NEW_TAB_URL;
                if (host === 'incognito') return INCOGNITO_PAGE_URL;
                if (host === 'pdf-viewer') return PDF_VIEWER_URL + parsed.search;
                if (host === 'video-player') return VIDEO_PLAYER_URL + parsed.search;
            }
        } catch (_e) {}
        return inputUrl;
    }

    const BROWSER_VIEWABLE_EXTS = new Set([
        '.pdf', '.mp4', '.webm', '.ogv', '.mov', '.m4v', '.mkv',
        '.mp3', '.wav', '.ogg', '.aac', '.flac', '.m4a', '.opus',
        '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.ico', '.avif',
        '.html', '.htm', '.xhtml', '.txt', '.md', '.json', '.xml', '.csv', '.log', '.js', '.css', '.ts'
    ]);

    function isBrowserViewableFile(filePath) {
        if (!filePath) return false;
        const ext = path.extname(String(filePath)).toLowerCase();
        return BROWSER_VIEWABLE_EXTS.has(ext);
    }

    function openFileInBrowser(filePath, targetWin = null) {
        const clean = String(filePath || '').trim().replace(/^["']|["']$/g, '');
        if (!clean || !fs.existsSync(clean)) return false;
        const win = (targetWin && !targetWin.isDestroyed()) ? targetWin : primaryWindow;
        if (isBrowserViewableFile(clean) && win && !win.isDestroyed()) {
            const fileUrl = url.pathToFileURL(path.resolve(clean)).href;
            createTab(fileUrl, false, win);
            return true;
        }
        shell.openPath(clean);
        return true;
    }

    async function openFileDialogForWindow(win) {
        const targetWin = (win && !win.isDestroyed()) ? win : primaryWindow;
        if (!targetWin || targetWin.isDestroyed()) return [];
        const res = await dialog.showOpenDialog(targetWin, {
            title: 'Open File in POTATO Browser',
            properties: ['openFile', 'multiSelections'],
            filters: [
                {
                    name: 'Supported Media & Documents',
                    extensions: ['pdf', 'mp4', 'webm', 'mov', 'm4v', 'mkv', 'mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac', 'opus', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'html', 'htm', 'txt', 'md', 'json', 'xml', 'csv']
                },
                { name: 'All Files', extensions: ['*'] }
            ]
        });
        if (res.canceled || !Array.isArray(res.filePaths)) return [];
        for (const fp of res.filePaths) {
            openFileInBrowser(fp, targetWin);
        }
        return res.filePaths;
    }

    function normalizeNavigationInput(rawInput) {
        const trimmed = (rawInput || '').trim();
        if (!trimmed) return NEW_TAB_URL;
        const bang = nextgen.resolveBangShortcut(trimmed);
        if (bang) return bang.url;
        if (trimmed.startsWith('potato://')) return resolvePotatoUrl(trimmed);
        if (/^(https?:\/\/|file:\/\/|data:|chrome-extension:\/\/)/i.test(trimmed)) return trimmed;
        const unquoted = trimmed.replace(/^["']|["']$/g, '');
        if (/^([a-zA-Z]:[\\/]|\\\\|\/)/.test(unquoted) && fs.existsSync(unquoted)) {
            return url.pathToFileURL(path.resolve(unquoted)).href;
        }
        if (/^[a-zA-Z]:[\\/]/.test(unquoted)) {
            return url.pathToFileURL(unquoted).href;
        }
        if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(trimmed)) return `http://${trimmed}`;
        if (!trimmed.includes(' ') && /^[a-z0-9-]+(\.[a-z0-9-]+)+([/:?#].*)?$/i.test(trimmed)) {
            return `https://${trimmed}`;
        }
        return buildSearchUrl(trimmed);
    }

    function buildSearchUrl(query) {
        const q = encodeURIComponent(query);
        switch (privacyStats.searchEngine) {
            case 'brave':
                return `https://search.brave.com/search?q=${q}`;
            case 'duckduckgo':
                return `https://duckduckgo.com/?q=${q}`;
            case 'google':
            default:
                return `https://www.google.com/search?q=${q}`;
        }
    }

    function serializeTab(tab) {
        const wc = tab.view.webContents;
        const destroyed = wc.isDestroyed();
        const rawUrl = tab.isHibernated && tab.hibernatedUrl
            ? tab.hibernatedUrl
            : (destroyed ? tab.url : (wc.getURL() || tab.url));
        const displayUrl = rawUrl.startsWith('data:text/html') ? (tab.failedTargetUrl || '') : toDisplayUrl(rawUrl);
        const grp = tab.groupId ? tabGroups.get(tab.groupId) : null;
        return {
            id: tab.id,
            title: tab.title || (destroyed ? 'Tab' : wc.getTitle()) || 'New Tab',
            url: displayUrl,
            rawUrl: rawUrl.startsWith('data:text/html') ? (tab.failedTargetUrl || rawUrl) : rawUrl,
            favicon: tab.favicon || '',
            isLoading: Boolean(tab.isLoading) && !tab.isHibernated,
            canGoBack: destroyed ? false : wc.canGoBack(),
            canGoForward: destroyed ? false : wc.canGoForward(),
            isIncognito: Boolean(tab.isIncognito),
            isPinned: Boolean(tab.isPinned),
            isHibernated: Boolean(tab.isHibernated),
            spaceId: tab.spaceId || 'main',
            themeColor: tab.themeColor || '',
            groupId: grp ? grp.id : null,
            groupName: grp ? grp.name : '',
            groupColor: grp ? grp.color : '',
            groupCollapsed: grp ? Boolean(grp.collapsed) : false,
            zoomFactor: destroyed ? 1.0 : Number((wc.getZoomFactor() || 1.0).toFixed(2)),
            isMuted: destroyed ? false : wc.isAudioMuted(),
            isAudioPlaying: Boolean(tab.isAudioPlaying)
        };
    }

    function buildShieldsStateForWindow(win) {
        const active = getActiveTab(win);
        let currentSite = {
            domain: '',
            url: '',
            shieldsUp: true,
            pageBlocked: 0,
            blockedDomains: []
        };

        if (active && !active.view.webContents.isDestroyed()) {
            const wcId = active.view.webContents.id;
            const rawUrl = active.view.webContents.getURL() || active.url || '';
            const domain = extractDomain(rawUrl);
            const record = tabShields.get(wcId);
            const blockedDomains = record
                ? Array.from(record.blockedDomains.entries())
                    .map(([d, count]) => ({ domain: d, count }))
                    .sort((a, b) => b.count - a.count)
                    .slice(0, 25)
                : [];
            currentSite = {
                domain: domain === 'potato://internal' ? '' : domain,
                url: toDisplayUrl(rawUrl),
                shieldsUp: isShieldsUpForDomain(domain),
                pageBlocked: record ? record.pageBlocked : 0,
                blockedDomains
            };
        }

        return {
            totalBlocked: privacyStats.totalBlocked,
            sessionBlocked: privacyStats.sessionBlocked,
            blockAdsAndTrackers: privacyStats.blockAdsAndTrackers,
            httpsOnly: privacyStats.httpsOnly,
            stripTrackingParams: privacyStats.stripTrackingParams,
            sendPrivacyHeaders: privacyStats.sendPrivacyHeaders,
            enableAiCache: privacyStats.enableAiCache !== false,
            searchEngine: privacyStats.searchEngine,
            theme: privacyStats.theme,
            showBookmarksBar: Boolean(privacyStats.showBookmarksBar),
            verticalTabs: Boolean(privacyStats.verticalTabs),
            autoHibernateTabs: Boolean(privacyStats.autoHibernateTabs),
            chameleonMode: Boolean(privacyStats.chameleonMode),
            clipboardRing: Boolean(privacyStats.clipboardRing),
            startupBehavior: privacyStats.startupBehavior || 'newtab',
            allowlist: privacyStats.allowlist,
            currentSite
        };
    }

    let shieldsPushTimer = null;
    function scheduleShieldsPush() {
        if (shieldsPushTimer) return;
        shieldsPushTimer = setTimeout(() => {
            shieldsPushTimer = null;
            for (const win of BrowserWindow.getAllWindows()) {
                if (!win.isDestroyed()) {
                    safeSend(win.webContents, 'shields-updated', buildShieldsStateForWindow(win));
                }
            }
        }, 180);
    }

    function pushSiteLoginsState(win) {
        if (!win || win.isDestroyed()) return;
        const active = getActiveTab(win);
        if (!active || active.view.webContents.isDestroyed()) {
            safeSend(win.webContents, 'site-logins-available', { domain: '', accounts: [] });
            return;
        }
        const domain = extractDomain(active.view.webContents.getURL());
        const accounts = getAccountsForDomain(domain);
        safeSend(win.webContents, 'site-logins-available', {
            domain: domain === 'potato://internal' ? '' : domain,
            accounts
        });
    }

    function syncTabsToWindow(win) {
        if (!win || win.isDestroyed()) return;
        const st = getWinState(win);
        const winTabs = getWindowTabs(win).map(serializeTab);
        safeSend(win.webContents, 'tabs-sync', {
            tabs: winTabs,
            activeTabId: st ? st.activeTabId : null
        });
        safeSend(win.webContents, 'shields-updated', buildShieldsStateForWindow(win));
        pushSiteLoginsState(win);
    }

    function updateLayout(win) {
        if (!win || win.isDestroyed()) return;
        const st = getWinState(win);
        if (!st) return;

        const bounds = win.getContentBounds();
        const fullCanvas = Boolean(st.htmlFullscreen || st.zenMode);
        const useVerticalTabs = Boolean(privacyStats.verticalTabs) && !fullCanvas;
        const vTabsW = useVerticalTabs ? VERTICAL_TABS_WIDTH : 0;
        const topChromeH = useVerticalTabs ? TOOLBAR_HEIGHT : BASE_CHROME_HEIGHT;
        const yOffset = fullCanvas
            ? 0
            : (
                topChromeH +
                (privacyStats.showBookmarksBar ? BOOKMARKS_BAR_HEIGHT : 0) +
                (st.findBarOpen ? FIND_BAR_HEIGHT : 0) +
                (st.passwordBarOpen ? PASSWORD_BAR_HEIGHT : 0) +
                (st.permissionBarOpen ? PERMISSION_BAR_HEIGHT : 0) +
                (st.agentBannerOpen ? AGENT_BANNER_HEIGHT : 0)
            );
        const sidebarW = (!fullCanvas && st.sidebarOpen) ? (st.sidebarWidth || DEFAULT_SIDEBAR_WIDTH) : 0;
        const availWidth = Math.max(0, (bounds.width || 0) - sidebarW - vTabsW);
        const availHeight = Math.max(0, (bounds.height || 0) - yOffset);

        const winTabs = getWindowTabs(win);

        if (st.modalOpen) {
            for (const t of winTabs) {
                try { win.removeBrowserView(t.view); } catch (_e) {}
            }
            return;
        }

        const active = getActiveTab(win);
        if (!active) return;

        let secondary = null;
        if (st.splitActive && winTabs.length >= 2) {
            secondary = winTabs.find((t) => t.id === st.splitTabId && t.id !== active.id)
                || winTabs.find((t) => t.id !== active.id)
                || null;
            if (secondary) st.splitTabId = secondary.id;
        } else {
            st.splitActive = false;
            st.splitTabId = null;
        }

        for (const t of winTabs) {
            if (t !== active && t !== secondary) {
                try { win.removeBrowserView(t.view); } catch (_e) {}
            }
        }

        if (st.splitActive && secondary) {
            const ratio = Math.max(0.2, Math.min(0.8, st.splitRatio || 0.5));
            const leftW = Math.max(0, Math.floor(availWidth * ratio) - 2);
            const rightW = Math.max(0, availWidth - leftW - 4);

            try { win.addBrowserView(active.view); } catch (_e) {}
            active.view.setBounds({ x: vTabsW, y: yOffset, width: leftW, height: availHeight });

            try { win.addBrowserView(secondary.view); } catch (_e) {}
            secondary.view.setBounds({ x: vTabsW + leftW + 4, y: yOffset, width: rightW, height: availHeight });

            safeSend(win.webContents, 'split-view-changed', {
                active: true,
                ratio,
                splitTabId: secondary.id,
                dividerX: vTabsW + leftW + 2
            });
        } else {
            try { win.addBrowserView(active.view); } catch (_e) {}
            active.view.setBounds({ x: vTabsW, y: yOffset, width: availWidth, height: availHeight });
            try { win.setTopBrowserView(active.view); } catch (_e) {}

            safeSend(win.webContents, 'split-view-changed', {
                active: false,
                ratio: st.splitRatio || 0.5,
                splitTabId: null,
                dividerX: 0
            });
        }
    }

    function loadJsonArray(filePath) {
        try {
            if (fs.existsSync(filePath)) {
                const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
                return Array.isArray(parsed) ? parsed : [];
            }
        } catch (_e) {}
        return [];
    }

    function saveJsonArray(filePath, arr) {
        try {
            fs.writeFileSync(filePath, JSON.stringify(arr, null, 2), 'utf-8');
        } catch (err) {
            console.error('[STORAGE] Write failed:', err.message);
        }
    }

    function recordHistoryVisit(rawUrl, title, favicon) {
        if (!rawUrl || rawUrl.startsWith('file://') || rawUrl.startsWith('potato://') || rawUrl.startsWith('data:')) return;
        const history = loadJsonArray(getHistoryPath());
        const now = new Date().toISOString();
        const existingIdx = history.findIndex((h) => h.url === rawUrl);
        if (existingIdx !== -1) {
            const item = history[existingIdx];
            item.visitCount = (item.visitCount || 1) + 1;
            item.timestamp = now;
            item.title = title || item.title;
            if (favicon) item.favicon = favicon;
            history.splice(existingIdx, 1);
            history.unshift(item);
        } else {
            history.unshift({
                id: Date.now(),
                url: rawUrl,
                title: title || rawUrl,
                favicon: favicon || '',
                timestamp: now,
                visitCount: 1
            });
        }
        if (history.length > 1000) history.length = 1000;
        saveJsonArray(getHistoryPath(), history);
    }

    async function withTimeout(promise, ms) {
        let timer;
        const timeoutPromise = new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms);
        });
        try {
            return await Promise.race([promise, timeoutPromise]);
        } finally {
            clearTimeout(timer);
        }
    }

    function getBundledUBlockDir() {
        const candidates = [
            path.join(__dirname.replace(/app\.asar$/, 'app.asar.unpacked'), 'assets', 'extensions', 'ublock-origin'),
            path.join(__dirname, 'assets', 'extensions', 'ublock-origin')
        ];
        return candidates.find((d) => fs.existsSync(path.join(d, 'manifest.json'))) || null;
    }

    async function syncBundledUBlockForSession(sess) {
        if (IS_SMOKE_TEST || !sess || typeof sess.loadExtension !== 'function') return;
        const uBlockDir = getBundledUBlockDir();
        if (!uBlockDir) return;
        try {
            const loaded = typeof sess.getAllExtensions === 'function' ? sess.getAllExtensions() : [];
            const existing = loaded.find((ext) => ext.path === uBlockDir || ext.name === 'uBlock Origin');
            if (privacyStats.blockAdsAndTrackers) {
                if (!existing) {
                    const ext = await sess.loadExtension(uBlockDir, { allowFileAccess: true });
                    console.log(`[SHIELDS] Preinstalled ${ext.name} ${ext.version} active.`);
                }
            } else if (existing && typeof sess.removeExtension === 'function') {
                sess.removeExtension(existing.id);
            }
        } catch (err) {
            console.warn('[SHIELDS] uBlock Origin load warning:', err.message);
        }
    }

    // =========================================================================
    // Brave-Grade Shields + Preinstalled uBlock Origin
    // =========================================================================
    async function setupShields() {
        const cachePath = path.join(app.getPath('userData'), 'adblocker-full-v3.bin');
        const bundledPath = path.join(__dirname, 'assets', 'adblocker-full-v3.bin');

        let loadedInstant = false;
        for (const candidate of [cachePath, bundledPath]) {
            if (fs.existsSync(candidate)) {
                try {
                    const rawBytes = fs.readFileSync(candidate);
                    blockerInstance = ElectronBlocker.deserialize(new Uint8Array(rawBytes));
                    loadedInstant = true;
                    console.log(`[SHIELDS] Instant-loaded Full Ads, Tracking & Annoyances engine (${path.basename(candidate)}).`);
                    break;
                } catch (_e) {}
            }
        }
        if (!loadedInstant) {
            blockerInstance = ElectronBlocker.parse(CORE_FALLBACK_FILTERS);
        }

        const partitions = [
            session.fromPartition('persist:potato'),
            session.fromPartition('incognito')
        ];
        for (const sess of partitions) {
            attachShieldsToSession(sess);
            await syncBundledUBlockForSession(sess);
        }

        if (!loadedInstant && !IS_SMOKE_TEST) {
            withTimeout(ElectronBlocker.fromPrebuiltFull(fetch), 35000)
                .catch(() => withTimeout(ElectronBlocker.fromPrebuiltAdsAndTracking(fetch), 25000))
                .then(async (fullEngine) => {
                    if (!fullEngine) return;
                    blockerInstance = fullEngine;
                    await fs.promises.writeFile(cachePath, Buffer.from(fullEngine.serialize()));
                    console.log('[SHIELDS] Hot-swapped & cached Full Ads, Tracking & Annoyances engine.');
                })
                .catch((err) => console.warn('[SHIELDS] Keeping core filter engine:', err.message));
        }
    }

    function attachShieldsToSession(sess) {
        // Clear any stale adblocker preload scripts that break TrustedTypes sites (Google/YouTube)
        try {
            sess.setPreloads([]);
        } catch (_e) {}

        // Ensure no response CSP headers are mutated
        try {
            sess.webRequest.onHeadersReceived(null);
        } catch (_e) {}

        sess.setPermissionRequestHandler((wc, permission, callback) => {
            if (permission === 'fullscreen' || permission === 'clipboard-sanitized-write') {
                callback(true);
                return;
            }
            const norm = features.normalizePermissionName(permission);
            if (!norm) {
                callback(false);
                return;
            }
            const pageUrl = wc && !wc.isDestroyed() ? wc.getURL() : '';
            const domain = extractDomain(pageUrl);
            if (!domain || domain === 'potato://internal' || IS_SMOKE_TEST) {
                callback(true);
                return;
            }
            const perms = features.getSitePermissions(app.getPath('userData'), domain);
            const pref = perms[norm] || 'ask';
            if (pref === 'allow') {
                callback(true);
                return;
            }
            if (pref === 'block') {
                callback(false);
                return;
            }
            const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed()) || primaryWindow;
            if (!win || win.isDestroyed()) {
                callback(false);
                return;
            }
            const requestId = `perm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
            const timer = setTimeout(() => {
                if (pendingPermissionRequests.has(requestId)) {
                    pendingPermissionRequests.delete(requestId);
                    const st = getWinState(win);
                    if (st) { st.permissionBarOpen = false; updateLayout(win); }
                    callback(false);
                }
            }, 30000);
            pendingPermissionRequests.set(requestId, { domain, permission: norm, callback, win, timer });
            const st = getWinState(win);
            if (st) {
                st.permissionBarOpen = true;
                updateLayout(win);
            }
            safeSend(win.webContents, 'permission-prompt', { requestId, domain, permission: norm });
        });

        sess.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (details, callback) => {
            try {
                const reqUrl = details.url || '';
                if (!reqUrl.startsWith('http://') && !reqUrl.startsWith('https://') && !reqUrl.startsWith('ws://') && !reqUrl.startsWith('wss://')) {
                    callback({});
                    return;
                }

                if (details.resourceType === 'mainFrame' && details.webContentsId) {
                    const navDomain = extractDomain(reqUrl);
                    tabShields.set(details.webContentsId, {
                        domain: navDomain,
                        url: reqUrl,
                        pageBlocked: 0,
                        blockedDomains: new Map()
                    });
                }

                const wcRecord = details.webContentsId ? tabShields.get(details.webContentsId) : null;
                const topDomain = (wcRecord && wcRecord.domain) || extractDomain(details.referrer) || extractDomain(reqUrl);
                const shieldsUp = isShieldsUpForDomain(topDomain);

                // Anti-port-scan: block external websites from probing localhost / loopback ports
                if (details.resourceType !== 'mainFrame') {
                    try {
                        const targetHost = new URL(reqUrl).hostname.toLowerCase();
                        const isLoopbackTarget = targetHost === 'localhost' || targetHost === '127.0.0.1' || targetHost === '0.0.0.0' || targetHost === '::1' || targetHost === '[::1]';
                        const isTopLoopback = topDomain === 'localhost' || topDomain === '127.0.0.1' || topDomain === '::1' || topDomain === '[::1]';
                        if (isLoopbackTarget && !isTopLoopback) {
                            callback({ cancel: true });
                            return;
                        }
                    } catch (_e) {}
                }

                // Main-frame navigation: block explicit ad/popunder redirects; apply param cleanup & HTTPS upgrade
                if (details.resourceType === 'mainFrame') {
                    if (privacyStats.blockAdsAndTrackers && shieldsUp && isAdPopupOrRedirectUrl(reqUrl)) {
                        const blockedHost = extractDomain(reqUrl) || 'ad-redirect';
                        if (wcRecord) {
                            wcRecord.pageBlocked += 1;
                            wcRecord.blockedDomains.set(blockedHost, (wcRecord.blockedDomains.get(blockedHost) || 0) + 1);
                        }
                        privacyStats.sessionBlocked += 1;
                        privacyStats.totalBlocked += 1;
                        scheduleSavePrivacyStats();
                        scheduleShieldsPush();
                        callback({ cancel: true });
                        return;
                    }
                    let parsedUrl = null;
                    try { parsedUrl = new URL(reqUrl); } catch (_e) {}

                    if (parsedUrl) {
                        let mutated = false;

                        if (shieldsUp && privacyStats.stripTrackingParams) {
                            for (const key of Array.from(parsedUrl.searchParams.keys())) {
                                if (TRACKING_PARAMS.has(key.toLowerCase())) {
                                    parsedUrl.searchParams.delete(key);
                                    mutated = true;
                                }
                            }
                        }

                        if (
                            privacyStats.httpsOnly &&
                            parsedUrl.protocol === 'http:' &&
                            !isLocalOrPrivateHost(parsedUrl.hostname) &&
                            !failedHttpsHosts.has(parsedUrl.hostname.toLowerCase())
                        ) {
                            parsedUrl.protocol = 'https:';
                            mutated = true;
                        }

                        if (mutated && parsedUrl.href !== reqUrl) {
                            callback({ redirectURL: parsedUrl.href });
                            return;
                        }
                    }

                    callback({});
                    return;
                }

                if (!shieldsUp || !privacyStats.blockAdsAndTrackers) {
                    callback({});
                    return;
                }

                if (isYouTubeAdRequest(reqUrl, topDomain) || isUniversalAdRequest(reqUrl, topDomain, details.resourceType)) {
                    const blockedHost = extractDomain(reqUrl) || 'ad-network';
                    if (wcRecord) {
                        wcRecord.pageBlocked += 1;
                        wcRecord.blockedDomains.set(blockedHost, (wcRecord.blockedDomains.get(blockedHost) || 0) + 1);
                    }
                    privacyStats.sessionBlocked += 1;
                    privacyStats.totalBlocked += 1;
                    scheduleSavePrivacyStats();
                    scheduleShieldsPush();
                    callback({ cancel: true });
                    return;
                }

                if (!blockerInstance) {
                    callback({});
                    return;
                }

                const request = fromElectronDetails(details);
                if (blockerInstance.config && blockerInstance.config.guessRequestTypeFromUrl && request.type === 'other') {
                    request.guessTypeOfRequest();
                }

                const { redirect, match } = blockerInstance.match(request);
                if (redirect || match) {
                    const blockedHost = extractDomain(reqUrl) || 'tracker';
                    if (wcRecord) {
                        wcRecord.pageBlocked += 1;
                        wcRecord.blockedDomains.set(blockedHost, (wcRecord.blockedDomains.get(blockedHost) || 0) + 1);
                    }
                    privacyStats.sessionBlocked += 1;
                    privacyStats.totalBlocked += 1;
                    scheduleSavePrivacyStats();
                    scheduleShieldsPush();

                    if (redirect) {
                        callback({ redirectURL: redirect.dataUrl });
                    } else {
                        callback({ cancel: true });
                    }
                    return;
                }

                callback({});
            } catch (_err) {
                callback({});
            }
        });

        sess.setUserAgent(CHROME_USER_AGENT);

        sess.webRequest.onBeforeSendHeaders({ urls: ['http://*/*', 'https://*/*'] }, (details, callback) => {
            const headers = details.requestHeaders || {};
            const isGoogleAuth = isGoogleAuthUrl(details.url) || isGoogleAuthUrl(details.referrer);

            if (isGoogleAuth) {
                headers['User-Agent'] = FIREFOX_USER_AGENT;
                for (const k of Object.keys(headers)) {
                    if (k.toLowerCase().startsWith('sec-ch-ua')) delete headers[k];
                }
            } else {
                headers['User-Agent'] = CHROME_USER_AGENT;
                for (const k of Object.keys(headers)) {
                    const lk = k.toLowerCase();
                    if (lk === 'sec-ch-ua') {
                        delete headers[k];
                        headers['Sec-CH-UA'] = '"Not/A)Brand";v="8", "Chromium";v="126", "Google Chrome";v="126"';
                    } else if (lk === 'sec-ch-ua-full-version-list') {
                        delete headers[k];
                        headers['Sec-CH-UA-Full-Version-List'] = '"Not/A)Brand";v="8.0.0.0", "Chromium";v="126.0.6478.185", "Google Chrome";v="126.0.6478.185"';
                    }
                }
            }

            if (privacyStats.sendPrivacyHeaders) {
                headers['DNT'] = '1';
                headers['Sec-GPC'] = '1';
            }
            callback({ requestHeaders: headers });
        });
    }

    const googleCssKeys = new WeakMap();
    function injectCosmeticCssForPage(wc, domInfo = null) {
        if (!wc || wc.isDestroyed()) return;
        try {
            const pageUrl = wc.getURL() || '';
            if (!pageUrl.startsWith('http://') && !pageUrl.startsWith('https://')) return;
            const parsed = new URL(pageUrl);
            const hostname = parsed.hostname.toLowerCase();
            const parsedTld = parseDomain(pageUrl);
            const domain = (parsedTld && parsedTld.domain) ? parsedTld.domain : hostname.replace(/^www\./i, '');

            if (features.isGoogleSearchHost(hostname)) {
                const prevKey = googleCssKeys.get(wc);
                if (prevKey) {
                    wc.removeInsertedCSS(prevKey).catch(() => {});
                }
                wc.insertCSS(features.getGoogleThemeCss(privacyStats.theme), { cssOrigin: 'user' })
                    .then((key) => { if (key) googleCssKeys.set(wc, key); })
                    .catch(() => {});
            } else {
                const prevKey = googleCssKeys.get(wc);
                if (prevKey) {
                    wc.removeInsertedCSS(prevKey).catch(() => {});
                    googleCssKeys.delete(wc);
                }
                if (features.isWashiSkinEnabled(app.getPath('userData'), domain)) {
                    wc.insertCSS(features.getGenericWashiCss(privacyStats.theme), { cssOrigin: 'user' })
                        .then((key) => { if (key) googleCssKeys.set(wc, key); })
                        .catch(() => {});
                }
            }

            if (!privacyStats.blockAdsAndTrackers || !isShieldsUpForDomain(domain)) return;

            wc.insertCSS(UNIVERSAL_COSMETIC_CSS, { cssOrigin: 'user' }).catch(() => {});

            if (blockerInstance && typeof blockerInstance.getCosmeticsFilters === 'function') {
                const hasDom = Boolean(domInfo && (domInfo.classes?.length || domInfo.ids?.length || domInfo.hrefs?.length));
                const { active, styles } = blockerInstance.getCosmeticsFilters({
                    url: pageUrl,
                    hostname,
                    domain,
                    classes: domInfo?.classes || [],
                    ids: domInfo?.ids || [],
                    hrefs: domInfo?.hrefs || [],
                    getBaseRules: !hasDom,
                    getInjectionRules: false,
                    getExtendedRules: true,
                    getRulesFromHostname: !hasDom,
                    getRulesFromDOM: hasDom
                });
                if (active !== false && styles && styles.length > 0) {
                    wc.insertCSS(styles, { cssOrigin: 'user' }).catch(() => {});
                }
            }

            if (isYouTubeDomain(domain)) {
                wc.insertCSS(YOUTUBE_COSMETIC_CSS, { cssOrigin: 'user' }).catch(() => {});
            }
        } catch (_e) {}
    }

    function scanDomAndInjectCosmetics(wc) {
        if (!wc || wc.isDestroyed() || !privacyStats.blockAdsAndTrackers) return;
        const pageUrl = wc.getURL() || '';
        if (!pageUrl.startsWith('http://') && !pageUrl.startsWith('https://')) return;
        wc.executeJavaScript(`(() => {
            const ids = [];
            const cls = new Set();
            const els = document.querySelectorAll('[id], [class]');
            const cap = Math.min(els.length, 450);
            for (let i = 0; i < cap; i++) {
                const el = els[i];
                if (el.id && ids.length < 200) ids.push(el.id);
                if (el.classList && cls.size < 300) {
                    for (let j = 0; j < el.classList.length && cls.size < 300; j++) cls.add(el.classList[j]);
                }
            }
            return { ids, classes: Array.from(cls), hrefs: [] };
        })()`, true).then((domInfo) => {
            if (domInfo && !wc.isDestroyed()) injectCosmeticCssForPage(wc, domInfo);
        }).catch(() => {});
    }

    function injectYouTubeScriptletsForPage(wc) {
        if (!wc || wc.isDestroyed()) return;
        try {
            const pageUrl = wc.getURL() || '';
            if (!pageUrl.startsWith('http://') && !pageUrl.startsWith('https://')) return;
            const domain = extractDomain(pageUrl);
            if (!isYouTubeDomain(domain) || !isShieldsUpForDomain(domain)) return;
            wc.executeJavaScript(YOUTUBE_MAIN_WORLD_SCRIPT, true).catch(() => {});
        } catch (_e) {}
    }

    function buildErrorPageDataUrl(targetUrl, errorCode, errorDesc) {
        const isLight = privacyStats.theme !== 'paper-dark';
        const bg = isLight ? '#f4efe4' : '#151210';
        const fg = isLight ? '#1a1512' : '#faf4ec';
        const muted = isLight ? '#5c5046' : '#c2b6a8';
        const card = isLight ? '#faf6ee' : '#241f1b';
        const accent = isLight ? '#e04819' : '#e8562a';
        const border = isLight ? 'rgba(26,21,18,0.14)' : 'rgba(250,244,236,0.14)';
        const safeUrl = String(targetUrl || '').replace(/[<>"']/g, '');
        const safeDesc = String(errorDesc || 'Connection failed').replace(/[<>"']/g, '');
        const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Site Unreachable</title>
        <style>
            body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:${bg};color:${fg};font-family:'Space Grotesk',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;}
            .box{max-width:460px;padding:30px;border-radius:16px;background:${card};border:1px solid ${border};text-align:center;box-shadow:0 16px 40px rgba(0,0,0,0.12);}
            .kicker{display:inline-block;padding:2px 8px;border-radius:5px;border:1.5px solid ${accent};color:${accent};font-size:10px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:12px;}
            h2{margin:0 0 8px;font-size:20px;}
            p{margin:0 0 18px;font-size:13px;color:${muted};line-height:1.5;word-break:break-all;}
            code{font-size:11.5px;padding:3px 8px;border-radius:6px;background:rgba(224,72,25,0.12);color:${accent};}
            button{border:none;border-radius:9px;padding:10px 20px;background:${accent};color:#fff;font-weight:700;font-size:13px;cursor:pointer;}
        </style></head><body><div class="box">
            <div class="kicker">POTATO // WASHI</div>
            <h2>Unable to reach this site</h2>
            <p>${safeUrl}</p>
            <p><code>${safeDesc} (${errorCode})</code></p>
            <button onclick="location.href='${safeUrl}'">Retry Connection</button>
        </div></body></html>`;
        return 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
    }

    // =========================================================================
    // Tab Creation & Lifecycle
    // =========================================================================
    function captureTabPreviewSafe(tab) {
        if (IS_SMOKE_TEST || !tab || tab.isHibernated || !tab.view || tab.view.webContents.isDestroyed()) return;
        tab.view.webContents.capturePage().then((img) => {
            if (img && !img.isEmpty()) {
                const resized = img.resize({ width: 260 });
                tab.previewDataUrl = 'data:image/jpeg;base64,' + resized.toJPEG(64).toString('base64');
            }
        }).catch(() => {});
    }

    function hibernateTabById(tabId, win) {
        const tab = tabs.get(tabId);
        if (!tab || tab.isPinned || tab.isAudioPlaying || tab.isHibernated) return false;
        if (win && getActiveTab(win)?.id === tabId) return false;
        if (tab.view.webContents.isDestroyed()) return false;
        const cur = tab.view.webContents.getURL() || tab.url || '';
        if (!cur || cur.startsWith('file:') || cur === 'about:blank' || cur.startsWith('data:')) return false;
        tab.hibernatedUrl = cur;
        tab.isHibernated = true;
        tab.isLoading = false;
        tab.view.webContents.loadURL('about:blank').catch(() => {});
        if (win && !win.isDestroyed()) syncTabsToWindow(win);
        return true;
    }

    function autoGroupTabsForWindow(win) {
        if (!win || win.isDestroyed()) return 0;
        const eligible = getWindowTabs(win).filter((t) => !t.isPinned).map(serializeTab);
        const clusters = nextgen.clusterTabsDeterministic(eligible);
        let created = 0;
        for (const c of clusters) {
            if (c.tabIds.length < 1) continue;
            const gid = `grp-${Date.now().toString(36)}-${created}`;
            tabGroups.set(gid, { id: gid, name: c.name, color: c.color, collapsed: false });
            for (const tid of c.tabIds) {
                const t = tabs.get(tid);
                if (t) t.groupId = gid;
            }
            created++;
        }
        syncTabsToWindow(win);
        return created;
    }

    async function openWaybackSnapshot(rawUrl, win) {
        const target = String(rawUrl || '').trim();
        if (!target || !/^https?:\/\//i.test(target)) return { ok: false };
        try {
            const res = await fetch(`https://archive.org/wayback/available?url=${encodeURIComponent(target)}`);
            const json = await res.json();
            const snap = json?.archived_snapshots?.closest?.url;
            createTab(snap || `https://web.archive.org/web/*/${target}`, false, win);
            return { ok: true, url: snap || `https://web.archive.org/web/*/${target}` };
        } catch (_e) {
            const fallback = `https://web.archive.org/web/*/${target}`;
            createTab(fallback, false, win);
            return { ok: true, url: fallback };
        }
    }

    function createTab(initialUrl = null, isIncognito = false, targetWin = null) {
        const win = targetWin || primaryWindow;
        if (!win || win.isDestroyed()) return null;

        const resolvedUrl = initialUrl
            ? normalizeNavigationInput(initialUrl)
            : (isIncognito ? INCOGNITO_PAGE_URL : NEW_TAB_URL);

        const winState = getWinState(win);
        const partitionName = isIncognito ? 'incognito' : (winState?.profilePartition || 'persist:potato');

        const view = new BrowserView({
            webPreferences: {
                partition: partitionName,
                preload: path.join(__dirname, 'preload.js'),
                contextIsolation: true,
                nodeIntegration: false,
                plugins: true,
                spellcheck: true,
                v8CacheOptions: 'code'
            }
        });

        const wc = view.webContents;
        wc.setUserAgent(CHROME_USER_AGENT);
        wc.setVisualZoomLevelLimits(1, 3);

        const tabId = Number(`${Date.now()}${Math.floor(Math.random() * 1000)}`);
        const tabEntry = {
            id: tabId,
            view,
            parentWindow: win,
            isIncognito: Boolean(isIncognito),
            isPinned: false,
            isHibernated: false,
            hibernatedUrl: '',
            lastActiveAt: Date.now(),
            spaceId: (winState && winState.activeSpaceId) || 'main',
            themeColor: '',
            previewDataUrl: '',
            title: 'New Tab',
            url: resolvedUrl,
            failedTargetUrl: '',
            favicon: '',
            isLoading: true,
            canGoBack: false,
            canGoForward: false,
            isMuted: false,
            isAudioPlaying: false
        };

        tabs.set(tabId, tabEntry);
        const st = getWinState(win);
        if (st) st.activeTabId = tabId;

        updateLayout(win);
        syncTabsToWindow(win);

        contextMenu({
            window: wc,
            showSelectAll: true,
            showInspectElement: true,
            showCopyImage: true,
            showSaveImageAs: true,
            prepend: (_defaultActions, params) => [
                {
                    label: 'Open Link in New Tab',
                    visible: Boolean(params.linkURL),
                    click: () => createTab(params.linkURL, isIncognito, win)
                },
                {
                    label: 'Open Link in Private Window',
                    visible: Boolean(params.linkURL),
                    click: async () => {
                        const pWin = await createBrowserWindow(true);
                        const pTab = getActiveTab(pWin);
                        if (pTab) pTab.view.webContents.loadURL(params.linkURL).catch(() => {});
                    }
                },
                { type: 'separator', visible: Boolean(params.linkURL) },
                {
                    label: '✦ Ask TESS about Selection',
                    visible: params.selectionText.trim().length > 0,
                    click: () => safeSend(win.webContents, 'selection-action', {
                        action: 'ask',
                        text: params.selectionText.trim()
                    })
                },
                {
                    label: '📝 Summarize Selection with TESS',
                    visible: params.selectionText.trim().length > 0,
                    click: () => safeSend(win.webContents, 'selection-action', {
                        action: 'summarize',
                        text: params.selectionText.trim()
                    })
                },
                {
                    label: '💡 Explain Selection with TESS',
                    visible: params.selectionText.trim().length > 0,
                    click: () => safeSend(win.webContents, 'selection-action', {
                        action: 'explain',
                        text: params.selectionText.trim()
                    })
                },
                {
                    label: '📌 Clip Selection to Pinboard',
                    visible: params.selectionText.trim().length > 0,
                    click: () => {
                        const list = nextgen.addClip(app.getPath('userData'), {
                            text: params.selectionText.trim(),
                            url: wc.getURL() || '',
                            title: wc.getTitle() || ''
                        });
                        safeSend(win.webContents, 'clips-updated', list);
                        safeSend(win.webContents, 'toast-message', 'Clipped to Notes Pinboard ✓');
                    }
                }
            ],
            append: () => [
                { type: 'separator' },
                {
                    label: '🕰️ Open Page in Time Machine (Wayback)',
                    click: () => openWaybackSnapshot(wc.getURL(), win)
                },
                {
                    label: 'Save Page As…',
                    click: () => savePageDialog(wc, win)
                },
                {
                    label: 'Print…',
                    click: () => wc.print({ silent: false, printBackground: true })
                }
            ]
        });

        wc.on('did-change-theme-color', (_ev, color) => {
            tabEntry.themeColor = color || '';
            syncTabsToWindow(win);
        });
        wc.on('did-stop-loading', () => {
            captureTabPreviewSafe(tabEntry);
        });

        const emitTabUpdate = () => {
            if (wc.isDestroyed()) return;
            const cur = wc.getURL();
            if (cur && !cur.startsWith('data:text/html')) {
                tabEntry.failedTargetUrl = '';
                tabEntry.url = cur;
            }
            tabEntry.title = wc.getTitle() || tabEntry.title || 'New Tab';
            tabEntry.canGoBack = wc.canGoBack();
            tabEntry.canGoForward = wc.canGoForward();
            tabEntry.isMuted = wc.isAudioMuted();
            safeSend(win.webContents, 'tab-updated', serializeTab(tabEntry));
            syncTabsToWindow(win);
        };

        wc.on('did-start-loading', () => {
            tabEntry.isLoading = true;
            emitTabUpdate();
        });

        wc.on('did-stop-loading', () => {
            tabEntry.isLoading = false;
            emitTabUpdate();
        });

        wc.on('did-commit-navigation', (_e, navUrl, isInPlace, isMainFrame) => {
            if (isMainFrame && !isInPlace && navUrl && (navUrl.startsWith('http://') || navUrl.startsWith('https://'))) {
                if (isGoogleAuthUrl(navUrl)) {
                    wc.setUserAgent(FIREFOX_USER_AGENT);
                    wc.executeJavaScript(`(() => {
                        try {
                            Object.defineProperty(navigator, 'userAgentData', { get: () => undefined, configurable: true });
                            Object.defineProperty(navigator, 'userAgent', { get: () => ${JSON.stringify(FIREFOX_USER_AGENT)}, configurable: true });
                        } catch (_e) {}
                    })()`, true).catch(() => {});
                } else {
                    wc.setUserAgent(CHROME_USER_AGENT);
                }
                const navDomain = extractDomain(navUrl);
                if (isYouTubeDomain(navDomain) && isShieldsUpForDomain(navDomain)) {
                    wc.executeJavaScript(YOUTUBE_MAIN_WORLD_SCRIPT, true).catch(() => {});
                }
            }
        });

        wc.on('did-navigate-in-page', (_e, _navUrl, isMainFrame) => {
            if (isMainFrame) {
                injectCosmeticCssForPage(wc);
                injectYouTubeScriptletsForPage(wc);
            }
        });

        wc.on('dom-ready', () => {
            injectCosmeticCssForPage(wc);
            injectYouTubeScriptletsForPage(wc);
        });

        wc.on('page-title-updated', (_e, title) => {
            tabEntry.title = title;
            emitTabUpdate();
        });

        wc.on('page-favicon-updated', (_e, favicons) => {
            if (Array.isArray(favicons) && favicons.length > 0) {
                tabEntry.favicon = favicons[0];
                emitTabUpdate();
            }
        });

        wc.on('media-started-playing', () => {
            tabEntry.isAudioPlaying = true;
            emitTabUpdate();
        });

        wc.on('media-paused', () => {
            tabEntry.isAudioPlaying = false;
            emitTabUpdate();
        });

        wc.on('update-target-url', (_e, targetUrl) => {
            safeSend(win.webContents, 'target-url', targetUrl || '');
        });

        wc.on('enter-html-full-screen', () => {
            const st = getWinState(win);
            if (st) {
                st.htmlFullscreen = true;
                updateLayout(win);
                safeSend(win.webContents, 'html-fullscreen', true);
            }
        });

        wc.on('leave-html-full-screen', () => {
            const st = getWinState(win);
            if (st) {
                st.htmlFullscreen = false;
                updateLayout(win);
                safeSend(win.webContents, 'html-fullscreen', false);
            }
        });

        wc.on('will-navigate', (event, navUrl) => {
            if (navUrl.startsWith('potato://')) {
                event.preventDefault();
                wc.loadURL(resolvePotatoUrl(navUrl));
            }
        });

        wc.setWindowOpenHandler(({ url: openUrl }) => {
            if (!openUrl) return { action: 'deny' };
            if (openUrl.startsWith('potato://')) {
                createTab(resolvePotatoUrl(openUrl), isIncognito, win);
                return { action: 'deny' };
            }
            const curPageUrl = wc.getURL() || '';
            const curDomain = extractDomain(curPageUrl);
            const shieldsUp = privacyStats.blockAdsAndTrackers && isShieldsUpForDomain(curDomain);
            if (shieldsUp && !isGoogleAuthUrl(openUrl) && !isGoogleAuthUrl(curPageUrl)) {
                let isAdPop = isAdPopupOrRedirectUrl(openUrl);
                if (!isAdPop && blockerInstance) {
                    try {
                        const matchReq = fromElectronDetails({
                            id: Date.now(),
                            url: openUrl,
                            resourceType: 'script',
                            referrer: curPageUrl
                        });
                        const res = blockerInstance.match(matchReq);
                        if (res.match || res.redirect) isAdPop = true;
                    } catch (_e) {}
                }
                if (isAdPop) {
                    const wcRecord = tabShields.get(wc.id);
                    const blockedHost = extractDomain(openUrl) || 'popunder';
                    if (wcRecord) {
                        wcRecord.pageBlocked += 1;
                        wcRecord.blockedDomains.set(blockedHost, (wcRecord.blockedDomains.get(blockedHost) || 0) + 1);
                    }
                    privacyStats.sessionBlocked += 1;
                    privacyStats.totalBlocked += 1;
                    scheduleSavePrivacyStats();
                    scheduleShieldsPush();
                    safeSend(win.webContents, 'toast-message', `Shields blocked popup ad (${blockedHost})`);
                    return { action: 'deny' };
                }
            }
            createTab(openUrl, isIncognito, win);
            return { action: 'deny' };
        });

        const injectPageHelperAndPasswords = () => {
            if (wc.isDestroyed()) return;
            const currentUrl = wc.getURL() || '';
            if (!currentUrl || currentUrl.startsWith('file://') || currentUrl.startsWith('potato://') || currentUrl.startsWith('data:')) {
                return;
            }
            fs.promises.readFile(PAGE_HELPER_PATH, 'utf-8')
                .then(async (code) => {
                    await wc.executeJavaScript(code).catch(() => {});
                    if (!isIncognito) {
                        const domain = extractDomain(currentUrl);
                        const accounts = getAccountsForDomain(domain);
                        if (accounts.length > 0) {
                            safeSend(wc, 'offer-page-autofill', { domain, accounts });
                        }
                        pushSiteLoginsState(win);
                    }
                })
                .catch(() => {});
        };

        wc.on('did-navigate', (_e, navUrl) => {
            tabEntry.favicon = '';
            if (!navUrl.startsWith('data:text/html')) {
                tabEntry.url = navUrl;
            }
            emitTabUpdate();
            if (!isIncognito) {
                const openUrls = getWindowTabs(win).map((t) => t.view.webContents.getURL());
                sessionMgr.saveSession(openUrls);
            }
        });

        wc.on('did-navigate-in-page', () => {
            emitTabUpdate();
            injectPageHelperAndPasswords();
        });

        wc.on('did-finish-load', () => {
            tabEntry.isLoading = false;
            const currentUrl = wc.getURL();
            const currentTitle = wc.getTitle();
            emitTabUpdate();
            injectCosmeticCssForPage(wc);
            scanDomAndInjectCosmetics(wc);
            injectPageHelperAndPasswords();
            if (!isIncognito) {
                recordHistoryVisit(currentUrl, currentTitle, tabEntry.favicon);
            }
        });

        wc.on('did-fail-load', (_event, errorCode, errorDesc, validatedURL, isMainFrame) => {
            tabEntry.isLoading = false;
            // Ignore -3 (ERR_ABORTED during fast redirects/user navigation)
            if (!isMainFrame || errorCode === -3) {
                emitTabUpdate();
                return;
            }

            if (validatedURL && validatedURL.startsWith('https://') && [-102, -107, -113, -200, -201, -202].includes(errorCode)) {
                try {
                    const u = new URL(validatedURL);
                    if (!failedHttpsHosts.has(u.hostname.toLowerCase())) {
                        failedHttpsHosts.add(u.hostname.toLowerCase());
                        u.protocol = 'http:';
                        wc.loadURL(u.href).catch(() => {});
                        return;
                    }
                } catch (_e) {}
            }

            if (validatedURL && !validatedURL.startsWith('data:')) {
                tabEntry.failedTargetUrl = validatedURL;
                wc.loadURL(buildErrorPageDataUrl(validatedURL, errorCode, errorDesc)).catch(() => {});
            }
            emitTabUpdate();
        });

        wc.on('found-in-page', (_event, result) => {
            safeSend(win.webContents, 'find-results', {
                activeMatchOrdinal: result.activeMatchOrdinal,
                matches: result.matches
            });
        });

        wc.on('render-process-gone', (_event, details) => {
            if (details.reason !== 'clean-exit' && !wc.isDestroyed()) {
                setTimeout(() => {
                    if (!wc.isDestroyed()) wc.reload();
                }, 800);
            }
        });

        // Chrome/Edge parity: handle browser shortcuts even when focus is inside webpage BrowserView
        wc.on('before-input-event', (event, input) => {
            if (input.type !== 'keyDown') return;
            const mod = input.control || input.meta;
            const key = (input.key || '').toLowerCase();

            if (input.key === 'F11') {
                event.preventDefault();
                win.setFullScreen(!win.isFullScreen());
            } else if (input.key === 'F12' || (mod && input.shift && key === 'i')) {
                event.preventDefault();
                wc.openDevTools({ mode: 'detach' });
            } else if ((input.shift && input.key === 'F5') || (mod && input.key === 'F5') || (mod && input.shift && key === 'r')) {
                event.preventDefault();
                wc.reloadIgnoringCache();
            } else if (input.key === 'F5' || (mod && !input.shift && key === 'r')) {
                event.preventDefault();
                wc.reload();
            } else if (input.alt && input.key === 'ArrowLeft') {
                event.preventDefault();
                if (wc.canGoBack()) wc.goBack();
            } else if (input.alt && input.key === 'ArrowRight') {
                event.preventDefault();
                if (wc.canGoForward()) wc.goForward();
            } else if (input.alt && input.key === 'Home') {
                event.preventDefault();
                wc.loadURL(NEW_TAB_URL);
            } else if ((input.alt && key === 'd') || input.key === 'F6') {
                event.preventDefault();
                win.webContents.focus();
                safeSend(win.webContents, 'shortcut-relay', { key: 'l', shift: false });
            } else if (mod && !input.shift && key === 'u') {
                event.preventDefault();
                const cur = wc.getURL();
                if (cur && !cur.startsWith('view-source:')) createTab('view-source:' + cur, isIncognito, win);
            } else if (mod && !input.shift && key === 'n') {
                event.preventDefault();
                createBrowserWindow(false);
            } else if (mod && input.shift && key === 'w') {
                event.preventDefault();
                win.close();
            } else if (mod && !input.shift && key === 'm') {
                event.preventDefault();
                const nextMuted = !wc.isAudioMuted();
                wc.setAudioMuted(nextMuted);
                tabEntry.isMuted = nextMuted;
                syncTabsToWindow(win);
            } else if (mod && input.shift && key === 't') {
                event.preventDefault();
                const last = closedTabsStack.pop();
                if (last?.url) createTab(last.url, isIncognito, win);
            } else if (mod && key === 't') {
                event.preventDefault();
                createTab(NEW_TAB_URL, isIncognito, win);
            } else if ((mod && !input.shift && key === 'w') || (mod && input.key === 'F4')) {
                event.preventDefault();
                closeTabById(tabId, win, false);
            } else if (mod && key === 'p') {
                event.preventDefault();
                wc.print({ silent: false, printBackground: true });
            } else if (mod && !input.shift && key === 'o') {
                event.preventDefault();
                openFileDialogForWindow(win);
            } else if (mod && !input.shift && key === 's') {
                event.preventDefault();
                savePageDialog(wc, win);
            } else if (mod && (key === '=' || key === '+')) {
                event.preventDefault();
                const z = Math.min(3.0, Number(((wc.getZoomFactor() || 1.0) + 0.1).toFixed(2)));
                wc.setZoomFactor(z);
                syncTabsToWindow(win);
            } else if (mod && key === '-') {
                event.preventDefault();
                const z = Math.max(0.5, Number(((wc.getZoomFactor() || 1.0) - 0.1).toFixed(2)));
                wc.setZoomFactor(z);
                syncTabsToWindow(win);
            } else if (mod && key === '0') {
                event.preventDefault();
                wc.setZoomFactor(1.0);
                syncTabsToWindow(win);
            } else if (mod && !input.shift && ['l', 'k', 'i', 'f', 'd', 'h', 'j', 'g'].includes(key)) {
                event.preventDefault();
                win.webContents.focus();
                safeSend(win.webContents, 'shortcut-relay', { key, shift: false });
            } else if (mod && input.shift && ['b', 's', 'n', 'o', 'g', 'z', 'e', 'y', 'delete'].includes(key)) {
                event.preventDefault();
                win.webContents.focus();
                safeSend(win.webContents, 'shortcut-relay', { key, shift: true });
            } else if (input.shift && input.key === 'Escape') {
                event.preventDefault();
                win.webContents.focus();
                safeSend(win.webContents, 'shortcut-relay', { key: 'escape', shift: true });
            } else if (input.key === 'F3') {
                event.preventDefault();
                win.webContents.focus();
                safeSend(win.webContents, 'shortcut-relay', { key: 'g', shift: Boolean(input.shift) });
            } else if (mod && (input.key === 'Tab' || input.key === 'PageDown' || input.key === 'PageUp' || /^[1-9]$/.test(key))) {
                event.preventDefault();
                const winTabs = getWindowTabs(win);
                if (winTabs.length > 0) {
                    const st = getWinState(win);
                    if (input.key === 'Tab' || input.key === 'PageDown' || input.key === 'PageUp') {
                        const idx = winTabs.findIndex((t) => t.id === st?.activeTabId);
                        const goPrev = input.key === 'PageUp' || (input.key === 'Tab' && input.shift);
                        const nextIdx = goPrev ? (idx - 1 + winTabs.length) % winTabs.length : (idx + 1) % winTabs.length;
                        if (st && winTabs[nextIdx]) st.activeTabId = winTabs[nextIdx].id;
                    } else {
                        const num = Number(key);
                        const target = num === 9 ? winTabs[winTabs.length - 1] : winTabs[num - 1];
                        if (st && target) st.activeTabId = target.id;
                    }
                    updateLayout(win);
                    syncTabsToWindow(win);
                }
            }
        });

        wc.loadURL(resolvedUrl).catch((err) => {
            console.warn('[TAB] Load warning:', err.message);
        });

        return tabEntry;
    }

    function closeTabById(tabId, senderWin = null, forcePinned = false) {
        const tabEntry = tabs.get(tabId);
        if (!tabEntry) return;
        if (tabEntry.isPinned && !forcePinned) return;
        const win = tabEntry.parentWindow || senderWin || primaryWindow;
        const wcId = tabEntry.view.webContents.isDestroyed() ? null : tabEntry.view.webContents.id;

        if (!tabEntry.isIncognito && !tabEntry.view.webContents.isDestroyed()) {
            const rawUrl = tabEntry.view.webContents.getURL() || tabEntry.url || '';
            const disp = toDisplayUrl(rawUrl);
            if (rawUrl && disp !== 'potato://newtab' && !rawUrl.startsWith('data:')) {
                closedTabsStack.push({ url: rawUrl, title: tabEntry.title || disp });
                if (closedTabsStack.length > 25) closedTabsStack.shift();
            }
        }

        if (win && !win.isDestroyed()) {
            try { win.removeBrowserView(tabEntry.view); } catch (_e) {}
        }

        try {
            if (!tabEntry.view.webContents.isDestroyed()) {
                tabEntry.view.webContents.setAudioMuted(true);
                tabEntry.view.webContents.stop();
                tabEntry.view.webContents.destroy();
            }
        } catch (_e) {}

        tabs.delete(tabId);
        if (wcId) tabShields.delete(wcId);

        if (!win || win.isDestroyed()) return;
        const st = getWinState(win);
        const remaining = getWindowTabs(win);

        if (remaining.length === 0) {
            if (win === primaryWindow) {
                createTab(NEW_TAB_URL, false, win);
            } else {
                win.close();
            }
            return;
        }

        if (st.splitTabId === tabId) {
            st.splitTabId = null;
            st.splitActive = false;
        }

        if (st.activeTabId === tabId) {
            st.activeTabId = remaining[remaining.length - 1].id;
        }

        updateLayout(win);
        syncTabsToWindow(win);
    }

    async function createBrowserWindow(isIncognito = false, profilePartition = 'persist:potato') {
        const win = new BrowserWindow({
            width: 1320,
            height: 860,
            minWidth: 760,
            minHeight: 520,
            frame: false,
            show: !IS_SMOKE_TEST,
            backgroundColor: PALETTE_BG[privacyStats.theme] || '#f4efe4',
            webPreferences: {
                preload: path.join(__dirname, 'preload.js'),
                contextIsolation: true,
                nodeIntegration: false,
                spellcheck: false
            },
            title: isIncognito ? 'POTATO Browser (Private)' : 'POTATO Browser',
            icon: path.join(__dirname, 'assets', 'icon.png')
        });

        if (!isIncognito && !primaryWindow) {
            primaryWindow = win;
        }

        const st = getWinState(win);
        st.profilePartition = profilePartition || 'persist:potato';
        if (profilePartition && profilePartition !== 'persist:potato') {
            const profSess = session.fromPartition(profilePartition);
            attachShieldsToSession(profSess);
            syncBundledUBlockForSession(profSess);
        }

        const onBoundsChange = () => {
            if (win.isDestroyed()) return;
            updateLayout(win);
            safeSend(win.webContents, 'window-state', { isMaximized: win.isMaximized() });
        };

        win.on('resize', onBoundsChange);
        win.on('maximize', onBoundsChange);
        win.on('unmaximize', onBoundsChange);
        win.on('enter-full-screen', onBoundsChange);
        win.on('leave-full-screen', onBoundsChange);

        win.on('closed', () => {
            for (const [id, info] of Array.from(tabs.entries())) {
                if (info.parentWindow === win) {
                    try {
                        if (!info.view.webContents.isDestroyed()) info.view.webContents.destroy();
                    } catch (_e) {}
                    tabs.delete(id);
                }
            }
            winStates.delete(win.id);
            if (win === primaryWindow) primaryWindow = null;
        });

        win.webContents.once('did-finish-load', () => {
            safeSend(win.webContents, 'init-state', {
                isIncognito,
                theme: privacyStats.theme,
                searchEngine: privacyStats.searchEngine,
                showBookmarksBar: Boolean(privacyStats.showBookmarksBar),
                verticalTabs: Boolean(privacyStats.verticalTabs),
                startupBehavior: privacyStats.startupBehavior || 'newtab',
                profilePartition
            });
            if (!isIncognito && !IS_SMOKE_TEST && privacyStats.startupBehavior === 'restore') {
                const savedUrls = (sessionMgr.loadSession() || []).filter((u) => u && !u.startsWith('data:'));
                if (savedUrls.length > 0) {
                    savedUrls.slice(0, 12).forEach((u) => createTab(u, false, win));
                    return;
                }
            }
            createTab(isIncognito ? INCOGNITO_PAGE_URL : NEW_TAB_URL, isIncognito, win);
        });

        await win.loadFile(path.join(__dirname, 'src', 'index.html'));
        return win;
    }

    async function extractViewContext(tabEntry, maxChars = 14000) {
        if (!tabEntry || tabEntry.view.webContents.isDestroyed()) {
            return { id: null, title: '', url: '', description: '', headings: [], selectedText: '', content: '' };
        }
        const wc = tabEntry.view.webContents;
        const rawUrl = wc.getURL() || tabEntry.url || '';
        const dispUrl = toDisplayUrl(rawUrl);

        if (!dispUrl || dispUrl.startsWith('potato://')) {
            return {
                id: tabEntry.id,
                title: tabEntry.title || 'New Tab',
                url: dispUrl || 'potato://newtab',
                description: 'Browser internal start page',
                headings: [],
                selectedText: '',
                content: ''
            };
        }

        try {
            const extracted = await withTimeout(
                wc.executeJavaScript(`
                    (() => {
                        const selectedText = (window.getSelection ? window.getSelection().toString() : '').trim().slice(0, 4000);
                        const description = document.querySelector('meta[name="description"]')?.content
                            || document.querySelector('meta[property="og:description"]')?.content
                            || '';
                        const headings = Array.from(document.querySelectorAll('h1, h2, h3'))
                            .map(h => (h.innerText || '').trim())
                            .filter(Boolean)
                            .slice(0, 15);
                        const root = document.querySelector('article, main, [role="main"]') || document.body;
                        let content = '';
                        if (root) {
                            const clone = root.cloneNode(true);
                            clone.querySelectorAll('script, style, noscript, svg, nav, footer, aside, iframe, .ad, .ads').forEach(el => el.remove());
                            content = (clone.innerText || '').replace(/\\s+/g, ' ').trim();
                        }
                        return {
                            title: document.title || '',
                            description: description.slice(0, 500),
                            headings,
                            selectedText,
                            content: content.slice(0, ${Number(maxChars) || 14000})
                        };
                    })()
                `),
                3000
            );
            return {
                id: tabEntry.id,
                title: extracted.title || tabEntry.title || dispUrl,
                url: dispUrl,
                description: extracted.description || '',
                headings: extracted.headings || [],
                selectedText: extracted.selectedText || '',
                content: extracted.content || ''
            };
        } catch (_err) {
            return {
                id: tabEntry.id,
                title: tabEntry.title || dispUrl,
                url: dispUrl,
                description: '',
                headings: [],
                selectedText: '',
                content: ''
            };
        }
    }

    function resolveSenderWindow(event) {
        const direct = BrowserWindow.fromWebContents(event.sender);
        if (direct) return direct;
        for (const t of tabs.values()) {
            if (!t.view.webContents.isDestroyed() && t.view.webContents.id === event.sender.id) {
                return t.parentWindow;
            }
        }
        return primaryWindow;
    }

    function resolveSenderTab(event) {
        for (const t of tabs.values()) {
            if (!t.view.webContents.isDestroyed() && t.view.webContents.id === event.sender.id) {
                return t;
            }
        }
        return null;
    }

    async function savePageDialog(wc, win) {
        if (!wc || wc.isDestroyed()) return { success: false };
        const rawTitle = (wc.getTitle() || 'page').replace(/[<>:"/\\|?*]+/g, '_').slice(0, 60);
        const res = await dialog.showSaveDialog(win, {
            title: 'Save Page As',
            defaultPath: path.join(app.getPath('downloads'), `${rawTitle}.html`),
            filters: [
                { name: 'Webpage, Complete', extensions: ['html', 'htm'] },
                { name: 'HTML Only', extensions: ['html'] }
            ]
        });
        if (res.canceled || !res.filePath) return { success: false };
        try {
            await wc.savePage(res.filePath, res.filePath.endsWith('.htm') ? 'HTMLOnly' : 'HTMLComplete');
            return { success: true, filePath: res.filePath };
        } catch (err) {
            return { success: false, message: err.message };
        }
    }

    async function ensureOmnibarPopup(win) {
        if (!win || win.isDestroyed()) return null;
        let pop = omnibarPopups.get(win.id);
        if (pop && !pop.isDestroyed()) return pop;
        pop = new BrowserWindow({
            parent: win,
            frame: false,
            transparent: true,
            show: false,
            focusable: false,
            skipTaskbar: true,
            hasShadow: false,
            resizable: false,
            movable: false,
            webPreferences: {
                preload: path.join(__dirname, 'preload.js'),
                contextIsolation: true,
                nodeIntegration: false
            }
        });
        omnibarPopups.set(win.id, pop);
        win.once('closed', () => {
            if (pop && !pop.isDestroyed()) pop.destroy();
            omnibarPopups.delete(win.id);
        });
        await pop.loadFile(path.join(__dirname, 'src', 'omnibar-popup.html'));
        return pop;
    }

    function hideOmnibarPopupForWin(win) {
        if (!win) return;
        const pop = omnibarPopups.get(win.id);
        if (pop && !pop.isDestroyed() && pop.isVisible()) {
            pop.hide();
        }
    }

    function isSearchQueryInput(rawInput) {
        const trimmed = String(rawInput || '').trim();
        if (!trimmed) return false;
        if (nextgen.resolveBangShortcut(trimmed) || nextgen.evaluateOmnibarInstant(trimmed)) return false;
        if (trimmed.startsWith('potato://') || /^(https?:\/\/|file:\/\/|data:)/i.test(trimmed)) return false;
        const unquoted = trimmed.replace(/^["']|["']$/g, '');
        if (/^([a-zA-Z]:[\\/]|\\\\|\/)/.test(unquoted)) return false;
        if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(trimmed)) return false;
        if (!trimmed.includes(' ') && /^[a-z0-9-]+(\.[a-z0-9-]+)+([/:?#].*)?$/i.test(trimmed)) return false;
        return true;
    }

    function recordSearchIfApplicable(rawInput, win) {
        const active = getActiveTab(win);
        const isIncog = active ? active.isIncognito : (win && win !== primaryWindow);
        if (isIncog) return;
        if (isSearchQueryInput(rawInput)) {
            nextgen.recordSearchQuery(app.getPath('userData'), rawInput);
        }
    }

    function buildOmnibarSuggestions(win, query) {
        const q = String(query || '').trim();
        const lower = q.toLowerCase();
        const items = [];
        const seen = new Set();

        const pushItem = (it) => {
            const key = `${it.kind}|${String(it.value || '').toLowerCase()}`;
            if (seen.has(key)) return;
            seen.add(key);
            items.push(it);
        };

        // 1. Direct URL, Calculator/Unit Convert, !bang, or Search suggestion
        if (q) {
            const instant = nextgen.evaluateOmnibarInstant(q);
            if (instant) {
                pushItem({ kind: 'copy', title: instant.display, sub: 'Press Enter or click to copy result', badge: instant.badge, value: instant.value });
            }
            const bang = nextgen.resolveBangShortcut(q);
            if (bang) {
                pushItem({ kind: 'url', title: `${bang.site}: ${bang.query || 'Open homepage'}`, sub: bang.url, badge: bang.bang, value: bang.url });
            } else {
                const looksUrl = !q.includes(' ') && (/^https?:\/\//i.test(q) || /^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(q));
                if (looksUrl) {
                    const target = /^https?:\/\//i.test(q) ? q : `https://${q}`;
                    pushItem({ kind: 'url', title: target, sub: 'Open website directly', badge: 'Visit', value: target });
                } else {
                    pushItem({ kind: 'search', title: q, sub: `Search with ${privacyStats.searchEngine}`, badge: 'Search', value: q });
                }
            }
        }

        // 2. Cached Previous Searches (prefix matches first, or top recent when empty)
        const cachedSearches = nextgen.getSearchCache(app.getPath('userData'));
        const matchedSearches = cachedSearches
            .filter((s) => !lower || s.query.toLowerCase().includes(lower))
            .sort((a, b) => {
                const aPre = lower && a.query.toLowerCase().startsWith(lower) ? 1 : 0;
                const bPre = lower && b.query.toLowerCase().startsWith(lower) ? 1 : 0;
                return bPre - aPre;
            })
            .slice(0, q ? 4 : 5);
        matchedSearches.forEach((s) => {
            pushItem({
                kind: 'search',
                title: s.query,
                sub: `Previous search (${s.count || 1}x) · ${privacyStats.searchEngine}`,
                badge: 'Recent Search',
                value: s.query,
                deletable: true
            });
        });

        if (q) {
            pushItem({ kind: 'tess', title: `Ask TESS: "${q}"`, sub: 'Open TESS AI with current tab context', badge: 'TESS AI', value: q });
        }

        // 3. Open Tabs
        getWindowTabs(win).forEach((t) => {
            const st = serializeTab(t);
            if (!lower || st.title.toLowerCase().includes(lower) || st.url.toLowerCase().includes(lower)) {
                pushItem({ kind: 'tab', title: st.title, sub: st.url, badge: 'Open Tab', value: String(st.id), tabId: st.id });
            }
        });

        // 4. Bookmarks
        loadJsonArray(getBookmarksPath()).forEach((b) => {
            if (items.length >= 10) return;
            if (!lower || (b.title || '').toLowerCase().includes(lower) || (b.url || '').toLowerCase().includes(lower)) {
                pushItem({ kind: 'url', title: b.title || b.url, sub: b.url, badge: 'Bookmark', value: b.url });
            }
        });

        // 5. History
        loadJsonArray(getHistoryPath()).forEach((h) => {
            if (items.length >= 11) return;
            if (!lower || (h.title || '').toLowerCase().includes(lower) || (h.url || '').toLowerCase().includes(lower)) {
                pushItem({ kind: 'url', title: h.title || h.url, sub: h.url, badge: 'History', value: h.url });
            }
        });

        return items.slice(0, 9);
    }

    // =========================================================================
    // IPC Registration
    // =========================================================================
    function registerIpcHandlers() {
        ipcMain.on('window-minimize', (e) => resolveSenderWindow(e)?.minimize());
        ipcMain.on('window-maximize', (e) => {
            const win = resolveSenderWindow(e);
            if (!win) return;
            if (win.isMaximized()) win.unmaximize();
            else win.maximize();
        });
        ipcMain.on('window-close', (e) => resolveSenderWindow(e)?.close());
        ipcMain.on('toggle-fullscreen', (e) => {
            const win = resolveSenderWindow(e);
            if (win) win.setFullScreen(!win.isFullScreen());
        });
        ipcMain.on('new-incognito-window', () => createBrowserWindow(true));

        ipcMain.on('new-tab', (e, targetUrl) => {
            const win = resolveSenderWindow(e);
            const isIncog = win && win !== primaryWindow;
            createTab(targetUrl || null, Boolean(isIncog), win);
        });

        ipcMain.on('switch-tab', (e, tabId) => {
            const win = resolveSenderWindow(e);
            if (!win || !tabs.has(tabId)) return;
            const prev = getActiveTab(win);
            if (prev && prev.id !== tabId) captureTabPreviewSafe(prev);
            const st = getWinState(win);
            st.activeTabId = tabId;
            const target = tabs.get(tabId);
            if (target) {
                target.lastActiveAt = Date.now();
                if (target.isHibernated && target.hibernatedUrl && !target.view.webContents.isDestroyed()) {
                    const wakeUrl = target.hibernatedUrl;
                    target.isHibernated = false;
                    target.hibernatedUrl = '';
                    target.isLoading = true;
                    target.view.webContents.loadURL(wakeUrl).catch(() => {});
                }
            }
            updateLayout(win);
            syncTabsToWindow(win);
        });

        ipcMain.on('close-tab', (e, tabId) => {
            closeTabById(tabId, resolveSenderWindow(e), true);
        });

        ipcMain.on('pin-tab', (e, tabId) => {
            const win = resolveSenderWindow(e);
            const tab = tabs.get(tabId);
            if (!tab) return;
            tab.isPinned = !tab.isPinned;
            // Reorder Map so pinned tabs stay on the left
            const entries = Array.from(tabs.entries());
            entries.sort((a, b) => Number(b[1].isPinned) - Number(a[1].isPinned));
            tabs.clear();
            for (const [k, v] of entries) tabs.set(k, v);
            syncTabsToWindow(win);
        });

        ipcMain.on('duplicate-tab', (e, tabId) => {
            const win = resolveSenderWindow(e);
            const tab = tabs.get(tabId);
            if (!tab || tab.view.webContents.isDestroyed()) return;
            const curUrl = tab.view.webContents.getURL() || tab.url;
            createTab(curUrl, tab.isIncognito, win);
        });

        ipcMain.on('close-other-tabs', (e, tabId) => {
            const win = resolveSenderWindow(e);
            const others = getWindowTabs(win).filter((t) => t.id !== tabId && !t.isPinned);
            for (const t of others) closeTabById(t.id, win, false);
        });

        ipcMain.on('reopen-closed-tab', (e) => {
            const win = resolveSenderWindow(e);
            const last = closedTabsStack.pop();
            if (last && last.url) {
                createTab(last.url, win && win !== primaryWindow, win);
            }
        });

        ipcMain.on('reorder-tab', (e, { draggedId, targetId }) => {
            const win = resolveSenderWindow(e);
            if (!draggedId || !targetId || draggedId === targetId) return;
            const entries = Array.from(tabs.entries());
            const fromIdx = entries.findIndex(([id]) => id === draggedId);
            const toIdx = entries.findIndex(([id]) => id === targetId);
            if (fromIdx === -1 || toIdx === -1) return;
            const [moved] = entries.splice(fromIdx, 1);
            entries.splice(toIdx, 0, moved);
            entries.sort((a, b) => Number(b[1].isPinned) - Number(a[1].isPinned));
            tabs.clear();
            for (const [k, v] of entries) tabs.set(k, v);
            syncTabsToWindow(win);
        });

        ipcMain.on('show-tab-menu', (e, tabId) => {
            const win = resolveSenderWindow(e);
            const tab = tabs.get(tabId);
            if (!win || !tab || tab.view.webContents.isDestroyed()) return;
            const menu = Menu.buildFromTemplate([
                { label: 'New Tab', click: () => createTab(NEW_TAB_URL, tab.isIncognito, win) },
                { type: 'separator' },
                { label: 'Reload', click: () => tab.view.webContents.reload() },
                { label: 'Duplicate', click: () => createTab(tab.view.webContents.getURL(), tab.isIncognito, win) },
                {
                    label: tab.isPinned ? 'Unpin Tab' : 'Pin Tab',
                    click: () => {
                        tab.isPinned = !tab.isPinned;
                        const entries = Array.from(tabs.entries());
                        entries.sort((a, b) => Number(b[1].isPinned) - Number(a[1].isPinned));
                        tabs.clear();
                        for (const [k, v] of entries) tabs.set(k, v);
                        syncTabsToWindow(win);
                    }
                },
                {
                    label: tab.groupId ? 'Remove from Group' : 'Add Tab to New Group',
                    click: () => {
                        if (tab.groupId) {
                            tab.groupId = null;
                        } else {
                            const gid = `grp-${Date.now().toString(36)}`;
                            const color = GROUP_COLORS[tabGroups.size % GROUP_COLORS.length];
                            tabGroups.set(gid, { id: gid, name: `Group ${tabGroups.size + 1}`, color, collapsed: false });
                            tab.groupId = gid;
                        }
                        syncTabsToWindow(win);
                    }
                },
                {
                    label: tab.view.webContents.isAudioMuted() ? 'Unmute Site' : 'Mute Site',
                    click: () => {
                        const nextMuted = !tab.view.webContents.isAudioMuted();
                        tab.view.webContents.setAudioMuted(nextMuted);
                        tab.isMuted = nextMuted;
                        syncTabsToWindow(win);
                    }
                },
                {
                    label: tab.isHibernated ? 'Wake Sleeping Tab' : 'Hibernate Tab (Free RAM)',
                    enabled: !tab.isPinned && getActiveTab(win)?.id !== tabId,
                    click: () => {
                        if (tab.isHibernated && tab.hibernatedUrl) {
                            const wakeUrl = tab.hibernatedUrl;
                            tab.isHibernated = false;
                            tab.hibernatedUrl = '';
                            tab.view.webContents.loadURL(wakeUrl).catch(() => {});
                            syncTabsToWindow(win);
                        } else {
                            hibernateTabById(tabId, win);
                        }
                    }
                },
                {
                    label: '✦ Auto-Group Open Tabs',
                    click: () => autoGroupTabsForWindow(win)
                },
                {
                    label: 'Move Tab to Space',
                    submenu: nextgen.getSpacesState(app.getPath('userData')).spaces.map((sp) => ({
                        label: sp.name,
                        type: 'radio',
                        checked: (tab.spaceId || 'main') === sp.id,
                        click: () => {
                            tab.spaceId = sp.id;
                            syncTabsToWindow(win);
                        }
                    }))
                },
                { type: 'separator' },
                {
                    label: 'Close Tab',
                    enabled: !tab.isPinned,
                    click: () => closeTabById(tabId, win, true)
                },
                {
                    label: 'Close Other Tabs',
                    click: () => {
                        getWindowTabs(win).filter((t) => t.id !== tabId && !t.isPinned).forEach((t) => closeTabById(t.id, win, false));
                    }
                },
                {
                    label: 'Reopen Closed Tab',
                    enabled: closedTabsStack.length > 0,
                    click: () => {
                        const last = closedTabsStack.pop();
                        if (last?.url) createTab(last.url, tab.isIncognito, win);
                    }
                }
            ]);
            menu.popup({ window: win });
        });

        // Zoom, Print, Save Page & Web Capture Screenshot
        ipcMain.handle('set-zoom', (e, modeOrDelta) => {
            const win = resolveSenderWindow(e);
            const active = getActiveTab(win);
            if (!active || active.view.webContents.isDestroyed()) return 1.0;
            const wc = active.view.webContents;
            let next = 1.0;
            if (modeOrDelta === 'reset') next = 1.0;
            else if (modeOrDelta === 'in') next = Math.min(3.0, (wc.getZoomFactor() || 1.0) + 0.1);
            else if (modeOrDelta === 'out') next = Math.max(0.5, (wc.getZoomFactor() || 1.0) - 0.1);
            else if (typeof modeOrDelta === 'number' && Number.isFinite(modeOrDelta)) {
                next = Math.max(0.5, Math.min(3.0, modeOrDelta));
            }
            next = Number(next.toFixed(2));
            wc.setZoomFactor(next);
            syncTabsToWindow(win);
            return next;
        });

        ipcMain.on('print-page', (e) => {
            const active = getActiveTab(resolveSenderWindow(e));
            if (active && !active.view.webContents.isDestroyed()) {
                active.view.webContents.print({ silent: false, printBackground: true });
            }
        });

        ipcMain.handle('save-page', async (e) => {
            const win = resolveSenderWindow(e);
            const active = getActiveTab(win);
            if (!active) return { success: false };
            return savePageDialog(active.view.webContents, win);
        });

        ipcMain.handle('capture-screenshot', async (e) => {
            const win = resolveSenderWindow(e);
            const active = getActiveTab(win);
            if (!active || active.view.webContents.isDestroyed()) return { success: false };
            try {
                const img = await active.view.webContents.capturePage();
                clipboard.writeImage(img);
                const picDir = app.getPath('pictures');
                const filePath = path.join(picDir, `POTATO-Capture-${Date.now()}.png`);
                await fs.promises.writeFile(filePath, img.toPNG());
                return { success: true, filePath };
            } catch (err) {
                return { success: false, message: err.message };
            }
        });

        // Omnibar Autocomplete Popup IPCs
        ipcMain.on('omnibar-suggest-query', async (e, { query, rect }) => {
            const win = resolveSenderWindow(e);
            if (!win || win.isDestroyed() || IS_SMOKE_TEST) return;
            const items = buildOmnibarSuggestions(win, query);
            if (items.length === 0) {
                hideOmnibarPopupForWin(win);
                return;
            }
            const pop = await ensureOmnibarPopup(win);
            if (!pop || pop.isDestroyed()) return;
            const winBounds = win.getContentBounds();
            const px = Math.round(winBounds.x + (rect?.left || 140));
            const py = Math.round(winBounds.y + (rect?.bottom || 78));
            const pw = Math.max(320, Math.round((rect?.width || 540) + 12));
            const ph = Math.min(380, items.length * 46 + 24);
            pop.setBounds({ x: px, y: py, width: pw, height: ph });
            safeSend(pop.webContents, 'omnibar-popup-data', { items, theme: privacyStats.theme });
            if (!pop.isVisible()) pop.showInactive();
        });

        ipcMain.on('omnibar-popup-hide', (e) => {
            hideOmnibarPopupForWin(resolveSenderWindow(e));
        });

        ipcMain.on('omnibar-popup-move', (e, delta) => {
            const win = resolveSenderWindow(e);
            const pop = win ? omnibarPopups.get(win.id) : null;
            if (pop && !pop.isDestroyed() && pop.isVisible()) {
                safeSend(pop.webContents, 'omnibar-popup-move', delta);
            }
        });

        ipcMain.handle('omnibar-popup-accept', async (e) => {
            const win = resolveSenderWindow(e);
            const pop = win ? omnibarPopups.get(win.id) : null;
            if (!pop || pop.isDestroyed() || !pop.isVisible()) return null;
            try {
                const chosen = await pop.webContents.executeJavaScript('window.__getSelectedOmnibarItem?.()');
                hideOmnibarPopupForWin(win);
                return chosen || null;
            } catch (_err) {
                return null;
            }
        });

        ipcMain.on('omnibar-popup-select', (e, item) => {
            const popWin = BrowserWindow.fromWebContents(e.sender);
            const parent = popWin ? popWin.getParentWindow() : resolveSenderWindow(e);
            if (parent) {
                hideOmnibarPopupForWin(parent);
                if (!item) return;
                if (item.kind === 'tab' && item.tabId) {
                    const st = getWinState(parent);
                    if (st && tabs.has(item.tabId)) {
                        st.activeTabId = item.tabId;
                        updateLayout(parent);
                        syncTabsToWindow(parent);
                    }
                } else if (item.kind === 'copy' && item.value) {
                    clipboard.writeText(String(item.value));
                    safeSend(parent.webContents, 'toast-message', `Copied: ${item.value}`);
                } else if (item.kind === 'tess') {
                    safeSend(parent.webContents, 'trigger-tess', { query: item.value });
                } else if (item.value) {
                    if (item.kind === 'search') recordSearchIfApplicable(item.value, parent);
                    const active = getActiveTab(parent);
                    if (active) active.view.webContents.loadURL(normalizeNavigationInput(item.value)).catch(() => {});
                }
            }
        });

        ipcMain.on('omnibar-popup-delete-search', async (e, queryText) => {
            const popWin = BrowserWindow.fromWebContents(e.sender);
            const parent = popWin ? popWin.getParentWindow() : resolveSenderWindow(e);
            if (!parent || !queryText) return;
            nextgen.deleteSearchQuery(app.getPath('userData'), queryText);
            const curInput = await parent.webContents.executeJavaScript('document.getElementById("url-input")?.value || ""').catch(() => '');
            const items = buildOmnibarSuggestions(parent, curInput);
            if (popWin && !popWin.isDestroyed()) {
                safeSend(popWin.webContents, 'omnibar-popup-data', { items, theme: privacyStats.theme });
            }
        });

        ipcMain.handle('get-search-cache', (e) => isInternalSender(e) ? nextgen.getSearchCache(app.getPath('userData')) : []);
        ipcMain.handle('record-search-query', (e, query) => {
            if (!isInternalSender(e)) return [];
            recordSearchIfApplicable(query, resolveSenderWindow(e));
            return nextgen.getSearchCache(app.getPath('userData'));
        });
        ipcMain.handle('delete-search-query', (e, query) => isInternalSender(e) ? nextgen.deleteSearchQuery(app.getPath('userData'), query) : []);
        ipcMain.handle('clear-search-cache', (e) => isInternalSender(e) ? nextgen.clearSearchCache(app.getPath('userData')) : []);

        ipcMain.on('mute-tab', (e, tabId) => {
            const t = tabs.get(tabId);
            if (!t || t.view.webContents.isDestroyed()) return;
            const nextMuted = !t.view.webContents.isAudioMuted();
            t.view.webContents.setAudioMuted(nextMuted);
            t.isMuted = nextMuted;
            syncTabsToWindow(t.parentWindow);
        });

        ipcMain.on('navigate', (e, rawInput) => {
            const win = resolveSenderWindow(e);
            recordSearchIfApplicable(rawInput, win);
            const active = getActiveTab(win);
            if (!active) {
                createTab(rawInput, false, win);
                return;
            }
            const targetUrl = normalizeNavigationInput(rawInput);
            active.failedTargetUrl = '';
            active.view.webContents.loadURL(targetUrl).catch((err) => {
                console.warn('[NAV] Load warning:', err.message);
            });
        });

        ipcMain.on('go-back', (e) => {
            const active = getActiveTab(resolveSenderWindow(e));
            if (active && active.view.webContents.canGoBack()) active.view.webContents.goBack();
        });

        ipcMain.on('go-forward', (e) => {
            const active = getActiveTab(resolveSenderWindow(e));
            if (active && active.view.webContents.canGoForward()) active.view.webContents.goForward();
        });

        ipcMain.on('reload', (e) => {
            const active = getActiveTab(resolveSenderWindow(e));
            if (!active) return;
            if (active.failedTargetUrl) {
                const retryUrl = active.failedTargetUrl;
                active.failedTargetUrl = '';
                active.view.webContents.loadURL(retryUrl).catch(() => {});
            } else {
                active.view.webContents.reload();
            }
        });

        ipcMain.on('stop-loading', (e) => {
            const active = getActiveTab(resolveSenderWindow(e));
            if (active) active.view.webContents.stop();
        });

        // Layout, Side Panel, Find Bar & Modal Snapshot
        ipcMain.on('set-sidebar-state', (e, payload) => {
            const win = resolveSenderWindow(e);
            const st = getWinState(win);
            if (!st) return;
            if (typeof payload === 'boolean') {
                st.sidebarOpen = payload;
            } else if (payload && typeof payload === 'object') {
                st.sidebarOpen = Boolean(payload.isOpen);
                if (Number.isFinite(payload.width) && payload.width >= 280) {
                    st.sidebarWidth = payload.width;
                }
            }
            updateLayout(win);
        });

        ipcMain.on('set-find-bar-state', (e, isOpen) => {
            const win = resolveSenderWindow(e);
            const st = getWinState(win);
            if (!st) return;
            st.findBarOpen = Boolean(isOpen);
            if (!st.findBarOpen) {
                const active = getActiveTab(win);
                if (active) active.view.webContents.stopFindInPage('clearSelection');
            }
            updateLayout(win);
        });

        ipcMain.handle('set-modal-open', async (e, isOpen) => {
            const win = resolveSenderWindow(e);
            const st = getWinState(win);
            if (!st) return { snapshot: null };

            if (isOpen) {
                let snapshot = null;
                const active = getActiveTab(win);
                if (active && !active.view.webContents.isDestroyed()) {
                    try {
                        const img = await withTimeout(active.view.webContents.capturePage(), 350);
                        snapshot = `data:image/jpeg;base64,${img.toJPEG(72).toString('base64')}`;
                    } catch (_err) {
                        snapshot = null;
                    }
                }
                st.modalOpen = true;
                updateLayout(win);
                return { snapshot };
            } else {
                st.modalOpen = false;
                updateLayout(win);
                return { snapshot: null };
            }
        });

        ipcMain.on('toggle-split-view', (e) => {
            const win = resolveSenderWindow(e);
            const st = getWinState(win);
            if (!st) return;
            st.splitActive = !st.splitActive;
            if (st.splitActive) {
                const winTabs = getWindowTabs(win);
                if (winTabs.length < 2) {
                    const activeBefore = st.activeTabId;
                    const created = createTab(NEW_TAB_URL, win !== primaryWindow, win);
                    if (created && activeBefore) {
                        st.activeTabId = activeBefore;
                        st.splitTabId = created.id;
                    }
                } else {
                    const other = winTabs.find((t) => t.id !== st.activeTabId);
                    st.splitTabId = other ? other.id : null;
                }
            } else {
                st.splitTabId = null;
            }
            updateLayout(win);
            syncTabsToWindow(win);
        });

        ipcMain.on('set-split-ratio', (e, ratio) => {
            const win = resolveSenderWindow(e);
            const st = getWinState(win);
            if (!st || !Number.isFinite(ratio)) return;
            st.splitRatio = Math.max(0.2, Math.min(0.8, ratio));
            updateLayout(win);
        });

        ipcMain.on('set-split-tab', (e, tabId) => {
            const win = resolveSenderWindow(e);
            const st = getWinState(win);
            if (!st || !tabs.has(tabId)) return;
            st.splitTabId = tabId;
            st.splitActive = true;
            updateLayout(win);
        });

        ipcMain.on('find-in-page', (e, payload) => {
            const active = getActiveTab(resolveSenderWindow(e));
            const text = typeof payload === 'string' ? payload : payload?.text;
            const options = (typeof payload === 'object' && payload?.options) ? payload.options : {};
            if (active && text) active.view.webContents.findInPage(text, options);
        });

        ipcMain.on('stop-find-in-page', (e) => {
            const active = getActiveTab(resolveSenderWindow(e));
            if (active) active.view.webContents.stopFindInPage('clearSelection');
        });

        ipcMain.on('open-devtools', (e) => {
            const active = getActiveTab(resolveSenderWindow(e));
            if (active) active.view.webContents.openDevTools({ mode: 'detach' });
        });

        // =====================================================================
        // Password Vault & Origin-Bound Autofill IPCs
        // =====================================================================
        ipcMain.on('password-form-submitted', (e, payload) => {
            const tab = resolveSenderTab(e);
            if (!tab || tab.isIncognito) return;
            const win = tab.parentWindow || primaryWindow;
            if (!win || win.isDestroyed()) return;

            const senderDomain = extractDomain(e.sender.getURL());
            const domain = (senderDomain && senderDomain !== 'potato://internal')
                ? senderDomain
                : String(payload?.domain || '').replace(/^www\./i, '').toLowerCase();
            const password = String(payload?.password || '');
            const username = String(payload?.username || '').trim();
            if (!domain || !password) return;

            const vault = loadPasswordVaultRaw();
            if (vault.neverSaveDomains.includes(domain)) return;

            const existing = vault.entries.find(
                (x) => x.domain === domain && (x.username || '').toLowerCase() === username.toLowerCase()
            );
            if (existing) {
                const currentPlain = decryptSecret(existing.passwordEnc, existing.encrypted);
                if (currentPlain === password) return; // Already saved identically
            }

            const st = getWinState(win);
            if (st) {
                st.passwordBarOpen = true;
                updateLayout(win);
            }
            safeSend(win.webContents, 'password-prompt', {
                domain,
                origin: payload?.origin || `https://${domain}`,
                username,
                password,
                isUpdate: Boolean(existing)
            });
        });

        ipcMain.handle('resolve-password-prompt', (e, payload) => {
            if (!isInternalSender(e)) return null;
            const win = resolveSenderWindow(e);
            const st = getWinState(win);
            if (st) {
                st.passwordBarOpen = false;
                updateLayout(win);
            }

            const action = payload?.action;
            const domain = String(payload?.domain || '').replace(/^www\./i, '').toLowerCase();
            if (action === 'save' && domain && payload?.password) {
                upsertPasswordEntry({
                    domain,
                    origin: payload.origin,
                    username: payload.username,
                    password: payload.password
                });
            } else if (action === 'never' && domain) {
                const vault = loadPasswordVaultRaw();
                if (!vault.neverSaveDomains.includes(domain)) {
                    vault.neverSaveDomains.push(domain);
                    savePasswordVaultRaw(vault);
                }
            }

            const updated = getDecryptedVaultForShell();
            safeSend(win?.webContents, 'passwords-updated', updated);
            pushSiteLoginsState(win);
            return updated;
        });

        ipcMain.handle('get-passwords', (e) => {
            if (!isInternalSender(e)) return { entries: [], neverSaveDomains: [] };
            return getDecryptedVaultForShell();
        });

        ipcMain.handle('save-password-manual', (e, data) => {
            if (!isInternalSender(e)) return null;
            const win = resolveSenderWindow(e);
            const rawDom = String(data?.domain || '').trim();
            const domain = rawDom.includes('://') ? extractDomain(rawDom) : rawDom.replace(/^www\./i, '').replace(/\/.*$/, '').toLowerCase();
            if (domain && data?.password) {
                upsertPasswordEntry({
                    domain,
                    origin: `https://${domain}`,
                    username: data.username || '',
                    password: data.password
                });
            }
            const updated = getDecryptedVaultForShell();
            safeSend(win?.webContents, 'passwords-updated', updated);
            pushSiteLoginsState(win);
            return updated;
        });

        ipcMain.handle('delete-password', (e, id) => {
            if (!isInternalSender(e)) return null;
            const win = resolveSenderWindow(e);
            const vault = loadPasswordVaultRaw();
            vault.entries = vault.entries.filter((x) => x.id !== id);
            savePasswordVaultRaw(vault);
            const updated = getDecryptedVaultForShell();
            safeSend(win?.webContents, 'passwords-updated', updated);
            pushSiteLoginsState(win);
            return updated;
        });

        ipcMain.handle('remove-never-save-domain', (e, domain) => {
            if (!isInternalSender(e)) return null;
            const vault = loadPasswordVaultRaw();
            vault.neverSaveDomains = vault.neverSaveDomains.filter((d) => d !== domain);
            savePasswordVaultRaw(vault);
            return getDecryptedVaultForShell();
        });

        ipcMain.handle('autofill-active-tab', async (e, accountId) => {
            if (!isInternalSender(e)) return { success: false };
            const active = getActiveTab(resolveSenderWindow(e));
            if (!active || active.view.webContents.isDestroyed()) return { success: false };
            const activeDomain = extractDomain(active.view.webContents.getURL());
            const vault = loadPasswordVaultRaw();
            const entry = accountId
                ? vault.entries.find((x) => x.id === accountId && x.domain === activeDomain)
                : vault.entries.find((x) => x.domain === activeDomain);
            if (!entry) return { success: false, message: 'No matching saved password for this domain' };
            const plain = decryptSecret(entry.passwordEnc, entry.encrypted);
            return fillCredentialsInWebContents(active.view.webContents, entry.username, plain);
        });

        ipcMain.on('request-page-autofill', (e, accountId) => {
            const senderDomain = extractDomain(e.sender.getURL());
            if (!senderDomain || senderDomain === 'potato://internal') return;
            const vault = loadPasswordVaultRaw();
            // Strict origin/domain binding: only autofill if page domain matches saved entry domain
            const entry = vault.entries.find((x) => x.id === accountId && x.domain === senderDomain);
            if (!entry) return;
            const plain = decryptSecret(entry.passwordEnc, entry.encrypted);
            fillCredentialsInWebContents(e.sender, entry.username, plain);
        });

        // =====================================================================
        // Smart Caching IPCs (HTTP Disk Cache + TESS AI Summary Cache)
        // =====================================================================
        ipcMain.handle('get-cache-stats', async (e) => {
            if (!isInternalSender(e)) return null;
            let diskCacheBytes = 0;
            try {
                diskCacheBytes = await session.fromPartition('persist:potato').getCacheSize();
            } catch (_err) {}
            const aiCache = loadAiCacheMap();
            const vault = loadPasswordVaultRaw();
            return {
                diskCacheBytes,
                aiCacheEntries: Object.keys(aiCache).length,
                savedPasswordsCount: vault.entries.length,
                enableAiCache: privacyStats.enableAiCache !== false
            };
        });

        ipcMain.handle('clear-http-cache', async (e) => {
            if (!isInternalSender(e)) return null;
            try {
                await session.fromPartition('persist:potato').clearCache();
                saveAiCacheMap({});
            } catch (err) {
                console.error('[CACHE] Clear failed:', err.message);
            }
            const diskCacheBytes = await session.fromPartition('persist:potato').getCacheSize().catch(() => 0);
            const vault = loadPasswordVaultRaw();
            return {
                diskCacheBytes,
                aiCacheEntries: 0,
                savedPasswordsCount: vault.entries.length,
                enableAiCache: privacyStats.enableAiCache !== false
            };
        });

        ipcMain.handle('get-ai-cache', (e, { url: pageUrl, promptKey }) => {
            if (!isInternalSender(e) || privacyStats.enableAiCache === false) return null;
            if (!pageUrl || pageUrl.startsWith('potato://')) return null;
            const map = loadAiCacheMap();
            const key = makeAiCacheKey(pageUrl, promptKey);
            const hit = map[key];
            if (!hit) return null;
            // 24-hour TTL
            if (Date.now() - (hit.timestamp || 0) > 24 * 60 * 60 * 1000) return null;
            return hit.response || null;
        });

        ipcMain.on('set-ai-cache', (e, { url: pageUrl, promptKey, response }) => {
            if (!isInternalSender(e) || privacyStats.enableAiCache === false) return;
            if (!pageUrl || pageUrl.startsWith('potato://') || !response) return;
            const map = loadAiCacheMap();
            const key = makeAiCacheKey(pageUrl, promptKey);
            map[key] = { response, timestamp: Date.now() };
            const keys = Object.keys(map);
            if (keys.length > 150) {
                const sorted = keys.sort((a, b) => (map[a].timestamp || 0) - (map[b].timestamp || 0));
                for (const oldKey of sorted.slice(0, keys.length - 150)) {
                    delete map[oldKey];
                }
            }
            saveAiCacheMap(map);
        });

        // =====================================================================
        // Shields & Privacy Settings
        // =====================================================================
        ipcMain.handle('get-shields-state', (e) => {
            return buildShieldsStateForWindow(resolveSenderWindow(e));
        });

        ipcMain.handle('toggle-site-shields', (e, domain) => {
            const win = resolveSenderWindow(e);
            const active = getActiveTab(win);
            const clean = (domain || (active ? extractDomain(active.view.webContents.getURL()) : ''))
                .replace(/^www\./i, '')
                .toLowerCase();

            if (clean && clean !== 'potato://internal') {
                const idx = privacyStats.allowlist.indexOf(clean);
                if (idx !== -1) privacyStats.allowlist.splice(idx, 1);
                else privacyStats.allowlist.push(clean);
                scheduleSavePrivacyStats();
                if (active && !active.view.webContents.isDestroyed()) {
                    active.view.webContents.reload();
                }
            }
            const nextState = buildShieldsStateForWindow(win);
            safeSend(win?.webContents, 'shields-updated', nextState);
            return nextState;
        });

        ipcMain.handle('update-privacy-setting', (e, { key, value }) => {
            const allowedKeys = [
                'blockAdsAndTrackers',
                'httpsOnly',
                'stripTrackingParams',
                'sendPrivacyHeaders',
                'enableAiCache',
                'showBookmarksBar',
                'verticalTabs',
                'autoHibernateTabs',
                'chameleonMode',
                'clipboardRing',
                'startupBehavior',
                'searchEngine',
                'theme'
            ];
            if (allowedKeys.includes(key)) {
                privacyStats[key] = key === 'theme' ? normalizePalette(value) : value;
                scheduleSavePrivacyStats();
                if (key === 'blockAdsAndTrackers') {
                    syncBundledUBlockForSession(session.fromPartition('persist:potato'));
                    syncBundledUBlockForSession(session.fromPartition('incognito'));
                }

                const settingsPayload = {
                    theme: privacyStats.theme,
                    searchEngine: privacyStats.searchEngine,
                    showBookmarksBar: Boolean(privacyStats.showBookmarksBar),
                    verticalTabs: Boolean(privacyStats.verticalTabs),
                    autoHibernateTabs: Boolean(privacyStats.autoHibernateTabs),
                    chameleonMode: Boolean(privacyStats.chameleonMode),
                    clipboardRing: Boolean(privacyStats.clipboardRing),
                    startupBehavior: privacyStats.startupBehavior || 'newtab'
                };
                for (const win of BrowserWindow.getAllWindows()) {
                    if (!win.isDestroyed()) {
                        win.setBackgroundColor(PALETTE_BG[privacyStats.theme] || '#f4efe4');
                        updateLayout(win);
                        safeSend(win.webContents, 'settings-updated', settingsPayload);
                    }
                }
                for (const t of tabs.values()) {
                    if (!t.view.webContents.isDestroyed()) {
                        const u = t.view.webContents.getURL();
                        if (u.startsWith('file://') || u.startsWith('potato://')) {
                            safeSend(t.view.webContents, 'settings-updated', settingsPayload);
                        } else if (key === 'theme' && u.startsWith('http')) {
                            injectCosmeticCssForPage(t.view.webContents);
                        }
                    }
                }
            }
            const win = resolveSenderWindow(e);
            const nextState = buildShieldsStateForWindow(win);
            safeSend(win?.webContents, 'shields-updated', nextState);
            return nextState;
        });

        ipcMain.handle('clear-storage-data', async (e) => {
            if (!isInternalSender(e)) return false;
            try {
                await session.fromPartition('persist:potato').clearStorageData({
                    storages: ['cookies', 'localstorage', 'indexdb', 'serviceworkers', 'cachestorage', 'websql']
                });
                saveJsonArray(getHistoryPath(), []);
                return true;
            } catch (err) {
                console.error('[PRIVACY] Clear data failed:', err.message);
                return false;
            }
        });

        // =====================================================================
        // TESS AI & Multi-Tab Context IPCs
        // =====================================================================
        ipcMain.handle('get-env-config', (e) => {
            if (!isInternalSender(e)) return {};
            return {
                GROQ_API_KEY: getEnv('GROQ_API_KEY') || '',
                OLLAMA_MODEL: getEnv('OLLAMA_MODEL') || 'llama3.2',
                OLLAMA_HOST: getEnv('OLLAMA_HOST') || 'http://localhost:11434'
            };
        });

        ipcMain.handle('get-active-tab-context', async (e) => {
            const active = getActiveTab(resolveSenderWindow(e));
            return extractViewContext(active, 14000);
        });

        ipcMain.handle('get-all-tabs-context', async (e) => {
            const win = resolveSenderWindow(e);
            const st = getWinState(win);
            const winTabs = getWindowTabs(win);
            return Promise.all(
                winTabs.map(async (t) => {
                    const ctx = await extractViewContext(t, 3500);
                    return { ...ctx, isActive: st ? st.activeTabId === t.id : false };
                })
            );
        });

        ipcMain.on('trigger-tess', (e, payload) => {
            const win = resolveSenderWindow(e);
            if (win && !win.isDestroyed()) safeSend(win.webContents, 'trigger-tess', payload);
        });

        ipcMain.on('selection-action', (e, data) => {
            const win = resolveSenderWindow(e);
            if (win && !win.isDestroyed()) safeSend(win.webContents, 'selection-action', data);
        });

        ipcMain.handle('capture-agent-observation', async (e) => {
            if (!isInternalSender(e)) return { url: '', title: '', screenshotDataUrl: '', pageText: '', elements: [] };
            const active = getActiveTab(resolveSenderWindow(e));
            if (!active || active.view.webContents.isDestroyed()) {
                return { url: '', title: '', screenshotDataUrl: '', pageText: '', elements: [] };
            }
            const wc = active.view.webContents;
            if (wc.isLoading()) {
                await new Promise((resolve) => {
                    const timer = setTimeout(resolve, 3000);
                    wc.once('did-stop-loading', () => { clearTimeout(timer); resolve(); });
                });
            }
            const pageUrl = toDisplayUrl(wc.getURL() || '');
            const title = wc.getTitle() || '';
            let screenshotDataUrl = '';
            try {
                if (!IS_SMOKE_TEST) {
                    const img = await withTimeout(wc.capturePage(), 1500);
                    if (img && !img.isEmpty()) {
                        const resized = img.resize({ width: 1024 });
                        screenshotDataUrl = 'data:image/jpeg;base64,' + resized.toJPEG(72).toString('base64');
                    }
                }
            } catch (_err) {}

            let domData = { elements: [], pageText: '' };
            try {
                domData = await withTimeout(wc.executeJavaScript(`(() => {
                    document.querySelectorAll('[data-tess-id]').forEach(n => n.removeAttribute('data-tess-id'));
                    const primarySel = 'input, textarea, select, button, [role="button"], [role="textbox"], [contenteditable="true"]';
                    const linkSel = 'a, [role="link"], h2 a, h3 a, [tabindex="0"]';
                    const ordered = [
                        ...Array.from(document.querySelectorAll(primarySel)),
                        ...Array.from(document.querySelectorAll(linkSel))
                    ];
                    const seen = new Set();
                    const out = [];
                    for (const el of ordered) {
                        if (seen.has(el)) continue;
                        seen.add(el);
                        if (out.length >= 120) break;
                        const rect = el.getBoundingClientRect();
                        if (rect.width < 6 || rect.height < 6) continue;
                        if (rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth) continue;
                        const style = window.getComputedStyle(el);
                        if (style.visibility === 'hidden' || style.display === 'none' || style.opacity === '0') continue;
                        const idx = out.length + 1;
                        el.setAttribute('data-tess-id', String(idx));
                        const text = (
                            el.innerText ||
                            el.value ||
                            el.getAttribute('aria-label') ||
                            el.getAttribute('placeholder') ||
                            el.getAttribute('name') ||
                            el.getAttribute('title') ||
                            ''
                        ).trim().replace(/\\s+/g, ' ').slice(0, 80);
                        out.push({
                            index: idx,
                            tag: el.tagName.toLowerCase(),
                            role: el.getAttribute('role') || el.tagName.toLowerCase(),
                            type: el.getAttribute('type') || '',
                            text,
                            disabled: Boolean(el.disabled || el.getAttribute('aria-disabled') === 'true'),
                            checked: el.checked !== undefined ? Boolean(el.checked) : undefined,
                            x: Math.round(rect.left + rect.width / 2),
                            y: Math.round(rect.top + rect.height / 2)
                        });
                    }
                    const pageText = (document.body?.innerText || '').trim().slice(0, 1500);
                    return { elements: out, pageText };
                })()`, true), 2000) || { elements: [], pageText: '' };
            } catch (_err) {}

            return { url: pageUrl, title, screenshotDataUrl, elements: domData.elements || [], pageText: domData.pageText || '' };
        });

        ipcMain.handle('execute-in-page', async (e, { action, target = '', value = '', index = null, x = null, y = null, pressEnter = false }) => {
            if (!isInternalSender(e)) return { success: false, message: 'Unauthorized sender.' };
            const active = getActiveTab(resolveSenderWindow(e));
            if (!active || active.view.webContents.isDestroyed()) {
                return { success: false, message: 'No active tab.' };
            }
            const wc = active.view.webContents;
            const safeTarget = JSON.stringify(String(target));
            const safeValue = JSON.stringify(String(value));

            try {
                if (action === 'click' && index !== null && index !== undefined) {
                    const domRes = await wc.executeJavaScript(`(() => {
                        const el = document.querySelector('[data-tess-id="${Number(index)}"]');
                        if (!el) return { found: false };
                        el.scrollIntoView({ block: 'center', behavior: 'instant' });
                        el.focus?.();
                        el.click();
                        return { found: true };
                    })()`, true);
                    if (domRes?.found) return { success: true, message: `Clicked element [${index}]` };
                }

                if ((action === 'type' || action === 'fill') && index !== null && index !== undefined) {
                    const prep = await wc.executeJavaScript(`(() => {
                        const el = document.querySelector('[data-tess-id="${Number(index)}"]');
                        if (!el) return { found: false };
                        el.scrollIntoView({ block: 'center', behavior: 'instant' });
                        el.focus();
                        if ('value' in el) {
                            const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
                            const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
                            if (setter) setter.call(el, '');
                            else el.value = '';
                        }
                        return { found: true };
                    })()`, true);
                    if (prep?.found) {
                        wc.focus();
                        await wc.insertText(String(value));
                        if (pressEnter) {
                            wc.sendInputEvent({ type: 'keyDown', keyCode: 'Return' });
                            wc.sendInputEvent({ type: 'keyUp', keyCode: 'Return' });
                        }
                        return { success: true, message: `Typed into element [${index}]` };
                    }
                }

                if (action === 'click' && typeof x === 'number' && typeof y === 'number') {
                    wc.focus();
                    wc.sendInputEvent({ type: 'mouseDown', x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 });
                    wc.sendInputEvent({ type: 'mouseUp', x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 });
                    return { success: true, message: `Clicked (${Math.round(x)}, ${Math.round(y)})` };
                }

                if ((action === 'type' || action === 'fill') && typeof x === 'number' && typeof y === 'number') {
                    wc.focus();
                    wc.sendInputEvent({ type: 'mouseDown', x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 });
                    wc.sendInputEvent({ type: 'mouseUp', x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 });
                    await new Promise((r) => setTimeout(r, 80));
                    await wc.executeJavaScript(`(() => {
                        const el = document.activeElement;
                        if (el && ('value' in el)) { el.value = ''; }
                    })()`, true).catch(() => {});
                    await wc.insertText(String(value));
                    if (pressEnter) {
                        wc.sendInputEvent({ type: 'keyDown', keyCode: 'Return' });
                        wc.sendInputEvent({ type: 'keyUp', keyCode: 'Return' });
                    }
                    return { success: true, message: `Typed into (${Math.round(x)}, ${Math.round(y)})` };
                }

                const script = `
                    (() => {
                        const action = ${JSON.stringify(String(action))};
                        const target = ${safeTarget};
                        const value = ${safeValue};
                        if (action === 'scroll') {
                            const dir = target.toLowerCase() === 'up' ? -520 : 520;
                            window.scrollBy({ top: dir, behavior: 'smooth' });
                            return { success: true, message: 'Scrolled ' + (dir < 0 ? 'up' : 'down') };
                        }
                        if (action === 'click') {
                            const needle = target.toLowerCase();
                            const nodes = Array.from(document.querySelectorAll('button, a, [role="button"], input[type="submit"], [role="link"], h1, h2, h3, h4, yt-formatted-string, [tabindex]'));
                            let match = nodes.find(el => {
                                const rect = el.getBoundingClientRect();
                                if (rect.width < 4 || rect.height < 4) return false;
                                const label = (el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim().toLowerCase();
                                return label && (label === needle || label.includes(needle) || (label.length > 3 && needle.includes(label)));
                            });
                            if (!match) {
                                const allTextNodes = Array.from(document.querySelectorAll('span, p, div')).filter(el => el.children.length === 0);
                                match = allTextNodes.find(el => {
                                    const rect = el.getBoundingClientRect();
                                    if (rect.width < 4 || rect.height < 4) return false;
                                    const label = (el.innerText || '').trim().toLowerCase();
                                    return label && label.includes(needle);
                                });
                            }
                            if (!match) return { success: false, message: 'Element not found: ' + target };
                            const clickable = match.closest('a, button, [role="button"], [role="link"]') || match;
                            clickable.scrollIntoView({ block: 'center', behavior: 'instant' });
                            clickable.click();
                            return { success: true, message: 'Clicked ' + target };
                        }
                        if (action === 'type' || action === 'fill') {
                            const inputs = Array.from(document.querySelectorAll('input, textarea'));
                            const needle = target.toLowerCase();
                            const el = inputs.find(i => {
                                const hint = (i.placeholder || i.name || i.getAttribute('aria-label') || '').toLowerCase();
                                return needle ? hint.includes(needle) : i.offsetParent !== null;
                            }) || document.querySelector('input[type="email"], input[type="search"], input[name="q"], input');
                            if (!el) return { success: false, message: 'Input field not found' };
                            el.focus();
                            const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
                            const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
                            if (setter) setter.call(el, value);
                            else el.value = value;
                            el.dispatchEvent(new Event('input', { bubbles: true }));
                            el.dispatchEvent(new Event('change', { bubbles: true }));
                            return { success: true, message: 'Typed into input' };
                        }
                        return { success: false, message: 'Unsupported action: ' + action };
                    })()
                `;
                return await wc.executeJavaScript(script);
            } catch (err) {
                return { success: false, message: err.message };
            }
        });

        // History, Bookmarks & Downloads
        ipcMain.handle('get-history', (_e, limit = 120) => {
            return loadJsonArray(getHistoryPath()).slice(0, limit);
        });

        ipcMain.handle('search-history', (_e, query = '') => {
            const q = String(query).toLowerCase();
            return loadJsonArray(getHistoryPath())
                .filter((h) => (h.url || '').toLowerCase().includes(q) || (h.title || '').toLowerCase().includes(q))
                .slice(0, 100);
        });

        ipcMain.handle('clear-history', () => {
            saveJsonArray(getHistoryPath(), []);
            return [];
        });

        ipcMain.handle('get-bookmarks', () => {
            return loadJsonArray(getBookmarksPath());
        });

        ipcMain.handle('toggle-bookmark', (e, data) => {
            const win = resolveSenderWindow(e);
            const rawUrl = data?.url || '';
            if (!rawUrl) return loadJsonArray(getBookmarksPath());
            const bookmarks = loadJsonArray(getBookmarksPath());
            const idx = bookmarks.findIndex((b) => b.url === rawUrl);
            if (idx !== -1) {
                bookmarks.splice(idx, 1);
            } else {
                bookmarks.unshift({
                    url: rawUrl,
                    title: data.title || rawUrl,
                    favicon: data.favicon || '',
                    timestamp: new Date().toISOString()
                });
            }
            saveJsonArray(getBookmarksPath(), bookmarks);
            safeSend(win?.webContents, 'bookmarks-updated', bookmarks);
            return bookmarks;
        });

        // Reading List (Read Later) & Persistent Downloads
        ipcMain.handle('get-reading-list', () => {
            return loadJsonArray(getReadingListPath());
        });

        ipcMain.handle('add-to-reading-list', (e, data) => {
            const win = resolveSenderWindow(e);
            const rawUrl = data?.url || '';
            if (!rawUrl || rawUrl.startsWith('potato://')) return loadJsonArray(getReadingListPath());
            const list = loadJsonArray(getReadingListPath());
            if (!list.some((x) => x.url === rawUrl)) {
                list.unshift({
                    id: `rl-${Date.now()}`,
                    url: rawUrl,
                    title: data.title || rawUrl,
                    favicon: data.favicon || '',
                    read: false,
                    timestamp: new Date().toISOString()
                });
                saveJsonArray(getReadingListPath(), list);
                safeSend(win?.webContents, 'reading-list-updated', list);
            }
            return list;
        });

        ipcMain.handle('toggle-reading-list-read', (e, id) => {
            const win = resolveSenderWindow(e);
            const list = loadJsonArray(getReadingListPath());
            const item = list.find((x) => x.id === id);
            if (item) {
                item.read = !item.read;
                saveJsonArray(getReadingListPath(), list);
                safeSend(win?.webContents, 'reading-list-updated', list);
            }
            return list;
        });

        ipcMain.handle('remove-from-reading-list', (e, id) => {
            const win = resolveSenderWindow(e);
            const list = loadJsonArray(getReadingListPath()).filter((x) => x.id !== id);
            saveJsonArray(getReadingListPath(), list);
            safeSend(win?.webContents, 'reading-list-updated', list);
            return list;
        });

        ipcMain.handle('get-downloads', () => {
            return loadJsonArray(getDownloadsPath());
        });

        ipcMain.handle('download-control', (_e, { id, action }) => {
            const item = activeDownloadItems.get(id);
            if (!item) return false;
            try {
                if (action === 'pause' && !item.isPaused()) item.pause();
                else if (action === 'resume' && item.canResume()) item.resume();
                else if (action === 'cancel') item.cancel();
                return true;
            } catch (_err) {
                return false;
            }
        });

        ipcMain.handle('clear-downloads', () => {
            saveJsonArray(getDownloadsPath(), []);
            return [];
        });

        ipcMain.handle('open-file-dialog', (e) => {
            if (!isInternalSender(e)) return [];
            return openFileDialogForWindow(resolveSenderWindow(e));
        });

        ipcMain.handle('open-local-file', (e, filePath) => {
            if (!isInternalSender(e)) return false;
            return openFileInBrowser(filePath, resolveSenderWindow(e));
        });

        ipcMain.on('open-downloaded-file', (e, filePath) => {
            if (filePath && fs.existsSync(filePath)) {
                openFileInBrowser(filePath, resolveSenderWindow(e) || primaryWindow);
            }
        });

        ipcMain.on('show-downloaded-file', (_e, filePath) => {
            if (filePath && fs.existsSync(filePath)) shell.showItemInFolder(filePath);
        });

        // =====================================================================
        // Site Info & Per-Site Permissions + Granular Clear Browsing Data
        // =====================================================================
        ipcMain.handle('get-site-info', async (e) => {
            const win = resolveSenderWindow(e);
            const active = getActiveTab(win);
            if (!active || active.view.webContents.isDestroyed()) {
                return { domain: '', url: '', isSecure: false, permissions: {}, cookieCount: 0 };
            }
            const rawUrl = active.view.webContents.getURL() || '';
            const disp = toDisplayUrl(rawUrl);
            const domain = extractDomain(rawUrl);
            const isSecure = rawUrl.startsWith('https://') || rawUrl.startsWith('potato://') || rawUrl.startsWith('file://');
            let cookieCount = 0;
            try {
                if (rawUrl.startsWith('http')) {
                    const cookies = await active.view.webContents.session.cookies.get({ url: rawUrl });
                    cookieCount = cookies.length;
                }
            } catch (_err) {}
            return {
                domain: domain === 'potato://internal' ? '' : domain,
                url: disp,
                isSecure,
                permissions: domain && domain !== 'potato://internal'
                    ? features.getSitePermissions(app.getPath('userData'), domain)
                    : {},
                washiSkinEnabled: domain && domain !== 'potato://internal'
                    ? features.isWashiSkinEnabled(app.getPath('userData'), domain)
                    : false,
                cookieCount
            };
        });

        ipcMain.handle('resolve-permission-prompt', (e, { requestId, allow }) => {
            if (!isInternalSender(e)) return false;
            const pending = pendingPermissionRequests.get(requestId);
            if (!pending) return false;
            clearTimeout(pending.timer);
            pendingPermissionRequests.delete(requestId);
            features.setSitePermission(app.getPath('userData'), pending.domain, pending.permission, allow ? 'allow' : 'block');
            try { pending.callback(Boolean(allow)); } catch (_err) {}
            const win = pending.win || resolveSenderWindow(e);
            const st = getWinState(win);
            if (st) {
                st.permissionBarOpen = false;
                updateLayout(win);
            }
            return true;
        });

        ipcMain.handle('toggle-site-washi-skin', (e, domain) => {
            if (!isInternalSender(e) || !domain) return false;
            const enabled = features.toggleWashiSkinSite(app.getPath('userData'), domain);
            const win = resolveSenderWindow(e);
            const active = getActiveTab(win);
            if (active && !active.view.webContents.isDestroyed()) {
                injectCosmeticCssForPage(active.view.webContents);
            }
            return enabled;
        });

        ipcMain.handle('set-site-permission', (_e, { domain, permission, value }) => {
            if (!domain || !permission) return {};
            return features.setSitePermission(app.getPath('userData'), domain, permission, value);
        });

        ipcMain.handle('clear-site-data', async (e) => {
            const win = resolveSenderWindow(e);
            const active = getActiveTab(win);
            if (!active || active.view.webContents.isDestroyed()) return false;
            try {
                const parsed = new URL(active.view.webContents.getURL());
                await active.view.webContents.session.clearStorageData({ origin: parsed.origin });
                return true;
            } catch (_err) {
                return false;
            }
        });

        ipcMain.handle('clear-browsing-data-granular', async (e, opts) => {
            if (!isInternalSender(e)) return false;
            try {
                const { history, cookies, cache, storage, range } = opts || {};
                const sess = session.fromPartition('persist:potato');
                if (cache) await sess.clearCache();
                const storages = [];
                if (cookies) storages.push('cookies');
                if (storage) storages.push('localstorage', 'indexdb', 'serviceworkers', 'cachestorage', 'websql');
                if (storages.length > 0) {
                    await sess.clearStorageData({ storages });
                }
                if (history) {
                    if (range === 'hour' || range === 'day') {
                        const cutoff = Date.now() - (range === 'hour' ? 3600000 : 86400000);
                        const filtered = loadJsonArray(getHistoryPath()).filter((h) => {
                            const t = Date.parse(h.timestamp || '') || 0;
                            return t < cutoff;
                        });
                        saveJsonArray(getHistoryPath(), filtered);
                    } else {
                        saveJsonArray(getHistoryPath(), []);
                        nextgen.clearSearchCache(app.getPath('userData'));
                    }
                }
                return true;
            } catch (_err) {
                return false;
            }
        });

        // =====================================================================
        // Tab Groups
        // =====================================================================
        ipcMain.handle('create-tab-group', (e, { tabId, name, color }) => {
            const win = resolveSenderWindow(e);
            const tab = tabs.get(tabId);
            if (!win || !tab) return null;
            const gid = `grp-${Date.now().toString(36)}`;
            const grp = {
                id: gid,
                name: (name || `Group ${tabGroups.size + 1}`).trim(),
                color: color || GROUP_COLORS[tabGroups.size % GROUP_COLORS.length],
                collapsed: false
            };
            tabGroups.set(gid, grp);
            tab.groupId = gid;
            syncTabsToWindow(win);
            return grp;
        });

        ipcMain.handle('update-tab-group', (e, { groupId, name, color, collapsed }) => {
            const win = resolveSenderWindow(e);
            const grp = tabGroups.get(groupId);
            if (!grp) return null;
            if (name !== undefined) grp.name = String(name).trim() || grp.name;
            if (color !== undefined) grp.color = color;
            if (collapsed !== undefined) grp.collapsed = Boolean(collapsed);
            syncTabsToWindow(win);
            return grp;
        });

        ipcMain.handle('remove-tab-from-group', (e, tabId) => {
            const win = resolveSenderWindow(e);
            const tab = tabs.get(tabId);
            if (tab) {
                tab.groupId = null;
                syncTabsToWindow(win);
            }
            return true;
        });

        // =====================================================================
        // Bookmark Folders, Editing & Chrome/Edge HTML Import/Export
        // =====================================================================
        ipcMain.handle('update-bookmark', (e, { url: targetUrl, title, folder }) => {
            const win = resolveSenderWindow(e);
            const bookmarks = loadJsonArray(getBookmarksPath());
            const bm = bookmarks.find((b) => b.url === targetUrl);
            if (bm) {
                if (title !== undefined) bm.title = String(title).trim() || bm.title;
                if (folder !== undefined) bm.folder = String(folder).trim();
                saveJsonArray(getBookmarksPath(), bookmarks);
                safeSend(win?.webContents, 'bookmarks-updated', bookmarks);
            }
            return bookmarks;
        });

        ipcMain.handle('export-bookmarks-html', async (e) => {
            const win = resolveSenderWindow(e);
            const bookmarks = loadJsonArray(getBookmarksPath());
            const res = await dialog.showSaveDialog(win, {
                title: 'Export Bookmarks',
                defaultPath: 'potato-bookmarks.html',
                filters: [{ name: 'HTML Bookmarks', extensions: ['html'] }]
            });
            if (res.canceled || !res.filePath) return { canceled: true };
            fs.writeFileSync(res.filePath, features.exportBookmarksToHtml(bookmarks), 'utf8');
            return { success: true, filePath: res.filePath };
        });

        ipcMain.handle('import-bookmarks-html', async (e) => {
            const win = resolveSenderWindow(e);
            const res = await dialog.showOpenDialog(win, {
                title: 'Import Bookmarks (Chrome / Edge HTML)',
                properties: ['openFile'],
                filters: [{ name: 'HTML Bookmarks', extensions: ['html', 'htm'] }]
            });
            if (res.canceled || !res.filePaths?.[0]) return { canceled: true };
            const raw = fs.readFileSync(res.filePaths[0], 'utf8');
            const imported = features.importBookmarksFromHtml(raw);
            const existing = loadJsonArray(getBookmarksPath());
            const seen = new Set(existing.map((b) => b.url));
            let added = 0;
            for (const item of imported) {
                if (!seen.has(item.url)) {
                    existing.push(item);
                    seen.add(item.url);
                    added += 1;
                }
            }
            saveJsonArray(getBookmarksPath(), existing);
            safeSend(win?.webContents, 'bookmarks-updated', existing);
            return { success: true, added, bookmarks: existing };
        });

        // =====================================================================
        // Reader Mode, Media / Picture-in-Picture & Page Translate
        // =====================================================================
        ipcMain.handle('toggle-reader-mode', async (e) => {
            if (!isInternalSender(e)) return false;
            const win = resolveSenderWindow(e);
            const active = getActiveTab(win);
            if (!active || active.view.webContents.isDestroyed()) return false;
            const wc = active.view.webContents;
            const isDark = privacyStats.theme === 'paper-dark';
            const rBg = isDark ? '#151210' : '#f4efe4';
            const rCard = isDark ? '#241f1b' : '#faf6ee';
            const rText = isDark ? '#faf4ec' : '#1a1512';
            const rMuted = isDark ? '#c2b6a8' : '#5c5046';
            const rAccent = isDark ? '#e8562a' : '#e04819';
            const rBorder = isDark ? 'rgba(250,244,236,0.14)' : 'rgba(26,21,18,0.14)';
            return wc.executeJavaScript(`(() => {
                const existing = document.getElementById('__potato_reader_overlay');
                if (existing) { existing.remove(); return false; }
                const root = document.querySelector('article, main, [role="main"]') || document.body;
                const title = document.querySelector('h1')?.innerText || document.title || 'Reader View';
                const paras = Array.from(root.querySelectorAll('p, h2, h3, li, blockquote'))
                    .map(el => ({ tag: el.tagName.toLowerCase(), text: (el.innerText || '').trim() }))
                    .filter(x => x.text.length > 20)
                    .slice(0, 120);
                const overlay = document.createElement('div');
                overlay.id = '__potato_reader_overlay';
                overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483646;overflow-y:auto;background:${rBg};color:${rText};padding:44px 24px 80px;font-family:Georgia,"Times New Roman",serif;';
                const wrap = document.createElement('div');
                let fontSize = 19;
                wrap.style.cssText = 'max-width:740px;margin:0 auto;padding:36px 40px;border-radius:16px;background:${rCard};border:1px solid ${rBorder};line-height:1.78;font-size:19px;';
                const bar = document.createElement('div');
                bar.style.cssText = 'position:fixed;top:16px;right:24px;display:flex;gap:6px;z-index:2147483647;';
                const mkBtn = (label, fn) => {
                    const b = document.createElement('button');
                    b.textContent = label;
                    b.style.cssText = 'padding:7px 12px;border-radius:8px;border:1px solid ${rBorder};background:${rCard};color:${rText};font-family:sans-serif;font-size:12px;font-weight:700;cursor:pointer;';
                    b.onclick = fn;
                    return b;
                };
                bar.appendChild(mkBtn('A-', () => { fontSize = Math.max(14, fontSize - 2); wrap.style.fontSize = fontSize + 'px'; }));
                bar.appendChild(mkBtn('A+', () => { fontSize = Math.min(28, fontSize + 2); wrap.style.fontSize = fontSize + 'px'; }));
                const closeBtn = mkBtn('Exit Reader', () => overlay.remove());
                closeBtn.style.background = '${rAccent}';
                closeBtn.style.color = '#ffffff';
                closeBtn.style.borderColor = '${rAccent}';
                bar.appendChild(closeBtn);

                const kicker = document.createElement('div');
                kicker.textContent = 'WASHI READER';
                kicker.style.cssText = 'display:inline-block;padding:2px 8px;border-radius:5px;border:1.5px solid ${rAccent};color:${rAccent};font-family:sans-serif;font-size:10px;font-weight:800;letter-spacing:0.08em;margin-bottom:14px;';
                const h1 = document.createElement('h1');
                h1.textContent = title;
                h1.style.cssText = 'font-size:32px;line-height:1.25;margin:0 0 22px;font-family:sans-serif;color:${rText};';
                wrap.appendChild(kicker);
                wrap.appendChild(h1);
                for (const p of paras) {
                    const node = document.createElement(p.tag === 'h2' || p.tag === 'h3' ? p.tag : 'p');
                    node.textContent = p.text;
                    node.style.cssText = 'margin:0 0 16px;color:' + (p.tag === 'blockquote' ? '${rMuted}' : '${rText}') + ';';
                    wrap.appendChild(node);
                }
                overlay.appendChild(bar);
                overlay.appendChild(wrap);
                document.body.appendChild(overlay);
                return true;
            })()`, true).catch(() => false);
        });

        ipcMain.handle('get-media-tabs', (e) => {
            const win = resolveSenderWindow(e);
            return getWindowTabs(win).map((t) => ({
                id: t.id,
                title: t.title,
                url: toDisplayUrl(t.url),
                isAudioPlaying: Boolean(t.isAudioPlaying),
                isMuted: t.view.webContents.isDestroyed() ? false : t.view.webContents.isAudioMuted()
            }));
        });

        ipcMain.handle('media-control', async (_e, { tabId, action }) => {
            const tab = tabs.get(tabId);
            if (!tab || tab.view.webContents.isDestroyed()) return false;
            const wc = tab.view.webContents;
            if (action === 'mute') {
                const next = !wc.isAudioMuted();
                wc.setAudioMuted(next);
                tab.isMuted = next;
                syncTabsToWindow(tab.parentWindow);
                return true;
            }
            if (action === 'playpause') {
                return wc.executeJavaScript(`(() => {
                    const m = document.querySelector('video, audio');
                    if (!m) return false;
                    if (m.paused) m.play(); else m.pause();
                    return true;
                })()`, true).catch(() => false);
            }
            if (action === 'pip') {
                return wc.executeJavaScript(`(async () => {
                    const v = document.querySelector('video');
                    if (!v || !document.pictureInPictureEnabled) return false;
                    if (document.pictureInPictureElement) await document.exitPictureInPicture();
                    else await v.requestPictureInPicture();
                    return true;
                })()`, true).catch(() => false);
            }
            return false;
        });

        ipcMain.handle('translate-active-page', (e, targetLang = 'en') => {
            const win = resolveSenderWindow(e);
            const active = getActiveTab(win);
            if (!active || active.view.webContents.isDestroyed()) return false;
            const currentUrl = active.view.webContents.getURL();
            if (!currentUrl.startsWith('http')) return false;
            const tl = encodeURIComponent(targetLang || 'en');
            active.view.webContents.loadURL(`https://translate.google.com/translate?sl=auto&tl=${tl}&u=${encodeURIComponent(currentUrl)}`);
            return true;
        });

        // =====================================================================
        // Address Autofill Vault
        // =====================================================================
        ipcMain.handle('get-address-profiles', () => features.getAddressProfiles(app.getPath('userData')));
        ipcMain.handle('save-address-profile', (_e, profile) => features.saveAddressProfile(app.getPath('userData'), profile));
        ipcMain.handle('delete-address-profile', (_e, id) => features.deleteAddressProfile(app.getPath('userData'), id));
        ipcMain.handle('autofill-address-active-tab', async (e, profileId) => {
            const win = resolveSenderWindow(e);
            const active = getActiveTab(win);
            if (!active || active.view.webContents.isDestroyed()) return false;
            const profile = features.getAddressProfiles(app.getPath('userData')).find((p) => p.id === profileId);
            if (!profile) return false;
            return active.view.webContents.executeJavaScript(`((p) => {
                const inputs = Array.from(document.querySelectorAll('input, textarea'));
                let filled = 0;
                const setVal = (el, val) => {
                    if (!val) return;
                    el.focus();
                    el.value = val;
                    el.dispatchEvent(new Event('input', { bubbles: true }));
                    el.dispatchEvent(new Event('change', { bubbles: true }));
                    filled++;
                };
                for (const el of inputs) {
                    const hint = (el.name + ' ' + el.id + ' ' + el.autocomplete + ' ' + el.placeholder).toLowerCase();
                    if (/email/.test(hint) || el.type === 'email') setVal(el, p.email);
                    else if (/phone|tel|mobile/.test(hint) || el.type === 'tel') setVal(el, p.phone);
                    else if (/name|full.?name/.test(hint)) setVal(el, p.fullName);
                    else if (/street|address|addr/.test(hint)) setVal(el, p.street);
                    else if (/city|town/.test(hint)) setVal(el, p.city);
                    else if (/state|province|region/.test(hint)) setVal(el, p.state);
                    else if (/zip|postal/.test(hint)) setVal(el, p.zip);
                    else if (/country/.test(hint)) setVal(el, p.country);
                }
                return filled > 0;
            })(${JSON.stringify(profile)})`, true).catch(() => false);
        });

        // =====================================================================
        // Multi-Profile Workspaces, Unpacked Extensions & Windows Default Browser
        // =====================================================================
        ipcMain.handle('get-profiles', () => features.getProfilesState(app.getPath('userData')));
        ipcMain.handle('create-profile', (_e, { name, color }) => {
            return features.createBrowserProfile(app.getPath('userData'), name, color);
        });
        ipcMain.handle('switch-profile', async (_e, profileId) => {
            const state = features.setActiveBrowserProfile(app.getPath('userData'), profileId);
            const prof = state.profiles.find((p) => p.id === profileId);
            if (!prof) return false;
            await createBrowserWindow(false, prof.partition);
            return true;
        });

        ipcMain.handle('get-extensions', () => {
            const sess = session.fromPartition('persist:potato');
            const loaded = typeof sess.getAllExtensions === 'function' ? sess.getAllExtensions() : [];
            const saved = features.getSavedExtensionPaths(app.getPath('userData'));
            return {
                loaded: loaded.map((ext) => ({ id: ext.id, name: ext.name, version: ext.version, path: ext.path })),
                savedPaths: saved
            };
        });

        ipcMain.handle('load-unpacked-extension', async (e) => {
            if (!isInternalSender(e)) return { canceled: true };
            const win = resolveSenderWindow(e);
            const res = await dialog.showOpenDialog(win, {
                title: 'Select Unpacked Chrome Extension Folder (manifest.json)',
                properties: ['openDirectory']
            });
            if (res.canceled || !res.filePaths?.[0]) return { canceled: true };
            try {
                const dir = res.filePaths[0];
                const ext = await session.fromPartition('persist:potato').loadExtension(dir, { allowFileAccess: true });
                features.saveExtensionPath(app.getPath('userData'), dir);
                return { success: true, name: ext.name, id: ext.id };
            } catch (err) {
                return { success: false, error: err.message };
            }
        });

        ipcMain.handle('open-ublock-dashboard', (e) => {
            if (!isInternalSender(e)) return false;
            const win = resolveSenderWindow(e);
            const sess = session.fromPartition('persist:potato');
            const loaded = typeof sess.getAllExtensions === 'function' ? sess.getAllExtensions() : [];
            const ubo = loaded.find((ext) => ext.name === 'uBlock Origin');
            if (!ubo) return false;
            createTab(`chrome-extension://${ubo.id}/dashboard.html`, false, win);
            return true;
        });

        ipcMain.handle('remove-extension', async (_e, { id, dirPath }) => {
            try {
                const sess = session.fromPartition('persist:potato');
                if (id && typeof sess.removeExtension === 'function') sess.removeExtension(id);
                if (dirPath) features.removeExtensionPath(app.getPath('userData'), dirPath);
                return true;
            } catch (_err) {
                return false;
            }
        });

        ipcMain.handle('register-default-browser', async (e) => {
            if (!isInternalSender(e)) return { success: false };
            if (process.platform !== 'win32') return { success: false, reason: 'Windows only' };
            try {
                const exe = process.execPath;
                const appArg = app.isPackaged ? `"%1"` : `"${path.resolve(__dirname)}" "%1"`;
                const cmdVal = `"${exe}" ${appArg}`;
                const regOps = [
                    ['add', 'HKCU\\Software\\Classes\\PotatoHTML\\shell\\open\\command', '/ve', '/d', cmdVal, '/f'],
                    ['add', 'HKCU\\Software\\Classes\\PotatoHTML', '/ve', '/d', 'POTATO Browser Document', '/f'],
                    ['add', 'HKCU\\Software\\RegisteredApplications', '/v', 'POTATO Browser', '/d', 'Software\\Clients\\StartMenuInternet\\POTATOBrowser\\Capabilities', '/f'],
                    ['add', 'HKCU\\Software\\Clients\\StartMenuInternet\\POTATOBrowser\\Capabilities\\URLAssociations', '/v', 'http', '/d', 'PotatoHTML', '/f'],
                    ['add', 'HKCU\\Software\\Clients\\StartMenuInternet\\POTATOBrowser\\Capabilities\\URLAssociations', '/v', 'https', '/d', 'PotatoHTML', '/f'],
                    ['add', 'HKCU\\Software\\Clients\\StartMenuInternet\\POTATOBrowser\\Capabilities\\FileAssociations', '/v', '.pdf', '/d', 'PotatoHTML', '/f'],
                    ['add', 'HKCU\\Software\\Clients\\StartMenuInternet\\POTATOBrowser\\Capabilities\\FileAssociations', '/v', '.html', '/d', 'PotatoHTML', '/f']
                ];
                for (const args of regOps) {
                    await new Promise((resolve) => execFile('reg.exe', args, () => resolve()));
                }
                shell.openExternal('ms-settings:defaultapps');
                return { success: true };
            } catch (err) {
                return { success: false, error: err.message };
            }
        });

        // =====================================================================
        // AI Agent Native Automation: Extract, Guardrail Banner, Config & Workflows
        // =====================================================================
        ipcMain.handle('extract-structured-data', async (e) => {
            if (!isInternalSender(e)) return null;
            const active = getActiveTab(resolveSenderWindow(e));
            if (!active || active.view.webContents.isDestroyed()) return null;
            return active.view.webContents.executeJavaScript(agentServer.EXTRACT_STRUCTURED_SCRIPT, true).catch(() => null);
        });

        ipcMain.on('set-agent-banner', (e, { active }) => {
            const win = resolveSenderWindow(e);
            const st = getWinState(win);
            if (!st) return;
            st.agentBannerOpen = Boolean(active);
            updateLayout(win);
        });

        ipcMain.handle('get-agent-config', (e) => {
            if (!isInternalSender(e)) return {};
            return {
                port: 4789,
                token: agentServer.getOrCreateAgentToken(app.getPath('userData')),
                enableCdp: Boolean(privacyStats.enableCdp)
            };
        });

        ipcMain.handle('get-workflows', (e) => {
            if (!isInternalSender(e)) return [];
            return agentServer.getWorkflows(app.getPath('userData'));
        });

        ipcMain.handle('save-workflow', (e, wf) => {
            if (!isInternalSender(e)) return [];
            return agentServer.saveWorkflow(app.getPath('userData'), wf);
        });

        ipcMain.handle('delete-workflow', (e, id) => {
            if (!isInternalSender(e)) return [];
            return agentServer.deleteWorkflow(app.getPath('userData'), id);
        });

        app.on('session-created', (sess) => {
            sess.on('will-download', (_event, item) => {
                const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
                const filename = item.getFilename();
                const totalBytes = item.getTotalBytes();
                activeDownloadItems.set(id, item);

                if (primaryWindow && !primaryWindow.isDestroyed()) {
                    safeSend(primaryWindow.webContents, 'download-started', { id, filename, totalBytes });
                }

                item.on('updated', (_ev, state) => {
                    if (primaryWindow && !primaryWindow.isDestroyed()) {
                        safeSend(primaryWindow.webContents, 'download-progress', {
                            id,
                            filename,
                            state: item.isPaused() ? 'paused' : state,
                            receivedBytes: item.getReceivedBytes(),
                            totalBytes: item.getTotalBytes()
                        });
                    }
                });

                item.once('done', (_ev, state) => {
                    activeDownloadItems.delete(id);
                    const record = {
                        id,
                        filename,
                        state,
                        path: item.getSavePath(),
                        totalBytes: item.getTotalBytes(),
                        timestamp: new Date().toISOString()
                    };
                    const dlList = loadJsonArray(getDownloadsPath());
                    dlList.unshift(record);
                    if (dlList.length > 100) dlList.length = 100;
                    saveJsonArray(getDownloadsPath(), dlList);

                    if (primaryWindow && !primaryWindow.isDestroyed()) {
                        safeSend(primaryWindow.webContents, 'download-complete', record);
                    }
                });
            });
        });
    }

    function extractFileArg(argv) {
        if (!Array.isArray(argv)) return null;
        for (const arg of argv.slice(1)) {
            if (!arg || arg.startsWith('-') || arg === '.' || arg.endsWith('main.js') || arg.endsWith('electron.exe')) continue;
            const clean = arg.replace(/^["']|["']$/g, '');
            if (fs.existsSync(clean) && fs.statSync(clean).isFile()) return clean;
        }
        return null;
    }

    app.on('second-instance', (_event, argv) => {
        if (primaryWindow && !primaryWindow.isDestroyed()) {
            if (primaryWindow.isMinimized()) primaryWindow.restore();
            primaryWindow.focus();
            const argFile = extractFileArg(argv);
            if (argFile) openFileInBrowser(argFile, primaryWindow);
        }
    });

    app.on('window-all-closed', () => {
        if (process.platform !== 'darwin') app.quit();
    });

    app.whenReady().then(async () => {
        if (IS_SMOKE_TEST) {
            setTimeout(() => {
                console.error('SMOKE_TEST_FAIL: Timed out after 15s');
                process.exit(1);
            }, 15000).unref();
        }

        loadPrivacyStats();

        protocol.registerFileProtocol('potato', (request, callback) => {
            try {
                const parsed = new URL(request.url);
                const host = parsed.hostname;
                let filePath = '';
                if (host === 'newtab' || host === 'landing') filePath = path.join(__dirname, 'src', 'newtab.html');
                else if (host === 'incognito') filePath = path.join(__dirname, 'src', 'incognito.html');
                else if (host === 'pdf-viewer') filePath = path.join(__dirname, 'src', 'pdf-viewer.html');
                else if (host === 'video-player') filePath = path.join(__dirname, 'src', 'video-player.html');
                else filePath = path.join(__dirname, 'src', host + parsed.pathname);
                callback({ path: path.normalize(filePath) });
            } catch (_e) {
                callback({ error: -6 });
            }
        });

        registerIpcHandlers();
        await setupShields();
        if (!IS_SMOKE_TEST) {
            const defaultSess = session.fromPartition('persist:potato');
            for (const extDir of features.getSavedExtensionPaths(app.getPath('userData'))) {
                if (fs.existsSync(extDir)) {
                    defaultSess.loadExtension(extDir, { allowFileAccess: true }).catch(() => {});
                }
            }
            agentServer.startAgentHttpServer({
                port: 4789,
                userDataDir: app.getPath('userData'),
                handlers: {
                    listTabs: async () => {
                        const win = primaryWindow && !primaryWindow.isDestroyed() ? primaryWindow : BrowserWindow.getAllWindows()[0];
                        return win ? getWindowTabs(win).map(serializeTab) : [];
                    },
                    navigate: async (targetUrl, newTab) => {
                        const win = primaryWindow && !primaryWindow.isDestroyed() ? primaryWindow : BrowserWindow.getAllWindows()[0];
                        if (!win) return { navigated: false };
                        if (newTab) {
                            const t = createTab(targetUrl, false, win);
                            return { navigated: Boolean(t), tabId: t?.id };
                        }
                        const active = getActiveTab(win);
                        if (active && !active.view.webContents.isDestroyed()) {
                            active.view.webContents.loadURL(normalizeNavigationInput(targetUrl));
                            return { navigated: true, tabId: active.id };
                        }
                        return { navigated: false };
                    },
                    observe: async () => {
                        const win = primaryWindow && !primaryWindow.isDestroyed() ? primaryWindow : BrowserWindow.getAllWindows()[0];
                        const active = getActiveTab(win);
                        if (!active || active.view.webContents.isDestroyed()) return { url: '', title: '', elements: [], pageText: '' };
                        const wc = active.view.webContents;
                        const text = await wc.executeJavaScript(`(document.body?.innerText || '').trim().slice(0, 2000)`, true).catch(() => '');
                        return { url: toDisplayUrl(wc.getURL() || ''), title: wc.getTitle() || '', pageText: text };
                    },
                    act: async (body) => {
                        const win = primaryWindow && !primaryWindow.isDestroyed() ? primaryWindow : BrowserWindow.getAllWindows()[0];
                        const active = getActiveTab(win);
                        if (!active || active.view.webContents.isDestroyed()) return { success: false, message: 'No active tab' };
                        const wc = active.view.webContents;
                        if (body.action === 'click' && typeof body.x === 'number' && typeof body.y === 'number') {
                            wc.focus();
                            wc.sendInputEvent({ type: 'mouseDown', x: Math.round(body.x), y: Math.round(body.y), button: 'left', clickCount: 1 });
                            wc.sendInputEvent({ type: 'mouseUp', x: Math.round(body.x), y: Math.round(body.y), button: 'left', clickCount: 1 });
                            return { success: true, message: `Clicked (${body.x}, ${body.y})` };
                        }
                        if (body.action === 'type' && body.value !== undefined) {
                            wc.focus();
                            await wc.insertText(String(body.value));
                            if (body.pressEnter) {
                                wc.sendInputEvent({ type: 'keyDown', keyCode: 'Return' });
                                wc.sendInputEvent({ type: 'keyUp', keyCode: 'Return' });
                            }
                            return { success: true, message: 'Typed text' };
                        }
                        if (body.action === 'scroll') {
                            const dir = body.direction === 'up' ? -520 : 520;
                            await wc.executeJavaScript(`window.scrollBy({ top: ${dir}, behavior: 'smooth' })`, true);
                            return { success: true, message: 'Scrolled' };
                        }
                        return { success: false, message: 'Unsupported action' };
                    },
                    extract: async () => {
                        const win = primaryWindow && !primaryWindow.isDestroyed() ? primaryWindow : BrowserWindow.getAllWindows()[0];
                        const active = getActiveTab(win);
                        if (!active || active.view.webContents.isDestroyed()) return null;
                        return active.view.webContents.executeJavaScript(agentServer.EXTRACT_STRUCTURED_SCRIPT, true).catch(() => null);
                    }
                }
            });
        }
        // Live Device Audio Loopback & Mobile Tunnel IPCs
        try {
            session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
                const u = wc && !wc.isDestroyed() ? (wc.getURL() || '') : '';
                if ((u.startsWith('file:') || u.startsWith('potato:')) && (permission === 'media' || permission === 'display-capture')) {
                    callback(true);
                    return;
                }
                callback(false);
            });
            session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
                const frameUrl = request.frame ? (request.frame.url || '') : '';
                if (!frameUrl.startsWith('file:') && !frameUrl.startsWith('potato:')) {
                    callback({});
                    return;
                }
                try {
                    const sources = await desktopCapturer.getSources({ types: ['screen'] });
                    if (sources.length > 0) {
                        callback({ video: sources[0], audio: 'loopback' });
                    } else {
                        callback({});
                    }
                } catch (_err) {
                    callback({});
                }
            });
        } catch (_err) {}

        ipcMain.handle('live-audio-tunnel-start', async (e, opts) => {
            if (!isInternalSender(e)) return { ok: false, error: 'Forbidden' };
            const senderWin = resolveSenderWindow(e);
            try {
                return await mobileTunnel.startMobileTunnel({
                    provider: opts?.provider || 'cloudflared',
                    port: opts?.port ?? 0,
                    onAsk: (prompt) => {
                        if (senderWin && !senderWin.isDestroyed()) {
                            safeSend(senderWin.webContents, 'live-audio-mobile-ask', prompt);
                        }
                    },
                    onClientCountChange: (count) => {
                        if (senderWin && !senderWin.isDestroyed()) {
                            safeSend(senderWin.webContents, 'live-audio-mobile-clients', count);
                        }
                    }
                });
            } catch (err) {
                return { ok: false, error: err?.message || 'Failed to start mobile tunnel' };
            }
        });

        ipcMain.handle('live-audio-tunnel-stop', async (e) => {
            if (!isInternalSender(e)) return { ok: false };
            return mobileTunnel.stopMobileTunnel();
        });

        ipcMain.handle('live-audio-push-event', async (e, payload) => {
            if (!isInternalSender(e)) return { ok: false };
            mobileTunnel.pushMobileEvent(payload);
            return { ok: true };
        });

        app.on('before-quit', () => {
            mobileTunnel.stopMobileTunnel().catch(() => {});
        });

        // =====================================================================
        // POTATO 2.0 Next-Gen Browser Helpers & Privileged IPCs
        // =====================================================================
        const tabPreviewPopups = new Map();
        let clipboardHistory = [];
        let lastClipboardText = '';

        async function ensureTabPreviewPopup(win) {
            if (!win || win.isDestroyed() || IS_SMOKE_TEST) return null;
            let pop = tabPreviewPopups.get(win.id);
            if (pop && !pop.isDestroyed()) return pop;
            pop = new BrowserWindow({
                width: 248,
                height: 200,
                frame: false,
                transparent: true,
                resizable: false,
                movable: false,
                focusable: false,
                skipTaskbar: true,
                show: false,
                parent: win,
                webPreferences: {
                    preload: path.join(__dirname, 'preload.js'),
                    contextIsolation: true,
                    nodeIntegration: false
                }
            });
            tabPreviewPopups.set(win.id, pop);
            win.once('closed', () => {
                if (!pop.isDestroyed()) pop.destroy();
                tabPreviewPopups.delete(win.id);
            });
            await pop.loadFile(path.join(__dirname, 'src', 'tab-preview-popup.html'));
            return pop;
        }

        function hideTabPreviewForWin(win) {
            if (!win) return;
            const pop = tabPreviewPopups.get(win.id);
            if (pop && !pop.isDestroyed() && pop.isVisible()) pop.hide();
        }

        ipcMain.handle('toggle-zen-mode', (e) => {
            if (!isInternalSender(e)) return { zenMode: false };
            const win = resolveSenderWindow(e);
            const st = getWinState(win);
            if (!st) return { zenMode: false };
            st.zenMode = !st.zenMode;
            updateLayout(win);
            safeSend(win.webContents, 'zen-mode-changed', { zenMode: st.zenMode });
            return { zenMode: st.zenMode };
        });

        ipcMain.on('show-tab-preview', async (e, { tabId, rect }) => {
            if (!isInternalSender(e) || IS_SMOKE_TEST) return;
            const win = resolveSenderWindow(e);
            const tab = tabs.get(tabId);
            if (!win || !tab) return;
            const pop = await ensureTabPreviewPopup(win);
            if (!pop || pop.isDestroyed()) return;
            const wb = win.getContentBounds();
            const ser = serializeTab(tab);
            const ph = tab.previewDataUrl ? 202 : 76;
            const isVert = Boolean(privacyStats.verticalTabs);
            const px = isVert
                ? Math.round(wb.x + VERTICAL_TABS_WIDTH + 8)
                : Math.max(wb.x + 8, Math.min(wb.x + wb.width - 256, Math.round(wb.x + (rect?.left || 20))));
            const py = isVert
                ? Math.max(wb.y + TOOLBAR_HEIGHT + 4, Math.min(wb.y + wb.height - ph - 8, Math.round(wb.y + (rect?.top || TOOLBAR_HEIGHT))))
                : Math.round(wb.y + (rect?.bottom || 38) + 4);
            pop.setBounds({ x: px, y: py, width: 248, height: ph });
            safeSend(pop.webContents, 'tab-preview-data', {
                title: ser.title,
                url: ser.url,
                previewDataUrl: tab.previewDataUrl || '',
                isHibernated: ser.isHibernated,
                isAudioPlaying: ser.isAudioPlaying,
                isPinned: ser.isPinned,
                theme: privacyStats.theme
            });
            if (!pop.isVisible()) pop.showInactive();
        });

        ipcMain.on('hide-tab-preview', (e) => {
            hideTabPreviewForWin(resolveSenderWindow(e));
        });

        ipcMain.handle('hibernate-tab', (e, tabId) => {
            if (!isInternalSender(e)) return false;
            return hibernateTabById(tabId, resolveSenderWindow(e));
        });

        ipcMain.handle('hibernate-inactive-tabs', (e) => {
            if (!isInternalSender(e)) return 0;
            const win = resolveSenderWindow(e);
            let count = 0;
            for (const t of getWindowTabs(win)) {
                if (hibernateTabById(t.id, win)) count++;
            }
            return count;
        });

        ipcMain.handle('auto-group-tabs', (e) => {
            if (!isInternalSender(e)) return 0;
            return autoGroupTabsForWindow(resolveSenderWindow(e));
        });

        ipcMain.handle('get-browser-metrics', (e) => {
            if (!isInternalSender(e)) return { metrics: [], tabs: [] };
            const win = resolveSenderWindow(e);
            const metrics = app.getAppMetrics().map((m) => ({
                pid: m.pid,
                type: m.type,
                memMB: Math.round(((m.memory?.workingSetSize || 0) / 1024) * 10) / 10,
                cpu: Math.round((m.cpu?.percentCPUUsage || 0) * 10) / 10
            }));
            const byPid = new Map(metrics.map((m) => [m.pid, m]));
            const tabList = getWindowTabs(win).map((t) => {
                const ser = serializeTab(t);
                const pid = t.view.webContents.isDestroyed() ? 0 : t.view.webContents.getOSProcessId();
                const pm = byPid.get(pid);
                return {
                    id: ser.id,
                    title: ser.title,
                    url: ser.url,
                    pid,
                    memMB: pm ? pm.memMB : 0,
                    cpu: pm ? pm.cpu : 0,
                    isHibernated: ser.isHibernated,
                    isPinned: ser.isPinned
                };
            });
            return { metrics, tabs: tabList };
        });

        // Spaces / Workspaces IPCs
        ipcMain.handle('get-spaces', (e) => {
            if (!isInternalSender(e)) return { activeSpaceId: 'main', spaces: [] };
            return nextgen.getSpacesState(app.getPath('userData'));
        });

        ipcMain.handle('create-space', (e, { name, color }) => {
            if (!isInternalSender(e)) return null;
            return nextgen.createSpace(app.getPath('userData'), name, color);
        });

        ipcMain.handle('delete-space', (e, id) => {
            if (!isInternalSender(e)) return null;
            const win = resolveSenderWindow(e);
            for (const t of tabs.values()) {
                if (t.spaceId === id) t.spaceId = 'main';
            }
            const state = nextgen.deleteSpace(app.getPath('userData'), id);
            if (win && !win.isDestroyed()) syncTabsToWindow(win);
            return state;
        });

        ipcMain.handle('switch-space', (e, spaceId) => {
            if (!isInternalSender(e)) return null;
            const win = resolveSenderWindow(e);
            const state = nextgen.setActiveSpace(app.getPath('userData'), spaceId);
            const st = getWinState(win);
            if (st) {
                st.activeSpaceId = state.activeSpaceId;
                const spaceTabs = getWindowTabs(win).filter((t) => (t.spaceId || 'main') === st.activeSpaceId);
                if (spaceTabs.length > 0) {
                    st.activeTabId = spaceTabs[0].id;
                    updateLayout(win);
                    syncTabsToWindow(win);
                } else {
                    createTab(NEW_TAB_URL, false, win);
                }
            }
            return state;
        });

        // Notes, Clips, Watchlist & Clipboard Ring IPCs
        ipcMain.handle('get-notes', (e) => isInternalSender(e) ? nextgen.getNotes(app.getPath('userData')) : []);
        ipcMain.handle('save-note', (e, note) => isInternalSender(e) ? nextgen.saveNote(app.getPath('userData'), note) : []);
        ipcMain.handle('delete-note', (e, id) => isInternalSender(e) ? nextgen.deleteNote(app.getPath('userData'), id) : []);

        ipcMain.handle('get-clips', (e) => isInternalSender(e) ? nextgen.getClips(app.getPath('userData')) : []);
        ipcMain.handle('add-clip', (e, clip) => isInternalSender(e) ? nextgen.addClip(app.getPath('userData'), clip) : []);
        ipcMain.handle('delete-clip', (e, id) => isInternalSender(e) ? nextgen.deleteClip(app.getPath('userData'), id) : []);

        ipcMain.handle('get-watchlist', (e) => isInternalSender(e) ? nextgen.getWatchlist(app.getPath('userData')) : []);
        ipcMain.handle('remove-watch-item', (e, id) => isInternalSender(e) ? nextgen.removeWatchItem(app.getPath('userData'), id) : []);
        ipcMain.handle('add-watch-active-tab', async (e) => {
            if (!isInternalSender(e)) return [];
            const active = getActiveTab(resolveSenderWindow(e));
            if (!active || active.view.webContents.isDestroyed()) return nextgen.getWatchlist(app.getPath('userData'));
            const wc = active.view.webContents;
            const pageUrl = wc.getURL() || '';
            if (!/^https?:\/\//i.test(pageUrl)) return nextgen.getWatchlist(app.getPath('userData'));
            const text = await wc.executeJavaScript('(document.body?.innerText || "").slice(0, 12000)', true).catch(() => '');
            const price = nextgen.extractPriceFromText(text);
            return nextgen.addWatchItem(app.getPath('userData'), {
                url: pageUrl,
                title: wc.getTitle() || pageUrl,
                lastPrice: price,
                lastHash: nextgen.hashText(text),
                snippet: text.replace(/\s+/g, ' ').trim().slice(0, 200)
            });
        });

        ipcMain.handle('check-watchlist-now', async (e) => {
            if (!isInternalSender(e)) return [];
            const dir = app.getPath('userData');
            const list = nextgen.getWatchlist(dir);
            for (const item of list) {
                try {
                    const res = await fetch(item.url, { headers: { 'User-Agent': CHROME_USER_AGENT } });
                    if (!res.ok) continue;
                    const html = await res.text();
                    const stripped = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                    const newPrice = nextgen.extractPriceFromText(stripped);
                    const newHash = nextgen.hashText(stripped);
                    nextgen.updateWatchItemCheck(dir, item.id, {
                        newPrice,
                        newHash,
                        snippet: stripped.slice(0, 200),
                        changed: Boolean((newPrice && item.lastPrice && newPrice !== item.lastPrice) || (newHash && item.lastHash && newHash !== item.lastHash))
                    });
                } catch (_err) {}
            }
            return nextgen.getWatchlist(dir);
        });

        ipcMain.handle('get-clipboard-history', (e) => isInternalSender(e) ? clipboardHistory : []);
        ipcMain.handle('clear-clipboard-history', (e) => {
            if (!isInternalSender(e)) return [];
            clipboardHistory = [];
            return clipboardHistory;
        });

        // QR Share, Wayback Time Machine, Dev Inspector, Design Mode & YouTube Transcript
        ipcMain.handle('generate-qr-svg', async (e, text) => {
            if (!isInternalSender(e) || !QRCode || !text) return '';
            try {
                return await QRCode.toString(String(text), {
                    type: 'svg',
                    margin: 1,
                    width: 210,
                    color: { dark: '#1e1a16', light: '#fbf8f1' }
                });
            } catch (_err) {
                return '';
            }
        });

        ipcMain.handle('open-wayback', async (e, targetUrl) => {
            if (!isInternalSender(e)) return { ok: false };
            const win = resolveSenderWindow(e);
            const active = getActiveTab(win);
            const urlToUse = targetUrl || (active && !active.view.webContents.isDestroyed() ? active.view.webContents.getURL() : '');
            return openWaybackSnapshot(urlToUse, win);
        });

        ipcMain.handle('inspect-active-page', async (e) => {
            if (!isInternalSender(e)) return null;
            const active = getActiveTab(resolveSenderWindow(e));
            if (!active || active.view.webContents.isDestroyed()) return null;
            try {
                return await active.view.webContents.executeJavaScript(nextgen.INSPECT_PAGE_META_SCRIPT, true);
            } catch (_err) {
                return null;
            }
        });

        ipcMain.handle('toggle-design-mode', async (e) => {
            if (!isInternalSender(e)) return { designMode: 'off' };
            const active = getActiveTab(resolveSenderWindow(e));
            if (!active || active.view.webContents.isDestroyed()) return { designMode: 'off' };
            try {
                const mode = await active.view.webContents.executeJavaScript(
                    'document.designMode = (document.designMode === "on" ? "off" : "on"); document.designMode;',
                    true
                );
                return { designMode: mode };
            } catch (_err) {
                return { designMode: 'off' };
            }
        });

        ipcMain.handle('get-youtube-transcript', async (e) => {
            if (!isInternalSender(e)) return { ok: false, error: 'Forbidden' };
            const active = getActiveTab(resolveSenderWindow(e));
            if (!active || active.view.webContents.isDestroyed()) return { ok: false, error: 'No active tab' };
            const curUrl = active.view.webContents.getURL() || '';
            if (!curUrl.includes('youtube.com/watch')) return { ok: false, error: 'Open a YouTube video first' };
            try {
                const meta = await active.view.webContents.executeJavaScript(nextgen.EXTRACT_YOUTUBE_CAPTIONS_SCRIPT, true);
                if (!meta?.baseUrl) return { ok: false, error: 'No captions found on this YouTube video' };
                const res = await fetch(meta.baseUrl);
                const xml = await res.text();
                const lines = [];
                const re = /<text\s+start="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/gi;
                let m;
                while ((m = re.exec(xml)) !== null) {
                    const sec = Math.floor(parseFloat(m[1]) || 0);
                    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
                    const ss = String(sec % 60).padStart(2, '0');
                    const txt = m[2]
                        .replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
                        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
                    if (txt) lines.push(`[${mm}:${ss}] ${txt}`);
                }
                return { ok: true, videoTitle: meta.videoTitle || 'YouTube Video', transcript: lines.join('\n').slice(0, 16000) };
            } catch (err) {
                return { ok: false, error: err?.message || 'Failed to load YouTube captions' };
            }
        });

        if (!IS_SMOKE_TEST) {
            setInterval(() => {
                if (!privacyStats.autoHibernateTabs) return;
                const idleCutoff = Date.now() - 15 * 60 * 1000;
                for (const win of BrowserWindow.getAllWindows()) {
                    if (win.isDestroyed()) continue;
                    for (const t of getWindowTabs(win)) {
                        if ((t.lastActiveAt || 0) < idleCutoff) {
                            hibernateTabById(t.id, win);
                        }
                    }
                }
            }, 60000);

            setInterval(() => {
                if (!privacyStats.clipboardRing) return;
                try {
                    const txt = clipboard.readText();
                    if (txt && txt.trim() && txt !== lastClipboardText) {
                        lastClipboardText = txt;
                        clipboardHistory = [{ text: txt.slice(0, 2000), at: Date.now() }, ...clipboardHistory.filter((c) => c.text !== txt.slice(0, 2000))].slice(0, 20);
                    }
                } catch (_e) {}
            }, 1500);
        }

        const win = await createBrowserWindow(false);
        const startupFile = !IS_SMOKE_TEST ? extractFileArg(process.argv) : null;
        if (startupFile) {
            setTimeout(() => openFileInBrowser(startupFile, win), 400);
        }

        if (IS_SMOKE_TEST) {
            await new Promise((r) => setTimeout(r, 900));
            const secondTab = createTab(NEW_TAB_URL, false, win);
            const testReq = fromElectronDetails({
                id: 99,
                url: 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js',
                resourceType: 'script',
                referrer: 'https://news.ycombinator.com/'
            });
            const matchRes = blockerInstance ? blockerInstance.match(testReq) : { match: false };

            // Test DPAPI Password Vault roundtrip without leaving test data behind
            upsertPasswordEntry({
                domain: 'smoke-vault.local',
                origin: 'https://smoke-vault.local',
                username: 'smoke@test.dev',
                password: 's3cr3tPassword!'
            });
            const vaultCheck = getDecryptedVaultForShell();
            const pwSavedOk = vaultCheck.entries.some((e) => e.domain === 'smoke-vault.local' && e.password === 's3cr3tPassword!');
            const cleanedVault = loadPasswordVaultRaw();
            cleanedVault.entries = cleanedVault.entries.filter((e) => e.domain !== 'smoke-vault.local');
            savePasswordVaultRaw(cleanedVault);

            const st = getWinState(win);
            st.sidebarOpen = true;
            st.sidebarWidth = 380;
            updateLayout(win);

            const contentW = win.getContentBounds().width;
            const activeViewBounds = secondTab.view.getBounds();
            const expectedVTabsW = privacyStats.verticalTabs ? VERTICAL_TABS_WIDTH : 0;

            const summary = {
                ok: Boolean(matchRes.match) && pwSavedOk && activeViewBounds.width === Math.max(0, contentW - 380 - expectedVTabsW),
                tabsCount: getWindowTabs(win).length,
                adBlocked: Boolean(matchRes.match),
                passwordVaultOk: pwSavedOk,
                viewWidthWithSidebar: activeViewBounds.width
            };
            console.log('SMOKE_TEST_PASS:' + JSON.stringify(summary));
            app.quit();
            setTimeout(() => process.exit(summary.ok ? 0 : 1), 150);
        }
    });
}
