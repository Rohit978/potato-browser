// TESS Voice Widget - Floating Microphone Button + Wake Word
// Handles speech recognition and voice responses

class TessVoiceWidget {
    constructor() {
        this.isListening = false;
        this.isWakeWordMode = true; // Always listening for "Hey TESS"
        this.recognition = null;
        this.wakeWordRecognition = null;
        this.widget = null;

        this.init();
    }

    init() {
        // Create floating widget
        this.createWidget();

        // Initialize speech recognition
        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
            this.setupSpeechRecognition();
            this.setupWakeWordDetection();
        } else {
            console.warn('[TESS VOICE] Speech recognition not supported');
            this.updateStatus('unsupported');
        }
    }

    createWidget() {
        // Create floating container
        this.widget = document.createElement('div');
        this.widget.id = 'tess-voice-widget';
        this.widget.innerHTML = `
            <button id="tess-mic-btn" class="tess-mic-button" title="Talk to TESS">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                    <line x1="12" x2="12" y1="19" y2="22"/>
                </svg>
            </button>
            <div id="tess-voice-status" class="tess-voice-status">
                <span class="status-text">Say "Hey TESS"</span>
                <div class="waveform">
                    <div class="wave-bar" style="animation-delay: 0.1s"></div>
                    <div class="wave-bar" style="animation-delay: 0.2s"></div>
                    <div class="wave-bar" style="animation-delay: 0.3s"></div>
                    <div class="wave-bar" style="animation-delay: 0.4s"></div>
                    <div class="wave-bar" style="animation-delay: 0.5s"></div>
                </div>
            </div>
        `;

        // Add styles
        const style = document.createElement('style');
        style.textContent = `
            #tess-voice-widget {
                position: fixed;
                bottom: 24px;
                right: 24px;
                z-index: 99999;
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 12px;
                transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            }

            .tess-mic-button {
                width: 64px;
                height: 64px;
                border-radius: 50%;
                border: none;
                background: linear-gradient(135deg, rgba(139, 92, 246, 0.9), rgba(59, 130, 246, 0.9));
                color: white;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                box-shadow: 0 8px 32px rgba(139, 92, 246, 0.4);
                transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
                backdrop-filter: blur(10px);
                position: relative;
                overflow: hidden;
            }

            .tess-mic-button::before {
                content: '';
                position: absolute;
                inset: -4px;
                background: linear-gradient(135deg, #8b5cf6, #3b82f6);
                opacity: 0;
                transition: opacity 0.3s;
                border-radius: 50%;
                z-index: -1;
            }

            .tess-mic-button:hover {
                transform: translateY(-4px) scale(1.05);
                box-shadow: 0 12px 40px rgba(139, 92, 246, 0.6);
            }

            .tess-mic-button.listening {
                animation: tess-pulse 2s infinite;
                background: linear-gradient(135deg, #ef4444, #f97316);
                box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7);
            }

            @keyframes tess-pulse {
                0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7); }
                70% { transform: scale(1.1); box-shadow: 0 0 0 20px rgba(239, 68, 68, 0); }
                100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
            }

            /* Waveform Animation */
            .waveform {
                display: none;
                align-items: center;
                gap: 3px;
                height: 20px;
                margin-top: 8px;
            }

            .listening .waveform {
                display: flex;
            }

            .wave-bar {
                width: 3px;
                height: 100%;
                background: white;
                border-radius: 3px;
                animation: wave 1s ease-in-out infinite;
            }

            @keyframes wave {
                0%, 100% { height: 4px; }
                50% { height: 20px; }
            }

            .tess-voice-status {
                background: rgba(15, 15, 20, 0.85);
                backdrop-filter: blur(12px);
                padding: 10px 20px;
                border-radius: 24px;
                color: white;
                font-size: 13px;
                font-weight: 500;
                letter-spacing: 0.3px;
                box-shadow: 0 4px 15px rgba(0,0,0,0.2);
                opacity: 0;
                transform: translateY(10px);
                transition: all 0.4s cubic-bezier(0.165, 0.84, 0.44, 1);
                border: 1px solid rgba(255, 255, 255, 0.1);
            }

            .tess-voice-status.visible {
                opacity: 1;
                transform: translateY(0);
            }
        `;

        document.head.appendChild(style);
        document.body.appendChild(this.widget);

        // Attach click handler
        document.getElementById('tess-mic-btn').addEventListener('click', () => this.toggleListening());
    }

    setupSpeechRecognition() {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        this.recognition = new SpeechRecognition();
        this.recognition.continuous = false;
        this.recognition.interimResults = false;
        this.recognition.lang = 'en-US';

        this.recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            console.log('[TESS VOICE] Heard:', transcript);
            this.handleVoiceInput(transcript);
        };

        this.recognition.onerror = (event) => {
            console.error('[TESS VOICE] Recognition error:', event.error);
            this.stopListening();
        };

        this.recognition.onend = () => {
            if (this.isListening) {
                this.stopListening();
            }
        };
    }

    setupWakeWordDetection() {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        this.wakeWordRecognition = new SpeechRecognition();
        this.wakeWordRecognition.continuous = true;
        this.wakeWordRecognition.interimResults = true;
        this.wakeWordRecognition.lang = 'en-US';

        this.wakeWordRecognition.onresult = (event) => {
            for (let i = event.resultIndex; i < event.results.length; i++) {
                const transcript = event.results[i][0].transcript.toLowerCase();
                if (transcript.includes('hey tess') || transcript.includes('hey test') || transcript.includes('a tess')) {
                    console.log('[TESS VOICE] Wake word detected!');
                    this.wakeWordRecognition.stop();
                    this.startListening();
                    break;
                }
            }
        };

        this.wakeWordRecognition.onerror = (event) => {
            if (event.error !== 'no-speech') {
                console.error('[TESS VOICE] Wake word error:', event.error);
            }
        };

        this.wakeWordRecognition.onend = () => {
            // Restart wake word detection unless we're in active listening mode
            if (this.isWakeWordMode && !this.isListening) {
                setTimeout(() => {
                    try {
                        this.wakeWordRecognition.start();
                    } catch (e) { }
                }, 100);
            }
        };

        // Start wake word detection
        this.startWakeWordDetection();
    }

    startWakeWordDetection() {
        try {
            this.wakeWordRecognition.start();
            this.showStatus('Say "Hey TESS"');
            console.log('[TESS VOICE] Wake word detection active');
        } catch (e) {
            console.error('[TESS VOICE] Failed to start wake word:', e);
        }
    }

    toggleListening() {
        if (this.isListening) {
            this.stopListening();
        } else {
            this.startListening();
        }
    }

    startListening() {
        // Stop wake word detection temporarily
        try {
            this.wakeWordRecognition.stop();
        } catch (e) { }

        this.isListening = true;
        this.updateButtonState('listening');
        this.showStatus('Listening...');

        try {
            this.recognition.start();
        } catch (e) {
            console.error('[TESS VOICE] Failed to start recognition:', e);
            this.stopListening();
        }
    }

    stopListening() {
        this.isListening = false;
        this.updateButtonState('idle');

        try {
            this.recognition.stop();
        } catch (e) { }

        // Resume wake word detection
        setTimeout(() => this.startWakeWordDetection(), 500);
    }

    async handleVoiceInput(transcript) {
        this.updateButtonState('processing');
        this.showStatus('Processing...');

        // Enable voice responses for this interaction
        if (window.enableTessVoice) {
            window.enableTessVoice(true);
        }

        // Send to TESS AI
        if (typeof askAI === 'function') {
            await askAI(transcript);
        } else if (window.potato && window.potato.triggerTess) {
            window.potato.triggerTess(transcript);
        }

        this.updateButtonState('speaking');
        this.showStatus('TESS is responding...');

        // Disable voice mode after response is done (wait for audio to finish)
        setTimeout(() => {
            if (window.enableTessVoice) {
                window.enableTessVoice(false);
            }
            this.updateButtonState('idle');
            this.showStatus('Say "Hey TESS"');
        }, 5000);
    }

    updateButtonState(state) {
        const btn = document.getElementById('tess-mic-btn');
        if (!btn) return;

        btn.classList.remove('listening', 'processing', 'speaking');
        if (state !== 'idle') {
            btn.classList.add(state);
        }
    }

    showStatus(text) {
        const status = document.getElementById('tess-voice-status');
        if (!status) return;

        status.querySelector('.status-text').textContent = text;
        status.classList.add('visible');

        // Hide after 3 seconds if idle
        setTimeout(() => {
            if (!this.isListening) {
                status.classList.remove('visible');
            }
        }, 3000);
    }

    updateStatus(state) {
        if (state === 'unsupported') {
            this.showStatus('Voice not supported');
        }
    }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => new TessVoiceWidget());
} else {
    new TessVoiceWidget();
}
