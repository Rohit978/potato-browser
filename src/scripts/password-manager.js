// POTATO Browser - Integrated Password Manager
class PasswordManager {
    constructor(app) {
        this.app = app;
        this.vault = [];
        this.init();
    }

    init() {
        const savedVault = localStorage.getItem('potato_vault');
        if (savedVault) {
            try {
                this.vault = JSON.parse(savedVault);
            } catch (e) {
                this.vault = [];
            }
        }
    }

    // Capture credentials from a webview
    capture(url, username, password) {
        if (!username || !password) return;

        const domain = new URL(url).hostname;
        const existing = this.vault.find(v => v.domain === domain && v.username === username);

        if (existing) {
            existing.password = password;
            existing.lastUsed = new Date().toISOString();
        } else {
            this.vault.push({
                domain,
                username,
                password,
                lastUsed: new Date().toISOString()
            });
            this.app.utilities?.showNotification(`Password saved for ${domain}`, 'success');
        }

        this.save();
    }

    // Get credentials for a domain
    getCredentials(url) {
        try {
            const domain = new URL(url).hostname;
            return this.vault.filter(v => v.domain === domain);
        } catch (e) {
            return [];
        }
    }

    save() {
        localStorage.setItem('potato_vault', JSON.stringify(this.vault));
    }

    // UI for managing passwords
    showManager() {
        const modal = document.createElement('div');
        modal.className = 'modal open';
        modal.innerHTML = `
            <div class="modal-content auth-modal">
                <div class="modal-header">
                    <h2>Password Manager</h2>
                    <button class="modal-close" id="vaultClose">×</button>
                </div>
                <div class="modal-body">
                    <div class="vault-list">
                        ${this.vault.map((entry, i) => `
                            <div class="vault-entry">
                                <div class="v-info">
                                    <span class="v-domain">${entry.domain}</span>
                                    <span class="v-user">${entry.username}</span>
                                </div>
                                <button class="danger-btn small-btn" data-index="${i}">Delete</button>
                            </div>
                        `).join('') || '<p class="empty-hint">No passwords saved yet.</p>'}
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        modal.querySelector('#vaultClose').onclick = () => modal.remove();

        modal.querySelectorAll('.danger-btn').forEach(btn => {
            btn.onclick = () => {
                this.vault.splice(btn.dataset.index, 1);
                this.save();
                modal.remove();
                this.showManager();
            };
        });
    }
}

export { PasswordManager };
