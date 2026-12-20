// The parts of WCAG 2.2 at level AAA that a machine can measure, on every screen, in both colour
// schemes and both directions of the two languages:
//   - 1.4.6  every piece of text is at least 7:1 against what is behind it (4.5:1 from 24px up),
//            in every state: at rest, playing, chosen, and a button that cannot be pressed yet
//   - 1.4.11 every drawing that says something (a play mark, a star, a tab's picture) is at
//            least 3:1, and so is the mark on the tab that is showing
//   - 1.4.1  the tab that is showing and the choice that is made differ by more than hue
//   - 2.5.5  every control is at least 44 by 44 CSS px (a pad's play mark is judged as its pad,
//            which is what is pressed; a link inside a sentence is exempt)
//   - 2.4.13 the ring round the focused control is at least 2px thick and 3:1 against the page
//   - 2.4.12 nothing lies over the screen that scrolls, so the control with focus is never covered
//   - 2.3.3  with less motion asked for on the device (its setting for motion sickness), nothing
//            animates at all: no slide, no fade, no scale, through a whole journey. Without that
//            setting the motion is still small: a press may move something a finger's width at
//            most, for under half a second, once; nothing crosses the screen, turns or loops,
//            and nothing moves unless something was pressed
//   - 2.2.3  a message stays until the reader moves on: nothing leaves on a timer
//   - 1.4.8  sentences to read have 1.5 line spacing and lines of no more than 80 characters
//   - 1.4.12 with the reader's own text spacing, nothing runs out of its box or off the screen
//   - 2.4.10 every screen has a heading
// What no machine can judge is listed in CONTRIBUTING.md: a screen reader on a real phone, and
// how plainly the words read.
// Usage: node aaa.js
const { kit, launch, open, sleep, each } = require('./lib');

const pairs = kit.languages.flatMap(a => kit.languages.filter(b => b !== a).map(b => [a, b]));
const sizes = process.env.CI ? [[390, 844]] : [[390, 844], [320, 568], [1263, 724]];
let failures = 0, looked = 0;
function expect(what, ok, got) {
  if (!ok) { failures++; console.log('  FAIL ' + what + (got === undefined ? '' : '  (got ' + JSON.stringify(got) + ')')); }
}

