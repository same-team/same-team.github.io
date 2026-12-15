// The other end of "Suggest a phrase". The page is static files and can hold no secret, so this
// small Worker takes a suggestion from it and opens an issue in a private repository, where
// only the kit's makers read it. It keeps nothing itself: no name, no address, no copy.
//
// It answers only the kit's own page (ALLOWED_ORIGIN), takes only a short message, lets one
// sender and all senders together through a few times a minute, and drops what a form-filling
// robot gives itself away by (a field no person can see, filled in). Its logs say what
// happened and never what was written.
//
// It reaches GitHub as a GitHub App, which does not expire: GITHUB_APP_ID (in wrangler.jsonc)
// names the App, and its private key is a secret (wrangler secret put GITHUB_APP_KEY < key.pem).
// For each suggestion it makes a token that lasts an hour and can only write issues in the
// suggestions repository. A fine-grained token (wrangler secret put GITHUB_TOKEN) works in its
// place when no App is named, but it expires.
//
// GET /health says whether it can reach the repository, and nothing else, for the hourly check
// of the live site (tools/live_check.py).

const MAX_BODY = 8 * 1024;      // bytes of request the Worker will read
const MAX_MESSAGE = 2000;       // characters of suggestion, as the page's own field allows
const API = 'https://api.github.com';

function log(outcome, more) {
  console.log(JSON.stringify({ event: 'suggestion', outcome, ...more }));
}

function github(auth, more = {}) {
  return { 'Authorization': 'Bearer ' + auth, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'same-team-suggest', ...more };
}

// GitHub's own word for why it refused (for example "Bad credentials"), which says nothing of the sender.
async function reason(response) {
  try { return String((await response.json()).message || '').slice(0, 200); } catch (e) { return ''; }
}

const base64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const derLength = n => { const out = []; for (; n > 0; n = Math.floor(n / 256)) out.unshift(n % 256); return out.length === 1 && out[0] < 128 ? out : [0x80 | out.length, ...out]; };

// GitHub hands out the App's key as PKCS#1 ("BEGIN RSA PRIVATE KEY"). Web Crypto reads only
// PKCS#8, which is the same key in one more wrapper, so the wrapper is added here.
function pkcs8(pem) {
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\s/g, '')), c => c.charCodeAt(0));
  if (!/BEGIN RSA PRIVATE KEY/.test(pem)) return der;
  const rsa = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00];
  const inner = [0x02, 0x01, 0x00, ...rsa, 0x04, ...derLength(der.length), ...der];
  return new Uint8Array([0x30, ...derLength(inner.length), ...inner]);
}

// A token for the suggestions repository: { token }, or { status, why } when GitHub refuses.
async function credential(env) {
  if (!env.GITHUB_APP_ID) return env.GITHUB_TOKEN ? { token: env.GITHUB_TOKEN } : { status: 0, why: 'no credential' };
  const key = await crypto.subtle.importKey('pkcs8', pkcs8(env.GITHUB_APP_KEY || ''), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const now = Math.floor(Date.now() / 1000);
  const part = value => base64url(new TextEncoder().encode(JSON.stringify(value)));
  const unsigned = part({ alg: 'RS256', typ: 'JWT' }) + '.' + part({ iat: now - 60, exp: now + 540, iss: String(env.GITHUB_APP_ID) });
  const jwt = unsigned + '.' + base64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned)));
  const found = await fetch(API + '/repos/' + env.GITHUB_REPO + '/installation', { headers: github(jwt) });
  if (!found.ok) return { status: found.status, why: await reason(found) };
  const { id } = await found.json();
  const made = await fetch(API + '/app/installations/' + id + '/access_tokens', {
    method: 'POST',
    headers: github(jwt, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ repositories: [env.GITHUB_REPO.split('/')[1]], permissions: { issues: 'write' } }),
  });
  if (!made.ok) return { status: made.status, why: await reason(made) };
  return { token: (await made.json()).token };
}

