/**
 * 🌐 WHATSAPP SCHOLAR SYSTEM V7 — ORCHESTRATOR ROUTER
 * 
 * Message type detection and routing:
 * - Text with !bot → LangGraph Agent
 * - PDF attachment  → Auto-extract + Summarize / ATS Score
 * - Voice note      → Auto-transcribe → Agent
 * - Image           → Auto-analyze with Gemini Vision
 * - Image Generation → 4-provider failover → base64 attachment
 */

const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { initializeAgent } = require('./agent');
const { getLatestImage } = require('./tools/imageGen');
const { extractPdfText, buildPdfSummaryPrompt } = require('./tools/pdfProcessor');
const { scoreCV, formatATSReport } = require('./tools/cvScorer');
const { transcribeVoice } = require('./tools/voiceHandler');
const { analyzeImage } = require('./tools/visionHandler');
const { validateLinksInText } = require('./tools/linkValidator');
const { logger } = require('./utils/logger');
require('dotenv').config();

// ═══════════════════════════════════════════════════════════════════════
// GLOBALS
// ═══════════════════════════════════════════════════════════════════════
let botAgent;
const memory = [];

// Track the last image generation result for the current request
let pendingImageResult = null;

// ═══════════════════════════════════════════════════════════════════════
// WHATSAPP CLIENT INITIALIZATION
// ═══════════════════════════════════════════════════════════════════════
const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu',
            '--disable-dev-shm-usage', '--no-first-run', '--no-zygote']
    },
    webVersionCache: {
        type: 'remote',
        remotePath: 'https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/2.2412.54.html',
    }
});

client.on('qr', (qr) => {
    console.log('Scan the QR code below to log in:');
    qrcode.generate(qr, { small: true });
});

client.on('ready', async () => {
    logger.info('System', 'WhatsApp Client is ready!');
    try {
        botAgent = await initializeAgent();
        logger.info('System', 'V7 Scholar Agent Initialized (9 tools, 7 LLMs, 4 image providers)');
    } catch (err) {
        logger.error('System', 'Agent initialization failed', { error: err.message });
    }
});

