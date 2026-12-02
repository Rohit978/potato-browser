import { AgenticWorkflows } from './agentic-workflows.js';

// Adapter to bridge standard AgenticWorkflows limits with the existing renderer logic
class MockApp {
    constructor() {
        this.utilities = {
            showNotification: (msg, type) => {
                console.log(`[TESS ${type.toUpperCase()}] ${msg}`);
                // Use a simple alert or console for now, or inject a toast if possible
                // renderer.js doesn't seem to expose a generic toast function globally yet
            }
        };

        this.ai = {
            aiEngine: {
                generateResponse: async (prompt) => {
                    if (window.generateAIResponse) {
                        return await window.generateAIResponse(prompt);
                    }
                    return null;
                }
            },
            handleQuickAction: (action) => {
                if (window.askAI) {
                    if (action === 'summarize') window.askAI('Summarize this page');
                }
            }
        };

        this.tabs = {
            navigateActiveTab: (url) => {
                if (window.potato && window.potato.navigate) {
                    window.potato.navigate(url);
                }
            }
        };

        // Mock other dependencies as needed
        this.bookmarks = {
            toggleBookmark: () => {
                const btn = document.getElementById('toggle-bookmark-btn');
                if (btn) btn.click();
            }
        };
    }
}

// Initialize when DOM is ready
function initBridge() {
    console.log('WorkflowBridge: Initializing AgenticWorkflows...');
    const mockApp = new MockApp();
    window.agenticWorkflows = new AgenticWorkflows(mockApp);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBridge);
} else {
    initBridge();
}
