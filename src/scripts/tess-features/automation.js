// TESS Feature: Browser Automation
// Natural language to browser actions

class BrowserAutomation {
    constructor() {
        this.patterns = [
            /^(click|tap|press)\s+(on\s+)?(the\s+)?(.+)/i,
            /^(fill|enter|type|input)\s+(.+)\s+(in|into)\s+(the\s+)?(.+)/i,
            /^(scroll|go)\s+(up|down|to\s+.+)/i,
            /^(select|choose|pick)\s+(.+)\s+(from|in)\s+(the\s+)?(.+)/i,
            /^(open|navigate|go)\s+(to\s+)?(.+)/i,
            /^(submit|send)\s+(the\s+)?(form|data)/i,
            /^(find|locate|search for)\s+(the\s+)?(.+)/i,
            /^(highlight|show me)\s+(the\s+)?(.+)/i
        ];

        // Common element identifiers
        this.elementKeywords = {
            'button': 'button, [role="button"], input[type="submit"], input[type="button"]',
            'link': 'a[href]',
            'input': 'input:not([type="hidden"]), textarea',
            'search': 'input[type="search"], input[name*="search"], input[placeholder*="search"]',
            'email': 'input[type="email"], input[name*="email"]',
            'password': 'input[type="password"]',
            'submit': 'button[type="submit"], input[type="submit"]',
            'menu': 'nav, [role="navigation"], .menu, #menu',
            'form': 'form',
            'dropdown': 'select',
            'checkbox': 'input[type="checkbox"]',
            'image': 'img'
        };
    }

    /**
     * Check if query is an automation request
     */
    isAutomationRequest(query) {
        return this.patterns.some(pattern => pattern.test(query.trim()));
    }

