// TESS Dashboard Page - JavaScript
// Standalone version without ES module imports

class TessDashboard {
    constructor() {
        this.currentSection = 'home';
        this.aiEngine = null;

        this.init();
    }

    async init() {
        // Initialize Lucide icons
        if (window.lucide) {
            lucide.createIcons();
        }

        // Wait for AIEngine to be available from scripts
        await this.initAI();

        this.setupNavigation();
        this.setupChat();
        this.setupQuickActions();
        this.setupSettings();
        this.loadData();
        this.updateStats();
        this.checkAIStatus();
        this.startReminderChecker(); // Check for due reminders
    }

    // Reminder notification checker
    startReminderChecker() {
        setInterval(() => {
            this.checkReminders();
        }, 5000); // Check every 5 seconds

        // Initial check
        this.checkReminders();
    }

    checkReminders() {
        try {
            let reminders = JSON.parse(localStorage.getItem('tess_reminders') || '[]');
            const now = Date.now();
            let updated = false;

            reminders.forEach(reminder => {
                if (!reminder.notified && reminder.triggerTime <= now) {
                    // Fire notification
                    this.showReminderNotification(reminder);
                    reminder.notified = true;
                    updated = true;
                }
            });

            if (updated) {
                localStorage.setItem('tess_reminders', JSON.stringify(reminders));
                this.loadReminders();
                this.updateStats();
            }
        } catch (e) {
            console.error('Reminder check failed:', e);
        }
    }

    showReminderNotification(reminder) {
        // Show in-page notification
        this.addMessage(`🔔 **Reminder!**\n\n${reminder.task}\n\n*Set earlier today*`, 'tess');

        // Switch to chat to show the notification
        this.switchSection('chat');
        document.querySelectorAll('.nav-item').forEach(nav => {
            nav.classList.toggle('active', nav.dataset.section === 'chat');
        });

        // Try browser notification too
        if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('🥔 TESS Reminder', {
                body: reminder.task,
                icon: '🥔'
            });
        } else if ('Notification' in window && Notification.permission !== 'denied') {
            Notification.requestPermission().then(permission => {
                if (permission === 'granted') {
                    new Notification('🥔 TESS Reminder', {
                        body: reminder.task,
                        icon: '🥔'
                    });
                }
            });
        }

