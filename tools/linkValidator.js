const axios = require('axios');

async function isLinkValid(url) {
    try {
        await axios.head(url, {
            timeout: 4000, maxRedirects: 3,
            headers: { 'User-Agent': 'WhatsAppUniBot/1.0' },
            validateStatus: (status) => status < 400,
        });
        return true;
    } catch {
        try {
            const res = await axios.get(url, {
                timeout: 4000, maxRedirects: 3,
                headers: { 'User-Agent': 'WhatsAppUniBot/1.0' },
                validateStatus: (status) => status < 400,
                responseType: 'stream',
            });
            res.data.destroy();
            return true;
        } catch {
            return false;
        }
    }
}

async function validateLinksInText(text) {
    const urlRegex = /https?:\/\/[^\s\)\"\'<>]+/g;
    const urls = text.match(urlRegex);
    if (!urls || urls.length === 0) return text;

    const unique = [...new Set(urls)];
    const results = {};
    const batchSize = 5;

    for (let i = 0; i < unique.length; i += batchSize) {
        const batch = unique.slice(i, i + batchSize);
        const checks = await Promise.all(batch.map(async url => ({
            url, valid: await isLinkValid(url),
        })));
        checks.forEach(c => results[c.url] = c.valid);
    }

    let cleaned = text;
    for (const [url, valid] of Object.entries(results)) {
        if (!valid) cleaned = cleaned.replace(url, '[link unavailable]');
    }

    return cleaned;
}

module.exports = { validateLinksInText, isLinkValid };
