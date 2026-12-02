// POTATO Browser - Authentication & Sync Manager
class AuthManager {
    constructor(app) {
        this.app = app;
        this.user = null;
        this.isLoggedIn = false;

        this.init();
    }

    init() {
        // Load saved user session
        const savedUser = localStorage.getItem('potato_user');
        if (savedUser) {
            this.user = JSON.parse(savedUser);
            this.isLoggedIn = true;
            this.updateUI();
        }

        this.setupListeners();
    }

    setupListeners() {
        const profileBtn = document.getElementById('profileBtn');
        if (profileBtn) {
            profileBtn.addEventListener('click', () => this.handleProfileClick());
        }
    }

    handleProfileClick() {
        if (this.isLoggedIn) {
            this.showProfileModal();
        } else {
            this.login();
        }
    }

    async login() {
        // Direct navigation to Google Login page
        this.app.utilities?.showNotification('Opening Google Login...', 'info');

        // Open Google Login in a new tab
        this.app.tabs.createTab('https://accounts.google.com/signin');

        // Hide modal if open
        const modal = document.querySelector('.profile-modal');
        if (modal) modal.remove();
    }

    logout() {
        this.user = null;
        this.isLoggedIn = false;
        localStorage.removeItem('potato_user');
        this.updateUI();
        this.app.utilities?.showNotification('Signed out', 'info');
    }

    async updateUI() {
        const profileLabel = document.getElementById('profileLabel');
        const profileBtn = document.getElementById('profileBtn');

        if (!profileLabel || !profileBtn) return;

        // Check real Google status
        const isActuallyLoggedIn = await window.electronAPI.checkGoogleAuth();

        if (isActuallyLoggedIn) {
            this.isLoggedIn = true;
            profileLabel.textContent = 'Account: Signed In';
            profileBtn.classList.add('logged-in');
            profileBtn.title = 'You are signed in to Google';
        } else {
            this.isLoggedIn = false;
            profileLabel.textContent = 'Sign In';
            profileBtn.classList.remove('logged-in');
            profileBtn.title = 'Sign in with Google';
        }
    }

    startStatusPolling() {
        setInterval(() => this.updateUI(), 5000);
    }

    async showProfileModal() {
        // Check real status first
        const isAuth = await window.electronAPI.checkGoogleAuth();

        const modal = document.createElement('div');
        modal.className = 'modal profile-modal open';
        modal.innerHTML = `
            <div class="modal-content small auth-modal">
                <div class="modal-header">
                    <h2>${isAuth ? 'Google Account' : 'Sign In'}</h2>
                    <button class="modal-close" id="profileClose">×</button>
                </div>
                <div class="modal-body">
                    <div class="user-info-pro">
                        <div class="user-avatar-placeholder">${isAuth ? 'G' : '?'}</div>
                        <div class="user-details">
                            <span class="u-name">${isAuth ? 'Signed in with Google' : 'Guest User'}</span>
                            <span class="u-email">${isAuth ? 'Access to Gmail/YouTube active' : 'Sign in for full access'}</span>
                        </div>
                    </div>
                    
                    <div class="auth-actions">
                        ${isAuth ? '<button class="primary-btn" id="passwordsBtn">🔐 Passwords</button>' : ''}
                        <button class="danger-btn" id="logoutBtn">${isAuth ? '🚪 Sign Out' : '🔑 Sign In'}</button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        // Events
        modal.querySelector('#profileClose').onclick = () => modal.remove();

        const logoutBtn = modal.querySelector('#logoutBtn');
        logoutBtn.onclick = () => {
            if (isAuth) {
                this.logout();
            } else {
                this.login();
            }
            modal.remove();
        };

        const passBtn = modal.querySelector('#passwordsBtn');
        if (passBtn) {
            passBtn.onclick = () => {
                this.app.passwordManager?.showManager();
                modal.remove();
            };
        }
    }

    sync() {
        // Simulate synchronization of passwords, bookmarks, and history
        console.log('Syncing data for user:', this.user.id);
        this.app.utilities?.showNotification('Syncing bookmarks and passwords...', 'info');

        setTimeout(() => {
            if (this.user) {
                this.user.lastSync = new Date().toISOString();
                localStorage.setItem('potato_user', JSON.stringify(this.user));
                this.app.utilities?.showNotification('Synchronization complete', 'success');
            }
        }, 1200);
    }
}

export { AuthManager };
