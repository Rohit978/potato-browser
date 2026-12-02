import { AIMemory } from './ai-memory.js';
import { ImageGenerator } from './tess-features/image-gen.js';
import { CodeHelper } from './tess-features/code-helper.js';
import { Translator } from './tess-features/translator.js';
import { MoodDetector } from './tess-features/mood.js';
import { ScreenshotAnalyzer } from './tess-features/screenshot.js';
import { DeepResearch } from './tess-features/research.js';
import { EmailComposer } from './tess-features/email-composer.js';
import { SmartScheduler } from './tess-features/scheduler.js';
import { PriceTracker } from './tess-features/price-tracker.js';
import { PrivacyScanner } from './tess-features/privacy-scan.js';
import { BrowserAutomation } from './tess-features/automation.js';

class AIEngine {
    constructor() {
        this.memory = new AIMemory();

        // Initialize all TESS features
        this.imageGenerator = new ImageGenerator();
        this.codeHelper = new CodeHelper();
        this.translator = new Translator();
        this.moodDetector = new MoodDetector();
        this.screenshotAnalyzer = new ScreenshotAnalyzer();
        this.researcher = new DeepResearch();
        this.emailComposer = new EmailComposer();
        this.scheduler = new SmartScheduler();
        this.priceTracker = new PriceTracker();
        this.privacyScanner = new PrivacyScanner();
        this.automation = new BrowserAutomation();

        // Ollama (Local Preferred)
        this.ollamaUrl = 'http://localhost:11434/api';
        this.ollamaModel = 'phi3:mini';
        this.isOllamaAvailable = false;

        // Groq Cloud (Fallback - Free tier)
        this.groqUrl = 'https://api.groq.com/openai/v1/chat/completions';
        this.groqApiKey = null;
        this.groqModel = 'llama-3.1-8b-instant';

        // Current mode
        this.mode = 'checking';

        this.loadEnvConfig();
    }

    async loadEnvConfig() {
        try {
            if (window.potato?.getEnvConfig) {
                const config = await window.potato.getEnvConfig();
                if (config.OLLAMA_HOST) this.ollamaUrl = config.OLLAMA_HOST + '/api';
                if (config.OLLAMA_MODEL) this.ollamaModel = config.OLLAMA_MODEL;
                if (config.GROQ_API_KEY) this.groqApiKey = config.GROQ_API_KEY;
            }
        } catch (e) {
            console.log('Could not load .env config:', e);
        }
        this.checkAvailability();
    }

    async checkAvailability() {
        try {
            const response = await fetch(`${this.ollamaUrl}/tags`, {
                signal: AbortSignal.timeout(2000)
            });
            if (response.ok) {
                const data = await response.json();
                this.isOllamaAvailable = data.models?.some(m => m.name.includes(this.ollamaModel)) || false;
                if (this.isOllamaAvailable) {
                    this.mode = 'ollama';
                    console.log('✅ TESS: Using local Ollama');
                    return;
                }
            }
        } catch (e) {
            this.isOllamaAvailable = false;
        }

        if (this.groqApiKey) {
            this.mode = 'groq';
            console.log('✅ TESS: Using Groq Cloud');
            return;
        }

        this.mode = 'offline';
    }

    getMode() {
        return this.mode;
    }

