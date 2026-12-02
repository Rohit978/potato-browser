'use strict';

const YOUTUBE_DOMAINS = ['youtube.com', 'youtu.be', 'youtube-nocookie.com'];

function isYouTubeDomain(domain) {
    if (!domain) return false;
    const d = String(domain).toLowerCase().replace(/^www\./, '');
    return YOUTUBE_DOMAINS.some((yt) => d === yt || d.endsWith('.' + yt));
}

function isYouTubeAdRequest(reqUrl, topDomain) {
    if (!reqUrl) return false;
    const lower = reqUrl.toLowerCase();

    // Global Google/YouTube ad endpoints
    if (
        lower.includes('youtube.com/api/stats/ads') ||
        lower.includes('youtube.com/pagead/') ||
        lower.includes('youtube.com/ptracking') ||
        lower.includes('youtube.com/get_midroll_info') ||
        lower.includes('googleads.g.doubleclick.net') ||
        lower.includes('static.doubleclick.net') ||
        lower.includes('ad.doubleclick.net')
    ) {
        return true;
    }

    if (isYouTubeDomain(topDomain)) {
        // Explicit ad-tagged googlevideo streams
        if (lower.includes('googlevideo.com/videoplayback') && /[?&](oad|adformat)=/.test(lower)) {
            return true;
        }
        // Ad-tagged stats/qoe pings
        if (lower.includes('youtube.com/api/stats/qoe') && /[?&]adformat=/.test(lower)) {
            return true;
        }
    }

    return false;
}

const YOUTUBE_COSMETIC_CSS = `
#masthead-ad,
#player-ads,
.video-ads,
.ytp-ad-module,
.ytp-ad-overlay-container,
.ytp-ad-text-overlay,
.ytp-ad-player-overlay,
.ytp-ad-player-overlay-layout,
.ytp-ad-action-interstitial,
.ytp-ad-image-overlay,
ytd-ad-slot-renderer,
ytd-in-feed-ad-layout-renderer,
ytd-banner-promo-renderer,
ytd-statement-banner-renderer,
ytd-promoted-sparkles-web-renderer,
ytd-promoted-sparkles-text-search-renderer,
ytd-display-ad-renderer,
ytd-companion-slot-renderer,
ytd-action-companion-ad-renderer,
ytd-promoted-video-renderer,
ytd-merch-shelf-renderer,
ytd-rich-item-renderer:has(ytd-ad-slot-renderer),
ytd-rich-section-renderer:has(ytd-statement-banner-renderer),
ytd-reel-video-renderer:has(ytd-ad-slot-renderer),
ytd-enforcement-message-view-model,
tp-yt-paper-dialog:has(ytd-enforcement-message-view-model) {
    display: none !important;
}
`;

