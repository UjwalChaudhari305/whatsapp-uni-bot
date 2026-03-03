/**
 * 🌍 GLOBAL OPPORTUNITY SCANNER
 * 
 * Fetches scholarships, internships, and competitions for UK + global students.
 * Sources: DuckDuckGo search + curated database.
 */

const { DuckDuckGoSearch } = require("@langchain/community/tools/duckduckgo_search");

// Curated high-value opportunity sources for CS/AI/Tech students
const CURATED_SOURCES = [
    {
        category: '🎓 Scholarships',
        items: [
            { name: 'Chevening Scholarships (UK Gov)', url: 'chevening.org', description: 'Fully funded UK masters for international students' },
            { name: 'Commonwealth Scholarships', url: 'cscuk.fcdo.gov.uk', description: 'UK masters/PhD for Commonwealth citizens' },
            { name: 'Gates Cambridge Scholarship', url: 'gatescambridge.org', description: 'Full PhD/Masters funding at Cambridge' },
            { name: 'Rhodes Scholarship (Oxford)', url: 'rhodeshouse.ox.ac.uk', description: 'Postgraduate study at Oxford' },
            { name: 'Google PhD Fellowship', url: 'research.google/outreach/phd-fellowship', description: 'CS/AI PhD funding' },
        ]
    },
    {
        category: '💼 Internships (Tech)',
        items: [
            { name: 'Google STEP/SWE Internship', url: 'careers.google.com', description: 'Software engineering internships worldwide' },
            { name: 'Meta University Program', url: 'metacareers.com', description: 'Early career tech internships' },
            { name: 'Microsoft Explore', url: 'careers.microsoft.com', description: 'First/second year student program' },
            { name: 'Amazon Future Engineer', url: 'amazonfutureengineer.com', description: 'CS internships for underrepresented groups' },
            { name: 'DeepMind Internships', url: 'deepmind.google/careers', description: 'AI research internships in London' },
        ]
    },
    {
        category: '🏆 Competitions',
        items: [
            { name: 'Google Summer of Code', url: 'summerofcode.withgoogle.com', description: 'Open source coding program' },
            { name: 'MLH Hackathons', url: 'mlh.io', description: 'Global student hackathon league' },
            { name: 'Kaggle Competitions', url: 'kaggle.com/competitions', description: 'Data science & ML competitions' },
            { name: 'ICPC', url: 'icpc.global', description: 'International programming contest' },
            { name: 'HackTheBox', url: 'hackthebox.com', description: 'Cybersecurity challenges & CTFs' },
        ]
    }
];

/**
 * Search for opportunities matching a query
 * @param {string} query - What the user is looking for
 * @param {string} type - 'scholarships', 'internships', 'competitions', or 'all'
 * @returns {string} Formatted opportunity list
 */
async function searchOpportunities(query, type = 'all') {
    let result = '🌍 *Global Opportunities*\n\n';

    // First: return curated database matches
    const filtered = type === 'all'
        ? CURATED_SOURCES
        : CURATED_SOURCES.filter(c =>
            c.category.toLowerCase().includes(type.toLowerCase())
        );

    filtered.forEach(category => {
        result += `${category.category}\n`;
        category.items.forEach(item => {
            result += `• *${item.name}*\n  ${item.description}\n\n`;
        });
    });

    // Second: live web search for current deadlines
    try {
        const ddg = new DuckDuckGoSearch({ maxResults: 3 });
        const searchPromise = ddg.invoke(`${query} ${type} deadline 2025 2026 student UK`);
        const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error("DDG Timeout")), 5000)
        );
        const webResults = await Promise.race([searchPromise, timeoutPromise]);
        result += `\n📰 *Latest from the Web:*\n${webResults}`;
    } catch (err) {
        result += '\n_Web search for latest deadlines is temporarily unavailable._';
    }

    return result;
}

module.exports = { searchOpportunities };