// ═══════════════════════════════════════════════════════════════════════
// ORCHESTRATOR ROUTER — Message Type Detection & Routing
// ═══════════════════════════════════════════════════════════════════════
client.on('message_create', async (msg) => {
    try {
        const chat = await msg.getChat();
        if (!chat.isGroup) return;

        // ─── Ping ────────────────────────────────────────────────────
        if (msg.body === '!ping') {
            await msg.reply('pong 🏓');
            return;
        }

        const hasMedia = msg.hasMedia;
        const bodyText = (msg.body || '').trim();
        const isBotCommand = bodyText.startsWith('!bot') || bodyText.includes('@bot');

        // ═════════════════════════════════════════════════════════════
        // TRIGGER RULES:
        // - Voice notes: AUTO (no !bot needed)
        // - Images/PDFs: require !bot or @bot in caption
        // - Text: require !bot or @bot
        // ═════════════════════════════════════════════════════════════
        const isVoiceNote = (msg.type === 'ptt' || msg.type === 'audio');
        const isDocument = (msg.type === 'document');
        const isImage = (msg.type === 'image');

        // Auto-trigger ONLY voice notes; everything else needs !bot/@bot
        const shouldProcess = isBotCommand || isVoiceNote;

        if (!shouldProcess) return;

        logger.info('Router', `Message in ${chat.name}: type=${msg.type}, hasMedia=${hasMedia}, body="${bodyText.substring(0, 30)}"`);

        if (!botAgent) {
            await msg.reply("⏳ My AI brain is still initializing. Try again in a moment.");
            return;
        }

        await chat.sendStateTyping();

        // ═════════════════════════════════════════════════════════════
        // ROUTE 1: VOICE NOTES → Auto-transcribe → Feed to Agent
        // ═════════════════════════════════════════════════════════════
        if (isVoiceNote && hasMedia) {
            logger.info('Router', '🎙️ Voice note detected → transcribing');
            const media = await msg.downloadMedia();
            if (!media) {
                await msg.reply("❌ Couldn't download voice note. Try again.");
                return;
            }

            const audioBuffer = Buffer.from(media.data, 'base64');
            const result = await transcribeVoice(audioBuffer);

            if (!result.success) {
                await msg.reply(result.error);
                return;
            }

            // Send transcript confirmation
            await msg.reply(`🎙️ *Transcript:* "${result.transcript}"\n\n⏳ _Processing..._`);

            // Feed through agent
            memory.push(["user", result.transcript]);
            const recentMemory = memory.slice(-4);
            const response = await botAgent.invoke({ messages: recentMemory });
            const answer = response.messages[response.messages.length - 1].content;
            memory.push(["assistant", answer]);

            // Check if agent triggered image generation
            const imgData = getLatestImage();
            if (imgData && imgData.base64) {
                const mediaObj = new MessageMedia(imgData.mimetype || 'image/jpeg', imgData.base64, 'generated.jpg');
                await msg.reply(mediaObj, undefined, { caption: answer.replace(/__IMAGE_READY__/g, '').trim() || '🎨 Generated!' });
            } else {
                await msg.reply(answer.replace(/__IMAGE_READY__/g, '').trim());
            }
            return;
        }

        // ═════════════════════════════════════════════════════════════
        // ROUTE 2: IMAGE → Auto-analyze with Gemini Vision
        // ═════════════════════════════════════════════════════════════
        if (isImage && hasMedia) {
            logger.info('Router', '👁️ Image detected → analyzing');
            const media = await msg.downloadMedia();
            if (!media) {
                await msg.reply("❌ Couldn't download image. Try again.");
                return;
            }

            const imageBuffer = Buffer.from(media.data, 'base64');
            const userQuestion = bodyText.replace('!bot', '').replace('@bot', '').trim() || undefined;
            const result = await analyzeImage(imageBuffer, media.mimetype, userQuestion);

            if (result.success) {
                await msg.reply(`👁️ *Image Analysis:*\n\n${result.analysis}`);
            } else {
                await msg.reply(result.error);
            }
            return;
        }

        // ═════════════════════════════════════════════════════════════
        // ROUTE 3: PDF / DOCUMENT → Auto-extract + Summarize or ATS
        // ═════════════════════════════════════════════════════════════
        if (isDocument && hasMedia) {
            logger.info('Router', '📄 Document detected → processing');
            const media = await msg.downloadMedia();
            if (!media) {
                await msg.reply("❌ Couldn't download document. Try again.");
                return;
            }

            // Check if it's a PDF
            if (!media.mimetype || !media.mimetype.includes('pdf')) {
                await msg.reply("📄 I received your document but I can only process PDF files currently. Please convert it to PDF and send again.");
                return;
            }

            const pdfBuffer = Buffer.from(media.data, 'base64');
            const extracted = await extractPdfText(pdfBuffer);

            if (!extracted.success) {
                await msg.reply("❌ I couldn't read this PDF. It may be image-based or corrupted. Try a text-based PDF.");
                return;
            }

            await msg.reply(`📄 *PDF Received:* "${extracted.info.title}" (${extracted.numPages} pages)\n⏳ _Analyzing..._`);

            // Check if user wants ATS/CV scoring
            const caption = bodyText.replace('!bot', '').replace('@bot', '').trim();
            const wantsATS = caption && /ats|score|cv|resume|review/i.test(caption);

            if (wantsATS) {
                logger.info('Router', '📊 CV ATS scoring mode');
                const atsResult = scoreCV(extracted.text);
                const report = formatATSReport(atsResult);
                await msg.reply(report);

                // LLM suggestions
                const llmPrompt = `This is a CV/Resume. ATS Score: ${atsResult.score}/100. Missing sections: ${atsResult.sections.missing.join(', ')}. Missing keywords: ${atsResult.keywords.missing.join(', ')}. Provide 3-5 specific improvement suggestions. Be concise.`;
                const response = await botAgent.invoke({ messages: [{ role: "user", content: llmPrompt }] });
                const suggestions = response.messages[response.messages.length - 1].content;
                await msg.reply(`💡 *AI Improvement Suggestions:*\n\n${suggestions}`);
            } else {
                // Standard PDF summary
                logger.info('Router', '📄 PDF summarization mode');
                const summaryPrompt = buildPdfSummaryPrompt(extracted.text, extracted.info, extracted.numPages);
                const response = await botAgent.invoke({ messages: [{ role: "user", content: summaryPrompt }] });
                const summary = response.messages[response.messages.length - 1].content;
                await msg.reply(summary);
            }
            return;
        }

        // ═════════════════════════════════════════════════════════════
        // ROUTE 4: TEXT MESSAGES → LangGraph Agent (requires !bot)
        // ═════════════════════════════════════════════════════════════
        if (!isBotCommand) return; // Safety: text without !bot skipped

        const query = bodyText.replace('!bot', '').replace('@bot', '').trim();

        if (!query) {
            await msg.reply("👋 *NU London Scholar Bot*\n\n📚 Research papers\n📅 Events\n🖼️ Image generation\n📄 PDF summaries (send a PDF!)\n📊 CV ATS scoring (send CV + \"!bot score my cv\")\n🎙️ Voice questions (send voice note)\n👁️ Image analysis (send an image)\n🌍 Scholarships & internships\n⏰ Time & weather");
            return;
        }

        memory.push(["user", query]);
        const recentMemory = memory.slice(-4);
        logger.info('Agent', `Processing: "${query.substring(0, 50)}..."`);

        const response = await botAgent.invoke({ messages: recentMemory });
        const finalMessage = response.messages[response.messages.length - 1];
        let responseText = finalMessage.content;
        memory.push(["assistant", responseText]);

        // ─── Check if the agent triggered image generation ───────
        const imgData = getLatestImage();
        if (imgData && imgData.base64) {
            // Image was generated! Send it as a physical attachment
            try {
                const cleanCaption = responseText.replace(/__IMAGE_READY__/g, '').trim() || '🎨 Here is your generated image!';
                const mediaObj = new MessageMedia(imgData.mimetype || 'image/jpeg', imgData.base64, 'generated.jpg');
                await msg.reply(mediaObj, undefined, { caption: cleanCaption });
                logger.info('Image', `Delivered ${Math.round(imgData.base64.length / 1024)}KB image via ${imgData.provider}`);
            } catch (imgErr) {
                logger.error('Image', 'WhatsApp delivery failed', { error: imgErr.message });
                await msg.reply("I generated the image but couldn't send it through WhatsApp. Please try again!");
            }
        } else {
            // ─── Link Validation on text responses ───────────────
            if (responseText.includes('http')) {
                responseText = await validateLinksInText(responseText);
            }
            // Clean any leftover markers
            responseText = responseText.replace(/__IMAGE_READY__/g, '').trim();
            await msg.reply(responseText);
        }

    } catch (err) {
        logger.error('Router', 'Global error caught', { error: err.message, stack: err.stack?.substring(0, 200) });
        try {
            if (err.status === 429 || (err.message && err.message.includes('429'))) {
                await msg.reply("⚠️ *Rate Limit:* All 7 AI systems are temporarily overloaded. Please wait a minute and try again!");
            } else {
                await msg.reply("🤖 Processing heavy load. Please try again in a moment!");
            }
        } catch (replyErr) {
            logger.error('Router', 'Failed to send error message', { error: replyErr.message });
        }
    } finally {
        try {
            const chat = await msg.getChat();
            await chat.clearState();
        } catch (e) { }
    }
});

// ═══════════════════════════════════════════════════════════════════════
// START
// ═══════════════════════════════════════════════════════════════════════
client.initialize();
logger.info('System', 'V7 Scholar System starting...');
