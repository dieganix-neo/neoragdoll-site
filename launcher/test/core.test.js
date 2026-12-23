const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const AdmZip = require('adm-zip');
const { allowed, flatten, mavenPath } = require('../src/main/core/rules');
const { offlineUuid, offlineAccount } = require('../src/main/core/auth');
const { neoMinecraft, forgeWorks, mergeVersions, byNewest } = require('../src/main/core/loaders');
const { splitArgs, logReader, buildArgs } = require('../src/main/core/launch');
const { downloadAll } = require('../src/main/core/http');
const { inside } = require('../src/main/core/mojang');
const mr = require('../src/main/core/modrinth');
const { safeName } = mr;
const { smaller } = require('../src/main/core/packs');
const { readMod, semverMatches, mavenMatches, toml } = require('../src/main/core/modmeta');
const { solver, LOADER, CONFLICT } = require('../src/main/core/fix');
const { engine } = require('../src/main/engine');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'neo-'));
const win = { os: 'windows', arch: 'x86_64', version: '10.0.22631' };

test('rules pick the right system', () => {
  assert.equal(allowed([{ action: 'allow' }, { action: 'disallow', os: { name: 'osx' } }], {}, win), true);
  assert.equal(allowed([{ action: 'allow', os: { name: 'linux' } }], {}, win), false);
  assert.equal(allowed([{ action: 'allow', os: { name: 'windows', versionRange: { min: '10.0.17134' } } }], {}, win), true);
  assert.equal(allowed([{ action: 'allow', os: { name: 'windows', versionRange: { max: '10.0.17134' } } }], {}, win), false);
  assert.deepEqual(flatten(['a', { rules: [{ action: 'allow', features: { x: true } }], value: ['b', 'c'] }], { x: true }, win), ['a', 'b', 'c']);
  assert.deepEqual(flatten(['a', { rules: [{ action: 'allow', features: { x: true } }], value: 'b' }], {}, win), ['a']);
});

test('Maven names become paths', () => {
  assert.equal(mavenPath('net.fabricmc:fabric-loader:0.20.1'), 'net/fabricmc/fabric-loader/0.20.1/fabric-loader-0.20.1.jar');
  assert.equal(mavenPath('a.b:c:1:client@lzma'), 'a/b/c/1/c-1-client.lzma');
});

test('offline ids match what servers in offline mode use', () => {
  assert.equal(offlineUuid('Notch'), 'b50ad385-829d-3141-a216-7e7d7539ba7f');
  assert.throws(() => offlineAccount('a b'));
  assert.throws(() => offlineAccount('--demo!'));
  assert.equal(offlineAccount(' Neo_1 ').name, 'Neo_1');
});

test('loader versions map to Minecraft versions', () => {
  assert.equal(neoMinecraft('21.1.90'), '1.21.1');
  assert.equal(neoMinecraft('21.0.167'), '1.21');
  assert.equal(neoMinecraft('26.4.1.3'), '26.4.1');
  assert.equal(neoMinecraft('26.4.0.12-beta'), '26.4');
  assert.equal(neoMinecraft('26.1.0.0-alpha.2+snapshot-1'), '26.1-snapshot-1');
  assert.deepEqual([forgeWorks('1.5.2'), forgeWorks('1.6.4'), forgeWorks('26.4')], [false, true, true]);
  assert.deepEqual(['47.1.3', '47.10.0', '47.2.0'].sort(byNewest), ['47.10.0', '47.2.0', '47.1.3']);
});

test('a loader replaces the libraries it brings itself', () => {
  const v = mergeVersions(
    { id: '1.21', mainClass: 'v', downloads: {}, arguments: { game: ['g'], jvm: ['j'], 'default-user-jvm': ['z'] }, libraries: [{ name: 'org.ow2.asm:asm:9.6' }, { name: 'x:y:1' }] },
    { id: 'fabric', mainClass: 'f', arguments: { jvm: ['k'] }, libraries: [{ name: 'org.ow2.asm:asm:9.8' }] });
  assert.deepEqual(v.libraries.map(l => l.name), ['org.ow2.asm:asm:9.8', 'x:y:1']);
  assert.deepEqual([v.mainClass, v.jar, v.arguments.jvm, v.arguments.game, v.arguments['default-user-jvm']], ['f', '1.21', ['j', 'k'], ['g'], ['z']]);
});

