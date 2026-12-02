// POTATO Browser - New Tab Page

class NewTabPage {
  constructor(app) {
    this.app = app;
  }

  getHTML() {
    return `
      <div class="newtab-page">
        <div class="newtab-background"></div>
        
        <div class="newtab-content">
          <div class="newtab-logo">
            <span class="logo-emoji">🥔</span>
            <h1 class="logo-text">POTATO</h1>
            <p class="logo-tagline">Fast. Private. Smart.</p>
          </div>
          
          <div class="newtab-search">
            <div class="search-box">
              <svg class="search-icon" width="20" height="20" viewBox="0 0 24 24" fill="none">
                <circle cx="11" cy="11" r="8" stroke="currentColor" stroke-width="2"/>
                <path d="M21 21L16.65 16.65" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
              </svg>
              <input type="text" class="search-input" placeholder="Search the web or enter URL..." autofocus>
              <button class="search-btn">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <path d="M5 12H19M19 12L12 5M19 12L12 19" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </button>
            </div>
          </div>
          
          <div class="newtab-shortcuts">
            <h3>Quick Links</h3>
            <div class="shortcuts-grid" id="shortcutsGrid"></div>
          </div>
          
          <div class="newtab-widgets">
            <div class="widget clock-widget">
              <div class="clock-time" id="clockTime">00:00</div>
              <div class="clock-date" id="clockDate">Loading...</div>
            </div>
          </div>
        </div>
        
        <div class="newtab-footer">
          <span>🛡️ <span id="footerAdCount">0</span> ads blocked</span>
          <span>|</span>
          <span>POTATO Browser v1.0</span>
        </div>
      </div>
      
      <style>
        .newtab-page {
          position: absolute;
          inset: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, #0f0f1a 0%, #1a1a2e 50%, #16213e 100%);
          overflow: hidden;
        }
        
        .newtab-background {
          position: absolute;
          inset: 0;
          background: 
            radial-gradient(ellipse at 20% 80%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
            radial-gradient(ellipse at 80% 20%, rgba(139, 92, 246, 0.15) 0%, transparent 50%),
            radial-gradient(ellipse at 50% 50%, rgba(236, 72, 153, 0.08) 0%, transparent 60%);
          animation: bgPulse 10s ease-in-out infinite;
        }
        
        @keyframes bgPulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.7; }
        }
        
        .newtab-content {
          position: relative;
          z-index: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 40px;
          padding: 40px;
          max-width: 800px;
          width: 100%;
        }
        
        .newtab-logo {
          text-align: center;
          animation: fadeInUp 0.6s ease;
        }
        
        @keyframes fadeInUp {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        
        .logo-emoji {
          font-size: 64px;
          display: block;
          margin-bottom: 10px;
          filter: drop-shadow(0 4px 20px rgba(255, 200, 100, 0.3));
        }
        
        .logo-text {
          font-size: 48px;
          font-weight: 700;
          background: linear-gradient(135deg, #fff 0%, #a0a0b0 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
          margin: 0;
          letter-spacing: 8px;
        }
        
        .logo-tagline {
          color: var(--text-secondary);
          font-size: 14px;
          margin-top: 8px;
          letter-spacing: 2px;
        }
        
        .newtab-search {
          width: 100%;
          max-width: 600px;
          animation: fadeInUp 0.6s ease 0.1s both;
        }
        
        .search-box {
          display: flex;
          align-items: center;
          gap: 12px;
          background: rgba(255, 255, 255, 0.05);
          backdrop-filter: blur(20px);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 16px;
          padding: 16px 20px;
          transition: all 0.3s ease;
        }
        
        .search-box:focus-within {
          background: rgba(255, 255, 255, 0.08);
          border-color: var(--accent);
          box-shadow: 0 0 0 4px var(--accent-glow), 0 8px 32px rgba(0, 0, 0, 0.3);
        }
        
        .search-icon {
          color: var(--text-tertiary);
          flex-shrink: 0;
        }
        
        .search-box .search-input {
          flex: 1;
          background: transparent;
          border: none;
          font-size: 16px;
          color: var(--text-primary);
          outline: none;
        }
        
        .search-box .search-input::placeholder {
          color: var(--text-tertiary);
        }
        
        .search-btn {
          width: 40px;
          height: 40px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: var(--accent);
          color: white;
          border-radius: 12px;
          transition: all 0.2s ease;
        }
        
        .search-btn:hover {
          background: var(--accent-hover);
          transform: scale(1.05);
        }
        
        .newtab-shortcuts {
          width: 100%;
          animation: fadeInUp 0.6s ease 0.2s both;
        }
        
        .newtab-shortcuts h3 {
          color: var(--text-secondary);
          font-size: 12px;
          font-weight: 500;
          text-transform: uppercase;
          letter-spacing: 1px;
          margin-bottom: 16px;
          text-align: center;
        }
        
        .shortcuts-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
          gap: 12px;
          max-width: 500px;
          margin: 0 auto;
        }
        
        .shortcut {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          padding: 16px 12px;
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.05);
          border-radius: 12px;
          cursor: pointer;
          transition: all 0.2s ease;
        }
        
        .shortcut:hover {
          background: rgba(255, 255, 255, 0.08);
          border-color: rgba(255, 255, 255, 0.1);
          transform: translateY(-2px);
        }
        
        .shortcut-icon {
          width: 40px;
          height: 40px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: var(--bg-elevated);
          border-radius: 10px;
          font-size: 20px;
        }
        
        .shortcut-icon img {
          width: 24px;
          height: 24px;
          border-radius: 4px;
        }
        
        .shortcut-title {
          font-size: 12px;
          color: var(--text-secondary);
          text-align: center;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 80px;
        }
        
        .newtab-widgets {
          animation: fadeInUp 0.6s ease 0.3s both;
        }
        
        .widget {
          background: rgba(255, 255, 255, 0.03);
          backdrop-filter: blur(10px);
          border: 1px solid rgba(255, 255, 255, 0.05);
          border-radius: 16px;
          padding: 20px 30px;
          text-align: center;
        }
        
        .clock-time {
          font-size: 48px;
          font-weight: 300;
          color: var(--text-primary);
          letter-spacing: 2px;
        }
        
        .clock-date {
          font-size: 14px;
          color: var(--text-secondary);
          margin-top: 4px;
        }
        
        .newtab-footer {
          position: absolute;
          bottom: 20px;
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 12px;
          color: var(--text-tertiary);
        }
      </style>
    `;
  }

