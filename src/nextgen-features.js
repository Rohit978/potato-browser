'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function readJsonSafe(filePath, fallback) {
    try {
        if (!fs.existsSync(filePath)) return fallback;
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (_e) {
        return fallback;
    }
}

function writeJsonSafe(filePath, data) {
    try {
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
        return true;
    } catch (_e) {
        return false;
    }
}

// =========================================================================
// 1. Safe Recursive-Descent Math & Unit / Base Omnibar Evaluator (No eval!)
// =========================================================================
function formatNumber(n) {
    if (!Number.isFinite(n)) return '';
    const rounded = Math.abs(n - Math.round(n)) < 1e-10 ? Math.round(n) : Number(n.toPrecision(10));
    return String(rounded);
}

function tokenizeMath(expr) {
    const tokens = [];
    let i = 0;
    const s = expr.trim();
    while (i < s.length) {
        const ch = s[i];
        if (/\s/.test(ch)) {
            i++;
            continue;
        }
        if (/[0-9.]/.test(ch)) {
            let num = '';
            while (i < s.length && /[0-9.]/.test(s[i])) num += s[i++];
            if ((num.match(/\./g) || []).length > 1 || num === '.') return null;
            tokens.push({ type: 'num', value: parseFloat(num) });
            continue;
        }
        if (/[a-zA-Z]/.test(ch)) {
            let id = '';
            while (i < s.length && /[a-zA-Z]/.test(s[i])) id += s[i++];
            tokens.push({ type: 'id', value: id.toLowerCase() });
            continue;
        }
        if ('+-*/%^()'.includes(ch)) {
            tokens.push({ type: 'op', value: ch });
            i++;
            continue;
        }
        return null;
    }
    return tokens;
}

const MATH_FUNCS = {
    sqrt: Math.sqrt,
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    log: Math.log10,
    ln: Math.log,
    abs: Math.abs,
    round: Math.round,
    floor: Math.floor,
    ceil: Math.ceil
};

function safeEvalMath(expr) {
    if (!expr || expr.length > 120) return null;
    // Must contain at least one math operator or math function name
    if (!/[+\-*/%^]|(sqrt|sin|cos|tan|log|ln|abs|round|floor|ceil)\s*\(/i.test(expr)) return null;
    const tokens = tokenizeMath(expr);
    if (!tokens || tokens.length < 2) return null;

    let pos = 0;
    const peek = () => tokens[pos] || null;
    const consume = () => tokens[pos++] || null;

    function parseExpr() {
        let left = parseTerm();
        while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
            const op = consume().value;
            const right = parseTerm();
            left = op === '+' ? left + right : left - right;
        }
        return left;
    }

    function parseTerm() {
        let left = parsePower();
        while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/' || peek().value === '%')) {
            const op = consume().value;
            const right = parsePower();
            if (op === '*') left *= right;
            else if (op === '/') left /= right;
            else left %= right;
        }
        return left;
    }

    function parsePower() {
        let base = parseUnary();
        if (peek() && peek().type === 'op' && peek().value === '^') {
            consume();
            const exp = parsePower();
            return Math.pow(base, exp);
        }
        return base;
    }

    function parseUnary() {
        if (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
            const op = consume().value;
            const val = parseUnary();
            return op === '-' ? -val : val;
        }
        return parsePrimary();
    }

    function parsePrimary() {
        const t = peek();
        if (!t) throw new Error('Unexpected end');
        if (t.type === 'num') {
            consume();
            return t.value;
        }
        if (t.type === 'id') {
            consume();
            if (t.value === 'pi') return Math.PI;
            if (t.value === 'e') return Math.E;
            const fn = MATH_FUNCS[t.value];
            if (!fn) throw new Error('Unknown identifier');
            if (!peek() || peek().value !== '(') throw new Error('Expected (');
            consume();
            const arg = parseExpr();
            if (!peek() || peek().value !== ')') throw new Error('Expected )');
            consume();
            return fn(arg);
        }
        if (t.type === 'op' && t.value === '(') {
            consume();
            const val = parseExpr();
            if (!peek() || peek().value !== ')') throw new Error('Expected )');
            consume();
            return val;
        }
        throw new Error('Unexpected token');
    }

    try {
        const result = parseExpr();
        if (pos !== tokens.length || !Number.isFinite(result)) return null;
        return result;
    } catch (_e) {
        return null;
    }
}

