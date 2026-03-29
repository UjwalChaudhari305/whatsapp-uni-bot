# WhatsApp Scholar Bot

Multi-agent WhatsApp academic assistant built for Northeastern University London.

## Features

- 9 integrated tools (research, events, image gen, weather, time, opportunities, etc.)
- 7-layer LLM failover chain
- 4-provider image generation with automatic failover
- PDF summarization and CV ATS scoring
- Voice note transcription
- Image understanding and analysis
- Link validation on all responses
- Structured logging with daily rotation

## Setup

```bash
npm install --legacy-peer-deps
cp .env.example .env
# Fill in your API keys
node index.js
```

## Usage

| Command | Description |
|---------|-------------|
| `!bot <question>` | Ask anything |
| `!bot` + image | Analyze an image |
| `!bot` + PDF | Summarize a document |
| `!bot score my cv` + PDF | ATS score a resume |
| Voice note | Auto-transcribe & respond |
| `!bot generate <description>` | Generate an image |
| `!bot scholarships` | Search opportunities |

## License

MIT © Ujwal Sanjiv Chaudhari
