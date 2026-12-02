// POTATO Browser - Download Manager
class DownloadManager {
    constructor(app) {
        this.app = app;
        this.downloads = [];

        this.panel = document.getElementById('downloadsPanel');
        this.closeBtn = document.getElementById('downloadsPanelClose');
        this.list = document.getElementById('downloadsList');

        this.init();
    }

    init() {
        document.getElementById('downloadBtn')?.addEventListener('click', () => {
            this.toggle();
        });

        this.closeBtn?.addEventListener('click', () => {
            this.close();
        });
    }

    toggle() {
        this.panel.classList.toggle('open');
    }

    open() {
        this.panel.classList.add('open');
    }

    close() {
        this.panel.classList.remove('open');
    }

    addDownload(data) {
        const download = {
            id: Date.now(),
            filename: data.filename,
            totalBytes: data.totalBytes,
            receivedBytes: 0,
            status: 'downloading',
            startedAt: new Date()
        };

        this.downloads.unshift(download);
        this.render();
        this.open();
    }

    updateProgress(data) {
        const download = this.downloads.find(d => d.filename === data.filename && d.status === 'downloading');
        if (download) {
            download.receivedBytes = data.receivedBytes;
            this.render();
        }
    }

    completeDownload(data) {
        const download = this.downloads.find(d => d.filename === data.filename && d.status === 'downloading');
        if (download) {
            download.status = data.state === 'completed' ? 'completed' : 'failed';
            download.path = data.path;
            this.render();
        }
    }

    render() {
        if (this.downloads.length === 0) {
            this.list.innerHTML = '<div class="empty-state">No downloads yet</div>';
            return;
        }

        this.list.innerHTML = this.downloads.map(download => {
            const progress = download.totalBytes > 0
                ? (download.receivedBytes / download.totalBytes * 100).toFixed(0)
                : 0;

            const statusText = download.status === 'downloading'
                ? `${this.formatBytes(download.receivedBytes)} / ${this.formatBytes(download.totalBytes)}`
                : download.status === 'completed' ? 'Completed' : 'Failed';

            return `
        <div class="download-item" data-id="${download.id}">
          <div class="download-icon">
            ${download.status === 'completed'
                    ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M20 6L9 17L4 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
                    : download.status === 'failed'
                        ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6L18 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
                        : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M12 3V15M12 15L8 11M12 15L16 11" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 17V19C3 20.1046 3.89543 21 5 21H19C20.1046 21 21 20.1046 21 19V17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
                }
          </div>
          <div class="download-info">
            <div class="download-name">${this.escapeHtml(download.filename)}</div>
            <div class="download-status">${statusText}</div>
            ${download.status === 'downloading' ? `
              <div class="download-progress">
                <div class="download-progress-bar" style="width: ${progress}%"></div>
              </div>
            ` : ''}
          </div>
        </div>
      `;
        }).join('');
    }

    formatBytes(bytes) {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
    }

    escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }
}

export { DownloadManager };