    /**
     * Parse automation command
     */
    parseCommand(query) {
        const lower = query.toLowerCase();

        // Click actions
        if (/^(click|tap|press)/.test(lower)) {
            const target = query.replace(/^(click|tap|press)\s+(on\s+)?(the\s+)?/i, '').trim();
            return { action: 'click', target };
        }

        // Fill/type actions
        const fillMatch = query.match(/^(fill|enter|type|input)\s+["']?(.+?)["']?\s+(in|into)\s+(the\s+)?(.+)/i);
        if (fillMatch) {
            return {
                action: 'fill',
                value: fillMatch[2],
                target: fillMatch[5]
            };
        }

        // Scroll actions
        if (/^scroll/.test(lower)) {
            if (lower.includes('down')) return { action: 'scroll', direction: 'down', amount: 500 };
            if (lower.includes('up')) return { action: 'scroll', direction: 'up', amount: -500 };
            if (lower.includes('top')) return { action: 'scroll', direction: 'top' };
            if (lower.includes('bottom')) return { action: 'scroll', direction: 'bottom' };
        }

        // Navigate actions
        const navMatch = query.match(/^(open|navigate|go)\s+(to\s+)?(.+)/i);
        if (navMatch) {
            return { action: 'navigate', target: navMatch[3] };
        }

        // Submit form
        if (/^submit/.test(lower)) {
            return { action: 'submit' };
        }

        // Find/highlight
        const findMatch = query.match(/^(find|locate|highlight|show me)\s+(the\s+)?(.+)/i);
        if (findMatch) {
            return { action: 'highlight', target: findMatch[3] };
        }

        return null;
    }

    /**
     * Find element on page
     */
    findElement(target) {
        const lower = target.toLowerCase();

        // Try keyword-based selectors first
        for (const [keyword, selector] of Object.entries(this.elementKeywords)) {
            if (lower.includes(keyword)) {
                const elements = document.querySelectorAll(selector);
                if (elements.length > 0) {
                    // Find best match
                    for (const el of elements) {
                        const text = el.textContent?.toLowerCase() || '';
                        const placeholder = el.placeholder?.toLowerCase() || '';
                        const ariaLabel = el.getAttribute('aria-label')?.toLowerCase() || '';

                        if (text.includes(lower) || lower.includes(text) ||
                            placeholder.includes(lower) || ariaLabel.includes(lower)) {
                            return el;
                        }
                    }
                    return elements[0]; // Return first if no text match
                }
            }
        }

        // Try text content search
        const allElements = document.querySelectorAll('button, a, input, [role="button"]');
        for (const el of allElements) {
            const text = (el.textContent || el.value || el.placeholder || '').toLowerCase();
            if (text.includes(lower) || lower.includes(text)) {
                return el;
            }
        }

        // Try by ID or class
        const byId = document.getElementById(target);
        if (byId) return byId;

        const byClass = document.querySelector(`.${target}`);
        if (byClass) return byClass;

        return null;
    }

    /**
     * Execute automation command
     */
    async execute(query, aiEngine = null) {
        let command = this.parseCommand(query);
        let result = { success: false, message: '' };

        // 1. Try standard execution if command was parsed
        if (command) {
            result = await this.dispatchCommand(command);
            if (result.success) return result;
        }

        // 2. If standard failed (or parsing failed), and we have AI, try Smart Automation
        if (aiEngine) {
            try {
                // console.log('Standard automation failed, trying AI...');
                const pageResult = await window.potato.getPageElements();

                if (pageResult.success) {
                    const analysis = await aiEngine.analyzeElements(pageResult.elements, query);

                    if (analysis) {
                        const el = analysis.element;

                        // Use a specific identifier for the target (text is best for executeInPage)
                        const target = el.text || el.placeholder || el.ariaLabel || el.id || el.classes;

                        // Intelligent Action Inference
                        let action = 'click';
                        let value = '';

                        if (/type|fill|enter|write|input/i.test(query)) {
                            action = 'type';
                            const match = query.match(/(?:type|fill|enter|write|input)\s+["']?(.+?)["']?(?:\s+in|\s+into|\s+on|$)/i);
                            value = match ? match[1] : '';
                        }
                        else if (el.tag === 'input' || el.tag === 'textarea') {
                            // If target is an input but user said "click", they might mean focus or just find
                            // If they provided value, assume type
                            if (value) action = 'type';
                        }

                        // Retry with AI-derived command
                        const newCommand = { action, target, value };
                        const aiResult = await this.dispatchCommand(newCommand);

                        if (aiResult.success) {
                            return {
                                success: true,
                                message: `🤖 Smart Match: ${aiResult.message.replace('✅ ', '')}`
                            };
                        }
                    }
                }
            } catch (e) {
                console.error('Smart automation error:', e);
            }
        }

        if (!result.success && !command) {
            return {
                success: false,
                message: `🤔 I'm not sure what action you want. Try:\n- "Click the login button"\n- "Type hello in search"\n- "Scroll down"`
            };
        }

        return result;
    }

    /**
     * Dispatch command to appropriate handler
     */
    async dispatchCommand(command) {
        try {
            // For fill/type/click actions, use IPC to execute in the webview
            // executeInPage checks if the element exists in the webview DOM
            if ((command.action === 'fill' || command.action === 'type' || command.action === 'click' || command.action === 'submit') && window.potato?.executeInPage) {
                const result = await window.potato.executeInPage({
                    action: command.action,
                    target: command.target || '',
                    value: command.value || ''
                });

                if (result && result.success) {
                    return { success: true, message: `✅ ${result.message}` };
                }
                // If IPC failed, fall through to local (maybe it's a browser UI element?)
                // Actually, executeInPage handles webview content. Local fallback is for UI.
            }

            // Local / Fallback execution
            switch (command.action) {
                case 'click':
                    return await this.executeClick(command.target);

                case 'fill':
                case 'type':
                    return await this.executeFill(command.target, command.value);

                case 'scroll':
                    return this.executeScroll(command);

                case 'navigate':
                    return this.executeNavigate(command.target);

                case 'submit':
                    return this.executeSubmit();

                case 'highlight':
                    return this.executeHighlight(command.target);

                default:
                    return { success: false, message: `Unknown action: ${command.action}` };
            }
        } catch (e) {
            return { success: false, message: `Error: ${e.message}` };
        }
    }

    async executeClick(target) {
        const element = this.findElement(target);
        if (!element) {
            return { success: false, message: `🔍 I couldn't find "${target}" on the page.` };
        }

        // Highlight before clicking
        this.flashElement(element);

        // Simulate click
        await new Promise(r => setTimeout(r, 300));
        element.click();

        return {
            success: true,
            message: `✅ Clicked on "${target}"!`
        };
    }

    async executeFill(target, value) {
        const element = this.findElement(target);
        if (!element) {
            return { success: false, message: `🔍 I couldn't find "${target}" on the page.` };
        }

        this.flashElement(element);
        element.focus();

        // Clear and fill
        element.value = '';

        // Type character by character for natural feel
        for (const char of value) {
            element.value += char;
            element.dispatchEvent(new Event('input', { bubbles: true }));
            await new Promise(r => setTimeout(r, 30));
        }

        return {
            success: true,
            message: `✅ Filled "${target}" with "${value}"!`
        };
    }

    executeScroll(command) {
        if (command.direction === 'top') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else if (command.direction === 'bottom') {
            window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        } else {
            window.scrollBy({ top: command.amount, behavior: 'smooth' });
        }

        return {
            success: true,
            message: `✅ Scrolled ${command.direction}!`
        };
    }

    executeNavigate(target) {
        // Add protocol if missing
        let url = target;
        if (!url.startsWith('http')) {
            if (url.includes('.')) {
                url = 'https://' + url;
            } else {
                // Treat as search
                url = `https://www.google.com/search?q=${encodeURIComponent(url)}`;
            }
        }

        window.location.href = url;

        return {
            success: true,
            message: `✅ Navigating to ${url}...`
        };
    }

    executeSubmit() {
        const form = document.querySelector('form');
        if (form) {
            form.submit();
            return { success: true, message: `✅ Form submitted!` };
        }

        const submitBtn = document.querySelector('button[type="submit"], input[type="submit"]');
        if (submitBtn) {
            submitBtn.click();
            return { success: true, message: `✅ Submit button clicked!` };
        }

        return { success: false, message: `🔍 No form found to submit.` };
    }

    executeHighlight(target) {
        const element = this.findElement(target);
        if (!element) {
            return { success: false, message: `🔍 I couldn't find "${target}" on the page.` };
        }

        // Scroll into view
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });

        // Highlight
        this.flashElement(element, 3000);

        return {
            success: true,
            message: `✅ Found and highlighted "${target}"!`
        };
    }

    /**
     * Flash element to highlight it
     */
    flashElement(element, duration = 500) {
        const originalOutline = element.style.outline;
        const originalBackground = element.style.backgroundColor;

        element.style.outline = '3px solid #ff6b6b';
        element.style.backgroundColor = 'rgba(255, 107, 107, 0.2)';

        setTimeout(() => {
            element.style.outline = originalOutline;
            element.style.backgroundColor = originalBackground;
        }, duration);
    }
}

// Export
window.BrowserAutomation = BrowserAutomation;
export { BrowserAutomation };