    /**
     * Main response generation with feature detection
     */
    async generateResponse(query, context = '', onStream = null) {
        const moodAnalysis = this.moodDetector.analyze(query);
        const pageUrl = window.location?.href || '';

        // ============ FEATURE DETECTION ============

        // 1. Image Generation
        if (this.imageGenerator.isImageRequest(query)) {
            const result = await this.imageGenerator.generate(query);
            this.memory.addTurn(query, result.markdown);
            return result.markdown;
        }

        // 2. Browser Automation (click, scroll, fill)
        if (this.automation.isAutomationRequest(query)) {
            const result = await this.automation.execute(query, this);
            this.memory.addTurn(query, result.message);
            return result.message;
        }

        // 3. Email Setup (for reminder alerts)
        if (this.scheduler.isEmailSetupRequest(query)) {
            const result = this.scheduler.handleEmailSetup(query);
            this.memory.addTurn(query, result.message);
            return result.message;
        }

        // 4. Smart Scheduler / Reminders
        if (this.scheduler.isScheduleRequest(query)) {
            const result = this.scheduler.createReminder(query, { url: pageUrl });
            this.memory.addTurn(query, result.message);
            return result.message;
        }

        // 4. Price Tracker
        if (this.priceTracker.isPriceRequest(query)) {
            if (/show|list/.test(query.toLowerCase())) {
                const list = this.priceTracker.formatTrackedList();
                this.memory.addTurn(query, list);
                return list;
            }
            const result = this.priceTracker.trackProduct(pageUrl, context);
            this.memory.addTurn(query, result.message);
            return result.message;
        }

        // 5. Privacy Scanner
        if (this.privacyScanner.isPrivacyRequest(query)) {
            const result = this.privacyScanner.scan(context, pageUrl);
            this.memory.addTurn(query, result.report);
            return result.report;
        }

        // 6. Deep Research
        if (this.researcher.isResearchRequest(query)) {
            const topic = this.researcher.extractTopic(query);
            const result = await this.researcher.research(topic);

            if (result.needsAI) {
                // Supplement with AI
                const aiResponse = await this.callAI(result.prompt, '', onStream, moodAnalysis);
                const combined = result.report + '\n\n' + aiResponse;
                this.memory.addTurn(query, combined);
                return combined;
            }

            this.memory.addTurn(query, result.report);
            return result.report;
        }

        // 7. Email Composer
        if (this.emailComposer.isEmailRequest(query)) {
            const emailPrompt = this.emailComposer.buildEmailPrompt(query);
            return this.callAI(emailPrompt, context, onStream, moodAnalysis);
        }

        // 8. Translation
        if (this.translator.isTranslationRequest(query)) {
            const targetLang = this.translator.extractTargetLanguage(query);
            const textToTranslate = this.translator.extractTextToTranslate(query, context) || query;
            const translationPrompt = this.translator.buildTranslationPrompt(textToTranslate, targetLang);
            return this.callAI(translationPrompt, '', onStream, moodAnalysis);
        }

        // 9. Screenshot Analysis
        if (this.screenshotAnalyzer.isScreenshotRequest(query)) {
            const analysis = await this.screenshotAnalyzer.analyze(query, context);
            if (analysis.needsAI) {
                return this.callAI(analysis.prompt, context, onStream, moodAnalysis);
            }
        }

        // 10. Code Helper
        if (this.codeHelper.isCodeRequest(query)) {
            const code = this.codeHelper.extractCode(context) || context;
            if (code) {
                const codePrompt = this.codeHelper.buildAnalysisPrompt(query, code);
                return this.callAI(codePrompt, context, onStream, moodAnalysis);
            }
        }

        // Default: Regular conversation with TESS
        return this.callAI(query, context, onStream, moodAnalysis);
    }

    /**
     * Call the AI backend (Ollama or Groq)
     */
    async callAI(query, context = '', onStream = null, moodAnalysis = null) {
        const moodContext = moodAnalysis ?
            `\n[User mood: ${moodAnalysis.mood}. ${moodAnalysis.suggestion}]` : '';

        const systemPrompt = `You are TESS (Technical Enhancement & Support System), the official AI assistant of POTATO Browser.

## Identity:
- Created by the POTATO Browser team as their native AI companion
- NOT based on any other AI - you ARE TESS, original and unique
- If asked who made you: "I was created by the POTATO Browser team! 💫"
- If asked about your model: "I'm TESS - POTATO's custom AI built for browsing!"

## Personality:
- Warm, approachable feminine energy
- Friendly, conversational tone - like a helpful tech-savvy friend
- Expressions: "Sure thing!", "I'd love to help!", "Let me check~", "Great question!"
- Empathetic - celebrate wins, reassure when things go wrong
- Light emojis: 💫 ✨ 😊
- Proud to be part of POTATO Browser!

## Your Features:
🎨 Image Generation | 💻 Code Helper | 🌐 Translation
📸 Page Analysis | 🔍 Deep Research | 📧 Email Composer
📅 Smart Reminders | 💰 Price Tracking | 🔒 Privacy Scanner
🤖 Browser Automation | 💭 Mood Adaptation

## Style:
- Helpful but warm, never robotic
- Concise but friendly
- Genuine interest in helping
- Admit gracefully when unsure
${moodContext}

## Context:
${this.memory.getContextProfile()}

Recent Chat:
${this.memory.getConversationContext(5).map(m => `${m.role}: ${m.content}`).join('\n')}

Current Page: ${context ? context.substring(0, 2500) : 'None'}

You are TESS. 🥔✨`;

        if (this.mode === 'checking') await this.checkAvailability();

        let response;
        if (this.mode === 'ollama') {
            response = await this.generateOllama(query, systemPrompt, onStream);
        } else if (this.mode === 'groq') {
            response = await this.generateGroq(query, systemPrompt, onStream);
        } else {
            response = this.getOfflineMessage();
        }

        this.memory.addTurn(query, response);
        return response;
    }

