// TESS Feature: Smart Scheduler with Email Alerts
// Reminders, scheduling, and email notifications
// Supports: EmailJS (200/month free) and Resend (3000/month free)

class SmartScheduler {
    constructor() {
        this.storageKey = 'tess_reminders';
        this.reminders = [];

        // Email provider configuration
        this.emailProvider = 'none'; // 'none', 'emailjs', 'resend'

        // EmailJS configuration (free tier: 200 emails/month)
        this.emailJsServiceId = null;
        this.emailJsTemplateId = null;
        this.emailJsPublicKey = null;

        // Resend configuration (free tier: 3000 emails/month)
        this.resendApiKey = null;
        this.resendFromEmail = 'tess@potato-browser.com'; // Default, can be customized

        this.userEmail = null;

        this.patterns = [
            /^remind\s+me\s+(to\s+)?(.+)\s+(in|at|on)\s+(.+)/i,
            /^(set|create)\s+(a\s+)?reminder\s+(for\s+)?(.+)/i,
            /^(schedule|plan)\s+(.+)\s+(for|at|on)\s+(.+)/i,
            /^(don't let me forget|remember)\s+(.+)/i,
            /^(alert|notify)\s+me\s+(about|when|if)\s+(.+)/i
        ];

        // Email setup patterns
        this.emailSetupPatterns = [
            /^set\s+(my\s+)?email\s+(to\s+)?([^\s]+@[^\s]+)/i,
            /^(my\s+)?email\s+is\s+([^\s]+@[^\s]+)/i,
            /^use\s+([^\s]+@[^\s]+)\s+for\s+(email|alerts|reminders)/i,
            /^(enable|setup|configure)\s+email\s+(alerts?|notifications?)/i
        ];

        this.hasPromptedEmail = false;

        this.load();
        this.loadEnvConfig(); // Load from .env file
        this.startChecker();
    }

    /**
     * Load email config from .env file
     */
    async loadEnvConfig() {
        try {
            if (window.potato?.getEnvConfig) {
                const config = await window.potato.getEnvConfig();

                // User email
                if (config.USER_EMAIL) {
                    this.userEmail = config.USER_EMAIL;
                }

                // Resend (priority if both are set)
                if (config.RESEND_API_KEY) {
                    this.emailProvider = 'resend';
                    this.resendApiKey = config.RESEND_API_KEY;
                    if (config.RESEND_FROM_EMAIL) {
                        this.resendFromEmail = config.RESEND_FROM_EMAIL;
                    }
                    console.log('📧 TESS: Resend email alerts enabled');
                }
                // EmailJS fallback
                else if (config.EMAILJS_PUBLIC_KEY) {
                    this.emailProvider = 'emailjs';
                    this.emailJsServiceId = config.EMAILJS_SERVICE_ID;
                    this.emailJsTemplateId = config.EMAILJS_TEMPLATE_ID;
                    this.emailJsPublicKey = config.EMAILJS_PUBLIC_KEY;
                    console.log('📧 TESS: EmailJS alerts enabled');
                }
            }
        } catch (e) {
            console.log('Could not load email config from .env:', e);
        }
    }

    /**
     * Check if query is a scheduling request
     */
    isScheduleRequest(query) {
        return this.patterns.some(pattern => pattern.test(query.trim()));
    }

    /**
     * Check if query is an email setup request
     */
    isEmailSetupRequest(query) {
        return this.emailSetupPatterns.some(pattern => pattern.test(query.trim()));
    }

    /**
     * Handle email setup from user command
     */
    handleEmailSetup(query) {
        const lower = query.toLowerCase();

        // Extract email address from query
        const emailMatch = query.match(/([^\s]+@[^\s]+\.[^\s]+)/i);

        if (emailMatch) {
            const email = emailMatch[1].toLowerCase();

            // Validate email format
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                return {
                    success: false,
                    message: `😅 That doesn't look like a valid email address. Try: "set my email to you@example.com"`
                };
            }

            // Save the email
            this.userEmail = email;

            // Check if we have Resend API key from env
            if (this.resendApiKey) {
                this.emailProvider = 'resend';
                this.saveEmailConfig();
                return {
                    success: true,
                    message: `✅ **Email alerts enabled!**\n\n📧 ${email}\n📬 Provider: Resend (3000 free/month)\n\nYou'll now receive email reminders even when POTATO is closed! 💫`
                };
            }

            // Check for EmailJS
            if (this.emailJsPublicKey) {
                this.emailProvider = 'emailjs';
                this.saveEmailConfig();
                return {
                    success: true,
                    message: `✅ **Email alerts enabled!**\n\n📧 ${email}\n📬 Provider: EmailJS\n\nYou'll now receive email reminders! 💫`
                };
            }

            // No API key configured - save email for later
            this.saveEmailConfig();
            return {
                success: true,
                needsApiKey: true,
                message: `✅ **Email saved:** ${email}\n\n⚠️ To enable email alerts, add your Resend API key to the \`.env\` file:\n\`\`\`\nRESEND_API_KEY=your_key\nUSER_EMAIL=${email}\n\`\`\`\n\nGet a free key at [resend.com](https://resend.com) (3000 emails/month free!)`
            };
        }

        // No email in query - prompt for setup
        if (/enable|setup|configure/.test(lower)) {
            return {
                success: false,
                message: `📧 **Email Setup**\n\nJust say: "set my email to you@example.com"\n\nI'll use that address to send you reminder alerts!`
            };
        }

        return {
            success: false,
            message: `I didn't catch an email address. Try: "set my email to you@example.com"`
        };
    }