const LINEAR_UNITS = {
    km: { mi: 0.62137119, m: 1000 },
    mi: { km: 1.609344, m: 1609.344 },
    m: { ft: 3.2808399, km: 0.001, cm: 100 },
    ft: { m: 0.3048, in: 12 },
    cm: { in: 0.39370079, m: 0.01 },
    in: { cm: 2.54, ft: 1 / 12 },
    kg: { lb: 2.20462262, g: 1000 },
    lb: { kg: 0.45359237, oz: 16 },
    g: { oz: 0.03527396, kg: 0.001 },
    oz: { g: 28.3495231, lb: 1 / 16 },
    l: { gal: 0.26417205 },
    gal: { l: 3.78541178 },
    mb: { gb: 1 / 1024, kb: 1024 },
    gb: { mb: 1024, tb: 1 / 1024 },
    tb: { gb: 1024 },
    px: { rem: 1 / 16 },
    rem: { px: 16 }
};

function evaluateOmnibarInstant(query) {
    const q = String(query || '').trim();
    if (!q || q.length > 120) return null;

    // 1. Hex / Binary literals
    if (/^0x[0-9a-f]+$/i.test(q)) {
        const dec = parseInt(q, 16);
        if (Number.isFinite(dec)) {
            return { display: `${q} = ${dec} (0b${dec.toString(2)})`, value: String(dec), badge: 'Base' };
        }
    }
    if (/^0b[01]+$/i.test(q)) {
        const dec = parseInt(q.slice(2), 2);
        if (Number.isFinite(dec)) {
            return { display: `${q} = ${dec} (0x${dec.toString(16).toUpperCase()})`, value: String(dec), badge: 'Base' };
        }
    }

    // 2. Decimal to hex/bin/oct
    const baseConv = q.match(/^(\d+)\s+(?:to|in)\s+(hex|bin|oct)$/i);
    if (baseConv) {
        const num = parseInt(baseConv[1], 10);
        const target = baseConv[2].toLowerCase();
        if (Number.isFinite(num)) {
            const out = target === 'hex'
                ? '0x' + num.toString(16).toUpperCase()
                : target === 'bin'
                    ? '0b' + num.toString(2)
                    : '0o' + num.toString(8);
            return { display: `${num} = ${out}`, value: out, badge: 'Base' };
        }
    }

    // 3. Unit conversions (including C <-> F)
    const unitMatch = q.match(/^(-?\d+(?:\.\d+)?)\s*([a-zA-Z]+)\s+(?:to|in)\s+([a-zA-Z]+)$/i);
    if (unitMatch) {
        const val = parseFloat(unitMatch[1]);
        const from = unitMatch[2].toLowerCase();
        const to = unitMatch[3].toLowerCase();
        if (from === 'c' && to === 'f') {
            const out = formatNumber((val * 9) / 5 + 32);
            return { display: `${val} °C = ${out} °F`, value: `${out} °F`, badge: 'Convert' };
        }
        if (from === 'f' && to === 'c') {
            const out = formatNumber(((val - 32) * 5) / 9);
            return { display: `${val} °F = ${out} °C`, value: `${out} °C`, badge: 'Convert' };
        }
        const factor = LINEAR_UNITS[from] && LINEAR_UNITS[from][to];
        if (factor) {
            const out = formatNumber(val * factor);
            return { display: `${val} ${from} = ${out} ${to}`, value: `${out} ${to}`, badge: 'Convert' };
        }
    }

    // 4. Safe Math Calculator
    const mathVal = safeEvalMath(q);
    if (mathVal !== null) {
        const formatted = formatNumber(mathVal);
        if (formatted && formatted !== q) {
            return { display: `= ${formatted}`, value: formatted, badge: 'Calculator' };
        }
    }

    return null;
}

