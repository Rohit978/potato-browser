// POTATO Browser - Voice Commands
class VoiceCommands {
    constructor(app) {
        this.app = app;
        this.recognition = null;
        this.isListening = false;

        this.init();
    }

    init() {
        if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
            console.log('Voice commands not supported in this browser');
            return;
        }

        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        this.recognition = new SpeechRecognition();
        this.recognition.continuous = false;
        this.recognition.interimResults = false;
        this.recognition.lang = 'en-US';

        this.recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript.toLowerCase();
            this.processCommand(transcript);
        };

        this.recognition.onerror = (event) => {
            console.error('Voice recognition error:', event.error);
            this.isListening = false;
            this.updateButton();
        };

        this.recognition.onend = () => {
            this.isListening = false;
            this.updateButton();
        };

        // Add voice button
        const voiceBtn = document.createElement('button');
        voiceBtn.className = 'nav-btn voice-btn';
        voiceBtn.id = 'voiceBtn';
        voiceBtn.title = 'Voice Commands';
        voiceBtn.innerHTML = `
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M12 1C10.34 1 9 2.34 9 4V12C9 13.66 10.34 15 12 15C13.66 15 15 13.66 15 12V4C15 2.34 13.66 1 12 1Z" stroke="currentColor" stroke-width="2"/>
                <path d="M19 10V12C19 15.87 15.87 19 12 19C8.13 19 5 15.87 5 12V10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                <path d="M12 19V23" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            </svg>
        `;
        voiceBtn.addEventListener('click', () => this.toggle());

        const navActions = document.querySelector('.nav-actions');
        navActions.insertBefore(voiceBtn, navActions.children[2]);
    }

    toggle() {
        if (!this.recognition) {
            this.app.utilities?.showNotification('🎤 Voice not supported', 'warning');
            return;
        }

        if (this.isListening) {
            this.recognition.stop();
        } else {
            this.recognition.start();
            this.isListening = true;
            this.app.utilities?.showNotification('🎤 Listening... Say a command', 'info');
        }
        this.updateButton();
    }

    updateButton() {
        const btn = document.getElementById('voiceBtn');
        if (btn) {
            btn.classList.toggle('active', this.isListening);
        }
    }

    processCommand(transcript) {
        this.app.utilities?.showNotification(`🎤 "${transcript}"`, 'info');

        // Command matching
        if (transcript.includes('new tab')) {
            this.app.tabs.createTab();
            this.speak('Opening new tab');
        } else if (transcript.includes('close tab')) {
            this.app.tabs.closeTab(this.app.tabs.activeTabId);
            this.speak('Tab closed');
        } else if (transcript.includes('bookmark')) {
            this.app.bookmarks.toggleBookmark();
            this.speak('Bookmarked');
        } else if (transcript.includes('go back')) {
            this.app.navigation.goBack();
            this.speak('Going back');
        } else if (transcript.includes('go forward')) {
            this.app.navigation.goForward();
            this.speak('Going forward');
        } else if (transcript.includes('refresh')) {
            this.app.navigation.refresh();
            this.speak('Refreshing');
        } else if (transcript.includes('zen mode')) {
            this.app.zenMode?.toggle();
            this.speak('Zen mode toggled');
        } else if (transcript.includes('open') && transcript.includes('youtube')) {
            this.app.tabs.navigateActiveTab('https://youtube.com');
            this.speak('Opening YouTube');
        } else if (transcript.includes('open') && transcript.includes('google')) {
            this.app.tabs.navigateActiveTab('https://google.com');
            this.speak('Opening Google');
        } else if (transcript.includes('incognito')) {
            if (window.potato.newIncognitoWindow) {
                window.potato.newIncognitoWindow();
                this.speak('Opening new incognito window');
            }
        } else if (transcript.includes('screenshot')) {
            if (window.potato.captureScreen) {
                window.potato.captureScreen().then(image => {
                    this.speak('Screenshot captured');
                    // Handle image (usually it's saved by main.js or returned)
                });
            }
        } else if (transcript.includes('search for')) {
            const query = transcript.replace('search for', '').trim();
            this.app.tabs.navigateActiveTab(query);
            this.speak(`Searching for ${query}`);
        } else {
            this.speak("I didn't understand that command");
        }
    }

    speak(text) {
        if ('speechSynthesis' in window) {
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.rate = 1.1;
            utterance.pitch = 1;
            speechSynthesis.speak(utterance);
        }
    }
}

export { VoiceCommands };