    saveEmailConfig() {
        const config = {
            provider: this.emailProvider,
            userEmail: this.userEmail,
            resendApiKey: this.resendApiKey,
            resendFromEmail: this.resendFromEmail,
            emailJsServiceId: this.emailJsServiceId,
            emailJsTemplateId: this.emailJsTemplateId,
            emailJsPublicKey: this.emailJsPublicKey
        };
        localStorage.setItem('tess_email_config', JSON.stringify(config));
    }

    /**
     * Parse time from natural language
     */
    parseTime(timeStr) {
        const now = new Date();
        const lower = timeStr.toLowerCase().trim();

        // Relative times
        const relativeMatch = lower.match(/(\d+)\s*(minute|min|hour|hr|day|week)s?/i);
        if (relativeMatch) {
            const amount = parseInt(relativeMatch[1]);
            const unit = relativeMatch[2].toLowerCase();

            const multipliers = {
                'minute': 60 * 1000,
                'min': 60 * 1000,
                'hour': 60 * 60 * 1000,
                'hr': 60 * 60 * 1000,
                'day': 24 * 60 * 60 * 1000,
                'week': 7 * 24 * 60 * 60 * 1000
            };

            return new Date(now.getTime() + amount * multipliers[unit]);
        }

        // Common phrases
        if (lower.includes('tomorrow')) {
            const tomorrow = new Date(now);
            tomorrow.setDate(tomorrow.getDate() + 1);
            tomorrow.setHours(9, 0, 0, 0);
            return tomorrow;
        }

        if (lower.includes('tonight')) {
            const tonight = new Date(now);
            tonight.setHours(20, 0, 0, 0);
            return tonight;
        }

        if (lower.includes('next week')) {
            const nextWeek = new Date(now);
            nextWeek.setDate(nextWeek.getDate() + 7);
            nextWeek.setHours(9, 0, 0, 0);
            return nextWeek;
        }

        // Time of day
        const timeMatch = lower.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
        if (timeMatch) {
            let hours = parseInt(timeMatch[1]);
            const minutes = parseInt(timeMatch[2] || '0');
            const period = timeMatch[3]?.toLowerCase();

            if (period === 'pm' && hours < 12) hours += 12;
            if (period === 'am' && hours === 12) hours = 0;

            const target = new Date(now);
            target.setHours(hours, minutes, 0, 0);

            if (target <= now) {
                target.setDate(target.getDate() + 1);
            }

            return target;
        }

        return new Date(now.getTime() + 60 * 60 * 1000);
    }

    /**
     * Extract reminder details from query
     */
    extractReminderDetails(query) {
        for (const pattern of this.patterns) {
            const match = query.match(pattern);
            if (match) {
                const fullMatch = match[0];
                const parts = fullMatch.split(/\s+(?:in|at|on|for)\s+/i);

                if (parts.length >= 2) {
                    const task = parts[0].replace(/^(remind\s+me\s+to|set\s+a?\s*reminder|schedule|remember)\s*/i, '').trim();
                    const timeStr = parts[parts.length - 1];

                    return {
                        task: task || query,
                        time: this.parseTime(timeStr),
                        timeStr: timeStr
                    };
                }
            }
        }

        return {
            task: query,
            time: new Date(Date.now() + 60 * 60 * 1000),
            timeStr: '1 hour'
        };
    }

