// Shared by the browser checks: find Chrome, open the built page silently, seed the saved choices.
const fs = require('fs'), path = require('path');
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
  const browser = await puppeteer.launch({ executablePath: chrome(), headless: 'new', args: ['--mute-audio', '--disable-audio-output', '--autoplay-policy=no-user-gesture-required'].concat(process.env.CI ? ['--no-sandbox'] : []) });
  browser.silent = !playback;
  return browser;
}

// A fresh visitor with these saved choices, at this window size.
// `wide` stands in for a system whose letters run wider than this one's (Linux, where the same
// checks run on every push): text that only just fits here will not fit there.
// `motion` leaves the page's few moving moments on (a group sliding in, an answer arriving). The
// checks judge where things come to rest, so they ask for none, as a reader can; a check that
// is about motion itself asks for it.
async function open(browser, { w, h, dpr = 1, ls = {}, dark = false, nojs = false, print = false, file = 'index.html', wide = false, motion = false } = {}) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(String(e)));
  await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: motion ? 'no-preference' : 'reduce' }]);
  if (print) await page.emulateMediaType('print');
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
function mixedLines() {
  const seen = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const inline = el => /^inline/.test(getComputedStyle(el).display);
  return [...document.querySelectorAll('body *')]
    .filter(el => seen(el) && !el.closest('select, script') && !inline(el) && ![...el.children].some(c => seen(c) && !inline(c)))
    .map(el => el.innerText || '')
    .filter(text => /[\u0400-\u04FF]/.test(text) && /[A-Za-z\u00C0-\u024F]/.test(text));
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = { ROOT, PAGE, kit, launch, open, mixedLines, sleep };
