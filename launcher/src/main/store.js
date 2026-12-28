// Settings and accounts on disk. Microsoft tokens are encrypted with a key that Windows or the Mac's keychain keeps.
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { writeAtomic } = require('./core/http');

const totalMb = Math.round(os.totalmem() / 1048576);
const maxMemory = Math.max(1024, Math.floor((totalMb - 1024) / 512) * 512);
const defaults = () => ({
  settings: {
    memory: Math.min(maxMemory, Math.max(2048, Math.min(6144, Math.round(totalMb * 0.35 / 512) * 512))),
    javaArgs: '', width: 0, height: 0, fullscreen: false, onLaunch: 'minimize', mainDir: '',
  },
  accounts: [], account: null, selected: 'main', main: { mc: '', played: 0, time: 0 }, recent: [], msClientId: '',
});

const CHECK = {
  memory: v => Number.isInteger(v) && v >= 512 && v <= maxMemory,
  javaArgs: v => typeof v === 'string' && v.length < 4000,
  width: v => Number.isInteger(v) && v >= 0 && v < 20000,
  height: v => Number.isInteger(v) && v >= 0 && v < 20000,
  fullscreen: v => typeof v === 'boolean',
  onLaunch: v => ['keep', 'minimize', 'close'].includes(v),
  mainDir: v => typeof v === 'string',
};

function openStore(root, box) {
  const file = path.join(root, 'launcher.json');
  let data = defaults();
  try {
    const old = JSON.parse(fs.readFileSync(file, 'utf8'));
    data = { ...data, ...old, settings: { ...data.settings, ...old.settings } };
  } catch { /* first start */ }
  let writing = Promise.resolve();
  const save = () => { const text = JSON.stringify(data, null, 2); writing = writing.catch(() => {}).then(() => writeAtomic(file, text)); return writing; };

  const lock = o => (box.isEncryptionAvailable() ? box.encryptString(JSON.stringify(o)).toString('base64') : null);
  const unlock = s => { try { return JSON.parse(box.decryptString(Buffer.from(s, 'base64'))); } catch { return {}; } };
  const memoryOnly = new Map();   // when the computer can't encrypt, tokens last until the launcher closes

  return {
    get data() { return data; }, save, maxMemory, totalMb,
    setSettings(changes) {
      for (const [k, v] of Object.entries(changes)) if (CHECK[k]?.(v)) data.settings[k] = v;
      return save();
    },
    putAccount(a) {
      const { token, expires, refresh, ...open } = a;
      if (token) { const secret = { token, expires, refresh }; open.secret = lock(secret); if (!open.secret) memoryOnly.set(a.id, secret); }
      data.accounts = [...data.accounts.filter(x => x.id !== a.id), open];
      data.account = a.id;
      return save();
    },
    fullAccount(id) {
      const a = data.accounts.find(x => x.id === id);
      return a && { ...a, ...(a.secret ? unlock(a.secret) : memoryOnly.get(id)) };
    },
    removeAccount(id) {
      data.accounts = data.accounts.filter(a => a.id !== id); memoryOnly.delete(id);
      if (data.account === id) data.account = data.accounts[0]?.id || null;
      return save();
    },
    publicAccounts: () => data.accounts.map(({ secret, ...a }) => a),
  };
}

module.exports = { openStore };
