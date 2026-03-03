/**
 * 🔗 LINK VALIDATOR — URL Health Checker
 * 
 * Validates all URLs in a response before sending to user.
 * Strips dead links and replaces with fallback text.
 */

const axios = require('axios');

/**
 * Validate a single URL
 * @param {string} url - URL to check
 * @returns {boolean} true if URL is reachable
 */
async function isLinkValid(url) {
    try {
        const res = await axios.head(url, {
            timeout: 4000,
            maxRedirects: 3,
            headers: { 'User-Agent': 'WhatsAppUniBot/1.0 LinkChecker' },
            validateStatus: (status) => status < 400,
        });
        return true;
    } catch {
        // Try GET as fallback (some servers block HEAD)
        try {
            const res = await axios.get(url, {
                timeout: 4000,
                maxRedirects: 3,
                headers: { 'User-Agent': 'WhatsAppUniBot/1.0 LinkChecker' },
                validateStatus: (status) => status < 400,
                responseType: 'stream',
            });
            res.data.destroy(); // Don't download the body
            return true;
        } catch {
            return false;
        }
    }
}

/**
 * Validate all URLs in a text response and mark/remove dead links
 * @param {string} text - Response text containing URLs
 * @returns {string} Cleaned text with dead links annotated
 */
async function validateLinksInText(text) {
    // Extract all URLs from the text
    const urlRegex = /https?:\/\/[^\s\)\"\'<>]+/g;
    const urls = text.match(urlRegex);

    if (!urls || urls.length === 0) return text;

    // Deduplicate
    const unique = [...new Set(urls)];

    // Validate in parallel (max 5 concurrent)
    const results = {};
    const batchSize = 5;
    for (let i = 0; i < unique.length; i += batchSize) {
        const batch = unique.slice(i, i + batchSize);
        const checks = await Promise.all(batch.map(async url => ({
            url,
            valid: await isLinkValid(url),
        })));
        checks.forEach(c => results[c.url] = c.valid);
    }

    // Replace dead links
    let cleaned = text;
    for (const [url, valid] of Object.entries(results)) {
        if (!valid) {
            cleaned = cleaned.replace(url, `[link unavailable]`);
            console.log(`[LinkValidator] ❌ Dead link removed: ${url}`);
        }
    }

    return cleaned;
}

module.exports = { validateLinksInText, isLinkValid };