    /**
     * Create a new reminder
     */
    createReminder(query, options = {}) {
        const details = this.extractReminderDetails(query);
        const hasEmail = this.emailProvider !== 'none' && this.userEmail;

        const reminder = {
            id: Date.now(),
            task: details.task,
            triggerTime: details.time.getTime(),
            created: Date.now(),
            emailAlert: hasEmail ? (options.emailAlert !== false) : false,
            notified: false,
            url: options.url || null
        };

        this.reminders.push(reminder);
        this.save();

        const timeUntil = this.formatTimeUntil(reminder.triggerTime);

        let alertType = '🔔 Browser notification';
        let emailSetupPrompt = '';

        if (reminder.emailAlert) {
            alertType = `📧 Email (${this.emailProvider}) + 🔔 Browser`;
        } else if (!this.userEmail && !this.hasPromptedEmail) {
            // Prompt user to set up email
            emailSetupPrompt = `\n\n---\n💡 **Want email alerts?** Say "set my email to you@email.com" to receive reminders even when the browser is closed!`;
            this.hasPromptedEmail = true;
        }

        return {
            success: true,
            reminder: reminder,
            message: `✅ Got it! I'll remind you to **${details.task}** ${timeUntil}.\n\n` +
                `⏰ Scheduled for: ${details.time.toLocaleString()}\n` +
                `${alertType}` +
                `\n\n*I'll make sure you don't forget! 💫*` +
                emailSetupPrompt
        };
    }

    formatTimeUntil(timestamp) {
        const diff = timestamp - Date.now();
        const minutes = Math.floor(diff / 60000);
        const hours = Math.floor(minutes / 60);
        const days = Math.floor(hours / 24);

        if (days > 0) return `in ${days} day${days > 1 ? 's' : ''}`;
        if (hours > 0) return `in ${hours} hour${hours > 1 ? 's' : ''}`;
        if (minutes > 0) return `in ${minutes} minute${minutes > 1 ? 's' : ''}`;
        return 'very soon';
    }

    checkReminders() {
        const now = Date.now();
        const dueReminders = this.reminders.filter(r =>
            !r.notified && r.triggerTime <= now
        );

        dueReminders.forEach(reminder => {
            this.triggerReminder(reminder);
        });
    }

    async triggerReminder(reminder) {
        reminder.notified = true;
        this.save();

        // Browser notification
        if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('🔔 TESS Reminder', {
                body: reminder.task,
                icon: '/assets/potato-icon.png',
                tag: `reminder-${reminder.id}`
            });
        }

        // Email notification
        if (reminder.emailAlert && this.userEmail) {
            await this.sendEmailAlert(reminder);
        }

