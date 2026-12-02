// Ultimate AI Browser - Tab Management
class TabManager {
    constructor(app) {
        this.app = app;
        this.tabs = new Map();
        this.activeTabId = null;
        this.tabCounter = 0;

        this.tabsContainer = document.getElementById('tabsContainer');
        this.viewport = document.getElementById('viewport');

        this.init();
    }

    init() {
        // New tab button
        document.getElementById('newTabBtn').addEventListener('click', () => {
            this.createTab();
        });

        // Sidebar tabs
        document.querySelectorAll('.sidebar-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                const panel = tab.dataset.panel;
                this.app.switchSidebarPanel(panel);

                document.querySelectorAll('.sidebar-tab').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
            });
        });
    }

    createTab(url = null, switchTo = true) {
        console.log('POTATO: Creating tab for:', url || 'newtab');
        const id = ++this.tabCounter;
        const isNewTab = !url;

        const tab = {
            id,
            url: url || 'newtab',
            title: 'New Tab',
            favicon: null,
            history: [],
            historyIndex: -1,
            webview: null
        };

        // Create tab element
        const tabEl = document.createElement('div');
        tabEl.className = 'tab';
        tabEl.dataset.tabId = id;
        tabEl.innerHTML = `
      <img class="tab-favicon" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%23666'%3E%3Ccircle cx='12' cy='12' r='10'/%3E%3C/svg%3E" alt="">
      <span class="tab-title">New Tab</span>
      <button class="tab-close" title="Close tab">
        <svg width="10" height="10" viewBox="0 0 10 10"><path d="M1 1L9 9M9 1L1 9" stroke="currentColor" stroke-width="1.5"/></svg>
      </button>
    `;

        tabEl.addEventListener('click', (e) => {
            if (!e.target.closest('.tab-close')) this.switchTab(id);
        });

        tabEl.querySelector('.tab-close').addEventListener('click', (e) => {
            e.stopPropagation();
            this.closeTab(id);
        });

        this.tabsContainer.appendChild(tabEl);

        // Create webview or new tab content
        if (isNewTab) {
            console.log('POTATO: Creating New Tab content...');
            tab.contentEl = this.createNewTabContent(id);
        } else {
            console.log('POTATO: Creating Webview...');
            tab.webview = this.createWebview(id, url);
        }

        this.tabs.set(id, tab);

        if (switchTo) {
            this.switchTab(id);
        }

        console.log('POTATO: Tab created successfully ID:', id);
        return tab;
    }

    createWebview(tabId, url) {
        const webview = document.createElement('webview');
        webview.dataset.tabId = tabId;
        webview.setAttribute('allowpopups', 'true');
        webview.setAttribute('partition', 'persist:browser');

        // Set the URL
        webview.src = this.normalizeUrl(url);

        // Event listeners
        webview.addEventListener('page-title-updated', (e) => {
            this.updateTabInfo(tabId, { title: e.title });
        });

        webview.addEventListener('page-favicon-updated', (e) => {
            if (e.favicons && e.favicons.length > 0) {
                this.updateTabInfo(tabId, { favicon: e.favicons[0] });
            }
        });

        webview.addEventListener('did-navigate', (e) => {
            this.handleNavigation(tabId, e.url);
        });

        webview.addEventListener('did-navigate-in-page', (e) => {
            if (e.isMainFrame) {
                this.handleNavigation(tabId, e.url);
            }
        });

        const loadingBar = document.getElementById('loadingBar');

        webview.addEventListener('did-start-loading', () => {
            webview.classList.remove('loaded');
            if (tabId === this.activeTabId) {
                document.getElementById('refreshBtn').classList.add('loading');
                if (loadingBar) {
                    loadingBar.style.opacity = '1';
                    loadingBar.style.width = '30%';
                }
            }
        });

        webview.addEventListener('did-stop-loading', () => {
            webview.classList.add('loaded');
            if (tabId === this.activeTabId) {
                document.getElementById('refreshBtn').classList.remove('loading');
                if (loadingBar) {
                    loadingBar.style.width = '100%';
                    setTimeout(() => {
                        loadingBar.style.opacity = '0';
                        setTimeout(() => { loadingBar.style.width = '0%'; }, 300);
                    }, 500);
                }
            }
        });

        webview.addEventListener('did-fail-load', () => {
            if (loadingBar) {
                loadingBar.style.opacity = '0';
            }
        });

        webview.addEventListener('dom-ready', () => {
            webview.classList.add('loaded');
        });

        webview.addEventListener('new-window', (e) => {
            this.createTab(e.url);
        });

        webview.addEventListener('ipc-message', (e) => {
            if (e.channel === 'page-info') {
                this.updateTabInfo(tabId, e.args[0]);
            } else if (e.channel === 'login-captured') {
                const { url, username, password } = e.args[0];
                this.app.passwordManager?.capture(url, username, password);
            }
        });

        this.viewport.appendChild(webview);
        return webview;
    }

    createNewTabContent(tabId) {
        const content = document.createElement('div');
        content.className = 'new-tab-content';
        content.dataset.tabId = tabId;
        content.innerHTML = this.app.newtab.getHTML();

        this.viewport.appendChild(content);
        this.app.newtab.attachEvents(content);

        return content;
    }

    switchTab(id) {
        const tab = this.tabs.get(id);
        if (!tab) return;

        const prevId = this.activeTabId;
        this.activeTabId = id;

        // Update tab element styles
        document.querySelectorAll('.tab').forEach(el => {
            el.classList.toggle('active', parseInt(el.dataset.tabId) === id);
        });

        // Show/hide webviews and new tab content
        this.viewport.querySelectorAll('webview, .new-tab-content').forEach(el => {
            el.classList.toggle('active', parseInt(el.dataset.tabId) === id);
        });

        // Update URL bar
        this.app.navigation.updateUrlBar(tab.url);

        // Update navigation buttons
        this.app.navigation.updateNavigationButtons(tab);

        // Update bookmark button
        this.app.bookmarks.updateBookmarkButton(tab.url);
    }

    closeTab(id) {
        const tab = this.tabs.get(id);
        if (!tab) return;

        // Remove from DOM
        const tabEl = this.tabsContainer.querySelector(`[data-tab-id="${id}"]`);
        if (tabEl) tabEl.remove();

        if (tab.webview) {
            tab.webview.remove();
        }
        if (tab.contentEl) {
            tab.contentEl.remove();
        }

        this.tabs.delete(id);

        // Switch to another tab if this was active
        if (id === this.activeTabId) {
            const remaining = Array.from(this.tabs.keys());
            if (remaining.length > 0) {
                this.switchTab(remaining[remaining.length - 1]);
            } else {
                // Create new tab if all closed
                this.createTab();
            }
        }
    }

    updateTabInfo(tabId, info) {
        const tab = this.tabs.get(tabId);
        if (!tab) return;

        if (info.title) {
            tab.title = info.title;
            const tabEl = this.tabsContainer.querySelector(`[data-tab-id="${tabId}"] .tab-title`);
            if (tabEl) tabEl.textContent = info.title;
        }

        if (info.favicon) {
            tab.favicon = info.favicon;
            const faviconEl = this.tabsContainer.querySelector(`[data-tab-id="${tabId}"] .tab-favicon`);
            if (faviconEl) faviconEl.src = info.favicon;
        }

        if (info.url) {
            tab.url = info.url;
        }
    }

    handleNavigation(tabId, url) {
        const tab = this.tabs.get(tabId);
        if (!tab) return;

        // Update tab URL
        tab.url = url;

        // Add to history
        if (tab.historyIndex < tab.history.length - 1) {
            tab.history = tab.history.slice(0, tab.historyIndex + 1);
        }
        tab.history.push(url);
        tab.historyIndex = tab.history.length - 1;

        // Update URL bar if active
        if (tabId === this.activeTabId) {
            this.app.navigation.updateUrlBar(url);
            this.app.navigation.updateNavigationButtons(tab);
            this.app.bookmarks.updateBookmarkButton(url);
        }

        // Add to browser history
        this.app.history.add(url, tab.title);
    }

    navigateActiveTab(url) {
        const tab = this.tabs.get(this.activeTabId);
        if (!tab) return;

        const normalizedUrl = this.normalizeUrl(url);

        if (tab.url === 'newtab' && tab.contentEl) {
            // Convert new tab to webview
            tab.contentEl.remove();
            tab.contentEl = null;
            tab.webview = this.createWebview(this.activeTabId, normalizedUrl);
            tab.webview.classList.add('active');
        } else if (tab.webview) {
            tab.webview.src = normalizedUrl;
        }
    }

    normalizeUrl(url) {
        if (!url || url === 'newtab') return 'about:blank';

        // Check if it's a search query
        if (!url.includes('.') && !url.startsWith('http') && !url.startsWith('file://')) {
            const searchEngine = this.app.settings.get('searchEngine') || 'google';
            const searchUrls = {
                google: 'https://www.google.com/search?q=',
                duckduckgo: 'https://duckduckgo.com/?q=',
                bing: 'https://www.bing.com/search?q=',
                brave: 'https://search.brave.com/search?q='
            };
            return searchUrls[searchEngine] + encodeURIComponent(url);
        }

        // Add protocol if missing
        if (!url.startsWith('http://') && !url.startsWith('https://') && !url.startsWith('file://')) {
            return 'https://' + url;
        }

        return url;
    }

    getActiveTab() {
        return this.tabs.get(this.activeTabId);
    }

    getActiveWebview() {
        const tab = this.getActiveTab();
        return tab?.webview;
    }

    nextTab() {
        const ids = Array.from(this.tabs.keys());
        const currentIndex = ids.indexOf(this.activeTabId);
        const nextIndex = (currentIndex + 1) % ids.length;
        this.switchTab(ids[nextIndex]);
    }

    prevTab() {
        const ids = Array.from(this.tabs.keys());
        const currentIndex = ids.indexOf(this.activeTabId);
        const prevIndex = (currentIndex - 1 + ids.length) % ids.length;
        this.switchTab(ids[prevIndex]);
    }

    switchToTabByIndex(index) {
        const ids = Array.from(this.tabs.keys());
        if (index < ids.length) {
            this.switchTab(ids[index]);
        }
    }
}

export { TabManager };
