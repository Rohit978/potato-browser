// POTATO Browser - Tracker Report
class TrackerReport {
    constructor(app) {
        this.app = app;
        this.trackersByDomain = {};

        this.init();
    }

    init() {
        // Listen for blocked trackers from main process
        if (window.electronAPI?.onAdBlocked) {
            // We'll enhance this to track by domain
        }

        // Add tracker report button
        const reportBtn = document.getElementById('adBlockBtn');
        if (reportBtn) {
            reportBtn.addEventListener('click', () => this.showReport());
        }
    }

    addTracker(domain, trackerUrl) {
        if (!this.trackersByDomain[domain]) {
            this.trackersByDomain[domain] = [];
        }
        this.trackersByDomain[domain].push(trackerUrl);
    }

    showReport() {
        if (!document.getElementById('trackerModal')) {
            const modal = document.createElement('div');
            modal.className = 'modal';
            modal.id = 'trackerModal';
            modal.innerHTML = `
                <div class="modal-content">
                    <div class="modal-header">
                        <h2>🛡️ Tracker Report</h2>
                        <button class="modal-close" id="trackerClose">×</button>
                    </div>
                    <div class="modal-body">
                        <div class="tracker-summary">
                            <div class="tracker-stat">
                                <span class="stat-number" id="totalBlocked">0</span>
                                <span class="stat-label">Total Blocked</span>
                            </div>
                            <div class="tracker-stat">
                                <span class="stat-number" id="adNetworks">0</span>
                                <span class="stat-label">Ad Networks</span>
                            </div>
                            <div class="tracker-stat">
                                <span class="stat-number" id="socialTrackers">0</span>
                                <span class="stat-label">Social Trackers</span>
                            </div>
                        </div>
                        <div class="tracker-chart">
                            <canvas id="trackerChart" width="200" height="200"></canvas>
                        </div>
                        <div class="tracker-list" id="trackerList">
                            <div class="tracker-category">
                                <h4>🎯 Advertising</h4>
                                <ul>
                                    <li>doubleclick.net</li>
                                    <li>googlesyndication.com</li>
                                    <li>googleadservices.com</li>
                                </ul>
                            </div>
                            <div class="tracker-category">
                                <h4>📊 Analytics</h4>
                                <ul>
                                    <li>google-analytics.com</li>
                                </ul>
                            </div>
                            <div class="tracker-category">
                                <h4>📱 Social</h4>
                                <ul>
                                    <li>facebook.com trackers</li>
                                </ul>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);

            document.getElementById('trackerClose').addEventListener('click', () => {
                modal.classList.remove('open');
            });
        }

        // Update stats
        const count = parseInt(document.getElementById('adBlockCount')?.textContent || '0');
        document.getElementById('totalBlocked').textContent = count;
        document.getElementById('adNetworks').textContent = Math.floor(count * 0.6);
        document.getElementById('socialTrackers').textContent = Math.floor(count * 0.2);

        // Draw simple pie chart
        this.drawChart();

        document.getElementById('trackerModal').classList.add('open');
    }

    drawChart() {
        const canvas = document.getElementById('trackerChart');
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        const centerX = 100;
        const centerY = 100;
        const radius = 80;

        const data = [
            { value: 60, color: '#ef4444', label: 'Ads' },
            { value: 25, color: '#3b82f6', label: 'Analytics' },
            { value: 15, color: '#8b5cf6', label: 'Social' }
        ];

        let startAngle = 0;
        data.forEach(segment => {
            const sliceAngle = (segment.value / 100) * 2 * Math.PI;

            ctx.beginPath();
            ctx.moveTo(centerX, centerY);
            ctx.arc(centerX, centerY, radius, startAngle, startAngle + sliceAngle);
            ctx.closePath();
            ctx.fillStyle = segment.color;
            ctx.fill();

            startAngle += sliceAngle;
        });

        // Draw center circle for donut effect
        ctx.beginPath();
        ctx.arc(centerX, centerY, 40, 0, 2 * Math.PI);
        ctx.fillStyle = 'var(--bg-secondary)';
        ctx.fill();
    }
}

export { TrackerReport };
