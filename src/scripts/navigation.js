// Ultimate AI Browser - Navigation Manager
class NavigationManager {
    constructor(app) {
        this.app = app;

        this.urlInput = document.getElementById('urlInput');
        this.backBtn = document.getElementById('backBtn');
        this.forwardBtn = document.getElementById('forwardBtn');
        this.refreshBtn = document.getElementById('refreshBtn');
        this.homeBtn = document.getElementById('homeBtn');

        this.init();
    }

    init() {
        // URL input
        this.urlInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                this.navigate(this.urlInput.value);
                this.urlInput.blur();
            }
        });

        this.urlInput.addEventListener('focus', () => {
            this.urlInput.select();
        });

        // Navigation buttons
        this.backBtn.addEventListener('click', () => this.goBack());
        this.forwardBtn.addEventListener('click', () => this.goForward());
        this.refreshBtn.addEventListener('click', () => this.refresh());
        this.homeBtn.addEventListener('click', () => this.goHome());
    }

    navigate(url) {
        if (!url.trim()) return;
        this.app.tabs.navigateActiveTab(url);
    }

    goBack() {
        const tab = this.app.tabs.getActiveTab();
        if (!tab) return;

        if (tab.historyIndex > 0) {
            tab.historyIndex--;
            const url = tab.history[tab.historyIndex];
            if (tab.webview) {
                tab.webview.goBack();
            }
            tab.url = url;
            this.updateUrlBar(url);
            this.updateNavigationButtons(tab);
        }
    }

    goForward() {
        const tab = this.app.tabs.getActiveTab();
        if (!tab) return;

        if (tab.historyIndex < tab.history.length - 1) {
            tab.historyIndex++;
            const url = tab.history[tab.historyIndex];
            if (tab.webview) {
                tab.webview.goForward();
            }
            tab.url = url;
            this.updateUrlBar(url);
            this.updateNavigationButtons(tab);
        }
    }

    refresh() {
        const webview = this.app.tabs.getActiveWebview();
        if (webview) {
            webview.reload();
        }
    }

    goHome() {
        const homepage = this.app.settings.get('homepage') || 'newtab';
        if (homepage === 'newtab') {
            this.app.tabs.createTab();
        } else {
            this.navigate(homepage);
        }
    }

    updateUrlBar(url) {
        if (url === 'newtab' || url === 'about:blank') {
            this.urlInput.value = '';
            this.urlInput.placeholder = 'Search or enter URL...';
        } else {
            this.urlInput.value = url;
        }

        // Update security indicator
        const securityIcon = document.getElementById('urlSecurity');
        if (url.startsWith('https://')) {
            securityIcon.classList.remove('insecure');
            securityIcon.title = 'Secure connection';
        } else if (url.startsWith('http://')) {
            securityIcon.classList.add('insecure');
            securityIcon.title = 'Not secure';
        } else {
            securityIcon.classList.add('insecure');
            securityIcon.title = '';
        }
    }

    updateNavigationButtons(tab) {
        if (!tab) {
            this.backBtn.disabled = true;
            this.forwardBtn.disabled = true;
            return;
        }

        this.backBtn.disabled = tab.historyIndex <= 0;
        this.forwardBtn.disabled = tab.historyIndex >= tab.history.length - 1;
    }
}

export { NavigationManager };