test('launch arguments', () => {
  const mj = { assetsDir: '/a', librariesDir: '/l' };
  const base = { account: offlineAccount('Neo'), gameDir: '/my games', mj, memory: 3072, files: { jars: [{ path: '/l/x.jar' }, { path: '/l/x.jar' }], jar: { path: '/v.jar' }, nativesDir: '/n', gameAssets: '/ga' } };
  const old = buildArgs({ ...base, version: { id: 'b1.7.3', mainClass: 'M', assetIndex: { id: 'pre-1.6' }, minecraftArguments: '${auth_player_name} ${auth_session} --gameDir ${game_directory}' }, server: 'play.example.com:25570' });
  assert.ok(old.includes('-Xmx3072M') && old.includes('/my games') && old.includes(['/l/x.jar', '/v.jar'].join(path.delimiter)));
  assert.deepEqual(old.slice(old.indexOf('M') + 1, old.indexOf('M') + 3), ['Neo', '-']);
  assert.deepEqual(old.slice(-4), ['--server', 'play.example.com', '--port', '25570']);
  const own = buildArgs({ ...base, javaArgs: '-Xmx1G -XX:+UseZGC -Dx="a b"', version: { id: '1', mainClass: 'M', assetIndex: { id: '1' }, arguments: { game: ['--username', '${auth_player_name}'], jvm: ['-cp', '${classpath}'] } } });
  assert.ok(!own.includes('-Xmx3072M') && !own.includes('-XX:+UseG1GC') && own.includes('-Dx=a b'));
  assert.deepEqual(splitArgs('-a "b c" d'), ['-a', 'b c', 'd']);
});

test('the XML log becomes readable, even in pieces', () => {
  const read = logReader();
  const ev = '<log4j:Event logger="x" timestamp="1700000000000" level="WARN" thread="t">\r\n  <log4j:Message><![CDATA[Hello <b>]]></log4j:Message>\r\n</log4j:Event>\r\n';
  assert.deepEqual(read(`plain line\n${ev.slice(0, 40)}`).map(l => l.text), ['plain line']);
  const [l] = read(ev.slice(40));
  assert.equal(l.level, 'WARN'); assert.match(l.text, /Hello <b>$/);
});

test('paths cannot leave their folder', () => {
  assert.throws(() => inside('/x/y', '../z')); assert.throws(() => inside('/x/y', '/etc/passwd')); assert.throws(() => inside('/x/y', '../yy/z'));
  for (const bad of ['../a.jar', 'a\\b.jar', 'C:x.jar', '..', '']) assert.throws(() => safeName(bad));
  assert.equal(safeName('sodium-fabric-0.6.0+mc1.21.jar'), 'sodium-fabric-0.6.0+mc1.21.jar');
});

test('downloads are checked, repaired, retried and can be cancelled', async () => {
  const dir = tmp(), data = crypto.randomBytes(300000), sha1 = crypto.createHash('sha1').update(data).digest('hex');
  let hits = 0;
  const server = http.createServer((req, res) => {
    hits++;
    if (req.url === '/flaky' && hits === 1) return res.destroy();
    if (req.url === '/slow') { res.write('x'); return; }
    if (req.url === '/bad') return res.end('wrong');
    res.end(data);
  });
  await new Promise(r => server.listen(0, r));
  const url = `http://localhost:${server.address().port}`, file = path.join(dir, 'a', 'f.bin');
  try {
    await downloadAll([{ url: `${url}/flaky`, path: file, sha1, size: data.length }]);
    assert.ok(fs.readFileSync(file).equals(data));
    const before = hits;
    await downloadAll([{ url: `${url}/ok`, path: file, sha1, size: data.length }]);
    assert.equal(hits, before);
    fs.writeFileSync(file, Buffer.alloc(data.length));
    await downloadAll([{ url: `${url}/ok`, path: file, sha1, size: data.length }], { deep: true });
    assert.ok(fs.readFileSync(file).equals(data));
    await assert.rejects(downloadAll([{ url: `${url}/bad`, path: path.join(dir, 'b'), sha1 }]));
    assert.deepEqual(fs.readdirSync(dir), ['a']);
    const stop = new AbortController(); setTimeout(() => stop.abort(), 100);
    await assert.rejects(downloadAll([{ url: `${url}/slow`, path: path.join(dir, 'c') }], { signal: stop.signal }), { name: 'AbortError' });
    assert.deepEqual(fs.readdirSync(dir), ['a']);
  } finally { server.closeAllConnections(); server.close(); }
});