// Injected via webContents.executeJavaScript into the MAIN world (bypasses TrustedTypes CSP).
// Mirrors uBlock Origin / uBOL scriptlets: json-prune, json-prune-fetch-response,
// json-prune-xhr-response, set-constant (ytInitialPlayerResponse), and SSAP ad-skipping.
const YOUTUBE_MAIN_WORLD_SCRIPT = `(() => {
    const PRUNE_KEYS = ['adPlacements', 'playerAds', 'adSlots', 'adBreakHeartbeatParams'];

    function pruneAdData(root) {
        if (!root || typeof root !== 'object') return root;
        const seen = new WeakSet();
        const stack = [{ obj: root, depth: 0 }];
        while (stack.length > 0) {
            const { obj, depth } = stack.pop();
            if (!obj || typeof obj !== 'object' || seen.has(obj) || depth > 8) continue;
            seen.add(obj);

            if (Array.isArray(obj)) {
                for (let i = obj.length - 1; i >= 0; i--) {
                    const item = obj[i];
                    if (item && typeof item === 'object') {
                        if (item.command && item.command.reelWatchEndpoint &&
                            item.command.reelWatchEndpoint.adClientParams &&
                            item.command.reelWatchEndpoint.adClientParams.isAd) {
                            obj.splice(i, 1);
                            continue;
                        }
                        stack.push({ obj: item, depth: depth + 1 });
                    }
                }
                continue;
            }

            for (let k = 0; k < PRUNE_KEYS.length; k++) {
                const key = PRUNE_KEYS[k];
                if (Object.prototype.hasOwnProperty.call(obj, key)) {
                    try { delete obj[key]; } catch (_e) { obj[key] = undefined; }
                }
            }

            if (obj.playerResponse && typeof obj.playerResponse === 'object') {
                stack.push({ obj: obj.playerResponse, depth: depth + 1 });
            }
            if (obj.endpoint && typeof obj.endpoint === 'object') {
                stack.push({ obj: obj.endpoint, depth: depth + 1 });
            }
            if (obj.watchEndpoint && typeof obj.watchEndpoint === 'object') {
                stack.push({ obj: obj.watchEndpoint, depth: depth + 1 });
            }
            if (obj.unserializedPrefetchData && typeof obj.unserializedPrefetchData === 'object') {
                stack.push({ obj: obj.unserializedPrefetchData, depth: depth + 1 });
            }
            if (Array.isArray(obj.entries)) {
                stack.push({ obj: obj.entries, depth: depth + 1 });
            }
        }
        return root;
    }

    function skipActivePlayerAds() {
        try {
            const player = document.getElementById('movie_player');
            if (!player) return;
            const isAdShowing = player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting');
            const video = player.querySelector('video.html5-main-video') || player.querySelector('video');

            if (isAdShowing) {
                if (video) {
                    if (window.__potatoPrevMuted === undefined) {
                        window.__potatoPrevMuted = video.muted;
                    }
                    video.muted = true;
                    if (Number.isFinite(video.duration) && video.duration > 0 && video.currentTime < video.duration - 0.1) {
                        try { video.currentTime = video.duration; } catch (_e) {}
                    }
                }
                const skipSelectors = [
                    '.ytp-skip-ad-button',
                    '.ytp-ad-skip-button',
                    '.ytp-ad-skip-button-modern',
                    '.ytp-ad-overlay-close-button',
                    'button.ytp-ad-skip-button-modern'
                ];
                for (const sel of skipSelectors) {
                    const btn = document.querySelector(sel);
                    if (btn && typeof btn.click === 'function') {
                        btn.click();
                    }
                }
            } else if (video && window.__potatoPrevMuted !== undefined) {
                video.muted = window.__potatoPrevMuted;
                window.__potatoPrevMuted = undefined;
            }
        } catch (_e) {}
    }

    if (window.__potatoYtShieldInstalled) {
        if (window.ytInitialPlayerResponse) pruneAdData(window.ytInitialPlayerResponse);
        if (window.ytInitialData) pruneAdData(window.ytInitialData);
        skipActivePlayerAds();
        return;
    }
    window.__potatoYtShieldInstalled = true;

    // 1. json-prune on JSON.parse
    const origJsonParse = JSON.parse;
    JSON.parse = function (text, reviver) {
        const res = origJsonParse.call(this, text, reviver);
        if (res && typeof res === 'object') {
            return pruneAdData(res);
        }
        return res;
    };

    // 2. set-constant / property trap on ytInitialPlayerResponse
    let cachedInitialPlayerResp = window.ytInitialPlayerResponse
        ? pruneAdData(window.ytInitialPlayerResponse)
        : undefined;
    try {
        Object.defineProperty(window, 'ytInitialPlayerResponse', {
            configurable: true,
            enumerable: true,
            get() {
                return cachedInitialPlayerResp;
            },
            set(val) {
                cachedInitialPlayerResp = val && typeof val === 'object' ? pruneAdData(val) : val;
            }
        });
    } catch (_e) {
        if (window.ytInitialPlayerResponse) pruneAdData(window.ytInitialPlayerResponse);
    }

    // 3. json-prune-fetch-response
    const PLAYER_API_RE = /\\/youtubei\\/v1\\/(player|next|get_watch|browse|reel\\/reel_watch_sequence)|\\/resolve_url|\\/playlist\\?|\\/watch\\?/;
    const origFetch = window.fetch;
    if (typeof origFetch === 'function') {
        window.fetch = async function (input, init) {
            const url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
            const response = await origFetch.apply(this, arguments);
            if (!url || !PLAYER_API_RE.test(url)) return response;
            try {
                const clone = response.clone();
                const text = await clone.text();
                if (!text || (!text.includes('adPlacements') && !text.includes('playerAds') && !text.includes('adSlots') && !text.includes('reelWatchEndpoint'))) {
                    return response;
                }
                const parsed = origJsonParse(text);
                pruneAdData(parsed);
                const headers = new Headers(response.headers);
                headers.delete('content-length');
                return new Response(JSON.stringify(parsed), {
                    status: response.status,
                    statusText: response.statusText,
                    headers
                });
            } catch (_e) {
                return response;
            }
        };
    }

    // 4. json-prune-xhr-response
    const origXhrOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url) {
        this.__potatoUrl = typeof url === 'string' ? url : String(url || '');
        return origXhrOpen.apply(this, arguments);
    };

    const xhrRespTextDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, 'responseText');
    const xhrRespDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, 'response');
    const XHR_API_RE = /\\/(player|get_watch|playlist|next)(\\?|$)|\\/watch\\?/;

    if (xhrRespTextDesc && xhrRespTextDesc.get) {
        Object.defineProperty(XMLHttpRequest.prototype, 'responseText', {
            configurable: true,
            get() {
                const raw = xhrRespTextDesc.get.call(this);
                if (!this.__potatoUrl || !XHR_API_RE.test(this.__potatoUrl) || typeof raw !== 'string') {
                    return raw;
                }
                if (!raw.includes('adPlacements') && !raw.includes('playerAds') && !raw.includes('adSlots')) {
                    return raw;
                }
                try {
                    const parsed = origJsonParse(raw);
                    pruneAdData(parsed);
                    return JSON.stringify(parsed);
                } catch (_e) {
                    return raw;
                }
            }
        });
    }

    if (xhrRespDesc && xhrRespDesc.get) {
        Object.defineProperty(XMLHttpRequest.prototype, 'response', {
            configurable: true,
            get() {
                const raw = xhrRespDesc.get.call(this);
                if (!this.__potatoUrl || !XHR_API_RE.test(this.__potatoUrl)) return raw;
                if (typeof raw === 'string') {
                    if (!raw.includes('adPlacements') && !raw.includes('playerAds') && !raw.includes('adSlots')) {
                        return raw;
                    }
                    try {
                        const parsed = origJsonParse(raw);
                        pruneAdData(parsed);
                        return JSON.stringify(parsed);
                    } catch (_e) {
                        return raw;
                    }
                }
                if (raw && typeof raw === 'object' && !(raw instanceof ArrayBuffer) && !(raw instanceof Blob)) {
                    return pruneAdData(raw);
                }
                return raw;
            }
        });
    }

    // 5. Anti-adblock abnormality callback suppression (uAssets quick-fixes pattern)
    const origThen = Promise.prototype.then;
    Promise.prototype.then = function (onFulfilled, onRejected) {
        if (typeof onFulfilled === 'function') {
            try {
                if (Function.prototype.toString.call(onFulfilled).includes('onAbnormalityDetected')) {
                    onFulfilled = function () {};
                }
            } catch (_e) {}
        }
        return origThen.call(this, onFulfilled, onRejected);
    };

    // 6. DOM Observer for SSAP/SSAI ads & skip button fallback
    const startObserver = () => {
        if (window.__potatoYtObserver) return;
        const target = document.body || document.documentElement;
        if (!target) return;
        window.__potatoYtObserver = new MutationObserver(() => {
            skipActivePlayerAds();
        });
        window.__potatoYtObserver.observe(target, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['class']
        });
        skipActivePlayerAds();
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startObserver, { once: true });
    } else {
        startObserver();
    }
})();`;

