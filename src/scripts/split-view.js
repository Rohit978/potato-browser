// POTATO Browser - Split View
class SplitView {
    constructor(app) {
        this.app = app;
        this.isActive = false;
        this.leftUrl = null;
        this.rightUrl = null;

        this.init();
    }

    init() {
        // Create split view container
        this.container = document.createElement('div');
        this.container.className = 'split-view-container';
        this.container.innerHTML = `
            <div class="split-pane left">
                <webview class="split-webview" partition="persist:browser"></webview>
            </div>
            <div class="split-divider"></div>
            <div class="split-pane right">
                <webview class="split-webview" partition="persist:browser"></webview>
            </div>
        `;

        // Add split view button
        const splitBtn = document.createElement('button');
        splitBtn.className = 'nav-btn split-btn';
        splitBtn.id = 'splitBtn';
        splitBtn.title = 'Split View';
        splitBtn.innerHTML = `
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <rect x="3" y="3" width="7" height="18" rx="1" stroke="currentColor" stroke-width="2"/>
                <rect x="14" y="3" width="7" height="18" rx="1" stroke="currentColor" stroke-width="2"/>
            </svg>
        `;
        splitBtn.addEventListener('click', () => this.toggle());

        const navActions = document.querySelector('.nav-actions');
        navActions.insertBefore(splitBtn, navActions.children[1]);

        // Setup divider drag
        this.setupDivider();
    }

    setupDivider() {
        const divider = this.container.querySelector('.split-divider');
        let isDragging = false;

        divider.addEventListener('mousedown', (e) => {
            isDragging = true;
            document.body.style.cursor = 'col-resize';
        });

        document.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            const containerRect = this.container.getBoundingClientRect();
            const percentage = ((e.clientX - containerRect.left) / containerRect.width) * 100;
            const clamped = Math.max(20, Math.min(80, percentage));

            this.container.querySelector('.split-pane.left').style.width = `${clamped}%`;
            this.container.querySelector('.split-pane.right').style.width = `${100 - clamped}%`;
        });

        document.addEventListener('mouseup', () => {
            isDragging = false;
            document.body.style.cursor = '';
        });
    }

    toggle() {
        this.isActive = !this.isActive;
        const viewport = document.getElementById('viewport');

        if (this.isActive) {
            viewport.appendChild(this.container);
            this.container.classList.add('active');

            // Load current tab URL in left pane
            const currentTab = this.app.tabs.getActiveTab();
            const leftWebview = this.container.querySelector('.split-pane.left webview');
            const rightWebview = this.container.querySelector('.split-pane.right webview');

            if (currentTab && currentTab.url !== 'newtab') {
                leftWebview.src = currentTab.url;
            } else {
                leftWebview.src = 'https://google.com';
            }
            rightWebview.src = 'https://google.com';

            this.app.utilities?.showNotification('📐 Split View Active', 'info');
        } else {
            this.container.classList.remove('active');
            this.container.remove();
        }
    }
}

export { SplitView };