test('packs: create, own files, turn off, export, import, delete', async () => {
  const { pk } = engine(tmp()), other = tmp();
  fs.writeFileSync(path.join(other, 'options.txt'), 'fov:0.5');
  fs.writeFileSync(path.join(other, 'my mod.jar'), 'jar');
  const p = await pk.create({ name: 'Test Päck!', mc: '1.21', loader: 'fabric', loaderVersion: '0.16.0', copyFrom: other });
  assert.equal(p.id, 'test-p-ck');
  assert.equal(fs.readFileSync(path.join(pk.gameDir(p.id), 'options.txt'), 'utf8'), 'fov:0.5');
  await pk.addFiles(p.id, [path.join(other, 'my mod.jar')]);
  await pk.toggle(p.id, 'my mod.jar', false);
  assert.ok(fs.existsSync(path.join(pk.gameDir(p.id), 'mods', 'my mod.jar.disabled')));
  await Promise.all([pk.toggle(p.id, 'my mod.jar', true), pk.toggle(p.id, 'my mod.jar', false), pk.toggle(p.id, 'my mod.jar', true)]);
  fs.mkdirSync(path.join(pk.gameDir(p.id), 'config')); fs.writeFileSync(path.join(pk.gameDir(p.id), 'config', 'a.json'), '{}');
  const file = path.join(other, 'x.mrpack');
  await pk.exportFile(p.id, file);
  const q = await pk.importFile(file);
  assert.deepEqual([q.name, q.mc, q.loader, q.loaderVersion], ['Test Päck!', '1.21', 'fabric', '0.16.0']);
  assert.ok(fs.existsSync(path.join(pk.gameDir(q.id), 'config', 'a.json')));
  assert.equal((await pk.scan(q.id)).items[0].file, 'my mod.jar');
  const { code } = await pk.shareCode(q.id);
  const c = await pk.importCode(` ${code}\n`);
  assert.equal(c.mc, '1.21');
  for (const bad of ['', 'NEO1-', 'NEO1-aaaa', 'hello']) await assert.rejects(pk.importCode(bad), /share code/);
  await assert.rejects(pk.remove('../x'));
  await pk.remove(p.id);
  assert.equal((await pk.list()).length, 2);
});

test('a harmful modpack cannot write outside its folder', async () => {
  const root = tmp(), { pk } = engine(root), zip = new AdmZip(), file = path.join(tmp(), 'evil.mrpack');
  const index = files => Buffer.from(JSON.stringify({ formatVersion: 1, game: 'minecraft', name: 'e', files, dependencies: { minecraft: '1.21' } }));
  zip.addFile('modrinth.index.json', index([{ path: '../../evil.txt', hashes: { sha1: 'x' }, downloads: ['https://cdn.modrinth.com/x'], fileSize: 1 }]));
  zip.writeZip(file);
  await assert.rejects(pk.importFile(file), /Unsafe path/);
  const zip2 = new AdmZip(); zip2.addFile('modrinth.index.json', index([{ path: 'mods/a.jar', hashes: { sha1: 'x' }, downloads: ['https://evil.example/x'], fileSize: 1 }])); zip2.writeZip(file);
  await assert.rejects(pk.importFile(file), /allowed site/);
  assert.equal((await pk.list()).length, 0);
});

test('version rules work like the loaders', () => {
  const yes = [['0.9.4+mc26.3', '0.9.4'], ['26.3', '26.3.x'], ['26.3', '~26.3-'], ['0.9.4', '>0.9.3-beta.1 <0.10-'], ['1.0.0-beta.2', '<1.0.0'], ['1.0.0-beta.10', '>1.0.0-beta.2'], ['1.9', '^1.2'], ['weird', '*'], ['weird', 'weird']];
  const no = [['0.9.2+mc26.3', '>0.9.3-beta.1'], ['0.10.0-beta.1', '<0.10-'], ['26.4', '26.3.x'], ['1.3.0', '~1.2.3'], ['2.0.0', '^1.2'], ['weird', '>1.0']];
  for (const [v, r] of yes) assert.ok(semverMatches(v, r), `${v} fits ${r}`);
  for (const [v, r] of no) assert.ok(!semverMatches(v, r), `${v} doesn't fit ${r}`);
  for (const [v, r] of [['21.1.270', '[21.1.262,)'], ['1.8.12', '(,1.8.13)'], ['5', '1.21.1'], ['2', '[1],[2,3)'], ['1.0', '[1,2)'], ['1.0-beta', '(,1.0)']]) assert.ok(mavenMatches(v, r), `${v} fits ${r}`);
  for (const [v, r] of [['1.8.13', '(,1.8.13)'], ['1.1', '[1.0]'], ['3', '[1],[2,3)'], ['1.0-beta', '[1.0,)']]) assert.ok(!mavenMatches(v, r), `${v} doesn't fit ${r}`);
});

