'use strict';

const fs = require('fs');
const path = require('path');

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
// 1. Per-Site Permissions
// =========================================================================
function normalizePermissionName(perm) {
    if (perm === 'media' || perm === 'mediaKeySystem') return 'media';
    if (perm === 'geolocation') return 'geolocation';
    if (perm === 'notifications') return 'notifications';
    if (perm === 'clipboard-read' || perm === 'clipboard-sanitized-write') return 'clipboard';
    return null;
}

function getSitePermissions(userDataDir, domain) {
    const all = readJsonSafe(path.join(userDataDir, 'site-permissions.json'), {});
    return all[domain] || { media: 'ask', geolocation: 'ask', notifications: 'ask', clipboard: 'allow' };
}

function setSitePermission(userDataDir, domain, perm, value) {
    const file = path.join(userDataDir, 'site-permissions.json');
    const all = readJsonSafe(file, {});
    if (!all[domain]) all[domain] = { media: 'ask', geolocation: 'ask', notifications: 'ask', clipboard: 'allow' };
    all[domain][perm] = value;
    writeJsonSafe(file, all);
    return all[domain];
}

// =========================================================================
// 2. Bookmarks HTML Import / Export (Chrome & Edge Netscape format)
// =========================================================================
function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function exportBookmarksToHtml(bookmarks) {
    const folders = new Map();
    for (const bm of bookmarks || []) {
        const folder = (bm.folder || 'Bookmarks Bar').trim() || 'Bookmarks Bar';
        if (!folders.has(folder)) folders.set(folder, []);
        folders.get(folder).push(bm);
    }

    const lines = [
        '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
        '<!-- This is an automatically generated file. -->',
        '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
        '<TITLE>Bookmarks</TITLE>',
        '<H1>Bookmarks</H1>',
        '<DL><p>'
    ];

    for (const [folderName, items] of folders.entries()) {
        lines.push(`    <DT><H3>${escapeHtml(folderName)}</H3>`);
        lines.push('    <DL><p>');
        for (const item of items) {
            lines.push(`        <DT><A HREF="${escapeHtml(item.url)}">${escapeHtml(item.title || item.url)}</A>`);
        }
        lines.push('    </DL><p>');
    }

    lines.push('</DL><p>');
    return lines.join('\n');
}

function importBookmarksFromHtml(htmlText) {
    const results = [];
    const folderStack = ['Imported'];
    const lines = String(htmlText || '').split(/\r?\n/);

    for (const line of lines) {
        const h3Match = line.match(/<H3[^>]*>([^<]+)<\/H3>/i);
        if (h3Match) {
            folderStack.push(h3Match[1].trim() || 'Imported');
            continue;
        }
        if (/<\/DL>/i.test(line) && folderStack.length > 1) {
            folderStack.pop();
            continue;
        }
        const linkMatch = line.match(/<A[^>]*HREF="([^"]+)"[^>]*>([^<]*)<\/A>/i);
        if (linkMatch) {
            const url = linkMatch[1].trim();
            const title = linkMatch[2].trim() || url;
            if (/^https?:\/\//i.test(url)) {
                results.push({
                    url,
                    title,
                    folder: folderStack[folderStack.length - 1] || 'Imported',
                    timestamp: new Date().toISOString()
                });
            }
        }
    }
    return results;
}

// =========================================================================
// 3. Address & Form Autofill Vault
// =========================================================================
function getAddressProfiles(userDataDir) {
    return readJsonSafe(path.join(userDataDir, 'address-vault.json'), []);
}

