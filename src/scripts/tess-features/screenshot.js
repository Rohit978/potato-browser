// TESS Feature: Screenshot Analysis
// Captures and analyzes page screenshots using vision models

class ScreenshotAnalyzer {
    constructor() {
        this.patterns = [
            /^(what('s| is))\s+(on\s+)?(this|the)\s+(page|screen|website)/i,
            /^(analyze|describe|explain)\s+(this\s+)?(page|screen|screenshot)/i,
            /^(show|tell)\s+me\s+what('s| is)\s+(here|on this page)/i,
            /^(find|locate|where('s| is))\s+(the\s+)?(.+)\s+(button|link|element|section)/i,
            /^screenshot/i
        ];
    }

    /**
     * Check if query is a screenshot analysis request
     */
    isScreenshotRequest(query) {
        return this.patterns.some(pattern => pattern.test(query.trim()));
    }

    /**
     * Capture visible page as base64 image
     * Note: This requires Electron's webContents.capturePage()
     */
    async captureScreen() {
        try {
            if (window.potato?.captureScreen) {
                const dataUrl = await window.potato.captureScreen();
                return dataUrl;
            }
            return null;
        } catch (e) {
            console.error('Screenshot capture failed:', e);
            return null;
        }
    }

    /**
     * Analyze screenshot using free vision API
     * Options: Groq LLaVA, HuggingFace, or describe via page content
     */
    async analyze(query, pageContent) {
        // For now, we'll use page content analysis
        // Vision API integration can be added later

        const analysisPrompt = `The user is asking: "${query}"

Based on the current page content, provide a helpful analysis:

Page Content:
${pageContent?.substring(0, 4000) || 'No content available'}

Describe what's on the page and help the user find what they're looking for.`;

        return {
            type: 'analysis',
            prompt: analysisPrompt,
            needsAI: true
        };
    }

    /**
     * Build vision prompt for multimodal AI
     */
    buildVisionPrompt(query, imageBase64) {
        return {
            type: 'vision',
            query: query,
            image: imageBase64,
            systemPrompt: `You are TESS analyzing a webpage screenshot. 
Describe what you see and help the user with their request.
Be specific about UI elements, buttons, text, and layout.`
        };
    }
}

// Export
window.ScreenshotAnalyzer = ScreenshotAnalyzer;
export { ScreenshotAnalyzer };
