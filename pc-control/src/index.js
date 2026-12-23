const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { prepare } = require('./config');
const { createServer } = require('./server');
const ps = require('./powershell');

// Claude talks to this over its own private pipe. Nothing listens on the network.
if (process.platform !== 'win32') { console.error('NEO PC Control only works on Windows.'); process.exit(1); }
prepare();
ps.isPackaged();
let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  await Promise.all([...ps.jobs.values()].map(ps.stop));
  process.exit(0);
}
process.stdin.on('close', close);
process.stdin.on('end', close);
createServer().connect(new StdioServerTransport());
