// Nothing moves under the reader. Pointing at a control, pressing it, focusing it or switching it
// on changes colour at most: never the weight or size of type, and never where anything sits.
//   - loading the page causes no layout shift, even on a phone slow enough to draw it before its script runs
//   - hover, press and focus on every control leave every box and every font as they were
//   - switching something on (the star, a phrase playing, the pace, a practice answer, a choice
//     in the corner, a message) moves nothing outside the part whose content it changes; opening a
//     group changes the screen over the bar and the tabs and moves neither of those
// Usage: node still.js          SHOW=1 lists every moved element
const lib = require('./lib'), { launch, sleep, rest, each } = lib;
// This check is about motion: it loads the page with its moving moments on, to see that none of
// them runs when the page loads, and then switches them off itself to compare positions.
const open = (browser, scene) => lib.open(browser, { ...scene, motion: true });

const me = { ui: 'en', learn: 'uk', me: 'm', you: 'f' };
let failures = 0;
function expect(what, moved) {
  if (moved.length) failures++;
  console.log((moved.length ? '  FAIL ' : '  ok   ') + what + (moved.length ? '  (' + moved.length + ' moved, first: ' + moved[0] + ')' : ''));
  if (process.env.SHOW) moved.slice(1, 12).forEach(m => console.log('         ' + m));
}

// Runs in the page: where every visible element sits and how its type is set. The check turns
// off the small scale a pressed button takes for a moment: it is drawn over the layout and moves nothing.
function snapshot() {
  const out = {}, name = el => {
    const parts = [];
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      parts.unshift(e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.classList[0] ? '.' + e.classList[0] : '') + ':' + [...e.parentElement.children].indexOf(e));
      if (e.id) break;
    }
    return parts.join('>');
  };
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('script, select option') || el.classList.contains('ch') || !el.getClientRects().length) continue;
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    out[name(el)] = { box: [r.left, r.top, r.width, r.height].map(n => n.toFixed(1)).join(' '), type: [s.fontWeight, s.fontSize, s.letterSpacing, s.fontStyle, s.lineHeight, s.borderTopWidth, s.paddingLeft].join(' '), el };
  }
  return out;
}
// What differs between the held snapshot and now, leaving out anything inside `except`.
function differ(except) {
  const was = window.__held, now = window.__snap(), out = [];
  let compared = 0;
  for (const key in was) {
    // An element that was replaced is judged by where its replacement sits.
    if (!now[key] || (except && (was[key].el.closest(except) || now[key].el.closest(except)))) continue;
    compared++;
    if (was[key].box !== now[key].box) out.push(key + ' box ' + was[key].box + ' -> ' + now[key].box);
    else if (was[key].type !== now[key].type) out.push(key + ' type ' + was[key].type + ' -> ' + now[key].type);
  }
  // A check that compared next to nothing has lost its subject, and would pass on anything.
  if (compared < 8) out.push('only ' + compared + ' elements were left to compare');
  return out;
}

async function ready(page) {
  if (!page.still) await page.addStyleTag({ content: '* { transform: none !important; transition: none !important; animation: none !important; } ::view-transition-group(*), ::view-transition-image-pair(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; }' });
  // A press in these checks is held and let go without counting as a click.
  if (!page.still) await page.evaluate(() => window.addEventListener('click', e => { if (window.__pressing) { e.stopPropagation(); e.preventDefault(); } }, true));
  page.still = true;
  await page.evaluate('window.__snap = ' + snapshot.toString() + '; window.__diff = ' + differ.toString());
}
const hold = page => page.evaluate(() => { window.__held = window.__snap(); });
const diff = (page, except) => page.evaluate(e => window.__diff(e), except || null);

