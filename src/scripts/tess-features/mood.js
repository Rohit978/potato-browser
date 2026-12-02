// TESS Feature: Mood Detection
// Analyzes user sentiment and adapts TESS's responses

class MoodDetector {
    constructor() {
        // Sentiment indicators
        this.positiveWords = [
            'thanks', 'thank you', 'awesome', 'great', 'love', 'amazing', 'perfect',
            'excellent', 'wonderful', 'fantastic', 'happy', 'excited', 'yes', 'yay',
            'cool', 'nice', 'brilliant', 'superb', 'good job', 'well done'
        ];

        this.negativeWords = [
            'frustrated', 'annoyed', 'angry', 'hate', 'stupid', 'broken', 'useless',
            'terrible', 'awful', 'bad', 'sucks', 'ugh', 'damn', 'help', 'stuck',
            'confused', 'lost', 'error', 'failed', 'not working', "doesn't work",
            'why', 'can\'t', 'won\'t', 'impossible'
        ];

        this.urgentWords = [
            'urgent', 'asap', 'immediately', 'emergency', 'critical', 'now', 'hurry',
            'deadline', 'quick', 'fast', 'important'
        ];

        this.confusedWords = [
            'confused', 'don\'t understand', 'what', 'how', 'why', 'unclear', 'lost',
            'help', '???', 'huh', 'explain', 'what do you mean'
        ];

        // Mood history for pattern detection
        this.moodHistory = [];
        this.maxHistory = 10;
    }

    /**
     * Analyze message sentiment
     * Returns: { mood: string, intensity: number, suggestion: string }
     */
    analyze(message) {
        const text = message.toLowerCase();

        let positiveScore = 0;
        let negativeScore = 0;
        let urgentScore = 0;
        let confusedScore = 0;

        // Count indicators
        this.positiveWords.forEach(word => {
            if (text.includes(word)) positiveScore++;
        });

        this.negativeWords.forEach(word => {
            if (text.includes(word)) negativeScore++;
        });

        this.urgentWords.forEach(word => {
            if (text.includes(word)) urgentScore++;
        });

        this.confusedWords.forEach(word => {
            if (text.includes(word)) confusedScore++;
        });

        // Check for caps (frustration/excitement)
        const capsRatio = (message.match(/[A-Z]/g) || []).length / message.length;
        if (capsRatio > 0.5 && message.length > 10) {
            if (negativeScore > 0) negativeScore += 2;
            else positiveScore += 1;
        }

        // Check for multiple punctuation (emphasis)
        if (/[!?]{2,}/.test(message)) {
            urgentScore += 1;
        }

        // Determine mood
        let mood = 'neutral';
        let intensity = 0;

        if (positiveScore > negativeScore && positiveScore > 0) {
            mood = 'happy';
            intensity = Math.min(positiveScore / 3, 1);
        } else if (negativeScore > positiveScore && negativeScore > 0) {
            mood = 'frustrated';
            intensity = Math.min(negativeScore / 3, 1);
        }

        if (confusedScore > 1) {
            mood = 'confused';
            intensity = Math.min(confusedScore / 2, 1);
        }

        if (urgentScore > 0) {
            mood = mood === 'neutral' ? 'urgent' : mood;
            intensity = Math.max(intensity, 0.7);
        }

        // Store in history
        this.moodHistory.push({ mood, timestamp: Date.now() });
        if (this.moodHistory.length > this.maxHistory) {
            this.moodHistory.shift();
        }

        return {
            mood,
            intensity,
            suggestion: this.getToneGuidance(mood, intensity)
        };
    }

    /**
     * Get tone guidance for TESS based on mood
     */
    getToneGuidance(mood, intensity) {
        const guidance = {
            happy: 'The user is in a good mood! Match their energy, use celebratory language and emojis.',
            frustrated: 'The user seems frustrated. Be extra patient, empathetic, and reassuring. Acknowledge their frustration before solving.',
            confused: 'The user is confused. Explain things step-by-step, use simple language, and offer to clarify.',
            urgent: 'The user needs quick help. Be direct and efficient, skip the small talk.',
            neutral: 'Normal conversation. Be friendly and helpful as usual.'
        };

        return guidance[mood] || guidance.neutral;
    }

    /**
     * Get mood context for system prompt
     */
    getMoodContext() {
        if (this.moodHistory.length === 0) return '';

        const recentMoods = this.moodHistory.slice(-3);
        const dominantMood = this.getDominantMood(recentMoods);

        if (dominantMood !== 'neutral') {
            return `\n[User Mood: ${dominantMood} - ${this.getToneGuidance(dominantMood, 0.5)}]`;
        }
        return '';
    }

    /**
     * Get dominant mood from recent history
     */
    getDominantMood(moods) {
        const counts = {};
        moods.forEach(m => {
            counts[m.mood] = (counts[m.mood] || 0) + 1;
        });

        return Object.entries(counts)
            .sort((a, b) => b[1] - a[1])[0]?.[0] || 'neutral';
    }
}

// Export
window.MoodDetector = MoodDetector;
export { MoodDetector };
