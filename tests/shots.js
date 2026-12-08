// Screenshots of the page in its main states, for looking at a change before and after.
// Usage: node shots.js [name]     writes tests/out/<name>/*.png   (name defaults to "now")
const fs = require('fs'), path = require('path');
const { launch, open } = require('./lib');

const me = { ui: 'en', learn: 'uk', me: 'm', you: 'f' }, pinned = { ...me, ours: 'same-team' };
const click = sel => `document.querySelector(${JSON.stringify(sel)}).click()`;
const group = n => `document.querySelectorAll('#nav button')[${n}].click()`;
const phone = { w: 390, h: 844, dpr: 2 }, desk = { w: 1440, h: 900 }, laptop = { w: 1288, h: 666 }, wide = { w: 1500, h: 780 };
const scenes = [
  { name: 'phone-first', ...phone },
  { name: 'phone-menu', ...phone, ls: me },
  { name: 'phone-group', ...phone, ls: pinned, act: [group(1)] },
  { name: 'phone-group-nothing-starred', ...phone, ls: me, act: [group(0)] },
  { name: 'phone-group-longest-starred', ...phone, ls: { ...me, ours: 'twenty-and-back' }, act: [group(4)] },
  { name: 'phone-browser', w: 390, h: 664, dpr: 2, ls: pinned, act: [group(3)] },
  { name: 'small-phone-browser', w: 375, h: 553, dpr: 2, ls: { ...me, ours: 'we-misunderstood' }, act: [group(2)] },
  { name: 'phone-practice', ...phone, ls: me, act: [click('[data-view=practice]'), click('#p-show')] },
  { name: 'phone-done', ...phone, ls: me, act: [click('[data-view=practice]'), `while (!document.querySelector('#p-play').hidden) { ${click('#p-show')}; ${click('#p-good')}; }`] },
  { name: 'phone-choosing', ...phone, ls: me, act: [click('#change')] },
  { name: 'phone-about', ...phone, ls: { ...me, ui: 'uk', learn: 'en' }, act: [click('#about-open')] },
  { name: 'phone-dark', ...phone, dark: true, ls: { ...pinned, ui: 'uk', learn: 'en', me: 'f', you: 'm' } },
  { name: 'small-phone', w: 320, h: 568, dpr: 2, ls: pinned },
  { name: 'landscape-group', w: 844, h: 390, dpr: 2, ls: pinned, act: [group(7)] },
  { name: 'tablet', w: 820, h: 1180, ls: { ...pinned, ui: 'uk', learn: 'en' } },
  { name: 'laptop-empty', ...laptop, ls: { ...me, group: 'sorry' } },
  { name: 'laptop-pinned', ...laptop, ls: { ...pinned, group: 'attune' } },
  { name: 'laptop-practice', ...laptop, ls: pinned, act: [click('[data-view=practice]'), click('#p-show')] },
  { name: 'wide-empty', ...wide, ls: { ...me, group: 'sorry' } },
  { name: 'desk-first', ...desk },
  { name: 'desk-list', ...desk, ls: pinned },
  { name: 'desk-practice', ...desk, ls: pinned, act: [click('[data-view=practice]'), click('#p-show')] },
  { name: 'desk-about-dark', ...desk, dark: true, ls: { ...me, ui: 'uk', learn: 'en' }, act: [click('#about-open')] },
  { name: 'desk-choosing', ...desk, ls: pinned, act: [click('#change')] },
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
