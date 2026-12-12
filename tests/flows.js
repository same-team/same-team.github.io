// Journeys through the page that the sweep does not cover.
// Usage: node flows.js
const { kit, launch, open, mixedLines, sleep } = require('./lib');

const me = { ui: 'en', learn: 'uk', me: 'm', you: 'f' };
let failures = 0;
function expect(what, ok, got) {
  if (!ok) failures++;
  console.log((ok ? '  ok   ' : '  FAIL ') + what + (ok || got === undefined ? '' : '  (got ' + JSON.stringify(got) + ')'));
}
// Which screen shows: a group (and which), or the list; the address; and which of the two views.
const state = page => page.evaluate(() => ({
  in: document.documentElement.classList.contains('in'),
  group: (document.querySelector('.group.on') || {}).id,
  list: !!document.querySelector('#nav').offsetParent,
  hash: location.hash,
  view: document.documentElement.dataset.view,
}));
const press = (page, sel) => page.evaluate(sel => document.querySelector(sel).click(), sel);

(async () => {
  let browser = await launch(), page, s;

  console.log('A phone: the back gesture leaves a group, not the page');
  page = await open(browser, { w: 390, h: 844, ls: me });
  await press(page, '#nav a[href="#sorry"]');
  s = await state(page);
  expect('a press on a group\'s name opens it and gives it an address', s.in && s.group === 'sorry' && !s.list && s.hash === '#sorry', s);
  await page.goBack(); await sleep(100); s = await state(page);
  expect('going back returns to the list on the same page', !s.in && s.list && /index\.html/.test(page.url()), s);
  await page.goForward(); await sleep(100); s = await state(page);
  expect('going forward opens the group again', s.in && s.group === 'sorry', s);
  await press(page, '.group.on .back'); await sleep(100); s = await state(page);
  expect('"All groups" returns to the list', !s.in && s.list && s.hash === '', s);
  s = await page.evaluate(() => history.state);
  expect('and the step the group added is gone: back from the list leaves the kit, and never opens the group again', !s, s);
  await page.done();
  page = await open(browser, { w: 390, h: 844, ls: me });
  await press(page, '#nav a[href="#atone"]');
  await press(page, '.group.on [data-go]');
  s = await state(page);
  expect('"Next" opens the next step', s.in && s.group === 'attune' && s.hash === '#attune', s);
  await page.goBack(); await sleep(100); await page.goForward(); await sleep(100); s = await state(page);
  expect('after "Next", back and forward return to the step that was open', s.in && s.group === 'attune', s);
  await press(page, 'button[data-view=practice]'); await sleep(100);
  s = await page.evaluate(() => ({ state: history.state, view: document.documentElement.dataset.view }));
  expect('going to Practice from a group leaves no dead step behind', s.view === 'practice' && !(s.state && s.state.group), s);
  await page.done();
  page = await open(browser, { w: 390, h: 844, ls: me });
  await press(page, '#nav a[href="#calm"]');
  await press(page, 'button[data-view=list]'); await sleep(100); s = await state(page);
  expect('a press on Phrases, from a group, returns to the list', !s.in && s.list && s.hash === '', s);
  await press(page, '#nav a[href="#calm"]'); s = await state(page);
  expect('and the same group can be opened again', s.in && s.group === 'calm', s);
  await page.keyboard.press('Escape'); await sleep(100); s = await state(page);
  expect('the Escape key goes back to the list, and takes the group\'s step with it', !s.in && s.list && s.hash === '' && !(await page.evaluate(() => history.state)), s);
  await press(page, '#nav a[href="#calm"]');
  await press(page, '.group.on .back'); await sleep(100);
  await press(page, '#change'); await press(page, '#done'); s = await state(page);
  expect('"Change" and "Done" come back to the list', !s.in && s.list, s);
  expect('no script errors', !page.errors.length, page.errors);
  await page.done();
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    page = await open(browser, { w, h, ls: me });
    await page.goto(page.url().split('#')[0] + '#attach'); await page.reload(); s = await state(page);
    expect(`at ${w}x${h}, a link to #attach opens that group`, s.in && s.group === 'attach', s);
    await press(page, '.group.on .back'); await sleep(100); s = await state(page);
    expect('and "All groups" still leads to the list', !s.in && s.list, s);
    await page.done();
  }

  console.log('Practice and the browser\'s history');
  page = await open(browser, { w: 390, h: 844, ls: me });
  await press(page, '#nav a[href="#sorry"]');
  await press(page, 'button[data-view=practice]'); await sleep(100);
  await page.goForward(); await sleep(100);
  s = await page.evaluate(() => ({ view: document.documentElement.dataset.view, in: document.documentElement.classList.contains('in'), group: (document.querySelector('.group.on') || {}).id, pressed: document.querySelector('button[data-view=list]').getAttribute('aria-pressed') }));
  expect('going forward to a group from Practice shows the phrases again', s.view === 'list' && s.in && s.group === 'sorry' && s.pressed === 'true', s);
  await page.evaluate(() => { location.hash = 'attune'; }); await sleep(100); s = await state(page);
  expect('an address typed for another group opens that group', s.in && s.group === 'attune', s);
  await press(page, '.group.on .back'); await sleep(100); s = await state(page);
  expect('and on the list the address names no group', !s.in && s.hash === '', s);
  await page.done();

  console.log('A first visit: choose, press the button, and arrive at the phrases');
  page = await open(browser, { w: 390, h: 844 });
  s = await page.evaluate(() => {
    const q = sel => document.querySelector(sel), root = document.documentElement, out = {};
    out.disabledAtFirst = q('#done').disabled;
    q('[data-set=me][data-value=f]').click(); q('[data-set=you][data-value=m]').click();
    out.stillChoosing = !root.classList.contains('chosen') && !q('#done').disabled;
    q('#done').click();
    out.arrived = root.classList.contains('chosen') && !root.classList.contains('editing') && getComputedStyle(q('#nav')).display !== 'none';
    return out;
  });
  expect('the button waits for both choices', s.disabledAtFirst, s);
  expect('choosing moves nothing until the button is pressed', s.stillChoosing, s);
  expect('the button opens the phrases', s.arrived, s);
  await page.done();
  // The small print under the button may run below the fold on a small phone; the button may not.
  // (Again with wider letters, as on a system whose fonts run wider than this one's: not on CI, which is one.)
  for (const wide of process.env.CI ? [false] : [false, true]) for (const [w, h] of [[375, 553], [360, 640], [390, 844], [1440, 900]]) for (const ui of kit.languages) {
    page = await open(browser, { w, h, wide, ls: { ui, learn: kit.languages.find(c => c !== ui) } });
    s = await page.evaluate(() => ({ below: Math.round(document.querySelector('#done').getBoundingClientRect().bottom - innerHeight), scrolled: document.querySelector('main').scrollTop, over: document.querySelector('main').scrollHeight - document.querySelector('main').clientHeight }));
    expect(`on a first visit the button is in view without scrolling at ${w}x${h} in ${ui}${wide ? ' (wider letters)' : ''}`, s.below <= 0 && !s.scrolled, s);
    if (h >= 844) expect(`and the whole first screen fits at ${w}x${h} in ${ui}${wide ? ' (wider letters)' : ''}`, s.over <= 1, s);
    await page.done();
  }
  page = await open(browser, { w: 390, h: 844 });
  await page.goto(page.url().split('#')[0] + '#calm'); await page.reload();
  await page.evaluate(() => { document.querySelector('[data-set=me][data-value=f]').click(); document.querySelector('[data-set=you][data-value=m]').click(); document.querySelector('#done').click(); });
  await sleep(100); s = await state(page);
  expect('a first visit that came by a link to a group arrives at that group', s.in && s.group === 'calm', s);
  await page.done();
  page = await open(browser, { w: 390, h: 844, ls: { me: 'f', you: 'm' } });
  s = await page.evaluate(() => document.documentElement.classList.contains('chosen'));
  expect('a return visit goes straight to the phrases', s);
  await page.done();
  page = await open(browser, { w: 390, h: 844 });
  await page.evaluate(() => { document.querySelector('[data-set=me][data-value=f]').click(); document.querySelector('[data-set=you][data-value=m]').click(); });
  await page.reload();
  s = await page.evaluate(() => document.documentElement.classList.contains('chosen'));
  expect('choosing without pressing the button, then reloading, is still a first visit', !s);
  await page.done();

  console.log('Practice keeps its place');
  page = await open(browser, { w: 390, h: 844, ls: me });
  s = await page.evaluate(() => {
    const q = sel => document.querySelector(sel), out = {};
    q('button[data-view=practice]').click();
    q('#p-good').click(); q('#p-again').click();
    out.guarded = q('#p-count').textContent;
    q('#p-show').click(); q('#p-good').click(); q('#p-show').click();
    q('#change').click(); q('[data-set=me][data-value=f]').click(); q('#done').click();
    out.kept = q('#p-count').textContent; out.face = !q('#p-good').hidden && !!q('#p-row li');
    q('#change').click(); q('#learn').value = 'en'; q('#learn').dispatchEvent(new Event('change')); q('#done').click();
    out.dealt = q('#p-count').textContent;
    return out;
  });
  expect('a button for the other side of the card does nothing', s.guarded === '1 / 5', s);
  expect('changing who is speaking keeps the card, its side and the count', s.kept === '2 / 5' && s.face, s);
  expect('changing the language being learned starts a new run', s.dealt === '1 / 5', s);
  expect('no script errors', !page.errors.length, page.errors);
  await page.done();

  console.log('A phrase that was replaced');
  page = await open(browser, { w: 390, h: 844, ls: { ...me, ours: 'i-appreciate-you', practice: JSON.stringify({ 'uk:i-appreciate-you': [1, 1, 1], 'uk:thank-you': [1, 1, 1] }) } });
  s = await page.evaluate(() => ({ row: (document.querySelector('#ours li') || { dataset: {} }).dataset.id, ours: localStorage.getItem('ours'), practice: Object.keys(JSON.parse(localStorage.getItem('practice'))) }));
  expect('a star on it moves to the phrase that took its place', s.row === 'good-with-you' && s.ours === 'good-with-you', s);
  expect('its practice record is dropped, and the others are kept', s.practice.join() === 'uk:thank-you', s.practice);
  await page.done();

  console.log('The browser\'s own bar takes the colour of the top of the page');
  for (const [name, o, want] of [['a phone, once in: the starred phrase\'s bar', { w: 390, h: 844, ls: me }, '--panel'], ['a phone, first visit: the page', { w: 390, h: 844 }, '--bg'], ['a wide screen: the bar there too', { w: 1440, h: 900, ls: me }, '--panel'], ['a phone in the dark: the bar', { w: 390, h: 844, ls: me, dark: true }, '--panel']]) {
    page = await open(browser, o);
    s = await page.evaluate(want => { const m = [...document.querySelectorAll('meta[name="theme-color"]')].find(m => matchMedia(m.media).matches); return [m.content, getComputedStyle(document.documentElement).getPropertyValue(want).trim()]; }, want);
    expect(name, s[0] === s[1] && /^#/.test(s[0]), s);
    await page.done();
  }

  console.log('Practice: new phrases five at a time, the starred one among the first');
  page = await open(browser, { w: 390, h: 844, ls: { ...me, ours: 'same-team' } });
  s = await page.evaluate(() => {
    const q = sel => document.querySelector(sel), out = {};
    const run = () => { const seen = []; while (!q('#p-play').hidden) { seen.push(q('#p-row li') ? '' : q('#p-prompt').textContent); q('#p-show').click(); q('#p-good').click(); } return seen; };
    q('button[data-view=practice]').click();
    out.first = run();
    out.offersMore = !q('#p-more').hidden;
    q('button[data-view=list]').click(); q('button[data-view=practice]').click();
    out.sameDay = q('#p-play').hidden;
    q('#p-more').click(); out.more = run().length;
    out.saved = Object.keys(JSON.parse(localStorage.getItem('practice'))).length;
    return out;
  });
  expect('the first run has five cards', s.first.length === 5, s.first.length);
  expect('the starred phrase is the first card', s.first[0] === 'We’re on the same team.', s.first);
  expect('coming back the same day adds no new cards', s.sameDay && s.offersMore, s);
  expect('"Learn more" gives five more, and all ten are remembered', s.more === 5 && s.saved === 10, s);
  expect('no script errors', !page.errors.length, page.errors);
  await page.done();

  console.log('About: every page fits without scrolling, in every language');
  // Again with wider letters, as on a system whose fonts run wider than this one's (not on CI, which is one).
  for (const wide of process.env.CI ? [false] : [false, true]) for (const [w, h] of [[320, 568], [390, 844], [844, 390], [1440, 900]]) for (const ui of kit.languages) {
    page = await open(browser, { w, h, wide, ls: { ...me, ui, learn: kit.languages.find(c => c !== ui) } });
    s = await page.evaluate(() => {
      const q = sel => document.querySelector(sel), box = q('#about'), over = [];
      q('#about-open').click();
      for (let i = 0; i < box.querySelectorAll('.pg').length; i++) {
        if (box.scrollHeight > box.clientHeight + 1) over.push((i + 1) + ': ' + (box.scrollHeight - box.clientHeight) + 'px');
        if (q('#about-next').disabled || !q('#about-next').offsetParent) break;
        q('#about-next').click();
      }
      return over;
    });
    expect(`${w}x${h} ${ui}${wide ? ' (wider letters)' : ''}`, !s.length, s);
    await page.done();
  }

  console.log('Without scripts, and in print: each language on its own line');
  for (const how of [{ nojs: true }, { print: true, ls: me }, { print: true, ls: { ...me, ui: 'uk', learn: 'en' } }]) {
    page = await open(browser, { w: 800, h: 1000, ...how });
    await page.setJavaScriptEnabled(true);
    s = await page.evaluate(new Function('return (' + mixedLines.toString() + ')()'));
    expect(how.nojs ? 'no scripts' : 'print ' + how.ls.ui + ' > ' + how.ls.learn, !s.length, s.slice(0, 2));
    await page.done();
  }
  console.log('The review sheet records a native speaker\'s answers');
  page = await open(browser, { w: 390, h: 844, file: 'review.html', ls: { 'review-lang': 'uk' } });
  s = await page.evaluate(new Function('return (' + mixedLines.toString() + ')()'));
  expect('each language on its own line', !s.length, s.slice(0, 2));
  s = await page.evaluate(() => {
    const cards = document.querySelectorAll('.card'), first = cards[0];
    first.querySelectorAll('.form > div:not(.voice) button')[0].click();              // the text sounds natural
    const voice = first.querySelector('.voice'); voice.querySelectorAll('.row')[1].querySelectorAll('button')[1].click(); // a clip sounds wrong
    const note = voice.querySelector('textarea'); note.value = 'наголос'; note.dispatchEvent(new Event('input'));
    return { saved: JSON.parse(localStorage.getItem('review:uk')), cards: cards.length, count: document.querySelector('#count').textContent, noteShown: getComputedStyle(note).display !== 'none' };
  });
  expect('a card for every phrase', s.cards === kit.groups.reduce((n, g) => n + g.phrases.length, 0), s.cards);
  expect('answers are kept, with the note for what is wrong', s.saved.text['i-feel-hurt'].ok === true && s.saved.audio['female/i-feel-hurt'].note === 'наголос' && s.noteShown, s.saved);
  expect('the count moves', /2/.test(s.count), s.count);
  expect('no script errors', !page.errors.length, page.errors);
  await page.done();
  await browser.close();

  console.log('Playing a phrase lights its letters, and puts the text back afterwards (muted)');
  browser = await launch({ playback: true });
  page = await open(browser, { w: 1440, h: 900, ls: me });
  await page.evaluate(() => document.querySelector('#nav a[href="#attune"]').click()); await sleep(400);
  const lit = () => page.evaluate(() => { const p = [...document.querySelectorAll('#attune li:nth-child(2) .ph.tgt')].find(e => getComputedStyle(e).display !== 'none'); return [p.querySelectorAll('.ch.said').length, p.querySelectorAll('.ch').length, p.textContent.length]; });
  await page.click('#attune li:nth-child(2) .ph.tgt');
  let most = 0, whole = 0;
  let latin = 0, litPad = false;
  for (let i = 0; i < 16; i++) { await sleep(150); const [said, words] = await lit(); most = Math.max(most, said); whole = Math.max(whole, words); latin = Math.max(latin, await page.evaluate(() => document.querySelectorAll('.tr .ch').length));
    if (said && said < words) litPad = litPad || await page.evaluate(() => { const pad = document.querySelector('#attune li:nth-child(2)'), s = getComputedStyle(pad), r = getComputedStyle(document.documentElement); const probe = document.createElement('i'); probe.style.color = r.getPropertyValue('--act'); document.body.appendChild(probe); const act = getComputedStyle(probe).color; probe.remove(); return s.backgroundColor === act; }); }
  expect('pressing the phrase plays it, and every word is lit by the end', most === whole && whole > 1, [most, whole]);
  expect('while it plays, its pad is lit', litPad, litPad);
  expect('only the phrase lights, not its transliteration', latin === 0, latin);
  s = await lit();
  expect('the text is whole again once it stops', s[1] === 0, s);
  await page.click('#attune li:nth-child(1) .play'); await sleep(500);
  await page.click('#attune li:nth-child(1) .play'); await sleep(300);
  s = await page.evaluate(() => document.querySelectorAll('.play.playing').length);
  expect('pressing a phrase that is playing starts it again', s === 1, s);
  await sleep(2500);
  s = await page.evaluate(async () => {
    const b = document.querySelector('#attune li:nth-child(3) .play');
    b.click(); b.click();
    await new Promise(r => setTimeout(r, 600));
    return { playing: document.querySelectorAll('.play.playing').length, toast: !document.querySelector('#toast').hidden };
  });
  expect('two presses before the clip starts still play it', s.playing === 1 && !s.toast, s);
  await sleep(2500);
  s = await page.evaluate(async () => {
    const row = document.querySelector('#attune li:nth-child(2)'), rates = [];
    const real = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { rates.push(this.playbackRate); return real.call(this); };
    document.querySelector('#attune [data-slow]').click();
    row.querySelector('.play').click(); await new Promise(r => setTimeout(r, 300));
    const pressed = [...document.querySelectorAll('[data-slow]')].every(b => b.getAttribute('aria-pressed') === 'true');
    document.querySelector('#attune [data-slow]').click();
    row.querySelector('.play').click(); await new Promise(r => setTimeout(r, 300));
    HTMLMediaElement.prototype.play = real;
    return { rates, pressed, first: row.firstElementChild.className, saved: localStorage.getItem('slow') };
  });
  expect('play leads the pad, and Slower says every phrase at three quarters of the pace until it is switched off', /^play\b/.test(s.first) && s.pressed && s.rates.join() === '0.75,1' && !s.saved, s);
  await sleep(2500);
  s = await page.evaluate(async () => {
    document.querySelector('#attune li:nth-child(1) .ph.tgt').dataset.clip = 'no-such-clip';
    document.querySelector('#attune li:nth-child(1) .play').click();
    await new Promise(r => setTimeout(r, 800));
    return { shown: !document.querySelector('#toast').hidden, playing: document.querySelectorAll('.play.playing').length };
  });
  expect('a clip that cannot load says so, and the button is released', s.shown && s.playing === 0, s);
  expect('no script errors', !page.errors.length, page.errors);
  await page.done();
  await browser.close();

  console.log(failures ? `flows: ${failures} failures` : 'flows: all hold');
  process.exit(failures ? 1 : 0);
})();
