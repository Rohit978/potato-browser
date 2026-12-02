// TESS Feature: Privacy Scanner
// Analyzes page privacy and security

class PrivacyScanner {
    constructor() {
        this.patterns = [
            /^(scan|check|analyze)\s+(this\s+)?(page('s)?|site('s)?|website('s)?)\s+privacy/i,
            /^(how\s+)?(private|safe|secure)\s+is\s+(this\s+)?(page|site|website)/i,
            /^(find|detect|show)\s+(trackers?|cookies?|fingerprinting)/i,
            /^privacy\s+(scan|check|report|analysis)/i,
            /^(is\s+)?(this|it)\s+(tracking|spying|watching)\s+(me|on me)/i
        ];

        // Known tracker domains
        this.trackerDomains = [
            'google-analytics.com', 'googletagmanager.com', 'doubleclick.net',
            'facebook.net', 'fbcdn.net', 'facebook.com/tr',
            'amazon-adsystem.com', 'ads.twitter.com',
            'hotjar.com', 'fullstory.com', 'mixpanel.com',
            'segment.io', 'amplitude.com', 'heap.io',
            'criteo.com', 'taboola.com', 'outbrain.com',
            'scorecardresearch.com', 'quantserve.com',
            'adnxs.com', 'rubiconproject.com', 'pubmatic.com'
        ];

        // Known fingerprinting techniques
        this.fingerprintIndicators = [
            'canvas', 'webgl', 'AudioContext', 'getTimezoneOffset',
            'navigator.plugins', 'screen.colorDepth', 'deviceMemory'
        ];
    }

    /**
     * Check if query is a privacy scan request
     */
    isPrivacyRequest(query) {
        return this.patterns.some(pattern => pattern.test(query.trim()));
    }

    /**
     * Analyze page for trackers
     */
    analyzeTrackers(pageContent, pageUrl) {
        const trackers = [];

        this.trackerDomains.forEach(domain => {
            if (pageContent.includes(domain)) {
                trackers.push({
                    domain: domain,
                    type: this.categorizeTracker(domain),
                    risk: this.assessRisk(domain)
                });
            }
        });

        return trackers;
    }

    /**
     * Categorize tracker type
     */
    categorizeTracker(domain) {
        if (domain.includes('analytics') || domain.includes('segment') || domain.includes('mixpanel')) {
            return 'Analytics';
        }
        if (domain.includes('ads') || domain.includes('doubleclick') || domain.includes('criteo')) {
            return 'Advertising';
        }
        if (domain.includes('facebook') || domain.includes('twitter')) {
            return 'Social Media';
        }
        if (domain.includes('hotjar') || domain.includes('fullstory')) {
            return 'Session Recording';
        }
        return 'Tracking';
    }

    /**
     * Assess risk level
     */
    assessRisk(domain) {
        const highRisk = ['doubleclick', 'criteo', 'taboola', 'outbrain', 'fullstory', 'hotjar'];
        const mediumRisk = ['facebook', 'google-analytics', 'amazon-adsystem'];

        if (highRisk.some(r => domain.includes(r))) return 'high';
        if (mediumRisk.some(r => domain.includes(r))) return 'medium';
        return 'low';
    }

    /**
     * Check for fingerprinting attempts
     */
    detectFingerprinting(pageContent) {
        const found = [];

        this.fingerprintIndicators.forEach(indicator => {
            if (pageContent.includes(indicator)) {
                found.push(indicator);
            }
        });

        return {
            detected: found.length > 2, // Multiple indicators suggest fingerprinting
            indicators: found,
            confidence: found.length > 4 ? 'high' : found.length > 2 ? 'medium' : 'low'
        };
    }

    /**
     * Analyze cookies
     */
    analyzeCookies() {
        try {
            const cookies = document.cookie.split(';').map(c => c.trim());
            const analysis = {
                total: cookies.length,
                thirdParty: 0,
                tracking: 0,
                names: []
            };

            cookies.forEach(cookie => {
                const name = cookie.split('=')[0];
                analysis.names.push(name);

                // Common tracking cookie names
                if (/_ga|_gid|_fbp|_gcl|_uet|__utm/.test(name)) {
                    analysis.tracking++;
                }
            });

            return analysis;
        } catch (e) {
            return { total: 0, error: true };
        }
    }

    /**
     * Check HTTPS status
     */
    checkSecurity(url) {
        return {
            https: url.startsWith('https://'),
            mixedContent: false, // Would need deeper analysis
        };
    }

    /**
     * Generate privacy score (0-100)
     */
    calculateScore(trackers, fingerprinting, cookies, security) {
        let score = 100;

        // Deduct for trackers
        score -= trackers.length * 5;
        score -= trackers.filter(t => t.risk === 'high').length * 10;

        // Deduct for fingerprinting
        if (fingerprinting.detected) {
            score -= fingerprinting.confidence === 'high' ? 20 : 10;
        }

        // Deduct for tracking cookies
        score -= cookies.tracking * 3;

        // Bonus for HTTPS
        if (!security.https) score -= 15;

        return Math.max(0, Math.min(100, score));
    }

    /**
     * Get privacy grade
     */
    getGrade(score) {
        if (score >= 90) return { grade: 'A+', emoji: '🟢', label: 'Excellent' };
        if (score >= 80) return { grade: 'A', emoji: '🟢', label: 'Very Good' };
        if (score >= 70) return { grade: 'B', emoji: '🟡', label: 'Good' };
        if (score >= 60) return { grade: 'C', emoji: '🟡', label: 'Fair' };
        if (score >= 50) return { grade: 'D', emoji: '🟠', label: 'Poor' };
        return { grade: 'F', emoji: '🔴', label: 'Very Poor' };
    }

    /**
     * Full privacy scan
     */
    scan(pageContent, pageUrl) {
        const trackers = this.analyzeTrackers(pageContent, pageUrl);
        const fingerprinting = this.detectFingerprinting(pageContent);
        const cookies = this.analyzeCookies();
        const security = this.checkSecurity(pageUrl);
        const score = this.calculateScore(trackers, fingerprinting, cookies, security);
        const grading = this.getGrade(score);

        return {
            score,
            grade: grading,
            trackers,
            fingerprinting,
            cookies,
            security,
            report: this.generateReport(score, grading, trackers, fingerprinting, cookies, security)
        };
    }

    /**
     * Generate readable report
     */
    generateReport(score, grade, trackers, fingerprinting, cookies, security) {
        let report = `## 🔒 Privacy Scan Results\n\n`;

        // Overall score
        report += `### ${grade.emoji} Privacy Score: ${score}/100 (${grade.grade} - ${grade.label})\n\n`;

        // Security
        report += `### 🔐 Security\n`;
        report += security.https ? `✅ HTTPS Enabled\n` : `⚠️ Not using HTTPS!\n`;
        report += `\n`;

        // Trackers
        report += `### 👁️ Trackers Found: ${trackers.length}\n`;
        if (trackers.length === 0) {
            report += `✅ No trackers detected!\n`;
        } else {
            const byType = {};
            trackers.forEach(t => {
                byType[t.type] = (byType[t.type] || 0) + 1;
            });
            Object.entries(byType).forEach(([type, count]) => {
                report += `- ${type}: ${count}\n`;
            });
        }
        report += `\n`;

        // Fingerprinting
        report += `### 🖐️ Fingerprinting\n`;
        if (fingerprinting.detected) {
            report += `⚠️ Possible fingerprinting detected (${fingerprinting.confidence} confidence)\n`;
        } else {
            report += `✅ No fingerprinting indicators found\n`;
        }
        report += `\n`;

        // Cookies
        report += `### 🍪 Cookies\n`;
        report += `- Total: ${cookies.total}\n`;
        report += `- Tracking: ${cookies.tracking}\n\n`;

        // Recommendations
        report += `### 💡 Recommendations\n`;
        if (score < 70) {
            report += `- Consider using POTATO's ad blocker\n`;
            report += `- Enable tracker blocking in settings\n`;
        }
        if (!security.https) {
            report += `- Avoid entering sensitive information on this site\n`;
        }
        if (score >= 80) {
            report += `- This site respects your privacy pretty well! 💫\n`;
        }

        report += `\n---\n*Scanned by TESS Privacy Scanner*`;

        return report;
    }
}

// Export
window.PrivacyScanner = PrivacyScanner;
export { PrivacyScanner };
