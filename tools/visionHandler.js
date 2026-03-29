const axios = require('axios');
require('dotenv').config();

async function analyzeImage(imageBuffer, mimeType, userPrompt) {
    const base64Image = imageBuffer.toString('base64');
    const prompt = userPrompt || "Analyze this image in detail. Describe what you see, extract any text, identify any charts/tables, and provide key observations.";

    try {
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
        if (analysis) return { success: true, analysis: analysis.trim() };
        throw new Error('Empty response');
    } catch (err) {}

    try {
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
        if (analysis) return { success: true, analysis: analysis.trim() };
        throw new Error('Empty response');
    } catch (err) {}

    try {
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
        if (analysis) return { success: true, analysis: analysis.trim() };
        throw new Error('Empty response');
    } catch (err) {}

    return {
        success: false,
        error: 'Image analysis is temporarily unavailable. Please describe what you see and I\'ll help you with that.',
    };
}

module.exports = { analyzeImage };
