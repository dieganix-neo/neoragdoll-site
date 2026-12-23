const fs = require('fs');
const { config } = require('./config');

const MAX = 5 * 1024 * 1024;
// Long file contents would swamp the log, and may be private. Commands are kept whole.
const CONTENT = new Set(['content', 'old_text', 'new_text', 'data']);

function describe(args) {
  return Object.entries(args || {}).filter(([, v]) => v !== undefined).map(([k, v]) =>
    CONTENT.has(k) && typeof v === 'string' ? `${k}=(${v.length} characters)` : `${k}=${JSON.stringify(v)}`).join(' ');
}

function log(tool, args, result) {
  const line = `${new Date().toLocaleString('sv')}  ${tool}  ${describe(args)}  ->  ${String(result).split('\n')[0].slice(0, 300)}\r\n`;
  try { if (fs.statSync(config.log).size > MAX) fs.renameSync(config.log, config.log.replace('.txt', '-old.txt')); } catch {}
  fs.appendFileSync(config.log, line);
}

module.exports = { log, describe };
