// TESS Feature: Email Composer
// AI-powered email drafting with templates

class EmailComposer {
    constructor() {
        this.patterns = [
            /^(write|compose|draft|create)\s+(an?\s+)?(email|mail|message)/i,
            /^(help\s+me\s+)?(write|send)\s+(an?\s+)?(email|mail)\s+(to\s+)?(.+)/i,
            /^email\s+(about|regarding|for)\s+(.+)/i,
            /^(professional|formal|casual|friendly)\s+email\s+(about|to|for)\s+(.+)/i
        ];

        this.templates = {
            professional: {
                greeting: 'Dear',
                closing: 'Best regards,',
                tone: 'formal and professional'
            },
            casual: {
                greeting: 'Hi',
                closing: 'Cheers,',
                tone: 'friendly and casual'
            },
            followup: {
                greeting: 'Hi',
                closing: 'Looking forward to hearing from you,',
                tone: 'polite follow-up'
            },
            thankyou: {
                greeting: 'Dear',
                closing: 'With gratitude,',
                tone: 'appreciative and warm'
            },
            apology: {
                greeting: 'Dear',
                closing: 'Sincerely,',
                tone: 'sincere and apologetic'
            }
        };
    }

    /**
     * Check if query is an email composition request
     */
    isEmailRequest(query) {
        return this.patterns.some(pattern => pattern.test(query.trim()));
    }

    /**
     * Detect email type from query
     */
    detectEmailType(query) {
        const lower = query.toLowerCase();

        if (/follow\s*up|following up|check in/.test(lower)) return 'followup';
        if (/thank|thanks|grateful|appreciate/.test(lower)) return 'thankyou';
        if (/sorry|apologize|apology|mistake/.test(lower)) return 'apology';
        if (/professional|formal|business/.test(lower)) return 'professional';
        if (/casual|friendly|informal/.test(lower)) return 'casual';

        return 'professional'; // Default
    }

    /**
     * Extract email details from query
     */
    extractDetails(query) {
        const details = {
            recipient: null,
            subject: null,
            purpose: null,
            type: this.detectEmailType(query)
        };

        // Extract recipient
        const toMatch = query.match(/to\s+(\w+(?:\s+\w+)?)/i);
        if (toMatch) details.recipient = toMatch[1];

        // Extract subject/purpose
        const aboutMatch = query.match(/(?:about|regarding|for)\s+(.+?)(?:\s+to\s+|$)/i);
        if (aboutMatch) details.purpose = aboutMatch[1];

        return details;
    }

    /**
     * Build email composition prompt
     */
    buildEmailPrompt(query) {
        const details = this.extractDetails(query);
        const template = this.templates[details.type];

        return `Help me compose an email with the following details:

**Type:** ${details.type} email
**Tone:** ${template.tone}
${details.recipient ? `**To:** ${details.recipient}` : ''}
${details.purpose ? `**Purpose:** ${details.purpose}` : ''}

**User's request:** ${query}

Please write a complete email with:
- Appropriate greeting (${template.greeting}...)
- Clear and well-structured body
- Professional closing (${template.closing})

Format the email so it's ready to copy and send.`;
    }

    /**
     * Format email for display
     */
    formatEmail(emailContent, details) {
        const template = this.templates[details.type];

        return `📧 **Here's your ${details.type} email:**

---

${emailContent}

---

💡 **Tips:**
- Review and personalize before sending
- Double-check recipient's name and email
- Consider the timing of your message

*Click to copy or open in your email client!*`;
    }

    /**
     * Get email templates list
     */
    getTemplatesList() {
        return Object.entries(this.templates).map(([name, template]) => ({
            name,
            description: template.tone
        }));
    }
}

// Export
window.EmailComposer = EmailComposer;
export { EmailComposer };
