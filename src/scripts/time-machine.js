// POTATO Browser - The Time Machine (Visual History with Branching)
class TimeMachine {
    constructor(app) {
        this.app = app;
        this.historyTree = [];
        this.screenshots = new Map();
        this.viewMode = 'timeline'; // 'timeline' or 'tree'

        this.init();
    }

    init() {
        this.createUI();
        this.setupScreenshotCapture();
    }

    createUI() {
        // Add Time Machine button
        const historyPanel = document.getElementById('historyPanel');
        if (historyPanel) {
            const header = historyPanel.querySelector('.panel-header');
            if (header) {
                const tmBtn = document.createElement('button');
                tmBtn.className = 'time-machine-btn';
                tmBtn.id = 'timeMachineBtn';
                tmBtn.textContent = '⏰ Time Machine';
                tmBtn.addEventListener('click', () => this.open());
                header.appendChild(tmBtn);

                const snapshotBtn = document.createElement('button');
                snapshotBtn.className = 'time-machine-btn snapshot-btn';
                snapshotBtn.id = 'snapshotBtn';
                snapshotBtn.textContent = '📸 Save Session';
                snapshotBtn.title = 'Take a snapshot of all open tabs';
                snapshotBtn.addEventListener('click', () => this.takeSessionSnapshot());
                header.appendChild(snapshotBtn);
            }
        }

        // Create Time Machine modal
        const modal = document.createElement('div');
        modal.className = 'modal time-machine-modal';
        modal.id = 'timeMachineModal';
        modal.innerHTML = `
            <div class="modal-content time-machine-content">
                <div class="modal-header">
                    <h2>⏰ The Time Machine</h2>
                    <div class="tm-view-toggle">
                        <button class="tm-view-btn active" data-view="timeline">📅 Timeline</button>
                        <button class="tm-view-btn" data-view="tree">🌳 Branch View</button>
                    </div>
                    <button class="modal-close" id="timeMachineClose">×</button>
                </div>
                <div class="modal-body tm-body">
                    <div class="tm-controls">
                        <input type="range" id="tmTimeSlider" min="0" max="100" value="100">
                        <div class="tm-time-labels">
                            <span>Past</span>
                            <span id="tmCurrentTime">Now</span>
                            <span>Now</span>
                        </div>
                    </div>
                    <div class="tm-viewport" id="tmViewport">
                        <canvas id="tmCanvas"></canvas>
                        <div class="tm-timeline" id="tmTimeline"></div>
                        <div class="tm-tree" id="tmTree"></div>
                    </div>
                    <div class="tm-details" id="tmDetails">
                        <div class="tm-screenshot-preview" id="tmScreenshot"></div>
                        <div class="tm-page-info" id="tmPageInfo">
                            <p class="tm-hint">Hover over a node to preview</p>
                        </div>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        // Event listeners
        document.getElementById('timeMachineClose').addEventListener('click', () => this.close());

        modal.querySelectorAll('.tm-view-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                modal.querySelectorAll('.tm-view-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.setViewMode(btn.dataset.view);
            });
        });

        document.getElementById('tmTimeSlider').addEventListener('input', (e) => {
            this.filterByTime(e.target.value);
        });
    }

    setupScreenshotCapture() {
        // Capture screenshot when page loads
        if (this.app.tabs) {
            const originalHandleNav = this.app.tabs.handleNavigation?.bind(this.app.tabs);
            if (originalHandleNav) {
                this.app.tabs.handleNavigation = (tabId, url) => {
                    originalHandleNav(tabId, url);
                    setTimeout(() => this.captureScreenshot(tabId, url), 2000);
                };
            }
        }
    }

    async captureScreenshot(tabId, url) {
        const webview = this.app.tabs?.tabs.get(tabId)?.webview;
        if (!webview) return;

        try {
            const image = await webview.capturePage();
            const thumbnail = image.resize({ width: 320, height: 180 });
            const dataUrl = thumbnail.toDataURL();

            // Store with history entry
            const entry = {
                id: Date.now(),
                tabId,
                url,
                title: this.app.tabs?.tabs.get(tabId)?.title || url,
                timestamp: new Date().toISOString(),
                screenshot: dataUrl,
                parentId: this.findParentId(tabId)
            };

            this.historyTree.push(entry);
            this.screenshots.set(entry.id, dataUrl);

            // Keep only last 100 entries
            if (this.historyTree.length > 100) {
                const removed = this.historyTree.shift();
                this.screenshots.delete(removed.id);
            }

            this.saveHistory();
        } catch (e) {
            // Screenshot capture may fail for some pages
            const entry = {
                id: Date.now(),
                tabId,
                url,
                title: this.app.tabs?.tabs.get(tabId)?.title || url,
                timestamp: new Date().toISOString(),
                screenshot: null,
                parentId: this.findParentId(tabId)
            };
            this.historyTree.push(entry);
        }
    }

    async takeSessionSnapshot() {
        if (!window.tabs || window.tabs.length === 0) return;

        const snapshot = {
            id: 'session_' + Date.now(),
            type: 'session',
            timestamp: new Date().toISOString(),
            tabs: window.tabs.map(t => ({ url: t.url, title: t.title })),
            title: `Session Snapshot (${window.tabs.length} tabs)`
        };

        this.historyTree.push(snapshot);
        this.saveHistory();

        if (this.app.utilities?.showNotification) {
            this.app.utilities.showNotification('📸 Session saved to Time Machine', 'success');
        }
    }

    restoreSession(snapshot) {
        if (!snapshot.tabs) return;

        if (confirm(`Restore this session? (Will open ${snapshot.tabs.length} tabs)`)) {
            snapshot.tabs.forEach(tab => {
                window.potato.newTab(tab.url);
            });
            this.close();
        }
    }

    findParentId(tabId) {
        // Find the most recent entry from the same tab or parent tab
        const recentFromTab = [...this.historyTree]
            .reverse()
            .find(e => e.tabId === tabId);
        return recentFromTab?.id || null;
    }

    open() {
        this.loadHistory();
        document.getElementById('timeMachineModal').classList.add('open');
        this.render();
    }

    close() {
        document.getElementById('timeMachineModal').classList.remove('open');
    }

    setViewMode(mode) {
        this.viewMode = mode;
        document.getElementById('tmTimeline').style.display = mode === 'timeline' ? 'flex' : 'none';
        document.getElementById('tmTree').style.display = mode === 'tree' ? 'block' : 'none';
        this.render();
    }

    render() {
        if (this.viewMode === 'timeline') {
            this.renderTimeline();
        } else {
            this.renderTree();
        }
    }

    renderTimeline() {
        const container = document.getElementById('tmTimeline');
        container.innerHTML = '';

        // Group by date
        const grouped = this.groupByDate(this.historyTree);

        Object.entries(grouped).forEach(([date, entries]) => {
            const dateGroup = document.createElement('div');
            dateGroup.className = 'tm-date-group';

            const dateLabel = document.createElement('div');
            dateLabel.className = 'tm-date-label';
            dateLabel.textContent = date;
            dateGroup.appendChild(dateLabel);

            const entriesContainer = document.createElement('div');
            entriesContainer.className = 'tm-entries';

            entries.forEach(entry => {
                const node = this.createTimelineNode(entry);
                entriesContainer.appendChild(node);
            });

            dateGroup.appendChild(entriesContainer);
            container.appendChild(dateGroup);
        });
    }

    createTimelineNode(entry) {
        const node = document.createElement('div');
        node.className = 'tm-node';
        node.dataset.id = entry.id;

        const time = new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        node.innerHTML = `
            <div class="tm-node-thumb">
                ${entry.screenshot
                ? `<img src="${entry.screenshot}" alt="">`
                : `<div class="tm-node-placeholder">📄</div>`}
            </div>
            <div class="tm-node-info">
                <div class="tm-node-title">${this.truncate(entry.title, 30)}</div>
                <div class="tm-node-time">${time}</div>
            </div>
        `;

        node.addEventListener('mouseenter', () => this.showPreview(entry));
        node.addEventListener('click', () => this.navigateTo(entry));

        return node;
    }

    renderTree() {
        const container = document.getElementById('tmTree');
        container.innerHTML = '';

        // Build tree structure
        const roots = this.historyTree.filter(e => !e.parentId);
        const childMap = new Map();

        this.historyTree.forEach(entry => {
            if (entry.parentId) {
                if (!childMap.has(entry.parentId)) {
                    childMap.set(entry.parentId, []);
                }
                childMap.get(entry.parentId).push(entry);
            }
        });

        // Render tree recursively
        const renderBranch = (entry, depth = 0) => {
            const branch = document.createElement('div');
            branch.className = 'tm-branch';
            branch.style.marginLeft = `${depth * 40}px`;

            const node = document.createElement('div');
            node.className = 'tm-tree-node';
            node.innerHTML = `
                <div class="tm-tree-connector"></div>
                <div class="tm-tree-thumb">
                    ${entry.screenshot
                    ? `<img src="${entry.screenshot}" alt="">`
                    : `<div class="tm-node-placeholder">📄</div>`}
                </div>
                <div class="tm-tree-info">
                    <div class="tm-node-title">${this.truncate(entry.title, 25)}</div>
                    <div class="tm-node-url">${this.truncate(entry.url, 40)}</div>
                </div>
            `;

            node.addEventListener('mouseenter', () => this.showPreview(entry));
            node.addEventListener('click', () => this.navigateTo(entry));
            branch.appendChild(node);

            // Render children
            const children = childMap.get(entry.id) || [];
            children.forEach(child => {
                branch.appendChild(renderBranch(child, depth + 1));
            });

            return branch;
        };

        if (roots.length === 0 && this.historyTree.length > 0) {
            // No clear roots, show all as flat tree
            this.historyTree.slice(-20).forEach(entry => {
                container.appendChild(renderBranch(entry, 0));
            });
        } else {
            roots.slice(-10).forEach(root => {
                container.appendChild(renderBranch(root, 0));
            });
        }
    }

    showPreview(entry) {
        const screenshot = document.getElementById('tmScreenshot');
        const info = document.getElementById('tmPageInfo');

        if (entry.screenshot) {
            screenshot.innerHTML = `<img src="${entry.screenshot}" alt="">`;
        } else {
            screenshot.innerHTML = '<div class="tm-no-preview">No preview available</div>';
        }

        const time = new Date(entry.timestamp).toLocaleString();

        if (entry.type === 'session') {
            info.innerHTML = `
                <h4>📁 ${entry.title}</h4>
                <p class="tm-timestamp">📅 ${time}</p>
                <div class="tm-session-tabs">
                    ${entry.tabs.slice(0, 5).map(t => `<div>• ${this.truncate(t.title, 40)}</div>`).join('')}
                    ${entry.tabs.length > 5 ? `<div class="tm-more">+ ${entry.tabs.length - 5} more...</div>` : ''}
                </div>
                <button class="tm-restore-btn">Restore all tabs →</button>
            `;
            info.querySelector('.tm-restore-btn').addEventListener('click', () => this.restoreSession(entry));
        } else {
            info.innerHTML = `
                <h4>${entry.title}</h4>
                <p class="tm-url">${entry.url}</p>
                <p class="tm-timestamp">📅 ${time}</p>
                <button class="tm-go-btn">Go to this page →</button>
            `;
            info.querySelector('.tm-go-btn').addEventListener('click', () => this.navigateTo(entry));
        }
    }

    navigateTo(entry) {
        this.app.tabs?.navigateActiveTab(entry.url);
        this.close();
    }

    filterByTime(value) {
        const percent = parseInt(value);
        const total = this.historyTree.length;
        const showCount = Math.ceil((percent / 100) * total);

        const nodes = document.querySelectorAll('.tm-node, .tm-branch');
        nodes.forEach((node, i) => {
            node.style.opacity = i < total - showCount ? '0.3' : '1';
        });

        if (this.historyTree.length > 0) {
            const targetIndex = Math.min(showCount - 1, this.historyTree.length - 1);
            const entry = this.historyTree[this.historyTree.length - 1 - targetIndex];
            if (entry) {
                const time = new Date(entry.timestamp).toLocaleString();
                document.getElementById('tmCurrentTime').textContent = time;
            }
        }
    }

    groupByDate(entries) {
        const groups = {};
        entries.forEach(entry => {
            const date = new Date(entry.timestamp).toLocaleDateString([], {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric'
            });
            if (!groups[date]) groups[date] = [];
            groups[date].push(entry);
        });
        return groups;
    }

    truncate(str, len) {
        if (!str) return '';
        return str.length > len ? str.substring(0, len) + '...' : str;
    }

    saveHistory() {
        // Save without screenshots (too large for localStorage)
        const toSave = this.historyTree.map(e => ({ ...e, screenshot: null }));
        localStorage.setItem('potato_time_machine', JSON.stringify(toSave.slice(-50)));
    }

    loadHistory() {
        try {
            const saved = JSON.parse(localStorage.getItem('potato_time_machine') || '[]');
            // Merge with current session
            const existingIds = new Set(this.historyTree.map(e => e.id));
            saved.forEach(entry => {
                if (!existingIds.has(entry.id)) {
                    this.historyTree.unshift(entry);
                }
            });
        } catch (e) { }
    }
}

export { TimeMachine };
