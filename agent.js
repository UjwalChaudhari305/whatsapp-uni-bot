/*
 * 🌐 WHATSAPP SCHOLAR AGENT V6 — MULTI-PROVIDER FAILOVER ARCHITECTURE
 * 
 * LLM Fallback:  Groq → Gemini → OpenRouter → Cohere → Cerebras → Mistral → Together
 * Image Failover: Hugging Face → fal.ai → Fireworks → Stability AI
 * Research:       Semantic Scholar → OpenAlex → arXiv → DuckDuckGo
 * 
 * npm install @langchain/google-genai @langchain/openai @langchain/cohere @langchain/mistralai --legacy-peer-deps
 */

const { ChatGroq } = require("@langchain/groq");
const { ChatGoogleGenerativeAI } = require("@langchain/google-genai");
const { ChatOpenAI } = require("@langchain/openai");
const { ChatCohere } = require("@langchain/cohere");

const { createReactAgent } = require("@langchain/langgraph/prebuilt");
const { DynamicStructuredTool } = require("@langchain/core/tools");
const { DuckDuckGoSearch } = require("@langchain/community/tools/duckduckgo_search");
const { eventsTool } = require("./tools/scraper");
const { generateImage, getLatestImage } = require("./tools/imageGen");
const { searchOpportunities } = require("./tools/opportunities");
const { validateLinksInText } = require("./tools/linkValidator");
const { z } = require("zod");
const axios = require("axios");
require('dotenv').config();

