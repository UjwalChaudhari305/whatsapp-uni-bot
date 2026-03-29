const axios = require('axios');
const FormData = require('form-data');
require('dotenv').config();

async function transcribeVoice(audioBuffer) {
    try {
        const form = new FormData();
        form.append('file', audioBuffer, { filename: 'voice.ogg', contentType: 'audio/ogg' });
        form.append('model', 'whisper-large-v3');
        form.append('language', 'en');

        const res = await axios.post(
            'https://api.groq.com/openai/v1/audio/transcriptions',
            form,
            {
                headers: { ...form.getHeaders(), 'Authorization': `Bearer ${process.env.GROQ_API_KEY}` },
                timeout: 30000,
            }
        );

        if (res.data?.text) return { success: true, transcript: res.data.text };
        throw new Error('Empty transcript');
    } catch (err) {}

    try {
        const base64Audio = audioBuffer.toString('base64');
        const res = await axios.post(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GOOGLE_API_KEY}`,
            {
                contents: [{
                    parts: [
                        { text: "Transcribe this audio message exactly. Return ONLY the transcript text, nothing else." },
                        { inline_data: { mime_type: "audio/ogg", data: base64Audio } }
                    ]
                }]
            },
            { timeout: 30000 }
        );

        const transcript = res.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (transcript) return { success: true, transcript: transcript.trim() };
        throw new Error('Empty response');
    } catch (err) {}

    return {
        success: false,
        error: 'Voice transcription is temporarily unavailable. Please send your question as text.',
    };
}

module.exports = { transcribeVoice };