const jar = files => { const z = new AdmZip(); for (const [n, d] of Object.entries(files)) z.addFile(n, Buffer.from(d)); return z.toBuffer(); };
test('mod files tell what they need', () => {
  const inner = jar({ 'fabric.mod.json': '{"id":"api-base","version":"2.0"}' });
  const f = readMod(jar({ 'fabric.mod.json': '{"id":"a","version":"1.0","description":"two\nlines","depends":{"b":[">=1","0.5"]},"breaks":{"c":"*"},"provides":["old-a"]}', 'META-INF/jars/x.jar': inner }), 'fabric');
  assert.deepEqual(f, { style: 'semver', mods: [{ id: 'a', version: '1.0', provides: ['old-a'] }], needs: [{ id: 'b', any: ['>=1', '0.5'] }], clashes: [{ id: 'c', any: ['*'] }], inner: [{ id: 'api-base', version: '2.0', provides: [] }] });
  const text = `[[mods]] #x\nmodId="m" #y\nversion="\${file.jarVersion}"\ndescription='''\nmodId="fake"\n'''\n[[dependencies.m]]\n  modId="n"\n  mandatory=true\n  versionRange="[2,)"\n[[dependencies.m]]\nmodId="o"\ntype="incompatible"\nversionRange="[1,)"\n[[dependencies.m]]\nmodId="s"\nside="SERVER"\n`;
  const n = readMod(jar({ 'META-INF/mods.toml': text, 'META-INF/MANIFEST.MF': 'Implementation-Version: 3.1\r\n' }), 'forge');
  assert.deepEqual([n.mods[0].id, n.mods[0].version, n.needs, n.clashes], ['m', '3.1', [{ id: 'n', any: ['[2,)'] }], [{ id: 'o', any: ['[1,)'] }]]);
  assert.equal(toml('a = "x" # y').a, 'x');
  assert.equal(readMod(Buffer.from('not a jar'), 'fabric'), null);
});

const mod = (id, version, needs = {}, clashes = {}) => { const d = o => Object.entries(o).map(([k, r]) => ({ id: k, any: [r] })); return { cost: 1, meta: { style: 'semver', mods: [{ id, version, provides: [] }], inner: [], needs: d(needs), clashes: d(clashes) } }; };
const solve = (parts, o = {}) => solver({ mc: '26.3', loader: 'fabric', parts: new Map(Object.entries({ [LOADER]: { title: 'Fabric Loader', start: 0, options: [{ version: '0.19.5' }, { version: '0.20.1', cost: 1 }] }, ...parts })), ...o }).solve();
const part = (title, ...options) => ({ title, start: 0, options });

test('mods that need other versions are changed as little as possible', async () => {
  // The real case: Sodium is too old for two mods, and one of them needs a newer Fabric.
  const r = await solve({
    sodium: part('Sodium', mod('sodium', '0.9.2'), mod('sodium', '0.9.4'), mod('sodium', '0.9.3')),
    extra: part('Sodium Extra', mod('sodium-extra', '0.9.7', { fabricloader: '>=0.20.1', sodium: '0.9.4+mc26.3' }), mod('sodium-extra', '0.9.6', { sodium: '0.9.3' })),
    more: part('More Culling', mod('moreculling', '1.9.2', { minecraft: '>=26.3' }, { sodium: '<=0.9.3-beta.1' })),
  });
  assert.deepEqual(r.state, { [LOADER]: 1, sodium: 1 });
  assert.equal(r.before.length, 3);
  assert.deepEqual((await solve({ a: part('A', mod('a', '1', { minecraft: '26.3' })) })).state, {});
});

test('two mods can change together, and one that never fits is turned off', async () => {
  const pair = await solve({ a: part('A', mod('a', '1', { b: '3' }), mod('a', '2', { b: '2' })), b: part('B', mod('b', '1'), mod('b', '2')) });
  assert.deepEqual(pair.state, { a: 1, b: 1 });
  const off = await solve({ a: part('A', mod('a', '1', {}, { b: '*' })), c: part('C', mod('c', '1', {}, { b: '*' })), b: part('B', mod('b', '1'), mod('b', '2')), old: part('Old', mod('old', '1', { a: '>=2' }), mod('old', '2', { a: '>=1' })) });
  assert.deepEqual(off.state, { b: -1, old: 1 });
  assert.match(off.why.b, /doesn’t work with B/);
  assert.ok((await solve({ x: part('X', mod('x', '1')), y: part('X', mod('x', '2')) })).state);
});