// Runs in the page: everything on the screen now, measured.
const measure = () => {
  const lum = ([r, g, b]) => { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  // A colour as the screen shows it, whatever way the styles wrote it: it is drawn, and the dot is read back.
  const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const parse = s => {
    if (!s || s === 'none') return null;
    const m = /^rgba?\(([^)]+)\)$/.exec(s);
    if (m) { const p = m[1].split(/[\s,\/]+/).map(Number); return { rgb: p.slice(0, 3), a: p.length > 3 ? p[3] : 1 }; }
    dot.clearRect(0, 0, 1, 1); dot.fillStyle = '#000'; dot.fillStyle = s; dot.fillRect(0, 0, 1, 1);
    const d = dot.getImageData(0, 0, 1, 1).data;
    return { rgb: [d[0], d[1], d[2]], a: d[3] / 255 };
  };
  const over = (top, under) => top.rgb.map((c, i) => c * top.a + under[i] * (1 - top.a));
  // What is behind an element: its own ground, or the nearest one under it.
  const ground = el => {
    const layers = [];
    for (let a = el; a; a = a.parentElement) { const c = parse(getComputedStyle(a).backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a === 1) break; } }
    let under = [255, 255, 255];
    for (const layer of layers.reverse()) under = over(layer, under);
    return under;
  };
  const name = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : '');
  const scope = document.querySelector('dialog[open]') || document.body;
  const shown = el => { if (!scope.contains(el)) return false; const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(el).visibility !== 'hidden'; };
  const out = { text: [], drawings: [], small: [], long: [], tight: [], close: [], count: 0, hues: [] };
  // The colour of each group's tile on the list, for the check that every everyday group has its own.
  out.hues = [...document.querySelectorAll('#nav .ico')].filter(shown).map(el => (el.hasAttribute('style') ? 'own ' : 'kit ') + parse(getComputedStyle(el).backgroundColor).rgb.map(Math.round).join());

  // Text
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let node; (node = walker.nextNode());) {
    const el = node.parentElement;
    if (!node.nodeValue.trim() || seen.has(el) || !shown(el) || el.closest('script, style, .vh')) continue;
    const range = document.createRange(); range.selectNodeContents(node);
    if (![...range.getClientRects()].some(r => r.width > 1 && r.height > 1)) continue;
    seen.add(el);
    const s = getComputedStyle(el), fg = parse(s.color), bg = ground(el), size = parseFloat(s.fontSize);
    const got = ratio(over(fg, bg), bg), need = size >= 24 ? 4.5 : 7;
    out.count++;
    if (got < need) out.text.push([name(el), node.nodeValue.trim().slice(0, 24), +got.toFixed(2), need]);
  }
  // Drawings that say something
  for (const svg of scope.querySelectorAll('.play svg, .pin svg, .view svg, .ico svg, .now svg')) {
    if (!shown(svg)) continue;
    const s = getComputedStyle(svg), paint = parse(s.stroke !== 'none' ? s.stroke : s.fill) || parse(s.color), got = ratio(paint.rgb, ground(svg));
    out.count++;
    if (got < 3) out.drawings.push([name(svg.parentElement), +got.toFixed(2)]);
  }
  // Controls: as large as a fingertip
  for (const el of scope.querySelectorAll('button, a[href], select, textarea, [tabindex="0"]')) {
    if (!shown(el) || el.disabled) continue;
    if (el.matches('a') && el.closest('p, small') && getComputedStyle(el).display === 'inline') continue;
    if (el.matches('[role=region]')) continue;
    const judged = el.matches('.group li > .play') ? el.parentElement : el, r = judged.getBoundingClientRect();
    out.count++;
    if (r.width < 44 || r.height < 44) out.small.push([name(el), Math.round(r.width), Math.round(r.height)]);
  }
  // Sentences: room between the lines, and lines that end before they are too long to follow
  const sentences = '.lead, .note, .credit, .hint, .p-ask, .p-done p, .about p:not(.links):not(.vh), .none, #toast-text';
  for (const el of scope.querySelectorAll(sentences)) {
    if (!shown(el)) continue;
    const s = getComputedStyle(el), size = parseFloat(s.fontSize);
    // two in a row stand apart by half as much again as their lines do: three quarters of an em between their boxes
    const next = el.nextElementSibling;
    if (next && next.matches(sentences) && shown(next) && next.getBoundingClientRect().top - el.getBoundingClientRect().bottom < size * .75 - .5) out.close.push([name(el), Math.round(next.getBoundingClientRect().top - el.getBoundingClientRect().bottom)]);
    if (parseFloat(s.lineHeight) / size < 1.49) out.tight.push([name(el), +(parseFloat(s.lineHeight) / size).toFixed(2)]);
    // about half an em to a character, in these letters
    if (el.getBoundingClientRect().width / (size * .5) > 80) out.long.push([name(el), Math.round(el.getBoundingClientRect().width / (size * .5))]);
  }
  return out;
};

async function screens(page) {
  const q = sel => `document.querySelector(${JSON.stringify(sel)})`;
  return [
    ['the list of groups', []],
    ['a group', [`${q('#nav a[href="#sorry"]')}.click()`]],
    // (The page marks the words as the clip goes; here the clip is silent and still, so the page's
    // clock is stopped and the first words are marked by hand.)
    ['a group, with a phrase playing and half said', [`${q('#nav a[href="#stop"]')}.click()`, `window.requestAnimationFrame = () => 0`, `${q('#stop li .play')}.click()`,
      `document.querySelectorAll('#stop li .ch').forEach((c, i) => c.classList.toggle('said', i < 2))`]],
    ['a step, slowed, with its phrase starred', [`${q('#nav a[href="#atone"]')}.click()`, `${q('#atone .chip')}.click()`, `${q('#atone li .pin')}.click()`]],
    ['practice, the question', [`${q('button[data-view=practice]')}.click()`]],
    ['practice, the answer', [`${q('button[data-view=practice]')}.click()`, `${q('#p-show')}.click()`]],
    ['practice, done', [`${q('button[data-view=practice]')}.click()`, `while (!${q('#p-play')}.hidden) { ${q('#p-show')}.click(); ${q('#p-good')}.click(); }`]],
    ['the foot of the list', [`${q('main')}.scrollTop = 99999`]],
    ['About', [`${q('#about-open')}.click()`, `${q('#about-text')}.scrollTop = 99999`]],
    // (Offered here whether or not the kit has an address for it yet, so its sheet is always measured.)
    ['Suggest a phrase, said to have failed', [`${q('#suggest-open')}.hidden = false`, `${q('#suggest-open')}.click()`, `${q('#suggest-text')}.value = 'Мені соромно, і я не знаю, як це сказати.'`,
      `${q('#suggest-said')}.textContent = 'That did not send. Your words are still here. Check your connection and try again.'; ${q('#suggest-said')}.hidden = false`]],
    ['a message', [`${q('#toast-text')}.textContent = 'That clip did not play. Check your connection and try again.'; ${q('#toast')}.hidden = false`]],
  ];
}

