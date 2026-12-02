const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const SESSION_FILE = path.join(app.getPath('userData'), 'session-checkpoint.json');

module.exports = {
    // Save current state
    saveSession: (urls) => {
        try {
            // Filter out internal pages if desired, but for now keep everything
            // Also filter out duplicates if needed
            const data = {
                timestamp: Date.now(),
                tabs: urls.map(u => ({ url: u }))
            };
            fs.writeFileSync(SESSION_FILE, JSON.stringify(data));
        } catch (e) {
            console.error('[SESSION] Failed to save:', e);
        }
    },

    // Load state
    loadSession: () => {
        try {
            if (fs.existsSync(SESSION_FILE)) {
                const data = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8'));
                // Only restore if less than 24 hours old? Na, keep it simple.
                return data.tabs.map(t => t.url);
            }
        } catch (e) {
            console.error('[SESSION] Failed to load:', e);
        }
        return null;
    },

    // Clear state (e.g. on clean exit, though we might want to keep it for "Reopen Last Session")
    clearSession: () => {
        try {
            if (fs.existsSync(SESSION_FILE)) fs.unlinkSync(SESSION_FILE);
        } catch (e) { /* ignore */ }
    }
};