// =========================================================================
// 2. DuckDuckGo / Brave-Style !bang Shortcuts
// =========================================================================
const BANG_MAP = {
    '!gh': { site: 'GitHub', home: 'https://github.com', search: 'https://github.com/search?q=' },
    '!yt': { site: 'YouTube', home: 'https://www.youtube.com', search: 'https://www.youtube.com/results?search_query=' },
    '!w': { site: 'Wikipedia', home: 'https://en.wikipedia.org', search: 'https://en.wikipedia.org/w/index.php?search=' },
    '!r': { site: 'Reddit', home: 'https://www.reddit.com', search: 'https://www.reddit.com/search/?q=' },
    '!hn': { site: 'Hacker News', home: 'https://news.ycombinator.com', search: 'https://hn.algolia.com/?q=' },
    '!npm': { site: 'npm', home: 'https://www.npmjs.com', search: 'https://www.npmjs.com/search?q=' },
    '!pypi': { site: 'PyPI', home: 'https://pypi.org', search: 'https://pypi.org/search/?q=' },
    '!mdn': { site: 'MDN Web Docs', home: 'https://developer.mozilla.org', search: 'https://developer.mozilla.org/en-US/search?q=' },
    '!so': { site: 'Stack Overflow', home: 'https://stackoverflow.com', search: 'https://stackoverflow.com/search?q=' },
    '!g': { site: 'Google', home: 'https://www.google.com', search: 'https://www.google.com/search?q=' },
    '!ddg': { site: 'DuckDuckGo', home: 'https://duckduckgo.com', search: 'https://duckduckgo.com/?q=' },
    '!br': { site: 'Brave Search', home: 'https://search.brave.com', search: 'https://search.brave.com/search?q=' },
    '!maps': { site: 'Google Maps', home: 'https://www.google.com/maps', search: 'https://www.google.com/maps/search/' },
    '!scholar': { site: 'Google Scholar', home: 'https://scholar.google.com', search: 'https://scholar.google.com/scholar?q=' },
    '!arxiv': { site: 'arXiv', home: 'https://arxiv.org', search: 'https://arxiv.org/search/?searchtype=all&query=' },
    '!x': { site: 'X', home: 'https://x.com', search: 'https://x.com/search?q=' }
};

function resolveBangShortcut(query) {
    const q = String(query || '').trim();
    if (!q.startsWith('!')) return null;
    const m = q.match(/^(!\S+)(?:\s+(.*))?$/);
    if (!m) return null;
    const bang = m[1].toLowerCase();
    const rest = (m[2] || '').trim();
    const entry = BANG_MAP[bang];
    if (!entry) return null;
    return {
        bang,
        site: entry.site,
        query: rest,
        url: rest ? `${entry.search}${encodeURIComponent(rest)}` : entry.home
    };
}

// =========================================================================
// 3. Notes, Web Clips, Page/Price Watchlist & Workspaces (Spaces)
// =========================================================================
function getNotes(userDataDir) {
    return readJsonSafe(path.join(userDataDir, 'notes.json'), []);
}

function saveNote(userDataDir, note) {
    const file = path.join(userDataDir, 'notes.json');
    const list = getNotes(userDataDir);
    const entry = {
        id: note.id || `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        title: String(note.title || 'Untitled Note').trim().slice(0, 80) || 'Untitled Note',
        content: String(note.content || '').slice(0, 40000),
        sourceUrl: String(note.sourceUrl || '').trim(),
        updatedAt: new Date().toISOString()
    };
    const idx = list.findIndex((n) => n.id === entry.id);
    if (idx >= 0) list[idx] = entry;
    else list.unshift(entry);
    writeJsonSafe(file, list.slice(0, 100));
    return list.slice(0, 100);
}

function deleteNote(userDataDir, id) {
    const file = path.join(userDataDir, 'notes.json');
    const list = getNotes(userDataDir).filter((n) => n.id !== id);
    writeJsonSafe(file, list);
    return list;
}

function getClips(userDataDir) {
    return readJsonSafe(path.join(userDataDir, 'web-clips.json'), []);
}

function addClip(userDataDir, clip) {
    const file = path.join(userDataDir, 'web-clips.json');
    const list = getClips(userDataDir);
    const text = String(clip.text || '').trim().slice(0, 3000);
    if (!text) return list;
    const entry = {
        id: `clip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        text,
        url: String(clip.url || '').trim(),
        title: String(clip.title || clip.url || 'Web Highlight').trim().slice(0, 100),
        createdAt: new Date().toISOString()
    };
    list.unshift(entry);
    const trimmed = list.slice(0, 120);
    writeJsonSafe(file, trimmed);
    return trimmed;
}

