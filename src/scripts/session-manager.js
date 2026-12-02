// POTATO Browser - Session Manager
class SessionManager {
    constructor(app) {
        this.app = app;
        this.sessions = JSON.parse(localStorage.getItem('potato_sessions')) || [];

        this.init();
    }

    init() {
        // Add session button to menu
        const menuBtn = document.getElementById('menuBtn');
        menuBtn.addEventListener('click', () => this.showSessionMenu());
    }

    showSessionMenu() {
        // Create session modal if not exists
        if (!document.getElementById('sessionModal')) {
            const modal = document.createElement('div');
            modal.className = 'modal';
            modal.id = 'sessionModal';
            modal.innerHTML = `
                <div class="modal-content">
                    <div class="modal-header">
                        <h2>💾 Session Manager</h2>
                        <button class="modal-close" id="sessionClose">×</button>
                    </div>
                    <div class="modal-body">
                        <div class="session-actions">
                            <button class="primary-btn" id="saveSessionBtn">💾 Save Current Session</button>
                        </div>
                        <div class="session-list" id="sessionList"></div>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);

            document.getElementById('sessionClose').addEventListener('click', () => {
                modal.classList.remove('open');
            });

            document.getElementById('saveSessionBtn').addEventListener('click', () => {
                this.saveSession();
            });
        }

        this.renderSessions();
        document.getElementById('sessionModal').classList.add('open');
    }

    saveSession() {
        const tabs = Array.from(this.app.tabs.tabs.values())
            .filter(t => t.url !== 'newtab')
            .map(t => ({ url: t.url, title: t.title }));

        if (tabs.length === 0) {
            this.app.utilities?.showNotification('No tabs to save!', 'warning');
            return;
        }

        const session = {
            id: Date.now(),
            name: `Session ${new Date().toLocaleString()}`,
            tabs,
            created: new Date().toISOString()
        };

        this.sessions.unshift(session);
        this.save();
        this.renderSessions();
        this.app.utilities?.showNotification(`💾 Saved ${tabs.length} tabs!`, 'success');
    }

    restoreSession(id) {
        const session = this.sessions.find(s => s.id === id);
        if (!session) return;

        session.tabs.forEach(tab => {
            this.app.tabs.createTab(tab.url, false);
        });

        this.app.utilities?.showNotification(`✅ Restored ${session.tabs.length} tabs!`, 'success');
        document.getElementById('sessionModal').classList.remove('open');
    }

    deleteSession(id) {
        this.sessions = this.sessions.filter(s => s.id !== id);
        this.save();
        this.renderSessions();
    }

    renderSessions() {
        const list = document.getElementById('sessionList');
        if (!list) return;

        list.innerHTML = this.sessions.length ? '' : '<p class="empty-state">No saved sessions</p>';

        this.sessions.forEach(session => {
            const item = document.createElement('div');
            item.className = 'session-item';
            item.innerHTML = `
                <div class="session-info">
                    <div class="session-name">${session.name}</div>
                    <div class="session-meta">${session.tabs.length} tabs</div>
                </div>
                <div class="session-actions">
                    <button class="session-restore" data-id="${session.id}">Restore</button>
                    <button class="session-delete" data-id="${session.id}">×</button>
                </div>
            `;

            item.querySelector('.session-restore').addEventListener('click', () => {
                this.restoreSession(session.id);
            });

            item.querySelector('.session-delete').addEventListener('click', () => {
                this.deleteSession(session.id);
            });

            list.appendChild(item);
        });
    }

    save() {
        localStorage.setItem('potato_sessions', JSON.stringify(this.sessions));
    }
}

export { SessionManager };
