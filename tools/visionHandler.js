/**
 * 👁️ VISION HANDLER — Gemini Vision Image Analysis
 * 
 * Flow: WhatsApp image → download buffer → Gemini Vision API → text description/analysis
 */

const axios = require('axios');
require('dotenv').config();

/**
 * Analyze an image using Gemini Vision
 * @param {Buffer} imageBuffer - Raw image data
 * @param {string} mimeType - Image MIME type (image/jpeg, image/png, etc.)
 * @param {string} userPrompt - Optional user question about the image
 * @returns {Object} { success, analysis?, error? }
 */
async function analyzeImage(imageBuffer, mimeType, userPrompt) {
    const base64Image = imageBuffer.toString('base64');
    const prompt = userPrompt || "Analyze this image in detail. Describe what you see, extract any text, identify any charts/tables, and provide key observations.";

    // Provider 1: Google Gemini Vision (primary)
    try {
        console.log('[Vision] Attempting Gemini Vision analysis...');
        const res = await axios.post(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GOOGLE_API_KEY}`,
            {
                contents: [{
                    parts: [
                        { text: prompt },
                        { inline_data: { mime_type: mimeType || 'image/jpeg', data: base64Image } }
                    ]
                }]
            },
            { timeout: 30000 }
        );

        const analysis = res.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (analysis) {
            console.log('[Vision] ✅ Gemini Vision succeeded.');
            return { success: true, analysis: analysis.trim() };
        }
        throw new Error('Empty Vision response');
    } catch (err) {
        console.log('[Vision] ❌ Gemini Vision failed:', err.message);
    }

    // Provider 2: OpenRouter Vision fallback
    try {
        console.log('[Vision] Attempting OpenRouter Vision fallback...');
        const res = await axios.post(
            'https://openrouter.ai/api/v1/chat/completions',
            {
                model: 'google/gemini-2.0-flash-001',
                messages: [{
                    role: 'user',
                    content: [
                        { type: 'text', text: prompt },
                        { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64Image}` } }
                    ]
                }]
            },
            {
                headers: {
                    'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
                    'Content-Type': 'application/json',
                },
                timeout: 30000,
            }
        );

        const analysis = res.data?.choices?.[0]?.message?.content;
        if (analysis) {
            console.log('[Vision] ✅ OpenRouter Vision succeeded.');
            return { success: true, analysis: analysis.trim() };
        }
        throw new Error('Empty OpenRouter response');
    } catch (err) {
        console.log('[Vision] ❌ OpenRouter Vision failed:', err.message);
    }

    // Provider 3: Groq Vision fallback (Llama 3.2 Vision)
    try {
        console.log('[Vision] Attempting Groq Vision fallback...');
        const res = await axios.post(
            'https://api.groq.com/openai/v1/chat/completions',
            {
                model: 'meta-llama/llama-4-scout-17b-16e-instruct',
                messages: [{
                    role: 'user',
                    content: [
                        { type: 'text', text: prompt },
                        { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64Image}` } }
                    ]
                }],
                max_tokens: 1024,
            },
            {
                headers: {
                    'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
                    'Content-Type': 'application/json',
                },
                timeout: 30000,
            }
        );

        const analysis = res.data?.choices?.[0]?.message?.content;
        if (analysis) {
            console.log('[Vision] ✅ Groq Vision succeeded.');
            return { success: true, analysis: analysis.trim() };
        }
        throw new Error('Empty Groq Vision response');
    } catch (err) {
        console.log('[Vision] ❌ Groq Vision failed:', err.message);
    }

    return {
        success: false,
        error: 'Image analysis is temporarily unavailable. Please describe what you see and I\'ll help you with that.',
    };
}

module.exports = { analyzeImage };
