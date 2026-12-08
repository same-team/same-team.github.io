// A phone under a finger. On every phone size, in both directions, on every screen:
//   - nothing zooms on a double tap (every element asks the browser for taps and scrolling only)
//   - every control is as large to press as a fingertip, none lies over another, and the
//     buttons at the sides of a row can be pressed right up to the edge of the screen
//   - a press anywhere on a phrase's row, or on the starred phrase's bar, plays it; a press on
//     the star does not
//   - a ring is drawn round the focused control after a key press, and never after a touch
// A browser on a desk can check the rules the page sets. Only a phone shows how they feel.
// Usage: node touch.js
const { kit, launch, open, sleep } = require('./lib');

const sizes = [[320, 568], [375, 553], [390, 664], [390, 844], [430, 932]];
// A fingertip is about 44px. Where a layout has had to tighten to fit its screen, the menu's
// and the choices' buttons give up a little height, never more than this; and the two links
// at the foot of the screen are given 40, which is what the space round them allows.
const FINGER = 44, TIGHT = 38, FOOT = 40;
const pairs = kit.languages.flatMap(a => kit.languages.filter(b => b !== a).map(b => [a, b]));
let failures = 0;
function expect(what, ok, got) {
  if (!ok) { failures++; console.log('  FAIL ' + what + (got === undefined ? '' : '  (got ' + JSON.stringify(got) + ')')); }
}

// Runs in the page: what a finger meets.
const feel = () => {
  const W = innerWidth, H = innerHeight;
  const shown = el => el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden' && !el.disabled;
  const name = el => (el.id ? '#' + el.id : el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : el.tagName.toLowerCase());
  const mine = (el, x, y) => { const hit = document.elementFromPoint(x, y); return !!hit && (hit === el || el.contains(hit)); };
  // While About is open it is the whole screen: what lies behind it cannot be pressed.
  const over = document.querySelector('dialog[open]');
  // A control partly scrolled out of its box (in a window too small for a screen) is not judged.
  const whole = el => {
    const r = el.getBoundingClientRect();
    for (let a = el.parentElement; a; a = a.parentElement) {
      if (getComputedStyle(a).overflowY === 'visible') continue;
      const b = a.getBoundingClientRect();
      if (r.top < b.top - 1 || r.bottom > b.bottom + 1) return false;
    }
    return true;
  };
  const bar = document.querySelector('#view'), barTop = bar && bar.offsetParent !== null && getComputedStyle(bar).position === 'fixed' ? bar.getBoundingClientRect().top : H;
  const controls = [...(over || document).querySelectorAll('button, a[href], select')].filter(shown).filter(el => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < H && r.right > 0 && r.left < W && whole(el) && (el.closest('#view') || r.bottom <= barTop + 1);
  });
  const small = [], covered = [], edge = [];
  for (const el of controls) {
    const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    // how far from its middle a press still lands on it
    const reach = (dx, dy) => { let n = 0; for (let k = 1; k <= 30; k++) { if (mine(el, cx + dx * k, cy + dy * k)) n = k; else break; } return n; };
    const wide = reach(-1, 0) + reach(1, 0) + 1, tall = reach(0, -1) + reach(0, 1) + 1;
    if (Math.min(wide, tall) < 43) small.push([name(el), wide, tall]);
    // its own picture is its own to press: the middle, and just inside the middle of each side
    // (not the corners, which a round button does not have)
    const inset = Math.min(4, r.width / 4, r.height / 4);
    for (const [x, y] of [[cx, cy], [r.left + inset, cy], [r.right - inset, cy], [cx, r.top + inset], [cx, r.bottom - inset]]) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      if (!mine(el, x, y)) { const hit = document.elementFromPoint(x, y); covered.push([name(el), hit ? name(hit) : 'nothing']); break; }
    }
    // a button at the side of a phrase's row is pressable out to the screen's edge
    if (el.matches('.group.on li .play') && !mine(el, 2, cy)) edge.push([name(el), 'left']);
    if (el.matches('.group.on li .pin') && !mine(el, W - 2, cy)) edge.push([name(el), 'right']);
  }
  const zooms = [...document.querySelectorAll('body, body *')].filter(el => getComputedStyle(el).touchAction !== 'manipulation').map(name);
  return { small, covered, edge, zooms: [...new Set(zooms)].slice(0, 6), count: controls.length };
};

