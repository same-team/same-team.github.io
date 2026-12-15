// The Worker, run here without Cloudflare: its promises, one by one. Usage: node test.mjs
import worker from './src/index.js';

let failures = 0;
function expect(what, ok, got) {
  if (!ok) failures++;
  console.log((ok ? '  ok   ' : '  FAIL ') + what + (ok || got === undefined ? '' : '  (got ' + JSON.stringify(got) + ')'));
}
const ORIGIN = 'https://same-team.github.io';
function env(overrides = {}) {
  return { ALLOWED_ORIGIN: ORIGIN, GITHUB_REPO: 'same-team/feedback', GITHUB_TOKEN: 'a-token',
    PER_SENDER: { limit: async () => ({ success: true }) }, OVERALL: { limit: async () => ({ success: true }) }, ...overrides };
}
function post(body, headers = {}) {
  return new Request('https://suggest.example/', { method: 'POST', headers: { 'Origin': ORIGIN, 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.7', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
}
// What the Worker sends to GitHub is caught here, and nothing leaves this machine.
let sent = [];
const real = globalThis.fetch;
let github = () => new Response('{}', { status: 201 });
globalThis.fetch = async (url, init) => { sent.push({ url: String(url), init }); return github(String(url), init); };
// Its logs are caught too, to see that they never hold what was written.
const logged = [];
const say = console.log, cry = console.error;

async function run(request, e = env()) {
  sent = [];
  console.log = line => logged.push(String(line)); console.error = line => logged.push(String(line));
  try { return await worker.fetch(request, e); } finally { console.log = say; console.error = cry; }
}

let r = await run(new Request('https://suggest.example/', { method: 'OPTIONS', headers: { 'Origin': ORIGIN } }));
expect('the page is told it may send', r.status === 204 && r.headers.get('Access-Control-Allow-Origin') === ORIGIN && /POST/.test(r.headers.get('Access-Control-Allow-Methods')));

r = await run(post({ message: 'Мені соромно, і я не знаю, як це сказати.\n\nSecond line @someone', website: '', version: '1234.5678', ui: 'uk', learn: 'en', extra: 'ignored' }));
let issue = sent[0] ? JSON.parse(sent[0].init.body) : {};
expect('a suggestion opens one issue in the suggestions repository', r.status === 201 && sent.length === 1 && sent[0].url === 'https://api.github.com/repos/same-team/feedback/issues' && sent[0].init.headers.Authorization === 'Bearer a-token', [r.status, sent.length]);
expect('its title is the first line, and it is labelled', issue.title === 'Мені соромно, і я не знаю, як це сказати.' && issue.labels.join() === 'suggestion', issue);
expect('its body is the words, where they came from, and nothing else of the sender', /Second line @​someone/.test(issue.body) && /Reads `uk`, learning `en`\. Version 1234\.5678\./.test(issue.body) && !/203\.0\.113\.7|ignored/.test(JSON.stringify(issue)), issue.body);
expect('the answer goes to the page that asked', r.headers.get('Access-Control-Allow-Origin') === ORIGIN && (await r.json()).ok === true);

r = await run(post({ message: 'x'.repeat(90) }));
issue = JSON.parse(sent[0].init.body);
expect('a long first line is cut for the title, and kept whole in the body', issue.title.length === 70 && issue.title.endsWith('…') && issue.body.startsWith('x'.repeat(90)), issue.title.length);

r = await run(post({ message: 'hello' }, { Origin: 'https://elsewhere.example' }));
expect('another site is refused, and nothing is opened', r.status === 403 && !sent.length, r.status);
r = await run(new Request('https://suggest.example/', { method: 'GET', headers: { Origin: ORIGIN } }));
expect('only a POST is taken', r.status === 405 && !sent.length, r.status);
r = await run(post({ message: '   ' }));
expect('an empty suggestion is refused', r.status === 400 && !sent.length, r.status);
r = await run(post({ message: 'y'.repeat(2001) }));
expect('one longer than the page allows is refused', r.status === 400 && !sent.length, r.status);
r = await run(post('{"message":"' + 'z'.repeat(9000) + '"}'));
expect('a body too large to be a suggestion is not read', r.status === 413 && !sent.length, r.status);
r = await run(post('not json'));
expect('what is not JSON is refused', r.status === 400 && !sent.length, r.status);
r = await run(post({ message: 'buy things', website: 'https://spam.example' }));
expect('a robot that fills the hidden field is told all is well, and nothing is opened', r.status === 201 && !sent.length, [r.status, sent.length]);
r = await run(post({ message: 'hello' }), env({ PER_SENDER: { limit: async () => ({ success: false }) } }));
expect('a sender past the limit is asked to wait', r.status === 429 && !sent.length, r.status);
r = await run(post({ message: 'hello' }), env({ OVERALL: { limit: async () => ({ success: false }) } }));
expect('so is everyone, past the limit for all', r.status === 429 && !sent.length, r.status);
r = await run(post({ message: 'hello', version: '<script>', ui: 'UK!!', learn: 12 }));
issue = JSON.parse(sent[0].init.body);
expect('what is not a version or a language code is left out', r.status === 201 && !/script|UK!!|12/.test(issue.body) && /Sent from the app, without a name\.$/.test(issue.body), issue.body);
github = () => new Response('{"message":"Bad credentials"}', { status: 401 });
r = await run(post({ message: 'a private thought' }));
expect('when GitHub refuses, the page is told it did not send', r.status === 502, r.status);
github = () => { throw new Error('network'); };
r = await run(post({ message: 'another private thought' }));
expect('and when GitHub cannot be reached', r.status === 500, r.status);
expect('the logs say what happened and never what was written, nor who sent it', logged.length > 5 && !logged.some(l => /соромно|private thought|hello|203\.0\.113\.7|a-token/.test(l)), logged.filter(l => /соромно|private|203\.0/.test(l)));

// As a GitHub App, which does not expire. A key is made here for the test, in both of the forms
// GitHub and openssl hand out, and GitHub's side is played by a responder that checks the JWT.
const { generateKeyPairSync, createVerify } = await import('node:crypto');
const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
const forms = { 'PKCS#1, as GitHub gives it': pair.privateKey.export({ type: 'pkcs1', format: 'pem' }), 'PKCS#8': pair.privateKey.export({ type: 'pkcs8', format: 'pem' }) };
const app = key => env({ GITHUB_TOKEN: undefined, GITHUB_APP_ID: 'Iv23liTEST', GITHUB_APP_KEY: key });
function jwtGood(header) {
  const [h, p, sig] = String(header).replace('Bearer ', '').split('.');
  const claims = JSON.parse(Buffer.from(p, 'base64url'));
  const now = Date.now() / 1000;
  const signed = createVerify('RSA-SHA256').update(h + '.' + p).verify(pair.publicKey, Buffer.from(sig, 'base64url'));
  return signed && claims.iss === 'Iv23liTEST' && claims.exp - now <= 600 && claims.iat <= now;
}
const playGitHub = (url, init) => {
  if (url.endsWith('/repos/same-team/feedback/installation')) return new Response(jwtGood(init.headers.Authorization) ? '{"id":7}' : '{"message":"A JSON web token could not be decoded"}', { status: jwtGood(init.headers.Authorization) ? 200 : 401 });
  if (url.endsWith('/app/installations/7/access_tokens')) return new Response('{"token":"ghs_minted"}', { status: 201 });
  if (url.endsWith('/repos/same-team/feedback/issues')) return new Response('{}', { status: init.headers.Authorization === 'Bearer ghs_minted' ? 201 : 401 });
  if (url.endsWith('/repos/same-team/feedback')) return new Response('{}', { status: init.headers.Authorization === 'Bearer ghs_minted' ? 200 : 404 });
  return new Response('{"message":"Not Found"}', { status: 404 });
};
for (const [form, key] of Object.entries(forms)) {
  github = playGitHub;
  r = await run(post({ message: 'as the App' }), app(key));
  const asked = sent[1] ? JSON.parse(sent[1].init.body) : {};
  expect('as an App, with a ' + form + ' key: a signed request, a token for issues in that one repository, then the issue', r.status === 201 && sent.length === 3 && sent[0].url.endsWith('/repos/same-team/feedback/installation') && asked.repositories.join() === 'feedback' && asked.permissions.issues === 'write' && sent[2].init.headers.Authorization === 'Bearer ghs_minted', [r.status, sent.map(x => x.url)]);
}
r = await run(post({ message: 'with the wrong key' }), app(generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs1', format: 'pem' })));
expect('a key that is not the App\'s is refused, and the page is told it did not send', r.status === 502 && sent.length === 1, [r.status, sent.length]);

const health = (e, ip = '198.51.100.9') => run(new Request('https://suggest.example/health', { headers: { 'CF-Connecting-IP': ip } }), e);
r = await health(app(forms['PKCS#1, as GitHub gives it']));
expect('the health check says yes when the repository can be reached, needing no page behind it', r.status === 200 && (await r.json()).ok === true, r.status);
github = () => new Response('{"message":"Not Found"}', { status: 404 });
r = await health(app(forms['PKCS#1, as GitHub gives it']));
expect('and no when it cannot', r.status === 503 && (await r.json()).ok === false, r.status);
r = await health(app(forms['PKCS#8']), '198.51.100.9');
const said = await r.text();
expect('it says only yes or no, never why', !/Not Found|installation/i.test(said), said);
r = await health(app('-----BEGIN RSA PRIVATE KEY-----\nbm90IGEga2V5\n-----END RSA PRIVATE KEY-----'));
expect('a key that cannot be read is a no, not a crash', r.status === 500 && (await r.json()).ok === false, r.status);
r = await health(env({ PER_SENDER: { limit: async () => ({ success: false }) } }));
expect('an asker past the limit is asked to wait, and GitHub is not asked', r.status === 429 && !sent.length, r.status);
expect('no key or token is ever logged', !logged.some(l => /PRIVATE KEY|ghs_minted|Iv23liTEST|eyJ/.test(l)), logged.filter(l => /KEY|ghs_|eyJ/.test(l)));

globalThis.fetch = real;
console.log(failures ? `suggest: ${failures} failures` : 'suggest: the Worker keeps its promises');
process.exit(failures ? 1 : 0);
