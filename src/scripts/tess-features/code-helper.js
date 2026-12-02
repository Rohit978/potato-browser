// TESS Feature: Code Helper
// Assists with code explanation, debugging, and optimization

class CodeHelper {
    constructor() {
        this.patterns = [
            /^(explain|analyze|review)\s+(this\s+)?(code|function|class|snippet)/i,
            /^(what|how)\s+(does|is)\s+(this\s+)?(code|function|it)\s*(do|doing|work)?/i,
            /^(find|check|look for)\s+(bugs?|errors?|issues?|problems?)/i,
            /^(optimize|improve|refactor)\s+(this\s+)?(code)?/i,
            /^(debug|fix)\s+(this)?/i,
            /^help\s+(me\s+)?(with|understand)\s+(this\s+)?code/i
        ];

        this.codeBlockRegex = /```[\s\S]*?```|`[^`]+`/g;
    }

    /**
     * Check if query is a code help request
     */
    isCodeRequest(query) {
        return this.patterns.some(pattern => pattern.test(query.trim()));
    }

    /**
     * Detect programming language from code
     */
    detectLanguage(code) {
        const indicators = {
            javascript: [/\bfunction\b/, /\bconst\b/, /\blet\b/, /\b=>\b/, /\bconsole\.log\b/],
            python: [/\bdef\s+\w+\(/, /\bimport\s+\w+/, /\bprint\s*\(/, /:\s*$/m, /\bself\./],
            java: [/\bpublic\s+class\b/, /\bSystem\.out\./, /\bvoid\s+main\b/],
            cpp: [/\b#include\b/, /\bstd::/, /\bcout\s*<</, /\bint\s+main\s*\(/],
            html: [/<\/?[a-z][\s\S]*>/i, /<html/, /<div/, /<script/],
            css: [/\{[\s\S]*?:[\s\S]*?\}/, /@media/, /\.[\w-]+\s*\{/],
            sql: [/\bSELECT\b/i, /\bFROM\b/i, /\bWHERE\b/i, /\bINSERT\b/i],
            rust: [/\bfn\s+\w+/, /\blet\s+mut\b/, /\bimpl\b/, /\b->\s*\w+/],
            go: [/\bfunc\s+\w+/, /\bpackage\s+\w+/, /\bfmt\./, /:=\s*/]
        };

        for (const [lang, patterns] of Object.entries(indicators)) {
            const matches = patterns.filter(p => p.test(code)).length;
            if (matches >= 2) return lang;
        }
        return 'unknown';
    }

    /**
     * Extract code from page context or message
     */
    extractCode(context) {
        // Try to find code blocks
        const codeBlocks = context.match(this.codeBlockRegex);
        if (codeBlocks && codeBlocks.length > 0) {
            return codeBlocks.map(block => block.replace(/```\w*\n?|```|`/g, '')).join('\n\n');
        }
        return null;
    }

    /**
     * Build code analysis prompt
     */
    buildAnalysisPrompt(query, code) {
        const language = this.detectLanguage(code);

        let task = 'analyze';
        if (/explain|what|how/.test(query)) task = 'explain';
        if (/bug|error|issue|problem|debug|fix/.test(query)) task = 'debug';
        if (/optimize|improve|refactor/.test(query)) task = 'optimize';

        const prompts = {
            explain: `Please explain this ${language} code in a friendly, easy-to-understand way:

\`\`\`${language}
${code}
\`\`\`

Break it down step by step and explain what each part does.`,

            debug: `Please analyze this ${language} code for bugs, errors, or potential issues:

\`\`\`${language}
${code}
\`\`\`

List any problems you find and suggest fixes.`,

            optimize: `Please review this ${language} code and suggest optimizations:

\`\`\`${language}
${code}
\`\`\`

Focus on performance, readability, and best practices.`,

            analyze: `Please provide a comprehensive analysis of this ${language} code:

\`\`\`${language}
${code}
\`\`\`

Cover: purpose, structure, potential issues, and suggestions.`
        };

        return prompts[task] || prompts.analyze;
    }
}

// Export
window.CodeHelper = CodeHelper;
export { CodeHelper };
