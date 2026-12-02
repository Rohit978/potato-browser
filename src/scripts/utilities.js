// POTATO Browser - Utilities (Find, QR, Reading Mode, Screenshot, Translate, Dark Mode)
class UtilityManager {
    constructor(app) {
        this.app = app;

        this.findBar = document.getElementById('findBar');
        this.findInput = document.getElementById('findInput');
        this.findCount = document.getElementById('findCount');
        this.qrModal = document.getElementById('qrModal');
        this.qrCanvas = document.getElementById('qrCanvas');
        this.qrUrl = document.getElementById('qrUrl');

        this.currentMatchIndex = 0;
        this.totalMatches = 0;

        this.init();
    }

    init() {
        // Find bar
        document.getElementById('findClose').addEventListener('click', () => {
            this.closeFindBar();
        });

        document.getElementById('findPrev').addEventListener('click', () => {
            this.findPrevious();
        });

        document.getElementById('findNext').addEventListener('click', () => {
            this.findNext();
        });

        this.findInput.addEventListener('input', () => {
            this.performFind();
        });

        this.findInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                if (e.shiftKey) {
                    this.findPrevious();
                } else {
                    this.findNext();
                }
            } else if (e.key === 'Escape') {
                this.closeFindBar();
            }
        });

        // QR Modal
        document.getElementById('qrClose').addEventListener('click', () => {
            this.closeQRModal();
        });

        this.qrModal.addEventListener('click', (e) => {
            if (e.target === this.qrModal) {
                this.closeQRModal();
            }
        });

        // Reading mode button
        document.getElementById('readingModeBtn').addEventListener('click', () => {
            this.toggleReadingMode();
        });

        // Screenshot button
        document.getElementById('screenshotBtn').addEventListener('click', () => {
            this.takeScreenshot();
        });

        // Translate button
        document.getElementById('translateBtn').addEventListener('click', () => {
            this.translatePage();
        });
    }

    // ===== Find in Page =====
    toggleFindBar() {
        if (this.findBar.classList.contains('open')) {
            this.closeFindBar();
        } else {
            this.openFindBar();
        }
    }

    openFindBar() {
        this.findBar.classList.add('open');
        this.findInput.focus();
        this.findInput.select();
    }

    closeFindBar() {
        this.findBar.classList.remove('open');
        this.findInput.value = '';
        this.clearHighlights();
    }

    performFind() {
        const query = this.findInput.value;
        const webview = this.app.tabs.getActiveWebview();

        if (!query || !webview) {
            this.findCount.textContent = '0/0';
            return;
        }

        webview.findInPage(query);

        webview.addEventListener('found-in-page', (e) => {
            if (e.result.finalUpdate) {
                this.totalMatches = e.result.matches;
                this.currentMatchIndex = e.result.activeMatchOrdinal;
                this.findCount.textContent = `${this.currentMatchIndex}/${this.totalMatches}`;
            }
        }, { once: true });
    }

    findNext() {
        const webview = this.app.tabs.getActiveWebview();
        if (webview && this.findInput.value) {
            webview.findInPage(this.findInput.value, { forward: true, findNext: true });
        }
    }

    findPrevious() {
        const webview = this.app.tabs.getActiveWebview();
        if (webview && this.findInput.value) {
            webview.findInPage(this.findInput.value, { forward: false, findNext: true });
        }
    }

    clearHighlights() {
        const webview = this.app.tabs.getActiveWebview();
        if (webview) {
            webview.stopFindInPage('clearSelection');
        }
    }

    // ===== QR Code =====
    showQRCode(url) {
        if (!url || url === 'newtab') {
            url = 'https://potato-browser.app';
        }

        this.qrUrl.textContent = url;
        this.generateQRCode(url);
        this.qrModal.classList.add('open');
    }

    closeQRModal() {
        this.qrModal.classList.remove('open');
    }

    generateQRCode(text) {
        const canvas = this.qrCanvas;
        const ctx = canvas.getContext('2d');
        const size = 200;
        canvas.width = size;
        canvas.height = size;

        // Simple QR-like pattern (placeholder - in production use a QR library)
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);

        ctx.fillStyle = '#000000';
        const cellSize = 8;
        const margin = 20;

        // Create a deterministic pattern from the text
        const hash = this.hashString(text);

        // Draw position detection patterns (corners)
        this.drawPositionPattern(ctx, margin, margin, cellSize);
        this.drawPositionPattern(ctx, size - margin - 7 * cellSize, margin, cellSize);
        this.drawPositionPattern(ctx, margin, size - margin - 7 * cellSize, cellSize);

        // Draw data pattern
        for (let i = 0; i < 15; i++) {
            for (let j = 0; j < 15; j++) {
                const x = margin + 20 + i * cellSize;
                const y = margin + 20 + j * cellSize;

                // Skip position pattern areas
                if ((i < 3 && j < 3) || (i > 11 && j < 3) || (i < 3 && j > 11)) continue;

                if ((hash[i % hash.length].charCodeAt(0) + j) % 3 === 0) {
                    ctx.fillRect(x, y, cellSize - 1, cellSize - 1);
                }
            }
        }

        // Draw center logo
        ctx.fillStyle = '#6366f1';
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, 15, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = '16px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🥔', size / 2, size / 2);
    }

    drawPositionPattern(ctx, x, y, cellSize) {
        // Outer square
        ctx.fillRect(x, y, 7 * cellSize, 7 * cellSize);
        // White inner
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + cellSize, y + cellSize, 5 * cellSize, 5 * cellSize);
        // Black center
        ctx.fillStyle = '#000000';
        ctx.fillRect(x + 2 * cellSize, y + 2 * cellSize, 3 * cellSize, 3 * cellSize);
    }

    hashString(str) {
        let hash = '';
        for (let i = 0; i < str.length; i++) {
            hash += String.fromCharCode((str.charCodeAt(i) * 31) % 256);
        }
        return hash.padEnd(20, 'x');
    }

    // ===== Reading Mode =====
    toggleReadingMode() {
        const webview = this.app.tabs.getActiveWebview();
        if (!webview) return;

        webview.executeJavaScript(`
      (function() {
        const existing = document.getElementById('potato-reader');
        if (existing) {
          existing.remove();
          document.body.style.overflow = '';
          return;
        }
        
        // Extract main content
        const article = document.querySelector('article') || 
                       document.querySelector('[role="main"]') ||
                       document.querySelector('main') ||
                       document.querySelector('.post-content') ||
                       document.querySelector('.article-content') ||
                       document.body;
        
        const title = document.querySelector('h1')?.textContent || document.title;
        const content = article.innerHTML;
        
        // Create reader overlay
        const reader = document.createElement('div');
        reader.id = 'potato-reader';
        reader.innerHTML = \`
          <style>
            #potato-reader {
              position: fixed;
              inset: 0;
              background: #1a1a2e;
              z-index: 999999;
              overflow-y: auto;
              padding: 60px 20px;
            }
            #potato-reader-content {
              max-width: 700px;
              margin: 0 auto;
              color: #e0e0e0;
              font-family: Georgia, serif;
              font-size: 18px;
              line-height: 1.8;
            }
            #potato-reader h1 {
              font-family: -apple-system, sans-serif;
              font-size: 32px;
              margin-bottom: 30px;
              color: #fff;
            }
            #potato-reader p {
              margin-bottom: 1.5em;
            }
            #potato-reader img {
              max-width: 100%;
              height: auto;
              border-radius: 8px;
              margin: 20px 0;
            }
            #potato-reader-close {
              position: fixed;
              top: 20px;
              right: 20px;
              width: 40px;
              height: 40px;
              background: rgba(255,255,255,0.1);
              border: none;
              border-radius: 50%;
              color: white;
              font-size: 20px;
              cursor: pointer;
              z-index: 1000000;
            }
            #potato-reader-close:hover {
              background: rgba(255,255,255,0.2);
            }
          </style>
          <button id="potato-reader-close" onclick="document.getElementById('potato-reader').remove(); document.body.style.overflow='';">×</button>
          <div id="potato-reader-content">
            <h1>\${title}</h1>
            \${content}
          </div>
        \`;
        
        document.body.appendChild(reader);
        document.body.style.overflow = 'hidden';
      })();
    `);
    }

    // ===== Screenshot =====
    async takeScreenshot() {
        const webview = this.app.tabs.getActiveWebview();
        if (!webview) return;

        try {
            const image = await webview.capturePage();
            const dataUrl = image.toDataURL();

            // Create download link
            const link = document.createElement('a');
            link.download = `screenshot-${Date.now()}.png`;
            link.href = dataUrl;
            link.click();

            // Show notification
            this.showNotification('Screenshot saved!');
        } catch (error) {
            console.error('Screenshot failed:', error);
            this.showNotification('Screenshot failed');
        }
    }

    // ===== Translate =====
    translatePage() {
        const tab = this.app.tabs.getActiveTab();
        if (!tab || tab.url === 'newtab') return;

        // Open in Google Translate
        const translateUrl = `https://translate.google.com/translate?sl=auto&tl=en&u=${encodeURIComponent(tab.url)}`;
        this.app.tabs.navigateActiveTab(translateUrl);
    }

    // ===== Dark Mode Injector =====
    toggleDarkMode() {
        const webview = this.app.tabs.getActiveWebview();
        if (!webview) return;

        webview.executeJavaScript(`
      (function() {
        const existing = document.getElementById('potato-dark-mode');
        if (existing) {
          existing.remove();
          return;
        }
        
        const style = document.createElement('style');
        style.id = 'potato-dark-mode';
        style.textContent = \`
          html {
            filter: invert(0.9) hue-rotate(180deg);
          }
          img, video, picture, canvas, [style*="background-image"] {
            filter: invert(1) hue-rotate(180deg);
          }
        \`;
        document.head.appendChild(style);
      })();
    `);
    }

    // ===== Helper =====
    showNotification(message) {
        const notification = document.createElement('div');
        notification.className = 'toast-notification';
        notification.textContent = message;
        notification.style.cssText = `
      position: fixed;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      background: var(--bg-elevated);
      color: var(--text-primary);
      padding: 12px 24px;
      border-radius: 8px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      z-index: 10000;
      animation: slideUp 0.3s ease;
    `;

        document.body.appendChild(notification);

        setTimeout(() => {
            notification.style.animation = 'fadeOut 0.3s ease forwards';
            setTimeout(() => notification.remove(), 300);
        }, 2000);
    }
}

export { UtilityManager };
