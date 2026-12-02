// POTATO Browser - Zen Mode (Distraction-Free Browsing)
class ZenMode {
    constructor(app) {
        this.app = app;
        this.isActive = false;
        this.hoverZone = null;
        this.hideTimeout = null;

        this.init();
    }

    init() {
        // Create hover detection zone at top of screen
        this.hoverZone = document.createElement('div');
        this.hoverZone.className = 'zen-hover-zone';
        document.body.appendChild(this.hoverZone);

        this.hoverZone.addEventListener('mouseenter', () => {
            if (this.isActive) this.showControls();
        });

        document.querySelector('.browser-container').addEventListener('mouseleave', () => {
            if (this.isActive) this.scheduleHide();
        });

        // Keyboard shortcut: F11 or Ctrl+Shift+Z
        document.addEventListener('keydown', (e) => {
            if (e.key === 'F11' || (e.ctrlKey && e.shiftKey && e.key === 'Z')) {
                e.preventDefault();
                this.toggle();
            }
        });

        // Add zen mode button to nav bar
        const zenBtn = document.createElement('button');
        zenBtn.className = 'nav-btn zen-btn';
        zenBtn.id = 'zenBtn';
        zenBtn.title = 'Zen Mode (F11)';
        zenBtn.innerHTML = `
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M4 8V6C4 4.89543 4.89543 4 6 4H8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                <path d="M4 16V18C4 19.1046 4.89543 20 6 20H8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                <path d="M16 4H18C19.1046 4 20 4.89543 20 6V8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                <path d="M16 20H18C19.1046 20 20 19.1046 20 18V16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            </svg>
        `;
        zenBtn.addEventListener('click', () => this.toggle());

        const navActions = document.querySelector('.nav-actions');
        navActions.insertBefore(zenBtn, navActions.firstChild);
    }

    toggle() {
        this.isActive = !this.isActive;
        document.body.classList.toggle('zen-mode', this.isActive);

        if (this.isActive) {
            this.app.utilities?.showNotification('🕶️ Zen Mode Active - Press F11 to exit', 'info');
        }
    }

    showControls() {
        clearTimeout(this.hideTimeout);
        document.body.classList.add('zen-controls-visible');
    }

    scheduleHide() {
        this.hideTimeout = setTimeout(() => {
            document.body.classList.remove('zen-controls-visible');
        }, 2000);
    }

    exit() {
        this.isActive = false;
        document.body.classList.remove('zen-mode', 'zen-controls-visible');
    }
}

export { ZenMode };
