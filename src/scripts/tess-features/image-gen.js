// TESS Feature: Image Generation
// Uses Pollinations.ai (free, no API key required)

class ImageGenerator {
    constructor() {
        this.baseUrl = 'https://image.pollinations.ai/prompt/';
        this.patterns = [
            /^(generate|create|make|draw|design|paint|sketch)\s+(an?\s+)?(image|picture|photo|illustration|art|artwork)\s+(of\s+)?(.+)/i,
            /^(show me|give me)\s+(an?\s+)?(image|picture|photo)\s+(of\s+)?(.+)/i,
            /^imagine\s+(.+)/i,
            /^visualize\s+(.+)/i
        ];
    }

    /**
     * Check if the query is an image generation request
     */
    isImageRequest(query) {
        return this.patterns.some(pattern => pattern.test(query.trim()));
    }

    /**
     * Extract the image prompt from user query
     */
    extractPrompt(query) {
        for (const pattern of this.patterns) {
            const match = query.trim().match(pattern);
            if (match) {
                // Get the last capturing group (the actual subject)
                return match[match.length - 1].trim();
            }
        }
        return query;
    }

    /**
     * Generate image URL from prompt
     */
    generateImageUrl(prompt, options = {}) {
        const {
            width = 1024,
            height = 1024,
            seed = Math.floor(Math.random() * 1000000),
            model = 'flux', // flux, turbo, or stable-diffusion
            enhance = true
        } = options;

        // Encode the prompt for URL
        const encodedPrompt = encodeURIComponent(prompt);

        // Add quality enhancers if enabled
        let finalPrompt = prompt;
        if (enhance) {
            finalPrompt = `${prompt}, high quality, detailed, professional`;
        }

        const encodedFinalPrompt = encodeURIComponent(finalPrompt);

        // Build URL with parameters
        const url = `${this.baseUrl}${encodedFinalPrompt}?width=${width}&height=${height}&seed=${seed}&model=${model}&nologo=true`;

        return url;
    }

    /**
     * Generate image and return markdown response
     */
    async generate(query) {
        const prompt = this.extractPrompt(query);
        const imageUrl = this.generateImageUrl(prompt);

        // Pre-load the image to ensure it's generated
        try {
            const response = await fetch(imageUrl, { method: 'HEAD' });
            if (!response.ok) {
                throw new Error('Image generation failed');
            }
        } catch (e) {
            // Pollinations might take time, that's okay
            console.log('Image pre-check:', e.message);
        }

        return {
            type: 'image',
            prompt: prompt,
            imageUrl: imageUrl,
            markdown: `✨ Here's what I created for you!\n\n![${prompt}](${imageUrl})\n\n*Prompt: "${prompt}"*\n\n💡 Want me to try a different style? Just ask!`
        };
    }

    /**
     * Generate variations with different styles
     */
    async generateWithStyle(prompt, style) {
        const styledPrompt = `${prompt}, ${style} style`;
        return this.generate(`generate image of ${styledPrompt}`);
    }
}

// Export for use in ai-engine
window.ImageGenerator = ImageGenerator;
export { ImageGenerator };
