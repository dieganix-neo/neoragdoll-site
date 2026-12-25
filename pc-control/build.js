// Packs the extension into dist/NEO-PC-Control.mcpb.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const esbuild = require('esbuild');

const out = path.join(__dirname, 'dist', 'bundle');
fs.rmSync(path.join(__dirname, 'dist'), { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'server'), { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.json')));
if (manifest.version !== require('./package.json').version) throw new Error('manifest.json and package.json have different versions');
esbuild.buildSync({
  entryPoints: [path.join(__dirname, 'src/index.js')],
  outfile: path.join(out, 'server/index.js'),
  bundle: true, platform: 'node', target: 'node18', legalComments: 'eof',
});
for (const f of ['manifest.json', 'icon.png']) fs.copyFileSync(path.join(__dirname, f), path.join(out, f));
fs.copyFileSync(path.join(__dirname, 'src/neo-pixel-8.ttf'), path.join(out, 'server/neo-pixel-8.ttf')); // for the Allow window
const cli = path.join(__dirname, 'node_modules/@anthropic-ai/mcpb/dist/cli/cli.js');
execFileSync(process.execPath, [cli, 'pack', out, path.join(__dirname, 'dist/NEO-PC-Control.mcpb')], { stdio: 'inherit' });
