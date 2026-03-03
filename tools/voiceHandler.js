/**
 * 🎙️ VOICE HANDLER — Groq Whisper Transcription
 * 
 * Flow: WhatsApp voice note (.ogg) → download buffer → Groq Whisper API → text transcript
 * Falls back to returning an error message if transcription fails.
 */

const axios = require('axios');
const FormData = require('form-data');
require('dotenv').config();

/**
 * Transcribe a voice note buffer using Groq Whisper API
 * @param {Buffer} audioBuffer - Raw audio data (ogg/opus from WhatsApp)
 * @returns {Object} { success, transcript?, error? }
 */
async function transcribeVoice(audioBuffer) {
    // Provider 1: Groq Whisper (fastest, free tier)
    try {
        console.log('[Voice] Attempting Groq Whisper transcription...');
        const form = new FormData();
        form.append('file', audioBuffer, {
            filename: 'voice.ogg',
            contentType: 'audio/ogg',
        });
        form.append('model', 'whisper-large-v3');
        form.append('language', 'en');

        const res = await axios.post(
            'https://api.groq.com/openai/v1/audio/transcriptions',
            form,
            {
                headers: {
                    ...form.getHeaders(),
                    'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
                },
                timeout: 30000,
            }
        );

        if (res.data?.text) {
            console.log('[Voice] ✅ Groq Whisper succeeded.');
            return { success: true, transcript: res.data.text };
        }
        throw new Error('Empty transcript');
    } catch (err) {
        console.log('[Voice] ❌ Groq Whisper failed:', err.message);
    }

    // Provider 2: Google Gemini (fallback — use as audio understanding)
    try {
        console.log('[Voice] Attempting Google Gemini audio fallback...');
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
        if (transcript) {
            console.log('[Voice] ✅ Gemini audio fallback succeeded.');
            return { success: true, transcript: transcript.trim() };
        }
        throw new Error('Empty Gemini response');
    } catch (err) {
        console.log('[Voice] ❌ Gemini audio fallback failed:', err.message);
    }

    return {
        success: false,
        error: 'Voice transcription is temporarily unavailable. Please send your question as text.',
    };
}

module.exports = { transcribeVoice };
