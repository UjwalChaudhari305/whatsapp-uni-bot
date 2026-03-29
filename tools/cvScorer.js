const REQUIRED_SECTIONS = [
    { name: 'Contact Information', patterns: ['email', 'phone', 'address', 'linkedin', '@', 'tel'] },
    { name: 'Professional Summary', patterns: ['summary', 'objective', 'profile', 'about me', 'personal statement'] },
    { name: 'Work Experience', patterns: ['experience', 'employment', 'work history', 'professional experience', 'career'] },
    { name: 'Education', patterns: ['education', 'academic', 'university', 'degree', 'bachelor', 'master', 'qualification'] },
    { name: 'Skills', patterns: ['skills', 'technical skills', 'core competencies', 'proficiencies', 'technologies'] },
];

const BONUS_SECTIONS = [
    { name: 'Certifications', patterns: ['certification', 'certificate', 'certified', 'accreditation'] },
    { name: 'Projects', patterns: ['project', 'portfolio', 'personal project'] },
    { name: 'Publications', patterns: ['publication', 'paper', 'journal', 'conference'] },
    { name: 'Awards', patterns: ['award', 'honor', 'achievement', 'recognition'] },
];

const ATS_KEYWORDS = [
    'developed', 'implemented', 'managed', 'designed', 'led', 'created', 'improved',
    'analyzed', 'built', 'launched', 'optimized', 'collaborated', 'delivered',
    'increased', 'reduced', 'achieved', 'coordinated', 'mentored', 'automated',
    'revenue', 'growth', 'efficiency', 'performance', 'budget', 'team',
    'python', 'javascript', 'react', 'node', 'sql', 'aws', 'docker', 'kubernetes',
    'machine learning', 'data analysis', 'ci/cd', 'agile', 'scrum', 'git',
    'api', 'database', 'cloud', 'devops', 'microservices', 'rest',
];

function scoreCV(cvText) {
    const lowerText = cvText.toLowerCase();
    const wordCount = cvText.split(/\s+/).length;

    let sectionScore = 0;
    const foundSections = [];
    const missingSections = [];

    REQUIRED_SECTIONS.forEach(section => {
        const found = section.patterns.some(p => lowerText.includes(p));
        if (found) {
            sectionScore += 8;
            foundSections.push(`✅ ${section.name}`);
        } else {
            missingSections.push(`❌ ${section.name}`);
        }
    });

    let bonusScore = 0;
    BONUS_SECTIONS.forEach(section => {
        const found = section.patterns.some(p => lowerText.includes(p));
        if (found) {
            bonusScore += 2.5;
            foundSections.push(`⭐ ${section.name}`);
        }
    });

    const foundKeywords = [];
    const missingKeywords = [];
    ATS_KEYWORDS.forEach(kw => {
        if (lowerText.includes(kw)) foundKeywords.push(kw);
        else missingKeywords.push(kw);
    });
    const keywordRatio = foundKeywords.length / ATS_KEYWORDS.length;
    const keywordScore = Math.round(keywordRatio * 30);

    let formatScore = 0;
    if (wordCount >= 300 && wordCount <= 1000) formatScore += 8;
    else if (wordCount >= 200 && wordCount <= 1500) formatScore += 4;

    if (/\d+%|\d+\+|\$\d+|\d+ years?|\d+ team/i.test(cvText)) formatScore += 6;
    if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(cvText)) formatScore += 3;
    if (/\d{4}\s*[-–]\s*(present|\d{4})/i.test(cvText)) formatScore += 3;

    const totalScore = Math.min(100, Math.round(sectionScore + bonusScore + keywordScore + formatScore));

    let grade;
    if (totalScore >= 80) grade = '🟢 Excellent';
    else if (totalScore >= 60) grade = '🟡 Good';
    else if (totalScore >= 40) grade = '🟠 Needs Improvement';
    else grade = '🔴 Poor';

    return {
        score: totalScore, grade, wordCount,
        sections: { found: foundSections, missing: missingSections },
        keywords: {
            found: foundKeywords.slice(0, 15),
            missing: missingKeywords.slice(0, 10),
            ratio: `${foundKeywords.length}/${ATS_KEYWORDS.length}`,
        },
        formatting: { sectionScore: Math.round(sectionScore + bonusScore), keywordScore, formatScore },
    };
}

function formatATSReport(analysis) {
    let report = `📊 *ATS Compatibility Report*\n\n`;
    report += `*Overall Score:* ${analysis.score}/100 ${analysis.grade}\n`;
    report += `*Word Count:* ${analysis.wordCount}\n\n`;

    report += `📋 *Sections Found:*\n`;
    analysis.sections.found.forEach(s => report += `${s}\n`);
    if (analysis.sections.missing.length > 0) {
        report += `\n⚠️ *Missing Sections:*\n`;
        analysis.sections.missing.forEach(s => report += `${s}\n`);
    }

    report += `\n🔑 *Keyword Match:* ${analysis.keywords.ratio}\n`;
    if (analysis.keywords.found.length > 0) report += `*Found:* ${analysis.keywords.found.join(', ')}\n`;
    if (analysis.keywords.missing.length > 0) report += `*Consider Adding:* ${analysis.keywords.missing.join(', ')}\n`;

    report += `\n📈 *Score Breakdown:*\n`;
    report += `• Sections: ${analysis.formatting.sectionScore}/50\n`;
    report += `• Keywords: ${analysis.formatting.keywordScore}/30\n`;
    report += `• Formatting: ${analysis.formatting.formatScore}/20\n`;

    return report;
}

module.exports = { scoreCV, formatATSReport };
