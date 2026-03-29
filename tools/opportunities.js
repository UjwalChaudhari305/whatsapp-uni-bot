const { DuckDuckGoSearch } = require("@langchain/community/tools/duckduckgo_search");

const CURATED_SOURCES = [
    {
        category: '🎓 Scholarships',
        items: [
            { name: 'Chevening Scholarships (UK Gov)', description: 'Fully funded UK masters for international students' },
            { name: 'Commonwealth Scholarships', description: 'UK masters/PhD for Commonwealth citizens' },
            { name: 'Gates Cambridge Scholarship', description: 'Full PhD/Masters funding at Cambridge' },
            { name: 'Rhodes Scholarship (Oxford)', description: 'Postgraduate study at Oxford' },
            { name: 'Google PhD Fellowship', description: 'CS/AI PhD funding' },
        ]
    },
    {
        category: '💼 Internships (Tech)',
        items: [
            { name: 'Google STEP/SWE Internship', description: 'Software engineering internships worldwide' },
            { name: 'Meta University Program', description: 'Early career tech internships' },
            { name: 'Microsoft Explore', description: 'First/second year student program' },
            { name: 'Amazon Future Engineer', description: 'CS internships for underrepresented groups' },
            { name: 'DeepMind Internships', description: 'AI research internships in London' },
        ]
    },
    {
        category: '🏆 Competitions',
        items: [
            { name: 'Google Summer of Code', description: 'Open source coding program' },
            { name: 'MLH Hackathons', description: 'Global student hackathon league' },
            { name: 'Kaggle Competitions', description: 'Data science & ML competitions' },
            { name: 'ICPC', description: 'International programming contest' },
            { name: 'HackTheBox', description: 'Cybersecurity challenges & CTFs' },
        ]
    }
];

async function searchOpportunities(query, type = 'all') {
    let result = '🌍 *Global Opportunities*\n\n';
    const filtered = type === 'all' ? CURATED_SOURCES : CURATED_SOURCES.filter(c => c.category.toLowerCase().includes(type.toLowerCase()));
    filtered.forEach(category => {
        result += `${category.category}\n`;
        category.items.forEach(item => { result += `• *${item.name}*\n  ${item.description}\n\n`; });
    });
    try {
        const ddg = new DuckDuckGoSearch({ maxResults: 3 });
        const webResults = await Promise.race([ddg.invoke(`${query} ${type} deadline 2025 2026 student UK`), new Promise((_, r) => setTimeout(() => r(new Error("Timeout")), 5000))]);
        result += `\n📰 *Latest from the Web:*\n${webResults}`;
    } catch (err) {
        result += '\n_Web search for latest deadlines is temporarily unavailable._';
    }
    return result;
}

module.exports = { searchOpportunities };