// The page changes nothing on a timer when a control is pointed at, pressed or focused, and these
// checks have turned its motion off, so what it will look like is drawn by the second frame.
const drawn = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
// Hover, press and focus on every control in view.
async function touch(page, name) {
  await ready(page);
  await page.mouse.move(1, 1);
  await sleep(250);
  await rest(page);
  const spots = await page.evaluate(() => [...document.querySelectorAll('button, a, select, li[data-id] .ph.tgt')]
    .filter(el => { const r = el.getBoundingClientRect(); return r.width && r.height && !el.disabled && (!document.querySelector('dialog[open]') || el.closest('dialog')); })
    .filter(el => { const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!hit && el.contains(hit); })
    .map((el, i) => { el.dataset.spot = i; const r = el.getBoundingClientRect(); return { i, x: r.left + r.width / 2, y: r.top + r.height / 2, what: (el.id ? '#' + el.id : el.className || el.tagName) }; }));
  const moved = [];
  for (const spot of spots) {
    await hold(page);
    await page.mouse.move(spot.x, spot.y); await drawn(page);
    (await diff(page)).forEach(m => moved.push('hover ' + spot.what + ': ' + m));
    await page.evaluate(() => { window.__pressing = true; });
    await page.mouse.down(); await drawn(page);
    (await diff(page)).forEach(m => moved.push('press ' + spot.what + ': ' + m));
    await page.mouse.up(); await page.evaluate(() => { window.__pressing = false; });
    await page.mouse.move(1, 1); await drawn(page);
    await page.evaluate(i => { const el = document.querySelector('[data-spot="' + i + '"]'); if (el.focus) el.focus(); }, spot.i); await drawn(page);
    (await diff(page)).forEach(m => moved.push('focus ' + spot.what + ': ' + m));
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
  }
  const gone = await page.evaluate(() => [...document.querySelectorAll('[data-spot]')].filter(el => !el.getClientRects().length).length);
  if (gone || !spots.length) moved.push((gone || 'all') + ' of the controls are no longer showing: the check changed the screen');
  if (!await page.evaluate(() => !!window.__snap)) moved.push('the page was left: a press went somewhere');
  await page.evaluate(() => document.querySelectorAll('[data-spot]').forEach(el => el.removeAttribute('data-spot')));
  expect(`${name}: hover, press and focus on ${spots.length} controls`, moved);
}
// One switch: do it, and see that nothing outside `except` moved.
async function flip(page, name, action, except) {
  await ready(page);
  await page.mouse.move(1, 1);
  await sleep(250);
  await rest(page);
  await hold(page);
  await page.evaluate(action);
  await sleep(350);
  await rest(page);
  expect(name, await diff(page, except));
}
const shifts = page => page.evaluate(() => new Promise(done => {
  let total = 0;
  new PerformanceObserver(list => list.getEntries().forEach(e => { total += e.value; })).observe({ type: 'layout-shift', buffered: true });
  setTimeout(() => done(total ? ['layout shift of ' + total.toFixed(4)] : []), 600);
}));

