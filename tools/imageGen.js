const axios = require('axios');
require('dotenv').config();

let latestImage = null;
function getLatestImage() { const img = latestImage; latestImage = null; return img; }
function setLatestImage(data) { latestImage = data; }

const cooldowns = {};
const COOLDOWN_MS = 15 * 60 * 1000;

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
}

async function tryHuggingFace(prompt) {
    if (isOnCooldown('huggingface')) throw new Error('On cooldown');
    const res = await axios.post(
        'https://api-inference.huggingface.co/models/stabilityai/stable-diffusion-xl-base-1.0',
        { inputs: prompt },
        {
            headers: { Authorization: `Bearer ${process.env.HF_API_KEY}` },
            responseType: 'arraybuffer',
            timeout: 30000,
        }
    );
    const contentType = res.headers['content-type'] || '';
    if (!contentType.startsWith('image/')) throw new Error('Non-image response');
    const base64 = Buffer.from(res.data, 'binary').toString('base64');
    return { base64, mimetype: contentType };
}

async function tryFal(prompt) {
    if (isOnCooldown('fal')) throw new Error('On cooldown');
    const res = await axios.post(
        'https://fal.run/fal-ai/flux/schnell',
        { prompt, image_size: 'square_hd', num_images: 1 },
        {
            headers: {
                'Authorization': `Key ${process.env.FAL_KEY}`,
                'Content-Type': 'application/json',
            },
            timeout: 30000,
        }
    );
    const imageUrl = res.data?.images?.[0]?.url;
    if (!imageUrl) throw new Error('No image URL returned');
    const imgRes = await axios.get(imageUrl, { responseType: 'arraybuffer', timeout: 10000 });
    const base64 = Buffer.from(imgRes.data, 'binary').toString('base64');
    return { base64, mimetype: imgRes.headers['content-type'] || 'image/png' };
}

async function tryFireworks(prompt) {
    if (isOnCooldown('fireworks')) throw new Error('On cooldown');
    const res = await axios.post(
        'https://api.fireworks.ai/inference/v1/workflows/accounts/fireworks/models/flux-1-schnell-fp8/text_to_image',
        { prompt, width: 1024, height: 1024, steps: 4 },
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
    if (!contentType.startsWith('image/')) throw new Error('Non-image response');
    const base64 = Buffer.from(res.data, 'binary').toString('base64');
    return { base64, mimetype: contentType };
}

async function tryStability(prompt) {
    if (isOnCooldown('stability')) throw new Error('On cooldown');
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
    if (!contentType.startsWith('image/')) throw new Error('Non-image response');
    const base64 = Buffer.from(res.data, 'binary').toString('base64');
    return { base64, mimetype: contentType };
}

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
            setLatestImage({ base64: result.base64, mimetype: result.mimetype, provider: provider.name });
            return {
                success: true,
                base64: result.base64,
                mimetype: result.mimetype,
                provider: provider.name,
            };
        } catch (err) {
            const status = err.response?.status;
            if (status === 429 || status === 402 || status === 403 || status === 500 || status === 503) {
                setCooldown(provider.name);
            }
        }
    }

    return {
        success: false,
        spec: `⚠️ *All Image Servers Temporarily Unavailable*\n\n🎨 *Visual Specification:*\n• *Subject:* ${prompt}\n• *Style:* Photorealistic, high quality\n• *Resolution:* 1024×1024\n\nYou can paste this into any AI image generator to produce the image.`,
    };
}

module.exports = { generateImage, getLatestImage };
