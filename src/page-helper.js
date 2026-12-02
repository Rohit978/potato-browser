// TESS Selection Helper, Password Detection/Autofill Pill & YouTube Ad Cleaner
(function () {
    if (window.__POTATO_PAGE_HELPER__) return;
    window.__POTATO_PAGE_HELPER__ = true;

    // =========================================================================
    // 1. YouTube Ad-Skipper & Cosmetic Ad Slot Cleaner (Trusted-Types Safe)
    // =========================================================================
    function cleanAdsAndSkip() {
        try {
            const host = location.hostname || '';
            if (host.includes('youtube.com')) {
                const skipSelectors = [
                    '.ytp-ad-skip-button',
                    '.ytp-ad-skip-button-modern',
                    '.ytp-skip-ad-button',
                    '.ytp-ad-overlay-close-button'
                ];
                for (const sel of skipSelectors) {
                    const btn = document.querySelector(sel);
                    if (btn) btn.click();
                }

                const player = document.querySelector('#movie_player');
                if (player && player.classList.contains('ad-showing')) {
                    const video = player.querySelector('video');
                    if (video && Number.isFinite(video.duration) && video.duration > 0) {
                        video.muted = true;
                        video.playbackRate = 16;
                        video.currentTime = Math.max(0, video.duration - 0.1);
                    }
                }

                const adContainers = document.querySelectorAll(
                    'ytd-ad-slot-renderer, #masthead-ad, ytd-promoted-sparkles-web-renderer, ytd-in-feed-ad-layout-renderer, ytd-banner-promo-renderer'
                );
                adContainers.forEach((el) => {
                    el.style.setProperty('display', 'none', 'important');
                });
            }

            // Universal Ad Container Cleaner across all websites
            const universalAdSel = [
                'ins.adsbygoogle',
                'ins[data-ad-status]',
                '[id^="google_ads_iframe"]',
                '[id^="div-gpt-ad"]',
                '[data-google-query-id]',
                '[data-ad-slot]',
                '[data-ad-client]',
                '[id^="taboola-"]',
                '.trc_rbox_outer',
                '.OUTBRAIN',
                '[data-widget-host="habitat"]',
                '.mgbox',
                'amp-ad',
                'amp-embed',
                'amp-sticky-ad',
                '[aria-label="Advertisement"]',
                'iframe[src*="doubleclick.net"]',
                'iframe[src*="googlesyndication.com"]',
                'iframe[src*="adnxs.com"]',
                'iframe[src*="taboola.com"]',
                'iframe[src*="outbrain.com"]',
                'iframe[src*="adsterra"]',
                'iframe[src*="highperformanceformat"]'
            ].join(', ');
            document.querySelectorAll(universalAdSel).forEach((el) => {
                if (!el.dataset.potatoAdHidden) {
                    el.dataset.potatoAdHidden = '1';
                    el.style.setProperty('display', 'none', 'important');
                    el.style.setProperty('height', '0', 'important');
                }
            });
        } catch (_e) {}
    }

    cleanAdsAndSkip();
    setInterval(cleanAdsAndSkip, (location.hostname || '').includes('youtube.com') ? 750 : 1200);

    // =========================================================================
    // 2. Shadow DOM Host for TESS Selection Pill & Password Autofill Dropdown
    // =========================================================================
    let hostEl = null;
    let shadowRoot = null;
    let pillEl = null;
    let autofillEl = null;
    let currentText = '';
    let availableAccounts = [];

    function ensureShadowHost() {
        if (hostEl && document.body && document.body.contains(hostEl)) return true;
        if (!document.body) return false;

        hostEl = document.createElement('div');
        hostEl.id = 'potato-ui-shadow-host';
        hostEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;pointer-events:none;';
        shadowRoot = hostEl.attachShadow({ mode: 'open' });

        const style = document.createElement('style');
        style.textContent = `
            .tess-pill {
                position: fixed;
                display: none;
                align-items: center;
                gap: 2px;
                padding: 4px;
                border-radius: 999px;
                background: rgba(20, 16, 14, 0.96);
                border: 1px solid rgba(255, 94, 43, 0.52);
                box-shadow: 0 12px 30px rgba(0, 0, 0, 0.55);
                backdrop-filter: blur(16px);
                font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
                pointer-events: auto;
                user-select: none;
            }
            .tess-pill.visible {
                display: inline-flex;
            }
            .tess-pill button {
                all: unset;
                cursor: pointer;
                padding: 5px 10px;
                border-radius: 999px;
                font-size: 12px;
                font-weight: 500;
                color: #f5efe6;
                white-space: nowrap;
            }
            .tess-pill button:hover {
                background: rgba(255, 94, 43, 0.22);
                color: #ffffff;
            }
            .tess-pill button.primary {
                color: #ff7a4d;
                font-weight: 700;
            }
            .sep {
                width: 1px;
                height: 13px;
                background: rgba(255, 255, 255, 0.12);
            }
            .pw-dropdown {
                position: fixed;
                display: none;
                flex-direction: column;
                min-width: 210px;
                max-width: 290px;
                padding: 5px;
                border-radius: 10px;
                background: rgba(18, 20, 28, 0.96);
                border: 1px solid rgba(16, 185, 129, 0.45);
                box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
                backdrop-filter: blur(16px);
                font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', sans-serif;
                pointer-events: auto;
                user-select: none;
            }
            .pw-dropdown.visible {
                display: flex;
            }
            .pw-header {
                font-size: 10px;
                font-weight: 700;
                letter-spacing: 0.05em;
                text-transform: uppercase;
                color: #10b981;
                padding: 4px 8px;
            }
            .pw-item {
                all: unset;
                cursor: pointer;
                display: flex;
                flex-direction: column;
                padding: 6px 8px;
                border-radius: 7px;
                color: #f3f4f6;
            }
            .pw-item:hover {
                background: rgba(16, 185, 129, 0.18);
            }
            .pw-user {
                font-size: 12.5px;
                font-weight: 600;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .pw-sub {
                font-size: 10.5px;
                color: #9ca3af;
            }
        `;

        pillEl = document.createElement('div');
        pillEl.className = 'tess-pill';
        const actions = [
            { id: 'ask', label: '✦ Ask TESS', cls: 'primary' },
            { id: 'summarize', label: 'Summarize', cls: '' },
            { id: 'explain', label: 'Explain', cls: '' }
        ];
        actions.forEach((act, idx) => {
            if (idx > 0) {
                const sep = document.createElement('span');
                sep.className = 'sep';
                pillEl.appendChild(sep);
            }
            const btn = document.createElement('button');
            if (act.cls) btn.className = act.cls;
            btn.textContent = act.label;
            btn.addEventListener('mousedown', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (currentText && window.potato?.sendSelectionAction) {
                    window.potato.sendSelectionAction({ action: act.id, text: currentText });
                }
                hideSelectionPill();
            });
            pillEl.appendChild(btn);
        });

        autofillEl = document.createElement('div');
        autofillEl.className = 'pw-dropdown';

        shadowRoot.appendChild(style);
        shadowRoot.appendChild(pillEl);
        shadowRoot.appendChild(autofillEl);
        document.body.appendChild(hostEl);
        return true;
    }

    function hideSelectionPill() {
        if (pillEl) pillEl.classList.remove('visible');
    }

    function hideAutofillDropdown() {
        if (autofillEl) autofillEl.classList.remove('visible');
    }

    document.addEventListener('mouseup', () => {
        setTimeout(() => {
            try {
                const active = document.activeElement;
                if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)) {
                    hideSelectionPill();
                    return;
                }
                const sel = window.getSelection();
                const text = sel ? sel.toString().trim() : '';
                if (!text || text.length < 12 || sel.rangeCount === 0) {
                    hideSelectionPill();
                    return;
                }
                currentText = text.slice(0, 5000);
                const rect = sel.getRangeAt(0).getBoundingClientRect();
                if (rect.width === 0 && rect.height === 0) {
                    hideSelectionPill();
                    return;
                }
                if (!ensureShadowHost()) return;
                const x = Math.min(Math.max(12, rect.left + rect.width / 2 - 115), window.innerWidth - 250);
                const y = rect.top > 52 ? rect.top - 44 : Math.min(window.innerHeight - 48, rect.bottom + 10);
                pillEl.style.left = `${Math.round(x)}px`;
                pillEl.style.top = `${Math.round(y)}px`;
                pillEl.classList.add('visible');
            } catch (_e) {
                hideSelectionPill();
            }
        }, 15);
    });

    // =========================================================================
    // 3. Password Capture on Login Submission & 1-Click Autofill Pill
    // =========================================================================
    let lastNotifiedKey = '';

    function findUsernameForPassword(pwInput) {
        const scope = pwInput.closest('form') || document;
        const candidates = Array.from(
            scope.querySelectorAll('input[type="email"], input[type="text"], input[type="tel"], input:not([type])')
        ).filter((el) => !el.disabled && el.type !== 'hidden' && el.offsetParent !== null);

        const autoMatch = candidates.find((el) => {
            const ac = (el.getAttribute('autocomplete') || '').toLowerCase();
            const nm = `${el.name || ''} ${el.id || ''} ${el.placeholder || ''}`.toLowerCase();
            return ac.includes('user') || ac.includes('email') || /user|email|login|account|id/.test(nm);
        });
        if (autoMatch && autoMatch.value.trim()) return autoMatch.value.trim();

        // Fallback: closest visible text/email input preceding the password field
        for (let i = candidates.length - 1; i >= 0; i--) {
            if (candidates[i].value && candidates[i].value.trim()) {
                return candidates[i].value.trim();
            }
        }
        return '';
    }

    function checkAndReportCredentials(rootScope) {
        try {
            if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
                return;
            }
            const scope = rootScope || document;
            const pwFields = Array.from(scope.querySelectorAll('input[type="password"]')).filter((p) => p.value && p.value.length > 0);
            if (pwFields.length === 0) return;

            const pwInput = pwFields[0];
            const password = pwInput.value;
            const username = findUsernameForPassword(pwInput);
            if (!password) return;

            const domain = location.hostname.replace(/^www\./i, '').toLowerCase();
            const dedupe = `${domain}|${username}|${password}`;
            if (dedupe === lastNotifiedKey) return;
            lastNotifiedKey = dedupe;

            if (window.potato?.notifyPasswordSubmitted) {
                window.potato.notifyPasswordSubmitted({
                    domain,
                    origin: location.origin,
                    username,
                    password
                });
            }
        } catch (_e) {}
    }

    document.addEventListener('submit', (e) => {
        checkAndReportCredentials(e.target);
    }, true);

    document.addEventListener('click', (e) => {
        const btn = e.target.closest?.('button, input[type="submit"], [role="button"]');
        if (btn) {
            setTimeout(() => checkAndReportCredentials(btn.closest('form') || document), 30);
        }
    }, true);

    // Autofill Dropdown when focusing a login field on a site with saved accounts
    function isLoginInput(el) {
        if (!el || el.tagName !== 'INPUT') return false;
        const t = (el.type || 'text').toLowerCase();
        if (t === 'password' || t === 'email') return true;
        if (t === 'text') {
            const hasPwOnPage = Boolean(document.querySelector('input[type="password"]'));
            return hasPwOnPage;
        }
        return false;
    }

    function showAutofillForInput(inputEl) {
        if (!availableAccounts || availableAccounts.length === 0) return;
        if (!ensureShadowHost()) return;

        while (autofillEl.firstChild) autofillEl.removeChild(autofillEl.firstChild);
        const hdr = document.createElement('div');
        hdr.className = 'pw-header';
        hdr.textContent = '🔑 Saved Password';
        autofillEl.appendChild(hdr);

        availableAccounts.forEach((acc) => {
            const btn = document.createElement('button');
            btn.className = 'pw-item';
            const u = document.createElement('span');
            u.className = 'pw-user';
            u.textContent = acc.username || '(Saved password)';
            const s = document.createElement('span');
            s.className = 'pw-sub';
            s.textContent = `Autofill for ${location.hostname.replace(/^www\./i, '')}`;
            btn.appendChild(u);
            btn.appendChild(s);

            btn.addEventListener('mousedown', (e) => {
                e.preventDefault();
                e.stopPropagation();
                window.potato?.requestPageAutofill(acc.id);
                hideAutofillDropdown();
            });
            autofillEl.appendChild(btn);
        });

        const rect = inputEl.getBoundingClientRect();
        const x = Math.min(Math.max(8, rect.left), window.innerWidth - 240);
        const y = Math.min(window.innerHeight - 90, rect.bottom + 5);
        autofillEl.style.left = `${Math.round(x)}px`;
        autofillEl.style.top = `${Math.round(y)}px`;
        autofillEl.classList.add('visible');
    }

    document.addEventListener('focusin', (e) => {
        if (isLoginInput(e.target)) {
            showAutofillForInput(e.target);
        } else {
            hideAutofillDropdown();
        }
    });

    document.addEventListener('mousedown', (e) => {
        if (hostEl && e.target === hostEl) return;
        hideSelectionPill();
        if (!isLoginInput(e.target)) hideAutofillDropdown();
    });

    window.addEventListener('scroll', () => {
        hideSelectionPill();
        hideAutofillDropdown();
    }, { passive: true });

    if (window.potato?.onOfferPageAutofill) {
        window.potato.onOfferPageAutofill((payload) => {
            availableAccounts = Array.isArray(payload?.accounts) ? payload.accounts : [];
            if (availableAccounts.length > 0 && isLoginInput(document.activeElement)) {
                showAutofillForInput(document.activeElement);
            }
        });
    }
})();
