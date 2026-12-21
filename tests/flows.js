// Journeys through the page that the sweep does not cover.
// Usage: node flows.js
const { kit, launch, open, mixedLines, sleep, rest } = require('./lib');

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
  await page.goBack(); await rest(page); s = await state(page);
  expect('going back returns to the list on the same page', !s.in && s.list && /index\.html/.test(page.url()), s);
  await page.goForward(); await rest(page); s = await state(page);
  expect('going forward opens the group again', s.in && s.group === 'sorry', s);
  await press(page, '.group.on .back'); await rest(page); s = await state(page);
  expect('the way back ("Groups") returns to the list', !s.in && s.list && s.hash === '', s);
  s = await page.evaluate(() => history.state);
  expect('and the step the group added is gone: back from the list leaves the kit, and never opens the group again', !s, s);
  await page.done();
  page = await open(browser, { w: 390, h: 844, ls: me });
  await press(page, '#nav a[href="#atone"]');
  await press(page, '.group.on [data-go]');
  s = await state(page);
  expect('"Next" opens the next step', s.in && s.group === 'attune' && s.hash === '#attune', s);
  await page.goBack(); await rest(page); await page.goForward(); await rest(page); s = await state(page);
  expect('after "Next", back and forward return to the step that was open', s.in && s.group === 'attune', s);
  await press(page, 'button[data-view=practice]'); await rest(page);
  s = await page.evaluate(() => ({ state: history.state, view: document.documentElement.dataset.view }));
  expect('going to Practice from a group leaves no dead step behind', s.view === 'practice' && !(s.state && s.state.group), s);
  await page.done();
  page = await open(browser, { w: 390, h: 844, ls: me });
  await press(page, '#nav a[href="#calm"]');
  await press(page, 'button[data-view=list]'); await rest(page); s = await state(page);
  expect('a press on Phrases, from a group, returns to the list', !s.in && s.list && s.hash === '', s);
  await press(page, '#nav a[href="#calm"]'); s = await state(page);
  expect('and the same group can be opened again', s.in && s.group === 'calm', s);
  await page.keyboard.press('Escape'); await rest(page); s = await state(page);
  expect('the Escape key goes back to the list, and takes the group\'s step with it', !s.in && s.list && s.hash === '' && !(await page.evaluate(() => history.state)), s);
  await press(page, '#nav a[href="#calm"]');
  await press(page, '.group.on .back'); await rest(page);
  // The choices in the top right: the reader's language by a short name, then who is speaking, an arrow, who is listening. (Here a man to a woman.)
  const corner = () => page.evaluate(() => [...document.querySelectorAll('.signs')].filter(b => b.offsetParent).map(b => ({
    shown: [...b.querySelectorAll('[data-speaker], [data-listener]')].filter(el => el.offsetParent).map(el => el.dataset.speaker ? 'speaker ' + el.dataset.speaker : 'listener ' + el.dataset.listener).join(', '),
    said: b.title, words: [...b.querySelectorAll('button')].map(x => x.getAttribute('aria-label')).join('; '),
    lang: (b.parentElement.querySelector('.lang .short') || {}).textContent || null,
    right: Math.round(document.querySelector('main').getBoundingClientRect().right - b.getBoundingClientRect().right), top: Math.round(b.getBoundingClientRect().top) })));
  s = await corner();
  expect('the list says who is speaking to whom, with two signs in its top right, and the language beside them', s.length === 1 && s[0].shown === 'speaker m, listener f' && s[0].said === 'A man speaking to a woman.' && s[0].words === 'I am a man; speaking to a woman' && s[0].lang === 'ENG' && s[0].right === 16 && s[0].top < 60, s);
  await press(page, '#nav a[href="#sorry"]'); s = await corner();
  expect('so does a group, in the same corner', s.length === 1 && s[0].shown === 'speaker m, listener f' && s[0].right === 16 && s[0].top < 60, s);
  // A press on a mark turns it to the other choice, and counts at once.
  const pick = (scope, which, value) => page.evaluate((scope, which, value) => { if (document.documentElement.dataset[which] !== value) document.querySelector(scope + ' [data-toggle=' + which + ']').click(); }, scope, which, value);
  const form = () => page.evaluate(() => [...document.querySelectorAll('#sorry li:first-child .ph.tgt')].filter(p => p.offsetParent).map(p => p.dataset.speaker).join());
  s = { before: await form() };
  await pick('.group.on', 'me', 'f'); s.after = await form(); s.kept = await page.evaluate(() => localStorage.getItem('me')); s.still = (await state(page)).group;
  expect('a press on the first sign turns it to a woman: the words change to her form, the choice is kept, and the group stays open', s.before === 'm' && s.after === 'f' && s.kept === 'f' && s.still === 'sorry', s);
  await pick('.group.on', 'you', 'm'); await press(page, 'button[data-view=practice]'); s = await corner();
  expect('and the signs follow, on every screen (here on Practice)', s.length === 1 && s[0].shown === 'speaker f, listener m' && s[0].said === 'A woman speaking to a man.', s);
  await pick('.practice', 'ui', 'uk'); s = await page.evaluate(() => ({ ui: document.documentElement.dataset.ui, learn: document.documentElement.dataset.learn, short: document.querySelector('.practice .short').textContent, kept: localStorage.getItem('ui') }));
  expect('a press on the language turns it to the other one, and the one being learned with it', s.ui === 'uk' && s.learn === 'en' && s.short === 'УКР' && s.kept === 'uk', s);
  await pick('.practice', 'ui', 'en'); await pick('.practice', 'me', 'm'); await pick('.practice', 'you', 'f');
  await press(page, 'button[data-view=list]');
  await press(page, '#about-open'); s = await page.evaluate(() => ({ open: document.querySelector('#about').open, version: document.querySelector('#version').textContent, shown: !!document.querySelector('.build').offsetParent }));
  expect('About opens from the foot of the list, and says which version this is', s.open && /^\d{4}\.\d{4}$/.test(s.version) && s.shown && s.version === require('fs').readFileSync(require('path').join(__dirname, '..', 'version.txt'), 'utf8').trim(), s);
  await page.evaluate(() => document.querySelector('#about').close());
  expect('no script errors', !page.errors.length, page.errors);
  await page.done();
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    page = await open(browser, { w, h, ls: me });
    await page.goto(page.url().split('#')[0] + '#attach'); await page.reload(); s = await state(page);
    expect(`at ${w}x${h}, a link to #attach opens that group`, s.in && s.group === 'attach', s);
    await press(page, '.group.on .back'); await rest(page); s = await state(page);
    expect('and the way back still leads to the list', !s.in && s.list, s);
    await page.done();
  }

  console.log('With motion on, a group opens and closes as one picture, and focus lands where it should');
  page = await open(browser, { w: 390, h: 844, ls: me, motion: true });
  s = await page.evaluate(() => document.querySelector('#nav a[href="#sorry"]').getBoundingClientRect().toJSON());
  await page.mouse.click(s.x + 40, s.y + 20); await rest(page);
  s = await page.evaluate(() => ({ group: (document.querySelector('.group.on') || {}).id, focus: document.activeElement.className, hash: location.hash, moving: document.documentElement.dataset.move }));
  expect('a press opens the group, with focus on its way back', s.group === 'sorry' && s.focus === 'back' && s.hash === '#sorry' && s.moving === 'in', s);
  s = await page.evaluate(() => document.querySelector('.group.on .back').getBoundingClientRect().toJSON());
  await page.mouse.click(s.x + 30, s.y + 20); await sleep(60);
  await page.evaluate(() => document.querySelector('#nav a[href="#calm"]').click()); await rest(page);
  s = await page.evaluate(() => ({ group: (document.querySelector('.group.on') || {}).id, hash: location.hash, state: history.state }));
  expect('back and then another group, pressed before the picture ends, leaves that group open with one step behind it', s.group === 'calm' && s.hash === '#calm' && s.state && s.state.group === 'calm', s);
  await page.evaluate(() => document.querySelector('.group.on .back').click()); await rest(page);
  s = await page.evaluate(() => ({ list: !!document.querySelector('#nav').offsetParent, focus: document.activeElement.getAttribute('href') }));
  expect('back returns to the list, with focus on the group that was open', s.list && s.focus === '#calm', s);
  expect('no script errors', !page.errors.length, page.errors);
  await page.done();

  console.log('Practice and the browser\'s history');
  page = await open(browser, { w: 390, h: 844, ls: me });
  await press(page, '#nav a[href="#sorry"]');
  await press(page, 'button[data-view=practice]'); await rest(page);
  await page.goForward(); await rest(page);
  s = await page.evaluate(() => ({ view: document.documentElement.dataset.view, in: document.documentElement.classList.contains('in'), group: (document.querySelector('.group.on') || {}).id, pressed: document.querySelector('button[data-view=list]').getAttribute('aria-pressed') }));
  expect('going forward to a group from Practice shows the phrases again', s.view === 'list' && s.in && s.group === 'sorry' && s.pressed === 'true', s);
  await page.evaluate(() => { location.hash = 'attune'; }); await rest(page); s = await state(page);
  expect('an address typed for another group opens that group', s.in && s.group === 'attune', s);
  await press(page, '.group.on .back'); await rest(page); s = await state(page);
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
  await rest(page); s = await state(page);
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
    q('.practice [data-toggle=me]').click();
    out.kept = q('#p-count').textContent; out.face = !q('#p-good').hidden && !!q('#p-row li');
    q('button[data-view=list]').click(); q('#nav a').click(); q('button[data-view=practice]').click();
    out.looked = q('#p-count').textContent; out.stillUp = !q('#p-good').hidden && !!q('#p-row li');
    q('#learn').value = 'en'; q('#learn').dispatchEvent(new Event('change'));
    out.dealt = q('#p-count').textContent;
    return out;
  });
  expect('a button for the other side of the card does nothing', s.guarded === '1 / 5', s);
  expect('changing who is speaking, in the corner, keeps the card, its side and the count', s.kept === '2 / 5' && s.face, s);
  expect('so does a look at a group: Practice goes on from where it was', s.looked === '2 / 5' && s.stillUp, s);
  expect('changing the language being learned starts a new run', s.dealt === '1 / 5', s);
  expect('no script errors', !page.errors.length, page.errors);
  await page.done();

  console.log('A phrase that was replaced');
  page = await open(browser, { w: 390, h: 844, ls: { ...me, ours: 'i-appreciate-you', practice: JSON.stringify({ 'uk:i-appreciate-you': [1, 1, 1], 'uk:thank-you': [1, 1, 1] }) } });
  s = await page.evaluate(() => ({ row: (document.querySelector('#ours li') || { dataset: {} }).dataset.id, ours: JSON.parse(localStorage.getItem('stars') || '[]').join(), old: localStorage.getItem('ours'), practice: Object.keys(JSON.parse(localStorage.getItem('practice'))) }));
  expect('a star on it moves to the phrase that took its place, and is kept under the starred phrases', s.row === 'good-with-you' && s.ours === 'good-with-you' && !s.old, s);
  expect('its practice record is dropped, and the others are kept', s.practice.join() === 'uk:thank-you', s.practice);
  await page.done();

  console.log('Several phrases starred');
  page = await open(browser, { w: 390, h: 844, ls: me });
  s = await page.evaluate(async () => {
    const q = sel => document.querySelector(sel), qa = sel => [...document.querySelectorAll(sel)], out = {};
    const order = id => qa('#' + id + ' li[data-id]').map(li => li.dataset.id).join();
    // (a step back in the browser's history lands a moment later: wait until it has, and no longer)
    const settle = async () => { for (let i = 0; i < 1000 && !window.__landed(); i++) await new Promise(r => setTimeout(r, 10)); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); };
    q('#nav a[href="#sorry"]').click();
    out.kit = order('sorry');
    q('#sorry li[data-id="my-part"] .pin').click();
    out.still = order('sorry') === out.kit;
    q('#sorry .back').click(); await settle(); q('#nav a[href="#attach"]').click(); q('#attach li[data-id="i-love-you"] .pin').click(); q('#attach .back').click(); await settle();
    out.bar = q('.ours li').dataset.id; out.count = q('#more').hidden ? null : q('#more-count').textContent; out.says = q('#more').getAttribute('aria-label');
    out.kept = localStorage.getItem('stars');
    q('#nav a[href="#sorry"]').click();
    out.first = order('sorry').split(',')[0]; out.rest = order('sorry').split(',').slice(1).join() === out.kit.split(',').filter(id => id !== 'my-part').join();
    q('#sorry .back').click(); await settle(); q('#more').click(); await settle();
    out.screen = (q('.group.on') || {}).id; out.pads = order('starred'); out.hash = location.hash; out.title = [...q('#starred h2').children].filter(el => el.offsetParent).map(el => el.textContent).join(' / ');
    q('#starred li[data-id="my-part"] .pin').click();
    out.stays = order('starred');
    q('#starred .back').click(); await settle();
    out.after = q('.ours li').dataset.id; out.gone = q('#more').hidden; out.list = !!q('#nav').offsetParent; out.left = location.hash + '|' + JSON.stringify(history.state);
    return out;
  });
  expect('a star given in a group moves nothing there', s.still, s);
  expect('with two starred, the bar keeps the first and counts them', s.bar === 'my-part' && s.count === '2' && s.says === 'Starred: 2' && s.kept === '["my-part","i-love-you"]', s);
  expect('the next time its group opens, a starred phrase is first, and the rest keep their order', s.first === 'my-part' && s.rest, s);
  expect('a press on the count opens the starred phrases on a screen of their own, in the order of their stars', s.screen === 'starred' && s.pads === 'my-part,i-love-you' && s.hash === '#starred' && s.title === 'Обране / Starred', s);
  expect('a star taken there stays in place until the screen is left; then the next one is in the bar and the count is gone', s.stays === 'my-part,i-love-you' && s.after === 'i-love-you' && s.gone && s.list && s.left === '|null', s);
  expect('no script errors', !page.errors.length, page.errors);
  await page.done();

  console.log('Suggest a phrase');
  page = await open(browser, { w: 390, h: 844, ls: me });
  s = await page.evaluate(() => ({ offered: !document.querySelector('#suggest-open').hidden, to: document.querySelector('meta[name=suggest]').content, sheet: document.querySelector('#suggest').open }));
  expect('it is offered only where the kit has somewhere to send it, and nothing is open or sent until it is asked for', s.offered === !!s.to && !s.sheet, s);
  // Somewhere to send, for this check: what the page would send is caught, and nothing leaves this machine.
  s = await page.evaluate(async () => {
    const q = sel => document.querySelector(sel), out = { sent: [] };
    let answer = 201;
    window.fetch = (url, init) => { out.sent.push({ url, method: init.method, type: init.headers['Content-Type'], body: JSON.parse(init.body) }); return answer ? Promise.resolve(new Response('{"ok":true}', { status: answer })) : Promise.reject(new TypeError('offline')); };
    const settle = () => new Promise(r => setTimeout(r, 60));
    q('meta[name=suggest]').content = 'https://suggest.test/'; q('#suggest-open').hidden = false;
    q('#suggest-open').click();
    out.opened = q('#suggest').open && document.activeElement.id === 'suggest-text';
    q('#suggest-send').click(); await settle();
    out.empty = { said: q('#suggest-said').textContent, sent: out.sent.length };
    q('#suggest-text').value = '  Мені соромно.  '; q('#suggest-send').click(); await settle();
    out.thanks = { said: q('#suggest-said').textContent, left: q('#suggest-text').value, ready: !q('#suggest-send').disabled };
    answer = 0; q('#suggest-text').value = 'Мені прикро.'; q('#suggest-send').click(); await settle();
    out.failed = { said: q('#suggest-said').textContent, kept: q('#suggest-text').value, ready: !q('#suggest-send').disabled };
    answer = 502; q('#suggest-send').click(); await settle();
    out.refused = { said: q('#suggest-said').textContent, kept: q('#suggest-text').value };
    q('#suggest .sheet-top button').click();
    out.closed = !q('#suggest').open;
    return out;
  });
  expect('it opens a sheet with the field ready to write in', s.opened, s);
  expect('Send with nothing written says so, and sends nothing', s.empty.said === 'Write a few words first.' && s.empty.sent === 0, s.empty);
  expect('a suggestion is sent once, to the kit\'s address, as the words, the version and the two languages, and nothing else',
    s.sent[0].url === 'https://suggest.test/' && s.sent[0].method === 'POST' && s.sent[0].type === 'application/json' && Object.keys(s.sent[0].body).sort().join() === 'learn,message,ui,version,website' && s.sent[0].body.message === 'Мені соромно.' && s.sent[0].body.website === '' && /^\d{4}\.\d{4}$/.test(s.sent[0].body.version) && s.sent[0].body.ui === 'en' && s.sent[0].body.learn === 'uk', s.sent[0]);
  expect('then it says thank you, and the field is empty for another', s.thanks.said === 'Sent. Thank you.' && s.thanks.left === '' && s.thanks.ready, s.thanks);
  expect('with no connection it says so and keeps the words', /did not send/.test(s.failed.said) && s.failed.kept === 'Мені прикро.' && s.failed.ready, s.failed);
  expect('and the same when the other end refuses', /did not send/.test(s.refused.said) && s.refused.kept === 'Мені прикро.' && s.closed, s.refused);
  expect('no script errors', !page.errors.length, page.errors);
  await page.done();

  console.log('The browser\'s own bar takes the colour of the page, which is what is at the top of every screen');
  for (const [name, o, want] of [['a phone, once in', { w: 390, h: 844, ls: me }, '--bg'], ['a phone, first visit', { w: 390, h: 844 }, '--bg'], ['a wide screen', { w: 1440, h: 900, ls: me }, '--bg'], ['a phone in the dark', { w: 390, h: 844, ls: me, dark: true }, '--bg']]) {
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

  console.log('About: one sheet inside the window, which scrolls to its end, in every language');
  // Again with wider letters, as on a system whose fonts run wider than this one's (not on CI, which is one).
  for (const wide of process.env.CI ? [false] : [false, true]) for (const [w, h] of [[320, 568], [390, 844], [844, 390], [1440, 900]]) for (const ui of kit.languages) {
    page = await open(browser, { w, h, wide, ls: { ...me, ui, learn: kit.languages.find(c => c !== ui) } });
    s = await page.evaluate(() => {
      const q = sel => document.querySelector(sel), box = q('#about'), text = q('#about-text'), out = {};
      q('#about-open').click();
      const r = box.getBoundingClientRect(), close = box.querySelector('.sheet-top button').getBoundingClientRect();
      out.open = box.open; out.inside = r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1;
      out.close = close.top >= r.top && close.bottom <= r.bottom && close.height >= 44;
      out.sideways = text.scrollWidth > text.clientWidth + 1;
      text.scrollTop = text.scrollHeight;
      const last = [...text.children].pop().getBoundingClientRect(), t = text.getBoundingClientRect();
      out.end = last.bottom <= t.bottom + 1 && last.bottom <= innerHeight + 1;
      box.querySelector('.sheet-top button').click();
      out.closed = !box.open;
      return out;
    });
    expect(`${w}x${h} ${ui}${wide ? ' (wider letters)' : ''}`, s.open && s.inside && s.close && !s.sideways && s.end && s.closed, s);
    await page.done();
  }

  console.log('Without scripts, and in print: each language on its own line');
  for (const how of [{ nojs: true }, { nojs: true, w: 390, h: 844 }, { print: true, ls: me }, { print: true, ls: { ...me, ui: 'uk', learn: 'en' } }]) {
    page = await open(browser, { w: 800, h: 1000, ...how });
    await page.setJavaScriptEnabled(true);
    s = await page.evaluate(new Function('return (' + mixedLines.toString() + ')()'));
    expect(how.nojs ? 'no scripts' + (how.w ? ', on a phone' : '') : 'print ' + how.ls.ui + ' > ' + how.ls.learn, !s.length, s.slice(0, 2));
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
    if (said && said < words) litPad = litPad || await page.evaluate(() => { const pad = document.querySelector('#attune li:nth-child(2)'), r = getComputedStyle(document.documentElement); const probe = document.createElement('i'); probe.style.color = r.getPropertyValue('--tint'); document.body.appendChild(probe); const tint = getComputedStyle(probe).color; probe.remove(); const word = getComputedStyle(pad.querySelector('.ch.said')), rest = getComputedStyle(pad.querySelector('.ch:not(.said)')); return getComputedStyle(pad).boxShadow !== 'none' && getComputedStyle(pad.querySelector('.play')).backgroundColor === tint && word.backgroundColor !== rest.backgroundColor && /underline/.test(word.textDecorationLine) && !/underline/.test(rest.textDecorationLine) && word.color === rest.color; }); }
  expect('pressing the phrase plays it, and every word is lit by the end', most === whole && whole > 1, [most, whole]);
  expect('while it plays, its pad wears a ring, its mark is filled, and the words said so far are tinted and underlined, in their own colour', litPad, litPad);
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
    const chip = document.querySelector('#attune [data-slow]'), says = [chip.textContent], width = [Math.round(chip.getBoundingClientRect().width)];
    for (let i = 0; i < 2; i++) {
      chip.click(); says.push(chip.textContent + (localStorage.getItem('pace') || '')); width.push(Math.round(chip.getBoundingClientRect().width));
      row.querySelector('.play').click(); await new Promise(r => setTimeout(r, 300));
    }
    const all = [...document.querySelectorAll('[data-slow]')].every(b => b.textContent === chip.textContent);
    HTMLMediaElement.prototype.play = real;
    return { rates, says, all, width, first: row.firstElementChild.className };
  });
  expect('play leads the pad; the pace says 1× and a press turns it to 0.75× and back, for every phrase, keeps it, and never changes size', /^play\b/.test(s.first) && s.says.join() === '1×,0.75×0.75,1×' && s.rates.join() === '0.75,1' && s.all && new Set(s.width).size === 1, s);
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
