const { DynamicStructuredTool } = require("@langchain/core/tools");
const { z } = require("zod");
const puppeteer = require("puppeteer");
const cheerio = require("cheerio");
const axios = require("axios");
require("dotenv").config();

const eventsTool = new DynamicStructuredTool({
    name: "fetch_london_and_nu_events",
    description: "Fetches upcoming events in London, specifically prioritizing Northeastern University London events and general London events based on the user's query.",
    schema: z.object({
        searchType: z.enum(["nulondon", "london_general"]).describe("Use 'nulondon' for university events, 'london_general' for general city events.")
    }),
    func: async ({ searchType }) => {
        let results = "📅 *Upcoming Events*\n\n";

        if (searchType === "nulondon") {
            let browser;
            try {
                browser = await puppeteer.launch({ headless: "new", args: ['--no-sandbox'] });
                const page = await browser.newPage();

                await page.goto("https://www.nulondon.ac.uk/events/", { waitUntil: 'networkidle2' });
                let html = await page.content();
                let $ = cheerio.load(html);

                let nuEvents = [];
                $('.event, article').each((index, element) => {
                    const title = $(element).find('h2, h3, .title').text().trim();
                    const date = $(element).find('.date, time').text().trim();
                    if (title && nuEvents.length < 3) nuEvents.push(`🎓 *${title}* (${date || "Upcoming"})`);
                });

                await page.goto("https://www.eventbrite.co.uk/o/northeastern-university-london-8290581657", { waitUntil: 'networkidle2' });
                html = await page.content();
                $ = cheerio.load(html);

                let ebEvents = [];
                $('a.eds-event-card-content__action-link, h3, .eds-event-card__formatted-name--is-clamped').each((index, element) => {
                    const title = $(element).text().trim();
                    if (title && ebEvents.length < 3 && title.length > 5) ebEvents.push(`🎟️ *${title}* (via Eventbrite)`);
                });

                results += "*NU London Website Events:*\n" + (nuEvents.length ? nuEvents.join('\n') : "No events listed right now.") + "\n\n";
                results += "*NU Eventbrite Events:*\n" + (ebEvents.length ? [...new Set(ebEvents)].join('\n') : "No Eventbrite events listed right now.");
            } catch (error) {
                results += `Failed to fetch university events: ${error.message}`;
            } finally {
                if (browser) await browser.close();
            }
        } else {
            if (!process.env.TICKETMASTER_API_KEY) {
                return "🎟️ *General London Events:*\nTicketmaster API key is not configured.";
            }
            try {
                const tmRes = await axios.get(`https://app.ticketmaster.com/discovery/v2/events.json?city=London&apikey=${process.env.TICKETMASTER_API_KEY}&size=5`);
                if (tmRes.data?._embedded?.events) {
                    tmRes.data._embedded.events.forEach(e => {
                        results += `🎵 *${e.name}*\n📍 ${e._embedded?.venues?.[0]?.name || 'London'}\n📅 ${e.dates?.start?.localDate || 'TBA'}\n🔗 ${e.url}\n\n`;
                    });
                } else {
                    results += "No upcoming general events found.";
                }
            } catch (error) {
                results += "The Ticketmaster API is currently unreachable.";
            }
        }
        return results;
    }
});

module.exports = { eventsTool };