        // Show in TESS chat if open
        if (window.tessChat?.showNotification) {
            window.tessChat.showNotification(`⏰ Reminder: ${reminder.task}`);
        }
    }

    /**
     * Send email alert via configured provider
     */
    async sendEmailAlert(reminder) {
        if (!this.userEmail) return;

        try {
            if (this.emailProvider === 'resend' && this.resendApiKey) {
                await this.sendViaResend(reminder);
            } else if (this.emailProvider === 'emailjs' && this.emailJsPublicKey) {
                await this.sendViaEmailJs(reminder);
            }
        } catch (e) {
            console.error('Email alert failed:', e);
        }
    }

    /**
     * Send email via Resend API (3000 free/month)
     */
    async sendViaResend(reminder) {
        try {
            const response = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.resendApiKey}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    from: this.resendFromEmail,
                    to: this.userEmail,
                    subject: `🔔 TESS Reminder: ${reminder.task}`,
                    html: `
                        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                            <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 20px; border-radius: 10px 10px 0 0;">
                                <h1 style="color: white; margin: 0;">🥔 POTATO Browser</h1>
                                <p style="color: rgba(255,255,255,0.9); margin: 5px 0 0 0;">TESS Reminder</p>
                            </div>
                            <div style="background: #f5f5f5; padding: 25px; border-radius: 0 0 10px 10px;">
                                <h2 style="color: #333; margin-top: 0;">⏰ ${reminder.task}</h2>
                                <p style="color: #666;">Scheduled for: ${new Date(reminder.triggerTime).toLocaleString()}</p>
                                ${reminder.url ? `<p><a href="${reminder.url}" style="color: #667eea;">Open saved page</a></p>` : ''}
                                <hr style="border: none; border-top: 1px solid #ddd; margin: 20px 0;">
                                <p style="color: #999; font-size: 12px;">This reminder was set via TESS, your POTATO Browser assistant 💫</p>
                            </div>
                        </div>
                    `
                })
            });

            if (response.ok) {
                console.log('📧 Resend email sent successfully!');
            } else {
                const err = await response.json();
                console.error('Resend error:', err);
            }
        } catch (e) {
            console.error('Resend failed:', e);
        }
    }

    /**
     * Send email via EmailJS (200 free/month)
     */
    async sendViaEmailJs(reminder) {
        if (!window.emailjs) return;

        const templateParams = {
            to_email: this.userEmail,
            reminder_task: reminder.task,
            reminder_time: new Date(reminder.triggerTime).toLocaleString(),
            reminder_url: reminder.url || 'N/A'
        };

        await window.emailjs.send(
            this.emailJsServiceId,
            this.emailJsTemplateId,
            templateParams,
            this.emailJsPublicKey
        );
        console.log('📧 EmailJS reminder sent!');
    }

    /**
     * Configure Resend (recommended - 3000 free/month)
     */
    configureResend(config) {
        this.emailProvider = 'resend';
        this.resendApiKey = config.apiKey;
        this.userEmail = config.userEmail;
        if (config.fromEmail) this.resendFromEmail = config.fromEmail;

        this.saveEmailConfig();
        return { success: true, message: '✅ Resend configured! You\'ll now receive email reminders.' };
    }

    /**
     * Configure EmailJS (200 free/month)
     */
    configureEmailJs(config) {
        this.emailProvider = 'emailjs';
        this.emailJsServiceId = config.serviceId;
        this.emailJsTemplateId = config.templateId;
        this.emailJsPublicKey = config.publicKey;
        this.userEmail = config.userEmail;

        this.saveEmailConfig();
        return { success: true, message: '✅ EmailJS configured! You\'ll now receive email reminders.' };
    }

    saveEmailConfig() {
        const config = {
            provider: this.emailProvider,
            userEmail: this.userEmail,
            resendApiKey: this.resendApiKey,
            resendFromEmail: this.resendFromEmail,
            emailJsServiceId: this.emailJsServiceId,
            emailJsTemplateId: this.emailJsTemplateId,
            emailJsPublicKey: this.emailJsPublicKey
        };
        localStorage.setItem('tess_email_config', JSON.stringify(config));
    }

    getActiveReminders() {
        return this.reminders.filter(r => !r.notified);
    }

    deleteReminder(id) {
        this.reminders = this.reminders.filter(r => r.id !== id);
        this.save();
    }

    startChecker() {
        setInterval(() => this.checkReminders(), 60000);

        if ('Notification' in window && Notification.permission === 'default') {
            Notification.requestPermission();
        }
    }

    load() {
        try {
            const data = localStorage.getItem(this.storageKey);
            this.reminders = data ? JSON.parse(data) : [];

            const emailConfig = localStorage.getItem('tess_email_config');
            if (emailConfig) {
                const config = JSON.parse(emailConfig);
                this.emailProvider = config.provider || 'none';
                this.userEmail = config.userEmail;
                this.resendApiKey = config.resendApiKey;
                this.resendFromEmail = config.resendFromEmail || 'tess@potato-browser.com';
                this.emailJsServiceId = config.emailJsServiceId;
                this.emailJsTemplateId = config.emailJsTemplateId;
                this.emailJsPublicKey = config.emailJsPublicKey;
            }
        } catch (e) {
            this.reminders = [];
        }
    }

    save() {
        localStorage.setItem(this.storageKey, JSON.stringify(this.reminders));
    }
}

// Export
window.SmartScheduler = SmartScheduler;
export { SmartScheduler };
