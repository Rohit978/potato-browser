// TESS Overlay - Floating AI Assistant for POTATO Browser
// This script is injected into ALL pages (internal and external)

(function () {
    // Check if overlay already exists (SPA navigation might have kept window but wiped DOM)
    if (document.getElementById('tess-overlay')) {
        // console.log('TESS: Overlay already active');
        return;
    }

    // Mark as loaded, but allow re-run if DOM was wiped
    window.__TESS_OVERLAY_LOADED__ = true;

    // Backend-Bridged TESS Overlay
    // API Keys are now managed securely by the Main Process.
    const GROQ_MODEL = 'llama-3.3-70b-versatile'; // Kept for reference, though backend controls it.

    // Trusted Types Policy for YouTube/Strict Pages
    let ttPolicy = null;
    if (window.trustedTypes && window.trustedTypes.createPolicy) {
        try {
            ttPolicy = window.trustedTypes.createPolicy('tess-overlay-policy', {
                createHTML: string => string,
                createScript: string => string,
                createScriptURL: string => string
            });
        } catch (e) {
            // Policy might already exist
            console.warn('TESS: Policy creation failed/exists', e);
        }
    }

    const safeHTML = (html) => ttPolicy ? ttPolicy.createHTML(html) : html;

    // Create overlay container
    const overlay = document.createElement('div');
    overlay.id = 'tess-overlay';
    overlay.innerHTML = safeHTML(`
        <style>
            #tess-overlay {
                position: fixed;
                bottom: 24px;
                right: 24px;
                z-index: 2147483647;
                font-family: 'Outfit', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                pointer-events: none;
            }
            
            #tess-overlay * {
                pointer-events: auto;
            }
            
            #tess-fab {
                width: 56px;
                height: 56px;
                border-radius: 50%;
                background: linear-gradient(135deg, #d4af37 0%, #b8962e 100%);
                border: none;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                box-shadow: 0 4px 20px rgba(212, 175, 55, 0.4);
                transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                margin-left: auto;
            }
            
            #tess-fab:hover {
                transform: scale(1.1) rotate(5deg);
                box-shadow: 0 6px 30px rgba(212, 175, 55, 0.6);
            }
            
            #tess-fab svg {
                width: 24px;
                height: 24px;
                fill: none;
                stroke: #1a1412;
                stroke-width: 2;
                stroke-linecap: round;
                stroke-linejoin: round;
            }
            
            #tess-fab.active {
                background: #1a1412;
                transform: rotate(-90deg);
            }
            
            #tess-fab.active svg {
                stroke: #d4af37;
            }
            
            #tess-panel {
                position: absolute;
                bottom: 70px;
                right: 0;
                width: 380px;
                max-height: 550px;
                background: rgba(26, 20, 18, 0.95);
                backdrop-filter: blur(20px);
                border-radius: 20px;
                border: 1px solid rgba(212, 175, 55, 0.2);
                box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6);
                display: none;
                flex-direction: column;
                overflow: hidden;
                animation: tess-slide-up 0.4s cubic-bezier(0.16, 1, 0.3, 1);
            }
            
            #tess-panel.open {
                display: flex;
            }
            
            @keyframes tess-slide-up {
                from {
                    opacity: 0;
                    transform: translateY(30px) scale(0.95);
                }
                to {
                    opacity: 1;
                    transform: translateY(0) scale(1);
                }
            }
            
            .tess-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 18px 20px;
                background: linear-gradient(to bottom, rgba(212, 175, 55, 0.1), transparent);
                border-bottom: 1px solid rgba(255, 255, 255, 0.05);
            }
            
            .tess-brand {
                display: flex;
                align-items: center;
                gap: 12px;
                color: #f5f5f5;
                font-size: 15px;
                font-weight: 600;
                letter-spacing: 0.5px;
            }
            
            .tess-indicator {
                width: 10px;
                height: 10px;
                background: #d4af37;
                border-radius: 50%;
                box-shadow: 0 0 10px #d4af37;
                animation: tess-pulse 2s infinite;
            }
            
            @keyframes tess-pulse {
                0%, 100% { opacity: 1; transform: scale(1); }
                50% { opacity: 0.5; transform: scale(0.85); }
            }
            
            .tess-header-actions {
                display: flex;
                gap: 8px;
            }

            .tess-icon-btn {
                background: transparent;
                border: none;
                color: #a0a0a0;
                cursor: pointer;
                padding: 6px;
                border-radius: 8px;
                transition: 0.2s;
                display: flex;
                align-items: center;
                justify-content: center;
            }
            
            .tess-icon-btn:hover {
                background: rgba(255, 255, 255, 0.1);
                color: #f5f5f5;
            }
            
            .tess-icon-btn svg {
                width: 18px;
                height: 18px;
                fill: none;
                stroke: currentColor;
                stroke-width: 2;
            }
            
            .tess-chat {
                flex: 1;
                overflow-y: auto;
                padding: 20px;
                max-height: 350px;
                scroll-behavior: smooth;
            }
            
            .tess-chat::-webkit-scrollbar {
                width: 4px;
            }
            
            .tess-chat::-webkit-scrollbar-thumb {
                background: rgba(212, 175, 55, 0.2);
                border-radius: 2px;
            }
            
            .tess-msg {
                padding: 12px 16px;
                border-radius: 16px;
                margin-bottom: 14px;
                font-size: 14px;
                line-height: 1.6;
                max-width: 85%;
                word-wrap: break-word;
                position: relative;
                animation: tess-fade-in 0.3s ease;
            }
            
            @keyframes tess-fade-in {
                from { opacity: 0; transform: translateY(10px); }
                to { opacity: 1; transform: translateY(0); }
            }
            
            .tess-msg.user {
                background: #d4af37;
                color: #1a1412;
                margin-left: auto;
                border-bottom-right-radius: 4px;
                box-shadow: 0 4px 12px rgba(212, 175, 55, 0.2);
                font-weight: 500;
            }
            
            .tess-msg.ai {
                background: rgba(255, 255, 255, 0.05);
                color: #e0e0e0;
                border: 1px solid rgba(255, 255, 255, 0.1);
                border-bottom-left-radius: 4px;
            }
            
            .tess-msg.ai code {
                background: rgba(0, 0, 0, 0.4);
                padding: 2px 6px;
                border-radius: 6px;
                font-family: 'Fira Code', 'Consolas', monospace;
                font-size: 12px;
                color: #d4af37;
            }
            
            .tess-thought {
                font-style: italic;
                font-size: 12px;
                color: #888;
                margin-bottom: 8px;
                padding-left: 2px;
            }

            .tess-input-area {
                display: flex;
                gap: 10px;
                padding: 16px 20px;
                background: rgba(0, 0, 0, 0.2);
                border-top: 1px solid rgba(255, 255, 255, 0.05);
            }
            
            .tess-input {
                flex: 1;
                padding: 12px 18px;
                background: rgba(255, 255, 255, 0.06);
                border: 1px solid rgba(255, 255, 255, 0.1);
                border-radius: 24px;
                color: #f5f5f5;
                font-size: 14px;
                outline: none;
                transition: 0.3s;
            }
            
            .tess-input:focus {
                border-color: rgba(212, 175, 55, 0.5);
                background: rgba(255, 255, 255, 0.08);
                box-shadow: 0 0 0 4px rgba(212, 175, 55, 0.1);
            }
            
            .tess-send {
                width: 42px;
                height: 42px;
                border-radius: 50%;
                background: #d4af37;
                border: none;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
                box-shadow: 0 4px 10px rgba(212, 175, 55, 0.3);
            }
            
            .tess-send:hover {
                transform: scale(1.1) rotate(10deg);
                background: #e5c04a;
            }
            
            .tess-send svg {
                width: 18px;
                height: 18px;
                fill: none;
                stroke: #1a1412;
                stroke-width: 2.5;
            }
            
            .tess-welcome {
                text-align: center;
                padding: 30px 20px;
            }
            
            .tess-welcome h4 {
                color: #d4af37;
                margin: 0 0 8px 0;
                font-size: 18px;
            }
            
            .tess-welcome p {
                color: #888;
                font-size: 13px;
                margin: 0;
            }

            .tess-fab-group {
                display: flex;
                flex-direction: column;
                gap: 12px;
                align-items: flex-end;
            }

            .tess-quick-action-btn {
                padding: 8px 16px;
                background: rgba(26, 20, 18, 0.9);
                border: 1px solid rgba(212, 175, 55, 0.3);
                border-radius: 20px;
                color: #d4af37;
                font-size: 12px;
                font-weight: 600;
                cursor: pointer;
                transition: 0.2s;
                opacity: 0;
                transform: translateX(20px);
                pointer-events: none;
                display: flex;
                align-items: center;
                gap: 6px;
            }

            .tess-fab-group.active .tess-quick-action-btn {
                opacity: 1;
                transform: translateX(0);
                pointer-events: auto;
            }

            .tess-quick-action-btn:hover {
                background: #d4af37;
                color: #1a1412;
            }
            
            .tess-quick-action-btn i {
                font-size: 14px;
            }
        </style>
        
        <div id="tess-panel">
            <div class="tess-header">
                <div class="tess-brand">
                    <div class="tess-indicator"></div>
                    <span>TESS AGENT</span>
                </div>
                <div class="tess-header-actions">
                    <button class="tess-icon-btn" id="tess-clear-btn" title="Clear Chat">
                        <svg viewBox="0 0 24 24"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                    </button>
                    <button class="tess-icon-btn" id="tess-close-btn" title="Close">
                        <svg viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>
                    </button>
                </div>
            </div>
            <div class="tess-chat" id="tess-chat">
                <div class="tess-welcome">
                    <h4>Hello, I'm TESS</h4>
                    <p>I can help you browse, summarize pages, or control the browser. Try: "Open YouTube" or "What's on this page?"</p>
                </div>
            </div>
            <div class="tess-input-area">
                <input type="text" class="tess-input" id="tess-input" placeholder="Ask TESS to do anything...">
                <button class="tess-send" id="tess-send-btn">
                    <svg viewBox="0 0 24 24"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>
                </button>
            </div>
        </div>
        
        <div class="tess-fab-group" id="tess-fab-group">
            <button class="tess-quick-action-btn" id="tess-home-btn">
                <span>Go to Home</span>
            </button>
            <button id="tess-fab" title="Ask TESS AI">
                <svg viewBox="0 0 24 24">
                    <path d="M12 3l1.5 3.5L17 8l-3.5 1.5L12 13l-1.5-3.5L7 8l3.5-1.5L12 3z"/>
                    <path d="M5 16l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2z"/>
                    <path d="M19 14l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2z"/>
                </svg>
            </button>
        </div>
    `);

    document.body.appendChild(overlay);

    // Get elements
    const fab = document.getElementById('tess-fab');
    const fabGroup = document.getElementById('tess-fab-group');
    const panel = document.getElementById('tess-panel');
    const closeBtn = document.getElementById('tess-close-btn');
    const clearBtn = document.getElementById('tess-clear-btn');
    const chatContainer = document.getElementById('tess-chat');
    const input = document.getElementById('tess-input');
    const sendBtn = document.getElementById('tess-send-btn');
    const homeBtn = document.getElementById('tess-home-btn');

    // Chat History Persistence
    let chatHistory = JSON.parse(localStorage.getItem('tess_chat_history') || '[]');

    function saveHistory() {
        localStorage.setItem('tess_chat_history', JSON.stringify(chatHistory.slice(-50)));
    }

    function renderHistory() {
        if (chatHistory.length > 0) {
            clearWelcome();
            chatHistory.forEach(msg => {
                addMessageToUI(msg.content, msg.role === 'user', false);
            });
        }
    }

    // Home button
    homeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (window.potato) window.potato.navigate('potato://newtab');
        else window.location.href = 'potato://newtab';
    });

    // Toggle panel
    fab.addEventListener('click', () => {
        panel.classList.toggle('open');
        fab.classList.toggle('active');
        fabGroup.classList.toggle('active');
        if (panel.classList.contains('open')) {
            input.focus();
            chatContainer.scrollTop = chatContainer.scrollHeight;
        }
    });

    closeBtn.addEventListener('click', () => {
        panel.classList.remove('open');
        fab.classList.remove('active');
        fabGroup.classList.remove('active');
    });

    clearBtn.addEventListener('click', () => {
        if (confirm('Clear chat history?')) {
            chatHistory = [];
            saveHistory();
            chatContainer.innerHTML = safeHTML(`
                <div class="tess-welcome">
                    <h4>Hello, I'm TESS</h4>
                    <p>I can help you browse, summarize pages, or control the browser. Try: "Open YouTube" or "What's on this page?"</p>
                </div>
            `);
        }
    });

    // AI Logic
    function getPageContext() {
        return {
            title: document.title,
            url: window.location.href,
            content: document.body.innerText.substring(0, 4000)
        };
    }

    function addMessageToUI(content, isUser = false, shouldSave = true) {
        clearWelcome();
        const msgDiv = document.createElement('div');
        msgDiv.className = `tess-msg ${isUser ? 'user' : 'ai'}`;

        if (isUser) {
            msgDiv.textContent = content;
        } else {
            msgDiv.innerHTML = safeHTML(formatMarkdown(content));
        }

        chatContainer.appendChild(msgDiv);
        chatContainer.scrollTop = chatContainer.scrollHeight;

        if (shouldSave) {
            chatHistory.push({ role: isUser ? 'user' : 'assistant', content });
            saveHistory();
        }
        return msgDiv;
    }

    function clearWelcome() {
        const welcome = chatContainer.querySelector('.tess-welcome');
        if (welcome) welcome.remove();
    }

    function formatMarkdown(text) {
        return text
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.*?)\*/g, '<em>$1</em>')
            .replace(/`(.*?)`/g, '<code>$1</code>')
            .replace(/\n/g, '<br>');
    }

    async function askAI(prompt) {
        const userMsg = addMessageToUI(prompt, true);
        const aiMsg = addMessageToUI('Waiting for TESS...', false, false);
        const context = getPageContext();

        try {
            if (!window.potato || !window.potato.askTess) {
                throw new Error("TESS Bridge Disconnected. Please refresh.");
            }

            // VISION DETECTION 👁️
            const visionPatterns = [
                /look\s+at\s+(this|screen|page)/i,
                /what\s+is\s+(this|on\s+screen)/i,
                /analyze\s+(screen|this|image)/i,
                /read\s+(this|screen|text)/i,
                /describe\s+(this|screen|image)/i
            ];

            let imageData = null;
            if (window.potato.captureScreen && visionPatterns.some(p => p.test(prompt))) {
                aiMsg.innerHTML = safeHTML('📸 Capturing screen...');
                try {
                    imageData = await window.potato.captureScreen();
                    if (imageData) {
                        aiMsg.innerHTML = safeHTML('🧠 Analyzing image...');
                    }
                } catch (e) {
                    console.error('Vision Capture Failed:', e);
                }
            }

            // Send to Backend (Secure)
            const responseText = await window.potato.askTess({
                prompt: prompt,
                context: `Title: ${context.title}\nURL: ${context.url}\nContent: ${context.content.substring(0, 500)}`,
                history: chatHistory.slice(-5).map(h => ({ role: h.role, content: h.content }))
            });

            // Display Response
            aiMsg.innerHTML = safeHTML(formatMarkdown(responseText));
            chatContainer.scrollTop = chatContainer.scrollHeight;

            // Handle Agent Actions (if JSON returned)
            const jsonMatch = responseText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                try {
                    const actionData = JSON.parse(jsonMatch[0]);
                    handleAgentAction(actionData, aiMsg);
                } catch (e) { }
            }

            // Save History
            chatHistory.push({ role: 'assistant', content: responseText });
            saveHistory();

        } catch (error) {
            console.error('TESS Error:', error);
            aiMsg.innerHTML = safeHTML(`<div style="color:#ff6b6b;">⚠️ <strong>Error</strong>: ${error.message}</div>`);
        }
    }

    function handleAgentAction(actionData, msgElement) {
        const { action, params, thought } = actionData;

        if (thought) {
            msgElement.innerHTML = safeHTML(`<div class="tess-thought">${thought}</div>` + msgElement.innerHTML);
        }

        if (!window.potato) return;

        switch (action) {
            case 'navigate':
                if (params?.url) {
                    let url = params.url;
                    if (!url.startsWith('http') && !url.startsWith('potato://')) url = 'https://' + url;
                    window.potato.navigate(url);
                }
                break;
            case 'new_tab':
                window.potato.newTab(params?.url || 'potato://newtab');
                break;
            case 'reload':
                window.potato.reload();
                break;
            case 'go_back':
                window.potato.goBack();
                break;
            case 'go_forward':
                window.potato.goForward();
                break;
            case 'remove_ads':
                removeAds();
                break;

            // AGENTIC HANDS 🖐️
            case 'click':
                smartClick(params?.target, aiMsg);
                break;
            case 'type':
                smartType(params?.target, params?.text, aiMsg);
                break;
            case 'scroll':
                const direction = params?.direction === 'up' ? -1 : 1;
                window.scrollBy({ top: direction * window.innerHeight * 0.8, behavior: 'smooth' });
                break;
        }
    }

    // Helper: Smart Click with Reflexes 🛡️
    async function smartClick(text, msgElem) {
        if (!text) return;

        let target = findElement(text);
        if (!target) {
            updateStatus(msgElem, `🧐 Looking for "${text}"...`);
            window.scrollBy({ top: 500, behavior: 'smooth' });
            await new Promise(r => setTimeout(r, 800));
            target = findElement(text);
        }
        if (!target) {
            window.scrollBy({ top: -1000, behavior: 'smooth' });
            await new Promise(r => setTimeout(r, 800));
            target = findElement(text);
        }

        if (target) {
            target.click();
            target.focus();
            showHighlight(target);
            updateStatus(msgElem, `✅ Clicked "${text}"`);
        } else {
            updateStatus(msgElem, `❌ Couldn't find "${text}"`);
        }
    }

    // Helper: Smart Type ⌨️
    async function smartType(targetDesc, text, msgElem) {
        if (!targetDesc || !text) return;
        let el = findElement(targetDesc, ['input', 'textarea']);
        if (!el) {
            updateStatus(msgElem, `🧐 Searching for "${targetDesc}" input...`);
            window.scrollBy({ top: 300, behavior: 'smooth' });
            await new Promise(r => setTimeout(r, 600));
            el = findElement(targetDesc, ['input', 'textarea']);
        }

        if (el) {
            el.focus();
            el.value = text;
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
            showHighlight(el);
            updateStatus(msgElem, `✅ Typed into "${targetDesc}"`);
        } else {
            updateStatus(msgElem, `❌ Input "${targetDesc}" not found`);
        }
    }

    function updateStatus(elem, html) {
        if (!elem) return;
        const thoughts = elem.querySelector('.tess-thought')?.outerHTML || '';
        elem.innerHTML = safeHTML(thoughts + `<div>${html}</div>`);
    }

    // Helper: Smart Element Finder 🧠
    function findElement(text, tags = ['button', 'a', 'input', 'textarea', 'div[role="button"]']) {
        const lower = text.toLowerCase();

        // Strategy 1: Exact/Partial Text Match
        const all = document.querySelectorAll(tags.join(','));
        for (const el of all) {
            // Check visible text
            if (el.innerText?.toLowerCase().includes(lower)) return el;
            // Check placeholders/aria
            if (el.placeholder?.toLowerCase().includes(lower)) return el;
            if (el.getAttribute('aria-label')?.toLowerCase().includes(lower)) return el;
            if (el.title?.toLowerCase().includes(lower)) return el;
            if (el.name?.toLowerCase().includes(lower)) return el;
        }

        return null; // Not found
    }

    // Helper: Visual feedback
    function showHighlight(el) {
        const orig = el.style.boxShadow;
        el.style.boxShadow = '0 0 0 4px #D4AF37'; // Gold glow
        el.style.transition = 'box-shadow 0.3s';
        setTimeout(() => {
            el.style.boxShadow = orig;
        }, 1000);
    }

    function removeAds(silent = false) {
        if (!silent) console.log('TESS: Ad-Shield activated!');

        // YouTube Specific Selectors (aggressive)
        const youtubeSelectors = [
            '#player-ads', '#masthead-ad', 'ytd-promoted-sparkles-web-renderer',
            'ytd-promoted-video-renderer', 'ytd-display-ad-renderer',
            '.ytp-ad-overlay-container', '.ytp-ad-message-container',
            'ytd-companion-slot-renderer', '#action-companion-click-target',
            '.ytd-in-feed-ad-layout-renderer', '.ytd-promoted-sparkles-text-search-renderer'
        ];

        // Generic ad selectors
        const genericSelectors = [
            '.ad-container', '.ad-slot', '.ad-unit', '[id^="ad-"]',
            '.sponsored-content', '.promoted-item'
        ];

        const selectors = [...youtubeSelectors, ...genericSelectors];
        let count = 0;

        selectors.forEach(sel => {
            document.querySelectorAll(sel).forEach(el => {
                el.style.display = 'none';
                el.remove();
                count++;
            });
        });

        // YouTube Video Ad Multi-Layer Defense
        if (window.location.host.includes('youtube.com')) {
            const video = document.querySelector('video');
            const player = document.querySelector('.html5-video-player');
            const isAdShowing = document.querySelector('.ad-showing, .ad-interrupting');

            // Try all known skip button selectors
            const skipBtn = document.querySelector(
                '.ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button, ' +
                'button.ytp-ad-skip-button-slot, .ytp-ad-skip-button-container button'
            );

            if (skipBtn) {
                skipBtn.click();
                if (!silent) console.log('TESS: Clicked skip button.');
            }

            if (video && isAdShowing) {
                // TURBO SKIP: Jump ahead aggressively every tick
                if (video.duration && isFinite(video.duration)) {
                    // Jump to the last moment of the ad
                    video.currentTime = video.duration - 0.01;
                }

                // Set maximum possible speed (browsers typically cap at 16x, but we try higher)
                try {
                    video.playbackRate = 16; // Max browser-supported
                } catch (e) { }

                // Mute the ad completely
                video.muted = true;
                video.volume = 0;

                // Blackout the player (hide the ad visually)
                if (player) {
                    player.style.filter = 'brightness(0)';
                    player.style.transition = 'filter 0.2s';
                }

                if (!silent) console.log('TESS: Speed-hacking through ad (16x, muted, blacked out).');
            } else if (video) {
                // Restore normal playback when ad ends
                if (video.playbackRate > 1) {
                    video.playbackRate = 1;
                }
                // Restore player visibility
                if (player) {
                    player.style.filter = '';
                    player.style.transition = '';
                }
            }
        }

        // Notify main process for stats
        if (count > 0 && window.potato?.reportAdsBlocked) {
            window.potato.reportAdsBlocked(count);
        }
    }

    // ===================================
    // YOUTUBE DIRECTOR AUTO-LOOP
    // ===================================
    if (window.location.host.includes('youtube.com')) {
        console.log('TESS: YouTube Director Active 🎬');

        // 1. Auto-Skip Ads Loop
        setInterval(() => {
            removeAds(true); // Silent mode
        }, 500); // Check every 500ms

        // 2. Inject TESS Button into Player
        setInterval(() => {
            const controls = document.querySelector('.ytp-right-controls');
            if (controls && !document.getElementById('tess-yt-btn')) {
                const btn = document.createElement('button');
                btn.id = 'tess-yt-btn';
                btn.className = 'ytp-button';
                btn.innerHTML = safeHTML(`<svg viewBox="0 0 24 24" style="width:100%;height:100%;padding:6px;fill:white;"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9v-2h2v2zm0-4H9V7h2v5z"/></svg>`);
                btn.title = "Ask TESS";
                btn.onclick = () => {
                    const title = document.querySelector('h1.ytd-video-primary-info-renderer')?.innerText || document.title;
                    const desc = document.querySelector('#description-inline-expander')?.innerText || "No description found.";

                    const panel = document.getElementById('tess-panel');
                    const fab = document.getElementById('tess-fab');
                    panel.classList.add('open');
                    fab.classList.add('active');

                    // Auto-prompt
                    askAI(`Summarize this video: "${title}"\nDescription: ${desc.substring(0, 500)}...`);
                };

                controls.insertBefore(btn, controls.firstChild);
            }
        }, 2000);
    }

    // Proactive Ad-Shield: Run every 500ms for faster response
    setInterval(() => removeAds(true), 500);

    // Initial delayed cleanup
    setTimeout(() => removeAds(false), 1500);

    // ============================================
    // SPONSORBLOCK-STYLE SEGMENT SKIPPING
    // ============================================
    const sponsorPatterns = [
        'subscribe', 'notification bell', 'like and subscribe',
        'sponsored by', 'this video is sponsored', 'speaking of which',
        'check out our sponsor', 'brought to you by', 'special thanks to'
    ];

    let lastSkipTime = 0;

    function detectSponsorSegment() {
        if (!window.location.host.includes('youtube.com')) return;

        const video = document.querySelector('video');
        if (!video || video.paused) return;

        // Don't skip too frequently (once every 10 seconds max)
        const now = Date.now();
        if (now - lastSkipTime < 10000) return;

        // Check video captions/subtitles for sponsor keywords
        const captionTrack = video.textTracks?.[0];
        if (captionTrack && captionTrack.activeCues) {
            for (const cue of captionTrack.activeCues) {
                const text = cue.text?.toLowerCase() || '';
                for (const pattern of sponsorPatterns) {
                    if (text.includes(pattern)) {
                        console.log('TESS: Detected sponsor segment, skipping 30s...');
                        if (Number.isFinite(video.duration)) {
                            video.currentTime = Math.min(video.currentTime + 30, video.duration - 1);
                        } else {
                            video.currentTime += 30;
                        }
                        lastSkipTime = now;
                        showSkipNotification('Skipped sponsor segment');
                        return;
                    }
                }
            }
        }
    }

    function showSkipNotification(message) {
        const notif = document.createElement('div');
        notif.style.cssText = `
            position: fixed; bottom: 80px; left: 50%; transform: translateX(-50%);
            background: rgba(212, 175, 55, 0.95); color: #000; padding: 8px 16px;
            border-radius: 20px; font-size: 12px; font-weight: 600; z-index: 9999;
            font-family: 'Outfit', sans-serif;
        `;
        notif.textContent = '⏭️ ' + message;
        document.body.appendChild(notif);
        setTimeout(() => notif.remove(), 3000);
    }

    // Check for sponsor segments every 2 seconds on YouTube
    setInterval(detectSponsorSegment, 2000);

    // Listen for signals from main process / sidebar TESS
    if (window.potato && window.potato.onTriggerTess) {
        window.potato.onTriggerTess((data) => {
            if (data === 'remove-ads') {
                removeAds(false);
            }
        });
    }

    // Input handlers
    sendBtn.addEventListener('click', () => {
        const val = input.value.trim();
        if (val) {
            askAI(val);
            input.value = '';
        }
    });

    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            const val = input.value.trim();
            if (val) {
                askAI(val);
                input.value = '';
            }
        }
    });

    // Init
    renderHistory();
    console.log('Universal TESS Agent Ready!');

    // ============================================
    // AI WRITING ASSISTANT
    // ============================================
    let activeTextField = null;
    let writeMenu = null;

    function createWriteMenu() {
        if (writeMenu) return;

        writeMenu = document.createElement('div');
        writeMenu.id = 'tess-write-menu';
        writeMenu.innerHTML = safeHTML(`
            <style>
                #tess-write-menu {
                    position: fixed;
                    background: rgba(20, 20, 20, 0.95);
                    backdrop-filter: blur(15px);
                    border: 1px solid rgba(212, 175, 55, 0.3);
                    border-radius: 10px;
                    padding: 6px;
                    z-index: 2147483647;
                    font-family: 'Outfit', sans-serif;
                    font-size: 13px;
                    display: none;
                    box-shadow: 0 8px 25px rgba(0,0,0,0.5);
                }
                #tess-write-menu.visible { display: block; }
                .write-option {
                    padding: 8px 14px;
                    color: #fff;
                    cursor: pointer;
                    border-radius: 6px;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    transition: background 0.15s;
                }
                .write-option:hover {
                    background: rgba(212, 175, 55, 0.2);
                }
                .write-option span { opacity: 0.6; font-size: 11px; }
            </style>
            <div class="write-option" data-action="improve">✨ Improve Writing</div>
            <div class="write-option" data-action="expand">📝 Expand</div>
            <div class="write-option" data-action="shorten">✂️ Shorten</div>
            <div class="write-option" data-action="formal">👔 Make Formal</div>
            <div class="write-option" data-action="casual">😊 Make Casual</div>
            <div class="write-option" data-action="fix">🔧 Fix Grammar</div>
            <div class="write-option" data-action="translate">🌐 Translate</div>
            <div class="write-option" data-action="persuasive">💪 Make Persuasive</div>
            <div class="write-option" data-action="simplify">🎯 Simplify</div>
        `);
        document.body.appendChild(writeMenu);

        writeMenu.addEventListener('click', async (e) => {
            const option = e.target.closest('.write-option');
            if (!option || !activeTextField) return;

            const action = option.dataset.action;
            const text = activeTextField.value || activeTextField.innerText;

            if (!text.trim()) {
                hideWriteMenu();
                return;
            }

            // Show loading state
            const originalText = option.innerHTML;
            option.innerHTML = safeHTML('⏳ Processing...');

            // Handle translation with language prompt
            let promptText = text;
            if (action === 'translate') {
                const lang = prompt('Translate to which language? (e.g., Spanish, French, Hindi)');
                if (!lang) { option.innerHTML = safeHTML(originalText); return; }
                promptText = `Translate to ${lang}: "${text}"`;
            }

            const prompts = {
                improve: `Improve this text while keeping its meaning: "${text}"`,
                expand: `Expand and elaborate on this text: "${text}"`,
                shorten: `Shorten this text while keeping the main points: "${text}"`,
                formal: `Rewrite this text in a professional, formal tone: "${text}"`,
                casual: `Rewrite this text in a friendly, casual tone: "${text}"`,
                fix: `Fix any grammar, spelling, and punctuation errors: "${text}"`,
                translate: promptText,
                persuasive: `Rewrite this text to be more persuasive and compelling: "${text}"`,
                simplify: `Simplify this text for easier understanding: "${text}"`
            };

            try {
                const result = await quickAiRequest(prompts[action]);
                if (result && activeTextField) {
                    if (activeTextField.value !== undefined) {
                        activeTextField.value = result;
                    } else {
                        activeTextField.innerText = result;
                    }
                    activeTextField.dispatchEvent(new Event('input', { bubbles: true }));
                }
            } catch (e) {
                console.error('TESS Write Error:', e);
            }

            hideWriteMenu();
        });
    }

    async function quickAiRequest(prompt) {
        try {
            if (!window.potato || !window.potato.askTess) {
                return "TESS Bridge Disconnected.";
            }
            const response = await window.potato.askTess({
                prompt: "[Writing Assistant Task] " + prompt,
                context: "Action: Writing Assistant",
                history: []
            });
            return response;
        } catch (e) {
            console.error("TESS QuickRequest Error:", e);
            return "Error calling TESS.";
        }
    }

    function showWriteMenu(x, y, field) {
        createWriteMenu();
        activeTextField = field;
        writeMenu.style.left = x + 'px';
        writeMenu.style.top = y + 'px';
        writeMenu.classList.add('visible');
    }

    function hideWriteMenu() {
        if (writeMenu) writeMenu.classList.remove('visible');
        activeTextField = null;
    }

    // Context menu for text fields
    document.addEventListener('contextmenu', (e) => {
        const target = e.target;
        const isEditable = target.isContentEditable ||
            target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA';

        if (isEditable && (target.value?.trim() || target.innerText?.trim())) {
            e.preventDefault();
            showWriteMenu(e.clientX, e.clientY, target);
        }
    });

    // Hide menu on click elsewhere
    document.addEventListener('click', (e) => {
        if (!e.target.closest('#tess-write-menu')) {
            hideWriteMenu();
        }
    });

    // ============================================
    // AI-ASSISTED DEVTOOLS
    // ============================================
    const errorLog = [];
    let devToolsPanel = null;

    // Intercept console errors
    const originalError = console.error;
    console.error = function (...args) {
        const errorMessage = args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ');
        errorLog.push({
            type: 'error',
            message: errorMessage,
            timestamp: new Date().toLocaleTimeString()
        });
        if (errorLog.length === 1 || errorLog.length % 5 === 0) showDevToolsHint();
        originalError.apply(console, args);
    };

    // Also capture warnings
    const originalWarn = console.warn;
    console.warn = function (...args) {
        const warnMessage = args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ');
        errorLog.push({
            type: 'warning',
            message: warnMessage,
            timestamp: new Date().toLocaleTimeString()
        });
        originalWarn.apply(console, args);
    };

    // Catch unhandled errors
    window.addEventListener('error', (e) => {
        errorLog.push({
            type: 'error',
            message: `${e.message} at ${e.filename}:${e.lineno}`,
            timestamp: new Date().toLocaleTimeString()
        });
        showDevToolsHint();
    });

    // Catch unhandled promise rejections
    window.addEventListener('unhandledrejection', (e) => {
        errorLog.push({
            type: 'error',
            message: `Unhandled Promise: ${e.reason}`,
            timestamp: new Date().toLocaleTimeString()
        });
        showDevToolsHint();
    });

    function showDevToolsHint() {
        if (devToolsPanel) return;

        const errorCount = errorLog.filter(e => e.type === 'error').length;
        const warnCount = errorLog.filter(e => e.type === 'warning').length;

        devToolsPanel = document.createElement('div');
        devToolsPanel.id = 'tess-devtools-hint';
        devToolsPanel.innerHTML = safeHTML(`
            <style>
                #tess-devtools-hint {
                    position: fixed;
                    bottom: 90px;
                    right: 24px;
                    background: ${errorCount > 0 ? 'rgba(255, 60, 60, 0.95)' : 'rgba(255, 180, 60, 0.95)'};
                    color: white;
                    padding: 10px 14px;
                    border-radius: 10px;
                    font-size: 12px;
                    cursor: pointer;
                    z-index: 2147483646;
                    font-family: 'Outfit', sans-serif;
                    box-shadow: 0 4px 15px rgba(255, 60, 60, 0.4);
                    display: flex;
                    align-items: center;
                    gap: 8px;
                }
            </style>
            <span>${errorCount > 0 ? '❌' : '⚠️'} ${errorCount} error(s), ${warnCount} warning(s) - Click for AI help</span>
        `);

        devToolsPanel.addEventListener('click', analyzeErrors);
        document.body.appendChild(devToolsPanel);

        setTimeout(() => {
            if (devToolsPanel) { devToolsPanel.remove(); devToolsPanel = null; }
        }, 15000);
    }

    async function analyzeErrors() {
        if (devToolsPanel) { devToolsPanel.remove(); devToolsPanel = null; }

        const panel = document.getElementById('tess-panel');
        if (panel && !panel.classList.contains('visible')) {
            panel.classList.add('visible');
        }

        const recentErrors = errorLog.slice(-5).map(e => `[${e.type.toUpperCase()}] ${e.message}`).join('\n');

        const debugPrompt = `Analyze these JavaScript console issues and provide SPECIFIC fix code:

${recentErrors}

For each issue:
1. Explain what caused it
2. Provide the EXACT code to fix it
3. Rate severity (critical/medium/low)`;

        askAI(debugPrompt);
    }

    // Add "Analyze Page Errors" action to TESS
    const originalHandleAction = handleAgentAction;
    handleAgentAction = function (actionData, msgElement) {
        if (actionData.action === 'analyze_errors') {
            if (errorLog.length > 0) {
                const summary = errorLog.slice(-10).map(e => `[${e.timestamp}] ${e.message}`).join('\n');
                msgElement.innerHTML += safeHTML(`<div style="background:rgba(255,60,60,0.2);padding:10px;border-radius:8px;margin-top:10px;font-size:12px;white-space:pre-wrap;">${summary}</div>`);
            } else {
                msgElement.innerHTML += safeHTML(`<div style="color:#4ade80;">✓ No errors detected on this page!</div>`);
            }
            return;
        }
        originalHandleAction(actionData, msgElement);
    };

    console.log('TESS AI DevTools Assistant Ready!');

    // ==========================================
    // WORKFLOW RECORDING LOGIC
    // ==========================================
    let isRecording = false;

    if (window.potato) {
        if (window.potato.onStartRecording) {
            window.potato.onStartRecording(() => {
                console.log("TESS: Recording started...");
                isRecording = true;
                showRecordingIndicator(true);
                attachRecordingListeners();
            });
        }

        if (window.potato.onStopRecording) {
            window.potato.onStopRecording(() => {
                console.log("TESS: Recording stopped.");
                isRecording = false;
                showRecordingIndicator(false);
                detachRecordingListeners();
            });
        }

        // Listen for execution commands from the workflow engine
        if (window.potato.onExecuteAgentAction) {
            window.potato.onExecuteAgentAction((action) => {
                executeRecordedAction(action);
            });
        }
    }

    function showRecordingIndicator(show) {
        let indicator = document.getElementById('tess-recording-indicator');
        if (show) {
            if (!indicator) {
                indicator = document.createElement('div');
                indicator.id = 'tess-recording-indicator';
                indicator.style.cssText = `
                    position: fixed; top: 10px; right: 10px; z-index: 2147483647;
                    padding: 8px 16px; background: rgba(220, 38, 38, 0.9);
                    color: white; border-radius: 20px; font-weight: bold;
                    box-shadow: 0 0 15px rgba(220, 38, 38, 0.6);
                    pointer-events: none; animation: tess-pulse-red 2s infinite;
                    font-family: sans-serif; font-size: 13px; display: flex; align-items: center; gap: 8px;
                `;
                indicator.innerHTML = '<span style="width:8px;height:8px;background:white;border-radius:50%;"></span> REC';

                const style = document.createElement('style');
                style.textContent = `@keyframes tess-pulse-red { 0% { opacity: 1; } 50% { opacity: 0.7; } 100% { opacity: 1; } }`;
                document.head.appendChild(style);
                document.body.appendChild(indicator);
            }
            indicator.style.display = 'flex';
        } else if (indicator) {
            indicator.style.display = 'none';
        }
    }

    function attachRecordingListeners() {
        document.addEventListener('click', handleRecordClick, true);
        document.addEventListener('input', handleRecordInput, true);
        document.addEventListener('keydown', handleRecordKeydown, true);
    }

    function detachRecordingListeners() {
        document.removeEventListener('click', handleRecordClick, true);
        document.removeEventListener('input', handleRecordInput, true);
        document.removeEventListener('keydown', handleRecordKeydown, true);
    }

    function handleRecordClick(e) {
        if (!isRecording) return;
        // Don't record clicks on TESS overlay itself
        if (e.target.closest('#tess-overlay') || e.target.closest('#tess-recording-indicator')) return;

        const selector = getUniqueSelector(e.target);
        const action = {
            type: 'click',
            selector: selector,
            details: {
                text: e.target.innerText ? e.target.innerText.substring(0, 50) : '',
                tagName: e.target.tagName
            },
            timestamp: Date.now()
        };

        console.log("Recorded Click:", action);
        window.potato.sendRecordedAction(action);
    }

    let inputDebounce = null;
    function handleRecordInput(e) {
        if (!isRecording) return;
        if (e.target.closest('#tess-overlay')) return;

        // Debounce input to avoid spam
        if (inputDebounce) clearTimeout(inputDebounce);
        inputDebounce = setTimeout(() => {
            const selector = getUniqueSelector(e.target);
            // Handle contenteditable (like WhatsApp Web)
            const isContentEditable = e.target.isContentEditable;
            const value = isContentEditable ? e.target.innerText : e.target.value;

            const action = {
                type: 'input',
                selector: selector,
                value: value,
                isContentEditable: isContentEditable,
                timestamp: Date.now()
            };
            console.log("Recorded Input:", action);
            window.potato.sendRecordedAction(action);
        }, 500);
    }

    function handleRecordKeydown(e) {
        if (!isRecording) return;
        if (e.target.closest('#tess-overlay')) return;

        if (e.key === 'Enter') {
            const selector = getUniqueSelector(e.target);
            const action = {
                type: 'keydown',
                key: 'Enter',
                selector: selector,
                timestamp: Date.now()
            };
            window.potato.sendRecordedAction(action);
        }
    }

    function getUniqueSelector(el) {
        if (el.id) return '#' + el.id;
        if (el === document.body) return 'body';

        // Try accessible attributes often used in SPAs (WhatsApp, Gmail)
        if (el.getAttribute('aria-label')) {
            return `${el.tagName.toLowerCase()}[aria-label="${el.getAttribute('aria-label')}"]`;
        }
        if (el.getAttribute('title')) {
            return `${el.tagName.toLowerCase()}[title="${el.getAttribute('title')}"]`;
        }
        if (el.getAttribute('data-testid')) {
            return `${el.tagName.toLowerCase()}[data-testid="${el.getAttribute('data-testid')}"]`;
        }

        // Try class names
        let selector = el.tagName.toLowerCase();
        if (el.className && typeof el.className === 'string' && el.className.trim() !== '') {
            const classes = el.className.split(' ').filter(c => c.trim().length > 0 && !c.includes(':')).map(c => '.' + c).join('');
            // Classes might be not unique, so check
            if (classes.length > 0) {
                const testSelector = selector + classes;
                try {
                    if (document.querySelectorAll(testSelector).length === 1) return testSelector;
                } catch (e) { }
            }
        }

        // Use hierarchy
        let parent = el.parentElement;
        if (parent) {
            const siblings = Array.from(parent.children);
            const index = siblings.indexOf(el);
            return getUniqueSelector(parent) + ` > :nth-child(${index + 1})`;
        }

        return selector;
    }

    function executeRecordedAction(action) {
        console.log("Executing Action:", action);

        if (action.type === 'click') {
            const el = document.querySelector(action.selector);
            if (el) {
                // Determine raw center for visual feedback
                const rect = el.getBoundingClientRect();
                createClickRipple(rect.left + rect.width / 2, rect.top + rect.height / 2);

                // Simulate full click sequence for better compatibility
                el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
                el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));
                el.click();
                el.focus();

            } else {
                console.warn('Element not found for click:', action.selector);
            }
        } else if (action.type === 'input') {
            const el = document.querySelector(action.selector);
            if (el) {
                el.focus();
                if (action.isContentEditable) {
                    el.innerText = action.value;
                } else {
                    el.value = action.value;
                }
                el.dispatchEvent(new Event('input', { bubbles: true }));
                el.dispatchEvent(new Event('change', { bubbles: true }));
                // React/Framework hack: trigger key events to ensure state updates
                el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
            }
        } else if (action.type === 'keydown') {
            const el = document.querySelector(action.selector) || document.activeElement;
            if (el) {
                el.dispatchEvent(new KeyboardEvent('keydown', {
                    key: action.key,
                    code: action.key,
                    keyCode: action.key === 'Enter' ? 13 : 0,
                    bubbles: true
                }));
                // Special handling for Enter if it's a form
                if (action.key === 'Enter' && el.form) {
                    el.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
                    // Sometimes just submitting the form is needed if JS doesn't catch it
                    if (!el.defaultPrevented) el.form.submit();
                }
            }
        }
    }

    function createClickRipple(x, y) {
        const ripple = document.createElement('div');
        ripple.style.cssText = `
            position: fixed; left: ${x}px; top: ${y}px;
            width: 20px; height: 20px; background: rgba(212, 175, 55, 0.6);
            border-radius: 50%; pointer-events: none; transform: translate(-50%, -50%);
            animation: tess-ripple 0.5s ease-out; z-index: 999999;
        `;
        document.body.appendChild(ripple);
        setTimeout(() => ripple.remove(), 500);

        if (!document.getElementById('tess-ripple-style')) {
            const style = document.createElement('style');
            style.id = 'tess-ripple-style';
            style.textContent = `@keyframes tess-ripple { to { opacity: 0; transform: translate(-50%, -50%) scale(5); } }`;
            document.head.appendChild(style);
        }
    }
})();
