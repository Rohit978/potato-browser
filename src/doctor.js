const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const fetch = require('cross-fetch');

// Log file for diagnoses
const LOG_FILE = path.join(app.getPath('userData'), 'tess_diagnostics.md');

// Simple Environment Getter (duplicated from main.js for standalone safety)
function getEnv(key) {
    const envPath = path.join(__dirname, '..', '.env');
    if (!fs.existsSync(envPath)) return null;
    const content = fs.readFileSync(envPath, 'utf8');
    const match = content.match(new RegExp(`^${key}=(.*)$`, 'm'));
    return match ? match[1].trim() : null;
}

// The Internal Brain (Doctor/Researcher)
let isDiagnosing = false;

let cachedLiveGroqModel = null;
async function resolveLiveGroqModel(apiKey) {
    if (cachedLiveGroqModel) return cachedLiveGroqModel;
    try {
        const res = await fetch('https://api.groq.com/openai/v1/models', {
            headers: { Authorization: `Bearer ${apiKey}` }
        });
        if (res.ok) {
            const data = await res.json();
            const chatModel = (data.data || []).find(
                (m) => m.id && m.active !== false && !/whisper|tts|orpheus|guard|safeguard|embed/i.test(m.id)
            );
            if (chatModel) {
                cachedLiveGroqModel = chatModel.id;
                return cachedLiveGroqModel;
            }
        }
    } catch (_e) {}
    return 'qwen/qwen3.8-27b';
}

async function askAI(systemPrompt, userPrompt) {
    const rawKeys = getEnv('GROQ_API_KEY') || '';
    const apiKey = rawKeys.split(',')[0].trim().replace(/(^"|"$)/g, '').replace(/(^'|'$)/g, '');
    const model = getEnv('OLLAMA_MODEL') || 'phi3:mini';
    const host = getEnv('OLLAMA_HOST') || 'http://localhost:11434';

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000); // 15s Timeout

    try {
        let responseText = '';
        const groqModel = apiKey ? await resolveLiveGroqModel(apiKey) : null;
        const fetchOpts = {
            method: 'POST',
            signal: controller.signal,
            headers: apiKey ? { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' } : undefined,
            body: JSON.stringify(apiKey ? {
                model: groqModel,
                messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }]
            } : {
                model: model,
                messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
                stream: false
            })
        };

        const url = apiKey ? 'https://api.groq.com/openai/v1/chat/completions' : `${host}/api/chat`;
        const resp = await fetch(url, fetchOpts);

        clearTimeout(timeout);

        if (!resp.ok) throw new Error(`AI API Error: ${resp.statusText}`);

        const data = await resp.json();
        if (apiKey) responseText = data.choices[0]?.message?.content || 'No analysis available.';
        else responseText = data.message?.content || 'No analysis available.';

        return responseText;

    } catch (e) {
        clearTimeout(timeout);
        return `AI Analysis Failed: ${e.message}`;
    }
}

// Main Public Interface
module.exports = {
    ask: askAI, // Public AI Access

    init: () => {
        console.log('[DOCTOR] TESS Diagnostic System Online.');

        // 1. Uncaught Exceptions (Crash Level)
        process.on('uncaughtException', async (err) => {
            if (isDiagnosing) {
                // If we crash while diagnosing a crash, just die silently to prevent loop
                process.exit(1);
            }
            isDiagnosing = true;
            console.error('[DOCTOR] DETECTED CRITICAL ERROR:', err);
            const diagnosis = await askAI(
                'You are "The Doctor". Analyze this crash.',
                err.stack
            );

            const report = `
# 🏥 TESS Diagnostic Report
**Timestamp:** ${new Date().toISOString()}
**Error:** ${err.message}

## Analysis
${diagnosis}

---
`;
            fs.appendFileSync(LOG_FILE, report);
            isDiagnosing = false;
            // We usually can't recover from uncaughtException, requiring exit,
            // but we log it first so the user knows WHY.
        });

        // 2. Unhandled Rejections (Promise Level)
        process.on('unhandledRejection', async (reason) => {
            console.error('[DOCTOR] Detected Unhandled Promise:', reason);
            // This usually doesn't crash the app, but implies a bug
            const stack = reason instanceof Error ? reason.stack : JSON.stringify(reason);
            try {
                const diagnosis = await askAI('Analyze this unhandled promise rejection. Be concise.', stack);

                const report = `
# ⚠️ TESS Warning Report
**Timestamp:** ${new Date().toISOString()}
**Issue:** Unhandled Promise Rejection

## Analysis
${diagnosis}

---
`;
                fs.appendFileSync(LOG_FILE, report);
            } catch (err) {
                console.error('[DOCTOR] Failed to log diagnosis:', err);
            }
        });
    }
};
