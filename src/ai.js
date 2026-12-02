// TESS AI-First Assistant — Modular Live Groq & Ollama Model Discovery + Multi-Tab Context
(function () {
    const GROQ_BASE = 'https://api.groq.com/openai/v1';
    const NON_CHAT_MODEL_PATTERN = /whisper|tts|orpheus|guard|safeguard|embed|rerank|moderation/i;
    const VISION_MODEL_PATTERN = /llama-4|scout|maverick|vision|llava|qwen.*vl|minicpm-v/i;

    let groqKeys = [];
    let keyIndex = 0;
    let ollamaHost = 'http://localhost:11434';
    let defaultOllamaModel = 'llama3.2';

    let provider = localStorage.getItem('potato_ai_provider') || 'groq'; // 'groq' | 'ollama'
    let selectedModel = localStorage.getItem('potato_ai_model') || '';
    let groqModels = [];   // [{ id, owned_by, context_window }]
    let ollamaModels = []; // [{ id, owned_by, context_window }]
    let dropdownOpen = false;

    let includeActiveTab = true;
    let includeAllTabs = false;
    let visualAgentMode = false;
    let attachedSelection = '';
    let conversationHistory = [];
    let activeAbortController = null;

    // DOM Elements
    const messagesEl = document.getElementById('tess-messages');
    const inputEl = document.getElementById('tess-input');
    const sendBtn = document.getElementById('tess-send-btn');
    const stopBtn = document.getElementById('tess-stop-btn');
    const clearBtn = document.getElementById('tess-clear-btn');

    const modelTriggerBtn = document.getElementById('ai-model-trigger');
    const refreshModelsBtn = document.getElementById('ai-refresh-models-btn');
    const modelDropdown = document.getElementById('ai-model-dropdown');
    const modelListEl = document.getElementById('ai-model-list');
    const customModelInput = document.getElementById('ai-custom-model-input');
    const statusDot = document.getElementById('ai-status-dot');
    const providerLabel = document.getElementById('ai-provider-label');
    const mpTabs = Array.from(document.querySelectorAll('.mp-tab'));

    const ctxActiveBtn = document.getElementById('ctx-active-tab');
    const ctxActiveLabel = document.getElementById('ctx-active-label');
    const ctxAllBtn = document.getElementById('ctx-all-tabs');
    const ctxAllLabel = document.getElementById('ctx-all-label');
    const ctxAgentBtn = document.getElementById('ctx-agent-mode');
    const ctxSelectionChip = document.getElementById('ctx-selection-chip');
    const ctxSelectionLabel = document.getElementById('ctx-selection-label');
    const ctxSelectionClear = document.getElementById('ctx-selection-clear');

    // =========================================================================
    // Safe Rich Markdown + Collapsible Reasoning Renderer
    // =========================================================================
    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function formatInline(escapedLine) {
        return escapedLine
            .replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>')
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/\*([^*]+)\*/g, '<em>$1</em>')
            .replace(
                /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
                '<a class="md-link" data-ext-url="$2">$1</a>'
            );
    }

    function renderMarkdown(rawText, externalReasoning = '') {
        let text = String(rawText || '');
        let extractedThink = externalReasoning ? String(externalReasoning) : '';

        // Extract <think>...</think> blocks if emitted inline by reasoning models (e.g. Qwen / DeepSeek)
        text = text.replace(/<think>([\s\S]*?)<\/think>/gi, (_m, inner) => {
            extractedThink += (extractedThink ? '\n' : '') + inner.trim();
            return '';
        });
        // Handle unclosed <think> while streaming
        const openThinkIdx = text.indexOf('<think>');
        if (openThinkIdx !== -1) {
            extractedThink += (extractedThink ? '\n' : '') + text.slice(openThinkIdx + 7).trim();
            text = text.slice(0, openThinkIdx);
        }

        let reasoningHtml = '';
        if (extractedThink.trim()) {
            reasoningHtml =
                `<details class="tess-reasoning">` +
                `<summary>THOUGHT PROCESS</summary>` +
                `<div class="tess-reasoning-body">${escapeHtml(extractedThink.trim())}</div>` +
                `</details>`;
        }

        if (!text.trim()) {
            return reasoningHtml || '';
        }

        const codeBlocks = [];
        const withPlaceholders = text.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_m, lang, code) => {
            const idx = codeBlocks.length;
            const cleanLang = escapeHtml(lang || 'code');
            const escapedCode = escapeHtml(code.replace(/\n$/, ''));
            const encodedRaw = encodeURIComponent(code.replace(/\n$/, ''));
            codeBlocks.push(
                `<div class="md-code-block">` +
                    `<div class="md-code-header"><span>${cleanLang}</span><button class="md-copy-btn" data-copy="${encodedRaw}">Copy</button></div>` +
                    `<pre><code>${escapedCode}</code></pre>` +
                `</div>`
            );
            return `\n@@CODEBLOCK_${idx}@@\n`;
        });

        const lines = withPlaceholders.split(/\r?\n/);
        const html = [];
        let inUl = false;
        let inOl = false;

        const closeLists = () => {
            if (inUl) { html.push('</ul>'); inUl = false; }
            if (inOl) { html.push('</ol>'); inOl = false; }
        };

        for (const rawLine of lines) {
            const trimmed = rawLine.trim();
            const blockMatch = trimmed.match(/^@@CODEBLOCK_(\d+)@@$/);
            if (blockMatch) {
                closeLists();
                html.push(codeBlocks[Number(blockMatch[1])] || '');
                continue;
            }
            if (!trimmed) {
                closeLists();
                continue;
            }

            const escaped = escapeHtml(trimmed);
            if (escaped.startsWith('### ')) {
                closeLists();
                html.push(`<h3>${formatInline(escaped.slice(4))}</h3>`);
            } else if (escaped.startsWith('## ')) {
                closeLists();
                html.push(`<h2>${formatInline(escaped.slice(3))}</h2>`);
            } else if (escaped.startsWith('# ')) {
                closeLists();
                html.push(`<h1>${formatInline(escaped.slice(2))}</h1>`);
            } else if (escaped.startsWith('&gt; ')) {
                closeLists();
                html.push(`<blockquote>${formatInline(escaped.slice(5))}</blockquote>`);
            } else if (/^[-*]\s+/.test(escaped)) {
                if (inOl) { html.push('</ol>'); inOl = false; }
                if (!inUl) { html.push('<ul>'); inUl = true; }
                html.push(`<li>${formatInline(escaped.replace(/^[-*]\s+/, ''))}</li>`);
            } else if (/^\d+\.\s+/.test(escaped)) {
                if (inUl) { html.push('</ul>'); inUl = false; }
                if (!inOl) { html.push('<ol>'); inOl = true; }
                html.push(`<li>${formatInline(escaped.replace(/^\d+\.\s+/, ''))}</li>`);
            } else {
                closeLists();
                html.push(`<p>${formatInline(escaped)}</p>`);
            }
        }

        closeLists();
        return `${reasoningHtml}<div class="md-body">${html.join('')}</div>`;
    }

    // =========================================================================
    // Modular Live Model Discovery (Groq /v1/models & Ollama /api/tags)
    // =========================================================================
    function getGroqKey() {
        if (groqKeys.length === 0) return '';
        return groqKeys[keyIndex % groqKeys.length];
    }

    function rotateGroqKey() {
        if (groqKeys.length > 1) keyIndex = (keyIndex + 1) % groqKeys.length;
    }

    function scoreGroqModel(m) {
        const id = (m.id || '').toLowerCase();
        let score = (m.context_window || 0) >= 65536 ? 50 : 10;
        if (/qwen|llama|deepseek|gpt-oss-120b|mixtral|gemma/i.test(id)) score += 30;
        if (/70b|120b|32b|27b/i.test(id)) score += 15;
        return score;
    }

    function formatCtxWindow(ctx) {
        if (!ctx || !Number.isFinite(ctx)) return '';
        if (ctx >= 1000) return `${Math.round(ctx / 1024)}K`;
        return String(ctx);
    }

    function shortModelName(modelId) {
        if (!modelId) return 'Select Model';
        const parts = String(modelId).split('/');
        return parts[parts.length - 1];
    }

    function updateModelPillUI(statusState) {
        if (statusDot && statusState) {
            statusDot.className = `ai-dot ${statusState}`;
        }
        const prefix = provider === 'groq' ? 'GROQ' : 'LOCAL';
        if (providerLabel) {
            providerLabel.textContent = selectedModel
                ? `${prefix} · ${shortModelName(selectedModel)}`
                : `${prefix} · No model`;
        }
        if (modelTriggerBtn) {
            modelTriggerBtn.title = `Active Model: ${selectedModel || 'None'} (${provider.toUpperCase()}) — Click to switch`;
        }
    }

    async function fetchLiveGroqModels() {
        if (groqKeys.length === 0) {
            groqModels = [];
            return [];
        }

        for (let attempt = 0; attempt < groqKeys.length; attempt++) {
            const key = getGroqKey();
            try {
                const res = await fetch(`${GROQ_BASE}/models`, {
                    headers: { Authorization: `Bearer ${key}` },
                    signal: AbortSignal.timeout(6000)
                });
                if (!res.ok) {
                    rotateGroqKey();
                    continue;
                }
                const payload = await res.json();
                const rawList = Array.isArray(payload?.data) ? payload.data : [];

                // Filter to active text/chat generation models, excluding STT/TTS/guard/embedding classifiers
                let chatModels = rawList.filter((m) => {
                    if (!m?.id || m.active === false) return false;
                    if (NON_CHAT_MODEL_PATTERN.test(m.id)) return false;
                    if (Number.isFinite(m.context_window) && m.context_window < 2048) return false;
                    return true;
                });

                // Fallback to all active models if filter was too strict
                if (chatModels.length === 0) {
                    chatModels = rawList.filter((m) => m?.id && m.active !== false);
                }

                chatModels.sort((a, b) => scoreGroqModel(b) - scoreGroqModel(a));
                groqModels = chatModels.map((m) => ({
                    id: m.id,
                    ownedBy: m.owned_by || 'Groq',
                    contextWindow: m.context_window || 0
                }));
                return groqModels;
            } catch (_err) {
                rotateGroqKey();
            }
        }
        return groqModels;
    }

    async function fetchLiveOllamaModels() {
        try {
            const res = await fetch(`${ollamaHost}/api/tags`, { signal: AbortSignal.timeout(3000) });
            if (!res.ok) throw new Error('Ollama unreachable');
            const data = await res.json();
            const list = Array.isArray(data?.models) ? data.models : [];
            ollamaModels = list.map((m) => ({
                id: m.name || m.model,
                ownedBy: m.details?.parameter_size || 'Local Ollama',
                contextWindow: 0
            }));
            if (ollamaModels.length === 0 && defaultOllamaModel) {
                ollamaModels = [{ id: defaultOllamaModel, ownedBy: 'Configured .env', contextWindow: 0 }];
            }
            return ollamaModels;
        } catch (_e) {
            ollamaModels = defaultOllamaModel
                ? [{ id: defaultOllamaModel, ownedBy: 'Offline · Check Ollama', contextWindow: 0 }]
                : [];
            return ollamaModels;
        }
    }

    async function refreshModelsForActiveProvider(forcePickBest = false) {
        updateModelPillUI('checking');
        if (provider === 'groq') {
            const list = await fetchLiveGroqModels();
            if (list.length > 0) {
                const exists = list.some((m) => m.id === selectedModel);
                if (!selectedModel || !exists || forcePickBest) {
                    selectedModel = list[0].id;
                    localStorage.setItem('potato_ai_model', selectedModel);
                }
                updateModelPillUI('online');
            } else {
                updateModelPillUI('offline');
            }
        } else {
            const list = await fetchLiveOllamaModels();
            const isOnline = list.length > 0 && !String(list[0].ownedBy).startsWith('Offline');
            if (list.length > 0 && (!selectedModel || !list.some((m) => m.id === selectedModel) || forcePickBest)) {
                selectedModel = list[0].id;
                localStorage.setItem('potato_ai_model', selectedModel);
            }
            updateModelPillUI(isOnline ? 'online' : 'offline');
        }
        if (dropdownOpen) renderModelDropdownList();
    }

    function selectModel(nextProvider, modelId) {
        provider = nextProvider;
        selectedModel = modelId;
        localStorage.setItem('potato_ai_provider', provider);
        localStorage.setItem('potato_ai_model', selectedModel);
        updateModelPillUI('online');
        closeModelDropdown();
    }

    function renderModelDropdownList() {
        if (!modelListEl) return;
        mpTabs.forEach((btn) => btn.classList.toggle('active', btn.dataset.mp === provider));
        const activeList = provider === 'groq' ? groqModels : ollamaModels;
        modelListEl.innerHTML = '';

        if (activeList.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'empty-inline';
            empty.textContent = provider === 'groq'
                ? 'No live Groq models found. Check GROQ_API_KEY in .env.'
                : `No Ollama models detected at ${ollamaHost}.`;
            modelListEl.appendChild(empty);
            return;
        }

        activeList.forEach((m) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `model-option${m.id === selectedModel ? ' selected' : ''}`;

            const info = document.createElement('div');
            info.className = 'model-opt-info';
            const idEl = document.createElement('span');
            idEl.className = 'model-opt-id';
            idEl.textContent = m.id;
            const subEl = document.createElement('span');
            subEl.className = 'model-opt-sub';
            subEl.textContent = m.ownedBy;
            info.appendChild(idEl);
            info.appendChild(subEl);
            btn.appendChild(info);

            const ctxStr = formatCtxWindow(m.contextWindow);
            if (ctxStr) {
                const badge = document.createElement('span');
                badge.className = 'model-ctx-badge';
                badge.textContent = ctxStr;
                btn.appendChild(badge);
            }

            btn.addEventListener('click', () => selectModel(provider, m.id));
            modelListEl.appendChild(btn);
        });
    }

    function toggleModelDropdown() {
        dropdownOpen = !dropdownOpen;
        modelDropdown?.classList.toggle('hidden', !dropdownOpen);
        if (dropdownOpen) renderModelDropdownList();
    }

    function closeModelDropdown() {
        dropdownOpen = false;
        modelDropdown?.classList.add('hidden');
    }

    modelTriggerBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleModelDropdown();
    });

    refreshModelsBtn?.addEventListener('click', async (e) => {
        e.stopPropagation();
        await refreshModelsForActiveProvider(false);
    });

    mpTabs.forEach((tab) => {
        tab.addEventListener('click', async (e) => {
            e.stopPropagation();
            provider = tab.dataset.mp;
            localStorage.setItem('potato_ai_provider', provider);
            await refreshModelsForActiveProvider(false);
            renderModelDropdownList();
        });
    });

    customModelInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const val = customModelInput.value.trim();
            if (val) {
                customModelInput.value = '';
                selectModel(provider, val);
            }
        }
    });

    document.addEventListener('click', (e) => {
        if (dropdownOpen && !e.target.closest('.model-selector-wrap')) {
            closeModelDropdown();
        }
    });

    let envGroqKeys = [];

    function loadMergedGroqKeys() {
        let userKeys = [];
        try {
            const raw = localStorage.getItem('potato_groq_keys');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    userKeys = parsed.map((k) => String(k || '').trim()).filter(Boolean);
                }
            }
        } catch (_e) {}
        const seen = new Set();
        const merged = [];
        for (const k of [...userKeys, ...envGroqKeys]) {
            if (k && !seen.has(k)) {
                seen.add(k);
                merged.push(k);
            }
        }
        groqKeys = merged;
        if (keyIndex >= groqKeys.length) keyIndex = 0;
        return groqKeys;
    }

    async function setUserGroqKeys(keys) {
        const cleaned = Array.from(new Set((Array.isArray(keys) ? keys : []).map((k) => String(k || '').trim()).filter(Boolean)));
        localStorage.setItem('potato_groq_keys', JSON.stringify(cleaned));
        loadMergedGroqKeys();
        if (groqKeys.length > 0 && provider !== 'groq') {
            provider = 'groq';
            localStorage.setItem('potato_ai_provider', 'groq');
        }
        await refreshModelsForActiveProvider(false);
        return { total: groqKeys.length, userCount: cleaned.length, envCount: envGroqKeys.length };
    }

    async function initConfig() {
        try {
            const cfg = await window.potato.getEnvConfig();
            if (cfg.OLLAMA_HOST) ollamaHost = cfg.OLLAMA_HOST;
            if (cfg.OLLAMA_MODEL) defaultOllamaModel = cfg.OLLAMA_MODEL;
            if (cfg.GROQ_API_KEY) {
                envGroqKeys = cfg.GROQ_API_KEY.split(',').map((k) => k.trim()).filter(Boolean);
            }
            loadMergedGroqKeys();
            if (groqKeys.length === 0 && provider === 'groq') {
                provider = 'ollama';
            }
            await refreshModelsForActiveProvider(false);
        } catch (_err) {
            updateModelPillUI('offline');
        }
    }

    // =========================================================================
    // Welcome Screen & Context Bar
    // =========================================================================
    function renderWelcomeState() {
        if (!messagesEl) return;
        messagesEl.innerHTML = `
            <div class="tess-welcome">
                <div class="tess-welcome-badge">✦ TESS Intelligence</div>
                <h2>Read between your tabs.</h2>
                <p>Ask TESS about the current page, synthesize across all open <code>@tabs</code>, or control the browser naturally.</p>
                <div class="starter-grid">
                    <button class="starter-card" data-prompt="Summarize this page with a crisp TL;DR and bulleted key takeaways.">
                        <strong>Summarize page</strong>
                        <span>TL;DR &amp; key points</span>
                    </button>
                    <button class="starter-card" data-prompt="What are the most important insights, claims, and caveats on this page?">
                        <strong>Key insights</strong>
                        <span>Deep breakdown</span>
                    </button>
                    <button class="starter-card" data-all-tabs="1" data-prompt="Compare and synthesize all my open @tabs into a structured overview.">
                        <strong>Compare @tabs</strong>
                        <span>Read across open tabs</span>
                    </button>
                    <button class="starter-card" data-yt-summary="1" data-prompt="Summarize this YouTube video">
                        <strong>YouTube Video Chapters</strong>
                        <span>Timestamped transcript summary</span>
                    </button>
                    <button class="starter-card" data-prompt="Explain the core concepts on this page simply, as if teaching a smart colleague.">
                        <strong>Explain simply</strong>
                        <span>Plain-English clarity</span>
                    </button>
                </div>
            </div>
        `;
    }

    function updateTabChipCounts(tabsList = [], currentActiveId = null) {
        const count = Array.isArray(tabsList) ? tabsList.length : 1;
        if (ctxAllLabel) ctxAllLabel.textContent = `All Tabs (${count})`;
        const active = Array.isArray(tabsList) ? tabsList.find((t) => t.id === currentActiveId) : null;
        if (ctxActiveLabel) {
            const title = active?.title && active.title !== 'New Tab'
                ? active.title.slice(0, 18) + (active.title.length > 18 ? '…' : '')
                : 'Current Tab';
            ctxActiveLabel.textContent = title;
        }
    }

    function attachSelection(text) {
        attachedSelection = (text || '').trim();
        if (!ctxSelectionChip || !ctxSelectionLabel) return;
        if (attachedSelection) {
            const preview = attachedSelection.slice(0, 22) + (attachedSelection.length > 22 ? '…' : '');
            ctxSelectionLabel.textContent = `"${preview}"`;
            ctxSelectionChip.title = attachedSelection.slice(0, 300);
            ctxSelectionChip.classList.remove('hidden');
        } else {
            ctxSelectionChip.classList.add('hidden');
        }
    }

    function enableAllTabsContext() {
        includeAllTabs = true;
        ctxAllBtn?.classList.add('active');
    }

    ctxActiveBtn?.addEventListener('click', () => {
        includeActiveTab = !includeActiveTab;
        ctxActiveBtn.classList.toggle('active', includeActiveTab);
    });

    ctxAllBtn?.addEventListener('click', () => {
        includeAllTabs = !includeAllTabs;
        ctxAllBtn.classList.toggle('active', includeAllTabs);
    });

    ctxAgentBtn?.addEventListener('click', () => {
        visualAgentMode = !visualAgentMode;
        ctxAgentBtn.classList.toggle('active', visualAgentMode);
    });

    ctxSelectionClear?.addEventListener('click', (e) => {
        e.stopPropagation();
        attachSelection('');
    });

    clearBtn?.addEventListener('click', () => {
        if (activeAbortController) activeAbortController.abort();
        conversationHistory = [];
        renderWelcomeState();
    });

    // =========================================================================
    // Core Streaming Ask Flow (Self-Healing Model Fallback + Reasoning Support)
    // =========================================================================
    function setStreamingUiState(streaming) {
        sendBtn?.classList.toggle('hidden', streaming);
        stopBtn?.classList.toggle('hidden', !streaming);
    }

    stopBtn?.addEventListener('click', () => {
        if (activeAbortController) {
            activeAbortController.abort();
            activeAbortController = null;
        }
        setStreamingUiState(false);
    });

    async function buildBrowserContextBlock(promptText) {
        const parts = [];
        const wantsAllTabs = includeAllTabs || /@tabs\b|all\s+(open\s+)?tabs|compare\s+(open\s+)?tabs/i.test(promptText);

        if (attachedSelection) {
            parts.push(`=== USER SELECTED TEXT ===\n${attachedSelection}\n=== END SELECTED TEXT ===`);
        }

        if (wantsAllTabs) {
            const allTabs = await window.potato.getAllTabsContext();
            if (Array.isArray(allTabs) && allTabs.length > 0) {
                const formatted = allTabs.map((t, idx) =>
                    `[Tab ${idx + 1}${t.isActive ? ' - ACTIVE' : ''}] Title: ${t.title}\nURL: ${t.url}\nContent: ${t.content || '(No article text)'}`
                ).join('\n\n---\n\n');
                parts.push(`=== ALL OPEN TABS (${allTabs.length}) ===\n${formatted}\n=== END ALL TABS ===`);
            }
        } else if (includeActiveTab) {
            const activeCtx = await window.potato.getActiveTabContext();
            if (activeCtx && activeCtx.url) {
                parts.push(
                    `=== ACTIVE TAB ===\nTitle: ${activeCtx.title}\nURL: ${activeCtx.url}` +
                    (activeCtx.description ? `\nDescription: ${activeCtx.description}` : '') +
                    (activeCtx.selectedText && !attachedSelection ? `\nHighlighted: ${activeCtx.selectedText}` : '') +
                    (activeCtx.content ? `\nPage Content:\n${activeCtx.content}` : '') +
                    `\n=== END ACTIVE TAB ===`
                );
            }
        }

        const tabList = (window.currentTabs || [])
            .map((t, idx) => `[${idx + 1}] "${t.title}" (${t.url}) [id=${t.id}]`)
            .join('\n');
        if (tabList) parts.push(`=== OPEN TAB LIST ===\n${tabList}`);

        return { contextText: parts.join('\n\n'), usedAllTabs: wantsAllTabs };
    }

    async function ask(rawPrompt) {
        const prompt = (rawPrompt || '').trim();
        if (!prompt) return;

        if (activeAbortController) activeAbortController.abort();

        const welcome = messagesEl.querySelector('.tess-welcome');
        if (welcome) welcome.remove();

        const userEl = document.createElement('div');
        userEl.className = 'msg-user';
        userEl.textContent = prompt;
        messagesEl.appendChild(userEl);

        const aiEl = document.createElement('div');
        aiEl.className = 'msg-ai';
        const wantsMulti = includeAllTabs || /@tabs\b|all\s+(open\s+)?tabs|compare\s+(open\s+)?tabs/i.test(prompt);
        aiEl.innerHTML = `<div class="tess-step-status"><span class="tab-spinner"></span><span>${
            wantsMulti ? 'Reading across open tabs…' : 'Reading page context…'
        }</span></div>`;
        messagesEl.appendChild(aiEl);
        messagesEl.scrollTop = messagesEl.scrollHeight;

        setStreamingUiState(true);
        activeAbortController = new AbortController();

        try {
            if (!selectedModel) {
                await refreshModelsForActiveProvider(true);
            }

            let activePageUrl = '';
            if (includeActiveTab && !wantsMulti && !attachedSelection && conversationHistory.length === 0 && window.potato?.getAiCache) {
                const quickCtx = await window.potato.getActiveTabContext();
                activePageUrl = quickCtx?.url || '';
                if (activePageUrl && !activePageUrl.startsWith('potato://')) {
                    const cached = await window.potato.getAiCache(activePageUrl, prompt);
                    if (cached) {
                        aiEl.innerHTML = `<div class="tess-cache-badge">⚡ Instant from TESS Cache</div>` + renderMarkdown(cached);
                        conversationHistory.push({ role: 'user', content: prompt });
                        conversationHistory.push({ role: 'assistant', content: cached });
                        return;
                    }
                }
            }

            const { contextText } = await buildBrowserContextBlock(prompt);
            if (!activePageUrl) {
                const curTab = window.getActiveTabObj ? window.getActiveTabObj() : null;
                activePageUrl = curTab?.rawUrl || curTab?.url || '';
            }

            if (shouldUseVisualAgent(prompt)) {
                await runVisualBrowserAgent(prompt, aiEl, activeAbortController.signal);
                return;
            }

            aiEl.innerHTML = `<div class="tess-step-status"><span class="tab-spinner"></span><span>Synthesizing via ${escapeHtml(shortModelName(selectedModel))}…</span></div>`;

            const systemPrompt = [
                'You are TESS, the native AI assistant built into POTATO Browser.',
                'Style: Clear, sharp, well-structured Markdown. Use concise headings, bullet points, bold key terms, and code blocks where helpful. Never add fluff.',
                '',
                'Modes:',
                '1. CONVERSATION / SYNTHESIS (default): Answer questions, summarize @tab, compare @tabs, explain passages, draft text, or write code in clean Markdown.',
                '2. BROWSER ACTION (ONLY when the user explicitly commands browser navigation or interaction like "open youtube.com", "open github in a new tab", "go back", "reload", "close this tab", "click Sign In", "scroll down"):',
                '   Output ONLY a single JSON object with NO markdown fences:',
                '   {"action":"navigate","url":"https://...","summary":"Navigating to ..."}',
                '   {"action":"new_tab","url":"https://...","summary":"Opened new tab ..."}',
                '   {"action":"close_current_tab","summary":"Closed active tab"}',
                '   {"action":"switch_tab","tabNumber":1,"summary":"Switched to tab 1"}',
                '   {"action":"reload","summary":"Reloaded page"}',
                '   {"action":"go_back","summary":"Went back"}',
                '   {"action":"go_forward","summary":"Went forward"}',
                '   {"action":"click","target":"Button Text","summary":"Clicked Button Text"}',
                '   {"action":"type","target":"Search","value":"query","summary":"Typed query"}',
                '   {"action":"scroll","direction":"down","summary":"Scrolled down"}',
                '',
                contextText ? `BROWSER CONTEXT:\n${contextText}` : ''
            ].join('\n');

            let result = { content: '', reasoning: '' };
            if (provider === 'groq' && groqKeys.length > 0) {
                result = await streamGroq(systemPrompt, prompt, aiEl, activeAbortController.signal, 0, false);
            } else {
                const ollamaOut = await streamOllama(systemPrompt, prompt, aiEl, activeAbortController.signal);
                result = { content: ollamaOut, reasoning: '' };
            }

            if (result.content || result.reasoning) {
                await handleFinalAiOutput(result.content, result.reasoning, aiEl);
                const cleanAnswer = result.content.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
                const isActionJson = cleanAnswer.startsWith('{') && cleanAnswer.includes('"action"');
                if (!isActionJson && cleanAnswer && activePageUrl && !activePageUrl.startsWith('potato://') && !wantsMulti && !attachedSelection && conversationHistory.length === 0) {
                    window.potato?.setAiCache?.(activePageUrl, prompt, cleanAnswer);
                }
                conversationHistory.push({ role: 'user', content: prompt });
                conversationHistory.push({ role: 'assistant', content: cleanAnswer || result.reasoning });
                if (conversationHistory.length > 16) conversationHistory = conversationHistory.slice(-16);
                if (attachedSelection) attachSelection('');
            }
        } catch (err) {
            if (err.name === 'AbortError') {
                if (!aiEl.textContent || aiEl.querySelector('.tess-step-status')) {
                    aiEl.innerHTML = '<div class="tess-step-status">Stopped.</div>';
                }
            } else {
                aiEl.innerHTML = renderMarkdown(`**Model Error**\n${err.message || 'Failed to stream response.'}`);
            }
        } finally {
            activeAbortController = null;
            setStreamingUiState(false);
            messagesEl.scrollTop = messagesEl.scrollHeight;
        }
    }

    async function streamGroq(systemPrompt, userPrompt, aiEl, signal, keyAttempt, didModelHeal) {
        const apiKey = getGroqKey();
        if (!apiKey) throw new Error('No GROQ_API_KEY configured in .env');
        if (!selectedModel) {
            await refreshModelsForActiveProvider(true);
        }
        if (!selectedModel) throw new Error('No active Groq chat models returned by /openai/v1/models');

        const res = await fetch(`${GROQ_BASE}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                model: selectedModel,
                temperature: 0.4,
                stream: true,
                messages: [
                    { role: 'system', content: systemPrompt },
                    ...conversationHistory,
                    { role: 'user', content: userPrompt }
                ]
            }),
            signal
        });

        if (!res.ok) {
            const errBody = await res.text();
            // Rotate key on rate-limit or unauthorized
            if ((res.status === 429 || res.status === 401) && keyAttempt + 1 < groqKeys.length) {
                rotateGroqKey();
                return streamGroq(systemPrompt, userPrompt, aiEl, signal, keyAttempt + 1, didModelHeal);
            }
            // Self-heal if model ID was retired/not found on Groq
            if ((res.status === 400 || res.status === 404) && !didModelHeal && /model_not_found|decommissioned|does not exist/i.test(errBody)) {
                await refreshModelsForActiveProvider(true);
                return streamGroq(systemPrompt, userPrompt, aiEl, signal, keyAttempt, true);
            }
            throw new Error(`Groq (${res.status} · ${selectedModel}): ${errBody.slice(0, 200)}`);
        }

        rotateGroqKey();

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let fullContent = '';
        let fullReasoning = '';

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed.startsWith('data:')) continue;
                const payload = trimmed.slice(5).trim();
                if (payload === '[DONE]') continue;
                try {
                    const parsed = JSON.parse(payload);
                    const delta = parsed.choices?.[0]?.delta;
                    if (!delta) continue;
                    if (delta.reasoning) fullReasoning += delta.reasoning;
                    if (delta.content) fullContent += delta.content;

                    const cleanTrim = fullContent.replace(/<think>[\s\S]*?<\/think>/gi, '').trimStart();
                    if (!cleanTrim.startsWith('{')) {
                        aiEl.innerHTML = renderMarkdown(fullContent, fullReasoning);
                        messagesEl.scrollTop = messagesEl.scrollHeight;
                    }
                } catch (_e) {}
            }
        }

        return { content: fullContent.trim(), reasoning: fullReasoning.trim() };
    }

    async function streamOllama(systemPrompt, userPrompt, aiEl, signal) {
        const modelToUse = selectedModel || defaultOllamaModel || 'llama3.2';
        const res = await fetch(`${ollamaHost}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: modelToUse,
                stream: true,
                messages: [
                    { role: 'system', content: systemPrompt },
                    ...conversationHistory,
                    { role: 'user', content: userPrompt }
                ]
            }),
            signal
        });

        if (!res.ok) {
            throw new Error(`Ollama (${res.status}) at ${ollamaHost} for model "${modelToUse}".`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let full = '';

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const chunk = decoder.decode(value, { stream: true });
            for (const line of chunk.split('\n')) {
                if (!line.trim()) continue;
                try {
                    const json = JSON.parse(line);
                    const token = json.message?.content || '';
                    if (token) {
                        full += token;
                        if (!full.trimStart().startsWith('{')) {
                            aiEl.innerHTML = renderMarkdown(full);
                            messagesEl.scrollTop = messagesEl.scrollHeight;
                        }
                    }
                } catch (_e) {}
            }
        }

        return full.trim();
    }

    async function handleFinalAiOutput(fullText, reasoningText, aiEl) {
        const cleanText = String(fullText || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
        if (cleanText.startsWith('{') && cleanText.endsWith('}') && cleanText.includes('"action"')) {
            try {
                const cmd = JSON.parse(cleanText);
                const label = await executeAgentCommand(cmd);
                aiEl.innerHTML = `<div class="tess-action-pill">⚡ ${escapeHtml(label)}</div>`;
                return;
            } catch (_e) {}
        }
        aiEl.innerHTML = renderMarkdown(fullText, reasoningText);
    }

    async function executeAgentCommand(cmd) {
        const action = cmd.action;
        const tabsList = window.currentTabs || [];
        const active = window.getActiveTabObj ? window.getActiveTabObj() : null;

        switch (action) {
            case 'navigate':
                if (cmd.url) window.potato.navigate(cmd.url);
                return cmd.summary || `Navigating to ${cmd.url}`;
            case 'new_tab':
                window.potato.newTab(cmd.url || 'potato://newtab');
                return cmd.summary || `Opened new tab ${cmd.url || ''}`;
            case 'close_current_tab':
            case 'close_tab':
                if (active) window.potato.closeTab(active.id);
                return cmd.summary || 'Closed active tab';
            case 'switch_tab': {
                const idx = (Number(cmd.tabNumber || cmd.index || 1) - 1);
                const target = tabsList[idx];
                if (target) window.potato.switchTab(target.id);
                return cmd.summary || `Switched to ${target?.title || 'tab'}`;
            }
            case 'reload':
                window.potato.reload();
                return cmd.summary || 'Reloaded page';
            case 'go_back':
                window.potato.goBack();
                return cmd.summary || 'Navigated back';
            case 'go_forward':
                window.potato.goForward();
                return cmd.summary || 'Navigated forward';
            case 'click':
                await window.potato.executeInPage({ action: 'click', target: cmd.target || '' });
                return cmd.summary || `Clicked "${cmd.target}"`;
            case 'type':
                await window.potato.executeInPage({ action: 'type', target: cmd.target || '', value: cmd.value || '' });
                return cmd.summary || `Typed "${cmd.value}"`;
            case 'scroll':
                await window.potato.executeInPage({ action: 'scroll', target: cmd.direction || 'down' });
                return cmd.summary || `Scrolled ${cmd.direction || 'down'}`;
            default:
                return cmd.summary || 'Executed command';
        }
    }

    function pickVisionModel() {
        const list = provider === 'groq' ? groqModels : ollamaModels;
        const found = list.find((m) => VISION_MODEL_PATTERN.test(m.id));
        if (found) return { model: found.id, isVision: true };
        return { model: selectedModel, isVision: VISION_MODEL_PATTERN.test(selectedModel || '') };
    }

    function shouldUseVisualAgent(prompt) {
        if (visualAgentMode) return true;
        if (/@agent\b/i.test(prompt)) return true;
        return /\b(sign\s*in|log\s*in|login|fill\s+(out|in)|submit|and\s+(click|search|open|type|play|select)|navigate\s+into)\b/i.test(prompt);
    }

    function extractJsonStep(rawText) {
        const cleaned = String(rawText || '')
            .replace(/<think>[\s\S]*?<\/think>/gi, '')
            .replace(/```(?:json)?\s*/gi, '')
            .replace(/```/g, '')
            .trim();
        const start = cleaned.indexOf('{');
        const end = cleaned.lastIndexOf('}');
        if (start === -1 || end <= start) return null;
        try {
            return JSON.parse(cleaned.slice(start, end + 1));
        } catch (_e) {
            return null;
        }
    }

    async function callAgentStepModel(modelInfo, systemPrompt, userText, screenshotDataUrl, signal) {
        if (provider === 'groq' && groqKeys.length > 0) {
            const apiKey = getGroqKey();
            const userContent = (modelInfo.isVision && screenshotDataUrl)
                ? [
                    { type: 'text', text: userText },
                    { type: 'image_url', image_url: { url: screenshotDataUrl } }
                ]
                : userText;

            const res = await fetch(`${GROQ_BASE}/chat/completions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    model: modelInfo.model,
                    temperature: 0.2,
                    max_tokens: 1400,
                    messages: [
                        { role: 'system', content: systemPrompt },
                        { role: 'user', content: userContent }
                    ]
                }),
                signal
            });
            rotateGroqKey();
            if (!res.ok) {
                const err = await res.text();
                throw new Error(`Agent model error (${res.status}): ${err.slice(0, 180)}`);
            }
            const json = await res.json();
            return json.choices?.[0]?.message?.content || '';
        }

        const base64Img = screenshotDataUrl && screenshotDataUrl.includes(',')
            ? screenshotDataUrl.split(',')[1]
            : null;
        const msg = (modelInfo.isVision && base64Img)
            ? { role: 'user', content: userText, images: [base64Img] }
            : { role: 'user', content: userText };

        const res = await fetch(`${ollamaHost}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: modelInfo.model,
                stream: false,
                messages: [{ role: 'system', content: systemPrompt }, msg]
            }),
            signal
        });
        if (!res.ok) throw new Error(`Ollama agent error (${res.status})`);
        const json = await res.json();
        return json.message?.content || '';
    }

    async function runVisualBrowserAgent(goal, aiEl, signal) {
        const MAX_STEPS = 8;
        const modelInfo = pickVisionModel();
        const historyLog = [];
        const stepHtml = [];

        const renderAgentProgress = (statusLine, finalMsg = '') => {
            const logsHtml = stepHtml.map((s) => `<div class="tess-action-pill">${escapeHtml(s)}</div>`).join('');
            const statusHtml = statusLine
                ? `<div class="tess-step-status"><span class="tab-spinner"></span><span>${escapeHtml(statusLine)}</span></div>`
                : '';
            const bodyHtml = finalMsg ? renderMarkdown(finalMsg) : '';
            aiEl.innerHTML = logsHtml + statusHtml + bodyHtml;
            if (!statusLine && historyLog.length > 0) {
                const saveWfBtn = document.createElement('button');
                saveWfBtn.className = 'ghost-xs-btn';
                saveWfBtn.style.marginTop = '8px';
                saveWfBtn.textContent = '+ Save as Reusable Workflow';
                saveWfBtn.onclick = async () => {
                    await window.potato.saveWorkflow({
                        name: goal.slice(0, 42),
                        goal,
                        steps: [...historyLog]
                    });
                    saveWfBtn.textContent = '✓ Saved to Workflows';
                    saveWfBtn.disabled = true;
                    window.renderWorkflowsList?.();
                };
                aiEl.appendChild(saveWfBtn);
            }
            messagesEl.scrollTop = messagesEl.scrollHeight;
        };

        window.__potatoAgentPaused = false;
        window.__potatoAgentAbort = () => activeAbortController?.abort();
        window.potatoAgentControl?.setRunning(true, `TESS Agent: ${goal.slice(0, 48)}`);

        const agentSystem = [
            'You are TESS Visual Web Agent controlling POTATO Browser.',
            'You see the current page screenshot (when vision is active) and a numbered list of visible interactive DOM elements with (x, y) coordinates.',
            'Output ONLY ONE JSON object (no markdown fences) for the NEXT single action:',
            '1. {"action":"navigate","url":"https://...","reason":"..."}',
            '2. {"action":"click","index":3,"x":420,"y":310,"target":"Next","reason":"..."}',
            '3. {"action":"type","index":1,"x":420,"y":260,"value":"text","pressEnter":true,"reason":"..."}',
            '4. {"action":"scroll","direction":"down","reason":"..."}',
            '5. {"action":"wait","ms":1500,"reason":"..."}',
            '6. {"action":"ask_user","message":"Please enter your password or 2FA code in the page, then tell me to continue."}',
            '7. {"action":"done","message":"Summary of what was completed."}',
            '',
            'Rules:',
            '- NEVER refuse to navigate, click, or fill non-sensitive fields like email/search/forms.',
            '- If the page asks for a PASSWORD, OTP, 2FA, or CAPTCHA, immediately output {"action":"ask_user","message":"..."} so the user can enter it safely.',
            '- If the previous step ALREADY completed the user\'s goal (e.g. a requested click or navigation succeeded), output {"action":"done","message":"..."} immediately.',
            '- NEVER repeat the exact same click or scroll if it already ran on the same URL.',
            '- Prefer clicking/typing by matching element index & (x, y) from the ELEMENTS list.'
        ].join('\n');

        // Fast-path for simple single-click commands like "click on i met her"
        const simpleClickMatch = goal.match(/^click\s+(?:on\s+)?["']?(.+?)["']?$/i);
        if (simpleClickMatch && !/\b(and|then)\b/i.test(goal)) {
            const targetText = simpleClickMatch[1].trim();
            const quickRes = await window.potato.executeInPage({ action: 'click', target: targetText });
            if (quickRes?.success) {
                stepHtml.push(`✓ Step 1: Clicked "${targetText}"`);
                renderAgentProgress('', `Clicked "${targetText}".`);
                conversationHistory.push({ role: 'user', content: goal });
                conversationHistory.push({ role: 'assistant', content: `Clicked "${targetText}".` });
                return;
            }
        }

        let lastActionSig = '';
        let repeatCount = 0;

        try {
        for (let step = 1; step <= MAX_STEPS; step++) {
            while (window.__potatoAgentPaused) {
                if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
                await new Promise((r) => setTimeout(r, 250));
            }
            if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
            const stepLabel = `Step ${step}/${MAX_STEPS}: Observing page (${shortModelName(modelInfo.model)}${modelInfo.isVision ? ' · Vision' : ''})…`;
            renderAgentProgress(stepLabel);
            window.potatoAgentControl?.setRunning(true, stepLabel);

            const obs = await window.potato.observeActiveTab();
            const elemLines = (obs.elements || [])
                .map((el) => `[${el.index}] <${el.tag}${el.role && el.role !== el.tag ? ' role=' + el.role : ''}${el.type ? ' type=' + el.type : ''}${el.disabled ? ' disabled' : ''}${el.checked !== undefined ? ' checked=' + el.checked : ''}> "${el.text}" @(${el.x},${el.y})`)
                .join('\n');

            const userPrompt = [
                `GOAL: ${goal}`,
                `CURRENT URL: ${obs.url || 'unknown'}`,
                `PAGE TITLE: ${obs.title || 'unknown'}`,
                obs.pageText ? `VISIBLE PAGE TEXT:\n${obs.pageText}` : '',
                historyLog.length ? `PREVIOUS STEPS:\n${historyLog.join('\n')}` : '',
                `VISIBLE INTERACTIVE ELEMENTS:\n${elemLines || '(none detected)'}`,
                'What is the single next JSON action?'
            ].filter(Boolean).join('\n\n');

            const raw = await callAgentStepModel(modelInfo, agentSystem, userPrompt, obs.screenshotDataUrl, signal);
            const cmd = extractJsonStep(raw);
            if (!cmd || !cmd.action) {
                renderAgentProgress('', raw || 'Could not determine next browser action.');
                return;
            }

            if (cmd.action === 'ask_user' || cmd.action === 'done') {
                const msg = cmd.message || cmd.reason || 'Task paused.';
                stepHtml.push(`${cmd.action === 'done' ? '✓' : '⏸'} ${msg}`);
                renderAgentProgress('', msg);
                conversationHistory.push({ role: 'user', content: goal });
                conversationHistory.push({ role: 'assistant', content: msg });
                return;
            }

            const matchedEl = cmd.index
                ? (obs.elements || []).find((el) => el.index === Number(cmd.index))
                : null;
            const cx = typeof cmd.x === 'number' ? cmd.x : (matchedEl ? matchedEl.x : null);
            const cy = typeof cmd.y === 'number' ? cmd.y : (matchedEl ? matchedEl.y : null);

            let stepDesc = cmd.reason || cmd.action;
            let actionRes = { success: true, message: '' };
            const actionSig = `${cmd.action}|${cmd.target || ''}|${cmd.index ?? ''}|${obs.url || ''}`;
            if (actionSig === lastActionSig) {
                repeatCount += 1;
                if (repeatCount >= 1) {
                    const msg = `Stopped to avoid repeating "${stepDesc}" on the same page.`;
                    stepHtml.push(`✓ ${msg}`);
                    renderAgentProgress('', msg);
                    return;
                }
            } else {
                lastActionSig = actionSig;
                repeatCount = 0;
            }

            if (cmd.action === 'navigate' && cmd.url) {
                stepDesc = `Navigating to ${cmd.url}`;
                window.potato.navigate(cmd.url);
            } else if (cmd.action === 'click') {
                stepDesc = `Clicking ${cmd.target || matchedEl?.text || `(${cx},${cy})`}`;
                actionRes = await window.potato.executeInPage({ action: 'click', target: cmd.target || '', index: cmd.index ?? null, x: cx, y: cy });
            } else if (cmd.action === 'type') {
                stepDesc = `Typing "${cmd.value || ''}"`;
                actionRes = await window.potato.executeInPage({
                    action: 'type',
                    target: cmd.target || '',
                    value: cmd.value || '',
                    index: cmd.index ?? null,
                    x: cx,
                    y: cy,
                    pressEnter: Boolean(cmd.pressEnter)
                });
            } else if (cmd.action === 'scroll') {
                stepDesc = `Scrolling ${cmd.direction || 'down'}`;
                actionRes = await window.potato.executeInPage({ action: 'scroll', target: cmd.direction || 'down' });
            } else if (cmd.action === 'wait') {
                stepDesc = 'Waiting for page…';
            }

            const resNote = actionRes?.message ? ` (${actionRes.success ? 'ok' : 'failed'}: ${actionRes.message})` : '';
            stepHtml.push(`✓ Step ${step}: ${stepDesc}`);
            historyLog.push(`Step ${step}: ${stepDesc}${resNote}`);
            renderAgentProgress(`Step ${step}: ${stepDesc}…`);

            const delayMs = cmd.action === 'navigate' ? 2200 : (Number(cmd.ms) || 1200);
            await new Promise((r) => setTimeout(r, Math.min(4000, delayMs)));
        }

        renderAgentProgress('', 'Reached maximum steps (8). Let me know if you want me to continue.');
        } finally {
            window.__potatoAgentPaused = false;
            window.potatoAgentControl?.setRunning(false);
        }
    }

    function submitComposer() {
        const val = inputEl.value.trim();
        if (!val) return;
        inputEl.value = '';
        inputEl.style.height = 'auto';
        ask(val);
    }

    sendBtn?.addEventListener('click', submitComposer);

    inputEl?.addEventListener('input', () => {
        inputEl.style.height = 'auto';
        inputEl.style.height = `${Math.min(120, inputEl.scrollHeight)}px`;
    });

    inputEl?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submitComposer();
        }
    });

    messagesEl?.addEventListener('click', (e) => {
        const starter = e.target.closest('.starter-card');
        if (starter) {
            if (starter.dataset.ytSummary === '1') {
                window.potatoNextGen?.summarizeYoutubeActiveTab?.();
                return;
            }
            if (starter.dataset.allTabs === '1') enableAllTabsContext();
            ask(starter.dataset.prompt);
            return;
        }

        const copyBtn = e.target.closest('.md-copy-btn');
        if (copyBtn && copyBtn.dataset.copy) {
            const decoded = decodeURIComponent(copyBtn.dataset.copy);
            navigator.clipboard.writeText(decoded).then(() => {
                copyBtn.textContent = 'Copied ✓';
                setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1400);
            }).catch(() => {});
            return;
        }

        const extLink = e.target.closest('.md-link');
        if (extLink && extLink.dataset.extUrl) {
            e.preventDefault();
            window.potato.newTab(extLink.dataset.extUrl);
        }
    });

    renderWelcomeState();
    initConfig();
    if (window.lucide) window.lucide.createIcons();

    async function transcribeAudio(blob) {
        if (!groqKeys.length) {
            throw new Error('Add at least one Groq API key in Settings to transcribe device audio.');
        }
        for (let attempt = 0; attempt < groqKeys.length; attempt++) {
            const apiKey = getGroqKey();
            const fd = new FormData();
            fd.append('file', blob, 'audio.webm');
            fd.append('model', 'whisper-large-v3-turbo');
            fd.append('response_format', 'json');

            const res = await fetch(`${GROQ_BASE}/audio/transcriptions`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${apiKey}` },
                body: fd
            });
            if ((res.status === 429 || res.status === 401) && attempt + 1 < groqKeys.length) {
                rotateGroqKey();
                continue;
            }
            if (!res.ok) {
                const errText = await res.text();
                throw new Error(`Whisper error ${res.status}: ${errText.slice(0, 140)}`);
            }
            const data = await res.json();
            return String(data?.text || '').trim();
        }
        return '';
    }

    async function analyzeLiveTranscript(transcriptWindow, systemPrompt) {
        const recent = (Array.isArray(transcriptWindow) ? transcriptWindow : [])
            .map((line, i) => `[${i + 1}] ${line}`)
            .join('\n');
        const userMsg = `RECENT AUDIO TRANSCRIPT:\n${recent}\n\nFocus especially on the latest segment(s).`;

        if (provider === 'groq' && groqKeys.length > 0) {
            for (let attempt = 0; attempt < groqKeys.length; attempt++) {
                const apiKey = getGroqKey();
                const res = await fetch(`${GROQ_BASE}/chat/completions`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${apiKey}`
                    },
                    body: JSON.stringify({
                        model: selectedModel || groqModels[0]?.id,
                        messages: [
                            { role: 'system', content: systemPrompt },
                            { role: 'user', content: userMsg }
                        ],
                        temperature: 0.3,
                        max_tokens: 1200
                    })
                });
                if ((res.status === 429 || res.status === 401) && attempt + 1 < groqKeys.length) {
                    rotateGroqKey();
                    continue;
                }
                if (!res.ok) {
                    const errText = await res.text();
                    throw new Error(`LLM error ${res.status}: ${errText.slice(0, 140)}`);
                }
                const data = await res.json();
                const msg = data?.choices?.[0]?.message || {};
                let txt = String(msg.content || '');
                txt = txt.replace(/<think>[\s\S]*?<\/think>/gi, '');
                txt = txt.replace(/<think>[\s\S]*$/gi, '').trim();
                if (!txt && msg.reasoning) {
                    txt = String(msg.reasoning).trim();
                }
                return txt;
            }
            return '';
        }

        const res = await fetch(`${ollamaHost}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: selectedModel || defaultOllamaModel,
                stream: false,
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userMsg }
                ]
            })
        });
        if (!res.ok) throw new Error(`Ollama error ${res.status}`);
        const data = await res.json();
        return String(data?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    }

    window.tessAI = {
        ask,
        attachSelection,
        enableAllTabsContext,
        updateTabChipCounts,
        refreshModels: () => refreshModelsForActiveProvider(false),
        transcribeAudio,
        analyzeLiveTranscript,
        setUserGroqKeys,
        getGroqKeyStats: () => {
            let userKeys = [];
            try {
                userKeys = JSON.parse(localStorage.getItem('potato_groq_keys') || '[]');
            } catch (_e) {}
            return {
                userKeys: Array.isArray(userKeys) ? userKeys : [],
                envCount: envGroqKeys.length,
                totalActive: groqKeys.length
            };
        }
    };
    window.askAI = ask;
})();
