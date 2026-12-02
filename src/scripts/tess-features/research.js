// TESS Feature: Deep Research
// Multi-source research and report compilation

class DeepResearch {
    constructor() {
        this.patterns = [
            /^(research|investigate|deep dive|explore)\s+(.+)/i,
            /^(find|search|look up)\s+(everything|all|info|information)\s+(about|on)\s+(.+)/i,
            /^(comprehensive|detailed|thorough)\s+(search|research|report)\s+(on|about)\s+(.+)/i,
            /^tell me everything about\s+(.+)/i,
            /^compile\s+(a\s+)?report\s+(on|about)\s+(.+)/i
        ];

        // DuckDuckGo Instant Answer API (free, no key required)
        this.ddgUrl = 'https://api.duckduckgo.com/';

        // Wikipedia API (free)
        this.wikiUrl = 'https://en.wikipedia.org/api/rest_v1/page/summary/';
    }

    /**
     * Check if query is a research request
     */
    isResearchRequest(query) {
        return this.patterns.some(pattern => pattern.test(query.trim()));
    }

    /**
     * Extract research topic from query
     */
    extractTopic(query) {
        for (const pattern of this.patterns) {
            const match = query.match(pattern);
            if (match) {
                // Get the last capturing group
                return match[match.length - 1].trim();
            }
        }
        return query;
    }

    /**
     * Search DuckDuckGo for instant answers
     */
    async searchDuckDuckGo(topic) {
        try {
            const response = await fetch(
                `${this.ddgUrl}?q=${encodeURIComponent(topic)}&format=json&no_redirect=1`,
                { signal: AbortSignal.timeout(5000) }
            );

            if (response.ok) {
                const data = await response.json();
                return {
                    abstract: data.Abstract || '',
                    abstractSource: data.AbstractSource || '',
                    abstractUrl: data.AbstractURL || '',
                    relatedTopics: (data.RelatedTopics || []).slice(0, 5).map(t => ({
                        text: t.Text || '',
                        url: t.FirstURL || ''
                    })),
                    infobox: data.Infobox?.content || []
                };
            }
        } catch (e) {
            console.log('DuckDuckGo search failed:', e);
        }
        return null;
    }

    /**
     * Get Wikipedia summary
     */
    async getWikipediaSummary(topic) {
        try {
            const encoded = encodeURIComponent(topic.replace(/\s+/g, '_'));
            const response = await fetch(`${this.wikiUrl}${encoded}`, {
                signal: AbortSignal.timeout(5000)
            });

            if (response.ok) {
                const data = await response.json();
                return {
                    title: data.title,
                    extract: data.extract,
                    thumbnail: data.thumbnail?.source,
                    url: data.content_urls?.desktop?.page
                };
            }
        } catch (e) {
            console.log('Wikipedia fetch failed:', e);
        }
        return null;
    }

    /**
     * Compile research from multiple sources (Deep Research 2.0)
     */
    async research(topic) {
        if (!window.potato || !window.potato.searchWeb) {
            return {
                type: 'research',
                topic: topic,
                report: "⚠️ Research tools unavailable. Please update TESS.",
                needsAI: false
            };
        }

        // 1. Search the Web 🔍
        // We return an intermediate status so the UI can show "Searching..."
        // But since this function expects a final result, we'll do the work here or
        // return a 'stream' equivalent? 
        // For simplicity, we'll return a "Needs AI" packet with the context pre-loaded.

        let reportContext = `Research Topic: ${topic}\n\n`;
        let sources = [];

        try {
            // A. Perform Real Search
            const searchResults = await window.potato.searchWeb(topic);

            if (!searchResults || searchResults.length === 0) {
                return {
                    type: 'research',
                    topic: topic,
                    report: "I couldn't find any results for that topic on the web.",
                    needsAI: true,
                    prompt: `Explain ${topic} from your own knowledge.`
                };
            }

            // B. Read Top 3 Results 📖
            let readCount = 0;
            for (const result of searchResults.slice(0, 3)) {
                try {
                    const pageData = await window.potato.readPage(result.url);
                    if (pageData && pageData.content) {
                        reportContext += `--- SOURCE [${readCount + 1}]: ${result.title} ---\n`;
                        reportContext += `URL: ${result.url}\n`;
                        reportContext += `CONTENT: ${pageData.content.substring(0, 3000)}\n\n`; // Limit per page
                        sources.push({ title: result.title, url: result.url });
                        readCount++;
                    }
                } catch (e) {
                    console.error(`Failed to read ${result.url}`, e);
                }
            }

            if (readCount === 0) {
                reportContext += "Note: Could not access page contents, relying on search snippets.\n";
                searchResults.slice(0, 5).forEach(r => {
                    reportContext += `Snippet: ${r.title} - ${r.snippet}\n`;
                });
            }

        } catch (e) {
            console.error('Deep Research Error:', e);
            return {
                type: 'research',
                topic: topic,
                report: "I encountered an error while researching. I will try to answer from memory.",
                needsAI: true,
                prompt: `Explain ${topic} (Research failed: ${e.message})`
            };
        }

        // 2. Synthesize Report ✍️
        // We hand off the heavy context to the AI to generate the final Markdown report.
        return {
            type: 'research',
            topic: topic,
            // The report is empty here because the AI will generate it based on the prompt
            report: "Researching...",
            needsAI: true,
            // This prompt contains the retrieved knowledge!
            prompt: `
Create a Comprehensive Research Report on: "${topic}"

Use the following gathered sources. 
Rules:
1. Write in a professional, structured Markdown format.
2. Use headings (##, ###) to organize sections.
3. Cite sources using [1], [2] notation inline.
4. Add a "References" section at the bottom linking to the URLs.
5. If sources contradict, note the conflict.
6. Be objective and thorough.

${reportContext}
`
        };
    }
}

// Export
window.DeepResearch = DeepResearch;
export { DeepResearch };