const UNIVERSAL_AD_HOSTS = new Set([
    'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'adservice.google.com',
    'imasdk.googleapis.com', 'amazon-adsystem.com', 'taboola.com', 'outbrain.com', 'mgid.com',
    'revcontent.com', 'popads.net', 'popcash.net', 'propellerads.com', 'monetag.com', 'adsterra.com',
    'highperformanceformat.com', 'effectivegatecpm.com', 'profitablecpmrate.com', 'exoclick.com',
    'realsrv.com', 'juicyads.com', 'trafficjunky.net', 'hilltopads.net', 'clickadu.com', 'admaven.com',
    'criteo.com', 'criteo.net', 'pubmatic.com', 'rubiconproject.com', 'openx.net', 'adnxs.com',
    'adsrvr.org', '3lift.com', 'sharethrough.com', 'teads.tv', 'mediavine.com', 'adthrive.com',
    'raptive.com', 'cafemedia.com', 'ezoic.net', 'ezodn.com', 'yieldmo.com', 'kargo.com', 'nativo.com',
    'gumgum.com', '33across.com', 'indexww.com', 'casalemedia.com', 'lijit.com', 'bidswitch.net',
    'smartadserver.com', 'adform.net', 'media.net', 'connatix.com', 'primis.tech', 'spotxchange.com',
    'springserve.com', 'aniview.com', 'scorecardresearch.com', 'quantserve.com', 'moatads.com',
    'adsafeprotected.com', 'doubleverify.com', 'ads-twitter.com', 'analytics.tiktok.com', 'zedo.com',
    'acscdn.com', 'a-ads.com', 'coinzilla.com', 'bitmedia.io', 'adroll.com', 'buysellads.com',
    'carbonads.com', 'carbonads.net', 'srv.buysellads.com', 'hotjar.com', 'clarity.ms', 'fullstory.com',
    'pubfuture.com', 'pubfuture-ad.com', 'adpushup.com', 'setupad.com', 'snigelweb.com', 'vdo.ai',
    'playstream.media', 'vidazoo.com', 'undertone.com', 'medianet.com', 'sonobi.com', 'contextweb.com'
]);

