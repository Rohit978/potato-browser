// TESS Feature: Price Tracker
// Track product prices and alert on drops

class PriceTracker {
    constructor() {
        this.storageKey = 'tess_price_tracker';
        this.trackedItems = [];

        this.patterns = [
            /^(track|watch|monitor)\s+(this\s+)?(price|product|item)/i,
            /^(alert|notify)\s+me\s+(when|if)\s+(this\s+)?(price|it)\s+(drops|changes|goes down)/i,
            /^(add|save)\s+(this\s+)?to\s+(my\s+)?(price\s+)?watchlist/i,
            /^(show|list)\s+(my\s+)?(tracked\s+)?(prices|items|products)/i
        ];

        // Price selectors for common sites
        this.priceSelectors = {
            'amazon': ['#priceblock_ourprice', '#priceblock_dealprice', '.a-price .a-offscreen', '#corePrice_feature_div .a-price .a-offscreen'],
            'flipkart': ['._30jeq3', '._16Jk6d'],
            'ebay': ['.x-price-primary span', '#prcIsum'],
            'walmart': ['[data-automation-id="product-price"] span', '.price-characteristic'],
            'default': ['[class*="price"]', '[id*="price"]', '[data-price]', '.product-price']
        };

        this.load();
        this.startChecker();
    }

    /**
     * Check if query is a price tracking request
     */
    isPriceRequest(query) {
        return this.patterns.some(pattern => pattern.test(query.trim()));
    }

    /**
     * Detect site type from URL
     */
    detectSite(url) {
        const lower = url.toLowerCase();
        if (lower.includes('amazon')) return 'amazon';
        if (lower.includes('flipkart')) return 'flipkart';
        if (lower.includes('ebay')) return 'ebay';
        if (lower.includes('walmart')) return 'walmart';
        return 'default';
    }

    /**
     * Extract price from page
     */
    extractPrice(pageContent, url) {
        // Try to find price patterns in content
        const pricePatterns = [
            /(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d{2})?)/i,
            /\$\s*([\d,]+(?:\.\d{2})?)/,
            /(?:USD|EUR|GBP)\s*([\d,]+(?:\.\d{2})?)/i,
            /(?:price|cost|amount)[:\s]*([\d,]+(?:\.\d{2})?)/i
        ];

