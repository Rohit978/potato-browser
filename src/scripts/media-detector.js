// POTATO Browser - Media Detector & Downloader
class MediaDetector {
    constructor(app) {
        this.app = app;
        this.detectedMedia = [];
        this.isActive = false;

        this.init();
    }

    init() {
        this.createUI();
        this.setupDetection();
    }

    createUI() {
        // Add media download button to URL bar
        const urlContainer = document.querySelector('.url-container');

        const mediaBtn = document.createElement('button');
        mediaBtn.className = 'url-action-btn media-btn';
        mediaBtn.id = 'mediaBtn';
        mediaBtn.title = 'Media detected on this page';
        mediaBtn.innerHTML = `
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path d="M12 2L12 16M12 16L8 12M12 16L16 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M4 17V19C4 20.1046 4.89543 21 6 21H18C19.1046 21 20 20.1046 20 19V17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                <circle cx="12" cy="6" r="2" fill="currentColor" class="media-indicator"/>
            </svg>
            <span class="media-count">0</span>
        `;
        mediaBtn.addEventListener('click', () => this.showMediaPanel());
        urlContainer.appendChild(mediaBtn);

        // Create media panel
        this.panel = document.createElement('div');
        this.panel.className = 'media-panel';
        this.panel.id = 'mediaPanel';
        this.panel.innerHTML = `
            <div class="panel-title">
                <span>🎬 Detected Media</span>
                <button class="panel-close" id="mediaPanelClose">×</button>
            </div>
            <div class="media-list" id="mediaList">
                <div class="empty-state">No media detected on this page</div>
            </div>
        `;
        document.body.appendChild(this.panel);

        document.getElementById('mediaPanelClose').addEventListener('click', () => {
            this.panel.classList.remove('open');
        });
    }

    setupDetection() {
        // Check for media when tab changes or page loads
        setInterval(() => this.detectMedia(), 3000);
    }

    async detectMedia() {
        const webview = this.app.tabs?.getActiveWebview();
        if (!webview || webview.tagName !== 'WEBVIEW') return;

        try {
            // Execute script in webview to find media elements
            const result = await webview.executeJavaScript(`
                (function() {
                    const media = [];
                    
                    // Find video elements
                    document.querySelectorAll('video').forEach((v, i) => {
                        if (v.src || v.currentSrc) {
                            media.push({
                                type: 'video',
                                src: v.src || v.currentSrc,
                                title: document.title + ' - Video ' + (i + 1),
                                duration: v.duration || 0
                            });
                        }
                        // Check source elements
                        v.querySelectorAll('source').forEach(s => {
                            if (s.src) {
                                media.push({
                                    type: 'video',
                                    src: s.src,
                                    title: document.title + ' - Video',
                                    duration: v.duration || 0
                                });
                            }
                        });
                    });

                    // Find audio elements
                    document.querySelectorAll('audio').forEach((a, i) => {
                        if (a.src || a.currentSrc) {
                            media.push({
                                type: 'audio',
                                src: a.src || a.currentSrc,
                                title: document.title + ' - Audio ' + (i + 1),
                                duration: a.duration || 0
                            });
                        }
                    });

                    // Find embedded players (iframes with common video hosts)
                    document.querySelectorAll('iframe').forEach(iframe => {
                        const src = iframe.src || '';
                        if (src.includes('youtube.com') || src.includes('vimeo.com') || src.includes('dailymotion.com')) {
                            media.push({
                                type: 'embed',
                                src: src,
                                title: document.title + ' - Embedded Video',
                                platform: src.includes('youtube') ? 'YouTube' : src.includes('vimeo') ? 'Vimeo' : 'Other'
                            });
                        }
                    });

                    return media;
                })();
            `);

            this.updateMediaList(result || []);
        } catch (e) {
            // Page might not be ready
        }
    }

    updateMediaList(media) {
        this.detectedMedia = media;
        const count = media.length;

        // Update button
        const btn = document.getElementById('mediaBtn');
        const countEl = btn.querySelector('.media-count');
        const oldCount = parseInt(countEl.textContent || '0');

        countEl.textContent = count;
        btn.classList.toggle('active', count > 0);

        // Notify if new media found
        if (count > oldCount && this.app.utilities?.showNotification) {
            this.app.utilities.showNotification(`🎬 ${count - oldCount} new media detected!`, 'info');
        }

        // Update panel
        const list = document.getElementById('mediaList');
        if (count === 0) {
            list.innerHTML = '<div class="empty-state">No media detected on this page</div>';
            return;
        }

        list.innerHTML = '';
        media.forEach((item, index) => {
            const el = document.createElement('div');
            el.className = 'media-item';

            const icon = item.type === 'video' ? '🎬' : item.type === 'audio' ? '🎵' : '📺';
            const duration = item.duration ? this.formatDuration(item.duration) : '';

            el.innerHTML = `
                <div class="media-icon">${icon}</div>
                <div class="media-info">
                    <div class="media-title">${item.title}</div>
                    <div class="media-meta">${item.type.toUpperCase()} ${duration ? '• ' + duration : ''}</div>
                </div>
                <div class="media-actions">
                    <button class="media-download" data-index="${index}" title="Download">⬇️</button>
                    ${item.type === 'video' ? `<button class="media-convert" data-index="${index}" title="Convert to MP3">🎵</button>` : ''}
                </div>
            `;

            el.querySelector('.media-download')?.addEventListener('click', () => {
                this.downloadMedia(item);
            });

            el.querySelector('.media-convert')?.addEventListener('click', () => {
                this.convertToMp3(item);
            });

            list.appendChild(el);
        });
    }

    formatDuration(seconds) {
        if (!seconds || !isFinite(seconds)) return '';
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }

    showMediaPanel() {
        this.detectMedia();
        this.panel.classList.toggle('open');
    }

    downloadMedia(item) {
        if (item.type === 'embed') {
            this.app.utilities?.showNotification('⚠️ Embedded videos require external tools to download', 'warning');
            return;
        }

        // Trigger download via Electron
        const link = document.createElement('a');
        link.href = item.src;
        link.download = item.title.replace(/[^a-z0-9]/gi, '_') + (item.type === 'video' ? '.mp4' : '.mp3');
        link.click();

        this.app.utilities?.showNotification(`⬇️ Downloading ${item.title}...`, 'info');
    }

    convertToMp3(item) {
        // Open the converter modal
        this.app.mediaConverter?.showConverter(item);
    }
}

export { MediaDetector };
