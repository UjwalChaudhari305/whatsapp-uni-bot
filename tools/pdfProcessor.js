const pdfParse = require('pdf-parse');

async function extractPdfText(pdfBuffer) {
    try {
        const data = await pdfParse(pdfBuffer);
        return {
            success: true,
            text: data.text,
            numPages: data.numpages,
            info: {
                title: data.info?.Title || 'Untitled',
                author: data.info?.Author || 'Unknown',
                creator: data.info?.Creator || 'Unknown',
            }
        };
    } catch (err) {
        return { success: false, error: err.message };
    }
}

function buildPdfSummaryPrompt(text, info, numPages) {
    const maxChars = 6000;
    const truncated = text.length > maxChars;
    const cleanText = text.substring(0, maxChars).replace(/\s+/g, ' ').trim();

    return `📄 *PDF Analysis*
*Title:* ${info.title}
*Author:* ${info.author}
*Pages:* ${numPages}
${truncated ? `⚠️ _Document truncated to first ${maxChars} characters for analysis._\n` : ''}
*Extracted Content:*
${cleanText}

---
Please provide a structured summary of this document with:
1. **Main Topic**
2. **Key Points**
3. **Conclusions/Recommendations**
4. **Document Type**`;
}

module.exports = { extractPdfText, buildPdfSummaryPrompt };