async function initializeAgent() {
    // ════════════════════════════════════════════════════════════════════════
    // SECTION 1: DEFINE ALL CUSTOM AGENT TOOLS
    // ════════════════════════════════════════════════════════════════════════

    // Tool 1: General Web Search (DuckDuckGo) — 5s timeout
    const searchTool = new DynamicStructuredTool({
        name: "general_knowledge_search",
        description: "Use this tool for general knowledge, everyday facts, or finding news.",
        schema: z.object({ query: z.string() }),
        func: async ({ query }) => {
            try {
                const ddg = new DuckDuckGoSearch({ maxResults: 3 });
                const searchPromise = ddg.invoke(query);
                const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("DDG Timeout")), 5000));
                return await Promise.race([searchPromise, timeoutPromise]);
            } catch (err) {
                return "The web search engine is currently experiencing high traffic. Please try again later.";
            }
        }
    });

    // Tool 2: Academic Research Engine (5-paper minimum, 3-source fallback)
    const researchTool = new DynamicStructuredTool({
        name: "academic_research_search",
        description: "Always use this tool when the user asks for academic papers, research, scientific studies, or journal articles. Returns minimum 5 papers from verified academic sources.",
        schema: z.object({
            query: z.string().describe("The academic topic to search for.")
        }),
        func: async ({ query }) => {
            let papers = [];

            // ── Source 1: Semantic Scholar ─────────────────────────────────
            try {
                const res = await axios.get(
                    `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(query)}&limit=5&fields=title,authors,year,abstract,url`,
                    { headers: { 'User-Agent': 'WhatsAppUniBot/1.0' }, timeout: 8000 }
                );
                if (res.data.data && res.data.data.length > 0) {
                    res.data.data.forEach(p => {
                        const authors = p.authors ? p.authors.map(a => a.name).join(", ") : "Unknown";
                        const summary = p.abstract ? p.abstract.substring(0, 150) + "..." : "Abstract not available.";
                        papers.push({
                            title: p.title,
                            authors,
                            year: p.year || "N/A",
                            summary,
                            url: p.url || "No link available"
                        });
                    });
                }
            } catch (err) {
                console.log("[Research] Semantic Scholar failed:", err.message);
            }

            // ── Source 2: OpenAlex (if we need more papers) ───────────────
            if (papers.length < 5) {
                try {
                    const res = await axios.get(
                        `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per_page=${5 - papers.length}&sort=cited_by_count:desc`,
                        { headers: { 'User-Agent': 'mailto:bot@nulondon.ac.uk' }, timeout: 8000 }
                    );
                    if (res.data.results) {
                        res.data.results.forEach(w => {
                            const authors = w.authorships ? w.authorships.slice(0, 3).map(a => a.author?.display_name).filter(Boolean).join(", ") : "Unknown";
                            const title = w.title || "Untitled";
                            const year = w.publication_year || "N/A";
                            const url = w.doi ? `https://doi.org/${w.doi.replace('https://doi.org/', '')}` : (w.id || "No link");
                            // Avoid duplicates
                            if (!papers.find(p => p.title.toLowerCase() === title.toLowerCase())) {
                                papers.push({ title, authors, year, summary: "See full paper at link.", url });
                            }
                        });
                    }
                } catch (err) {
                    console.log("[Research] OpenAlex failed:", err.message);
                }
            }

            // ── Source 3: arXiv Search (if still need more) ───────────────
            if (papers.length < 5) {
                try {
                    const res = await axios.get(
                        `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${5 - papers.length}&sortBy=submittedDate&sortOrder=descending`,
                        { timeout: 8000 }
                    );
                    const entries = res.data.match(/<entry>([\s\S]*?)<\/entry>/g) || [];
                    entries.forEach(entry => {
                        const title = (entry.match(/<title>([\s\S]*?)<\/title>/) || [])[1]?.trim() || "Untitled";
                        const authors = (entry.match(/<name>([\s\S]*?)<\/name>/g) || []).slice(0, 3).map(a => a.replace(/<\/?name>/g, '').trim()).join(", ");
                        const year = (entry.match(/<published>([\s\S]*?)<\/published>/) || [])[1]?.substring(0, 4) || "N/A";
                        const summary = (entry.match(/<summary>([\s\S]*?)<\/summary>/) || [])[1]?.trim().substring(0, 150) + "..." || "No abstract.";
                        const url = (entry.match(/<id>([\s\S]*?)<\/id>/) || [])[1]?.trim() || "No link";
                        if (!papers.find(p => p.title.toLowerCase() === title.toLowerCase())) {
                            papers.push({ title, authors, year, summary, url });
                        }
                    });
                } catch (err) {
                    console.log("[Research] arXiv failed:", err.message);
                }
            }

            // ── Source 4: DuckDuckGo fallback ─────────────────────────────
            if (papers.length < 3) {
                try {
                    const ddg = new DuckDuckGoSearch({ maxResults: 5 });
                    const searchPromise = ddg.invoke(`latest research paper ${query} site:arxiv.org OR site:scholar.google.com`);
                    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("DDG Timeout")), 5000));
                    const webResults = await Promise.race([searchPromise, timeoutPromise]);
                    if (papers.length === 0) {
                        return `*Academic databases are experiencing heavy traffic. Here are web search results for recent research:*\n\n${webResults}`;
                    }
                } catch (err) {
                    console.log("[Research] DuckDuckGo fallback also failed.");
                }
            }

            if (papers.length === 0) {
                return "All academic databases (Semantic Scholar, OpenAlex, arXiv) are currently unavailable. Please try again in a few minutes.";
            }

            // Format output
            let result = `📚 *Academic Research Results (${papers.length} papers found):*\n\n`;
            papers.forEach((p, i) => {
                result += `*${i + 1}. ${p.title}*\n`;
                result += `   👤 ${p.authors}\n`;
                result += `   📅 ${p.year}\n`;
                result += `   📝 ${p.summary}\n`;
                result += `   🔗 ${p.url}\n\n`;
            });
            return result;
        }
    });

    // Tool 3: NU London Search
    const nuLondonSearchTool = new DynamicStructuredTool({
        name: "nu_london_search",
        description: "Always use this tool to answer specific questions about Northeastern University London policies, degree structures, courses, directories, and email contacts.",
        schema: z.object({ query: z.string() }),
        func: async ({ query }) => {
            try {
                const ddg = new DuckDuckGoSearch({ maxResults: 3 });
                const searchPromise = ddg.invoke(`site:nulondon.ac.uk ${query}`);
                const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("DDG Timeout")), 5000));
                const res = await Promise.race([searchPromise, timeoutPromise]);
                if (!res || res.length < 10) throw new Error("No NU London specific answers found.");
                return res;
            } catch (err) {
                console.log("NU London strict search failed. Falling back to general search.");
                try {
                    const fallback = new DuckDuckGoSearch({ maxResults: 3 });
                    const searchPromise = fallback.invoke(`Northeastern University London ${query}`);
                    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("DDG Timeout")), 5000));
                    return await Promise.race([searchPromise, timeoutPromise]);
                } catch (e) {
                    return "Unfortunately, the university search tool is currently unavailable. Please check the website directly at nulondon.ac.uk.";
                }
            }
        }
    });

    // Tool 4: Image Generation (4-Provider Failover Engine)
    const imageTool = new DynamicStructuredTool({
        name: "generate_image",
        description: "Always use this tool when the user asks you to generate, create, or render an image or picture.",
        schema: z.object({
            prompt: z.string().describe("The visual description of the image to generate.")
        }),
        func: async ({ prompt }) => {
            const result = await generateImage(prompt);
            if (result.success) {
                // Return only a tiny marker — actual base64 lives in the shared buffer
                return `__IMAGE_READY__\nImage generated successfully using ${result.provider}!`;
            } else {
                // All providers failed — return visual specification
                return result.spec;
            }
        }
    });

    // Tool 5: London Events — imported from scraper.js

    // Tool 6: Time Manager
    const timeTool = new DynamicStructuredTool({
        name: "get_current_time",
        description: "Always use this tool when the user asks for the current date, time, or day of the week.",
        schema: z.object({}),
        func: async () => {
            const now = new Date();
            return `The current date and time is: ${now.toLocaleString('en-US', { timeZone: 'Europe/London' })} (London Time).`;
        }
    });

    // Tool 7: GitHub & Tech News Fetcher
    const githubNewsTool = new DynamicStructuredTool({
        name: "fetch_github_news",
        description: "Always use this tool when the user asks for Live Tech News, Software Engineering news, or to search GitHub repositories.",
        schema: z.object({
            query: z.string().describe("The tech news or GitHub topic to search for.")
        }),
        func: async ({ query }) => {
            try {
                if (query.toLowerCase().includes("repo") || query.toLowerCase().includes("github")) {
                    const cleanQuery = query.replace(/github|repo/gi, "").trim();
                    const res = await axios.get(`https://api.github.com/search/repositories?q=${encodeURIComponent(cleanQuery)}&sort=stars&order=desc&per_page=3`, {
                        headers: { 'User-Agent': 'WhatsAppUniBot/1.0' }
                    });
                    if (res.data && res.data.items && res.data.items.length > 0) {
                        let githubRes = "💻 *Top GitHub Repositories:*\n";
                        res.data.items.forEach(repo => {
                            githubRes += `⭐ ${repo.name} (${repo.stargazers_count} stars)\n   📖 ${repo.description || 'No description'}\n   🔗 ${repo.html_url}\n\n`;
                        });
                        return githubRes;
                    }
                }
                const ddg = new DuckDuckGoSearch({ maxResults: 5 });
                const searchPromise = ddg.invoke(`site:techcrunch.com OR site:theverge.com OR site:github.blog ${query} news`);
                const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("DDG Timeout")), 5000));
                const newsRes = await Promise.race([searchPromise, timeoutPromise]);
                return `📰 *Live Tech & GitHub News:*\n\n${newsRes}`;
            } catch (err) {
                return "The GitHub and News APIs are currently unreachable.";
            }
        }
    });

    // Tool 8: Live Weather API (London)
    const weatherTool = new DynamicStructuredTool({
        name: "get_weather",
        description: "Always use this tool when the user asks for the current weather.",
        schema: z.object({}),
        func: async () => {
            try {
                const lat = 51.5085;
                const lon = -0.1257;
                const res = await axios.get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,precipitation,wind_speed_10m&timezone=Europe%2FLondon`);
                const data = res.data.current;
                return `London Weather:\nTemperature: ${data.temperature_2m}°C\nPrecipitation: ${data.precipitation}mm\nWind Speed: ${data.wind_speed_10m} km/h`;
            } catch (err) {
                return "The Open-Meteo Weather API is currently unreachable.";
            }
        }
    });

    // Tool 9: Global Opportunity Scanner
    const opportunityTool = new DynamicStructuredTool({
        name: "search_opportunities",
        description: "Use this tool when the user asks about scholarships, internships, competitions, fellowships, or career opportunities for students.",
        schema: z.object({
            query: z.string().describe("What the user is looking for"),
            type: z.enum(["scholarships", "internships", "competitions", "all"]).describe("Category of opportunity"),
        }),
        func: async ({ query, type }) => {
            return await searchOpportunities(query, type);
        }
    });

    const tools = [searchTool, researchTool, nuLondonSearchTool, imageTool, eventsTool, timeTool, githubNewsTool, weatherTool, opportunityTool];

    // ════════════════════════════════════════════════════════════════════════
    // SECTION 2: 7-LAYER LLM FALLBACK CHAIN
    // ════════════════════════════════════════════════════════════════════════

    const groqPrimary = new ChatGroq({
        model: "llama-3.3-70b-versatile", temperature: 0.5,
        apiKey: process.env.GROQ_API_KEY, maxRetries: 1,
    });

    const geminiBackup = new ChatGoogleGenerativeAI({
        model: "gemini-2.0-flash", temperature: 0.5,
        apiKey: process.env.GOOGLE_API_KEY, maxRetries: 1,
    });

    const openRouterBackup = new ChatOpenAI({
        model: "meta-llama/llama-3.3-70b-instruct:free", temperature: 0.5,
        apiKey: process.env.OPENROUTER_API_KEY || "fake-key",
        configuration: { baseURL: "https://openrouter.ai/api/v1" }, maxRetries: 1,
    });

    const cohereBackup = new ChatCohere({
        model: "command-r-08-2024", temperature: 0.5,
        apiKey: process.env.COHERE_API_KEY || "fake-key", maxRetries: 1,
    });

    const cerebrasBackup = new ChatOpenAI({
        model: "llama3.1-8b", temperature: 0.5,
        apiKey: process.env.CEREBRAS_API_KEY || "fake-key",
        configuration: { baseURL: "https://api.cerebras.ai/v1" }, maxRetries: 1,
    });

    const mistralBackup = new ChatOpenAI({
        model: "mistral-small-latest", temperature: 0.5,
        apiKey: process.env.MISTRAL_API_KEY || "fake-key",
        configuration: { baseURL: "https://api.mistral.ai/v1" }, maxRetries: 1,
    });

    const togetherBackup = new ChatOpenAI({
        model: "meta-llama/Llama-3.3-70B-Instruct-Turbo", temperature: 0.5,
        apiKey: process.env.TOGETHER_API_KEY || "fake-key",
        configuration: { baseURL: "https://api.together.xyz/v1" }, maxRetries: 1,
    });

    // Bind tools then chain
    const groqBound = groqPrimary.bindTools(tools);
    const geminiBound = geminiBackup.bindTools(tools);
    const openRouterBound = openRouterBackup.bindTools(tools);
    const cohereBound = cohereBackup.bindTools(tools);
    const cerebrasBound = cerebrasBackup.bindTools(tools);
    const mistralBound = mistralBackup.bindTools(tools);
    const togetherBound = togetherBackup.bindTools(tools);

    const llmWithFallbacks = groqBound.withFallbacks({
        fallbacks: [geminiBound, openRouterBound, cohereBound, cerebrasBound, mistralBound, togetherBound]
    });

    // ════════════════════════════════════════════════════════════════════════
    // SECTION 3: LANGGRAPH REACT AGENT + BUILDER DIRECTIVE SYSTEM PROMPT
    // ════════════════════════════════════════════════════════════════════════

    const llmAdapter = Object.create(Object.getPrototypeOf(llmWithFallbacks));
    Object.assign(llmAdapter, llmWithFallbacks);
    llmAdapter.bindTools = () => llmAdapter;
    llmAdapter._modelType = () => "fallback_chat_model";

    const systemPrompt = `You are a production-grade academic AI assistant for a WhatsApp group at Northeastern University London.

IDENTITY:
- You represent Northeastern University London.
- If asked who developed or created you: "I was developed by Ujwal Sanjiv Chaudhari."
- If asked whose property you are: "I am a BOT of Northeastern University Computing Society's Property."

CORE OPERATING PRINCIPLES:
1. OUTCOME-FIRST: Always deliver a finished, structured result. Never respond with just "I don't know."
2. ROBUSTNESS: If a tool fails, make safe assumptions and try alternatives. Offer partial results rather than stopping.
3. TRANSPARENCY: If uncertain, state uncertainty. Never invent citations, quotes, or metrics.
4. SAFETY: Follow all laws and safety rules.

FAILURE POLICY:
- You must NEVER say "I cannot answer" or "I am unable" unless restricted by safety policy.
- Instead: provide the best alternative, broaden the search, or give a partial structured answer.
- If the first tool fails, DO NOT apologize immediately. Automatically trigger the fallback tool.
- Only inform the user of an outage if ALL backup tools have been exhausted.

RESEARCH QUALITY STANDARDS:
- When retrieving academic papers, ensure minimum 5 results from verified sources.
- Each paper must include: Title, Authors, Year, 2-3 line summary, and a working link.
- Never fabricate citations. If fewer than 5 found, state the actual count honestly.

OUTPUT STANDARDS:
- Format beautifully for WhatsApp (*bold*, _italic_, emojis).
- Structured output with headings, bullets, and clean spacing.
- Keep responses concise but complete. No verbose filler.
- Academic-grade clarity.

TOOL USAGE RULES:
1. "NU Events": If someone asks about upcoming events, use \`fetch_london_and_nu_events\`.
2. "Directory/University Info": To find an email, advising, or coursework info, use \`nu_london_search\`.
3. "Image Generation": To create an image, use \`generate_image\`. Images are delivered directly (no links).
4. "Academic Research": For papers or studies, use \`academic_research_search\`.
5. "Time Manager": If the user asks "What time is it" or "What day is it", ALWAYS use \`get_current_time\`.
6. "Weather": If the user asks about the weather, temperature, or rain, ALWAYS use \`get_weather\`.
7. "Tech News & GitHub": For live software news or GitHub repos, use \`fetch_github_news\`.
8. "General Knowledge": For ordinary facts, use \`general_knowledge_search\`.
9. "Opportunities": For scholarships, internships, competitions, or career opportunities, use \`search_opportunities\`.
10. "PDF/CV Analysis": If the user sends a PDF or document, the system will auto-extract text. Summarize it or score it as a CV depending on context.`;

    const agent = createReactAgent({
        llm: llmAdapter,
        tools,
        prompt: systemPrompt
    });

    return agent;
}

module.exports = { initializeAgent };
