// POTATO Browser - AI Memory System
// Stores user context and "learns" preferences over time.

class AIMemory {
    constructor() {
        this.storageKey = 'potato_ai_memory';
        this.memory = {
            interactions: [], // Now stores { role: 'user'|'ai', content: '...', timestamp: N }
            topics: {},
            lastActive: Date.now(),
            style: 'concise',
            conversations: [] // Arrays of message objects for session awareness
        };
        this.load();
    }

    load() {
        try {
            const data = localStorage.getItem(this.storageKey);
            if (data) {
                const parsed = JSON.parse(data);
                this.memory = { ...this.memory, ...parsed };
                // Migration: If interactions was just a list of strings/objects, normalize
                if (this.memory.interactions.length > 0 && !this.memory.interactions[0].role) {
                    this.memory.interactions = []; // Reset if incompatible
                }
            }
        } catch (e) {
            console.warn('Failed to load AI memory', e);
        }
    }

    save() {
        try {
            localStorage.setItem(this.storageKey, JSON.stringify(this.memory));
        } catch (e) {
            console.warn('Failed to save AI memory', e);
        }
    }

    /**
     * Records a chat turn
     * @param {string} userQuery
     * @param {string} aiResponse
     */
    addTurn(userQuery, aiResponse) {
        if (!userQuery) return;

        const timestamp = Date.now();

        // Add User Query
        this.memory.interactions.push({ role: 'user', content: userQuery, timestamp });
        this.extractTopics(userQuery);

        // Add AI Response
        if (aiResponse) {
            this.memory.interactions.push({ role: 'assistant', content: aiResponse, timestamp });
        }

        // Keep last 100 messages
        if (this.memory.interactions.length > 100) {
            this.memory.interactions = this.memory.interactions.slice(-100);
        }

        this.memory.lastActive = timestamp;
        this.save();
    }

    extractTopics(text) {
        const words = text.toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/);
        const ignored = ['the', 'and', 'is', 'to', 'in', 'of', 'for', 'a', 'an', 'what', 'how', 'show', 'me', 'tess', 'hey', 'hello', 'please'];

        words.forEach(word => {
            if (word.length > 3 && !ignored.includes(word)) {
                this.memory.topics[word] = (this.memory.topics[word] || 0) + 1;
            }
        });

        if (Math.random() > 0.9) this.decayTopics();
    }

    decayTopics() {
        for (const topic in this.memory.topics) {
            this.memory.topics[topic] *= 0.95;
            if (this.memory.topics[topic] < 0.5) delete this.memory.topics[topic];
        }
    }

    /**
     * Generates a context string for the LLM System Prompt
     */
    getContextProfile() {
        const topTopics = Object.entries(this.memory.topics)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(t => t[0])
            .join(', ');

        return `User Profile:
- Common Interests: ${topTopics || 'None yet'}
- Last Active: ${new Date(this.memory.lastActive).toLocaleTimeString()}`;
    }

    /**
     * Retrieves the optimal context window for the current query
     * @param {string} currentQuery - Optional, for future vector search
     */
    getConversationContext(limit = 10) {
        // Return last N messages formatted for LLM
        return this.memory.interactions.slice(-limit);
    }
}

// Expose to window for global access
window.AIMemory = AIMemory;
