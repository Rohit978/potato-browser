// TESS Shell & Brave Shields Renderer Controller
(function () {
    const FALLBACK_FAVICON =
        'data:image/svg+xml;utf8,' +
        encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>'
        );

    // State
    let tabs = [];
    let activeTabId = null;
    let bookmarks = [];
    let downloads = new Map();
    let shieldsState = null;
    let currentPanel = null; // null when closed, else 'ai'|'shields'|'history'|'bookmarks'|'downloads'|'settings'
    let omnibarAiMode = false;
    let paletteOpen = false;
    let paletteItems = [];
    let paletteSelectedIdx = 0;
    let findOpen = false;
    let isDraggingSplit = false;

    window.currentTabs = tabs;
    window.getActiveTabObj = () => tabs.find((t) => t.id === activeTabId) || null;

    // Elements
    const tabsContainer = document.getElementById('tabs-container');
    const newTabBtn = document.getElementById('new-tab-btn');
    const brandHomeBtn = document.getElementById('brand-home-btn');
    const incognitoPill = document.getElementById('incognito-pill');

    const backBtn = document.getElementById('back-btn');
    const forwardBtn = document.getElementById('forward-btn');
    const reloadBtn = document.getElementById('reload-btn');
    const homeBtn = document.getElementById('home-btn');

    const omnibar = document.getElementById('omnibar');
    const shieldsBtn = document.getElementById('shields-btn');
    const shieldsBadge = document.getElementById('shields-badge');
    const securityIndicator = document.getElementById('security-indicator');
    const omnibarAiTag = document.getElementById('omnibar-ai-tag');
    const urlInput = document.getElementById('url-input');
    const omnibarAskBtn = document.getElementById('omnibar-ask-btn');
    const omnibarModeLabel = document.getElementById('omnibar-mode-label');
    const bookmarkBtn = document.getElementById('bookmark-btn');
    const splitViewBtn = document.getElementById('split-view-btn');
    const loadingBar = document.getElementById('loading-bar');

    const paletteBtn = document.getElementById('palette-btn');
    const downloadsBtn = document.getElementById('downloads-btn');
    const downloadsDot = document.getElementById('downloads-dot');
    const incognitoBtn = document.getElementById('incognito-btn');
    const tessToggleBtn = document.getElementById('tess-toggle-btn');
    const menuBtn = document.getElementById('menu-btn');

    const findBar = document.getElementById('find-bar');
    const findInput = document.getElementById('find-input');
    const findCount = document.getElementById('find-count');

    const webviewStage = document.getElementById('webview-stage');
    const webviewBackdrop = document.getElementById('webview-backdrop');
    const splitDivider = document.getElementById('split-divider');

    const sidePanel = document.getElementById('side-panel');
    const closePanelBtn = document.getElementById('close-panel-btn');
    const panelTabBtns = Array.from(document.querySelectorAll('.panel-tab'));

    const paletteOverlay = document.getElementById('command-palette-overlay');
    const paletteInput = document.getElementById('palette-input');
    const paletteResults = document.getElementById('palette-results');

    function refreshIcons() {
        if (window.lucide) window.lucide.createIcons();
    }

    const VALID_THEMES = ['paper', 'paper-dark'];
    function applyTheme(theme) {
        const next = VALID_THEMES.includes(theme) ? theme : 'paper';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('potato_theme', next);
        document.querySelectorAll('#theme-segmented [data-theme-val]').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.themeVal === next);
        });
    }

    function applySearchEngineUI(engine) {
        const val = engine || 'google';
        localStorage.setItem('potato_search_engine', val);
        document.querySelectorAll('#search-segmented .seg-btn').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.engineVal === val);
        });
    }

    // Window controls
    document.getElementById('win-min-btn')?.addEventListener('click', () => window.potato.minimize());
    document.getElementById('win-max-btn')?.addEventListener('click', () => window.potato.maximize());
    document.getElementById('win-close-btn')?.addEventListener('click', () => window.potato.close());

    const bookmarksBar = document.getElementById('bookmarks-bar');
    const bookmarksBarItems = document.getElementById('bookmarks-bar-items');
    const zoomPillBtn = document.getElementById('zoom-pill-btn');
    const captureBtn = document.getElementById('capture-btn');
    const toastBanner = document.getElementById('toast-banner');

    let draggedTabId = null;
    let readingList = [];
    let showBookmarksBar = false;

    let toastTimer = null;
    function showToast(msg) {
        if (!toastBanner) return;
        toastBanner.textContent = msg;
        toastBanner.classList.remove('hidden');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastBanner.classList.add('hidden'), 2600);
    }

    function applyBookmarksBarUI(visible) {
        showBookmarksBar = Boolean(visible);
        bookmarksBar?.classList.toggle('hidden', !showBookmarksBar);
        const pref = document.getElementById('pref-bookmarks-bar');
        if (pref) pref.checked = showBookmarksBar;
        if (showBookmarksBar) renderBookmarksBar();
    }

    function applyStartupUI(val) {
        const mode = val === 'restore' ? 'restore' : 'newtab';
        document.querySelectorAll('#startup-segmented .seg-btn').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.startupVal === mode);
        });
    }

    function applyVerticalTabsUI(enabled) {
        const shell = document.getElementById('browser-shell');
        shell?.classList.toggle('vertical-tabs', Boolean(enabled));
        const toggle = document.getElementById('pref-vertical-tabs');
        if (toggle) toggle.checked = Boolean(enabled);
    }

    window.potato.onInitState((state) => {
        if (state?.isIncognito) incognitoPill?.classList.remove('hidden');
        if (state?.theme) applyTheme(state.theme);
        if (state?.searchEngine) applySearchEngineUI(state.searchEngine);
        if (state?.showBookmarksBar !== undefined) applyBookmarksBarUI(state.showBookmarksBar);
        if (state?.verticalTabs !== undefined) applyVerticalTabsUI(state.verticalTabs);
        if (state?.startupBehavior) applyStartupUI(state.startupBehavior);
    });

    window.potato.onSettingsUpdated((settings) => {
        if (settings?.theme) applyTheme(settings.theme);
        if (settings?.searchEngine) applySearchEngineUI(settings.searchEngine);
        if (settings?.showBookmarksBar !== undefined) applyBookmarksBarUI(settings.showBookmarksBar);
        if (settings?.verticalTabs !== undefined) applyVerticalTabsUI(settings.verticalTabs);
        if (settings?.startupBehavior) applyStartupUI(settings.startupBehavior);
    });

    window.potato.onHtmlFullscreen?.((isFs) => {
        document.getElementById('browser-shell')?.classList.toggle('html-fullscreen', Boolean(isFs));
    });

    // =========================================================================
    // Tabs & Navigation
    // =========================================================================
    let activeSpaceFilter = 'main';
    let tabHoverTimer = null;

    function renderTabs() {
        tabsContainer.innerHTML = '';
        let lastGroupId = null;
        const visibleTabs = tabs.filter((t) => (t.spaceId || 'main') === activeSpaceFilter);
        const listToRender = visibleTabs.length > 0 ? visibleTabs : tabs;
        listToRender.forEach((tab) => {
            if (tab.groupId && tab.groupId !== lastGroupId) {
                const pill = document.createElement('button');
                pill.className = 'tab-group-pill';
                pill.type = 'button';
                pill.style.background = tab.groupColor || '#ea580c';
                pill.textContent = tab.groupName || 'Group';
                pill.title = 'Click to collapse/expand group';
                pill.addEventListener('click', () => {
                    window.potato.updateTabGroup({ groupId: tab.groupId, collapsed: !tab.groupCollapsed });
                });
                tabsContainer.appendChild(pill);
            }
            lastGroupId = tab.groupId || null;
            if (tab.groupId && tab.groupCollapsed && tab.id !== activeTabId) return;

            const el = document.createElement('div');
            el.className = `tab-item${tab.id === activeTabId ? ' active' : ''}${tab.isPinned ? ' pinned' : ''}${tab.groupId ? ' in-group' : ''}${tab.isHibernated ? ' hibernated' : ''}`;
            if (tab.groupColor) el.style.setProperty('--group-color', tab.groupColor);
            el.setAttribute('role', 'tab');
            el.draggable = true;
            el.title = tab.title || tab.url || 'New Tab';

            el.addEventListener('mouseenter', () => {
                clearTimeout(tabHoverTimer);
                tabHoverTimer = setTimeout(() => {
                    const r = el.getBoundingClientRect();
                    window.potato.showTabPreview?.(tab.id, { left: r.left, top: r.top, bottom: r.bottom });
                }, 340);
            });
            el.addEventListener('mouseleave', () => {
                clearTimeout(tabHoverTimer);
                window.potato.hideTabPreview?.();
            });

            el.addEventListener('dragstart', (e) => {
                draggedTabId = tab.id;
                el.classList.add('dragging');
                e.dataTransfer.effectAllowed = 'move';
            });
            el.addEventListener('dragend', () => {
                draggedTabId = null;
                el.classList.remove('dragging');
                document.querySelectorAll('.tab-item.drag-over').forEach((n) => n.classList.remove('drag-over'));
            });
            el.addEventListener('dragover', (e) => {
                e.preventDefault();
                if (draggedTabId && draggedTabId !== tab.id) el.classList.add('drag-over');
            });
            el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
            el.addEventListener('drop', (e) => {
                e.preventDefault();
                el.classList.remove('drag-over');
                if (draggedTabId && draggedTabId !== tab.id) {
                    window.potato.reorderTab(draggedTabId, tab.id);
                }
            });
            el.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                window.potato.showTabMenu(tab.id);
            });

            if (tab.isLoading) {
                const sp = document.createElement('span');
                sp.className = 'tab-spinner';
                el.appendChild(sp);
            } else {
                const img = document.createElement('img');
                img.className = 'tab-favicon';
                img.src = tab.favicon || FALLBACK_FAVICON;
                img.alt = '';
                img.onerror = () => {
                    img.onerror = null;
                    img.src = FALLBACK_FAVICON;
                };
                el.appendChild(img);
            }

            if (tab.isHibernated) {
                const slp = document.createElement('span');
                slp.className = 'tab-sleep-badge';
                slp.textContent = '☾';
                slp.title = 'Sleeping to save RAM — click to wake';
                el.appendChild(slp);
            }

            const titleSpan = document.createElement('span');
            titleSpan.className = 'tab-title';
            titleSpan.textContent = tab.title || 'New Tab';
            el.appendChild(titleSpan);

            if (tab.isAudioPlaying || tab.isMuted) {
                const audioBtn = document.createElement('button');
                audioBtn.className = 'tab-audio-btn';
                audioBtn.title = tab.isMuted ? 'Unmute tab' : 'Mute tab';
                audioBtn.innerHTML = `<i data-lucide="${tab.isMuted ? 'volume-x' : 'volume-2'}"></i>`;
                audioBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    window.potato.muteTab(tab.id);
                });
                el.appendChild(audioBtn);
            }

            const closeBtn = document.createElement('button');
            closeBtn.className = 'tab-close-btn';
            closeBtn.title = 'Close tab (Ctrl+W)';
            closeBtn.textContent = '×';
            closeBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                window.potato.closeTab(tab.id);
            });
            el.appendChild(closeBtn);

            el.addEventListener('click', () => {
                if (tab.id !== activeTabId) {
                    window.potato.switchTab(tab.id);
                }
            });

            el.addEventListener('auxclick', (e) => {
                if (e.button === 1) {
                    e.preventDefault();
                    window.potato.closeTab(tab.id);
                }
            });

            tabsContainer.appendChild(el);
        });

            refreshIcons();
        if (window.tessAI && window.tessAI.updateTabChipCounts) {
            window.tessAI.updateTabChipCounts(tabs, activeTabId);
        }
    }

    function syncActiveTabToolbar() {
        const active = tabs.find((t) => t.id === activeTabId);
        if (!active) return;

        backBtn.disabled = !active.canGoBack;
        forwardBtn.disabled = !active.canGoForward;

        // Reload vs Stop icon
        reloadBtn.innerHTML = `<i data-lucide="${active.isLoading ? 'x' : 'rotate-cw'}"></i>`;
        reloadBtn.title = active.isLoading ? 'Stop loading' : 'Reload (Ctrl+R)';
        loadingBar.classList.toggle('active', Boolean(active.isLoading));

        if (document.activeElement !== urlInput && !omnibarAiMode) {
            urlInput.value = active.url === 'potato://newtab' ? '' : (active.url || '');
        }

        // Security icon
        const u = active.rawUrl || active.url || '';
        let secIcon = 'sparkles';
        if (u.startsWith('https://')) secIcon = 'lock';
        else if (u.startsWith('http://')) secIcon = 'alert-triangle';
        securityIndicator.innerHTML = `<i data-lucide="${secIcon}"></i>`;

        // Bookmark state
        const isSaved = bookmarks.some((b) => b.url === active.rawUrl || b.url === active.url);
        bookmarkBtn.classList.toggle('bookmarked', isSaved);

        // Chameleon Dynamic Accent Tint
        if (active.themeColor) {
            document.documentElement.style.setProperty('--chameleon-color', active.themeColor);
        } else {
            document.documentElement.style.removeProperty('--chameleon-color');
        }

        // Zoom badge
        const zPct = Math.round((active.zoomFactor || 1.0) * 100);
        if (zoomPillBtn) {
            zoomPillBtn.textContent = `${zPct}%`;
            zoomPillBtn.classList.toggle('hidden', zPct === 100);
        }

            refreshIcons();
    }

    window.potato.onTabsSync((payload) => {
        tabs = Array.isArray(payload?.tabs) ? payload.tabs : [];
        activeTabId = payload?.activeTabId ?? null;
        window.currentTabs = tabs;
        renderTabs();
        syncActiveTabToolbar();
    });

    window.potato.onTabUpdated((tab) => {
        if (!tab) return;
        const idx = tabs.findIndex((t) => t.id === tab.id);
        if (idx !== -1) tabs[idx] = tab;
        else tabs.push(tab);
        window.currentTabs = tabs;
        renderTabs();
        if (tab.id === activeTabId) syncActiveTabToolbar();
    });

    newTabBtn?.addEventListener('click', () => window.potato.newTab());
    brandHomeBtn?.addEventListener('click', () => window.potato.navigate('potato://newtab'));
    homeBtn?.addEventListener('click', () => window.potato.navigate('potato://newtab'));
    backBtn?.addEventListener('click', () => window.potato.goBack());
    forwardBtn?.addEventListener('click', () => window.potato.goForward());
    reloadBtn?.addEventListener('click', () => {
        const active = tabs.find((t) => t.id === activeTabId);
        if (active?.isLoading) window.potato.stopLoading();
        else window.potato.reload();
    });
    incognitoBtn?.addEventListener('click', () => window.potato.newIncognitoWindow());

    // =========================================================================
    // TESS Unified Omnibar
    // =========================================================================
    function setOmnibarAiMode(enabled) {
        omnibarAiMode = Boolean(enabled);
        omnibar.classList.toggle('ai-mode', omnibarAiMode);
        omnibarAiTag.classList.toggle('hidden', !omnibarAiMode);
        omnibarModeLabel.textContent = omnibarAiMode ? 'Web Mode' : 'Ask TESS';
        urlInput.placeholder = omnibarAiMode
            ? 'Ask TESS anything about @tab, @tabs, or give a browser command...'
            : 'Search, enter URL, or press Tab to ask TESS (@tab, @tabs)...';
    }

    urlInput.addEventListener('focus', () => {
        if (!omnibarAiMode) {
            urlInput.select();
            const q = urlInput.value.trim();
            if (!q || !/^https?:\/\//i.test(q)) {
                const rect = omnibar.getBoundingClientRect();
                window.potato.queryOmnibarSuggest?.({
                    query: q,
                    rect: { left: rect.left, bottom: rect.bottom, width: rect.width }
                });
            }
        }
    });

    urlInput.addEventListener('blur', () => {
        setTimeout(() => window.potato.hideOmnibarPopup?.(), 120);
    });

    urlInput.addEventListener('input', () => {
        if (omnibarAiMode) {
            window.potato.hideOmnibarPopup?.();
            return;
        }
        const rect = omnibar.getBoundingClientRect();
        window.potato.queryOmnibarSuggest?.({
            query: urlInput.value,
            rect: { left: rect.left, bottom: rect.bottom, width: rect.width }
        });
    });

    urlInput.addEventListener('keydown', async (e) => {
        if (e.key === 'Tab') {
            e.preventDefault();
            window.potato.hideOmnibarPopup?.();
            setOmnibarAiMode(!omnibarAiMode);
            return;
        }
        if (e.key === 'ArrowDown' && !omnibarAiMode) {
            e.preventDefault();
            window.potato.moveOmnibarSelection?.(1);
            return;
        }
        if (e.key === 'ArrowUp' && !omnibarAiMode) {
            e.preventDefault();
            window.potato.moveOmnibarSelection?.(-1);
            return;
        }
        if (e.key === 'Escape') {
            window.potato.hideOmnibarPopup?.();
            setOmnibarAiMode(false);
            syncActiveTabToolbar();
            urlInput.blur();
            return;
        }
        if (e.key === 'Enter') {
            const raw = urlInput.value.trim();
            if (!raw) return;

            const explicitAiPrefix = /^(\?|\/ai\s+|@tabs?\b)/i.test(raw);
            if (omnibarAiMode || explicitAiPrefix) {
                window.potato.hideOmnibarPopup?.();
                const cleaned = raw.replace(/^(\?\s*|\/ai\s+)/i, '').trim();
                setOmnibarAiMode(false);
                syncActiveTabToolbar();
                urlInput.blur();
                openSidePanel('ai');
                if (window.tessAI) window.tessAI.ask(cleaned || raw);
            } else {
                const accepted = await window.potato.acceptOmnibarSelection?.();
                if (accepted) {
                    if (accepted.kind === 'tab' && accepted.tabId) {
                        window.potato.switchTab(accepted.tabId);
                    } else if (accepted.kind === 'copy' && accepted.value) {
                        navigator.clipboard.writeText(String(accepted.value)).then(() => showToast(`Copied: ${accepted.value}`)).catch(() => {});
                    } else if (accepted.kind === 'tess') {
                        openSidePanel('ai');
                        window.tessAI?.ask(accepted.value);
                    } else if (accepted.value) {
                        window.potato.navigate(accepted.value);
                    }
                } else {
                    window.potato.navigate(raw);
                }
                urlInput.blur();
            }
        }
    });

    zoomPillBtn?.addEventListener('click', () => window.potato.setZoom('reset'));
    captureBtn?.addEventListener('click', async () => {
        const res = await window.potato.captureScreenshot();
        if (res?.success) showToast('Captured to Clipboard & Pictures ✓');
    });

    omnibarAskBtn?.addEventListener('click', () => {
        const raw = urlInput.value.trim();
        const active = tabs.find((t) => t.id === activeTabId);
        const isCurrentUrl = active && (raw === active.url || raw === active.rawUrl);
        if (raw && !isCurrentUrl) {
            setOmnibarAiMode(false);
            syncActiveTabToolbar();
            openSidePanel('ai');
            if (window.tessAI) window.tessAI.ask(raw);
        } else {
            setOmnibarAiMode(!omnibarAiMode);
            if (omnibarAiMode) urlInput.value = '';
            else syncActiveTabToolbar();
            urlInput.focus();
        }
    });

    bookmarkBtn?.addEventListener('click', async () => {
        const active = tabs.find((t) => t.id === activeTabId);
        if (!active || !active.rawUrl || active.url === 'potato://newtab') return;
        bookmarks = await window.potato.toggleBookmark({
            url: active.rawUrl,
            title: active.title,
            favicon: active.favicon
        });
        syncActiveTabToolbar();
        if (currentPanel === 'bookmarks') renderBookmarksList();
    });

    // Split View
    splitViewBtn?.addEventListener('click', () => window.potato.toggleSplitView());
    window.potato.onSplitViewChanged((state) => {
        const active = Boolean(state?.active);
        splitViewBtn?.classList.toggle('active', active);
        splitDivider?.classList.toggle('hidden', !active);
        if (active && state?.dividerX) {
            splitDivider.style.left = `${state.dividerX}px`;
        }
    });

    splitDivider?.addEventListener('mousedown', (e) => {
        isDraggingSplit = true;
        splitDivider.classList.add('dragging');
        e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
        if (!isDraggingSplit) return;
        const rect = webviewStage.getBoundingClientRect();
        if (rect.width <= 0) return;
        const ratio = (e.clientX - rect.left) / rect.width;
        window.potato.setSplitRatio(Math.max(0.2, Math.min(0.8, ratio)));
    });

    window.addEventListener('mouseup', () => {
        if (isDraggingSplit) {
            isDraggingSplit = false;
            splitDivider?.classList.remove('dragging');
        }
    });

    // =========================================================================
    // Unified Docked Right Side Panel (Resizable)
    // =========================================================================
    let sidebarWidth = Math.max(280, Math.min(720, Number(localStorage.getItem('potato_sidebar_width')) || 380));
    document.documentElement.style.setProperty('--sidebar-width', `${sidebarWidth}px`);

    const sidebarResizer = document.getElementById('sidebar-resizer');
    let isResizingSidebar = false;
    sidebarResizer?.addEventListener('mousedown', (e) => {
        e.preventDefault();
        isResizingSidebar = true;
        sidebarResizer.classList.add('dragging');
        if (webviewStage) webviewStage.style.pointerEvents = 'none';
    });
    window.addEventListener('mousemove', (e) => {
        if (!isResizingSidebar || !currentPanel) return;
        const nextW = Math.max(280, Math.min(720, Math.round(window.innerWidth - e.clientX)));
        sidebarWidth = nextW;
        document.documentElement.style.setProperty('--sidebar-width', `${sidebarWidth}px`);
        window.potato.setSidebarState(true, sidebarWidth);
    });
    window.addEventListener('mouseup', () => {
        if (isResizingSidebar) {
            isResizingSidebar = false;
            sidebarResizer?.classList.remove('dragging');
            if (webviewStage) webviewStage.style.pointerEvents = '';
            localStorage.setItem('potato_sidebar_width', String(sidebarWidth));
        }
    });

    function openSidePanel(panelName) {
        currentPanel = panelName;
        sidePanel.classList.remove('hidden');
        document.documentElement.style.setProperty('--sidebar-width', `${sidebarWidth}px`);
        window.potato.setSidebarState(true, sidebarWidth);

        panelTabBtns.forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.panel === panelName);
        });
        document.querySelectorAll('#side-panel > .panel-view').forEach((sec) => {
            sec.classList.toggle('hidden', sec.id !== `panel-${panelName}`);
            sec.classList.toggle('active', sec.id === `panel-${panelName}`);
        });

        tessToggleBtn.classList.toggle('active', panelName === 'ai');

        if (panelName === 'ai') {
            setTimeout(() => document.getElementById('tess-input')?.focus(), 40);
        } else if (panelName === 'passwords') {
            loadAndRenderPasswords();
        } else if (panelName === 'history') {
            loadAndRenderHistory();
        } else if (panelName === 'bookmarks') {
            renderBookmarksList();
        } else if (panelName === 'downloads') {
            downloadsDot.classList.add('hidden');
            renderDownloadsList();
        } else if (panelName === 'settings') {
            refreshCacheAndVaultStats();
        }
    }

    function closeSidePanel() {
        currentPanel = null;
        sidePanel.classList.add('hidden');
        tessToggleBtn.classList.remove('active');
        window.potato.setSidebarState(false, sidebarWidth);
    }

    function toggleSidePanel(panelName) {
        if (currentPanel === panelName) closeSidePanel();
        else openSidePanel(panelName);
    }

    window.openTessSidePanel = () => openSidePanel('ai');

    panelTabBtns.forEach((btn) => {
        btn.addEventListener('click', () => openSidePanel(btn.dataset.panel));
    });
    closePanelBtn?.addEventListener('click', closeSidePanel);

    tessToggleBtn?.addEventListener('click', () => toggleSidePanel('ai'));
    shieldsBtn?.addEventListener('click', () => toggleSidePanel('shields'));
    downloadsBtn?.addEventListener('click', () => toggleSidePanel('downloads'));
    menuBtn?.addEventListener('click', () => toggleSidePanel('settings'));

    // =========================================================================
    // Brave-Grade Shields UI Wiring
    // =========================================================================
    function formatBytes(bytes) {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
        return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    }

    function formatTimeSaved(ms) {
        const sec = Math.round(ms / 1000);
        if (sec < 60) return `${sec}s`;
        const min = Math.floor(sec / 60);
        if (min < 60) return `${min}m`;
        return `${(min / 60).toFixed(1)}h`;
    }

    function renderShieldsState(state) {
        if (!state) return;
        shieldsState = state;

        const site = state.currentSite || {};
        const shieldsUp = site.shieldsUp !== false;
        const pageBlocked = site.pageBlocked || 0;

        shieldsBadge.textContent = shieldsUp ? String(pageBlocked) : 'OFF';
        shieldsBtn.classList.toggle('off', !shieldsUp);

        const domainTitle = document.getElementById('shields-domain-title');
        const siteToggle = document.getElementById('site-shields-toggle');
        const caption = document.getElementById('shields-status-caption');
        const pageCountEl = document.getElementById('shields-page-count');
        const domainsListEl = document.getElementById('shields-domains-list');

        if (domainTitle) domainTitle.textContent = site.domain || site.url || 'potato://newtab';
        if (siteToggle) {
            siteToggle.checked = shieldsUp;
            siteToggle.disabled = !site.domain;
        }
        if (caption) {
            caption.innerHTML = shieldsUp
                ? 'Shields are <strong>UP</strong> — blocking ads, trackers &amp; fingerprinting.'
                : 'Shields are <strong>DOWN</strong> for this site.';
        }
        if (pageCountEl) pageCountEl.textContent = pageBlocked.toLocaleString();

        if (domainsListEl) {
            const list = site.blockedDomains || [];
            if (list.length === 0) {
                domainsListEl.innerHTML = '<div class="empty-inline">No trackers blocked on this page yet.</div>';
            } else {
                domainsListEl.innerHTML = '';
                list.forEach((item) => {
                    const row = document.createElement('div');
                    row.className = 'domain-row';
                    const name = document.createElement('span');
                    name.textContent = item.domain;
                    const cnt = document.createElement('span');
                    cnt.className = 'domain-count';
                    cnt.textContent = String(item.count);
                    row.appendChild(name);
                    row.appendChild(cnt);
                    domainsListEl.appendChild(row);
                });
            }
        }

        const total = state.totalBlocked || 0;
        const totalEl = document.getElementById('shields-total-blocked');
        const dataEl = document.getElementById('shields-data-saved');
        const timeEl = document.getElementById('shields-time-saved');
        if (totalEl) totalEl.textContent = total.toLocaleString();
        if (dataEl) dataEl.textContent = formatBytes(total * 50 * 1024);
        if (timeEl) timeEl.textContent = formatTimeSaved(total * 50);

        // Global toggles
        const blockAdsInput = document.getElementById('pref-block-ads');
        const httpsInput = document.getElementById('pref-https-only');
        const stripInput = document.getElementById('pref-strip-params');
        const gpcInput = document.getElementById('pref-gpc-headers');
        if (blockAdsInput) blockAdsInput.checked = Boolean(state.blockAdsAndTrackers);
        if (httpsInput) httpsInput.checked = Boolean(state.httpsOnly);
        if (stripInput) stripInput.checked = Boolean(state.stripTrackingParams);
        if (gpcInput) gpcInput.checked = Boolean(state.sendPrivacyHeaders);

        const pfAiCache = document.getElementById('pref-ai-cache');
        if (pfAiCache) pfAiCache.checked = state.enableAiCache !== false;

        if (state.theme) applyTheme(state.theme);
        if (state.searchEngine) applySearchEngineUI(state.searchEngine);
    }

    document.getElementById('site-shields-toggle')?.addEventListener('change', async () => {
        const domain = shieldsState?.currentSite?.domain;
        if (!domain) return;
        const next = await window.potato.toggleSiteShields(domain);
        renderShieldsState(next);
    });

    document.getElementById('shields-ubo-btn')?.addEventListener('click', async () => {
        const ok = await window.potato.openUBlockDashboard?.();
        if (!ok) showToast('Enable Aggressive Ad Blocking first to open uBlock Origin');
    });

    const bindPrefToggle = (id, key) => {
        document.getElementById(id)?.addEventListener('change', async (e) => {
            const next = await window.potato.updatePrivacySetting(key, e.target.checked);
            renderShieldsState(next);
        });
    };
    bindPrefToggle('pref-block-ads', 'blockAdsAndTrackers');
    bindPrefToggle('pref-https-only', 'httpsOnly');
    bindPrefToggle('pref-strip-params', 'stripTrackingParams');
    bindPrefToggle('pref-gpc-headers', 'sendPrivacyHeaders');
    bindPrefToggle('pref-ai-cache', 'enableAiCache');

    // =========================================================================
    // Password Prompt Bar, Omnibar Key Autofill & Passwords Vault Panel
    // =========================================================================
    let pendingPwPrompt = null;
    let vaultData = { entries: [], neverSaveDomains: [] };
    const pwBar = document.getElementById('password-bar');
    const omnibarKeyBtn = document.getElementById('omnibar-key-btn');

    window.potato.onPasswordPrompt?.((data) => {
        if (!data?.domain || !pwBar) return;
        pendingPwPrompt = data;
        document.getElementById('pw-bar-text').innerHTML = data.isUpdate
            ? `Update saved password for <strong id="pw-bar-domain"></strong>?`
            : `Save password for <strong id="pw-bar-domain"></strong>?`;
        document.getElementById('pw-bar-domain').textContent = data.domain;
        const userEl = document.getElementById('pw-bar-user');
        userEl.textContent = data.username || '(account)';
        userEl.classList.toggle('hidden', !data.username);
        pwBar.classList.remove('hidden');
    });

    async function resolvePwBar(action) {
        if (!pendingPwPrompt) {
            pwBar?.classList.add('hidden');
            return;
        }
        const payload = { ...pendingPwPrompt, action };
        pendingPwPrompt = null;
        pwBar?.classList.add('hidden');
        const updated = await window.potato.resolvePasswordPrompt(payload);
        if (updated) {
            vaultData = updated;
            if (currentPanel === 'passwords') renderPasswordsList();
        }
    }

    document.getElementById('pw-bar-save')?.addEventListener('click', () => resolvePwBar('save'));
    document.getElementById('pw-bar-never')?.addEventListener('click', () => resolvePwBar('never'));
    document.getElementById('pw-bar-close')?.addEventListener('click', () => resolvePwBar('dismiss'));

    window.potato.onSiteLoginsAvailable?.((info) => {
        const accounts = info?.accounts || [];
        if (omnibarKeyBtn) {
            omnibarKeyBtn.classList.toggle('hidden', accounts.length === 0);
            if (accounts.length > 0) {
                omnibarKeyBtn.title = `Autofill saved login (${accounts.map((a) => a.username || info.domain).join(', ')})`;
            }
        }
    });

    omnibarKeyBtn?.addEventListener('click', async () => {
        const res = await window.potato.autofillActiveTab();
        if (!res?.success) {
            openSidePanel('passwords');
        }
    });

    async function loadAndRenderPasswords(filter = '') {
        const data = await window.potato.getPasswords();
        if (data) vaultData = data;
        renderPasswordsList(filter);
    }

    function renderPasswordsList(filter = '') {
        const listEl = document.getElementById('passwords-list');
        if (!listEl) return;
        const q = (filter || document.getElementById('passwords-search')?.value || '').trim().toLowerCase();
        const entries = (vaultData.entries || []).filter(
            (e) => !q || (e.domain || '').toLowerCase().includes(q) || (e.username || '').toLowerCase().includes(q)
        );
        listEl.innerHTML = '';

        if (entries.length === 0) {
            listEl.innerHTML = '<div class="empty-state">No saved passwords yet. Sign in on any site or click + Add above.</div>';
        } else {
            entries.forEach((entry) => {
                const card = document.createElement('div');
                card.className = 'pw-card';
                let revealed = false;

                card.innerHTML = `
                    <div class="pw-card-top">
                        <span class="pw-card-domain" title="Open site & autofill"></span>
                        <div class="pw-card-btns">
                            <button class="ghost-xs-btn copy-user-btn" title="Copy username">User</button>
                            <button class="ghost-xs-btn danger del-pw-btn" title="Delete saved login">×</button>
                        </div>
                    </div>
                    <div class="pw-card-user"></div>
                    <div class="pw-card-secret-row">
                        <span class="pw-secret-val">••••••••••••</span>
                        <div class="pw-card-btns">
                            <button class="ghost-xs-btn toggle-pw-btn" title="Show / hide password">Show</button>
                            <button class="ghost-xs-btn copy-pw-btn" title="Copy password">Copy</button>
                        </div>
                    </div>
                `;

                card.querySelector('.pw-card-domain').textContent = entry.domain;
                card.querySelector('.pw-card-user').textContent = entry.username || '(No username)';
                const secretEl = card.querySelector('.pw-secret-val');
                const toggleBtn = card.querySelector('.toggle-pw-btn');
                const copyPwBtn = card.querySelector('.copy-pw-btn');
                const copyUserBtn = card.querySelector('.copy-user-btn');

                card.querySelector('.pw-card-domain').addEventListener('click', () => {
                    window.potato.navigate(entry.origin || `https://${entry.domain}`);
                });

                toggleBtn.addEventListener('click', () => {
                    revealed = !revealed;
                    secretEl.textContent = revealed ? (entry.password || '') : '••••••••••••';
                    toggleBtn.textContent = revealed ? 'Hide' : 'Show';
                });

                copyPwBtn.addEventListener('click', () => {
                    navigator.clipboard.writeText(entry.password || '').then(() => {
                        copyPwBtn.textContent = 'Copied ✓';
                        setTimeout(() => { copyPwBtn.textContent = 'Copy'; }, 1300);
                    });
                });

                copyUserBtn.addEventListener('click', () => {
                    navigator.clipboard.writeText(entry.username || '').then(() => {
                        copyUserBtn.textContent = 'Copied ✓';
                        setTimeout(() => { copyUserBtn.textContent = 'User'; }, 1300);
                    });
                });

                card.querySelector('.del-pw-btn').addEventListener('click', async () => {
                    vaultData = (await window.potato.deletePassword(entry.id)) || vaultData;
                    renderPasswordsList();
                });

                listEl.appendChild(card);
            });
        }

        if (Array.isArray(vaultData.neverSaveDomains) && vaultData.neverSaveDomains.length > 0) {
            const sec = document.createElement('div');
            sec.className = 'panel-section';
            sec.style.marginTop = '14px';
            sec.innerHTML = '<h4>Never Save Sites</h4>';
            vaultData.neverSaveDomains.forEach((dom) => {
                const row = document.createElement('div');
                row.className = 'domain-row';
                row.style.marginBottom = '4px';
                const lbl = document.createElement('span');
                lbl.textContent = dom;
                const rm = document.createElement('button');
                rm.className = 'ghost-xs-btn';
                rm.textContent = 'Allow';
                rm.addEventListener('click', async () => {
                    vaultData = (await window.potato.removeNeverSaveDomain(dom)) || vaultData;
                    renderPasswordsList();
                });
                row.appendChild(lbl);
                row.appendChild(rm);
                sec.appendChild(row);
            });
            listEl.appendChild(sec);
        }
    }

    document.getElementById('passwords-search')?.addEventListener('input', (e) => {
        renderPasswordsList(e.target.value);
    });

    document.getElementById('pw-toggle-add-btn')?.addEventListener('click', () => {
        document.getElementById('pw-add-form')?.classList.toggle('hidden');
        document.getElementById('pw-manual-domain')?.focus();
    });

    document.getElementById('pw-manual-cancel')?.addEventListener('click', () => {
        document.getElementById('pw-add-form')?.classList.add('hidden');
    });

    document.getElementById('pw-manual-save')?.addEventListener('click', async () => {
        const domain = document.getElementById('pw-manual-domain')?.value.trim();
        const username = document.getElementById('pw-manual-user')?.value.trim();
        const password = document.getElementById('pw-manual-pass')?.value;
        if (!domain || !password) return;
        vaultData = (await window.potato.savePasswordManual({ domain, username, password })) || vaultData;
        document.getElementById('pw-manual-domain').value = '';
        document.getElementById('pw-manual-user').value = '';
        document.getElementById('pw-manual-pass').value = '';
        document.getElementById('pw-add-form')?.classList.add('hidden');
        renderPasswordsList();
    });

    window.potato.onPasswordsUpdated?.((updated) => {
        if (updated) vaultData = updated;
        if (currentPanel === 'passwords') renderPasswordsList();
        if (currentPanel === 'settings') refreshCacheAndVaultStats();
    });

    // =========================================================================
    // Smart Cache Telemetry & Controls
    // =========================================================================
    async function refreshCacheAndVaultStats() {
        const stats = await window.potato.getCacheStats?.();
        if (!stats) return;
        const diskEl = document.getElementById('cache-disk-size');
        const aiEl = document.getElementById('cache-ai-count');
        const pwCntEl = document.getElementById('settings-pw-count');
        const aiToggle = document.getElementById('pref-ai-cache');
        if (diskEl) diskEl.textContent = formatBytes(stats.diskCacheBytes || 0);
        if (aiEl) aiEl.textContent = String(stats.aiCacheEntries || 0);
        if (pwCntEl) pwCntEl.textContent = String(stats.savedPasswordsCount || 0);
        if (aiToggle) aiToggle.checked = stats.enableAiCache !== false;
    }

    document.getElementById('settings-open-passwords-btn')?.addEventListener('click', () => {
        openSidePanel('passwords');
    });

    document.getElementById('settings-clear-cache-btn')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const span = btn.querySelector('span');
        const orig = span.textContent;
        const stats = await window.potato.clearHttpCache();
        if (stats) {
            document.getElementById('cache-disk-size').textContent = formatBytes(stats.diskCacheBytes || 0);
            document.getElementById('cache-ai-count').textContent = '0';
        }
        span.textContent = 'Cache Cleared ✓ (Logins Preserved)';
        setTimeout(() => { span.textContent = orig; }, 1800);
    });

    window.potato.onShieldsUpdated(renderShieldsState);
    window.potato.getShieldsState().then(renderShieldsState).catch(() => {});

    // Settings panel actions
    document.querySelectorAll('#theme-segmented [data-theme-val]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const val = btn.dataset.themeVal;
            applyTheme(val);
            window.potato.updatePrivacySetting('theme', val);
        });
    });

    document.querySelectorAll('#search-segmented .seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const val = btn.dataset.engineVal;
            applySearchEngineUI(val);
            window.potato.updatePrivacySetting('searchEngine', val);
        });
    });

    document.querySelectorAll('#startup-segmented .seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const val = btn.dataset.startupVal;
            applyStartupUI(val);
            window.potato.updatePrivacySetting('startupBehavior', val);
        });
    });

    document.getElementById('pref-bookmarks-bar')?.addEventListener('change', (e) => {
        applyBookmarksBarUI(e.target.checked);
        window.potato.updatePrivacySetting('showBookmarksBar', e.target.checked);
    });

    document.getElementById('settings-open-file-btn')?.addEventListener('click', () => {
        window.potato.openFileDialog();
    });

    document.getElementById('settings-print-btn')?.addEventListener('click', () => {
        window.potato.printPage();
    });

    document.getElementById('settings-save-page-btn')?.addEventListener('click', async () => {
        const res = await window.potato.savePage();
        if (res?.success) showToast('Page saved ✓');
    });

    document.getElementById('settings-incognito-btn')?.addEventListener('click', () => {
        window.potato.newIncognitoWindow();
    });
    document.getElementById('settings-devtools-btn')?.addEventListener('click', () => {
        window.potato.openDevTools();
    });
    document.getElementById('pref-vertical-tabs')?.addEventListener('change', (e) => {
        applyVerticalTabsUI(e.target.checked);
        window.potato.updatePrivacySetting('verticalTabs', e.target.checked);
    });

    async function renderExtensionsList() {
        const listEl = document.getElementById('extensions-list');
        if (!listEl) return;
        const data = await window.potato.getExtensions();
        const loaded = data?.loaded || [];
        listEl.innerHTML = '';
        if (loaded.length === 0) {
            listEl.innerHTML = '<div class="empty-inline">No unpacked extensions loaded.</div>';
            return;
        }
        loaded.forEach((ext) => {
            const row = document.createElement('div');
            row.className = 'domain-row';
            const nameSpan = document.createElement('span');
            nameSpan.className = 'domain-name';
            nameSpan.textContent = `${ext.name} (${ext.version})`;
            row.appendChild(nameSpan);
            const rm = document.createElement('button');
            rm.className = 'ghost-xs-btn danger';
            rm.textContent = 'Remove';
            rm.onclick = async () => {
                await window.potato.removeExtension(ext.id, ext.path);
                renderExtensionsList();
            };
            row.appendChild(rm);
            listEl.appendChild(row);
        });
    }

    document.getElementById('settings-load-ext-btn')?.addEventListener('click', async () => {
        const res = await window.potato.loadUnpackedExtension();
        if (res?.success) {
            showToast(`Loaded extension: ${res.name}`);
            renderExtensionsList();
        } else if (res?.error) {
            showToast(`Extension error: ${res.error}`);
        }
    });

    document.getElementById('settings-default-browser-btn')?.addEventListener('click', async () => {
        const res = await window.potato.registerDefaultBrowser();
        if (res?.success) showToast('Opened Windows Default Apps settings');
    });

    document.getElementById('settings-clear-data-btn')?.addEventListener('click', async () => {
        await window.potato.setModalOpen(true);
        document.getElementById('clear-data-overlay')?.classList.remove('hidden');
    });

    document.getElementById('clear-data-close')?.addEventListener('click', async () => {
        document.getElementById('clear-data-overlay')?.classList.add('hidden');
        await window.potato.setModalOpen(false);
    });

    document.getElementById('clear-data-confirm')?.addEventListener('click', async () => {
        const opts = {
            range: document.getElementById('clear-data-range')?.value || 'all',
            history: Boolean(document.getElementById('cd-history')?.checked),
            cookies: Boolean(document.getElementById('cd-cookies')?.checked),
            cache: Boolean(document.getElementById('cd-cache')?.checked),
            storage: Boolean(document.getElementById('cd-storage')?.checked)
        };
        await window.potato.clearBrowsingDataGranular(opts);
        document.getElementById('clear-data-overlay')?.classList.add('hidden');
        await window.potato.setModalOpen(false);
        loadAndRenderHistory();
        showToast('Selected browsing data cleared ✓');
    });

    // Live AI Agent Guardrail Banner + Automation Settings & Workflows
    const agentBanner = document.getElementById('agent-banner');
    const agentBannerStatus = document.getElementById('agent-banner-status');
    const agentPauseBtn = document.getElementById('agent-pause-btn');
    window.potatoAgentControl = {
        setRunning: (active, statusText = 'TESS is automating this tab…') => {
            if (agentBannerStatus) agentBannerStatus.textContent = statusText;
            agentBanner?.classList.toggle('hidden', !active);
            window.potato.setAgentBanner(Boolean(active));
            if (!active && agentPauseBtn) agentPauseBtn.textContent = 'Pause';
        }
    };
    agentPauseBtn?.addEventListener('click', () => {
        window.__potatoAgentPaused = !window.__potatoAgentPaused;
        agentPauseBtn.textContent = window.__potatoAgentPaused ? 'Resume' : 'Pause';
        if (agentBannerStatus) {
            agentBannerStatus.textContent = window.__potatoAgentPaused ? 'Paused by user' : 'Resumed…';
        }
    });
    document.getElementById('agent-stop-btn')?.addEventListener('click', () => {
        window.__potatoAgentPaused = false;
        window.__potatoAgentAbort?.();
        window.potatoAgentControl.setRunning(false);
        showToast('Took over control from TESS Agent');
    });

    async function renderWorkflowsList() {
        const listEl = document.getElementById('workflows-list');
        if (!listEl) return;
        const wfs = await window.potato.getWorkflows();
        listEl.innerHTML = '';
        if (!wfs || wfs.length === 0) {
            listEl.innerHTML = '<div class="empty-inline">No saved workflows yet. Run a Visual Agent task to save one.</div>';
            return;
        }
        wfs.forEach((wf) => {
            const row = document.createElement('div');
            row.className = 'domain-row';
            const lbl = document.createElement('span');
            lbl.className = 'domain-name';
            lbl.textContent = wf.name;
            const btns = document.createElement('div');
            btns.style.cssText = 'display:flex;gap:4px;';
            const runBtn = document.createElement('button');
            runBtn.className = 'ghost-xs-btn';
            runBtn.textContent = 'Run';
            runBtn.onclick = () => {
                openSidePanel('ai');
                if (window.tessAI) window.tessAI.ask(`@agent ${wf.goal}`);
            };
            const delBtn = document.createElement('button');
            delBtn.className = 'ghost-xs-btn danger';
            delBtn.textContent = '×';
            delBtn.onclick = async () => {
                await window.potato.deleteWorkflow(wf.id);
                renderWorkflowsList();
            };
            btns.append(runBtn, delBtn);
            row.append(lbl, btns);
            listEl.appendChild(row);
        });
    }
    window.renderWorkflowsList = renderWorkflowsList;

    document.getElementById('pref-cdp')?.addEventListener('change', (e) => {
        window.potato.updatePrivacySetting('enableCdp', e.target.checked);
        showToast(e.target.checked ? 'CDP :9222 enabled (restart browser to bind)' : 'CDP disabled');
    });
    window.potato.getAgentConfig?.().then((cfg) => {
        const cdpEl = document.getElementById('pref-cdp');
        if (cdpEl && cfg) cdpEl.checked = Boolean(cfg.enableCdp);
    }).catch(() => {});

    document.getElementById('settings-copy-agent-token')?.addEventListener('click', async () => {
        const cfg = await window.potato.getAgentConfig();
        if (cfg?.token) {
            await navigator.clipboard.writeText(cfg.token);
            showToast('Agent API Bearer token copied ✓');
        }
    });

    document.getElementById('settings-extract-json-btn')?.addEventListener('click', async () => {
        const data = await window.potato.extractStructuredData();
        if (data) {
            await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
            showToast(`Copied structured JSON (${data.headings?.length || 0} headings, ${data.tables?.length || 0} tables) ✓`);
        } else {
            showToast('Nothing to extract on this page');
        }
    });

    renderWorkflowsList();

    // In-App Washi Permission Bar
    let activePermRequestId = null;
    const permissionBar = document.getElementById('permission-bar');
    window.potato.onPermissionPrompt?.((req) => {
        if (!req || !permissionBar) return;
        activePermRequestId = req.requestId;
        document.getElementById('perm-bar-domain').textContent = req.domain || 'This site';
        document.getElementById('perm-bar-type').textContent = req.permission || 'permission';
        permissionBar.classList.remove('hidden');
    });
    document.getElementById('perm-bar-allow')?.addEventListener('click', () => {
        if (!activePermRequestId) return;
        window.potato.resolvePermissionPrompt(activePermRequestId, true);
        activePermRequestId = null;
        permissionBar?.classList.add('hidden');
    });
    document.getElementById('perm-bar-block')?.addEventListener('click', () => {
        if (!activePermRequestId) return;
        window.potato.resolvePermissionPrompt(activePermRequestId, false);
        activePermRequestId = null;
        permissionBar?.classList.add('hidden');
    });

    // Site Info & Permissions Modal
    document.getElementById('security-indicator')?.addEventListener('click', async () => {
        const info = await window.potato.getSiteInfo();
        const overlay = document.getElementById('site-info-overlay');
        if (!overlay) return;
        document.getElementById('site-info-domain').textContent = info.domain || 'Internal Page';
        document.getElementById('site-info-status').textContent = info.isSecure
            ? `Secure connection · ${info.cookieCount || 0} cookies`
            : `Not secure · ${info.cookieCount || 0} cookies`;
        const permsEl = document.getElementById('site-info-perms');
        permsEl.innerHTML = '';
        if (info.domain) {
            const washiRow = document.createElement('div');
            washiRow.className = 'perm-row';
            const washiLbl = document.createElement('span');
            washiLbl.textContent = 'Washi Reading Skin';
            const washiBtn = document.createElement('button');
            washiBtn.className = 'ghost-xs-btn';
            washiBtn.textContent = info.washiSkinEnabled ? 'Enabled (Turn Off)' : 'Apply Washi Skin';
            washiBtn.onclick = async () => {
                const next = await window.potato.toggleSiteWashiSkin(info.domain);
                washiBtn.textContent = next ? 'Enabled (Turn Off)' : 'Apply Washi Skin';
                showToast(next ? `Washi Skin applied to ${info.domain}` : `Washi Skin removed from ${info.domain}`);
            };
            washiRow.append(washiLbl, washiBtn);
            permsEl.appendChild(washiRow);

            ['media', 'geolocation', 'notifications', 'clipboard'].forEach((perm) => {
                const row = document.createElement('div');
                row.className = 'perm-row';
                row.innerHTML = `<span style="text-transform:capitalize;">${perm}</span>`;
                const sel = document.createElement('select');
                sel.className = 'compact-select';
                ['ask', 'allow', 'block'].forEach((val) => {
                    const opt = document.createElement('option');
                    opt.value = val;
                    opt.textContent = val[0].toUpperCase() + val.slice(1);
                    if ((info.permissions?.[perm] || 'ask') === val) opt.selected = true;
                    sel.appendChild(opt);
                });
                sel.onchange = () => window.potato.setSitePermission(info.domain, perm, sel.value);
                row.appendChild(sel);
                permsEl.appendChild(row);
            });
        } else {
            permsEl.innerHTML = '<div class="empty-inline">Permissions apply to http/https sites.</div>';
        }
        await window.potato.setModalOpen(true);
        overlay.classList.remove('hidden');
    });

    document.getElementById('site-info-close')?.addEventListener('click', async () => {
        document.getElementById('site-info-overlay')?.classList.add('hidden');
        await window.potato.setModalOpen(false);
    });

    document.getElementById('site-info-clear-btn')?.addEventListener('click', async () => {
        const ok = await window.potato.clearSiteData();
        document.getElementById('site-info-overlay')?.classList.add('hidden');
        await window.potato.setModalOpen(false);
        if (ok) showToast('Site cookies & storage cleared ✓');
    });

    // Reader Mode & Page Translate
    document.getElementById('reader-mode-btn')?.addEventListener('click', async () => {
        const active = await window.potato.toggleReaderMode();
        showToast(active ? 'Reader Mode enabled' : 'Reader Mode closed');
    });

    document.getElementById('translate-btn')?.addEventListener('click', async () => {
        const ok = await window.potato.translateActivePage('en');
        if (ok) showToast('Translating page to English…');
    });

    // Media & Picture-in-Picture Hub
    document.getElementById('media-hub-btn')?.addEventListener('click', async () => {
        const listEl = document.getElementById('media-hub-list');
        const mediaTabs = await window.potato.getMediaTabs();
        listEl.innerHTML = '';
        if (!mediaTabs || mediaTabs.length === 0) {
            listEl.innerHTML = '<div class="empty-inline">No open tabs.</div>';
        } else {
            mediaTabs.forEach((t) => {
                const row = document.createElement('div');
                row.className = 'perm-row';
                const labelSpan = document.createElement('span');
                labelSpan.className = 'domain-name';
                labelSpan.style.flex = '1';
                labelSpan.textContent = `${t.isAudioPlaying ? '🔊 ' : ''}${t.title || t.url}`;
                row.appendChild(labelSpan);
                const btns = document.createElement('div');
                btns.style.cssText = 'display:flex;gap:4px;';
                const pp = document.createElement('button');
                pp.className = 'ghost-xs-btn';
                pp.textContent = 'Play/Pause';
                pp.onclick = () => window.potato.mediaControl(t.id, 'playpause');
                const mute = document.createElement('button');
                mute.className = 'ghost-xs-btn';
                mute.textContent = t.isMuted ? 'Unmute' : 'Mute';
                mute.onclick = () => window.potato.mediaControl(t.id, 'mute');
                const pip = document.createElement('button');
                pip.className = 'ghost-xs-btn';
                pip.textContent = 'PiP';
                pip.onclick = () => window.potato.mediaControl(t.id, 'pip');
                btns.append(pp, mute, pip);
                row.appendChild(btns);
                listEl.appendChild(row);
            });
        }
        await window.potato.setModalOpen(true);
        document.getElementById('media-hub-overlay')?.classList.remove('hidden');
    });

    document.getElementById('media-hub-close')?.addEventListener('click', async () => {
        document.getElementById('media-hub-overlay')?.classList.add('hidden');
        await window.potato.setModalOpen(false);
    });

    // Browser Profiles Modal
    async function renderProfilesModal() {
        const listEl = document.getElementById('profiles-list');
        if (!listEl) return;
        const st = await window.potato.getProfiles();
        listEl.innerHTML = '';
        (st?.profiles || []).forEach((p) => {
            const row = document.createElement('div');
            row.className = 'perm-row';
            const left = document.createElement('span');
            left.style.cssText = 'display:flex;align-items:center;gap:8px;';
            const dot = document.createElement('i');
            dot.style.cssText = 'width:10px;height:10px;border-radius:50%;display:inline-block;';
            dot.style.background = p.color || '#2563eb';
            const strong = document.createElement('strong');
            strong.textContent = p.name;
            left.append(dot, strong);
            row.appendChild(left);
            const openBtn = document.createElement('button');
            openBtn.className = 'ghost-xs-btn';
            openBtn.textContent = p.id === st.activeProfileId ? 'Active (Open Window)' : 'Open Window';
            openBtn.onclick = async () => {
                document.getElementById('profiles-overlay')?.classList.add('hidden');
                await window.potato.setModalOpen(false);
                await window.potato.switchProfile(p.id);
            };
            row.appendChild(openBtn);
            listEl.appendChild(row);
        });
    }

    document.getElementById('profile-btn')?.addEventListener('click', async () => {
        await renderProfilesModal();
        await window.potato.setModalOpen(true);
        document.getElementById('profiles-overlay')?.classList.remove('hidden');
    });

    document.getElementById('profiles-close')?.addEventListener('click', async () => {
        document.getElementById('profiles-overlay')?.classList.add('hidden');
        await window.potato.setModalOpen(false);
    });

    document.getElementById('new-profile-btn')?.addEventListener('click', async () => {
        const inp = document.getElementById('new-profile-name');
        const name = (inp?.value || '').trim();
        if (!name) return;
        await window.potato.createProfile(name, '#2563eb');
        if (inp) inp.value = '';
        renderProfilesModal();
    });

    // Bookmarks HTML Import / Export
    document.getElementById('bm-import-btn')?.addEventListener('click', async () => {
        const res = await window.potato.importBookmarksHtml();
        if (res?.success) {
            bookmarks = res.bookmarks || bookmarks;
            renderBookmarksList();
            renderBookmarksBar();
            showToast(`Imported ${res.added || 0} bookmarks ✓`);
        }
    });

    document.getElementById('bm-export-btn')?.addEventListener('click', async () => {
        const res = await window.potato.exportBookmarksHtml();
        if (res?.success) showToast('Bookmarks exported as HTML ✓');
    });

    // Vault Passwords / Addresses Subtabs & Address Autofill
    document.getElementById('vault-tab-passwords')?.addEventListener('click', () => {
        document.getElementById('vault-tab-passwords')?.classList.add('active');
        document.getElementById('vault-tab-addresses')?.classList.remove('active');
        document.getElementById('passwords-pane')?.classList.remove('hidden');
        document.getElementById('addresses-pane')?.classList.add('hidden');
    });

    async function renderAddressProfiles() {
        const listEl = document.getElementById('addresses-list');
        if (!listEl) return;
        const list = await window.potato.getAddressProfiles();
        listEl.innerHTML = '';
        if (!list || list.length === 0) {
            listEl.innerHTML = '<div class="empty-state">No saved address profiles yet.</div>';
            return;
        }
        list.forEach((p) => {
            const card = document.createElement('div');
            card.className = 'list-card';
            const body = document.createElement('div');
            body.className = 'list-card-body';
            const titleEl = document.createElement('div');
            titleEl.className = 'list-card-title';
            titleEl.textContent = p.fullName || p.label;
            const subEl = document.createElement('div');
            subEl.className = 'list-card-sub';
            subEl.textContent = [p.email, p.street, p.city, p.zip].filter(Boolean).join(' · ');
            body.append(titleEl, subEl);
            card.appendChild(body);
            const fillBtn = document.createElement('button');
            fillBtn.className = 'ghost-xs-btn';
            fillBtn.textContent = 'Fill';
            fillBtn.onclick = async () => {
                const ok = await window.potato.autofillAddressActiveTab(p.id);
                showToast(ok ? 'Address autofilled ✓' : 'No matching form fields found');
            };
            const delBtn = document.createElement('button');
            delBtn.className = 'ghost-xs-btn danger';
            delBtn.textContent = '×';
            delBtn.onclick = async () => {
                await window.potato.deleteAddressProfile(p.id);
                renderAddressProfiles();
            };
            card.append(fillBtn, delBtn);
            listEl.appendChild(card);
        });
    }

    document.getElementById('vault-tab-addresses')?.addEventListener('click', () => {
        document.getElementById('vault-tab-addresses')?.classList.add('active');
        document.getElementById('vault-tab-passwords')?.classList.remove('active');
        document.getElementById('addresses-pane')?.classList.remove('hidden');
        document.getElementById('passwords-pane')?.classList.add('hidden');
        renderAddressProfiles();
    });

    document.getElementById('addr-toggle-add-btn')?.addEventListener('click', () => {
        document.getElementById('addr-add-form')?.classList.toggle('hidden');
    });
    document.getElementById('addr-cancel-btn')?.addEventListener('click', () => {
        document.getElementById('addr-add-form')?.classList.add('hidden');
    });
    document.getElementById('addr-save-btn')?.addEventListener('click', async () => {
        const profile = {
            fullName: document.getElementById('addr-name')?.value || '',
            email: document.getElementById('addr-email')?.value || '',
            phone: document.getElementById('addr-phone')?.value || '',
            street: document.getElementById('addr-street')?.value || '',
            city: document.getElementById('addr-city')?.value || '',
            state: document.getElementById('addr-state')?.value || '',
            zip: document.getElementById('addr-zip')?.value || '',
            country: document.getElementById('addr-country')?.value || ''
        };
        if (!profile.fullName && !profile.email && !profile.street) return;
        await window.potato.saveAddressProfile(profile);
        document.getElementById('addr-add-form')?.classList.add('hidden');
        renderAddressProfiles();
        showToast('Address profile saved ✓');
    });

    renderExtensionsList();

    // =========================================================================
    // History, Bookmarks & Downloads Lists
    // =========================================================================
    async function loadAndRenderHistory(query = '') {
        const listEl = document.getElementById('history-list');
        if (!listEl) return;
        const items = query
            ? await window.potato.searchHistory(query)
            : await window.potato.getHistory(120);
        listEl.innerHTML = '';
        if (!items || items.length === 0) {
            listEl.innerHTML = '<div class="empty-state">No browsing history found.</div>';
            return;
        }
        items.forEach((h) => {
            const row = document.createElement('div');
            row.className = 'list-card';
            row.innerHTML = `
                <img class="tab-favicon" src="${h.favicon || FALLBACK_FAVICON}" alt="">
                <div class="list-card-body">
                    <div class="list-card-title"></div>
                    <div class="list-card-sub"></div>
                </div>
            `;
            row.querySelector('.list-card-title').textContent = h.title || h.url;
            row.querySelector('.list-card-sub').textContent = h.url;
            const img = row.querySelector('img');
            img.onerror = () => { img.onerror = null; img.src = FALLBACK_FAVICON; };
            row.addEventListener('click', () => window.potato.navigate(h.url));
            listEl.appendChild(row);
        });
    }

    document.getElementById('history-search')?.addEventListener('input', (e) => {
        loadAndRenderHistory(e.target.value.trim());
    });
    document.getElementById('clear-history-btn')?.addEventListener('click', async () => {
        await window.potato.clearHistory();
        loadAndRenderHistory();
    });

    function renderBookmarksList(filter = '') {
        const listEl = document.getElementById('bookmarks-list');
        if (!listEl) return;
        const q = filter.toLowerCase();
        const filtered = bookmarks.filter(
            (b) => !q || (b.title || '').toLowerCase().includes(q) || (b.url || '').toLowerCase().includes(q)
        );
        listEl.innerHTML = '';
        if (filtered.length === 0) {
            listEl.innerHTML = '<div class="empty-state">No saved bookmarks yet. Click the star in the Omnibar to save pages.</div>';
            return;
        }
        filtered.forEach((b) => {
            const row = document.createElement('div');
            row.className = 'list-card';
            row.innerHTML = `
                <img class="tab-favicon" src="${b.favicon || FALLBACK_FAVICON}" alt="">
                <div class="list-card-body">
                    <div class="list-card-title"></div>
                    <div class="list-card-sub"></div>
                </div>
                <button class="ghost-xs-btn danger" title="Remove">×</button>
            `;
            row.querySelector('.list-card-title').textContent = b.title || b.url;
            row.querySelector('.list-card-sub').textContent = b.url;
            const img = row.querySelector('img');
            img.onerror = () => { img.onerror = null; img.src = FALLBACK_FAVICON; };
            row.addEventListener('click', () => window.potato.navigate(b.url));
            row.querySelector('button').addEventListener('click', async (e) => {
                e.stopPropagation();
                bookmarks = await window.potato.toggleBookmark({ url: b.url });
                renderBookmarksList(filter);
                syncActiveTabToolbar();
            });
            listEl.appendChild(row);
        });
    }

    function renderBookmarksBar() {
        if (!bookmarksBarItems) return;
        bookmarksBarItems.innerHTML = '';
        if (bookmarks.length === 0) {
            const hint = document.createElement('span');
            hint.style.cssText = 'font-size:11px;color:var(--text-muted);padding:0 6px;';
            hint.textContent = 'Bookmarks Bar — Click ★ in the Omnibar to pin favorite sites here';
            bookmarksBarItems.appendChild(hint);
            return;
        }
        bookmarks.slice(0, 20).forEach((b) => {
            const btn = document.createElement('button');
            btn.className = 'bm-bar-item';
            btn.title = b.url;
            btn.innerHTML = `<img class="tab-favicon" src="${b.favicon || FALLBACK_FAVICON}" alt=""><span></span>`;
            btn.querySelector('span').textContent = b.title || b.url;
            const img = btn.querySelector('img');
            img.onerror = () => { img.onerror = null; img.src = FALLBACK_FAVICON; };
            btn.addEventListener('click', () => window.potato.navigate(b.url));
            bookmarksBarItems.appendChild(btn);
        });
    }

    document.getElementById('bookmarks-search')?.addEventListener('input', (e) => {
        renderBookmarksList(e.target.value.trim());
    });

    window.potato.getBookmarks().then((b) => {
        bookmarks = Array.isArray(b) ? b : [];
        syncActiveTabToolbar();
        if (showBookmarksBar) renderBookmarksBar();
    }).catch(() => {});

    window.potato.onBookmarksUpdated((b) => {
        bookmarks = Array.isArray(b) ? b : [];
        syncActiveTabToolbar();
        if (showBookmarksBar) renderBookmarksBar();
        if (currentPanel === 'bookmarks') renderBookmarksList();
    });

    // Reading List (Read Later)
    const libTabBookmarks = document.getElementById('lib-tab-bookmarks');
    const libTabReading = document.getElementById('lib-tab-reading');
    const bookmarksPane = document.getElementById('bookmarks-pane');
    const readingPane = document.getElementById('reading-pane');

    libTabBookmarks?.addEventListener('click', () => {
        libTabBookmarks.classList.add('active');
        libTabReading?.classList.remove('active');
        bookmarksPane?.classList.remove('hidden');
        readingPane?.classList.add('hidden');
    });

    libTabReading?.addEventListener('click', async () => {
        libTabReading.classList.add('active');
        libTabBookmarks?.classList.remove('active');
        readingPane?.classList.remove('hidden');
        bookmarksPane?.classList.add('hidden');
        readingList = (await window.potato.getReadingList?.()) || [];
        renderReadingList();
    });

    function renderReadingList() {
        const listEl = document.getElementById('reading-list');
        if (!listEl) return;
        listEl.innerHTML = '';
        if (!readingList || readingList.length === 0) {
            listEl.innerHTML = '<div class="empty-state">Your Reading List is empty. Save articles to read later.</div>';
            return;
        }
        readingList.forEach((item) => {
            const card = document.createElement('div');
            card.className = 'list-card';
            card.style.opacity = item.read ? '0.6' : '1';
            card.innerHTML = `
                <img class="tab-favicon" src="${item.favicon || FALLBACK_FAVICON}" alt="">
                <div class="list-card-body">
                    <div class="list-card-title"></div>
                    <div class="list-card-sub"></div>
                </div>
                <button class="ghost-xs-btn rl-done-btn" title="Mark read/unread">${item.read ? 'Unread' : 'Done'}</button>
                <button class="ghost-xs-btn danger rl-del-btn" title="Remove">×</button>
            `;
            card.querySelector('.list-card-title').textContent = item.title || item.url;
            card.querySelector('.list-card-sub').textContent = item.url;
            const img = card.querySelector('img');
            img.onerror = () => { img.onerror = null; img.src = FALLBACK_FAVICON; };
            card.addEventListener('click', () => window.potato.navigate(item.url));
            card.querySelector('.rl-done-btn').addEventListener('click', async (e) => {
                e.stopPropagation();
                readingList = (await window.potato.toggleReadingListRead(item.id)) || [];
                renderReadingList();
            });
            card.querySelector('.rl-del-btn').addEventListener('click', async (e) => {
                e.stopPropagation();
                readingList = (await window.potato.removeFromReadingList(item.id)) || [];
                renderReadingList();
            });
            listEl.appendChild(card);
        });
    }

    document.getElementById('add-reading-current-btn')?.addEventListener('click', async () => {
        const active = tabs.find((t) => t.id === activeTabId);
        if (!active || !active.rawUrl || active.url === 'potato://newtab') return;
        readingList = (await window.potato.addToReadingList({
            url: active.rawUrl,
            title: active.title,
            favicon: active.favicon
        })) || [];
        renderReadingList();
        showToast('Saved to Reading List ✓');
    });

    window.potato.onReadingListUpdated?.((list) => {
        readingList = Array.isArray(list) ? list : [];
        renderReadingList();
    });

    // Persistent Downloads + Pause/Resume/Cancel
    function renderDownloadsList() {
        const listEl = document.getElementById('downloads-list');
        if (!listEl) return;
        const arr = Array.from(downloads.values()).reverse();
        if (arr.length === 0) {
            listEl.innerHTML = '<div class="empty-state">No downloads yet.</div>';
            return;
        }
        listEl.innerHTML = '';
        arr.forEach((dl) => {
            const pct = dl.totalBytes > 0 ? Math.round((dl.receivedBytes / dl.totalBytes) * 100) : 0;
            const card = document.createElement('div');
            card.className = 'dl-card';
            const isActive = dl.state === 'progressing' || dl.state === 'paused';

            card.innerHTML = `
                <div class="dl-top">
                    <span class="dl-name"></span>
                    <div class="dl-actions"></div>
                </div>
                <div class="dl-sub"></div>
            `;
            card.querySelector('.dl-name').textContent = dl.filename;
            const subEl = card.querySelector('.dl-sub');
            const actEl = card.querySelector('.dl-actions');

            if (dl.state === 'completed') {
                subEl.textContent = `Completed (${formatBytes(dl.totalBytes || 0)})`;
                const openBtn = document.createElement('button');
                openBtn.className = 'ghost-xs-btn';
                openBtn.textContent = 'Open';
                openBtn.addEventListener('click', () => window.potato.openDownloadedFile(dl.path));
                const dirBtn = document.createElement('button');
                dirBtn.className = 'ghost-xs-btn';
                dirBtn.textContent = 'Folder';
                dirBtn.addEventListener('click', () => window.potato.showDownloadedFile(dl.path));
                actEl.appendChild(openBtn);
                actEl.appendChild(dirBtn);
            } else if (isActive) {
                subEl.textContent = dl.state === 'paused' ? `Paused · ${pct}%` : `Downloading… ${pct}%`;
                const prBtn = document.createElement('button');
                prBtn.className = 'ghost-xs-btn';
                prBtn.textContent = dl.state === 'paused' ? 'Resume' : 'Pause';
                prBtn.addEventListener('click', () => {
                    window.potato.downloadControl(dl.id, dl.state === 'paused' ? 'resume' : 'pause');
                });
                const cBtn = document.createElement('button');
                cBtn.className = 'ghost-xs-btn danger';
                cBtn.textContent = 'Cancel';
                cBtn.addEventListener('click', () => window.potato.downloadControl(dl.id, 'cancel'));
                actEl.appendChild(prBtn);
                actEl.appendChild(cBtn);
            } else {
                subEl.textContent = dl.state || 'Cancelled';
            }
            listEl.appendChild(card);
        });
    }

    window.potato.getDownloads?.().then((saved) => {
        if (Array.isArray(saved)) {
            saved.slice().reverse().forEach((d) => downloads.set(d.id, d));
        }
    }).catch(() => {});

    document.getElementById('clear-downloads-btn')?.addEventListener('click', async () => {
        await window.potato.clearDownloads?.();
        for (const [id, dl] of Array.from(downloads.entries())) {
            if (dl.state !== 'progressing' && dl.state !== 'paused') downloads.delete(id);
        }
        renderDownloadsList();
    });

    window.potato.onDownloadStarted((d) => {
        downloads.set(d.id, { ...d, receivedBytes: 0, state: 'progressing' });
        downloadsDot.classList.remove('hidden');
        if (currentPanel === 'downloads') renderDownloadsList();
    });
    window.potato.onDownloadProgress((d) => {
        const prev = downloads.get(d.id) || d;
        downloads.set(d.id, { ...prev, ...d });
        if (currentPanel === 'downloads') renderDownloadsList();
    });
    window.potato.onDownloadComplete((d) => {
        const prev = downloads.get(d.id) || d;
        downloads.set(d.id, { ...prev, ...d });
        if (currentPanel === 'downloads') renderDownloadsList();
    });

    // =========================================================================
    // Find in Page Bar (Ctrl+F)
    // =========================================================================
    function openFindBar() {
        findOpen = true;
        findBar.classList.remove('hidden');
        window.potato.setFindBarState(true);
        findInput.focus();
        findInput.select();
    }

    function closeFindBar() {
        if (!findOpen) return;
        findOpen = false;
        findBar.classList.add('hidden');
        findCount.textContent = '0 / 0';
        window.potato.setFindBarState(false);
    }

    findInput?.addEventListener('input', () => {
        const val = findInput.value;
        if (val) window.potato.findInPage(val, { findNext: false });
        else {
            window.potato.stopFindInPage();
            findCount.textContent = '0 / 0';
        }
    });

    findInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            window.potato.findInPage(findInput.value, { forward: !e.shiftKey, findNext: true });
        } else if (e.key === 'Escape') {
            closeFindBar();
        }
    });

    document.getElementById('find-prev-btn')?.addEventListener('click', () => {
        if (findInput.value) window.potato.findInPage(findInput.value, { forward: false, findNext: true });
    });
    document.getElementById('find-next-btn')?.addEventListener('click', () => {
        if (findInput.value) window.potato.findInPage(findInput.value, { forward: true, findNext: true });
    });
    document.getElementById('find-close-btn')?.addEventListener('click', closeFindBar);

    window.potato.onFindResults((res) => {
        if (!res) return;
        findCount.textContent = `${res.matches > 0 ? res.activeMatchOrdinal : 0} / ${res.matches}`;
    });

    // =========================================================================
    // TESS Command Palette Modal (Ctrl+K) with Live Snapshot Backdrop
    // =========================================================================
    async function openCommandPalette() {
        if (paletteOpen) {
            closeCommandPalette();
            return;
        }
        paletteOpen = true;
        const res = await window.potato.setModalOpen(true);
        if (res?.snapshot) {
            webviewBackdrop.src = res.snapshot;
            webviewBackdrop.classList.remove('hidden');
        }
        paletteOverlay.classList.remove('hidden');
        paletteInput.value = '';
        paletteSelectedIdx = 0;
        await updatePaletteResults('');
        paletteInput.focus();
    }

    async function closeCommandPalette() {
        if (!paletteOpen) return;
        paletteOpen = false;
        paletteOverlay.classList.add('hidden');
        webviewBackdrop.classList.add('hidden');
        await window.potato.setModalOpen(false);
    }

    async function updatePaletteResults(query) {
        const q = query.trim();
        const lower = q.toLowerCase();
        const results = [];

        if (q) {
            results.push({
                icon: 'sparkles',
                title: `Ask TESS AI: "${q}"`,
                sub: 'Synthesize answer with active tab context',
                badge: 'TESS AI',
                run: () => {
                    openSidePanel('ai');
                    window.tessAI?.ask(q);
                }
            });
            results.push({
                icon: 'globe',
                title: `Open or Search Web: "${q}"`,
                sub: 'Navigate in active tab',
                badge: 'Navigate',
                run: () => window.potato.navigate(q)
            });
        }

        const builtInCommands = [
            {
                icon: 'file-text',
                title: 'Summarize Current Tab (@tab)',
                sub: 'Get a clean TL;DR and key takeaways with TESS',
                badge: 'TESS AI',
                run: () => {
                    openSidePanel('ai');
                    window.tessAI?.ask('Summarize this page clearly with key takeaways.');
                }
            },
            {
                icon: 'layers',
                title: `Compare All Open Tabs (${tabs.length})`,
                sub: 'Read between all open tabs and synthesize insights',
                badge: '@tabs',
                run: () => {
                    openSidePanel('ai');
                    window.tessAI?.enableAllTabsContext();
                    window.tessAI?.ask('Compare and synthesize all my open @tabs.');
                }
            },
            {
                icon: 'columns-2',
                title: 'Toggle Side-by-Side Split View',
                sub: 'View two tabs simultaneously',
                badge: 'Layout',
                run: () => window.potato.toggleSplitView()
            },
            {
                icon: 'shield-check',
                title: 'Open Potato Shields & Privacy Controls',
                sub: 'Inspect blocked trackers or toggle site protection',
                badge: 'Shields',
                run: () => openSidePanel('shields')
            },
            {
                icon: 'palette',
                title: 'Toggle Washi Paper / Washi Dark',
                sub: 'Switch between light and dark Washi Paper theme',
                badge: 'Palette',
                run: () => {
                    const cur = document.documentElement.getAttribute('data-theme') || 'paper';
                    const next = cur === 'paper' ? 'paper-dark' : 'paper';
                    applyTheme(next);
                    window.potato.updatePrivacySetting('theme', next);
                }
            },
            {
                icon: 'plus',
                title: 'Open New Tab',
                sub: 'Ctrl+T',
                badge: 'Tab',
                run: () => window.potato.newTab()
            },
            {
                icon: 'maximize-2',
                title: 'Toggle Zen Full-Canvas Mode',
                sub: 'Hide all chrome for distraction-free browsing (Ctrl+Shift+Z)',
                badge: 'Zen',
                run: async () => {
                    const r = await window.potato.toggleZenMode();
                    showToast(r?.zenMode ? 'Zen Mode ON (Ctrl+Shift+Z to exit)' : 'Zen Mode OFF');
                }
            },
            {
                icon: 'activity',
                title: 'Browser Task & Memory Manager',
                sub: 'Inspect tab RAM/CPU usage & sleep heavy tabs (Shift+Esc)',
                badge: 'Memory',
                run: () => window.potatoNextGen?.openTaskManager?.()
            },
            {
                icon: 'moon',
                title: 'Hibernate All Inactive Tabs',
                sub: 'Immediately free RAM from idle background tabs',
                badge: 'RAM',
                run: async () => {
                    const n = await window.potato.hibernateInactiveTabs();
                    showToast(`Hibernated ${n} inactive tab(s) ☾`);
                }
            },
            {
                icon: 'sparkles',
                title: 'Auto-Group Open Tabs by Topic',
                sub: 'Cluster tabs into color-coded groups (Dev, Docs, Media, Social)',
                badge: 'Organize',
                run: async () => {
                    const n = await window.potato.autoGroupTabs();
                    showToast(`Organized tabs into ${n} group(s) ✓`);
                }
            },
            {
                icon: 'wrench',
                title: 'Developer Swiss-Army Toolbox',
                sub: 'Page Inspector, JWT Decoder, JSON, Base64, SHA-256, Live Edit (Ctrl+Shift+E)',
                badge: 'DevTools',
                run: () => window.potatoNextGen?.openDevToolbox?.()
            },
            {
                icon: 'headphones',
                title: 'Focus Soundscapes & Pomodoro Studio',
                sub: 'Offline Brown Noise, Rain, 40Hz Gamma & 25m Timer',
                badge: 'Focus',
                run: () => window.potatoNextGen?.openFocusStudio?.()
            },
            {
                icon: 'notebook-pen',
                title: 'Open Notes, Web Clips & Page Watchlist',
                sub: 'Markdown scratchpad, highlights & price monitor (Ctrl+Shift+Y)',
                badge: 'Notes',
                run: () => { openSidePanel('notes'); window.potatoNextGen?.refreshNotes?.(); }
            },
            {
                icon: 'video',
                title: 'Summarize Active YouTube Video (Timestamps)',
                sub: 'Extract captions and summarize chapters with TESS',
                badge: 'YouTube',
                run: () => window.potatoNextGen?.summarizeYoutubeActiveTab?.()
            },
            {
                icon: 'volume-2',
                title: 'Read Active Page Aloud (TTS)',
                sub: 'Listen to the current article hands-free',
                badge: 'Audio',
                run: () => window.potatoNextGen?.readPageAloud?.()
            },
            {
                icon: 'history',
                title: 'Open Page in Time Machine (Wayback Archive)',
                sub: 'View historical archived snapshots of this URL',
                badge: 'Archive',
                run: () => window.potato.openWayback()
            },
            {
                icon: 'qr-code',
                title: 'Send Tab to Phone (QR Code)',
                sub: 'Generate a scannable QR code for the active URL',
                badge: 'Share',
                run: () => window.potatoNextGen?.openQrShare?.()
            }
        ];

        tabs.forEach((t) => {
            if (!lower || (t.title || '').toLowerCase().includes(lower) || (t.url || '').toLowerCase().includes(lower)) {
                results.push({
                    icon: 'AppWindow',
                    favicon: t.favicon,
                    title: t.title || 'New Tab',
                    sub: t.url,
                    badge: 'Switch Tab',
                    run: () => window.potato.switchTab(t.id)
                });
            }
        });

        builtInCommands.forEach((cmd) => {
            if (!lower || cmd.title.toLowerCase().includes(lower) || cmd.sub.toLowerCase().includes(lower)) {
                results.push(cmd);
            }
        });

        bookmarks.slice(0, 12).forEach((b) => {
            if (!lower || (b.title || '').toLowerCase().includes(lower) || (b.url || '').toLowerCase().includes(lower)) {
                results.push({
                    icon: 'star',
                    favicon: b.favicon,
                    title: b.title || b.url,
                    sub: b.url,
                    badge: 'Bookmark',
                    run: () => window.potato.navigate(b.url)
                });
            }
        });

        paletteItems = results.slice(0, 12);
        paletteSelectedIdx = Math.min(paletteSelectedIdx, Math.max(0, paletteItems.length - 1));
        renderPaletteDom();
    }

    function renderPaletteDom() {
        paletteResults.innerHTML = '';
        paletteItems.forEach((item, idx) => {
            const row = document.createElement('div');
            row.className = `palette-item${idx === paletteSelectedIdx ? ' selected' : ''}`;
            const leadHtml = item.favicon
                ? `<img class="tab-favicon" src="${item.favicon}" alt="">`
                : `<i data-lucide="${item.icon === 'AppWindow' ? 'layout' : item.icon}"></i>`;
            row.innerHTML = `
                ${leadHtml}
                <div class="palette-item-main">
                    <div class="palette-item-title"></div>
                    <div class="palette-item-sub"></div>
                </div>
                <span class="palette-badge"></span>
            `;
            row.querySelector('.palette-item-title').textContent = item.title;
            row.querySelector('.palette-item-sub').textContent = item.sub;
            row.querySelector('.palette-badge').textContent = item.badge;
            const img = row.querySelector('img');
            if (img) img.onerror = () => { img.onerror = null; img.src = FALLBACK_FAVICON; };

            row.addEventListener('mouseenter', () => {
                paletteSelectedIdx = idx;
                Array.from(paletteResults.children).forEach((c, i) => c.classList.toggle('selected', i === idx));
            });

            row.addEventListener('click', async () => {
                await closeCommandPalette();
                item.run();
            });

            paletteResults.appendChild(row);
        });
            refreshIcons();
    }

    paletteBtn?.addEventListener('click', openCommandPalette);
    paletteOverlay?.addEventListener('mousedown', (e) => {
        if (e.target === paletteOverlay) closeCommandPalette();
    });

    paletteInput?.addEventListener('input', () => {
        paletteSelectedIdx = 0;
        updatePaletteResults(paletteInput.value);
    });

    paletteInput?.addEventListener('keydown', async (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            await closeCommandPalette();
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (paletteItems.length > 0) {
                paletteSelectedIdx = (paletteSelectedIdx + 1) % paletteItems.length;
                renderPaletteDom();
            }
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (paletteItems.length > 0) {
                paletteSelectedIdx = (paletteSelectedIdx - 1 + paletteItems.length) % paletteItems.length;
                renderPaletteDom();
            }
        } else if (e.key === 'Enter') {
            e.preventDefault();
            const chosen = paletteItems[paletteSelectedIdx];
            await closeCommandPalette();
            if (chosen) chosen.run();
        }
    });

    // =========================================================================
    // TESS Triggers from New Tab & Webpage Selection Pill
    // =========================================================================
    window.potato.onTriggerTess((payload) => {
        openSidePanel('ai');
        const query = typeof payload === 'string' ? payload : payload?.query;
        if (query && window.tessAI) {
            window.tessAI.ask(query);
        }
    });

    window.potato.onSelectionAction((data) => {
        if (!data?.text) return;
        openSidePanel('ai');
        if (!window.tessAI) return;
        window.tessAI.attachSelection(data.text);
        if (data.action === 'summarize') {
            window.tessAI.ask('Summarize the selected passage concisely.');
        } else if (data.action === 'explain') {
            window.tessAI.ask('Explain the selected passage clearly in plain terms.');
        } else {
            document.getElementById('tess-input')?.focus();
        }
    });

    // =========================================================================
    // Global Keyboard Shortcuts (Chrome & Edge Parity)
    // =========================================================================
    window.addEventListener('keydown', async (e) => {
        const mod = e.ctrlKey || e.metaKey;
        const key = e.key.toLowerCase();

        if (mod && key === 'k') {
            e.preventDefault();
            openCommandPalette();
        } else if ((mod && key === 'l') || (e.altKey && key === 'd') || e.key === 'F6') {
            e.preventDefault();
            urlInput.focus();
            urlInput.select();
        } else if (mod && e.shiftKey && key === 'i') {
            e.preventDefault();
            window.potato.openDevTools();
        } else if (mod && !e.shiftKey && key === 'i') {
            e.preventDefault();
            toggleSidePanel('ai');
        } else if (mod && e.shiftKey && key === 'o') {
            e.preventDefault();
            toggleSidePanel('bookmarks');
        } else if (mod && e.shiftKey && key === 'delete') {
            e.preventDefault();
            document.getElementById('settings-clear-data-btn')?.click();
        } else if (mod && !e.shiftKey && key === 'u') {
            e.preventDefault();
            const active = tabs.find((t) => t.id === activeTabId);
            if (active?.rawUrl && !active.rawUrl.startsWith('view-source:')) {
                window.potato.newTab('view-source:' + active.rawUrl);
            }
        } else if (mod && !e.shiftKey && key === 'm') {
            e.preventDefault();
            if (activeTabId) window.potato.toggleMute(activeTabId);
        } else if (e.altKey && e.key === 'Home') {
            e.preventDefault();
            window.potato.navigate('potato://newtab');
        } else if (mod && e.shiftKey && key === 't') {
            e.preventDefault();
            window.potato.reopenClosedTab();
        } else if (mod && e.shiftKey && key === 'b') {
            e.preventDefault();
            const next = !showBookmarksBar;
            applyBookmarksBarUI(next);
            window.potato.updatePrivacySetting('showBookmarksBar', next);
        } else if (mod && e.shiftKey && key === 's') {
            e.preventDefault();
            const res = await window.potato.captureScreenshot();
            if (res?.success) showToast('Captured to Clipboard & Pictures ✓');
        } else if (mod && e.shiftKey && key === 'n') {
            e.preventDefault();
            window.potato.newIncognitoWindow();
        } else if (mod && key === 't') {
            e.preventDefault();
            window.potato.newTab();
        } else if ((mod && !e.shiftKey && key === 'w') || (mod && e.key === 'F4')) {
            e.preventDefault();
            if (activeTabId) window.potato.closeTab(activeTabId);
        } else if (mod && e.shiftKey && key === 'w') {
            e.preventDefault();
            window.potato.close();
        } else if (mod && (e.key === 'Tab' || e.key === 'PageDown' || e.key === 'PageUp')) {
            e.preventDefault();
            if (tabs.length > 1) {
                const curIdx = tabs.findIndex((t) => t.id === activeTabId);
                const goPrev = e.key === 'PageUp' || (e.key === 'Tab' && e.shiftKey);
                const nextIdx = goPrev
                    ? (curIdx - 1 + tabs.length) % tabs.length
                    : (curIdx + 1) % tabs.length;
                if (tabs[nextIdx]) window.potato.switchTab(tabs[nextIdx].id);
            }
        } else if (mod && /^[1-9]$/.test(key)) {
            e.preventDefault();
            const num = Number(key);
            const target = num === 9 ? tabs[tabs.length - 1] : tabs[num - 1];
            if (target) window.potato.switchTab(target.id);
        } else if (mod && (key === '=' || key === '+')) {
            e.preventDefault();
            window.potato.setZoom('in');
        } else if (mod && key === '-') {
            e.preventDefault();
            window.potato.setZoom('out');
        } else if (mod && key === '0') {
            e.preventDefault();
            window.potato.setZoom('reset');
        } else if (mod && key === 'o') {
            e.preventDefault();
            window.potato.openFileDialog();
        } else if (mod && key === 'p') {
            e.preventDefault();
            window.potato.printPage();
        } else if (mod && key === 's') {
            e.preventDefault();
            const res = await window.potato.savePage();
            if (res?.success) showToast('Page saved ✓');
        } else if (mod && key === 'f') {
            e.preventDefault();
            openFindBar();
        } else if ((mod && key === 'g') || e.key === 'F3') {
            e.preventDefault();
            if (!findOpen) openFindBar();
            else if (findInput.value) window.potato.findInPage(findInput.value, { forward: !e.shiftKey, findNext: true });
        } else if (mod && key === 'r' || e.key === 'F5') {
            e.preventDefault();
            window.potato.reload();
        } else if (e.altKey && e.key === 'ArrowLeft') {
            e.preventDefault();
            window.potato.goBack();
        } else if (e.altKey && e.key === 'ArrowRight') {
            e.preventDefault();
            window.potato.goForward();
        } else if (mod && key === 'd') {
            e.preventDefault();
            bookmarkBtn?.click();
        } else if (mod && key === 'h') {
            e.preventDefault();
            toggleSidePanel('history');
        } else if (mod && key === 'j') {
            e.preventDefault();
            toggleSidePanel('downloads');
        } else if (e.key === 'F11') {
            e.preventDefault();
            window.potato.toggleFullscreen();
        } else if (e.key === 'F12') {
            e.preventDefault();
            window.potato.openDevTools();
        } else if (e.shiftKey && e.key === 'Escape') {
            e.preventDefault();
            window.potatoNextGen?.openTaskManager?.();
        } else if (mod && e.shiftKey && key === 'z') {
            e.preventDefault();
            window.potato.toggleZenMode();
        } else if (mod && e.shiftKey && key === 'e') {
            e.preventDefault();
            window.potatoNextGen?.openDevToolbox?.();
        } else if (mod && e.shiftKey && key === 'y') {
            e.preventDefault();
            toggleSidePanel('notes');
            window.potatoNextGen?.refreshNotes?.();
        } else if (e.key === 'Escape') {
            if (paletteOpen) closeCommandPalette();
            else if (findOpen) closeFindBar();
            else {
                for (const mid of ['site-info-overlay', 'clear-data-overlay', 'media-hub-overlay', 'profiles-overlay', 'live-audio-overlay', 'spaces-overlay', 'focus-studio-overlay', 'devtools-hub-overlay', 'task-manager-overlay', 'qr-share-overlay']) {
                    const el = document.getElementById(mid);
                    if (el && !el.classList.contains('hidden')) {
                        el.classList.add('hidden');
                        window.potato.setModalOpen(false);
                    }
                }
            }
        }
    });

    // Drag & drop local files (PDF, video, audio, images, HTML, etc.) onto the shell
    document.addEventListener('dragover', (e) => {
        if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
            e.preventDefault();
        }
    });
    document.addEventListener('drop', (e) => {
        const files = e.dataTransfer?.files;
        if (!files || files.length === 0) return;
        e.preventDefault();
        for (const f of files) {
            if (f.path) window.potato.openLocalFile(f.path);
        }
    });

    window.potato.onShortcutRelay?.(async ({ key, shift }) => {
        if (key === 'k') openCommandPalette();
        else if (key === 'l') { urlInput.focus(); urlInput.select(); }
        else if (key === 'i') toggleSidePanel('ai');
        else if (key === 'f') openFindBar();
        else if (key === 'd') bookmarkBtn?.click();
        else if (key === 'h') toggleSidePanel('history');
        else if (key === 'j') toggleSidePanel('downloads');
        else if (key === 'g') {
            if (!findOpen) openFindBar();
            else if (findInput.value) window.potato.findInPage(findInput.value, { forward: !shift, findNext: true });
        } else if (shift && key === 'o') toggleSidePanel('bookmarks');
        else if (shift && key === 'delete') document.getElementById('settings-clear-data-btn')?.click();
        else if (shift && key === 'b') {
            const next = !showBookmarksBar;
            applyBookmarksBarUI(next);
            window.potato.updatePrivacySetting('showBookmarksBar', next);
        } else if (shift && key === 's') {
            const res = await window.potato.captureScreenshot();
            if (res?.success) showToast('Captured to Clipboard & Pictures ✓');
        } else if (shift && key === 'n') {
            window.potato.newIncognitoWindow();
        } else if (shift && key === 'z') {
            const r = await window.potato.toggleZenMode();
            showToast(r?.zenMode ? 'Zen Mode ON (Ctrl+Shift+Z to exit)' : 'Zen Mode OFF');
        } else if (shift && key === 'e') {
            window.potatoNextGen?.openDevToolbox?.();
        } else if (shift && key === 'y') {
            toggleSidePanel('notes');
            window.potatoNextGen?.refreshNotes?.();
        } else if (shift && key === 'escape') {
            window.potatoNextGen?.openTaskManager?.();
        }
    });

    window.potatoShell = {
        openSidePanel,
        showToast,
        getActiveTab: () => tabs.find((t) => t.id === activeTabId) || null,
        setSpaceFilter: (spaceId) => {
            activeSpaceFilter = spaceId || 'main';
            renderTabs();
        }
    };

    // =========================================================================
    // Multiple Groq API Keys in Settings
    // =========================================================================
    const groqKeyInput = document.getElementById('groq-key-input');
    const groqKeyAddBtn = document.getElementById('groq-key-add-btn');
    const groqKeysList = document.getElementById('groq-keys-list');
    const groqKeysSummary = document.getElementById('groq-keys-summary');

    function maskGroqKey(k) {
        const s = String(k || '');
        if (s.length <= 10) return '••••••';
        return `${s.slice(0, 6)}••••••${s.slice(-4)}`;
    }

    function renderGroqKeysSettings() {
        if (!groqKeysList || !window.tessAI?.getGroqKeyStats) return;
        const stats = window.tessAI.getGroqKeyStats();
        if (groqKeysSummary) {
            groqKeysSummary.textContent = `${stats.totalActive} active Groq key(s) (${stats.userKeys.length} added here, ${stats.envCount} from .env). Rotates automatically on rate limits.`;
        }
        groqKeysList.innerHTML = '';
        if (!stats.userKeys.length) {
            const empty = document.createElement('div');
            empty.className = 'setting-desc';
            empty.textContent = 'No extra keys added in Settings yet.';
            groqKeysList.appendChild(empty);
            return;
        }
        stats.userKeys.forEach((k, idx) => {
            const row = document.createElement('div');
            row.className = 'domain-item';
            const label = document.createElement('span');
            label.textContent = `Key #${idx + 1}: ${maskGroqKey(k)}`;
            const rm = document.createElement('button');
            rm.className = 'ghost-xs-btn danger';
            rm.type = 'button';
            rm.textContent = 'Remove';
            rm.onclick = async () => {
                const next = stats.userKeys.filter((item) => item !== k);
                await window.tessAI.setUserGroqKeys(next);
                renderGroqKeysSettings();
                showToast('Groq API key removed');
            };
            row.append(label, rm);
            groqKeysList.appendChild(row);
        });
    }

    groqKeyAddBtn?.addEventListener('click', async () => {
        const raw = (groqKeyInput?.value || '').trim();
        if (!raw || !window.tessAI?.setUserGroqKeys) return;
        const incoming = raw.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
        const current = window.tessAI.getGroqKeyStats().userKeys;
        const res = await window.tessAI.setUserGroqKeys([...current, ...incoming]);
        if (groqKeyInput) groqKeyInput.value = '';
        renderGroqKeysSettings();
        showToast(`Groq keys updated (${res.total} active) ✓`);
    });

    groqKeyInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            groqKeyAddBtn?.click();
        }
    });
    setTimeout(renderGroqKeysSettings, 500);

    // =========================================================================
    // Live Device Audio & Mobile Tunnel Controls
    // =========================================================================
    const ctxLiveAudioBtn = document.getElementById('ctx-live-audio');
    const laOverlay = document.getElementById('live-audio-overlay');
    const laCloseBtn = document.getElementById('la-close-btn');
    const laToggleBtn = document.getElementById('la-toggle-btn');
    const laStatusSub = document.getElementById('la-status-sub');
    const laClientsBadge = document.getElementById('la-clients-badge');
    const laMeterFill = document.getElementById('la-meter-fill');
    const laSourceSelect = document.getElementById('la-source-select');
    const laModeSelect = document.getElementById('la-mode-select');
    const laCustomPrompt = document.getElementById('la-custom-prompt');
    const laTriggerSelect = document.getElementById('la-trigger-select');
    const laTunnelSelect = document.getElementById('la-tunnel-select');
    const laTunnelBox = document.getElementById('la-tunnel-box');
    const laQrBox = document.getElementById('la-qr-box');
    const laMobileUrl = document.getElementById('la-mobile-url');
    const laCopyUrlBtn = document.getElementById('la-copy-url-btn');
    const laLiveLog = document.getElementById('la-live-log');

    function openLiveAudioModal() {
        if (!laOverlay) return;
        const st = window.liveAudioCopilot?.getStatus?.();
        if (st) {
            if (laSourceSelect) laSourceSelect.value = st.includeMic ? 'both' : 'system';
            if (laModeSelect) laModeSelect.value = st.mode || 'copilot';
            if (laTriggerSelect) laTriggerSelect.value = st.triggerMode || 'smart';
            if (laTunnelSelect) laTunnelSelect.value = st.tunnelProvider || 'cloudflared';
            if (laCustomPrompt) {
                laCustomPrompt.value = st.customPrompt || '';
                laCustomPrompt.classList.toggle('hidden', st.mode !== 'custom');
            }
        }
        laOverlay.classList.remove('hidden');
        window.potato.setModalOpen(true);
    }

    function closeLiveAudioModal() {
        if (!laOverlay) return;
        laOverlay.classList.add('hidden');
        window.potato.setModalOpen(false);
    }

    ctxLiveAudioBtn?.addEventListener('click', openLiveAudioModal);
    laCloseBtn?.addEventListener('click', closeLiveAudioModal);
    laOverlay?.addEventListener('click', (e) => {
        if (e.target === laOverlay) closeLiveAudioModal();
    });

    laSourceSelect?.addEventListener('change', () => {
        window.liveAudioCopilot?.setIncludeMic(laSourceSelect.value === 'both');
    });
    laModeSelect?.addEventListener('change', () => {
        window.liveAudioCopilot?.setMode(laModeSelect.value);
        laCustomPrompt?.classList.toggle('hidden', laModeSelect.value !== 'custom');
    });
    laCustomPrompt?.addEventListener('input', () => {
        window.liveAudioCopilot?.setCustomPrompt(laCustomPrompt.value);
    });
    laTriggerSelect?.addEventListener('change', () => {
        window.liveAudioCopilot?.setTriggerMode(laTriggerSelect.value);
    });
    laTunnelSelect?.addEventListener('change', () => {
        window.liveAudioCopilot?.setTunnelProvider(laTunnelSelect.value);
    });

    laCopyUrlBtn?.addEventListener('click', () => {
        if (!laMobileUrl?.value) return;
        navigator.clipboard.writeText(laMobileUrl.value).then(() => showToast('Mobile tunnel URL copied ✓')).catch(() => {});
    });

    laToggleBtn?.addEventListener('click', async () => {
        const st = window.liveAudioCopilot?.getStatus?.();
        if (st?.active) {
            await window.liveAudioCopilot.stop();
            return;
        }
        laToggleBtn.disabled = true;
        laToggleBtn.textContent = 'Starting Tunnel & Audio…';
        const res = await window.liveAudioCopilot.start({
            includeMic: laSourceSelect?.value === 'both',
            mode: laModeSelect?.value || 'copilot',
            triggerMode: laTriggerSelect?.value || 'smart',
            tunnelProvider: laTunnelSelect?.value || 'cloudflared'
        });
        laToggleBtn.disabled = false;
        if (!res?.ok) {
            laToggleBtn.textContent = 'Start Live Audio';
            if (laStatusSub) laStatusSub.textContent = res?.error || 'Failed to start Live Audio';
            showToast(res?.error || 'Failed to start Live Audio');
        }
    });

    if (window.liveAudioCopilot) {
        window.liveAudioCopilot.on('level', (lvl) => {
            if (laMeterFill) laMeterFill.style.width = `${Math.round(lvl * 100)}%`;
        });
        window.liveAudioCopilot.on('state', (st) => {
            ctxLiveAudioBtn?.classList.toggle('live-active', Boolean(st.active));
            if (laToggleBtn) {
                laToggleBtn.textContent = st.active ? 'Stop Live Audio' : 'Start Live Audio';
            }
            if (st.active && st.tunnel) {
                if (laStatusSub) laStatusSub.textContent = `Streaming via ${st.tunnel.provider} — scan QR on mobile`;
                laTunnelBox?.classList.remove('hidden');
                if (laMobileUrl) laMobileUrl.value = st.tunnel.url || st.tunnel.localUrl || '';
                if (laQrBox) laQrBox.innerHTML = st.tunnel.qrSvg || '';
            } else if (!st.starting) {
                if (laStatusSub) laStatusSub.textContent = 'Analyze desktop audio continuously & stream answers to mobile';
                laTunnelBox?.classList.add('hidden');
            }
        });
        window.liveAudioCopilot.on('result', (entry) => {
            if (!entry) return;
            if (entry.skipped && entry.transcript) {
                if (laStatusSub) laStatusSub.textContent = `Heard: "${entry.transcript.slice(0, 48)}" (no answer needed)`;
                return;
            }
            if (!entry.answer || !laLiveLog) return;
            const card = document.createElement('div');
            card.className = 'la-log-item';
            const ans = document.createElement('div');
            ans.textContent = entry.answer;
            card.appendChild(ans);
            if (entry.transcript) {
                const heard = document.createElement('div');
                heard.className = 'la-heard';
                heard.textContent = `Heard: ${entry.transcript}`;
                card.appendChild(heard);
            }
            laLiveLog.prepend(card);
            while (laLiveLog.children.length > 20) {
                laLiveLog.lastChild.remove();
            }
        });
        window.liveAudioCopilot.on('progress', (msg) => {
            if (laStatusSub && msg) laStatusSub.textContent = String(msg);
        });
        window.liveAudioCopilot.on('error', (msg) => {
            if (laStatusSub && msg) laStatusSub.textContent = String(msg);
        });
    }

    window.potato.liveAudio?.onMobileClients?.((count) => {
        if (laClientsBadge) laClientsBadge.textContent = `${Number(count) || 0} MOBILE`;
    });

    refreshIcons();
})();