(async () => {
  const browser = await launch();
  // Each window size is checked in three pages, a first visit, a return visit walked through every
  // screen, and a count; they and the review sheet are independent, and run side by side.
  const parts = {
    // On a slow phone the page may be drawn before its script has run: it must not move when the script comes.
    async slow(w, h) {
      for (const [visit, ls] of [['a first visit', {}], ['a return visit', { ...me, ours: 'same-team' }]]) {
        const page = await open(browser, { w, h, ls, slow: 16 });
        // (So slow, the browser may draw the page part read. Nothing the kit draws moves when the
        // rest arrives: the tabs keep their height and their halves, and the bar over them keeps
        // their room. A shift under 0.002 is allowed for what a browser itself may do; the faults
        // this caught were 0.005 to 0.05.)
        expect(`${visit} on a slow phone loads without a shift`, (await shifts(page)).filter(m => parseFloat(m.split(' ').pop()) >= .002));
        await page.done();
      }
    },
    async first(w, h) {
      console.log(`${w}x${h}`);
      const page = await open(browser, { w, h });
      expect('a first visit loads without a shift', await shifts(page));
      await touch(page, 'the first screen');
      await flip(page, 'choosing who is speaking moves nothing', () => document.querySelector('[data-set=me][data-value=f]').click(), '.seg');
      await flip(page, 'nor does choosing who is listening', () => document.querySelector('[data-set=you][data-value=m]').click(), '.seg');
      await page.done();
    },
    async journey(w, h) {
      const page = await open(browser, { w, h, ls: { ...me, ours: 'same-team', practice: JSON.stringify({ 'uk:thank-you': [1, 1, 1] }) } });
      const fading = () => page.evaluate(() => document.getAnimations().map(a => (a.transitionProperty || a.animationName) + ' on ' + (a.effect.target.id || a.effect.target.className || a.effect.target.tagName)));
      expect('a return visit loads with nothing fading: the page is drawn once', await fading());
      expect('and without a shift', await shifts(page));
      await page.evaluate(() => new Promise(r => { window.dispatchEvent(new Event('resize')); requestAnimationFrame(() => requestAnimationFrame(r)); }));
      expect('laying the window out again fades nothing either', await fading());
      await touch(page, 'the list of groups');
      await flip(page, 'opening a group moves neither the bar nor the tabs', () => document.querySelector('#nav a[href="#calm"]').click(), 'main');
      await touch(page, 'a group');
      await flip(page, 'a phrase playing moves nothing', () => document.querySelector('.group.on li .play').click());
      for (const pace of ['0.75×', '1×']) await flip(page, 'nor does stepping the pace to ' + pace, () => document.querySelector('.group.on [data-slow]').click());
      await page.evaluate(() => document.querySelector('.group.on li .play').click());
      await flip(page, 'starring a phrase moves nothing in the group', () => document.querySelector('.group.on li:nth-child(2) .pin').click(), '.ours ul, .ours .none');
      await flip(page, 'taking the star off moves nothing in the group', () => document.querySelector('.group.on li:nth-child(2) .pin').click(), '.ours ul, .ours .none');
      await flip(page, 'Back moves neither the bar nor the tabs', () => document.querySelector('.group.on .back').click(), 'main');
      await flip(page, 'going to Practice leaves the bar and the tabs where they were', () => document.querySelector('button[data-view=practice]').click(), 'main');
      await touch(page, 'a practice card');
      await flip(page, 'showing the answer leaves the card and its buttons where they were', () => document.querySelector('#p-show').click(), '#p-row, #p-ask, .acts > *');
      await touch(page, 'a practice answer');
      await flip(page, 'the next card leaves the card and its buttons where they were', () => document.querySelector('#p-good').click(), '.card > *, .acts > *, .prog');
      await flip(page, 'back to Phrases leaves the bar and the tabs where they were', () => document.querySelector('button[data-view=list]').click(), 'main');
      await flip(page, 'a message takes the place of the starred phrase and moves nothing else', () => { document.querySelector('#toast-text').textContent = 'That clip did not play. Check your connection and try again.'; document.querySelector('#toast').hidden = false; }, '.ours > *');
      await flip(page, 'closing it puts the bar back as it was', () => document.querySelector('#toast-close').click(), '.ours > *');
      await flip(page, 'a choice made in the corner moves nothing but the words it changes', () => document.querySelector('header [data-toggle=you]').click(), '.sign, .ours ul');
      await page.evaluate(() => document.querySelector('#about-open').click());
      await sleep(450);
      await touch(page, 'About');
      await page.done();
    },
    async count(w, h) {
      const page = await open(browser, { w, h, ls: me });
      await page.evaluate(() => { document.querySelector('button[data-view=practice]').click(); document.querySelector('#p-show').click(); });
      await flip(page, 'the count of phrases waiting appears without moving the label beside it', () => document.querySelector('#p-good').click(), 'main, #due');
      await page.done();
    },
    async review() {
      const page = await open(browser, { w: 390, h: 844, file: 'review.html', ls: { 'review-lang': 'uk' } });
      console.log('The review sheet');
      await flip(page, 'answering moves nothing', () => document.querySelector('.card .row button').click());
      await page.done();
    },
  };
  const runs = [[390, 844], [1440, 900]].flatMap(([w, h]) => ['first', 'slow', 'journey', 'count'].map(part => [part, w, h])).concat([['review']]);
  await each(runs, ([part, w, h]) => parts[part](w, h));
  await browser.close();
  console.log(failures ? `still: ${failures} failures` : 'still: nothing moves');
  process.exit(failures ? 1 : 0);
})();