  attachEvents(container) {
    const searchInput = container.querySelector('.search-input');
    const searchBtn = container.querySelector('.search-btn');
    const shortcutsGrid = container.querySelector('#shortcutsGrid');

    // Search functionality
    const performSearch = () => {
      const query = searchInput.value.trim();
      if (query) {
        this.app.tabs.navigateActiveTab(query);
      }
    };

    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        performSearch();
      }
    });

    searchBtn.addEventListener('click', performSearch);

    // Render shortcuts
    this.renderShortcuts(shortcutsGrid);

    // Start clock
    this.startClock(container);

    // Update ad count
    container.querySelector('#footerAdCount').textContent = this.app.blockedAdsCount || 0;
  }

  renderShortcuts(grid) {
    const bookmarks = this.app.bookmarks.getAll().slice(0, 6);

    const defaultShortcuts = [
      { title: 'Google', url: 'https://google.com', icon: '🔍' },
      { title: 'YouTube', url: 'https://youtube.com', icon: '▶️' },
      { title: 'GitHub', url: 'https://github.com', icon: '💻' },
      { title: 'Reddit', url: 'https://reddit.com', icon: '🔶' },
    ];

    const shortcuts = bookmarks.length > 0 ? bookmarks : defaultShortcuts;

    grid.innerHTML = shortcuts.map(s => `
      <div class="shortcut" data-url="${s.url}">
        <div class="shortcut-icon">
          ${s.favicon
        ? `<img src="${s.favicon}" onerror="this.parentElement.textContent='🌐'">`
        : s.icon || '🌐'
      }
        </div>
        <span class="shortcut-title">${s.title}</span>
      </div>
    `).join('');

    grid.querySelectorAll('.shortcut').forEach(shortcut => {
      shortcut.addEventListener('click', () => {
        this.app.tabs.navigateActiveTab(shortcut.dataset.url);
      });
    });
  }

  startClock(container) {
    const updateClock = () => {
      const now = new Date();
      const timeEl = container.querySelector('#clockTime');
      const dateEl = container.querySelector('#clockDate');

      if (timeEl) {
        timeEl.textContent = now.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true
        });
      }

      if (dateEl) {
        dateEl.textContent = now.toLocaleDateString('en-US', {
          weekday: 'long',
          month: 'long',
          day: 'numeric'
        });
      }
    };

    updateClock();
    setInterval(updateClock, 1000);
  }
}

export { NewTabPage };
