// Screenshots of the page in its main states, for looking at a change before and after.
// Usage: node shots.js [name]     writes tests/out/<name>/*.png   (name defaults to "now")
const fs = require('fs'), path = require('path');
const { launch, open } = require('./lib');

const me = { ui: 'en', learn: 'uk', me: 'm', you: 'f' }, pinned = { ...me, ours: 'same-team' };
const click = sel => `document.querySelector(${JSON.stringify(sel)}).click()`;
// A group is opened the way a reader opens it: by a press on its name.
const group = id => `document.querySelector('#nav a[href="#${id}"]').click()`;
const phone = { w: 390, h: 844, dpr: 2 }, desk = { w: 1440, h: 900 }, laptop = { w: 1288, h: 666 };
const scenes = [
  { name: 'phone-first', ...phone },
  { name: 'phone-groups', ...phone, ls: pinned },
  { name: 'phone-groups-nothing-starred', ...phone, ls: me },
  { name: 'phone-group', ...phone, ls: pinned, act: [group('sorry')] },
  { name: 'phone-group-longest-starred', ...phone, ls: { ...me, ours: 'twenty-and-back' }, act: [group('stop')] },
  { name: 'phone-last-group', ...phone, ls: pinned, act: [group('attach')] },
  { name: 'phone-faith', ...phone, ls: pinned, act: [group('faith')] },
  { name: 'phone-dark-faith', ...phone, dark: true, ls: { ...pinned, ui: 'uk', learn: 'en', me: 'f', you: 'm' }, act: [group('faith')] },
  { name: 'phone-browser', w: 390, h: 664, dpr: 2, ls: pinned, act: [group('calm')] },
  { name: 'small-phone-browser', w: 375, h: 553, dpr: 2, ls: { ...me, ours: 'we-misunderstood' }, act: [group('yes')] },
  { name: 'phone-practice', ...phone, ls: me, act: [click('button[data-view=practice]'), click('#p-show')] },
  { name: 'phone-done', ...phone, ls: me, act: [click('button[data-view=practice]'), `while (!document.querySelector('#p-play').hidden) { ${click('#p-show')}; ${click('#p-good')}; }`] },
  { name: 'phone-choosing', ...phone, ls: me, act: [`document.querySelector('main').scrollTop = 99999`] },
  { name: 'phone-about', ...phone, ls: { ...me, ui: 'uk', learn: 'en' }, act: [click('#about-open')] },
  { name: 'phone-dark', ...phone, dark: true, ls: { ...pinned, ui: 'uk', learn: 'en', me: 'f', you: 'm' } },
  { name: 'phone-dark-group', ...phone, dark: true, ls: { ...pinned, ui: 'uk', learn: 'en', me: 'f', you: 'm' }, act: [group('stop')] },
  { name: 'small-phone', w: 320, h: 568, dpr: 2, ls: pinned },
  { name: 'reader-window', w: 504, h: 799, dpr: 2, dark: true, ls: me },
  { name: 'small-phone-group', w: 320, h: 568, dpr: 2, ls: { ...me, ours: 'twenty-and-back' }, act: [group('calm')] },
  { name: 'landscape-group', w: 844, h: 390, dpr: 2, ls: pinned, act: [group('atone')] },
  { name: 'tablet', w: 820, h: 1180, ls: { ...pinned, ui: 'uk', learn: 'en' } },
  { name: 'laptop', ...laptop, ls: pinned },
  { name: 'laptop-group', ...laptop, ls: pinned, act: [group('attune')] },
  { name: 'laptop-practice', ...laptop, ls: pinned, act: [click('button[data-view=practice]'), click('#p-show')] },
  { name: 'desk-first', ...desk },
  { name: 'desk-groups', ...desk, ls: pinned },
  { name: 'desk-group', ...desk, ls: pinned, act: [group('calm')] },
  { name: 'desk-practice', ...desk, ls: pinned, act: [click('button[data-view=practice]'), click('#p-show')] },
  { name: 'desk-about-dark', ...desk, dark: true, ls: { ...me, ui: 'uk', learn: 'en' }, act: [click('#about-open')] },
  { name: 'desk-choosing', ...desk, ls: pinned, act: [`document.querySelector('main').scrollTop = 99999`] },
  { name: 'review-sheet', ...phone, file: 'review.html', ls: { 'review-lang': 'uk' } },
  { name: 'no-js', ...phone, dpr: 1, nojs: true, full: true },
  { name: 'print', w: 800, h: 1000, print: true, full: true, ls: pinned },
  { name: 'print-nothing-starred', w: 800, h: 1000, print: true, full: true, ls: me },
];

(async () => {
  const out = path.join(__dirname, 'out', process.argv[2] || 'now');
  fs.mkdirSync(out, { recursive: true });
  const browser = await launch();
  for (const scene of scenes) {
    const page = await open(browser, scene);
    for (const step of scene.act || []) await page.evaluate(step);
    await new Promise(r => setTimeout(r, 350));
    await page.screenshot({ path: path.join(out, scene.name + '.png'), fullPage: !!scene.full });
    if (page.errors.length) console.log(scene.name, page.errors.join(' | '));
    await page.done();
  }
  await browser.close();
  console.log('wrote ' + scenes.length + ' screenshots to ' + out);
})();