(async () => {
  const browser = await launch();
  let looked = 0;
  // Again with wider letters, as on a system whose fonts run wider than this one's (not on CI, which is one).
  for (const wide of process.env.CI ? [false] : [false, true]) for (const [w, h] of sizes) for (const [ui, learn] of pairs) {
    const ls = { ui, learn, me: 'm', you: 'f', ours: 'twenty-and-back' };
    const screens = [
      ['the menu', []],
      ['a group', [`document.querySelectorAll('#nav button')[4].click()`]],
      ['the last group', [`[...document.querySelectorAll('#nav button')].pop().click()`]],
      ['practice, answer showing', [`document.querySelector('[data-view=practice]').click()`, `document.querySelector('#p-show').click()`]],
      ['the choices', [`document.querySelector('#change').click()`]],
      ['About', [`document.querySelector('#about-open').click()`]],
    ];
    for (const [screen, acts] of screens) {
      const page = await open(browser, { w, h, ls, wide });
      for (const act of acts) { await page.evaluate(act); await sleep(120); }
      await sleep(250);
      const s = await page.evaluate(feel), where = `${w}x${h} ${ui}>${learn}${wide ? ' (wider letters)' : ''}, ${screen}`;
      const least = n => /^#(change|about-open)$/.test(n) ? FOOT : /^(button|\.odd|\.on)$/.test(n) ? TIGHT : FINGER;
      const tooSmall = s.small.filter(([n, wide, tall]) => Math.min(wide, tall) < least(n) - 1);
      expect(`${where}: every control is large enough to press`, !tooSmall.length, tooSmall.slice(0, 4));
      expect(`${where}: no control lies over another`, !s.covered.length, s.covered.slice(0, 4));
      expect(`${where}: a row's buttons can be pressed out to the screen's edge`, !s.edge.length, s.edge.slice(0, 4));
      expect(`${where}: nothing zooms on a double tap`, !s.zooms.length, s.zooms);
      looked += s.count;
      await page.done();
    }
  }

  // Pressing a row, the bar and the star
  for (const [ui, learn] of pairs) {
    const page = await open(browser, { w: 390, h: 844, ls: { ui, learn, me: 'm', you: 'f', ours: 'same-team' } });
    const where = `390x844 ${ui}>${learn}`;
    await page.evaluate(() => document.querySelectorAll('#nav button')[1].click());
    await sleep(300);
    const at = async sel => page.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.left, r.right, r.top, r.bottom]; }, sel);
    const playing = () => page.evaluate(() => [...document.querySelectorAll('.play.playing')].map(b => b.closest('.ours') ? 'bar' : b.closest('.group') ? 'row ' + [...b.closest('ul').children].indexOf(b.closest('li')) : 'card'));
    const quiet = () => page.evaluate(() => { const b = document.querySelector('.play.playing'); if (b) b.click(); document.querySelectorAll('.play.playing').length; });
    // the meaning, under the phrase
    // (a row holds a line for each form of a phrase; the one showing is the one to press)
    await page.evaluate(() => { const ph = [...document.querySelectorAll('.group.on li:nth-child(2) .ph.nat')].find(el => el.offsetParent); ph.id = 'meaning-to-press'; });
    let p = await at('#meaning-to-press');
    await page.mouse.click(p[0], p[1]);
    expect(`${where}: a press on a phrase's meaning plays that phrase`, (await playing()).join() === 'row 1', await playing());
    // the empty part of the row, between the words and the star
    await page.evaluate(() => { const b = document.querySelector('.play.playing'); if (b) b.blur(); });
    p = await at('.group.on li:nth-child(1)');
    const star = await at('.group.on li:nth-child(1) .pin');
    await page.mouse.click(star[2] - 6, p[5] - 3);
    expect(`${where}: a press on the row beside the words plays it`, (await playing()).join() === 'row 0', await playing());
    await page.mouse.click(star[0], star[1]);
    expect(`${where}: a press on the star gives the star, and plays nothing`, !(await playing()).length && await page.evaluate(() => document.querySelector('.group.on li .pin').getAttribute('aria-pressed')) === 'true', await playing());
    // the bar: its words, and its empty corner
    p = await at('.ours li .ph.tgt');
    await page.mouse.click(p[0], p[1]);
    expect(`${where}: a press on the bar's words plays the starred phrase`, (await playing()).join() === 'bar', await playing());
    const bar = await at('.ours');
    await page.evaluate(() => document.querySelector('.ours .play').click());
    await page.mouse.click(bar[3] - 4, bar[5] - 3);
    expect(`${where}: so does a press in the bar's corner`, (await playing()).join() === 'bar', await playing());
    // selecting a phrase's words is not a press
    await page.evaluate(() => { const b = document.querySelector('.play.playing'); if (b) b.click(); });
    const before = (await playing()).length;
    await page.evaluate(() => { const ph = document.querySelector('.group.on li:nth-child(3) .ph.tgt'), range = document.createRange(); range.selectNodeContents(ph); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range); ph.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    expect(`${where}: a press that selected the words plays nothing`, (await playing()).length === before, await playing());
    expect(`${where}: no script errors`, !page.errors.length, page.errors);
    await page.done();
  }

  // The ring round the focused control
  {
    const page = await open(browser, { w: 390, h: 844, ls: { ui: 'en', learn: 'uk', me: 'm', you: 'f' } });
    const ring = () => page.evaluate(() => { const el = document.activeElement, s = getComputedStyle(el); return { on: el.id || el.className || el.tagName, width: s.outlineStyle === 'none' ? 0 : parseFloat(s.outlineWidth) }; });
    const b = await page.evaluate(() => { const r = document.querySelectorAll('#nav button')[2].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await page.mouse.click(b[0], b[1]);
    await sleep(300);
    let s = await ring();
    expect('after a touch the control that took focus has no ring', s.on === 'back' && s.width === 0, s);
    await page.keyboard.press('Tab');
    s = await ring();
    expect('after the Tab key the focused control has its ring', s.width >= 2, s);
    await page.mouse.click(b[0], 300);
    await page.evaluate(() => document.querySelector('#back').click());
    await sleep(300);
    s = await ring();
    expect('and after the next touch it is gone again', s.width === 0, s);
    await page.done();
  }

  await browser.close();
  console.log(failures ? `touch: ${failures} failures` : `touch: every control answers a finger (${looked} looked at)`);
  process.exit(failures ? 1 : 0);
})();
