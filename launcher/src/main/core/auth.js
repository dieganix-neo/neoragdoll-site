// Accounts: Microsoft sign-in in the person's own browser, or a plain offline name.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { request, postJson, getJson, HttpError } = require('./http');

const LIVE = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/';
const SCOPE = 'XboxLive.signin offline_access';
const NAME = /^[A-Za-z0-9_]{3,16}$/;

/** The same id that a server in offline mode gives this name, so inventories match. */
function offlineUuid(name) {
  const h = crypto.createHash('md5').update(`OfflinePlayer:${name}`, 'utf8').digest();
  h[6] = (h[6] & 0x0f) | 0x30; h[8] = (h[8] & 0x3f) | 0x80;
  return h.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

function offlineAccount(name) {
  const n = String(name || '').trim();
  if (!NAME.test(n)) throw new Error('Names are 3 to 16 letters, numbers or underscores');
  return { id: `offline:${n}`, type: 'offline', name: n, uuid: offlineUuid(n) };
}

const form = async (data, signal) => (await request(`${LIVE}token`, {
  method: 'POST', body: new URLSearchParams(data).toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal,
})).json();

const font = () => fs.readFileSync(path.join(__dirname, '../../ui/neo-pixel-8.woff2')).toString('base64');
const donePage = ok => `<!doctype html><meta charset="utf-8"><title>NEO Launcher</title><style>@font-face{font-family:"NEO Pixel 8";src:url(data:font/woff2;base64,${font()})}body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.25 "NEO Pixel 8",system-ui,sans-serif;color:#e6e7ea;background:radial-gradient(ellipse 75% 65% at 84% 0%,#1e2645,#0b0f1d 45%,transparent 75%),#000}</style><p>${ok ? 'You’re signed in. You can close this tab and go back to NEO Launcher.' : 'Sign-in was cancelled. You can close this tab.'}</p>`;

/** Opens Microsoft's own page in the browser and waits for it to come back to this computer. */
async function microsoftLogin({ clientId, openUrl, signal }) {
  const verifier = crypto.randomBytes(48).toString('base64url'), state = crypto.randomBytes(16).toString('hex');
  const server = http.createServer();
  await new Promise((ok, no) => server.once('error', no).listen(0, '127.0.0.1', ok));
  const redirect = `http://localhost:${server.address().port}`;
  try {
    const code = await new Promise((ok, no) => {
      const timer = setTimeout(() => no(new Error('Sign-in took too long. Try again.')), 10 * 60000);
      signal?.addEventListener('abort', () => { clearTimeout(timer); no(signal.reason); }, { once: true });
      server.on('request', (req, res) => {
        const q = new URL(req.url, redirect).searchParams;
        if (q.get('state') !== state) { res.writeHead(404).end(); return; }
        const got = q.get('code');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' }).end(donePage(Boolean(got)));
        clearTimeout(timer);
        if (got) ok(got); else no(new Error(q.get('error') === 'access_denied' ? 'Sign-in was cancelled' : `Microsoft said: ${q.get('error_description') || q.get('error')}`));
      });
      const url = new URL(`${LIVE}authorize`);
      url.search = new URLSearchParams({
        client_id: clientId, response_type: 'code', redirect_uri: redirect, response_mode: 'query', scope: SCOPE, state, prompt: 'select_account',
        code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
      });
      openUrl(url.href);
    });
    return await toMinecraft(await form({ client_id: clientId, grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: verifier, scope: SCOPE }, signal), signal);
  } finally { server.close(); server.closeAllConnections?.(); }
}

async function microsoftRefresh({ clientId, refresh, signal }) {
  let tokens;
  try { tokens = await form({ client_id: clientId, grant_type: 'refresh_token', refresh_token: refresh, scope: SCOPE }, signal); } catch (err) {
    if (err instanceof HttpError && err.status < 500) throw Object.assign(new Error('Your Microsoft sign-in expired. Sign in again.'), { expired: true });
    throw err;
  }
  return toMinecraft({ refresh_token: refresh, ...tokens }, signal);
}

const XERR = {
  2148916227: 'This account is banned from Xbox.',
  2148916233: 'This Microsoft account has no Xbox profile yet. Make one at xbox.com, then try again.',
  2148916235: 'Xbox isn’t available in this account’s country.',
  2148916236: 'Xbox needs this account to verify its age first.',
  2148916237: 'Xbox needs this account to verify its age first.',
  2148916238: 'This is a child account. An adult has to add it to a Microsoft family first.',
};

async function toMinecraft(tokens, signal) {
  const xbl = await postJson('https://user.auth.xboxlive.com/user/authenticate', {
    Properties: { AuthMethod: 'RPS', SiteName: 'user.auth.xboxlive.com', RpsTicket: `d=${tokens.access_token}` },
    RelyingParty: 'http://auth.xboxlive.com', TokenType: 'JWT',
  }, { signal });
  let xsts;
  try {
    xsts = await postJson('https://xsts.auth.xboxlive.com/xsts/authorize', {
      Properties: { SandboxId: 'RETAIL', UserTokens: [xbl.Token] }, RelyingParty: 'rp://api.minecraftservices.com/', TokenType: 'JWT',
    }, { signal });
  } catch (err) {
    let code; try { code = JSON.parse(err.body).XErr; } catch { /* not JSON */ }
    throw code ? new Error(XERR[code] || `Xbox refused this account (${code})`) : err;
  }
  const claims = xsts.DisplayClaims.xui[0];
  let mc;
  try { mc = await postJson('https://api.minecraftservices.com/authentication/login_with_xbox', { identityToken: `XBL3.0 x=${claims.uhs};${xsts.Token}` }, { signal }); } catch (err) {
    if (err.status === 403) throw new Error('Mojang hasn’t approved this launcher for Microsoft sign-in yet.');
    throw err;
  }
  let profile;
  try { profile = await getJson('https://api.minecraftservices.com/minecraft/profile', { headers: { Authorization: `Bearer ${mc.access_token}` }, signal }); } catch (err) {
    if (err.status === 404) throw new Error('This Microsoft account doesn’t own Minecraft Java Edition.');
    throw err;
  }
  return {
    id: `microsoft:${profile.id}`, type: 'microsoft', name: profile.name, xuid: claims.xid || '',
    uuid: profile.id.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5'),
    token: mc.access_token, expires: Date.now() + (mc.expires_in - 300) * 1000, refresh: tokens.refresh_token,
  };
}

module.exports = { offlineUuid, offlineAccount, microsoftLogin, microsoftRefresh };
