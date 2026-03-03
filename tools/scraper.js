const { DynamicStructuredTool } = require("@langchain/core/tools");
const { z } = require("zod");
const puppeteer = require("puppeteer");
const cheerio = require("cheerio");
const axios = require("axios");
require("dotenv").config();

/**
 * Tool 5: Comprehensive London Events Fetcher
 * Scrapes generic tickets, NU London Events, and Eventbrite.
 */
const eventsTool = new DynamicStructuredTool({
    name: "fetch_london_and_nu_events",
    description: "Fetches upcoming events in London, specifically prioritizing Northeastern University London events and general London events based on the user's query.",
    schema: z.object({
        searchType: z.enum(["nulondon", "london_general"]).describe("Use 'nulondon' if the user asks for university events. Use 'london_general' if they ask for general city events.")
    }),
    func: async ({ searchType }) => {
        let results = "📅 *Upcoming Events*\n\n";

        if (searchType === "nulondon") {
            let browser;
            try {
                console.log("Starting Puppeteer to fetch NU London events...");
                browser = await puppeteer.launch({ headless: "new", args: ['--no-sandbox'] });
                const page = await browser.newPage();

                // 1. Scrape standard NU London Events page
                await page.goto("https://www.nulondon.ac.uk/events/", { waitUntil: 'networkidle2' });
                let html = await page.content();
                let $ = cheerio.load(html);

                let nuEvents = [];
                $('.event, article').each((index, element) => {
                    const title = $(element).find('h2, h3, .title').text().trim();
                    const date = $(element).find('.date, time').text().trim();
                    if (title && nuEvents.length < 3) {
                        nuEvents.push(`🎓 *${title}* (${date || "Upcoming"})`);
                    }
                });

                // 2. Scrape NU London Eventbrite page
                await page.goto("https://www.eventbrite.co.uk/o/northeastern-university-london-8290581657", { waitUntil: 'networkidle2' });
                html = await page.content();
                $ = cheerio.load(html);

                let ebEvents = [];
                $('a.eds-event-card-content__action-link, h3, .eds-event-card__formatted-name--is-clamped').each((index, element) => {
                    const title = $(element).text().trim();
                    if (title && ebEvents.length < 3 && title.length > 5) {
                        ebEvents.push(`🎟️ *${title}* (via Eventbrite)`);
                    }
                });

                // Deduplicate and combine
                results += "*NU London Website Events:*\n" + (nuEvents.length ? nuEvents.join('\n') : "No events listed right now.") + "\n\n";
                results += "*NU Eventbrite Events:*\n" + (ebEvents.length ? [...new Set(ebEvents)].join('\n') : "No Eventbrite events listed right now.");

            } catch (error) {
                console.error("Scraping error:", error);
                results += `Failed to fetch university events directly: ${error.message}`;
            } finally {
                if (browser) await browser.close();
            }
        } else {
            // General London Events (Ticketmaster)
            if (!process.env.TICKETMASTER_API_KEY) {
                return "🎟️ *General London Events:*\nSorry, the Ticketmaster API key is not configured yet! I cannot fetch public London events.";
            }

            try {
                const tmRes = await axios.get(`https://app.ticketmaster.com/discovery/v2/events.json?city=London&apikey=${process.env.TICKETMASTER_API_KEY}&size=5`);
                if (tmRes.data && tmRes.data._embedded && tmRes.data._embedded.events) {
                    tmRes.data._embedded.events.forEach(e => {
                        results += `🎵 *${e.name}*\n📍 ${e._embedded?.venues?.[0]?.name || 'London'}\n📅 ${e.dates?.start?.localDate || 'TBA'}\n🔗 ${e.url}\n\n`;
                    });
                } else {
                    results += "No upcoming general events found on Ticketmaster right now.";
                }
            } catch (error) {
                console.error("Ticketmaster API Error:", error.message);
                results += "The Ticketmaster API is currently unreachable.";
            }
        }

        return results;
    }
});

module.exports = {
    eventsTool
};
