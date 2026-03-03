/**
 * 📊 CV ATS SCORE EVALUATOR
 * 
 * Analyzes a CV/resume against ATS criteria:
 * 1. Section presence (Experience, Education, Skills, etc.)
 * 2. Keyword density matching against common ATS keywords
 * 3. Formatting quality indicators
 * 4. Overall ATS compatibility score (0-100)
 * 
 * No external API needed — pure algorithmic analysis + LLM enhancement.
 */

// Standard ATS sections that should be present
const REQUIRED_SECTIONS = [
    { name: 'Contact Information', patterns: ['email', 'phone', 'address', 'linkedin', '@', 'tel'] },
    { name: 'Professional Summary', patterns: ['summary', 'objective', 'profile', 'about me', 'personal statement'] },
    { name: 'Work Experience', patterns: ['experience', 'employment', 'work history', 'professional experience', 'career'] },
    { name: 'Education', patterns: ['education', 'academic', 'university', 'degree', 'bachelor', 'master', 'qualification'] },
    { name: 'Skills', patterns: ['skills', 'technical skills', 'core competencies', 'proficiencies', 'technologies'] },
];

// Optional but valuable sections
const BONUS_SECTIONS = [
    { name: 'Certifications', patterns: ['certification', 'certificate', 'certified', 'accreditation'] },
    { name: 'Projects', patterns: ['project', 'portfolio', 'personal project'] },
    { name: 'Publications', patterns: ['publication', 'paper', 'journal', 'conference'] },
    { name: 'Awards', patterns: ['award', 'honor', 'achievement', 'recognition'] },
];

// Common high-value ATS keywords across tech/business roles
const ATS_KEYWORDS = [
    // Action verbs
    'developed', 'implemented', 'managed', 'designed', 'led', 'created', 'improved',
    'analyzed', 'built', 'launched', 'optimized', 'collaborated', 'delivered',
    'increased', 'reduced', 'achieved', 'coordinated', 'mentored', 'automated',
    // Quantification
    'revenue', 'growth', 'efficiency', 'performance', 'budget', 'team',
    // Tech keywords
    'python', 'javascript', 'react', 'node', 'sql', 'aws', 'docker', 'kubernetes',
    'machine learning', 'data analysis', 'ci/cd', 'agile', 'scrum', 'git',
    'api', 'database', 'cloud', 'devops', 'microservices', 'rest',
];

/**
 * Score a CV against ATS criteria
 * @param {string} cvText - Extracted text from CV PDF
 * @returns {Object} Detailed ATS analysis
 */
function scoreCV(cvText) {
    const lowerText = cvText.toLowerCase();
    const wordCount = cvText.split(/\s+/).length;

    // 1. Section Analysis (40 points max)
    let sectionScore = 0;
    const foundSections = [];
    const missingSections = [];

    REQUIRED_SECTIONS.forEach(section => {
        const found = section.patterns.some(p => lowerText.includes(p));
        if (found) {
            sectionScore += 8; // 5 required × 8 = 40
            foundSections.push(`✅ ${section.name}`);
        } else {
            missingSections.push(`❌ ${section.name}`);
        }
    });

    // Bonus sections (10 points max)
    let bonusScore = 0;
    BONUS_SECTIONS.forEach(section => {
        const found = section.patterns.some(p => lowerText.includes(p));
        if (found) {
            bonusScore += 2.5;
            foundSections.push(`⭐ ${section.name}`);
        }
    });

    // 2. Keyword Analysis (30 points max)
    const foundKeywords = [];
    const missingKeywords = [];
    ATS_KEYWORDS.forEach(kw => {
        if (lowerText.includes(kw)) {
            foundKeywords.push(kw);
        } else {
            missingKeywords.push(kw);
        }
    });
    const keywordRatio = foundKeywords.length / ATS_KEYWORDS.length;
    const keywordScore = Math.round(keywordRatio * 30);

    // 3. Formatting & Length (20 points max)
    let formatScore = 0;

    // Word count check (ideal: 400-800 words for 1-2 pages)
    if (wordCount >= 300 && wordCount <= 1000) formatScore += 8;
    else if (wordCount >= 200 && wordCount <= 1500) formatScore += 4;

    // Has quantified achievements (numbers/percentages)
    const hasNumbers = /\d+%|\d+\+|\$\d+|\d+ years?|\d+ team/i.test(cvText);
    if (hasNumbers) formatScore += 6;

    // Has proper email format
    const hasEmail = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(cvText);
    if (hasEmail) formatScore += 3;

    // Has dates (employment history formatting)
    const hasDates = /\d{4}\s*[-–]\s*(present|\d{4})/i.test(cvText);
    if (hasDates) formatScore += 3;

    // Total score
    const totalScore = Math.min(100, Math.round(sectionScore + bonusScore + keywordScore + formatScore));

    // Grade
    let grade;
    if (totalScore >= 80) grade = '🟢 Excellent';
    else if (totalScore >= 60) grade = '🟡 Good';
    else if (totalScore >= 40) grade = '🟠 Needs Improvement';
    else grade = '🔴 Poor';

    return {
        score: totalScore,
        grade,
        wordCount,
        sections: { found: foundSections, missing: missingSections },
        keywords: {
            found: foundKeywords.slice(0, 15), // Show top 15
            missing: missingKeywords.slice(0, 10), // Show top 10 missing
            ratio: `${foundKeywords.length}/${ATS_KEYWORDS.length}`,
        },
        formatting: {
            sectionScore: Math.round(sectionScore + bonusScore),
            keywordScore,
            formatScore,
        },
    };
}

/**
 * Format ATS score into a WhatsApp-friendly message
 */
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
    if (analysis.keywords.found.length > 0) {
        report += `*Found:* ${analysis.keywords.found.join(', ')}\n`;
    }
    if (analysis.keywords.missing.length > 0) {
        report += `*Consider Adding:* ${analysis.keywords.missing.join(', ')}\n`;
    }

    report += `\n📈 *Score Breakdown:*\n`;
    report += `• Sections: ${analysis.formatting.sectionScore}/50\n`;
    report += `• Keywords: ${analysis.formatting.keywordScore}/30\n`;
    report += `• Formatting: ${analysis.formatting.formatScore}/20\n`;

    return report;
}

module.exports = { scoreCV, formatATSReport };
