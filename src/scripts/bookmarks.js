// POTATO Browser - Bookmarks Manager
class BookmarkManager {
    constructor(app) {
        this.app = app;
        this.bookmarks = [];
        this.storageKey = 'potato_bookmarks';

        this.bookmarkBtn = document.getElementById('bookmarkBtn');
        this.bookmarksList = document.getElementById('bookmarksList');
        this.searchInput = document.querySelector('#bookmarksPanel .search-input');

        this.init();
    }

    init() {
        this.load();

        this.bookmarkBtn.addEventListener('click', () => {
            this.toggleBookmark();
        });

        if (this.searchInput) {
            this.searchInput.addEventListener('input', (e) => {
                this.filterBookmarks(e.target.value);
            });
        }

        this.render();
    }

    load() {
        try {
            const data = localStorage.getItem(this.storageKey);
            this.bookmarks = data ? JSON.parse(data) : this.getDefaultBookmarks();
        } catch (e) {
            this.bookmarks = this.getDefaultBookmarks();
        }
    }

    save() {
        localStorage.setItem(this.storageKey, JSON.stringify(this.bookmarks));
    }

    getDefaultBookmarks() {
        return [
            { id: 1, title: 'Google', url: 'https://www.google.com', favicon: 'https://www.google.com/favicon.ico' },
            { id: 2, title: 'YouTube', url: 'https://www.youtube.com', favicon: 'https://www.youtube.com/favicon.ico' },
            { id: 3, title: 'GitHub', url: 'https://github.com', favicon: 'https://github.com/favicon.ico' },
            { id: 4, title: 'Reddit', url: 'https://www.reddit.com', favicon: 'https://www.reddit.com/favicon.ico' }
        ];
    }

    add(url, title, favicon) {
        if (this.isBookmarked(url)) return;

        const bookmark = {
            id: Date.now(),
            title: title || url,
            url,
            favicon: favicon || null,
            createdAt: new Date().toISOString()
        };

        this.bookmarks.unshift(bookmark);
        this.save();
        this.render();
    }

    remove(url) {
        this.bookmarks = this.bookmarks.filter(b => b.url !== url);
        this.save();
        this.render();
    }

    isBookmarked(url) {
        return this.bookmarks.some(b => b.url === url);
    }

    toggleBookmark() {
        const tab = this.app.tabs.getActiveTab();
        if (!tab || tab.url === 'newtab') return;

        if (this.isBookmarked(tab.url)) {
            this.remove(tab.url);
        } else {
            this.add(tab.url, tab.title, tab.favicon);
        }

        this.updateBookmarkButton(tab.url);
    }

    updateBookmarkButton(url) {
        if (this.isBookmarked(url)) {
            this.bookmarkBtn.classList.add('bookmarked');
            this.bookmarkBtn.title = 'Remove bookmark';
        } else {
            this.bookmarkBtn.classList.remove('bookmarked');
            this.bookmarkBtn.title = 'Bookmark this page';
        }
    }

    render() {
        if (!this.bookmarksList) return;

        if (this.bookmarks.length === 0) {
            this.bookmarksList.innerHTML = '<div class="empty-state">No bookmarks yet</div>';
            return;
        }

        this.bookmarksList.innerHTML = this.bookmarks.map(bookmark => `
      <div class="panel-item" data-url="${bookmark.url}">
        <div class="panel-item-icon">
          ${bookmark.favicon
                ? `<img src="${bookmark.favicon}" width="16" height="16" onerror="this.style.display='none'">`
                : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M19 21L12 16L5 21V5C5 3.89543 5.89543 3 7 3H17C18.1046 3 19 3.89543 19 5V21Z" stroke="currentColor" stroke-width="2"/></svg>'
            }
        </div>
        <div class="panel-item-content">
          <div class="panel-item-title">${this.escapeHtml(bookmark.title)}</div>
          <div class="panel-item-url">${this.escapeHtml(bookmark.url)}</div>
        </div>
        <button class="panel-item-delete" data-url="${bookmark.url}" title="Remove">
          <svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 2L12 12M12 2L2 12" stroke="currentColor" stroke-width="1.5"/></svg>
        </button>
      </div>
    `).join('');

        // Attach click handlers
        this.bookmarksList.querySelectorAll('.panel-item').forEach(item => {
            item.addEventListener('click', (e) => {
                if (!e.target.closest('.panel-item-delete')) {
                    const url = item.dataset.url;
                    this.app.tabs.navigateActiveTab(url);
                    this.app.toggleSidebar();
                }
            });
        });

        this.bookmarksList.querySelectorAll('.panel-item-delete').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.remove(btn.dataset.url);
                this.updateBookmarkButton(this.app.getCurrentUrl());
            });
        });
    }

    filterBookmarks(query) {
        const items = this.bookmarksList.querySelectorAll('.panel-item');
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

    getAll() {
        return this.bookmarks;
    }
}

export { BookmarkManager };
