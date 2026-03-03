/**
 * 📊 STRUCTURED LOGGER — Winston-style File + Console Logging
 * 
 * Provides structured JSON logging with daily rotation.
 * Lightweight implementation without Winston dependency.
 */

const fs = require('fs');
const path = require('path');

const LOG_DIR = path.join(__dirname, '..', 'logs');
const LOG_LEVELS = { ERROR: 0, WARN: 1, INFO: 2, DEBUG: 3 };
const CURRENT_LEVEL = LOG_LEVELS[process.env.LOG_LEVEL || 'INFO'];

// Ensure logs directory exists
if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
}

function getLogFile() {
    const date = new Date().toISOString().split('T')[0];
    return path.join(LOG_DIR, `bot-${date}.log`);
}

function log(level, module, message, data = {}) {
    if (LOG_LEVELS[level] > CURRENT_LEVEL) return;

    const entry = {
        timestamp: new Date().toISOString(),
        level,
        module,
        message,
        ...data,
    };

    const line = JSON.stringify(entry);

    // Console output with color
    const colors = { ERROR: '\x1b[31m', WARN: '\x1b[33m', INFO: '\x1b[36m', DEBUG: '\x1b[90m' };
    const reset = '\x1b[0m';
    console.log(`${colors[level] || ''}[${level}] [${module}] ${message}${reset}`);

    // File output
    try {
        fs.appendFileSync(getLogFile(), line + '\n');
    } catch (err) {
        console.error('Logger file write failed:', err.message);
    }
}

const logger = {
    error: (module, msg, data) => log('ERROR', module, msg, data),
    warn: (module, msg, data) => log('WARN', module, msg, data),
    info: (module, msg, data) => log('INFO', module, msg, data),
    debug: (module, msg, data) => log('DEBUG', module, msg, data),
};

module.exports = { logger };
