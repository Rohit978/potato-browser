import { AIEngine } from './ai-engine.js';

class AIAssistant {
  constructor(app) {
    this.app = app;
    this.aiEngine = new AIEngine();

    this.sidebar = document.getElementById('aiSidebar');
    this.messages = document.getElementById('aiMessages');
    this.input = document.getElementById('aiInput');
    this.sendBtn = document.getElementById('aiSendBtn');
    this.closeBtn = document.getElementById('aiCloseBtn');
    this.clearBtn = document.getElementById('aiClearBtn');
    this.voiceBtn = document.getElementById('aiVoiceBtn');
    this.statusBadge = document.getElementById('aiStatusBadge');
    this.suggestions = document.querySelectorAll('.ai-suggestion');

    this.isRecording = false;
    this.recognition = null;

    this.init();
  }

  init() {
    document.getElementById('aiBtn').addEventListener('click', () => {
      this.toggle();
    });

    this.closeBtn.addEventListener('click', () => {
      this.close();
    });

    this.clearBtn.addEventListener('click', () => {
      this.clearHistory();
    });

    this.voiceBtn.addEventListener('click', () => {
      this.toggleVoice();
    });

    this.sendBtn.addEventListener('click', () => {
      this.sendMessage();
    });

    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });

    // Auto-expand textarea
    this.input.addEventListener('input', () => {
      this.input.style.height = 'auto';
      this.input.style.height = (this.input.scrollHeight) + 'px';
    });

    this.suggestions.forEach(btn => {
      btn.addEventListener('click', () => {
        this.input.value = btn.dataset.query;
        this.sendMessage();
      });
    });

    // Quick Actions
    document.getElementById('aiSummarizeBtn').addEventListener('click', () => {
      this.handleQuickAction('summarize');
    });

    document.getElementById('aiExplainBtn').addEventListener('click', () => {
      this.handleQuickAction('explain');
    });

    // Workflows button is handled by AgenticWorkflows class


    // Update status and context
    setInterval(() => {
      this.updateContext();
      this.updateStatus();
    }, 2000);
  }

  toggle() {
    this.sidebar.classList.toggle('open');
    if (this.sidebar.classList.contains('open')) {
      this.input.focus();
      this.updateContext();
      this.updateStatus();
    }
  }

  close() {
    this.sidebar.classList.remove('open');
  }

  async sendMessage() {
    const query = this.input.value.trim();
    if (!query) return;

    this.addMessage(query, 'user');
    this.input.value = '';

    const typingId = this.showTyping();

    // Check for local commands first
    const commandResult = this.checkCommands(query);
    if (commandResult) {
      this.removeTyping(typingId);
      this.addMessage(commandResult, 'assistant');
      return;
    }

    // Get page context and call Llama 3
    const context = await this.getPageContent();
    const response = await this.aiEngine.generateResponse(query, context);

    this.removeTyping(typingId);
    this.addMessage(response, 'assistant');
  }

  addMessage(content, type) {
    const messageEl = document.createElement('div');
    messageEl.className = `ai-message ${type}`;

    // Simple markdown-ish bolding for Assistant messages
    let formattedContent = content;
    if (type === 'assistant') {
      formattedContent = content
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\n/g, '<br>');
    }

    messageEl.innerHTML = `
            <div class="message-avatar">${type === 'user' ? '👤' : '🥔'}</div>
            <div class="message-content">${formattedContent}</div>
        `;

    this.messages.appendChild(messageEl);
    this.messages.scrollTop = this.messages.scrollHeight;
  }

  clearHistory() {
    if (this.messages.children.length <= 1) return;

    if (confirm('Clear chat conversation?')) {
      const welcome = this.messages.children[0].cloneNode(true);
      this.messages.innerHTML = '';
      this.messages.appendChild(welcome);
    }
  }

  toggleVoice() {
    if (this.isRecording) {
      this.stopVoice();
    } else {
      this.startVoice();
    }
  }

  startVoice() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      this.app.utilities?.showNotification('Voice recognition not supported in this browser.', 'error');
      return;
    }

    this.recognition = new SpeechRecognition();
    this.recognition.continuous = false;
    this.recognition.interimResults = false;
    this.recognition.lang = 'en-US';

    this.recognition.onstart = () => {
      this.isRecording = true;
      this.voiceBtn.classList.add('active');
    };

    this.recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      this.input.value = transcript;
    };

    this.recognition.onerror = (e) => {
      this.stopVoice();
      console.error('Speech error:', e);
    };

    this.recognition.onend = () => {
      this.stopVoice();
    };

    this.recognition.start();
  }

  stopVoice() {
    if (this.recognition) {
      this.recognition.stop();
    }
    this.isRecording = false;
    this.voiceBtn.classList.remove('active');
  }

  updateStatus() {
    if (!this.statusBadge) return;

    const mode = this.aiEngine.getMode();
    this.statusBadge.className = `ai-status-badge ${mode}`;

    const statusLabel = this.statusBadge.querySelector('.status-text');
    if (statusLabel) {
      const labels = {
        'ollama': 'phi3:mini',
        'offline': 'Offline (Local)',
        'checking': 'Checking...'
      };
      statusLabel.textContent = labels[mode] || mode;
    }
  }

  showTyping() {
    const id = Date.now();
    const typingEl = document.createElement('div');
    typingEl.className = 'ai-message assistant typing';
    typingEl.id = `typing-${id}`;
    typingEl.innerHTML = `
            <div class="message-avatar">🥔</div>
            <div class="message-content">
                <div class="typing-indicator">
                    <span></span><span></span><span></span>
                </div>
            </div>
        `;
    this.messages.appendChild(typingEl);
    this.messages.scrollTop = this.messages.scrollHeight;
    return id;
  }

  removeTyping(id) {
    const el = document.getElementById(`typing-${id}`);
    if (el) el.remove();
  }

  updateContext() {
    if (!this.sidebar.classList.contains('open')) return;

    const tab = this.app.tabs?.getActiveTab();
    const contextUrl = document.getElementById('aiContextUrl');

    if (tab && contextUrl) {
      contextUrl.textContent = tab.url === 'newtab' ? 'New Tab' : tab.title || tab.url;
    }
  }

  async handleQuickAction(action) {
    const tab = this.app.tabs?.getActiveTab();
    if (!tab || tab.url === 'newtab') {
      this.addMessage("I need an active website to perform this action! 🥔", 'assistant');
      return;
    }

    this.addMessage(`${action === 'summarize' ? '📝 Summarize' : '💡 Explain'} this page`, 'user');
    const typingId = this.showTyping();

    const context = await this.getPageContent();
    const prompt = action === 'summarize'
      ? "Summarize this page content in 3 bullet points."
      : "Explain the main topic of this page succinctly.";

    const response = await this.aiEngine.generateResponse(prompt, context);
    this.removeTyping(typingId);
    this.addMessage(response, 'assistant');
  }

  async getPageContent() {
    return new Promise((resolve) => {
      const webview = this.app.tabs?.getActiveWebview();
      if (!webview || webview.tagName !== 'WEBVIEW') {
        resolve('No webview active.');
        return;
      }

      const handleResponse = (e) => {
        if (e.channel === 'page-content-response') {
          webview.removeEventListener('ipc-message', handleResponse);
          resolve(e.args[0]);
        }
      };

      webview.addEventListener('ipc-message', handleResponse);
      webview.send('get-page-content');

      setTimeout(() => {
        webview.removeEventListener('ipc-message', handleResponse);
        resolve('Content extraction timed out.');
      }, 3000);
    });
  }

  checkCommands(query) {
    const q = query.toLowerCase();

    // Helper to get current title
    const currentTab = this.app.tabs?.getActiveTab();
    const currentTitle = currentTab?.title || 'page';

    if (q.includes('new tab')) {
      this.app.tabs.createTab();
      this.aiEngine.memory.learn('action', 'opened new tab');
      return "New tab opened! 📁";
    }
    if (q.includes('bookmark this')) {
      this.app.bookmarks.addBookmark();
      this.aiEngine.memory.learn('interest', `bookmarked ${currentTitle}`);
      return "Saved to bookmarks! ⭐";
    }
    if (q.includes('clear history')) {
      this.app.history.clear();
      return "History cleared! 🧹";
    }
    if (q.includes('stop sakura')) {
      this.app.sakura?.stop();
      this.aiEngine.memory.learn('preference', 'stopped sakura animation');
      return "Sakura paused. 🌸";
    }
    if (q.includes('start sakura')) {
      this.app.sakura?.start();
      this.aiEngine.memory.learn('preference', 'started sakura animation');
      return "Sakura active! 🌸";
    }
    return null;
  }
}

export { AIAssistant };