        // Play sound
        try {
            const audio = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdH+Onbap');
            audio.volume = 0.3;
            audio.play().catch(() => { });
        } catch (e) { }
    }

    async initAI() {
        // Create AI engine instance
        if (window.AIEngine) {
            this.aiEngine = new window.AIEngine();
            console.log('✅ TESS Dashboard: AI Engine loaded');
        } else {
            console.log('⚠️ AI Engine not available, loading features individually');
            // Load features from localStorage
            this.loadFromStorage();
        }
    }

    loadFromStorage() {
        // Fallback: load data directly from localStorage
        try {
            const reminders = JSON.parse(localStorage.getItem('tess_reminders') || '[]');
            this.reminders = reminders.filter(r => !r.notified);

            const prices = JSON.parse(localStorage.getItem('tess_price_tracker') || '[]');
            this.trackedPrices = prices;
        } catch (e) {
            this.reminders = [];
            this.trackedPrices = [];
        }
    }

    // ============================================
    // NAVIGATION
    // ============================================
    setupNavigation() {
        const navItems = document.querySelectorAll('.nav-item');

        navItems.forEach(item => {
            item.addEventListener('click', () => {
                const section = item.dataset.section;
                this.switchSection(section);

                // Update active state
                navItems.forEach(nav => nav.classList.remove('active'));
                item.classList.add('active');
            });
        });
    }

    switchSection(sectionId) {
        // Hide all sections
        document.querySelectorAll('.section').forEach(section => {
            section.classList.add('hidden');
        });

        // Show target section
        const target = document.getElementById(`section-${sectionId}`);
        if (target) {
            target.classList.remove('hidden');
            this.currentSection = sectionId;

            // Refresh data for specific sections
            if (sectionId === 'reminders') this.loadReminders();
            if (sectionId === 'prices') this.loadPrices();
        }
    }

    // ============================================
    // CHAT
    // ============================================
    setupChat() {
        const input = document.getElementById('chatInput');
        const sendBtn = document.getElementById('sendBtn');
        const suggestions = document.querySelectorAll('.suggestion');

        if (input && sendBtn) {
            sendBtn.addEventListener('click', () => this.sendMessage());

            input.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') this.sendMessage();
            });
        }

        suggestions.forEach(btn => {
            btn.addEventListener('click', () => {
                input.value = btn.textContent;
                this.sendMessage();
            });
        });
    }

    async sendMessage() {
        const input = document.getElementById('chatInput');
        const message = input.value.trim();

        if (!message) return;

        // Add user message
        this.addMessage(message, 'user');
        input.value = '';

        // Show typing indicator
        const typingId = this.addTypingIndicator();

        try {
            let response = '';

            // Try to use AI engine if available
            if (this.aiEngine && this.aiEngine.generateResponse) {
                response = await this.aiEngine.generateResponse(message, '');
            } else {
                // Fallback: basic response handling
                response = await this.handleMessageFallback(message);
            }

            // Remove typing indicator and show response
            this.removeTypingIndicator(typingId);
            this.addMessage(response, 'tess');

            // Update stats after actions
            this.updateStats();
        } catch (error) {
            console.error('Chat error:', error);
            this.removeTypingIndicator(typingId);
            this.addMessage('Sorry, I encountered an error. Please try again! 😅', 'tess');
        }
    }

    async handleMessageFallback(message) {
        const lower = message.toLowerCase();

        // Image generation - more flexible patterns
        const imagePatterns = [
            /generate\s*(an?\s*)?(image|picture|photo)\s*(of\s*)?/i,
            /create\s*(an?\s*)?(image|picture|photo)\s*(of\s*)?/i,
            /make\s*(an?\s*)?(image|picture|photo)\s*(of\s*)?/i,
            /draw\s*(an?\s*)?(image|picture|photo)?\s*(of\s*)?/i,
            /show\s*me\s*(an?\s*)?(image|picture|photo)?\s*(of\s*)?/i,
            /paint\s*/i,
            /imagine\s*/i
        ];

        const isImageRequest = imagePatterns.some(p => p.test(lower)) ||
            (lower.includes('image') && lower.includes('of'));

        if (isImageRequest) {
            // Extract the subject
            let prompt = message;
            for (const pattern of imagePatterns) {
                prompt = prompt.replace(pattern, '');
            }
            prompt = prompt.trim() || message;

            const seed = Math.floor(Math.random() * 1000000);
            const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt + ', high quality, detailed, 4k')}?width=768&height=768&nologo=true&seed=${seed}`;
            return `🎨 Here's your image!\n\n![${prompt}](${imageUrl})\n\n*"${prompt}" - Generated with TESS ✨*`;
        }

        // Reminder with time parsing
        if (lower.includes('remind')) {
            // Parse time from message
            const timeMatch = message.match(/in\s+(\d+)\s*(min|minute|minutes|hour|hours|hr|sec|second|seconds)/i);
            let delayMs = 3600000; // Default 1 hour
            let timeText = '1 hour';

            if (timeMatch) {
                const amount = parseInt(timeMatch[1]);
                const unit = timeMatch[2].toLowerCase();

                if (unit.startsWith('sec')) {
                    delayMs = amount * 1000;
                    timeText = `${amount} second${amount > 1 ? 's' : ''}`;
                } else if (unit.startsWith('min')) {
                    delayMs = amount * 60 * 1000;
                    timeText = `${amount} minute${amount > 1 ? 's' : ''}`;
                } else if (unit.startsWith('hour') || unit.startsWith('hr')) {
                    delayMs = amount * 60 * 60 * 1000;
                    timeText = `${amount} hour${amount > 1 ? 's' : ''}`;
                }
            }

            // Extract task (remove "remind me in X time to")
            let task = message
                .replace(/remind\s*me\s*/i, '')
                .replace(/in\s+\d+\s*(min|minute|minutes|hour|hours|hr|sec|second|seconds)\s*(to\s*)?/i, '')
                .replace(/^to\s*/i, '')
                .trim();

            const reminder = {
                id: Date.now(),
                task: task,
                triggerTime: Date.now() + delayMs,
                notified: false
            };

            let reminders = JSON.parse(localStorage.getItem('tess_reminders') || '[]');
            reminders.push(reminder);
            localStorage.setItem('tess_reminders', JSON.stringify(reminders));

            return `✅ Reminder set!\n\n⏰ I'll remind you to: **${task}**\n\n⏱️ In ${timeText} (at ${new Date(reminder.triggerTime).toLocaleTimeString()})`;
        }

        // Default
        return `I heard you say: "${message}"\n\nI'm running in basic mode. For full features, please open the browser's main window and use TESS from there! 💫`;
    }

    addMessage(content, sender) {
        const container = document.getElementById('chatMessages');
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${sender}`;

        const avatar = sender === 'tess' ? '🥔' : '👤';

        messageDiv.innerHTML = `
            <div class="message-avatar">${avatar}</div>
            <div class="message-content">
                ${this.formatMessage(content)}
            </div>
        `;

        container.appendChild(messageDiv);
        container.scrollTop = container.scrollHeight;
    }

    formatMessage(content) {
        // Basic markdown-like formatting
        let formatted = content
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/`([^`]+)`/g, '<code>$1</code>');

        // Handle images
        formatted = formatted.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" style="max-width:100%;border-radius:8px;margin:10px 0;">');

        // Handle line breaks
        formatted = formatted.replace(/\n/g, '<br>');

        return `<p>${formatted}</p>`;
    }

    addTypingIndicator() {
        const container = document.getElementById('chatMessages');
        const id = 'typing-' + Date.now();

        const typingDiv = document.createElement('div');
        typingDiv.id = id;
        typingDiv.className = 'message tess';
        typingDiv.innerHTML = `
            <div class="message-avatar">🥔</div>
            <div class="message-content">
                <p>Thinking...</p>
            </div>
        `;

        container.appendChild(typingDiv);
        container.scrollTop = container.scrollHeight;

        return id;
    }

    removeTypingIndicator(id) {
        const indicator = document.getElementById(id);
        if (indicator) indicator.remove();
    }

    // ============================================
    // QUICK ACTIONS
    // ============================================
    setupQuickActions() {
        const cards = document.querySelectorAll('.action-card');

        cards.forEach(card => {
            card.addEventListener('click', () => {
                const action = card.dataset.action;
                this.handleQuickAction(action);
            });
        });
    }

    handleQuickAction(action) {
        // Switch to chat and prefill
        this.switchSection('chat');
        document.querySelectorAll('.nav-item').forEach(nav => {
            nav.classList.toggle('active', nav.dataset.section === 'chat');
        });

        const input = document.getElementById('chatInput');

        const prompts = {
            'generate-image': 'Generate an image of ',
            'set-reminder': 'Remind me to ',
            'research': 'Research ',
            'compose-email': 'Write a professional email about ',
            'privacy-scan': 'Scan this page\'s privacy',
            'translate': 'Translate to Spanish: '
        };

        input.value = prompts[action] || '';
        input.focus();
    }

    // ============================================
    // REMINDERS
    // ============================================
    loadReminders() {
        const list = document.getElementById('remindersList');

        // Load from localStorage
        let reminders = [];
        try {
            reminders = JSON.parse(localStorage.getItem('tess_reminders') || '[]');
            reminders = reminders.filter(r => !r.notified);
        } catch (e) {
            reminders = [];
        }

        if (reminders.length === 0) {
            list.innerHTML = `
                <div class="empty-state">
                    <i data-lucide="bell-off"></i>
                    <h3>No reminders yet</h3>
                    <p>Say "Remind me to..." in chat to create one!</p>
                </div>
            `;
            if (window.lucide) lucide.createIcons();
            return;
        }

        list.innerHTML = reminders.map(r => `
            <div class="reminder-item" data-id="${r.id}">
                <div class="icon">
                    <i data-lucide="bell"></i>
                </div>
                <div class="details">
                    <div class="task">${r.task}</div>
                    <div class="time">${new Date(r.triggerTime).toLocaleString()}</div>
                </div>
                <button class="delete-btn" data-id="${r.id}">
                    <i data-lucide="trash-2"></i>
                </button>
            </div>
        `).join('');

        if (window.lucide) lucide.createIcons();

        // Add delete handlers
        list.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = parseInt(btn.dataset.id);
                this.deleteReminder(id);
            });
        });
    }

    deleteReminder(id) {
        let reminders = JSON.parse(localStorage.getItem('tess_reminders') || '[]');
        reminders = reminders.filter(r => r.id !== id);
        localStorage.setItem('tess_reminders', JSON.stringify(reminders));
        this.loadReminders();
        this.updateStats();
    }

    // ============================================
    // PRICES
    // ============================================
    loadPrices() {
        const list = document.getElementById('pricesList');

        // Load from localStorage
        let items = [];
        try {
            items = JSON.parse(localStorage.getItem('tess_price_tracker') || '[]');
        } catch (e) {
            items = [];
        }

        if (items.length === 0) {
            list.innerHTML = `
                <div class="empty-state">
                    <i data-lucide="tag"></i>
                    <h3>No products tracked</h3>
                    <p>Visit a product page and say "Track this price"</p>
                </div>
            `;
            if (window.lucide) lucide.createIcons();
            return;
        }

        list.innerHTML = items.map(item => {
            const change = (item.currentPrice || item.price) - (item.originalPrice || item.price);
            const changeClass = change < 0 ? 'success' : change > 0 ? 'danger' : '';
            const changeText = change < 0 ? `↓ ${Math.abs(change).toFixed(2)}` :
                change > 0 ? `↑ ${change.toFixed(2)}` : '—';

            return `
                <div class="price-item" data-id="${item.id}">
                    <div class="icon">
                        <i data-lucide="shopping-cart"></i>
                    </div>
                    <div class="details">
                        <div class="task">${(item.title || item.name || 'Product').substring(0, 50)}...</div>
                        <div class="time">
                            ${item.currency || '$'} ${item.currentPrice || item.price || '0'} 
                            <span class="${changeClass}">(${changeText})</span>
                        </div>
                    </div>
                    <a href="${item.url}" target="_blank" class="btn-secondary" style="padding: 8px 12px; font-size: 12px;">
                        View
                    </a>
                </div>
            `;
        }).join('');

        if (window.lucide) lucide.createIcons();
    }

    // ============================================
    // SETTINGS
    // ============================================
    setupSettings() {
        const saveEmailBtn = document.getElementById('saveEmailSettings');
        const saveAIBtn = document.getElementById('saveAISettings');

        if (saveEmailBtn) {
            saveEmailBtn.addEventListener('click', () => this.saveEmailSettings());
        }

        if (saveAIBtn) {
            saveAIBtn.addEventListener('click', () => this.saveAISettings());
        }

        // Load current settings
        this.loadSettings();
    }

    loadSettings() {
        try {
            const emailConfig = localStorage.getItem('tess_email_config');
            if (emailConfig) {
                const config = JSON.parse(emailConfig);
                const emailInput = document.getElementById('userEmailInput');
                if (emailInput) emailInput.value = config.userEmail || '';
            }
        } catch (e) { }
    }

    saveEmailSettings() {
        const email = document.getElementById('userEmailInput')?.value;
        const resendKey = document.getElementById('resendKeyInput')?.value;

        if (email) {
            const config = {
                provider: resendKey ? 'resend' : 'none',
                userEmail: email,
                resendApiKey: resendKey || null
            };
            localStorage.setItem('tess_email_config', JSON.stringify(config));
            alert('Email settings saved! ✅');
        }
    }

    saveAISettings() {
        const groqKey = document.getElementById('groqKeyInput')?.value;
        if (groqKey) {
            localStorage.setItem('groq_api_key', groqKey);
            alert('AI settings saved! Restart browser to apply.');
        }
    }

    // ============================================
    // STATS & STATUS
    // ============================================
    updateStats() {
        // Load from localStorage
        let reminders = [];
        let prices = [];

        try {
            reminders = JSON.parse(localStorage.getItem('tess_reminders') || '[]').filter(r => !r.notified);
            prices = JSON.parse(localStorage.getItem('tess_price_tracker') || '[]');
        } catch (e) { }

        const statReminders = document.getElementById('statReminders');
        const statTracked = document.getElementById('statTracked');
        const statChats = document.getElementById('statChats');

        if (statReminders) statReminders.textContent = reminders.length;
        if (statTracked) statTracked.textContent = prices.length;
        if (statChats) statChats.textContent = '0';

        // Update badge
        const badge = document.getElementById('reminderBadge');
        if (badge) {
            badge.textContent = reminders.length || '';
            badge.style.display = reminders.length > 0 ? 'inline' : 'none';
        }
    }

    checkAIStatus() {
        const statusText = document.getElementById('aiStatusText');
        const statusDot = document.querySelector('.status-dot');
        const statusBadge = document.getElementById('aiBackendStatus');

        // Check if we have AI engine
        const hasAI = this.aiEngine !== null;
        const status = hasAI ? { text: 'Online', online: true } : { text: 'Basic Mode', online: false };

        if (statusText) statusText.textContent = status.text;
        if (statusDot) statusDot.classList.toggle('online', status.online);
        if (statusBadge) {
            statusBadge.textContent = status.text;
            statusBadge.classList.toggle('online', status.online);
        }
    }

    loadData() {
        // Load initial data for current section
        this.loadReminders();
        this.loadPrices();
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.tessDashboard = new TessDashboard();
});
