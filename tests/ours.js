// On a phone the starred phrase is a bar across the top of every screen. Two promises, checked
// for every phrase in the kit, in both directions, at every phone size, and again with wider letters:
//   - inside a group and in practice the bar keeps one height, whatever is starred and when
//     nothing is, so giving or taking a star moves nothing
//   - the phrase in it is never cut short
// A window too narrow for a screen may let the bar grow; it still never cuts the phrase.
// Usage: node ours.js
const { kit, launch, open, sleep } = require('./lib');

const sizes = [[320, 568], [360, 640], [375, 553], [375, 667], [390, 664], [390, 844], [430, 932]];
const tooSmall = (w, h) => w < 352 || h < 384;
const pairs = kit.languages.flatMap(a => kit.languages.filter(b => b !== a).map(b => [a, b]));
const longest = kit.groups.flatMap(g => g.phrases);
let failures = 0;
function expect(what, ok, got) {
  if (!ok) { failures++; console.log('  FAIL ' + what + (got === undefined ? '' : '  (got ' + JSON.stringify(got) + ')')); }
}

(async () => {
  const browser = await launch();
  let checked = 0;
  for (const wide of process.env.CI ? [false] : [false, true]) for (const [w, h] of sizes) for (const [ui, learn] of pairs) {
    const page = await open(browser, { w, h, wide, ls: { ui, learn, me: 'm', you: 'f' } });
    const where = `${w}x${h} ${ui}>${learn}${wide ? ' (wider letters)' : ''}`;
    const r = await page.evaluate(async () => {
      const q = s => document.querySelector(s), qa = s => [...document.querySelectorAll(s)];
      const wait = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const bar = q('.ours'), height = () => Math.round(bar.getBoundingClientRect().height * 10) / 10;
      const said = () => qa('.ours .ph.tgt').find(e => getComputedStyle(e).display !== 'none');
      const cut = () => { const s = said(); return !s || s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1; };
      const out = { moved: [], cut: [], top: getComputedStyle(bar).position + ' ' + Math.round(bar.getBoundingClientRect().top), count: 0 };
      // Nothing starred: the bar is there all the same, and this is the height it keeps.
      qa('#nav button')[0].click(); await wait();
      out.empty = height();
      out.prompt = getComputedStyle(q('.ours .none')).display !== 'none';
      q('#back').click(); await wait();
      for (const b of qa('#nav button')) {
        b.click(); await wait();
        for (const li of qa('.group.on li[data-id]')) {
          li.querySelector('.pin').click(); await wait();
          out.count++;
          if (height() !== out.empty) out.moved.push(li.dataset.id + ' ' + height());
          if (cut()) out.cut.push(li.dataset.id);
        }
        q('#back').click(); await wait();
        // On the menu the bar is as tall as the phrase needs, and shows all of it.
        if (cut()) out.cut.push('menu');
      }
      // A phrase whose words change with the listener: after "Change", it is seated again.
      const tender = qa('#nav button').find(b => b === q('#tender').button);
      tender.click(); await wait();
      q('.group.on li[data-id="youre-beautiful"] .pin').click(); await wait();
      const before = said().textContent;
      q('#change').click(); q('[data-set=you][data-value=m]').click(); q('#done').click(); await wait();
      out.regendered = said().textContent !== before && !cut() && height() === out.empty;
      // Taking the star away leaves the bar where it was.
      q('.group.on li[data-id="youre-beautiful"] .pin').click(); await wait();
      out.emptied = height() === out.empty && getComputedStyle(q('.ours .none')).display !== 'none';
      // Practice has the same bar; a star given on the answer moves nothing there either.
      q('#back').click(); await wait();
      q('button[data-view=practice]').click(); await wait();
      out.practice = height();
      q('#p-show').click(); await wait();
      q('#p-row .pin').click(); await wait();
      out.practiceStarred = height();
      if (cut()) out.cut.push('practice');
      return out;
    });
    checked += r.count;
    expect(`${where}: the bar is at the top of the screen`, /^(sticky|fixed) 0$/.test(r.top), r.top);
    expect(`${where}: no phrase is cut short in the bar`, !r.cut.length, r.cut.slice(0, 4));
    expect(`${where}: the bar says what it is for when nothing is starred`, r.prompt && r.emptied, r);
    if (!tooSmall(w, h)) {
      expect(`${where}: the bar keeps one height whatever is starred`, !r.moved.length, [r.empty].concat(r.moved.slice(0, 4)));
      // Practice may sit at another layout level than the groups, so its bar is compared with itself.
      expect(`${where}: and in practice`, r.practice === r.practiceStarred, [r.practice, r.practiceStarred]);
      expect(`${where}: a phrase that changes with the listener is seated again`, r.regendered, r.regendered);
    }
    expect(`${where}: no script errors`, !page.errors.length, page.errors);
    await page.done();
  }
  await browser.close();

  // Pressing play in the bar: the words light as they are said, and the bar is the same bar
  // while they do. (The longest phrase, which is the one most likely to wrap another way once
  // its words are set one by one; and a language with recorded clips, whose end can be waited for.)
  const sounding = await launch({ playback: true });
  const clips = code => require('../lang/' + code + '.json').audio.kind === 'clips';
  for (const [w, h] of [[360, 640], [390, 844]]) for (const [ui, learn] of pairs.filter(pair => clips(pair[1]))) {
    const page = await open(sounding, { w, h, ls: { ui, learn, me: 'm', you: 'f', ours: 'twenty-and-back' } });
    const where = `${w}x${h} ${ui}>${learn}`;
    await page.evaluate(() => document.querySelectorAll('#nav button')[0].click());
    await sleep(150);
    const look = () => page.evaluate(() => {
      const bar = document.querySelector('.ours'), said = [...bar.querySelectorAll('.ph.tgt')].find(e => getComputedStyle(e).display !== 'none');
      return { height: Math.round(bar.getBoundingClientRect().height * 10) / 10, cut: said.scrollHeight > said.clientHeight + 1 || said.scrollWidth > said.clientWidth + 1,
        words: said.querySelectorAll('.ch').length, lit: said.querySelectorAll('.ch.said').length, playing: bar.querySelectorAll('.play.playing').length, text: said.textContent };
    });
    const before = await look();
    await page.click('.ours .play');
    let most = 0, words = 0, steady = true, whole = true;
    for (let i = 0; i < 60; i++) {
      await sleep(150);
      const now = await look();
      if (i > 3 && !now.playing) break;
      most = Math.max(most, now.lit); words = Math.max(words, now.words);
      if (now.height !== before.height) steady = false;
      if (now.cut) whole = false;
      if (i === 4 && w === 390 && ui === 'en' && process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    }
    const after = await look();
    expect(`${where}: play in the bar lights every word`, words > 1 && most === words, [most, words]);
    expect(`${where}: the bar keeps its height while it plays`, steady, before.height);
    expect(`${where}: and the phrase is whole while it plays`, whole);
    expect(`${where}: afterwards the text is as it was`, after.words === 0 && after.text === before.text && after.playing === 0, after);
    expect(`${where}: no script errors`, !page.errors.length, page.errors);
    await page.done();
  }
  await sounding.close();
  console.log(failures ? `ours: ${failures} failures` : `ours: the bar keeps its height and shows every phrase whole (${checked} stars given)`);
  process.exit(failures ? 1 : 0);
})();