(async () => {
  const browser = await launch();
  const windows = [false, true].flatMap(dark => sizes.flatMap(([w, h]) => pairs.map(([ui, learn]) => ({ dark, w, h, ui, learn }))));
  await each(windows, async ({ dark, w, h, ui, learn }) => {
    const where = `${w}x${h} ${ui}>${learn} ${dark ? 'dark' : 'light'}`;
    // A first visit, before and after the choices are made
    let page = await open(browser, { w, h, dark, ls: { ui, learn } });
    for (const [screen, acts] of [['a first visit', []], ['a first visit, chosen', [`document.querySelector('[data-set=me][data-value=f]').click()`, `document.querySelector('[data-set=you][data-value=m]').click()`]]]) {
      for (const act of acts) await page.evaluate(act);
      await sleep(60);
      const s = await page.evaluate(measure);
      looked += s.count;
      expect(`${where}, ${screen}: text is 7:1`, !s.text.length, s.text.slice(0, 4));
      expect(`${where}, ${screen}: controls are 44px`, !s.small.length, s.small.slice(0, 4));
      expect(`${where}, ${screen}: sentences have room`, !s.tight.length && !s.long.length && !s.close.length, s.tight.concat(s.long, s.close).slice(0, 4));
    }
    await page.done();
    for (const [screen, acts] of await screens()) {
      page = await open(browser, { w, h, dark, ls: { ui, learn, me: 'f', you: 'm', ours: 'twenty-and-back' } });
      for (const act of acts) { await page.evaluate(act); await sleep(40); }
      await sleep(80);
      const s = await page.evaluate(measure);
      looked += s.count;
      expect(`${where}, ${screen}: text is 7:1`, !s.text.length, s.text.slice(0, 4));
      if (/half said/.test(screen)) expect(`${where}, ${screen}: said and unsaid words are both on the screen`, await page.evaluate(() => document.querySelectorAll('#stop .ch.said').length === 2 && document.querySelectorAll('#stop .ch:not(.said)').length > 0 && !!document.querySelector('#stop .play.playing')));
      expect(`${where}, ${screen}: drawings are 3:1`, !s.drawings.length, s.drawings.slice(0, 4));
      if (screen === 'the list of groups') {
        const own = s.hues.filter(h => h.startsWith('own')), kit = s.hues.filter(h => h.startsWith('kit'));
        expect(`${where}: every everyday group has a colour of its own on the list, and the three steps share the kit's`, own.length === 8 && new Set(own).size === 8 && kit.length === 3 && new Set(kit).size === 1, s.hues);
      }
      expect(`${where}, ${screen}: controls are 44px`, !s.small.length, s.small.slice(0, 4));
      expect(`${where}, ${screen}: sentences have room`, !s.tight.length && !s.long.length && !s.close.length, s.tight.concat(s.long, s.close).slice(0, 4));
      // Every screen has a heading, and nothing lies over the screen that scrolls.
      const frame = await page.evaluate(() => {
        const seen = el => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
        const main = document.querySelector('main').getBoundingClientRect();
        const fixed = [...document.querySelectorAll('body *')].filter(el => seen(el) && !el.closest('dialog') && ['fixed'].includes(getComputedStyle(el).position)).map(el => el.className);
        const bars = [...document.querySelectorAll('.ours, .view')].filter(seen).map(el => el.getBoundingClientRect()).filter(r => r.top < main.bottom - 1 && r.bottom > main.top + 1).length;
        // (A heading kept for a screen reader and not drawn, as Practice's is on a short phone, is still the screen's heading.)
        const named = h => h.getClientRects().length > 0 && getComputedStyle(h).visibility !== 'hidden';
        return { heading: [...(document.querySelector('dialog[open]') || document).querySelectorAll('h1, h2')].some(named), fixed, bars, errors: 0 };
      });
      expect(`${where}, ${screen}: the screen has a heading`, frame.heading);
      expect(`${where}, ${screen}: nothing lies over the screen that scrolls`, !frame.fixed.length && !frame.bars, frame);
      expect(`${where}, ${screen}: no script errors`, !page.errors.length, page.errors);
      await page.done();
    }
  });

  // Every group marks the words said, and its play marks, in its own colour: each one is measured.
  for (const dark of [false, true]) {
    const page = await open(browser, { w: 390, h: 844, dark, ls: { ui: 'en', learn: 'uk', me: 'f', you: 'm' } });
    await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
    const bad = [];
    for (const id of kit.groups.map(g => g.id)) {
      const said = await page.evaluate(id => {
        const back = document.querySelector('.group.on .back'); if (back) back.click();
        document.querySelector('#nav a[href="#' + id + '"]').click();
        document.querySelector('#' + id + ' li .play').click();
        document.querySelectorAll('#' + id + ' li .ch').forEach((c, i) => c.classList.toggle('said', i < 1));
        return document.querySelectorAll('#' + id + ' .ch.said').length;
      }, id);
      const s = await page.evaluate(measure);
      looked += s.count;
      if (s.text.length || s.drawings.length || !said) bad.push([id, said].concat(s.text.slice(0, 2), s.drawings.slice(0, 2)));
    }
    expect(`${dark ? 'dark' : 'light'}: in every group, the words said and the play marks are clear in the group's own colour`, !bad.length, bad.slice(0, 4));
    await page.done();
  }

  // More than hue: the tab that is showing, and the choice that is made
  for (const dark of [false, true]) {
    const page = await open(browser, { w: 390, h: 844, dark, ls: { ui: 'en', learn: 'uk', me: 'f', you: 'm' } });
    // (The choice that is made is judged on a first visit, the one place the choices are buttons.)
    const first = await open(browser, { w: 390, h: 844, dark, ls: { ui: 'en', learn: 'uk' } });
    const choice = await first.evaluate(() => {
      const lum = ([r, g, b]) => { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
      const rgb = s => (/rgba?\(([^)]+)\)/.exec(s) || [0, ''])[1].split(/[\s,\/]+/).map(Number).slice(0, 3);
      document.querySelector('[data-set=me][data-value=f]').click();
      const chosen = document.querySelector('.seg button[aria-pressed=true]'), other = document.querySelector('.seg button[aria-pressed=false]');
      const x = lum(rgb(getComputedStyle(chosen).backgroundColor)), y = lum(rgb(getComputedStyle(other.parentElement).backgroundColor));
      return +((Math.max(x, y) + .05) / (Math.min(x, y) + .05)).toFixed(2);
    });
    await first.done();
    const s = await page.evaluate(() => {
      const lum = ([r, g, b]) => { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
      const rgb = s => (/rgba?\(([^)]+)\)/.exec(s) || [0, ''])[1].split(/[\s,\/]+/).map(Number);
      const ratio = (a, b) => { const x = lum(a.slice(0, 3)), y = lum(b.slice(0, 3)); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
      const bar = getComputedStyle(document.querySelector('#view')).backgroundColor;
      const mark = b => getComputedStyle(b, '::before').backgroundColor;
      const on = document.querySelector('#view button[aria-pressed=true]'), off = document.querySelector('#view button[aria-pressed=false]');
      return { tabMark: +ratio(rgb(mark(on)), rgb(bar)).toFixed(2), offMark: rgb(mark(off))[3] === 0 || mark(off) === 'rgba(0, 0, 0, 0)' };
    });
    s.choice = choice;
    expect(`${dark ? 'dark' : 'light'}: the tab that is showing wears a mark of 3:1 that the others do not`, s.tabMark >= 3 && s.offMark, s);
    expect(`${dark ? 'dark' : 'light'}: the choice that is made is filled, 3:1 against the one that is not`, s.choice >= 3, s);

    // The ring round the focused control, as keys move through a screen
    await page.evaluate(() => document.querySelector('button[data-view=list]').click());
    await page.evaluate(() => document.querySelector('#nav a[href="#sorry"]').click());
    const rings = [];
    for (let i = 0; i < 22; i++) {
      await page.keyboard.press('Tab');
      rings.push(await page.evaluate(() => {
        const lum = ([r, g, b]) => { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
        const rgb = s => (/rgba?\(([^)]+)\)/.exec(s) || [0, ''])[1].split(/[\s,\/]+/).map(Number).slice(0, 3);
        const el = document.activeElement, ringed = el.matches('.group li > .play') ? el.parentElement : el, s = getComputedStyle(ringed);
        const page = rgb(getComputedStyle(document.body).backgroundColor), ring = rgb(s.outlineColor);
        const x = lum(ring), y = lum(page), r = ringed.getBoundingClientRect(), main = document.querySelector('main').getBoundingClientRect();
        const inMain = ringed.closest('main'), top = document.querySelector('.group.on .top'), under = top && !ringed.closest('.top') ? top.getBoundingClientRect().bottom : main.top;
        // the ring itself: its width and how far it stands off, on every side, inside the window
        const reach = parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset);
        return { on: el.className || el.id || el.tagName, width: s.outlineStyle === 'none' ? 0 : parseFloat(s.outlineWidth), contrast: +((Math.max(x, y) + .05) / (Math.min(x, y) + .05)).toFixed(2),
          covered: !!inMain && (r.top < under - 1 || r.bottom > main.bottom + 1),
          clipped: r.left - reach < 0 || r.top - reach < 0 || r.right + reach > innerWidth || r.bottom + reach > innerHeight };
      }));
    }
    // (Past the last control, focus leaves the page for the browser's own bar: nothing to judge there.)
    const on = rings.filter(r => r.on !== 'BODY');
    const weak = on.filter(r => r.width < 2 || r.contrast < 3 || r.clipped), hidden = on.filter(r => r.covered);
    expect(`${dark ? 'dark' : 'light'}: the ring round the focused control is 2px thick, 3:1, and whole inside the window`, !weak.length, weak.slice(0, 3));
    expect(`${dark ? 'dark' : 'light'}: keys reach the pads, the starred phrase's bar and the tabs`, ['play', 'pin'].every(c => rings.some(r => String(r.on).includes(c))) && rings.some(r => /sign/.test(String(r.on))) && rings.some(r => r.on === 'BUTTON'), rings.map(r => r.on));
    expect(`${dark ? 'dark' : 'light'}: the control with focus is in view, with nothing over it`, !hidden.length, hidden.slice(0, 3));
    await page.done();
  }

  // Motion. First with less of it asked for: a whole journey, and nothing animates.
  {
    const page = await open(browser, { w: 390, h: 844, ls: { ui: 'en', learn: 'uk', me: 'f', you: 'm', ours: 'same-team' } });
    await page.evaluate(() => { window.__pictures = 0; if (document.startViewTransition) { const real = document.startViewTransition.bind(document); document.startViewTransition = cb => { window.__pictures++; return real(cb); }; } });
    const moving = () => page.evaluate(() => document.getAnimations().map(a => (a.animationName || a.transitionProperty || 'animation') + ' on ' + (a.effect && a.effect.target ? a.effect.target.className || a.effect.target.id || a.effect.target.tagName : '?') + ((a.effect && a.effect.pseudoElement) || '')));
    const at = sel => page.evaluate(sel => { const el = document.querySelector(sel); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
    const seen = [];
    let held = null;
    for (const sel of ['#nav a[href="#sorry"]', '#sorry li .play', '#sorry li .pin', '#sorry .chip', '#sorry .back', 'button[data-view=practice]', '#p-show', '#p-good', 'button[data-view=list]', '#about-open', '#about .sheet-top button']) {
      const [x, y] = await at(sel);
      await page.mouse.move(x, y); await page.mouse.down();
      await sleep(30);
      // a control that is held does not shrink under the finger
      const shape = await page.evaluate(sel => { const el = document.querySelector(sel), svg = el.querySelector('svg'); return [getComputedStyle(el).transform, svg ? getComputedStyle(svg).transform : 'none']; }, sel);
      if (shape.some(t => t !== 'none')) held = held || sel + ' ' + shape.join(' ');
      seen.push(...await moving());
      await page.mouse.up();
      for (const wait of [20, 60, 160]) { await sleep(wait); seen.push(...await moving()); }
    }
    expect('with less motion asked for, nothing animates through a whole journey', !seen.length, [...new Set(seen)].slice(0, 6));
    expect('a held control keeps its size', !held, held);
    expect('and a change of screen is not drawn as a moving picture', await page.evaluate(() => window.__pictures === 0), await page.evaluate(() => window.__pictures));
    expect('the journey ended where it should, with no script errors', await page.evaluate(() => document.documentElement.dataset.view === 'list' && !document.querySelector('#about').open) && !page.errors.length, page.errors);
    await page.done();
  }
  // Then with motion welcome: what moves is small, brief, and happens once.
  {
    const page = await open(browser, { w: 390, h: 844, motion: true, ls: { ui: 'en', learn: 'uk', me: 'f', you: 'm', ours: 'same-team' } });
    const judge = () => page.evaluate(() => document.getAnimations().map(a => {
      const t = a.effect.getComputedTiming(), bad = [];
      const who = (a.animationName || a.transitionProperty || 'animation') + ' on ' + (a.effect.target ? a.effect.target.className || a.effect.target.id || a.effect.target.tagName : '?') + (a.effect.pseudoElement || '');
      const timed = !a.timeline || a.timeline === document.timeline;
      if (t.iterations !== 1) bad.push('repeats');
      if (timed && typeof t.duration === 'number' && t.duration > 450) bad.push(t.duration + 'ms');
      for (const frame of a.effect.getKeyframes()) {
        for (const prop of ['translate', 'transform', 'scale', 'rotate']) {
          const v = frame[prop];
          if (!v || v === 'none') continue;
          // how far: every length in it, in px (a rem is 16); a share of the screen is too far by definition
          if (/%|vw|vh/.test(v)) bad.push(prop + ' ' + v);
          for (const m of v.matchAll(/(-?[\d.]+)(px|rem)/g)) if (Math.abs(parseFloat(m[1]) * (m[2] === 'rem' ? 16 : 1)) > 24) bad.push(prop + ' ' + v);
          if (prop === 'rotate' || /rotate|skew/.test(v)) bad.push(prop + ' ' + v);
          // a pressed control gives a little; nothing else changes size
          for (const m of v.matchAll(/scale\(([\d.]+)/g)) if (parseFloat(m[1]) < .9 || parseFloat(m[1]) > 1) bad.push(prop + ' ' + v);
          for (const m of v.matchAll(/matrix\(([\d.]+)/g)) if (parseFloat(m[1]) < .9 || parseFloat(m[1]) > 1) bad.push(prop + ' ' + v);
          if (prop === 'scale' && (parseFloat(v) < .9 || parseFloat(v) > 1)) bad.push(prop + ' ' + v);
        }
      }
      return { who, bad };
    }));
    expect('nothing moves when the page opens, before anything is pressed', !(await judge()).length, (await judge()).map(a => a.who));
    const at = sel => page.evaluate(sel => { const el = document.querySelector(sel); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
    const found = [], ran = new Set();
    for (const sel of ['#nav a[href="#sorry"]', '#sorry li .play', '#sorry .back', 'button[data-view=practice]', '#p-show', 'button[data-view=list]', '#about-open', '#about .sheet-top button']) {
      const [x, y] = await at(sel);
      await page.mouse.move(x, y); await page.mouse.down(); await sleep(40);
      for (const a of await judge()) { ran.add(a.who); if (a.bad.length) found.push(a.who + ': ' + a.bad.join(', ')); }
      await page.mouse.up();
      for (const wait of [30, 80]) { await sleep(wait); for (const a of await judge()) { ran.add(a.who); if (a.bad.length) found.push(a.who + ': ' + a.bad.join(', ')); } }
      await sleep(600);
    }
    expect('with motion welcome, what moves goes a finger\'s width at most, for under half a second, once, and never turns or zooms', !found.length, [...new Set(found)].slice(0, 5));
    // (So that this is not passing on an empty page: the screen's own picture and a press were both seen.)
    expect('and the check saw the motion it was judging', [...ran].some(w => /push|pop|fade/.test(w)) && [...ran].some(w => /transform|background/.test(w)), [...ran].slice(0, 8));
    expect('no script errors', !page.errors.length, page.errors);
    await page.done();
  }

  // A message stays until the reader moves on
  {
    const page = await open(browser, { w: 390, h: 844, ls: { ui: 'en', learn: 'uk', me: 'f', you: 'm' } });
    await page.evaluate(() => {
      document.querySelector('#nav a[href="#sorry"]').click();
      // a clip that cannot load
      HTMLMediaElement.prototype.play = function () { return Promise.reject(new Error('no clip')); };
      document.querySelector('#sorry li .play').click();
    });
    await sleep(6500);
    const still = await page.evaluate(() => !document.querySelector('#toast').hidden && document.querySelector('#toast-text').textContent.length > 10);
    expect('a message is still there after six seconds', still);
    const moved = await page.evaluate(() => { const b = document.querySelector('#toast-close').getBoundingClientRect(); return b.width >= 44 && b.height >= 44; });
    expect('it has a button to close it, as large as a fingertip', moved);
    await page.evaluate(() => document.querySelector('#toast-close').click());
    expect('and goes when that is pressed, leaving the bar as it was', await page.evaluate(() => document.querySelector('#toast').hidden && document.querySelector('.ours .none').getBoundingClientRect().height > 0));
    await page.done();
  }

  // The reader's own text spacing (1.4.12): nothing runs out of its box or off the screen
  for (const [ui, learn] of pairs) {
    const page = await open(browser, { w: 320, h: 568, ls: { ui, learn, me: 'f', you: 'm', ours: 'twenty-and-back' } });
    // (SPACING tries a wider letter spacing than the .12em the standard names: it stands in for another system's wider letters.)
    await page.addStyleTag({ content: '* { line-height: 1.5 !important; letter-spacing: ' + (process.env.SPACING || '.12em') + ' !important; word-spacing: .16em !important; } p { margin-bottom: 2em !important; }' });
    for (const [screen, acts] of (await screens()).filter(([name]) => !/message|half said/.test(name))) {
      await page.evaluate(() => { const d = document.querySelector('dialog[open]'); if (d) d.close(); document.querySelector('button[data-view=list]').click(); });
      for (const act of acts) { await page.evaluate(act); await sleep(40); }
      const cut = await page.evaluate(() => {
        const seen = el => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
        const out = [];
        if (document.documentElement.scrollWidth > innerWidth || document.querySelector('main').scrollWidth > document.querySelector('main').clientWidth + 1) out.push('scrolls sideways');
        for (const el of (document.querySelector('dialog[open]') || document.body).querySelectorAll('p, h1, h2, span, button, a, li, select')) {
          if (!seen(el) || el.closest('.vh')) continue;
          const s = getComputedStyle(el), r = el.getBoundingClientRect();
          if (r.right > innerWidth + 1 || r.left < -1) out.push('off screen: ' + (el.className || el.tagName));
          if (s.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1 && !el.matches('main, .pages, .about')) out.push('cut: ' + (el.className || el.id || el.tagName));
        }
        return [...new Set(out)];
      });
      expect(`320x568 ${ui}>${learn}, ${screen}, with wider text spacing: nothing is cut or off the screen`, !cut.length, cut.slice(0, 4));
    }
    await page.done();
  }

  await browser.close();
  console.log(failures ? `aaa: ${failures} failures` : `aaa: every measure holds (${looked} things measured)`);
  process.exit(failures ? 1 : 0);
})();
