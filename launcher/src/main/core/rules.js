// Which libraries and arguments apply to this computer, as the version files describe.
const os = require('node:os');

const OS_NAME = { win32: 'windows', darwin: 'osx', linux: 'linux' }[process.platform] || 'linux';
const env = () => ({ os: OS_NAME, arch: { ia32: 'x86', x64: 'x86_64', arm64: 'arm64' }[process.arch] || process.arch, version: os.release() });

// Macs with an Apple chip: Minecraft before 1.19 has no files for them, so those versions run as Intel programs.
const archFor = version => process.platform !== 'darwin' || process.arch !== 'arm64' || version.libraries.some(l => /:natives-macos-arm64$/.test(l.name)) ? process.arch : 'x64';

const compare = (a, b) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
};

function matches(rule, features, e) {
  if (rule.os) {
    if (rule.os.name && rule.os.name !== e.os) return false;
    if (rule.os.arch && rule.os.arch !== e.arch) return false;
    if (rule.os.version) { try { if (!new RegExp(rule.os.version).test(e.version)) return false; } catch { return false; } }
    const range = rule.os.versionRange;
    if (range?.min && compare(e.version, range.min) < 0) return false;
    if (range?.max && compare(e.version, range.max) >= 0) return false;
  }
  if (rule.features) for (const [k, v] of Object.entries(rule.features)) if (Boolean(features[k]) !== v) return false;
  return true;
}

function allowed(rules, features = {}, e = env()) {
  if (!rules || !rules.length) return true;
  let ok = false;
  for (const r of rules) if (matches(r, features, e)) ok = r.action === 'allow';
  return ok;
}

/** Turns the "arguments" lists into plain strings. */
function flatten(args, features = {}, e = env()) {
  const out = [];
  for (const a of args || []) {
    if (typeof a === 'string') out.push(a);
    else if (allowed(a.rules, features, e)) out.push(...[].concat(a.value));
  }
  return out;
}

const fill = (s, vars) => s.replace(/\$\{([^}]+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));

/** "group:name:version[:classifier][@ext]" -> path inside a Maven repository. */
function mavenPath(name) {
  const [coords, ext = 'jar'] = name.split('@');
  const [group, artifact, version, classifier] = coords.split(':');
  return `${group.replace(/\./g, '/')}/${artifact}/${version}/${artifact}-${version}${classifier ? `-${classifier}` : ''}.${ext}`;
}

module.exports = { OS_NAME, env, archFor, allowed, flatten, fill, mavenPath, compare };
