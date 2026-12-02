// TESS Feature: Translation
// Multi-language translation support

class Translator {
    constructor() {
        // Free translation API (LibreTranslate or fallback to AI)
        this.libreTranslateUrl = 'https://libretranslate.com/translate';

        this.patterns = [
            /^translate\s+(this|the\s+page|it)?\s*(to|into)\s+(\w+)/i,
            /^(what|how)\s+.+\s+in\s+(\w+)\??$/i,
            /^say\s+["']?(.+)["']?\s+in\s+(\w+)/i,
            /^(\w+)\s+translation:?\s*(.+)/i
        ];

        this.languages = {
            'english': 'en', 'en': 'en',
            'hindi': 'hi', 'hi': 'hi',
            'spanish': 'es', 'es': 'es',
            'french': 'fr', 'fr': 'fr',
            'german': 'de', 'de': 'de',
            'italian': 'it', 'it': 'it',
            'portuguese': 'pt', 'pt': 'pt',
            'russian': 'ru', 'ru': 'ru',
            'japanese': 'ja', 'ja': 'ja',
            'korean': 'ko', 'ko': 'ko',
            'chinese': 'zh', 'zh': 'zh',
            'arabic': 'ar', 'ar': 'ar',
            'dutch': 'nl', 'nl': 'nl',
            'polish': 'pl', 'pl': 'pl',
            'turkish': 'tr', 'tr': 'tr',
            'thai': 'th', 'th': 'th',
            'vietnamese': 'vi', 'vi': 'vi',
            'indonesian': 'id', 'id': 'id',
            'tamil': 'ta', 'ta': 'ta',
            'telugu': 'te', 'te': 'te',
            'bengali': 'bn', 'bn': 'bn',
            'marathi': 'mr', 'mr': 'mr'
        };
    }

    /**
     * Check if query is a translation request
     */
    isTranslationRequest(query) {
        return this.patterns.some(pattern => pattern.test(query.trim()));
    }

    /**
     * Extract target language from query
     */
    extractTargetLanguage(query) {
        const patterns = [
            /(?:to|into)\s+(\w+)/i,
            /in\s+(\w+)\s*\??$/i,
            /^(\w+)\s+translation/i
        ];

        for (const pattern of patterns) {
            const match = query.match(pattern);
            if (match) {
                const lang = match[1].toLowerCase();
                return this.languages[lang] || lang;
            }
        }
        return 'en'; // Default to English
    }

    /**
     * Extract text to translate
     */
    extractTextToTranslate(query, context) {
        // If translating "this page" or "it", use context
        if (/translate\s+(this|the\s+page|it)/i.test(query)) {
            return context?.substring(0, 2000) || '';
        }

        // Extract quoted text
        const quotedMatch = query.match(/["'](.+?)["']/);
        if (quotedMatch) return quotedMatch[1];

        // Extract text after "say"
        const sayMatch = query.match(/say\s+["']?(.+?)["']?\s+in/i);
        if (sayMatch) return sayMatch[1];

        return '';
    }

    /**
     * Build translation prompt for AI
     */
    buildTranslationPrompt(text, targetLang) {
        const langName = Object.entries(this.languages)
            .find(([name, code]) => code === targetLang)?.[0] || targetLang;

        return `Translate the following text to ${langName}. Provide only the translation, no explanations:

"${text}"`;
    }

    /**
     * Get supported languages list
     */
    getSupportedLanguages() {
        return Object.keys(this.languages).filter(k => k.length > 2);
    }
}

// Export
window.Translator = Translator;
export { Translator };