        for (const pattern of pricePatterns) {
            const match = pageContent.match(pattern);
            if (match) {
                const priceStr = match[1].replace(/,/g, '');
                const price = parseFloat(priceStr);
                if (!isNaN(price) && price > 0) {
                    return {
                        value: price,
                        currency: match[0].includes('₹') || match[0].includes('Rs') || match[0].includes('INR') ? 'INR' : 'USD',
                        raw: match[0]
                    };
                }
            }
        }
        return null;
    }

    /**
     * Extract product title from page
     */
    extractTitle(pageContent, url) {
        // Try common title patterns
        const titleMatch = pageContent.match(/<title[^>]*>([^<]+)<\/title>/i);
        if (titleMatch) {
            let title = titleMatch[1];
            // Clean up common suffixes
            title = title.replace(/\s*[-|:]\s*(Amazon|Flipkart|eBay|Walmart).*$/i, '');
            return title.trim().substring(0, 100);
        }
        return 'Tracked Product';
    }

    /**
     * Track a product
     */
    trackProduct(url, pageContent, options = {}) {
        const price = this.extractPrice(pageContent, url);
        const title = options.title || this.extractTitle(pageContent, url);

        if (!price) {
            return {
                success: false,
                message: `😅 I couldn't detect a price on this page. Try tracking a specific product page!`
            };
        }

        // Check if already tracking
        const existing = this.trackedItems.find(item => item.url === url);
        if (existing) {
            return {
                success: false,
                message: `📦 You're already tracking this item!\n\nCurrent: ${price.currency} ${price.value}\nOriginal: ${price.currency} ${existing.originalPrice}`
            };
        }

        const item = {
            id: Date.now(),
            url: url,
            title: title,
            originalPrice: price.value,
            currentPrice: price.value,
            currency: price.currency,
            lowestPrice: price.value,
            priceHistory: [{
                price: price.value,
                timestamp: Date.now()
            }],
            targetPrice: options.targetPrice || null,
            emailAlert: options.emailAlert || false,
            created: Date.now(),
            lastChecked: Date.now()
        };

        this.trackedItems.push(item);
        this.save();

        return {
            success: true,
            item: item,
            message: `✅ **Now tracking this product!**\n\n` +
                `📦 **${title}**\n` +
                `💰 Current Price: ${price.currency} ${price.value}\n\n` +
                `I'll alert you when the price drops! 💫\n\n` +
                (options.targetPrice ? `🎯 Target: ${price.currency} ${options.targetPrice}\n` : '') +
                `*Tip: Say "show my tracked prices" to see all items*`
        };
    }

    /**
     * Check tracked items for price changes
     */
    async checkPrices() {
        for (const item of this.trackedItems) {
            try {
                // Fetch page to check price
                // Note: This would need to be done via Electron main process
                // due to CORS restrictions
                if (window.potato?.fetchPage) {
                    const pageContent = await window.potato.fetchPage(item.url);
                    const newPrice = this.extractPrice(pageContent, item.url);

                    if (newPrice && newPrice.value !== item.currentPrice) {
                        const oldPrice = item.currentPrice;
                        item.currentPrice = newPrice.value;
                        item.priceHistory.push({
                            price: newPrice.value,
                            timestamp: Date.now()
                        });

                        if (newPrice.value < item.lowestPrice) {
                            item.lowestPrice = newPrice.value;
                        }

                        // Price drop alert
                        if (newPrice.value < oldPrice) {
                            this.triggerPriceAlert(item, oldPrice, newPrice.value);
                        }
                    }

                    item.lastChecked = Date.now();
                }
            } catch (e) {
                console.log('Price check failed for:', item.url, e);
            }
        }
        this.save();
    }

    /**
     * Trigger price drop alert
     */
    triggerPriceAlert(item, oldPrice, newPrice) {
        const drop = ((oldPrice - newPrice) / oldPrice * 100).toFixed(1);

        // Browser notification
        if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('💰 Price Drop Alert!', {
                body: `${item.title}\n${item.currency} ${oldPrice} → ${item.currency} ${newPrice} (${drop}% off!)`,
                icon: '/assets/potato-icon.png',
                tag: `price-${item.id}`
            });
        }

        // Show in TESS if open
        if (window.tessChat?.showNotification) {
            window.tessChat.showNotification(
                `💰 Price Drop! ${item.title} is now ${item.currency} ${newPrice} (was ${oldPrice})`
            );
        }
    }

    /**
     * Get all tracked items
     */
    getTrackedItems() {
        return this.trackedItems;
    }

    /**
     * Format tracked items list
     */
    formatTrackedList() {
        if (this.trackedItems.length === 0) {
            return `📦 **Your Price Watchlist is Empty**\n\nGo to a product page and say "track this price" to start monitoring!`;
        }

        let message = `📦 **Your Tracked Products** (${this.trackedItems.length})\n\n`;

        this.trackedItems.forEach((item, index) => {
            const change = item.currentPrice - item.originalPrice;
            const changeStr = change < 0 ? `📉 ${Math.abs(change).toFixed(2)} off` :
                change > 0 ? `📈 +${change.toFixed(2)}` : '➡️ No change';

            message += `**${index + 1}. ${item.title.substring(0, 50)}...**\n`;
            message += `   💰 ${item.currency} ${item.currentPrice} (${changeStr})\n`;
            message += `   📊 Lowest: ${item.currency} ${item.lowestPrice}\n\n`;
        });

        return message;
    }

    /**
     * Remove tracked item
     */
    removeItem(id) {
        this.trackedItems = this.trackedItems.filter(item => item.id !== id);
        this.save();
    }

    /**
     * Start periodic price checker (every 6 hours)
     */
    startChecker() {
        setInterval(() => this.checkPrices(), 6 * 60 * 60 * 1000);
    }

    load() {
        try {
            const data = localStorage.getItem(this.storageKey);
            this.trackedItems = data ? JSON.parse(data) : [];
        } catch (e) {
            this.trackedItems = [];
        }
    }

    save() {
        localStorage.setItem(this.storageKey, JSON.stringify(this.trackedItems));
    }
}

// Export
window.PriceTracker = PriceTracker;
export { PriceTracker };
