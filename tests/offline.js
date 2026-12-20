// With no connection, after one visit: the page opens, every clip is there, and a clip plays.
// A page opened from a folder cannot keep anything, so this check serves the folder over http
// from inside itself, visits once, then shuts the server and visits again.
// While the server is up it also publishes a new version, to see that a page left open starts
// again as that version when it comes back to the front, once and not over and over.
// Usage: node offline.js
const fs = require('fs'), path = require('path'), http = require('http');
const { ROOT, launch, sleep } = require('./lib');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };
// The version the server says is published, when it is not the one in the folder.
let published = null;
// A publish gone wrong: a new keeper, and one clip answered with nothing, as GitHub Pages once did.
let broken = null;
let failures = 0;
function expect(what, ok, got) {
  if (!ok) failures++;
  console.log((ok ? '  ok   ' : '  FAIL ') + what + (ok || got === undefined ? '' : '  (got ' + JSON.stringify(got) + ')'));
}

(async () => {
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html');
    const file = path.join(ROOT, name);
    if (name === '/version.txt' && published) { res.writeHead(200, { 'Content-Type': TYPES['.txt'] }); return res.end(published + '\n'); }
    if (broken && name === '/sw.js') { res.writeHead(200, { 'Content-Type': TYPES['.js'] }); return res.end(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').replace("'same-team-", "'same-team-broken-")); }
    if (broken && name === '/' + broken) { res.writeHead(200, { 'Content-Type': TYPES['.mp3'] }); return res.end(); }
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
  // (As in the other checks: with less motion asked for, a press changes the screen at once.)
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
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

  console.log('A new version that does not arrive whole');
  broken = clips[0];
  let s = await page.evaluate(async clip => {
    const reg = await navigator.serviceWorker.getRegistration();
    const before = (await caches.keys()).filter(n => n.startsWith('same-team-'));
    const ended = new Promise(done => {
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w.addEventListener('statechange', () => { if (w.state !== 'installing') done(w.state); });
      }, { once: true });
      setTimeout(() => done('no new version seen'), 15000);
    });
    await reg.update().catch(() => {});
    const state = await ended;
    const after = (await caches.keys()).filter(n => n.startsWith('same-team-'));
    const bytes = (await (await fetch(clip)).arrayBuffer()).byteLength;
    return { state, same: JSON.stringify(before) === JSON.stringify(after), after, bytes };
  }, broken);
  expect('it is refused, and nothing half kept is left', s.state === 'redundant' && s.same, s);
  expect('the clip that came empty still plays from what was kept', s.bytes === fs.statSync(path.join(ROOT, broken)).size, s.bytes);
  broken = null;

  console.log('A page left open, when a new version is published');
  const front = () => page.evaluate(() => { window.__same = true; document.dispatchEvent(new Event('visibilitychange')); });
  const mine = await page.evaluate(() => document.querySelector('#version').textContent);
  expect('the page says which version it is, and it is the one in version.txt', mine === fs.readFileSync(path.join(ROOT, 'version.txt'), 'utf8').trim() && /^\d{4}\.\d{4}$/.test(mine), mine);
  await front(); await sleep(700);
  expect('coming to the front with nothing new published changes nothing', await page.evaluate(() => window.__same === true));
  published = '0000.0001';
  await front();
  let again = await page.waitForFunction(() => !window.__same && document.readyState === 'complete', { timeout: 8000 }).then(() => true, () => false);
  expect('coming to the front after a new version is published starts the page again', again);
  await front(); await sleep(900);
  expect('and it asks once for each version: a network that still hands out the old page is not asked twice', await page.evaluate(() => window.__same === true));
  published = null;

  // (The browser's idle connections are cut first: closing waits for every one of them, which is a minute.)
  const closed = new Promise(r => server.close(r));
  server.closeAllConnections();
  await closed;

  console.log('With the server gone');
  await page.reload({ waitUntil: 'load' }).catch(() => {});
  s = await page.evaluate(() => ({ groups: document.querySelectorAll('#nav a').length, chosen: document.documentElement.classList.contains('chosen') }));
  expect('the page opens', s.groups > 0 && s.chosen, s);
  s = await page.evaluate(async list => {
    const here = await Promise.all(list.map(clip => fetch(clip).then(r => r.ok && r.arrayBuffer()).then(b => !!(b && b.byteLength), () => false)));
    return list.filter((clip, i) => !here[i]);
  }, clips);
  expect('every clip is there', !s.length, s.slice(0, 3));
  s = await page.evaluate(async clip => {
    const r = await fetch(clip, { headers: { Range: 'bytes=100-299' } });
    return { status: r.status, range: r.headers.get('Content-Range'), bytes: (await r.arrayBuffer()).byteLength };
  }, clips[0]);
  expect('part of a clip is given as a part, as a phone asks for it', s.status === 206 && /^bytes 100-299\/\d+$/.test(s.range) && s.bytes === 200, s);
  await page.evaluate(() => { document.querySelector('#nav a[href="#sorry"]').click(); document.querySelector('.group.on li .play').click(); });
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