function deleteClip(userDataDir, id) {
    const file = path.join(userDataDir, 'web-clips.json');
    const list = getClips(userDataDir).filter((c) => c.id !== id);
    writeJsonSafe(file, list);
    return list;
}

function extractPriceFromText(text) {
    const s = String(text || '');
    const m = s.match(/(?:USD|INR|EUR|GBP|[$₹€£])\s?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?\s?(?:USD|INR|EUR|GBP)/i);
    return m ? m[0].trim() : '';
}

function hashText(text) {
    return crypto.createHash('sha256').update(String(text || '').replace(/\s+/g, ' ').trim().slice(0, 20000)).digest('hex').slice(0, 16);
}

function getWatchlist(userDataDir) {
    return readJsonSafe(path.join(userDataDir, 'watchlist.json'), []);
}

function addWatchItem(userDataDir, item) {
    const file = path.join(userDataDir, 'watchlist.json');
    const list = getWatchlist(userDataDir);
    const url = String(item.url || '').trim();
    if (!url) return list;
    const existing = list.find((w) => w.url === url);
    if (existing) return list;
    const entry = {
        id: `watch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        url,
        title: String(item.title || url).trim().slice(0, 90),
        lastPrice: String(item.lastPrice || ''),
        previousPrice: '',
        lastHash: String(item.lastHash || hashText(item.snippet || '')),
        snippet: String(item.snippet || '').slice(0, 240),
        changed: false,
        checkedAt: new Date().toISOString()
    };
    list.unshift(entry);
    const trimmed = list.slice(0, 50);
    writeJsonSafe(file, trimmed);
    return trimmed;
}

function removeWatchItem(userDataDir, id) {
    const file = path.join(userDataDir, 'watchlist.json');
    const list = getWatchlist(userDataDir).filter((w) => w.id !== id);
    writeJsonSafe(file, list);
    return list;
}

function updateWatchItemCheck(userDataDir, id, { newPrice = '', newHash = '', snippet = '', changed = false }) {
    const file = path.join(userDataDir, 'watchlist.json');
    const list = getWatchlist(userDataDir);
    const target = list.find((w) => w.id === id);
    if (target) {
        if (newPrice && target.lastPrice && newPrice !== target.lastPrice) {
            target.previousPrice = target.lastPrice;
            target.lastPrice = newPrice;
            target.changed = true;
        } else if (newPrice && !target.lastPrice) {
            target.lastPrice = newPrice;
        }
        if (newHash && target.lastHash && newHash !== target.lastHash) {
            target.changed = true;
            target.lastHash = newHash;
        }
        if (changed) target.changed = true;
        if (snippet) target.snippet = String(snippet).slice(0, 240);
        target.checkedAt = new Date().toISOString();
        writeJsonSafe(file, list);
    }
    return list;
}

const DEFAULT_SPACES = [
    { id: 'main', name: 'Main', color: '#e04819' },
    { id: 'work', name: 'Work', color: '#2563eb' },
    { id: 'research', name: 'Research', color: '#1b7a46' }
];

function getSpacesState(userDataDir) {
    const file = path.join(userDataDir, 'spaces.json');
    const data = readJsonSafe(file, null);
    if (data && Array.isArray(data.spaces) && data.spaces.length > 0) {
        return data;
    }
    const initial = { activeSpaceId: 'main', spaces: DEFAULT_SPACES.map((s) => ({ ...s })) };
    writeJsonSafe(file, initial);
    return initial;
}

function createSpace(userDataDir, name, color = '#7c3aed') {
    const file = path.join(userDataDir, 'spaces.json');
    const state = getSpacesState(userDataDir);
    const clean = String(name || 'Space').trim().slice(0, 24) || 'Space';
    const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'space';
    const id = `${slug}-${Date.now().toString(36).slice(-4)}`;
    state.spaces.push({ id, name: clean, color });
    writeJsonSafe(file, state);
    return { state, space: state.spaces[state.spaces.length - 1] };
}

function deleteSpace(userDataDir, id) {
    const file = path.join(userDataDir, 'spaces.json');
    const state = getSpacesState(userDataDir);
    if (id === 'main') return state;
    state.spaces = state.spaces.filter((s) => s.id !== id);
    if (state.activeSpaceId === id) state.activeSpaceId = 'main';
    writeJsonSafe(file, state);
    return state;
}

function setActiveSpace(userDataDir, spaceId) {
    const file = path.join(userDataDir, 'spaces.json');
    const state = getSpacesState(userDataDir);
    if (state.spaces.some((s) => s.id === spaceId)) {
        state.activeSpaceId = spaceId;
        writeJsonSafe(file, state);
    }
    return state;
}

// =========================================================================
// 4. Deterministic Smart Tab Clustering
// =========================================================================
function clusterTabsDeterministic(tabsArray) {
    const buckets = [
        { name: 'Dev & Code', color: '#2563eb', re: /(github\.com|gitlab\.com|stackoverflow\.com|npmjs\.com|localhost|127\.0\.0\.1|vercel\.com|netlify\.com|codepen\.io|replit\.com|developer\.mozilla\.org)/i, tabIds: [] },
        { name: 'Docs & AI', color: '#1b7a46', re: /(wikipedia\.org|arxiv\.org|notion\.so|docs\.|openai\.com|anthropic\.com|groq\.com|huggingface\.co|medium\.com|substack\.com)/i, tabIds: [] },
        { name: 'Media & Video', color: '#e04819', re: /(youtube\.com|youtu\.be|spotify\.com|netflix\.com|twitch\.tv|vimeo\.com|soundcloud\.com)/i, tabIds: [] },
        { name: 'Social & Chat', color: '#9333ea', re: /(reddit\.com|x\.com|twitter\.com|discord\.com|slack\.com|linkedin\.com|mail\.google\.com|whatsapp\.com)/i, tabIds: [] },
        { name: 'Shopping', color: '#d97706', re: /(amazon\.|flipkart\.|ebay\.|walmart\.|bestbuy\.|etsy\.|shopify\.)/i, tabIds: [] },
        { name: 'General', color: '#64748b', re: /.*/, tabIds: [] }
    ];

    for (const t of tabsArray || []) {
        const hay = `${t.url || ''} ${t.title || ''}`;
        if (!hay.trim() || String(t.url || '').startsWith('potato://')) continue;
        const match = buckets.find((b) => b.re.test(hay)) || buckets[buckets.length - 1];
        match.tabIds.push(t.id);
    }

    return buckets.filter((b) => b.tabIds.length > 0).map(({ name, color, tabIds }) => ({ name, color, tabIds }));
}

// =========================================================================
// 5. Page Inspector & YouTube Transcript Extractor Scripts
// =========================================================================
const INSPECT_PAGE_META_SCRIPT = `(() => {
    const meta = (sel) => (document.querySelector(sel)?.getAttribute('content') || '').trim();
    const tech = [];
    if (window.__NEXT_DATA__ || document.querySelector('#__next')) tech.push('Next.js');
    if (window.React || document.querySelector('[data-reactroot]') || Object.keys(document.body || {}).some((k) => k.startsWith('__react'))) tech.push('React');
    if (window.__NUXT__) tech.push('Nuxt');
    if (window.__VUE__ || document.querySelector('[data-v-app]')) tech.push('Vue');
    if (window.ng || document.querySelector('[ng-version]')) tech.push('Angular');
    if (document.querySelector('script[type="module"][src*="/@vite"]') || document.querySelector('script[src*="vite"]')) tech.push('Vite');
    if (document.querySelector('link[href*="tailwind"], style[id*="tailwind"]') || Array.from(document.querySelectorAll('[class]')).slice(0, 40).some((el) => /\\b(flex|grid|bg-\\w+-\\d00|text-\\w+-\\d00)\\b/.test(el.className || ''))) tech.push('Tailwind CSS');
    if (window.jQuery || window.$?.fn?.jquery) tech.push('jQuery');
    if (meta('meta[name="generator"]').toLowerCase().includes('wordpress') || document.querySelector('link[href*="wp-content"]')) tech.push('WordPress');
    if (window.Shopify) tech.push('Shopify');

    const rssFeeds = Array.from(document.querySelectorAll('link[type="application/rss+xml"], link[type="application/atom+xml"]'))
        .slice(0, 6)
        .map((l) => ({ title: l.title || 'Feed', href: l.href }));

    const headings = Array.from(document.querySelectorAll('h1, h2, h3'))
        .slice(0, 20)
        .map((h) => ({ tag: h.tagName, text: (h.innerText || '').trim().slice(0, 100) }))
        .filter((h) => h.text);

    return {
        title: document.title || '',
        url: location.href,
        canonical: document.querySelector('link[rel="canonical"]')?.href || '',
        description: meta('meta[name="description"]') || meta('meta[property="og:description"]'),
        themeColor: meta('meta[name="theme-color"]'),
        ogImage: meta('meta[property="og:image"]'),
        designMode: document.designMode || 'off',
        rssFeeds,
        headings,
        techStack: Array.from(new Set(tech)),
        counts: {
            links: document.querySelectorAll('a[href]').length,
            images: document.querySelectorAll('img').length,
            scripts: document.querySelectorAll('script').length,
            forms: document.querySelectorAll('form').length,
            cookies: document.cookie ? document.cookie.split(';').filter(Boolean).length : 0
        }
    };
})();`;

const EXTRACT_YOUTUBE_CAPTIONS_SCRIPT = `(() => {
    try {
        let tracks = window.ytInitialPlayerResponse?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
        if (!Array.isArray(tracks) || !tracks.length) {
            const scripts = Array.from(document.querySelectorAll('script'));
            for (const s of scripts) {
                const txt = s.textContent || '';
                const idx = txt.indexOf('"captionTracks":');
                if (idx !== -1) {
                    const sub = txt.slice(idx + 16);
                    const end = sub.indexOf(']');
                    if (end !== -1) {
                        try { tracks = JSON.parse(sub.slice(0, end + 1)); break; } catch (_e) {}
                    }
                }
            }
        }
        if (!Array.isArray(tracks) || !tracks.length) {
            return { videoTitle: document.title || '', baseUrl: '' };
        }
        const preferred = tracks.find((t) => (t.languageCode || '').startsWith('en') && t.kind !== 'asr')
            || tracks.find((t) => (t.languageCode || '').startsWith('en'))
            || tracks[0];
        return {
            videoTitle: (document.title || '').replace(/\\s*-\\s*YouTube$/i, '').trim(),
            baseUrl: preferred?.baseUrl || ''
        };
    } catch (_e) {
        return { videoTitle: document.title || '', baseUrl: '' };
    }
})();`;

// =========================================================================
// 6. Search Bar Query Cache
// =========================================================================
function getSearchCache(userDataDir) {
    return readJsonSafe(path.join(userDataDir, 'search-history.json'), []);
}

function recordSearchQuery(userDataDir, query) {
    const clean = String(query || '').trim().replace(/\s+/g, ' ').slice(0, 160);
    if (!clean) return getSearchCache(userDataDir);
    const file = path.join(userDataDir, 'search-history.json');
    const list = getSearchCache(userDataDir).filter((item) => item && typeof item.query === 'string');
    const lower = clean.toLowerCase();
    const existing = list.find((item) => item.query.toLowerCase() === lower);
    const updated = list.filter((item) => item.query.toLowerCase() !== lower);
    updated.unshift({
        query: clean,
        count: (existing ? Number(existing.count || 1) : 0) + 1,
        lastUsedAt: new Date().toISOString()
    });
    const trimmed = updated.slice(0, 100);
    writeJsonSafe(file, trimmed);
    return trimmed;
}

function deleteSearchQuery(userDataDir, query) {
    const target = String(query || '').trim().toLowerCase();
    const file = path.join(userDataDir, 'search-history.json');
    const next = getSearchCache(userDataDir).filter((item) => String(item.query || '').toLowerCase() !== target);
    writeJsonSafe(file, next);
    return next;
}

function clearSearchCache(userDataDir) {
    writeJsonSafe(path.join(userDataDir, 'search-history.json'), []);
    return [];
}

module.exports = {
    evaluateOmnibarInstant,
    resolveBangShortcut,
    BANG_MAP,
    getNotes,
    saveNote,
    deleteNote,
    getClips,
    addClip,
    deleteClip,
    extractPriceFromText,
    hashText,
    getWatchlist,
    addWatchItem,
    removeWatchItem,
    updateWatchItemCheck,
    getSpacesState,
    createSpace,
    deleteSpace,
    setActiveSpace,
    clusterTabsDeterministic,
    INSPECT_PAGE_META_SCRIPT,
    EXTRACT_YOUTUBE_CAPTIONS_SCRIPT,
    getSearchCache,
    recordSearchQuery,
    deleteSearchQuery,
    clearSearchCache
};
