// POTATO Browser - History Manager
class HistoryManager {
    constructor(app) {
        this.app = app;
        this.history = [];
        this.storageKey = 'potato_history';
        this.maxItems = 500;

        this.historyList = document.getElementById('historyList');
        this.clearBtn = document.getElementById('clearHistoryBtn');
        this.searchInput = document.querySelector('#historyPanel .search-input');

        this.init();
    }

    init() {
        this.load();

        if (this.clearBtn) {
            this.clearBtn.addEventListener('click', () => {
                if (confirm('Clear all browsing history?')) {
                    this.clear();
                }
            });
        }

        if (this.searchInput) {
            this.searchInput.addEventListener('input', (e) => {
                this.filterHistory(e.target.value);
            });
        }

        this.render();
    }

    load() {
        try {
            const data = localStorage.getItem(this.storageKey);
            this.history = data ? JSON.parse(data) : [];
        } catch (e) {
            this.history = [];
        }
    }

    save() {
        localStorage.setItem(this.storageKey, JSON.stringify(this.history.slice(0, this.maxItems)));
    }

    add(url, title) {
        if (!url || url === 'newtab' || url === 'about:blank') return;

        // Remove duplicate if exists
        this.history = this.history.filter(h => h.url !== url);

        const entry = {
            id: Date.now(),
            url,
            title: title || url,
            visitedAt: new Date().toISOString()
        };

        this.history.unshift(entry);

        // Keep only maxItems
        if (this.history.length > this.maxItems) {
            this.history = this.history.slice(0, this.maxItems);
        }

        this.save();
        this.render();
    }

    remove(id) {
        this.history = this.history.filter(h => h.id !== id);
        this.save();
        this.render();
    }

    clear() {
        this.history = [];
        this.save();
        this.render();
    }

    render() {
        if (!this.historyList) return;

        if (this.history.length === 0) {
            this.historyList.innerHTML = '<div class="empty-state">No browsing history</div>';
            return;
        }

        // Group by date
        const grouped = this.groupByDate();

        this.historyList.innerHTML = Object.entries(grouped).map(([date, items]) => `
      <div class="history-group">
        <div class="history-date">${date}</div>
        ${items.map(entry => `
          <div class="panel-item" data-id="${entry.id}" data-url="${entry.url}">
            <div class="panel-item-icon">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2"/><path d="M12 6V12L16 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
            </div>
            <div class="panel-item-content">
              <div class="panel-item-title">${this.escapeHtml(entry.title)}</div>
              <div class="panel-item-url">${this.escapeHtml(entry.url)}</div>
            </div>
            <span class="panel-item-time">${this.formatTime(entry.visitedAt)}</span>
            <button class="panel-item-delete" data-id="${entry.id}" title="Remove">
              <svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 2L12 12M12 2L2 12" stroke="currentColor" stroke-width="1.5"/></svg>
            </button>
          </div>
        `).join('')}
      </div>
    `).join('');

        // Attach click handlers
        this.historyList.querySelectorAll('.panel-item').forEach(item => {
            item.addEventListener('click', (e) => {
                if (!e.target.closest('.panel-item-delete')) {
                    const url = item.dataset.url;
                    this.app.tabs.navigateActiveTab(url);
                    this.app.toggleSidebar();
                }
            });
        });

        this.historyList.querySelectorAll('.panel-item-delete').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.remove(parseInt(btn.dataset.id));
            });
        });
    }

    groupByDate() {
        const groups = {};
        const today = new Date().toDateString();
        const yesterday = new Date(Date.now() - 86400000).toDateString();

        this.history.forEach(entry => {
            const date = new Date(entry.visitedAt).toDateString();
            let label;

            if (date === today) {
                label = 'Today';
            } else if (date === yesterday) {
                label = 'Yesterday';
            } else {
                label = new Date(entry.visitedAt).toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'short',
                    day: 'numeric'
                });
            }

            if (!groups[label]) {
                groups[label] = [];
            }
            groups[label].push(entry);
        });

        return groups;
    }

    formatTime(isoString) {
        return new Date(isoString).toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit'
        });
    }

    filterHistory(query) {
        const items = this.historyList.querySelectorAll('.panel-item');
        const q = query.toLowerCase();

        items.forEach(item => {
            const title = item.querySelector('.panel-item-title').textContent.toLowerCase();
            const url = item.dataset.url.toLowerCase();
            item.style.display = (title.includes(q) || url.includes(q)) ? '' : 'none';
        });
    }

    escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }
}

export { HistoryManager };
