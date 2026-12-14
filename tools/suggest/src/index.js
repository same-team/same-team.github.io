// The other end of "Suggest a phrase". The page is static files and can hold no secret, so this
// small Worker takes a suggestion from it and opens an issue in a private repository, where
// only the kit's makers read it. It keeps nothing itself: no name, no address, no copy.
//
// It answers only the kit's own page (ALLOWED_ORIGIN), takes only a short message, lets one
// sender and all senders together through a few times a minute, and drops what a form-filling
// robot gives itself away by (a field no person can see, filled in). Its logs say what
// happened and never what was written.
//
// Configuration is in wrangler.jsonc; the GitHub token is a secret (wrangler secret put
// GITHUB_TOKEN): a fine-grained token for the suggestions repository alone, with Issues: write.

const MAX_BODY = 8 * 1024;      // bytes of request the Worker will read
const MAX_MESSAGE = 2000;       // characters of suggestion, as the page's own field allows

function log(outcome, more) {
  console.log(JSON.stringify({ event: 'suggestion', outcome, ...more }));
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

      const made = await fetch('https://api.github.com/repos/' + env.GITHUB_REPO + '/issues', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + env.GITHUB_TOKEN,
          'Accept': 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'same-team-suggest',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ title, body, labels: ['suggestion'] }),
      });
      if (!made.ok) {
        // GitHub's own word for why (for example "Bad credentials"), which says nothing of the sender.
        let why = '';
        try { why = String((await made.json()).message || '').slice(0, 200); } catch (e) {}
        log('failed', { status: made.status, github: why });
        return reply(502, { ok: false });
      }
      log('opened', { length: message.length, ui, learn, version });
      return reply(201, { ok: true });
    } catch (e) {
      console.error(JSON.stringify({ event: 'suggestion', outcome: 'error', name: e && e.name }));
      return reply(500, { ok: false });
    }
  },
};
