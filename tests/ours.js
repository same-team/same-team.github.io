// The first starred phrase is a bar under the screen, on top of the tabs. Two promises, checked
// for every phrase in the kit (each starred alone, in turn), in both directions, at every size,
// and again with wider letters:
//   - the bar sits on the tabs on every screen and keeps one height, whatever is starred and
//     when nothing is, so giving or taking a star moves nothing
//   - the phrase in it is never cut short, and its meaning is under it wherever both fit
// A window too narrow for a screen may let the bar grow; it still never cuts the phrase.
// Usage: node ours.js
const { kit, launch, open, sleep, each } = require('./lib');

const sizes = [[320, 568], [360, 640], [375, 553], [375, 667], [390, 664], [390, 844], [430, 932], [844, 390], [1440, 900]];
const tooSmall = (w, h) => w < 352;
const pairs = kit.languages.flatMap(a => kit.languages.filter(b => b !== a).map(b => [a, b]));
const longest = kit.groups.flatMap(g => g.phrases);
let failures = 0;
function expect(what, ok, got) {
  if (!ok) { failures++; console.log('  FAIL ' + what + (got === undefined ? '' : '  (got ' + JSON.stringify(got) + ')')); }
}

(async () => {
  const browser = await launch();
  let checked = 0;
  const windows = (process.env.CI ? [false] : [false, true]).flatMap(wide => sizes.flatMap(([w, h]) => pairs.map(([ui, learn]) => ({ wide, w, h, ui, learn }))));
  await each(windows, async ({ wide, w, h, ui, learn }) => {
    const page = await open(browser, { w, h, wide, ls: { ui, learn, me: 'm', you: 'f' } });
    const where = `${w}x${h} ${ui}>${learn}${wide ? ' (wider letters)' : ''}`;
    const r = await page.evaluate(async () => {
      const q = s => document.querySelector(s), qa = s => [...document.querySelectorAll(s)];
      const wait = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const bar = q('.ours'), height = () => Math.round(bar.getBoundingClientRect().height * 10) / 10;
      const said = () => qa('.ours .ph.tgt').find(e => getComputedStyle(e).display !== 'none');
      const cut = () => { const s = said(); return !s || s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1; };
      // (How far the bar's foot is from the top of the tabs, and the tabs' foot from the window's: nothing, both.)
      // A phrase of one line keeps its meaning under it wherever the meaning fits on one line too.
      const lines = el => Math.round(el.scrollHeight / parseFloat(getComputedStyle(el).lineHeight));
      const needless = () => {
        if (!bar.classList.contains('two')) return false;
        bar.classList.remove('two');
        const meant = qa('.ours .ph.nat').find(e => getComputedStyle(e).display !== 'none');
        const fits = lines(said()) === 1 && (!meant || lines(meant) === 1);
        bar.classList.add('two');
        return fits;
      };
      const out = { moved: [], cut: [], hidden: [], count: 0 }, top = () => Math.round(Math.abs(q('#view').getBoundingClientRect().top - bar.getBoundingClientRect().bottom) + Math.abs(innerHeight - q('#view').getBoundingClientRect().bottom));
      // Nothing starred: the bar is there all the same, and this is the height it keeps.
      out.empty = height();
      out.prompt = getComputedStyle(q('.ours .none')).display !== 'none';
      out.top = [top()];
      let held = null;
      for (const link of qa('#nav a')) {
        link.click(); await wait();
        out.top.push(top());
        for (const li of qa('.group.on li[data-id]')) {
          // (the star before it is taken away first, so this phrase is the one in the bar)
          if (held) held.click();
          held = li.querySelector('.pin');
          held.click(); await wait();
          out.count++;
          if (height() !== out.empty) out.moved.push(li.dataset.id + ' ' + height());
          if (cut()) out.cut.push(li.dataset.id);
          if (needless()) out.hidden.push(li.dataset.id);
        }
        q('.group.on .back').click(); await wait();
        // On the list the bar is the same bar.
        if (height() !== out.empty) out.moved.push('the list ' + height());
        if (cut()) out.cut.push('the list');
      }
      held.click(); await wait();
      // A second star: the bar keeps the first, counts the two, and keeps its height; the count opens them both.
      q('.kit li[data-id="same-team"] .pin').click(); q('.kit li[data-id="i-hear-you"] .pin').click(); await wait();
      out.two = { first: q('.ours li').dataset.id, count: q('#more').hidden ? null : q('#more-count').textContent, height: height() === out.empty, cut: cut() };
      q('#more').click(); await wait();
      out.two.screen = (q('.group.on') || {}).id; out.two.pads = qa('#starred li[data-id]').map(li => li.dataset.id).join();
      q('.group.on .back').click(); await wait();
      q('.kit li[data-id="same-team"] .pin').click(); await wait();
      out.two.next = q('.ours li').dataset.id; out.two.hidden = q('#more').hidden;
      q('.kit li[data-id="i-hear-you"] .pin').click(); await wait();
      // A phrase whose words change with the listener: after a change in the corner, it is seated again.
      q('.kit li[data-id="youre-beautiful"] .pin').click(); await wait();
      const before = said().textContent;
      q('header [data-toggle=you]').click(); await wait();
      out.regendered = said().textContent !== before && !cut() && height() === out.empty;
      // Taking the star away leaves the bar where it was.
      q('.kit li[data-id="youre-beautiful"] .pin').click(); await wait();
      out.emptied = height() === out.empty && getComputedStyle(q('.ours .none')).display !== 'none';
      // Practice has the same bar; a star given on the answer moves nothing there either.
      q('button[data-view=practice]').click(); await wait();
      out.practice = height();
      q('#p-show').click(); await wait();
      q('#p-row .pin').click(); await wait();
      out.practiceStarred = height();
      if (cut()) out.cut.push('practice');
      return out;
    });
    checked += r.count;
    expect(`${where}: the bar sits on the tabs, at the foot of every screen`, r.top.every(t => t === 0) && r.top.length > 10, r.top);
    expect(`${where}: no phrase is cut short in the bar`, !r.cut.length, r.cut.slice(0, 4));
    expect(`${where}: a phrase of one line has its meaning under it wherever the meaning fits`, !r.hidden.length, r.hidden.slice(0, 4));
    expect(`${where}: the bar says what it is for when nothing is starred`, r.prompt && r.emptied, r);
    expect(`${where}: with two starred the bar keeps the first, counts them, and opens them both; without the first, the second takes its place`,
      r.two.first === 'same-team' && r.two.count === '2' && r.two.screen === 'starred' && r.two.pads === 'same-team,i-hear-you' && r.two.next === 'i-hear-you' && r.two.hidden && !r.two.cut && (tooSmall(w, h) || r.two.height), r.two);
    if (!tooSmall(w, h)) {
      expect(`${where}: the bar keeps one height whatever is starred`, !r.moved.length, [r.empty].concat(r.moved.slice(0, 4)));
      expect(`${where}: and in practice`, r.practice === r.empty && r.practiceStarred === r.empty, [r.empty, r.practice, r.practiceStarred]);
      expect(`${where}: a phrase that changes with the listener is seated again`, r.regendered, r.regendered);
    }
    expect(`${where}: no script errors`, !page.errors.length, page.errors);
    await page.done();
  });
  await browser.close();

  // Pressing play in the bar: the words light as they are said, and the bar is the same bar
  // while they do. (The longest phrase, which is the one most likely to wrap another way once
  // its words are set one by one; and a language with recorded clips, whose end can be waited for.)
  const sounding = await launch({ playback: true });
  const clips = code => require('../lang/' + code + '.json').audio.kind === 'clips';
  const playing = [[360, 640], [390, 844]].flatMap(([w, h]) => pairs.filter(pair => clips(pair[1])).map(([ui, learn]) => ({ w, h, ui, learn })));
  await each(playing, async ({ w, h, ui, learn }) => {
    const page = await open(sounding, { w, h, ls: { ui, learn, me: 'm', you: 'f', ours: 'twenty-and-back' } });
    const where = `${w}x${h} ${ui}>${learn}`;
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
  });
  await sounding.close();
  console.log(failures ? `ours: ${failures} failures` : `ours: the bar keeps its height and shows every phrase whole (${checked} stars given)`);
  process.exit(failures ? 1 : 0);
})();