// The body, read only as far as it is allowed to be long.
async function readCapped(request) {
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > MAX_BODY || !request.body) return null;
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) { all.set(chunk, at); at += chunk.byteLength; }
  return new TextDecoder().decode(all);
}

// A short word from the page (a language code, a version), or nothing if it is not one.
function word(value, shape) {
  return typeof value === 'string' && shape.test(value) ? value : '';
}

// Can a suggestion reach the repository? Asked by the hourly check, so it needs no page behind it,
// and says only yes or no. A few a minute from one asker, as for suggestions.
async function health(request, env, reply) {
  const one = await env.PER_SENDER.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' });
  if (!one.success) return reply(429, { ok: false });
  const pass = await credential(env);
  const seen = pass.token ? await fetch(API + '/repos/' + env.GITHUB_REPO, { headers: github(pass.token) }) : null;
  if (seen && seen.ok) { log('healthy', {}); return reply(200, { ok: true }); }
  log('unhealthy', seen ? { status: seen.status, github: await reason(seen) } : { status: pass.status, github: pass.why });
  return reply(503, { ok: false });
}

export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors } });

    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      if (request.method === 'GET' && new URL(request.url).pathname === '/health') return await health(request, env, reply);
      if (request.method !== 'POST') return reply(405, { ok: false });
      if (request.headers.get('Origin') !== env.ALLOWED_ORIGIN) { log('refused', { why: 'origin' }); return reply(403, { ok: false }); }

      // A few a minute from one sender, and a few more from everyone: a suggestion is a rare thing.
      const sender = request.headers.get('CF-Connecting-IP') || 'unknown';
      const one = await env.PER_SENDER.limit({ key: sender });
      const all = await env.OVERALL.limit({ key: 'all' });
      if (!one.success || !all.success) { log('refused', { why: 'rate' }); return reply(429, { ok: false }); }

      const text = await readCapped(request);
      if (text === null) { log('refused', { why: 'size' }); return reply(413, { ok: false }); }
      let data;
      try { data = JSON.parse(text); } catch (e) { return reply(400, { ok: false }); }
      if (!data || typeof data !== 'object') return reply(400, { ok: false });

      // The field no person sees. Whatever fills it in is told all is well, and nothing is sent on.
      if (data.website) { log('dropped', { why: 'robot' }); return reply(201, { ok: true }); }

      const message = typeof data.message === 'string' ? data.message.trim() : '';
      if (!message || message.length > MAX_MESSAGE) return reply(400, { ok: false });

      const version = word(data.version, /^\d{4}\.\d{4}$/), ui = word(data.ui, /^[a-z]{2,3}$/), learn = word(data.learn, /^[a-z]{2,3}$/);
      // The issue: its first line as the title, the words as they came (an @ in them names no one), and where they came from.
      const first = message.split('\n')[0].trim();
      const title = first.length > 70 ? first.slice(0, 69) + '…' : first;
      const body = [
        message.replace(/@/g, '@​'),
        '',
        '---',
        'Sent from the app, without a name.' + (ui ? ' Reads `' + ui + '`' + (learn ? ', learning `' + learn + '`.' : '.') : '') + (version ? ' Version ' + version + '.' : ''),
      ].join('\n');

      const pass = await credential(env);
      if (!pass.token) { log('failed', { status: pass.status, github: pass.why }); return reply(502, { ok: false }); }
      const made = await fetch(API + '/repos/' + env.GITHUB_REPO + '/issues', {
        method: 'POST',
        headers: github(pass.token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ title, body, labels: ['suggestion'] }),
      });
      if (!made.ok) { log('failed', { status: made.status, github: await reason(made) }); return reply(502, { ok: false }); }
      log('opened', { length: message.length, ui, learn, version });
      return reply(201, { ok: true });
    } catch (e) {
      console.error(JSON.stringify({ event: 'suggestion', outcome: 'error', name: e && e.name }));
      return reply(500, { ok: false });
    }
  },
};