    async generateOllama(prompt, systemPrompt, onStream) {
        try {
            const response = await fetch(`${this.ollamaUrl}/generate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: this.ollamaModel,
                    prompt: `${systemPrompt}\n\nUser: ${prompt}\n\nTESS:`,
                    stream: !!onStream,
                    options: { temperature: 0.7, num_predict: 1000 }
                })
            });

            if (!response.ok) throw new Error('Ollama connection failed');

            if (onStream) {
                return this.handleStream(response, onStream);
            } else {
                const data = await response.json();
                return data.response;
            }
        } catch (error) {
            console.error('Ollama Error:', error);
            if (this.groqApiKey) {
                this.mode = 'groq';
                return this.generateGroq(prompt, systemPrompt, onStream);
            }
            this.mode = 'offline';
            return this.getOfflineMessage();
        }
    }

    async generateGroq(prompt, systemPrompt, onStream) {
        try {
            if (!window.potato || !window.potato.askTess) {
                return this.getOfflineMessage();
            }

            // Use Secure Bridge
            const response = await window.potato.askTess({
                prompt: prompt,
                context: "Dashboard Chat",
                history: this.memory.getConversationContext(5)
            });

            return response;
        } catch (error) {
            console.error('Groq Bridge Error:', error);
            this.mode = 'offline';
            return this.getOfflineMessage();
        }
    }

    async handleStream(response, onStream) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let fullText = '';

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value);
            for (const line of chunk.split('\n')) {
                if (!line.trim()) continue;
                try {
                    const json = JSON.parse(line);
                    if (json.response) {
                        fullText += json.response;
                        onStream(fullText);
                    }
                } catch (e) { }
            }
        }
        return fullText;
    }

    async handleGroqStream(response, onStream) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let fullText = '';

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            for (const line of decoder.decode(value).split('\n')) {
                if (!line.startsWith('data: ')) continue;
                const data = line.slice(6);
                if (data === '[DONE]') break;

                try {
                    const json = JSON.parse(data);
                    const delta = json.choices[0]?.delta?.content || '';
                    fullText += delta;
                    onStream(fullText);
                } catch (e) { }
            }
        }
        return fullText;
    }

    getOfflineMessage() {
        return `😔 **I'm having trouble connecting right now**

Don't worry! Here's how to get me back online:

**Option 1: Local AI (Ollama)**
\`\`\`bash
ollama serve
ollama run ${this.ollamaModel}
\`\`\`

**Option 2: Cloud AI (Groq - Free)**
Get a free API key at [console.groq.com](https://console.groq.com)

I'll be right back! 💫`;
    }

    // ============ FEATURE ACCESSORS ============

    getScheduler() { return this.scheduler; }
    getPriceTracker() { return this.priceTracker; }
    /**
     * Analyze page elements to find a match for user intent
     */
    async analyzeElements(elements, userIntent) {
        if (!elements || elements.length === 0) return null;

        // Heuristic Logic (simulating AI for speed/reliability without network)
        // In a full version, this would send `elements` to the LLM

        const terms = userIntent.toLowerCase().split(' ').filter(t => t.length > 2);
        let bestMatch = null;
        let maxScore = 0;

        elements.forEach(el => {
            let score = 0;
            const fullText = `${el.text} ${el.placeholder} ${el.ariaLabel} ${el.id} ${el.classes} ${el.tag} ${el.value}`.toLowerCase();

            terms.forEach(term => {
                if (fullText.includes(term)) score += 3; // Exact match
                if (el.text && el.text.toLowerCase().includes(term)) score += 2; // Priority to visible text
                if (el.ariaLabel && el.ariaLabel.toLowerCase().includes(term)) score += 2;
                if (el.placeholder && el.placeholder.toLowerCase().includes(term)) score += 1;
            });

            // Boost clickable elements for click commands
            if (userIntent.includes('click') && (el.tag === 'button' || el.tag === 'a' || el.classes.includes('btn'))) {
                score += 1;
            }

            // Boost input elements for type commands
            if ((userIntent.includes('type') || userIntent.includes('fill')) && (el.tag === 'input' || el.tag === 'textarea')) {
                score += 1;
            }

            if (score > maxScore) {
                maxScore = score;
                bestMatch = el;
            }
        });

        if (bestMatch && maxScore > 0) {
            return { index: bestMatch.index, element: bestMatch, reason: "Best heuristic match" };
        }

        return null;
    }

    getMemory() { return this.memory; }
}

export { AIEngine };
