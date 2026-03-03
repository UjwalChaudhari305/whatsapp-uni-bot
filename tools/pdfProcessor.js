/**
 * 📄 PDF PROCESSOR — Extract, Summarize, and Structure PDFs
 * 
 * Flow: WhatsApp PDF attachment → extract text → chunk → return structured content
 * The LLM agent then summarizes the extracted text.
 */

const pdfParse = require('pdf-parse');

/**
 * Extract text from a PDF buffer
 * @param {Buffer} pdfBuffer - Raw PDF binary data
 * @returns {Object} { text, numPages, info }
 */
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
        console.error('[PDF] Extraction failed:', err.message);
        return {
            success: false,
            error: err.message,
        };
    }
}

/**
 * Prepare a structured prompt for the LLM to summarize extracted PDF text
 * Chunks long documents to stay within token limits
 * @param {string} text - Raw extracted text
 * @param {Object} info - PDF metadata
 * @param {number} numPages - Page count
 * @returns {string} Formatted prompt for the agent
 */
function buildPdfSummaryPrompt(text, info, numPages) {
    // Truncate to ~6000 chars to stay within LLM context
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
1. **Main Topic** — What is this document about?
2. **Key Points** — Bullet points of the most important information
3. **Conclusions/Recommendations** — Any actionable takeaways
4. **Document Type** — Is this an academic paper, report, resume, letter, etc.?`;
}

module.exports = { extractPdfText, buildPdfSummaryPrompt };
