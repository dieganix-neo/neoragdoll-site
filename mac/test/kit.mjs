// What the Mac tests share: starts a built app, types JavaScript into its page (through its input, see listen in
// shell.mm) and uses the real mouse and keyboard through mac-helper.
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { createInterface } from 'node:readline';
import { join } from 'node:path';

export const sleep = ms => new Promise(r => setTimeout(r, ms));
// Mac key codes
export const K = { F5: 96, F6: 97, F7: 98, F8: 100, F9: 101, F10: 109, ESC: 53, A: 0, B: 11, C: 8, N: 45, P: 35, V: 9, ONE: 18, TWO: 19, NINE: 25, SPACE: 49 };

export function kit(folder, name, file) {
  const build = join(folder, 'build'), shots = join(build, 'mac-screenshots'), exe = join(build, `${name}.app/Contents/MacOS/${file}`), helper = join(build, 'mac-helper');
  const support = join(homedir(), 'Library/Application Support', name);
  mkdirSync(shots, { recursive: true });
  const helpers = [];
  const t = {
    failed: 0, support, settings: join(support, 'settings.json'), exe, app: null,
    check(what, ok, detail = '') { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${detail === '' ? '' : `  (${detail})`}`); if (!ok) { t.failed++; console.log(`::error::${what} (${detail})`); } },
    shot(what) {
      const to = join(shots, what + '.jpg');
      execFileSync('screencapture', ['-x', '-t', 'jpg', to]); execFileSync('sips', ['-Z', '1200', to]);
      if (process.env.CI) console.log(`JPG ${what} ${readFileSync(to).toString('base64')}`);   // for whoever can't download artifacts
    },
    run: (...args) => spawnSync(helper, [t.app?.pid ?? 0, ...args].map(String), { encoding: 'utf8' }).stdout.trim(),
    async open(env = {}, ready = `document.body?.classList.contains('shown')`) {
      const app = spawn(exe, { stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, NEO_TEST: '1', ...env } }), waiting = new Map(); let n = 0;
      app.gone = new Promise(r => app.on('exit', (code, signal) => { app.ended = signal || code; for (const w of waiting.values()) w[1](new Error('the app closed: ' + app.ended)); r(true); }));
      createInterface({ input: app.stdout }).on('line', l => { let m; try { m = JSON.parse(l); } catch { console.log('app:', l); return; } const w = waiting.get(m.id); waiting.delete(m.id); w?.[m.error ? 1 : 0](m.error ? new Error(m.error) : m.value); });
      app.stdin.on('error', () => {});
      t.app = app;
      t.js = code => new Promise((ok, no) => { if (app.exitCode !== null) return no(new Error('the app is closed')); waiting.set(++n, [ok, no]); app.stdin.write(JSON.stringify({ id: n, js: code }) + '\n'); });
      for (let i = 0; ; i++) { if (await Promise.race([t.js(`return ${ready}`).catch(() => false), sleep(1000)])) break; if (i > 60) throw new Error('the page never showed'); await sleep(250); }
      await sleep(700);
    },
    ev: expression => t.js(`return (${expression})`),
    click: s => t.js(`const e = document.querySelector(${JSON.stringify(s)}); if (!e) throw new Error('nothing to click: ' + ${JSON.stringify(s)}); e.click()`),
    text: s => t.ev(`document.querySelector(${JSON.stringify(s)}).textContent`),
    has: c => t.ev(`document.body.classList.contains('${c}')`),
    async until(what, expression, ms = 8000) { const end = Date.now() + ms; while (Date.now() < end) { if (await t.ev(expression)) return true; await sleep(50); } return false; },
    // its windows: the page's own first
    windows: () => t.run('windows').split('\n').filter(Boolean).map(l => { const [id, x, y, w, h, layer, on] = l.split(' ').map(Number); return { id, x, y, w, h, layer, on: !!on }; }),
    win: () => t.windows().filter(w => w.w > 60 && w.h > 40).sort((a, b) => b.w * b.h - a.w * a.h)[0],
    // clicks something in the page with the real mouse
    async press(s) { const w = t.win(), r = await t.ev(`(r => [r.x + r.width / 2, r.y + r.height / 2])(document.querySelector(${JSON.stringify(s)}).getBoundingClientRect())`); t.run('mouse', Math.round(w.x + r[0]), Math.round(w.y + r[1]), 'click'); await sleep(250); },
    // another app's window: x, y, width, height, title, red, full
    cover(...box) { const c = spawn(helper, ['0', 'cover', ...(box.length ? box : [0, 40, 1600, 1000])].map(String), { stdio: ['pipe', 'pipe', 'ignore'] }); c.got = []; c.say = text => { c.stdin.write(text + '\n'); return sleep(700); }; c.stdin.on('error', () => {}); createInterface({ input: c.stdout }).on('line', l => c.got.push(JSON.parse(l))); helpers.push(c); return sleep(1200).then(() => c); },
    hold(...args) { const c = spawn(helper, ['0', 'holdkey', ...args].map(String), { stdio: 'ignore' }); helpers.push(c); return sleep(600).then(() => c); },
    async quit() { await t.click('#close').catch(() => {}); return Promise.race([t.app.gone, sleep(6000).then(() => false)]); },
    forget() { rmSync(support, { recursive: true, force: true }); },
    async main(test) {
      t.forget();
      try { await test(); } catch (e) { t.failed++; console.log('::error::' + String(e?.stack || e).replaceAll('\n', '%0A')); console.log('windows:', t.run('windows'), 'ended:', t.app?.ended); try { t.shot('error'); } catch {} }
      for (const h of helpers) h.kill(); t.app?.kill();
      console.log(t.failed ? `${t.failed} failed` : 'All passed'); process.exit(t.failed ? 1 : 0);
    },
  };
  return t;
}
