/**
 * 🖼️ IMAGE GENERATION ENGINE — 4-Provider Failover (V6)
 * 
 * Priority Chain:
 * 1) Hugging Face Inference (FLUX.1-schnell)
 * 2) fal.ai (FLUX schnell)
 * 3) Fireworks AI (FLUX schnell fp8)
 * 4) Stability AI (SD 3.5 Large)
 * 
 * Returns raw base64 image data (never URLs).
 * If ALL providers fail → returns structured visual specification.
 */

const axios = require('axios');
require('dotenv').config();

// Shared buffer: the image tool stores base64 here so it never flows through the LLM context
let latestImage = null;
function getLatestImage() { const img = latestImage; latestImage = null; return img; }
function setLatestImage(data) { latestImage = data; }

// Cooldown tracker: provider → timestamp when cooldown expires
const cooldowns = {};
const COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes

function isOnCooldown(provider) {
    if (!cooldowns[provider]) return false;
    if (Date.now() > cooldowns[provider]) {
        delete cooldowns[provider];
        return false;
    }
    return true;
}

function setCooldown(provider) {
    cooldowns[provider] = Date.now() + COOLDOWN_MS;
    console.log(`[ImageGen] ⏸️ ${provider} placed on 15-min cooldown.`);
}

// ─── Provider 1: Hugging Face ───────────────────────────────────────────────
async function tryHuggingFace(prompt) {
    if (isOnCooldown('huggingface')) throw new Error('On cooldown');
    console.log('[ImageGen] Attempting Hugging Face...');

    const res = await axios.post(
        'https://api-inference.huggingface.co/models/stabilityai/stable-diffusion-xl-base-1.0',
        { inputs: prompt },
        {
            headers: { Authorization: `Bearer ${process.env.HF_API_KEY}` },
            responseType: 'arraybuffer',
            timeout: 30000,
        }
    );

    // HF returns raw image bytes if successful
    const contentType = res.headers['content-type'] || '';
    if (!contentType.startsWith('image/')) {
        throw new Error('HF returned non-image: ' + contentType);
    }

    const base64 = Buffer.from(res.data, 'binary').toString('base64');
    console.log('[ImageGen] ✅ Hugging Face succeeded.');
    return { base64, mimetype: contentType };
}

// ─── Provider 2: fal.ai ─────────────────────────────────────────────────────
async function tryFal(prompt) {
    if (isOnCooldown('fal')) throw new Error('On cooldown');
    console.log('[ImageGen] Attempting fal.ai...');

    // fal.ai synchronous endpoint
    const res = await axios.post(
        'https://fal.run/fal-ai/flux/schnell',
        {
            prompt: prompt,
            image_size: 'square_hd',
            num_images: 1,
        },
        {
            headers: {
                'Authorization': `Key ${process.env.FAL_KEY}`,
                'Content-Type': 'application/json',
            },
            timeout: 30000,
        }
    );

    // fal returns image URLs — download to base64
    const imageUrl = res.data?.images?.[0]?.url;
    if (!imageUrl) throw new Error('fal.ai: no image URL in result');

    const imgRes = await axios.get(imageUrl, { responseType: 'arraybuffer', timeout: 10000 });
    const base64 = Buffer.from(imgRes.data, 'binary').toString('base64');
    console.log('[ImageGen] ✅ fal.ai succeeded.');
    return { base64, mimetype: imgRes.headers['content-type'] || 'image/png' };
}

// ─── Provider 3: Fireworks AI ───────────────────────────────────────────────
async function tryFireworks(prompt) {
    if (isOnCooldown('fireworks')) throw new Error('On cooldown');
    console.log('[ImageGen] Attempting Fireworks AI...');

    const res = await axios.post(
        'https://api.fireworks.ai/inference/v1/workflows/accounts/fireworks/models/flux-1-schnell-fp8/text_to_image',
        {
            prompt: prompt,
            width: 1024,
            height: 1024,
            steps: 4,
        },
        {
            headers: {
                'Authorization': `Bearer ${process.env.FIREWORKS_API_KEY}`,
                'Content-Type': 'application/json',
                'Accept': 'image/jpeg',
            },
            responseType: 'arraybuffer',
            timeout: 30000,
        }
    );

    const contentType = res.headers['content-type'] || '';
    if (!contentType.startsWith('image/')) {
        throw new Error('Fireworks returned non-image: ' + contentType);
    }

    const base64 = Buffer.from(res.data, 'binary').toString('base64');
    console.log('[ImageGen] ✅ Fireworks AI succeeded.');
    return { base64, mimetype: contentType };
}

// ─── Provider 4: Stability AI ───────────────────────────────────────────────
async function tryStability(prompt) {
    if (isOnCooldown('stability')) throw new Error('On cooldown');
    console.log('[ImageGen] Attempting Stability AI...');

    const FormData = require('form-data');
    const form = new FormData();
    form.append('prompt', prompt);
    form.append('output_format', 'png');

    const res = await axios.post(
        'https://api.stability.ai/v2beta/stable-image/generate/sd3',
        form,
        {
            headers: {
                ...form.getHeaders(),
                'Authorization': `Bearer ${process.env.STABILITY_API_KEY}`,
                'Accept': 'image/*',
            },
            responseType: 'arraybuffer',
            timeout: 30000,
        }
    );

    const contentType = res.headers['content-type'] || '';
    if (!contentType.startsWith('image/')) {
        throw new Error('Stability returned non-image: ' + contentType);
    }

    const base64 = Buffer.from(res.data, 'binary').toString('base64');
    console.log('[ImageGen] ✅ Stability AI succeeded.');
    return { base64, mimetype: contentType };
}

// ─── Main Failover Orchestrator ──────────────────────────────────────────────
async function generateImage(prompt) {
    const providers = [
        { name: 'huggingface', fn: tryHuggingFace },
        { name: 'fal', fn: tryFal },
        { name: 'fireworks', fn: tryFireworks },
        { name: 'stability', fn: tryStability },
    ];

    for (const provider of providers) {
        try {
            const result = await provider.fn(prompt);
            // Store in shared buffer so index.js can grab it without the LLM context
            setLatestImage({ base64: result.base64, mimetype: result.mimetype, provider: provider.name });
            return {
                success: true,
                base64: result.base64,
                mimetype: result.mimetype,
                provider: provider.name,
            };
        } catch (err) {
            const status = err.response?.status;
            console.log(`[ImageGen] ❌ ${provider.name} failed: ${err.message} (HTTP ${status || 'N/A'})`);

            // Mark cooldown on rate limit / quota / payment / server errors
            if (status === 429 || status === 402 || status === 403 || status === 500 || status === 503) {
                setCooldown(provider.name);
            }
            // Continue to next provider
        }
    }

    // ALL PROVIDERS FAILED — return structured visual specification
    console.log('[ImageGen] ⚠️ All 4 providers failed. Returning visual specification.');
    return {
        success: false,
        spec: buildVisualSpec(prompt),
    };
}

function buildVisualSpec(prompt) {
    return `⚠️ *All Image Servers Temporarily Unavailable*

I have prepared a full visual specification you can use to generate the image manually:

🎨 *Visual Specification:*
• *Subject:* ${prompt}
• *Style:* Photorealistic, high quality
• *Lighting:* Soft natural lighting, golden hour tones
• *Camera:* Eye-level, medium shot
• *Color Palette:* Warm neutrals with vibrant accents
• *Resolution:* 1024×1024
• *Negative Prompt:* blurry, low quality, watermark, text overlay

You can paste this into any AI image generator (Midjourney, DALL-E, Leonardo) to produce the image.`;
}

module.exports = { generateImage, getLatestImage };
