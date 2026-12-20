// The page's promises, checked at every window size, for every pair of languages, in every state:
//   - the screen is laid out as an app's: the window itself never scrolls and nothing scrolls
//     sideways; the three tabs stay at the foot, and the starred phrase's bar sits on them
//   - a press on a group's name opens that group alone, at its top, and Back returns to the list
//   - what has to be at hand is in view without scrolling: every group's name on the list (in
//     a window as tall as a phone held upright, or wide and as tall as a laptop's), a practice
//     card's buttons, and the choices in the top right of a screen (except in the few windows
//     too small to hold a screen)
//   - no line mixes two languages' scripts
//   - a gendered phrase shows exactly the form that fits the speaker and the listener
//   - no control is off screen to the side, and the script throws no errors
// Every size is then checked again with wider letters, as another system's fonts would set them.
// Usage: node sweep.js
const { kit, launch, open, mixedLines, each } = require('./lib');

const only = process.env.ONLY && process.env.ONLY.split('x').map(Number);
// 375x553 and 390x664 are phones as a browser shows them, with its bars taking some of the height.
// 504x799 is a reader's own narrow window, in which the last group once sat under the bar.
const sizes = [[320, 568], [360, 640], [375, 553], [375, 667], [390, 664], [390, 844], [430, 932], [504, 799], [568, 320], [667, 375], [844, 390], [768, 1024],
  [820, 1180], [1024, 768], [1180, 820], [1288, 666], [1280, 720], [1500, 780], [1366, 768], [1440, 900], [1920, 1080]];
// In windows this small a card or the choices may need the screen scrolled: a 320 px wide phone, or a phone on its side.
const tooSmall = (w, h) => w < 352 || h < 400;
const pairs = kit.languages.flatMap(a => kit.languages.filter(b => b !== a).map(b => [a, b]));

(async () => {
  const browser = await launch();
  let failures = 0;
  // Where the checks run on every push the letters are the wider ones already.
  const windows = (process.env.CI ? [false] : [false, true]).flatMap(wide => sizes.flatMap(([w, h]) => pairs.map(([ui, learn]) => ({ wide, w, h, ui, learn }))))
    .filter(({ w, h }) => !only || (only[0] === w && only[1] === h));
  await each(windows, async ({ wide, w, h, ui, learn }) => {
    const page = await open(browser, { w, h, wide, ls: { ui, learn, me: 'f', you: 'm', ours: kit.groups[kit.groups.length - 1].phrases.slice(-1)[0] } });
    const found = await page.evaluate(async (mixedSource) => {
      const mixed = new Function('return (' + mixedSource + ')()');
      const out = [], root = document.documentElement, q = s => document.querySelector(s), qa = s => [...document.querySelectorAll(s)];
      const wait = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const seen = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const box = s => q(s).getBoundingClientRect(), board = q('main');
      const check = async name => {
        await wait();
        if (root.scrollHeight > innerHeight + 1 || scrollY || document.body.scrollTop) out.push(['the window scrolls', name]);
        if (root.scrollWidth > innerWidth || board.scrollWidth > board.clientWidth + 1) out.push(['scrolls sideways', name]);
        if (seen(q('#view')) && Math.abs(box('#view').bottom - innerHeight) > 1) out.push(['the tabs left the foot', name]);
        if (seen(q('.ours')) && (Math.abs(box('.ours').bottom - box('#view').top) > 1 || Math.abs(box('.ours').top - box('main').bottom) > 1)) out.push(['the bar left its place over the tabs', name]);
        if (mixed().length) out.push(['mixed', name + ': ' + mixed()[0]]);
        if (qa('button, select, a').filter(seen).some(el => { const r = el.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; })) out.push(['off screen', name]);
      };
      // In view without scrolling the screen: all of it inside the screen's own box, over the bar.
      const atHand = (sel, name) => {
        const r = box(sel), m = box('main');
        if (board.scrollTop || r.top < m.top - 1 || r.bottom > m.bottom + 1) out.push(['needs scrolling', name + ': ' + sel + ' ends ' + Math.round(r.bottom - m.bottom) + 'px below']);
      };
      await check('the list of groups');
      // Tall enough to be a phone held upright (from 796px: a reader's window was 799), or wide and as
      // tall as a laptop's window: every group's name is in view at once.
      if (innerHeight >= 796 || (innerWidth >= 704 && innerHeight >= 600)) atHand('#nav', 'the list of groups');
      for (const link of qa('#nav a')) {
        const group = q(link.getAttribute('href'));
        link.click();
        await check('group ' + group.id);
        const open = qa('.group').filter(seen).map(g => g.id).join();
        if (open !== group.id || seen(q('#nav'))) out.push(['did not open alone', group.id + ': showing ' + (open || 'no group') + (seen(q('#nav')) ? ' and the list' : '')]);
        if (board.scrollTop || group.getBoundingClientRect().top - box('main').top > 1) out.push(['did not open at its top', group.id]);
        group.querySelector('.back').click();
        await wait();
        if (!seen(q('#nav')) || qa('.group').some(seen)) out.push(['Back did not return to the list', group.id]);
      }
      q('button[data-view=practice]').click();
      await check('practice, first card');
      atHand('.acts', 'practice, first card');
      while (!q('#p-play').hidden) { q('#p-show').click(); q('#p-good').click(); }
      await check('practice, done');
      atHand('#p-all', 'practice, done');
      q('#p-all').click();
      while (!q('#p-play').hidden) { q('#p-show').click(); await check('practice answer: ' + q('#p-prompt').textContent); atHand('.acts', 'practice answer: ' + q('#p-prompt').textContent); q('#p-good').click(); }
      q('button[data-view=list]').click(); await check('the list again'); atHand('header .corner', 'the list');
      // The choices are the marks in the corner: a press turns one to the other.
      const pick = (which, value) => { if (root.dataset[which] !== value) q('header [data-toggle=' + which + ']').click(); };
      for (const me of 'mf') for (const you of 'mf') {
        pick('me', me); pick('you', you);
        await wait();
        for (const li of qa('.kit li[data-id]')) {
          const shown = [...li.querySelectorAll('.ph.tgt')].filter(p => getComputedStyle(p).display !== 'none');
          const right = shown.length === 1 && (!shown[0].dataset.speaker || shown[0].dataset.speaker === me) && (!shown[0].dataset.listener || shown[0].dataset.listener === you);
          if (!right) out.push(['wrong form', li.dataset.id + ' for ' + me + ' to ' + you]);
        }
      }
      return out;
    }, mixedLines.toString());
    const bad = found.filter(([kind]) => !(kind === 'needs scrolling' && tooSmall(w, h))).concat(page.errors.map(e => ['error', e]));
    const scrolls = found.filter(([kind]) => kind === 'needs scrolling').length;
    const note = wide ? ' (wider letters)' : '';
    if (bad.length) { failures += bad.length; console.log(`FAIL ${w}x${h} ${ui}>${learn}${note}`); bad.slice(0, 6).forEach(([kind, what]) => console.log(`     ${kind}: ${what}`)); }
    else if (scrolls) console.log(`     ${w}x${h} ${ui}>${learn}${note}: ${scrolls} states need scrolling (allowed: window too small)`);
    if (process.env.SHOW && scrolls) found.filter(([kind]) => kind === 'needs scrolling').forEach(([, what]) => console.log('        ' + what));
    await page.done();
  });
  await browser.close();
  console.log(failures ? `sweep: ${failures} failures` : `sweep: ${sizes.length} sizes x ${pairs.length} language pairs hold${process.env.CI ? '' : ', and again with wider letters'}`);
  process.exit(failures ? 1 : 0);
})();