test('a missing mod is added', async () => {
  const parts = new Map([[LOADER, { title: 'Fabric Loader', start: 0, options: [{ version: '0.20.1' }] }], ['a', part('A', mod('a', '1', { lib: '>=2' }))]]);
  const s = solver({ mc: '26.3', loader: 'fabric', parts, find: async id => { parts.set('+lib', { title: 'Lib', start: -1, options: [mod(id, '2.1')] }); return ['+lib']; } });
  assert.deepEqual((await s.solve()).state, { '+lib': 0 });
});

test('changing the Minecraft version moves the mods, and a failure changes nothing', async t => {
  assert.deepEqual([smaller('26.4.2'), smaller('26.4'), smaller('1.21.4')], [['26.4', '26.4.1'], [], []]);
  const { pk, ld } = engine(tmp()), files = {};
  const server = http.createServer((req, res) => (files[req.url] ? res.end(files[req.url]) : res.destroy()));
  await new Promise(r => server.listen(0, r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const make = (project, number, mc, on = mc) => {
    const data = jar({ 'fabric.mod.json': JSON.stringify({ id: project, version: number, depends: { minecraft: mc } }) }), url = `/${project}-${number}.jar`;
    files[url] = data;
    return { id: `${project}${number}`, project_id: project, version_number: number, version_type: 'release', game_versions: [on], dependencies: [], files: [{ primary: true, filename: url.slice(1), url: `http://localhost:${server.address().port}${url}`, size: data.length, hashes: { sha1: crypto.createHash('sha1').update(data).digest('hex') } }] };
  };
  const all = [make('good', '1', '26.3'), make('good', '2', '26.4.1'), make('gone', '1', '26.3'), make('near', '1', '26.3'), make('near', '2', '~26.4', '26.4'), make('strict', '1', '26.3'), make('strict', '2', '26.4')];
  const of = sha1 => all.find(v => v.files[0].hashes.sha1 === sha1);
  t.mock.method(ld, 'newest', async () => '0.20.1');
  t.mock.method(mr, 'byHash', async () => ({}));
  t.mock.method(mr, 'versionsFor', async (id, p) => all.filter(v => v.project_id === id && v.game_versions.includes(p.mc)));
  t.mock.method(mr, 'newest', async (hashes, p, type, mcs = [p.mc]) => Object.fromEntries(hashes.map(h => [h, all.findLast(v => v.project_id === of(h).project_id && mcs.includes(v.game_versions[0]))]).filter(([, v]) => v)));
  const { id } = await pk.create({ name: 'v', mc: '26.3', loader: 'fabric', loaderVersion: '0.19.5' }), mods = () => fs.readdirSync(path.join(pk.gameDir(id), 'mods')).sort();
  await pk.update(id, p => { p.items = all.filter(v => v.version_number === '1').map(v => ({ ...mr.toItem(v, 'mod'), title: v.project_id })); });
  await pk.sync(await pk.get(id));
  fs.writeFileSync(path.join(pk.gameDir(id), 'mods', 'own.jar'), jar({ 'fabric.mod.json': '{"id":"own","version":"1","depends":{"minecraft":"26.3"}}' }));
  await pk.scan(id);

  assert.deepEqual(await pk.preview(id, '26.4.1'), { total: 5, ready: 1, near: ['near', 'strict'], none: ['gone'], own: ['own'] });
  const before = JSON.stringify(await pk.get(id)), had = mods(), good = files['/good-2.jar'];
  files['/good-2.jar'] = Buffer.from('damaged');
  await assert.rejects(pk.changeVersion(id, '26.4.1'));
  assert.deepEqual([JSON.stringify(await pk.get(id)), mods(), (await pk.list()).length], [before, had, 1]);
  files['/good-2.jar'] = good;

  const r = await pk.changeVersion(id, '26.4.1');
  assert.deepEqual(r.changes.map(c => [c.title, c.kind]), [['good', 'update'], ['gone', 'off'], ['near', 'update'], ['strict', 'off'], ['own', 'off']]);
  assert.deepEqual(mods(), ['gone-1.jar.disabled', 'good-2.jar', 'near-2.jar', 'own.jar.disabled', 'strict-2.jar.disabled']);
  assert.deepEqual([r.pack.mc, r.pack.loaderVersion], ['26.4.1', '0.20.1']);
  // Going back turns on what was only off because nothing fitted.
  await pk.changeVersion(id, '26.3');
  assert.deepEqual(mods(), had);
});

test('the error that Fabric prints is recognised', () => {
  assert.match('[14:02:11] [main/ERROR]: Incompatible mods found!', CONFLICT);
  assert.match('net.fabricmc.loader.impl.FormattedException: Some of your mods are incompatible with the game or each other!', CONFLICT);
  assert.doesNotMatch('Loading 48 mods:', CONFLICT);
});
