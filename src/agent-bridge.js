// [POTATO BROWSER] Agent Bridge
// Allows TESS to interact with the DOM directly (Click, Type, Read)

console.log('🥔 TESS Agent Bridge Loaded');

const { ipcRenderer } = require('electron');

// Helper to find elements by text (fuzzy match)
function findElementByText(text, tag = '*') {
    const elements = document.querySelectorAll(tag);
    const lowerText = text.toLowerCase();

    // 1. Exact Name match or Attribute match
    for (const el of elements) {
        if (el.getAttribute('title')?.trim().toLowerCase() === lowerText) return el;
        if (el.getAttribute('aria-label')?.trim().toLowerCase() === lowerText) return el;
        if (el.getAttribute('placeholder')?.trim().toLowerCase() === lowerText) return el;
        if (el.innerText?.trim().toLowerCase() === lowerText) return el;

        // WhatsApp List Item startswith check
        if (el.innerText?.toLowerCase().startsWith(lowerText + '\n')) return el;
    }

    // 2. Contains match
    if (lowerText.length > 3) {
        for (const el of elements) {
            // Skip hidden elements
            if (el.offsetParent === null) continue;
            // Check text, aria-label, and placeholder
            const textContent = (el.innerText || '') + (el.getAttribute('aria-label') || '') + (el.getAttribute('placeholder') || '');
            if (textContent.toLowerCase().includes(lowerText)) {
                // Prefer leaf nodes
                if (el.children.length === 0) return el;
                return el;
            }
        }
    }

    // Failed to find specific element
    return null;
}

// Helper to find clickable elements
function clickElement(selectorOrText) {
    let el = document.querySelector(selectorOrText);

    if (!el) {
        // Try text search
        el = findElementByText(selectorOrText);
    }

    if (el) {
        console.log('TESS Agent: Clicking', el);
        // Dispatch all event types to ensure reactivity frameworks catch it
        el.click();
        el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        return true;
    } else {
        console.warn('TESS Agent: Could not find element', selectorOrText);
        return false;
    }
}

// IPC Listener
ipcRenderer.on('agent-execute', (event, { action, target, text }) => {
    console.log('[AGENT] Executing:', action, target, text);

    if (action === 'click') {
        const success = clickElement(target);
        ipcRenderer.send('agent-result', { success, message: success ? 'Clicked ' + target : 'Not found' });
    }

    if (action === 'wait_click') {
        console.log('[AGENT] Waiting for:', target);
        let attempts = 0;
        const maxAttempts = 20; // 10 seconds

        const interval = setInterval(() => {
            attempts++;
            const success = clickElement(target);
            if (success) {
                clearInterval(interval);
                ipcRenderer.send('agent-result', { success: true, message: 'Found and clicked ' + target });
            } else if (attempts >= maxAttempts) {
                clearInterval(interval);
                console.log('[AGENT] Timed out waiting for:', target);
                ipcRenderer.send('agent-result', { success: false, message: 'Timeout waiting for ' + target });
            }
        }, 500);
    }

    if (action === 'type') {
        // Typing is harder, usually needs focus first
        const el = document.activeElement;
        if (el && (el.tagName === 'INPUT' || el.isContentEditable)) {
            // Naive insertion
            if (el.isContentEditable) el.innerText = text; // dangerous for rich text
            else el.value = text;

            el.dispatchEvent(new Event('input', { bubbles: true }));
            ipcRenderer.send('agent-result', { success: true, message: 'Typed text' });
        } else {
            ipcRenderer.send('agent-result', { success: false, message: 'No input focused' });
        }
    }
});
