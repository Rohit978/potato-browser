// POTATO Browser - Media Converter (Video to MP3)
class MediaConverter {
    constructor(app) {
        this.app = app;
        this.isConverting = false;

        this.init();
    }

    init() {
        this.createModal();
    }

    createModal() {
        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'converterModal';
        modal.innerHTML = `
            <div class="modal-content" style="max-width: 500px;">
                <div class="modal-header">
                    <h2>🎵 Video to MP3 Converter</h2>
                    <button class="modal-close" id="converterClose">×</button>
                </div>
                <div class="modal-body">
                    <div class="converter-source" id="converterSource">
                        <div class="source-icon">🎬</div>
                        <div class="source-info">
                            <div class="source-title" id="sourceTitle">No video selected</div>
                            <div class="source-meta" id="sourceMeta">Select a video to convert</div>
                        </div>
                    </div>

                    <div class="converter-options">
                        <h4>Output Settings</h4>
                        <div class="option-row">
                            <label>Quality</label>
                            <select id="audioQuality">
                                <option value="320">320 kbps (Best)</option>
                                <option value="256">256 kbps (High)</option>
                                <option value="192" selected>192 kbps (Good)</option>
                                <option value="128">128 kbps (Standard)</option>
                            </select>
                        </div>
                        <div class="option-row">
                            <label>Filename</label>
                            <input type="text" id="outputFilename" placeholder="output.mp3">
                        </div>
                    </div>

                    <div class="converter-progress" id="converterProgress" style="display: none;">
                        <div class="progress-bar-container">
                            <div class="progress-bar" id="conversionProgress"></div>
                        </div>
                        <div class="progress-text" id="progressText">Preparing...</div>
                    </div>

                    <div class="converter-actions">
                        <button class="primary-btn" id="startConversion">🎵 Convert to MP3</button>
                        <button class="danger-btn" id="cancelConversion" style="display: none;">Cancel</button>
                    </div>

                    <div class="converter-note">
                        <p>⚠️ <strong>Note:</strong> Full audio extraction requires FFmpeg. 
                        This demo simulates the conversion process. For production use, 
                        integrate with a backend service or native FFmpeg bindings.</p>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        document.getElementById('converterClose').addEventListener('click', () => {
            this.hideConverter();
        });

        document.getElementById('startConversion').addEventListener('click', () => {
            this.startConversion();
        });

        document.getElementById('cancelConversion').addEventListener('click', () => {
            this.cancelConversion();
        });
    }

    showConverter(mediaItem) {
        this.currentMedia = mediaItem;

        document.getElementById('sourceTitle').textContent = mediaItem?.title || 'Video';
        document.getElementById('sourceMeta').textContent = mediaItem?.src ?
            new URL(mediaItem.src).hostname : 'No source';

        const filename = (mediaItem?.title || 'audio').replace(/[^a-z0-9]/gi, '_') + '.mp3';
        document.getElementById('outputFilename').value = filename;

        document.getElementById('converterModal').classList.add('open');
    }

    hideConverter() {
        document.getElementById('converterModal').classList.remove('open');
        this.resetProgress();
    }

    async startConversion() {
        if (!this.currentMedia) {
            this.app.utilities?.showNotification('No video selected!', 'warning');
            return;
        }

        this.isConverting = true;

        // Show progress UI
        document.getElementById('converterProgress').style.display = 'block';
        document.getElementById('startConversion').style.display = 'none';
        document.getElementById('cancelConversion').style.display = 'inline-block';

        // Simulate conversion stages
        const stages = [
            { progress: 10, text: 'Analyzing video stream...' },
            { progress: 25, text: 'Extracting audio track...' },
            { progress: 45, text: 'Encoding to MP3...' },
            { progress: 70, text: 'Applying quality settings...' },
            { progress: 90, text: 'Finalizing...' },
            { progress: 100, text: 'Complete!' }
        ];

        for (const stage of stages) {
            if (!this.isConverting) break;

            await this.updateProgress(stage.progress, stage.text);
            await this.delay(800 + Math.random() * 500);
        }

        if (this.isConverting) {
            this.completeConversion();
        }
    }

    updateProgress(percent, text) {
        return new Promise(resolve => {
            document.getElementById('conversionProgress').style.width = `${percent}%`;
            document.getElementById('progressText').textContent = text;
            setTimeout(resolve, 100);
        });
    }

    completeConversion() {
        this.isConverting = false;

        const filename = document.getElementById('outputFilename').value || 'audio.mp3';

        // In a real implementation, this would trigger the actual file download
        // For demo, we show a success message
        this.app.utilities?.showNotification(`✅ Converted! File: ${filename}`, 'success');

        // Reset after delay
        setTimeout(() => {
            this.hideConverter();
        }, 2000);
    }

    cancelConversion() {
        this.isConverting = false;
        this.resetProgress();
        this.app.utilities?.showNotification('Conversion cancelled', 'info');
    }

    resetProgress() {
        document.getElementById('converterProgress').style.display = 'none';
        document.getElementById('conversionProgress').style.width = '0%';
        document.getElementById('progressText').textContent = 'Preparing...';
        document.getElementById('startConversion').style.display = 'inline-block';
        document.getElementById('cancelConversion').style.display = 'none';
    }

    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

export { MediaConverter };
