// With no connection, after one visit: the page opens, every clip is there, and a clip plays.
// A page opened from a folder cannot keep anything, so this check serves the folder over http
// from inside itself, visits once, then shuts the server and visits again.
// Usage: node offline.js
const fs = require('fs'), path = require('path'), http = require('http');
const { ROOT, launch, sleep } = require('./lib');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let failures = 0;
function expect(what, ok, got) {
  if (!ok) failures++;
  console.log((ok ? '  ok   ' : '  FAIL ') + what + (ok || got === undefined ? '' : '  (got ' + JSON.stringify(got) + ')'));
}

(async () => {
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html');
    const file = path.join(ROOT, name);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const home = 'http://127.0.0.1:' + server.address().port + '/';
  const clips = [];
  // Every clip of every language that has clips.
  for (const code of fs.readdirSync(path.join(ROOT, 'audio'))) {
    if (!fs.statSync(path.join(ROOT, 'audio', code)).isDirectory()) continue;
    for (const voice of fs.readdirSync(path.join(ROOT, 'audio', code))) {
      const dir = path.join(ROOT, 'audio', code, voice);
      if (fs.statSync(dir).isDirectory()) fs.readdirSync(dir).filter(f => f.endsWith('.mp3')).forEach(f => clips.push('audio/' + code + '/' + voice + '/' + f));
    }
  }

  const browser = await launch({ playback: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setViewport({ width: 390, height: 844 });
  await page.evaluateOnNewDocument(() => { if (!localStorage.getItem('me')) { localStorage.setItem('me', 'm'); localStorage.setItem('you', 'f'); localStorage.setItem('ui', 'en'); localStorage.setItem('learn', 'uk'); } });

  console.log('A first visit keeps the kit on the device');
  await page.goto(home, { waitUntil: 'load' });
  const kept = await page.evaluate(async wanted => {
    await navigator.serviceWorker.ready;
    for (let i = 0; i < 100; i++) {
      const names = (await caches.keys()).filter(n => n.startsWith('same-team-'));
      const have = names.length ? (await (await caches.open(names[0])).keys()).length : 0;
      if (have >= wanted && navigator.serviceWorker.controller) return have;
      await new Promise(r => setTimeout(r, 100));
    }
    return 0;
  }, clips.length);
  expect('the page and all ' + clips.length + ' clips are kept', kept >= clips.length + 3, kept);

  await new Promise(r => server.close(r));
  server.closeAllConnections && server.closeAllConnections();

  console.log('With the server gone');
  await page.reload({ waitUntil: 'load' }).catch(() => {});
  let s = await page.evaluate(() => ({ groups: document.querySelectorAll('#nav button').length, chosen: document.documentElement.classList.contains('chosen') }));
  expect('the page opens', s.groups > 0 && s.chosen, s);
  s = await page.evaluate(async list => {
    const missing = [];
    for (const clip of list) { try { const r = await fetch(clip); if (!r.ok || !(await r.arrayBuffer()).byteLength) missing.push(clip); } catch (e) { missing.push(clip); } }
    return missing;
  }, clips);
  expect('every clip is there', !s.length, s.slice(0, 3));
  s = await page.evaluate(async clip => {
    const r = await fetch(clip, { headers: { Range: 'bytes=100-299' } });
    return { status: r.status, range: r.headers.get('Content-Range'), bytes: (await r.arrayBuffer()).byteLength };
  }, clips[0]);
  expect('part of a clip is given as a part, as a phone asks for it', s.status === 206 && /^bytes 100-299\/\d+$/.test(s.range) && s.bytes === 200, s);
  await page.evaluate(() => { document.querySelectorAll('#nav button')[1].click(); document.querySelector('.group.on li .play').click(); });
  await sleep(900);
  s = await page.evaluate(() => ({ playing: document.querySelectorAll('.play.playing').length, toast: !document.querySelector('#toast').hidden, lit: document.querySelectorAll('.ch.said').length }));
  expect('a phrase plays, and its words light', s.playing === 1 && !s.toast && s.lit > 0, s);
  await page.goto(home + 'review.html', { waitUntil: 'load' }).catch(() => {});
  s = await page.evaluate(() => ({ cards: document.querySelectorAll('.card').length, home: (document.querySelector('#home') || {}).textContent }));
  expect('the review sheet opens too, with a way back', s.cards > 0 && !!s.home, s);
  expect('no script errors', !errors.length, errors);
  await browser.close();
  console.log(failures ? `offline: ${failures} failures` : 'offline: works without a connection');
  process.exit(failures ? 1 : 0);
})();
