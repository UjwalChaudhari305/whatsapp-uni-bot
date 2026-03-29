# WhatsApp Scholar Bot

A production-grade, multi-agent WhatsApp assistant built for Northeastern University London's Computing Society. The system operates as an intelligent academic companion — handling research queries, document analysis, voice transcription, image understanding, and real-time information retrieval through a resilient, failover-driven architecture.

---

## Architecture

```
                          +-------------------+
                          |   WhatsApp Client  |
                          +--------+----------+
                                   |
                          +--------v----------+
                          |  Orchestrator      |
                          |  Router (index.js) |
                          +--+--+--+--+-------+
                             |  |  |  |
              +--------------+  |  |  +--------------+
              |                 |  |                  |
      +-------v------+  +------v------+  +-----------v---------+
      | Text Handler  |  | PDF / CV    |  | Voice Transcription |
      | (LangGraph    |  | Processor   |  | (Whisper / Gemini)  |
      |  Agent + 9    |  | + ATS Score |  +---------------------+
      |  Tools)       |  +-------------+
      +-------+------+                     +-----------+---------+
              |                            | Image Understanding |
      +-------v------+                    | (3-Provider Vision) |
      | 7-Layer LLM   |                    +---------------------+
      | Fallback Chain |
      +----------------+
```

---

## Core Capabilities

| Module                  | Description                                                                 |
|-------------------------|-----------------------------------------------------------------------------|
| **LLM Failover**        | 7-layer chain: Groq, Gemini, OpenRouter, Cohere, Cerebras, Mistral, Together |
| **Image Generation**    | 4-provider failover: HuggingFace, fal.ai, Fireworks AI, Stability AI        |
| **Research Engine**     | 3-source academic search: Semantic Scholar, OpenAlex, arXiv                 |
| **PDF Summarization**   | Text extraction via pdf-parse with LLM-powered structured summaries         |
| **CV ATS Scoring**      | Algorithmic resume analysis: section detection, keyword matching, formatting |
| **Voice Transcription** | Groq Whisper with Gemini audio fallback                                      |
| **Image Analysis**      | Gemini Vision, OpenRouter Vision, Groq Vision (triple fallback)             |
| **Link Validation**     | Pre-response URL health checking with dead link replacement                  |
| **Opportunity Scanner** | Curated scholarships, internships, and competitions database + live search   |

---

## Tech Stack

**Runtime** — Node.js 20  
**Agent Framework** — LangGraph (ReAct pattern)  
**WhatsApp Client** — whatsapp-web.js with Puppeteer  
**LLM Orchestration** — LangChain with multi-provider fallback binding  
**PDF Processing** — pdf-parse  
**Voice** — Groq Whisper API  
**Vision** — Google Gemini Vision API  
**Search** — DuckDuckGo, Semantic Scholar, OpenAlex, arXiv  
**Events** — Puppeteer scraping + Ticketmaster API  

---

## Project Structure

```
whatsapp-uni-bot/
    index.js                 Orchestrator router — message type detection & routing
    agent.js                 9-tool LangGraph agent with 7-layer LLM fallback
    tools/
        imageGen.js          4-provider image generation with cooldown management
        pdfProcessor.js      PDF text extraction and summary prompt builder
        cvScorer.js          ATS compatibility scoring engine
        voiceHandler.js      Voice note transcription (Whisper + Gemini)
        visionHandler.js     Image understanding (3-provider vision chain)
        linkValidator.js     URL health checker with batch validation
        opportunities.js     Scholarship and internship scanner
        scraper.js           Event scraper (NU London + Ticketmaster)
    utils/
        logger.js            Structured JSON logger with daily file rotation
```

---

## Getting Started

```bash
git clone https://github.com/UjwalChaudhari305/whatsapp-uni-bot.git
cd whatsapp-uni-bot
npm install --legacy-peer-deps
cp .env.example .env
```

Fill in API keys in `.env`, then:

```bash
node index.js
```

Scan the QR code with WhatsApp (Linked Devices) and the bot will begin listening in group chats.

---

## Commands

```
!bot <question>              General query — routes through the LLM agent
!bot + [image attachment]    Analyze an image using vision models
!bot + [PDF attachment]      Summarize a PDF document
!bot score my cv + [PDF]     Run ATS compatibility analysis on a resume
!bot generate <description>  Generate an image from text
!bot scholarships            Search scholarships and internships
!bot events                  Fetch upcoming London / university events
[voice note]                 Auto-transcribed and processed (no command needed)
```

---

## Failover Design

Every external dependency has at least one fallback. The system is designed to degrade gracefully — if a primary provider is rate-limited or down, the next provider in the chain activates automatically. Failed providers are placed on a 15-minute cooldown to prevent repeated failures.

```
LLM:    Groq --> Gemini --> OpenRouter --> Cohere --> Cerebras --> Mistral --> Together
Image:  HuggingFace --> fal.ai --> Fireworks AI --> Stability AI
Vision: Gemini Vision --> OpenRouter Vision --> Groq Vision
Voice:  Groq Whisper --> Gemini Audio
Search: Semantic Scholar --> OpenAlex --> arXiv --> DuckDuckGo
```

---

## Environment Variables

See `.env.example` for the full list. The system requires API keys for LLM providers, image generation services, and optional event APIs. All keys are loaded from `.env` at runtime and are never logged or included in responses.

---

## License

MIT — Ujwal Sanjiv Chaudhari
