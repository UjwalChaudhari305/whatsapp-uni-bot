const fs = require('fs');
const path = require('path');

const LOG_DIR = path.join(__dirname, '..', 'logs');
const LOG_LEVELS = { ERROR: 0, WARN: 1, INFO: 2, DEBUG: 3 };
const CURRENT_LEVEL = LOG_LEVELS[process.env.LOG_LEVEL || 'INFO'];

if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });

function getLogFile() {
    return path.join(LOG_DIR, `bot-${new Date().toISOString().split('T')[0]}.log`);
}

function log(level, module, message, data = {}) {
    if (LOG_LEVELS[level] > CURRENT_LEVEL) return;
    const entry = JSON.stringify({ timestamp: new Date().toISOString(), level, module, message, ...data });
    const colors = { ERROR: '\x1b[31m', WARN: '\x1b[33m', INFO: '\x1b[36m', DEBUG: '\x1b[90m' };
    console.log(`${colors[level] || ''}[${level}] [${module}] ${message}\x1b[0m`);
    try { fs.appendFileSync(getLogFile(), entry + '\n'); } catch (err) {}
}

const logger = {
    error: (module, msg, data) => log('ERROR', module, msg, data),
    warn: (module, msg, data) => log('WARN', module, msg, data),
    info: (module, msg, data) => log('INFO', module, msg, data),
    debug: (module, msg, data) => log('DEBUG', module, msg, data),
};

module.exports = { logger };