function isUniversalAdHost(hostname) {
    if (!hostname) return false;
    const h = String(hostname).toLowerCase().replace(/\.$/, '');
    if (UNIVERSAL_AD_HOSTS.has(h)) return true;
    const parts = h.split('.');
    for (let i = 1; i < parts.length - 1; i++) {
        if (UNIVERSAL_AD_HOSTS.has(parts.slice(i).join('.'))) return true;
    }
    return false;
}

const UNIVERSAL_AD_PATH_RE = /\/(pagead|gampad|pcs\/click|ads\/vast|vast\.xml|vpaid|prebid|popunder)\b|adsbygoogle\.js|gpt\.js|pubads_impl|show_ads\.js/i;

function isUniversalAdRequest(reqUrl, topDomain, resourceType) {
    if (!reqUrl) return false;
    try {
        const parsed = new URL(reqUrl);
        const host = parsed.hostname.toLowerCase();
        if (isUniversalAdHost(host)) return true;
        if (host.startsWith('adservice.google.')) return true;
        const full = `${parsed.pathname}${parsed.search}`;
        if (UNIVERSAL_AD_PATH_RE.test(full)) {
            if (resourceType === 'script' || resourceType === 'subFrame' || resourceType === 'xhr' || resourceType === 'fetch' || (topDomain && host !== topDomain && !host.endsWith('.' + topDomain))) {
                return true;
            }
        }
    } catch (_e) {}
    return false;
}

function isAdPopupOrRedirectUrl(targetUrl) {
    if (!targetUrl) return false;
    if (targetUrl === 'about:blank' || targetUrl.startsWith('javascript:')) return true;
    try {
        const u = new URL(targetUrl);
        const h = u.hostname.toLowerCase();
        if (isUniversalAdHost(h) || h.startsWith('adservice.google.')) return true;
        if (/(\/afu\.php|\/popunder|\/redirect\/ad|click\.php\?.*zone|smartlink)/i.test(u.pathname + u.search)) return true;
    } catch (_e) {}
    return false;
}

const UNIVERSAL_COSMETIC_CSS = `
ins.adsbygoogle,
ins[data-ad-status],
[id^="google_ads_iframe"],
[id^="div-gpt-ad"],
[data-google-query-id],
[data-ad-slot],
[data-ad-client],
[data-ad-unit],
[id^="taboola-"],
.trc_rbox_outer,
.tbl-feed-container,
.OUTBRAIN,
.ob-widget,
[data-widget-host="habitat"],
.mgbox,
[id^="M"][id*="ScriptRoot"],
[data-rc-widget],
amp-ad,
amp-embed,
amp-sticky-ad,
[aria-label="Advertisement"],
iframe[src*="doubleclick.net"],
iframe[src*="googlesyndication.com"],
iframe[src*="adnxs.com"],
iframe[src*="taboola.com"],
iframe[src*="outbrain.com"],
iframe[src*="amazon-adsystem.com"],
iframe[src*="criteo.com"],
iframe[src*="adsterra"],
iframe[src*="highperformanceformat"] {
    display: none !important;
    visibility: hidden !important;
    height: 0 !important;
    min-height: 0 !important;
    max-height: 0 !important;
    overflow: hidden !important;
    pointer-events: none !important;
}
`;

module.exports = {
    isYouTubeDomain,
    isYouTubeAdRequest,
    isUniversalAdHost,
    isUniversalAdRequest,
    isAdPopupOrRedirectUrl,
    UNIVERSAL_COSMETIC_CSS,
    YOUTUBE_COSMETIC_CSS,
    YOUTUBE_MAIN_WORLD_SCRIPT
};