function saveAddressProfile(userDataDir, profile) {
    const file = path.join(userDataDir, 'address-vault.json');
    const list = readJsonSafe(file, []);
    const item = {
        id: profile.id || `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: (profile.label || profile.fullName || 'Default Profile').trim(),
        fullName: (profile.fullName || '').trim(),
        email: (profile.email || '').trim(),
        phone: (profile.phone || '').trim(),
        street: (profile.street || '').trim(),
        city: (profile.city || '').trim(),
        state: (profile.state || '').trim(),
        zip: (profile.zip || '').trim(),
        country: (profile.country || '').trim()
    };
    const idx = list.findIndex((p) => p.id === item.id);
    if (idx >= 0) list[idx] = item;
    else list.unshift(item);
    writeJsonSafe(file, list);
    return list;
}

function deleteAddressProfile(userDataDir, id) {
    const file = path.join(userDataDir, 'address-vault.json');
    const list = readJsonSafe(file, []).filter((p) => p.id !== id);
    writeJsonSafe(file, list);
    return list;
}

// =========================================================================
// 4. Multi-Profile Workspaces
// =========================================================================
function getProfilesState(userDataDir) {
    const file = path.join(userDataDir, 'profiles.json');
    const data = readJsonSafe(file, null);
    if (data && Array.isArray(data.profiles) && data.profiles.length > 0) {
        return data;
    }
    const initial = {
        activeProfileId: 'default',
        profiles: [
            { id: 'default', name: 'Personal', partition: 'persist:potato', color: '#ea580c' }
        ]
    };
    writeJsonSafe(file, initial);
    return initial;
}

function createBrowserProfile(userDataDir, name, color = '#2563eb') {
    const file = path.join(userDataDir, 'profiles.json');
    const state = getProfilesState(userDataDir);
    const slug = String(name || 'Profile')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'profile';
    const id = `${slug}-${Date.now().toString(36).slice(-4)}`;
    const profile = {
        id,
        name: String(name || 'New Profile').trim().slice(0, 32),
        partition: `persist:potato-${id}`,
        color
    };
    state.profiles.push(profile);
    writeJsonSafe(file, state);
    return { state, profile };
}

function setActiveBrowserProfile(userDataDir, profileId) {
    const file = path.join(userDataDir, 'profiles.json');
    const state = getProfilesState(userDataDir);
    if (state.profiles.some((p) => p.id === profileId)) {
        state.activeProfileId = profileId;
        writeJsonSafe(file, state);
    }
    return state;
}

// =========================================================================
// 5. Unpacked Extensions Registry
// =========================================================================
function getSavedExtensionPaths(userDataDir) {
    return readJsonSafe(path.join(userDataDir, 'extensions.json'), []);
}

function saveExtensionPath(userDataDir, extPath) {
    const file = path.join(userDataDir, 'extensions.json');
    const list = readJsonSafe(file, []);
    if (!list.includes(extPath)) list.push(extPath);
    writeJsonSafe(file, list);
    return list;
}

function removeExtensionPath(userDataDir, extPath) {
    const file = path.join(userDataDir, 'extensions.json');
    const list = readJsonSafe(file, []).filter((p) => p !== extPath);
    writeJsonSafe(file, list);
    return list;
}

// =========================================================================
// 6. Washi Paper / Washi Dark Skin for Google Search & Homepage
// =========================================================================
function isGoogleSearchHost(hostname) {
    if (!hostname) return false;
    const h = String(hostname).toLowerCase();
    return /^www\.google\.[a-z.]+$/.test(h) || /^google\.[a-z.]+$/.test(h);
}

function isWashiSkinEnabled(userDataDir, domain) {
    if (!domain) return false;
    const list = readJsonSafe(path.join(userDataDir, 'washi-sites.json'), []);
    return Array.isArray(list) && list.includes(domain.toLowerCase());
}

function toggleWashiSkinSite(userDataDir, domain) {
    if (!domain) return false;
    const d = domain.toLowerCase();
    const file = path.join(userDataDir, 'washi-sites.json');
    const list = readJsonSafe(file, []);
    const idx = list.indexOf(d);
    let enabled = false;
    if (idx >= 0) {
        list.splice(idx, 1);
    } else {
        list.push(d);
        enabled = true;
    }
    writeJsonSafe(file, list);
    return enabled;
}

function getGenericWashiCss(theme) {
    const isDark = theme === 'paper-dark';
    const bg = isDark ? '#151210' : '#f4efe4';
    const surface = isDark ? '#241f1b' : '#faf6ee';
    const border = isDark ? 'rgba(250, 244, 236, 0.14)' : 'rgba(26, 21, 18, 0.14)';
    const text = isDark ? '#faf4ec' : '#1a1512';
    const accent = isDark ? '#e8562a' : '#e04819';
    return `
        :root, html, body {
            color-scheme: ${isDark ? 'dark' : 'light'} !important;
            background: ${bg} !important;
            color: ${text} !important;
        }
        main, article, header, nav, aside, section, .content, #content, #bodyContent {
            background-color: ${surface} !important;
            color: ${text} !important;
            border-color: ${border} !important;
        }
        p, li, td, th, h1, h2, h3, h4, span, div {
            color: ${text} !important;
        }
        a, a * {
            color: ${accent} !important;
        }
        pre, code {
            background: ${isDark ? '#1d1916' : '#ebe4d5'} !important;
            color: ${text} !important;
        }
    `;
}

function getGoogleThemeCss(theme) {
    const isDark = theme === 'paper-dark';
    const bg = isDark ? '#151210' : '#f4efe4';
    const surface = isDark ? '#1d1916' : '#fdfbf7';
    const card = isDark ? '#241f1b' : '#faf6ee';
    const border = isDark ? 'rgba(250, 244, 236, 0.12)' : 'rgba(26, 21, 18, 0.12)';
    const text = isDark ? '#faf4ec' : '#1a1512';
    const sub = isDark ? '#c2b6a8' : '#5c5046';
    const accent = isDark ? '#e8562a' : '#e04819';
    const cite = isDark ? '#34b86d' : '#1b7a46';

    return `
        :root, html, body, #main, #rcnt {
            color-scheme: ${isDark ? 'dark' : 'light'} !important;
            --YLNNHc: ${text} !important;
            --COEmY: ${text} !important;
            --m3c10: ${text} !important;
            --m3c11: ${text} !important;
            --m3c12: ${text} !important;
            --IXoxUe: ${sub} !important;
            --bbQxAb: ${sub} !important;
            --JKqx2: ${accent} !important;
        }
        html, body, #main, #cnt, #rcnt, #center_col, #rhs, .sfbg, #hdtb, .appbar, .yg5rn, .f6F9Be, #fbar {
            background: ${bg} !important;
            background-color: ${bg} !important;
            color: ${text} !important;
        }
        #main p, #main span, #main div, #main li, #main strong, #main b, #main em, #main label,
        #main td, #main th, #main h1, #main h2, #main h3, #main h4,
        .related-question-pair, .related-question-pair span, .CSkcDe, .wDYxhc, .hgKElc, .kno-rdesc,
        input, textarea {
            color: ${text} !important;
        }
        .RNNXgb, .aajZCb, .sbfc, .M8OgIe, .kp-blk, .g-blk, .VjDLd {
            background: ${surface} !important;
            border: 1px solid ${border} !important;
            border-radius: 14px !important;
            box-shadow: none !important;
        }
        .gLFyf, textarea.gLFyf, input.gLFyf {
            background: transparent !important;
            color: ${text} !important;
        }
        .MjjYud, .hlcw0c, .g {
            background: ${card} !important;
            border: 1px solid ${border} !important;
            border-radius: 12px !important;
            padding: 12px 14px !important;
            margin-bottom: 12px !important;
        }
        #main [role="button"], #main button {
            background-color: ${surface} !important;
            color: ${text} !important;
            border-color: ${border} !important;
        }
        a, a h3, a span, .LC20lb {
            color: ${accent} !important;
        }
        a:visited, a:visited h3, a:visited span {
            color: ${isDark ? '#f09336' : '#b83710'} !important;
        }
        cite, .qLRx3b, .VwiC3b, .VwiC3b span, .yXK7lf, .MUxGbd {
            color: ${sub} !important;
        }
        cite, cite * {
            color: ${cite} !important;
        }
        #tads, #tadsb, .commercial-unit-desktop-top {
            display: none !important;
        }
    `;
}

module.exports = {
    normalizePermissionName,
    getSitePermissions,
    setSitePermission,
    exportBookmarksToHtml,
    importBookmarksFromHtml,
    getAddressProfiles,
    saveAddressProfile,
    deleteAddressProfile,
    getProfilesState,
    createBrowserProfile,
    setActiveBrowserProfile,
    getSavedExtensionPaths,
    saveExtensionPath,
    removeExtensionPath,
    isGoogleSearchHost,
    getGoogleThemeCss,
    isWashiSkinEnabled,
    toggleWashiSkinSite,
    getGenericWashiCss
};
