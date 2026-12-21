// Shared by the browser checks: find Chrome, open the built page silently, seed the saved choices.
const fs = require('fs'), path = require('path'), os = require('os'), util = require('util');
const { AsyncLocalStorage } = require('async_hooks');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file://' + path.join(ROOT, 'index.html');
const kit = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/kit.json'), 'utf8'));

// Set CHROME to the browser's path if it is not in one of the usual places.
function chrome() {
  const places = [process.env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'];
  const found = places.find(p => p && fs.existsSync(p));
  if (!found) throw new Error('No Chrome found. Set CHROME=/path/to/chrome');
  return found;
}

// The checks never make a sound: the browser is muted and given no audio output at all (a clip
// then plays against the browser's own clock, so a check of playback does not depend on what
// this machine's speakers are doing), and unless a check is about playback itself, playing and
// speaking do nothing at all.
async function launch({ playback = false } = {}) {
  // (Several windows are open at once, and none of them is in front: none may be slowed for it.)
  const browser = await puppeteer.launch({ executablePath: chrome(), headless: 'new', args: ['--mute-audio', '--disable-audio-output', '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'].concat(process.env.CI ? ['--no-sandbox'] : []) });
  browser.silent = !playback;
  return browser;
}

// A fresh visitor with these saved choices, at this window size.
// `wide` stands in for a system whose letters run wider than this one's (Linux, where the same
// checks run on every push): text that only just fits here will not fit there.
// `motion` leaves the page's few moving moments on (a group sliding in, an answer arriving). The
// checks judge where things come to rest, so they ask for none, as a reader can; a check that
// is about motion itself asks for it.
// `slow` runs the page's processor that many times slower, as a cheap phone's, from before it loads:
// a page drawn before its script has run is caught there, whatever this machine's speed.
async function open(browser, { w, h, dpr = 1, ls = {}, dark = false, nojs = false, print = false, file = 'index.html', wide = false, motion = false, slow = 0 } = {}) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(String(e)));
  // Every window acts as the one in front, so a focused control is drawn focused (with its ring)
  // whichever of the open windows the browser itself would call active.
  const cdp = await page.createCDPSession();
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  if (slow) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
  await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr });
  // The medium (screen or print), light or dark, and less motion or not, in one call: set apart,
  // each call undoes the other, and print was quietly the screen.
  await cdp.send('Emulation.setEmulatedMedia', { media: print ? 'print' : '', features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: motion ? 'no-preference' : 'reduce' }] });
  if (nojs) await page.setJavaScriptEnabled(false);
  if (browser.silent) await page.evaluateOnNewDocument(() => {
    HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
    if (window.speechSynthesis) speechSynthesis.speak = function () {};
  });
  // WIDE sets how much wider. The default is what Linux was seen to add to this system's letters, found the
  // hard way twice: at .06em a word that filled its column here still passed and ran past it there, and at
  // .08em a group's name that wraps there did not wrap here.
  if (wide) await page.evaluateOnNewDocument(by => {
    const style = document.createElement('style');
    style.textContent = 'body, button, select { letter-spacing: ' + by + ' !important; }';
    new MutationObserver((_, seen) => { if (document.head) { document.head.appendChild(style); seen.disconnect(); } }).observe(document, { childList: true, subtree: true });
  }, process.env.WIDE || '.1em');
  // For rest(), below: is a step through the browser's history still on its way? (history.back() lands a moment later.)
  await page.evaluateOnNewDocument(() => {
    let steps = 0;
    for (const name of ['back', 'forward', 'go']) { const real = history[name]; history[name] = function () { steps++; return real.apply(this, arguments); }; }
    addEventListener('popstate', () => { steps = Math.max(0, steps - 1); }, true);
    window.__landed = () => steps === 0;
  });
  await page.evaluateOnNewDocument(saved => {
    if (sessionStorage.getItem('seeded')) return;
    for (const k in saved) localStorage.setItem(k, saved[k]);
    sessionStorage.setItem('seeded', '1');
  }, ls);
  await page.goto('file://' + path.join(ROOT, file), { waitUntil: 'load' });
  page.done = () => ctx.close();
  return page;
}

// Runs in the page: the lines that mix Cyrillic and Latin letters. Each language keeps to its own line.
// A line is what the eye reads as one: a block of text, or two blocks laid side by side, one in
// each script (a link's two words in a row, a heading in two columns).
function mixedLines() {
  const seen = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const inline = el => /^inline/.test(getComputedStyle(el).display);
  // (Letters by their script: signs such as × in "1×" are neither.)
  const cyrillic = t => /\p{Script=Cyrillic}/u.test(t), latin = t => /\p{Script=Latin}/u.test(t);
  const out = [...document.querySelectorAll('body *')]
    .filter(el => seen(el) && !el.closest('select, script') && !inline(el) && ![...el.children].some(c => seen(c) && !inline(c)))
    .map(el => el.innerText || '')
    .filter(text => cyrillic(text) && latin(text));
  for (const el of document.querySelectorAll('body *')) {
    if (!seen(el) || el.closest('select, script')) continue;
    const parts = [...el.children].filter(c => seen(c) && cyrillic(c.innerText || '') !== latin(c.innerText || ''));
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      if (cyrillic(parts[i].innerText) === cyrillic(parts[j].innerText)) continue;
      const a = parts[i].getBoundingClientRect(), b = parts[j].getBoundingClientRect();
      if (Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(a.height, b.height) / 2) out.push(parts[i].innerText.trim() + ' | ' + parts[j].innerText.trim());
    }
  }
  return out;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
// Wait until the page is at rest: no step through the browser's history still on its way, and no
// change of screen still being drawn (a view transition's picture lies over the page while it
// runs). It waits for that and no longer, however busy the machine: a fixed wait is either too
// short on a busy one or too long on every other.
const rest = page => page.waitForFunction(() => {
  let moving = false;
  try { moving = document.documentElement.matches(':active-view-transition'); } catch (e) {}
  return !moving && (!window.__landed || window.__landed());
}, { polling: 'raf', timeout: 10000 }).catch(() => {}).then(() => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))));

// A check's windows are independent of one another, so several are open at once: JOBS of them
// (JOBS=1 opens one at a time). Each one's lines are held back and printed together, in the
// order the windows were listed, so the report reads the same however they were run.
const JOBS = Math.max(1, Number(process.env.JOBS) || Math.min(6, Math.floor(os.cpus().length / 2)));
const held = new AsyncLocalStorage(), say = console.log;
console.log = (...args) => { const lines = held.getStore(); if (lines) lines.push(util.format(...args)); else say(...args); };
async function each(items, task, jobs = JOBS) {
  const logs = [];
  let next = 0, printed = 0;
  const flush = () => { while (logs[printed] && logs[printed].done) logs[printed++].forEach(line => say(line)); };
  const worker = async () => {
    while (next < items.length) {
      const i = next++, lines = logs[i] = [];
      try { await held.run(lines, () => task(items[i], i)); } finally { lines.done = true; flush(); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(jobs, items.length) }, worker));
}

module.exports = { ROOT, PAGE, kit, launch, open, mixedLines, sleep, rest, each, JOBS };
