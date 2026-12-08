// The layout level the page settles on in each view, at the sizes that matter, with nothing
// starred and with one phrase starred. The sweep only fails when something scrolls; it says
// nothing when a change quietly costs a level (smaller type, one language in the menu). Run
// this before and after a change to the layout or to the phrases, and compare.
// Usage: node levels.js [phrase id to star]     (default: the longest Ukrainian phrase)
const { launch, open, sleep } = require('./lib');
(async () => {
  const b = await launch();
  const sizes = [[360, 640], [375, 553], [375, 667], [390, 664], [390, 844], [430, 932], [844, 390], [768, 1024], [1288, 666], [1440, 900]];
  const lv = p => p.evaluate(() => { const c = document.documentElement.classList; return ['roomy', 'cosy'].find(n => c.contains(n)) || ['fit3', 'fit2', 'lean', 'fit1'].find(n => c.contains(n)); });
  const over = p => p.evaluate(() => ['main', '.side', '.body'].map(s => { const e = document.querySelector(s); return Math.max(0, e.scrollHeight - e.clientHeight); }).join('/'));
  for (const [w, h] of sizes) for (const dir of ['en>uk', 'uk>en']) for (const star of ['', process.argv[2] || 'twenty-and-back']) {
    const [ui, learn] = dir.split('>');
    const p = await open(b, { w, h, ls: { ui, learn, me: 'm', you: 'f', ...(star ? { ours: star } : {}) } });
    await sleep(60);
    const out = ['menu ' + await lv(p) + ' ' + await over(p)];
    await p.evaluate(() => document.querySelectorAll('#nav button')[3].click()); await sleep(60);
    out.push('group ' + await lv(p) + ' ' + await over(p));
    await p.evaluate(() => { const back = document.querySelector('#back'); if (back.offsetParent) back.click(); document.querySelector('button[data-view=practice]').click(); }); await sleep(60);
    out.push('ask ' + await lv(p) + ' ' + await over(p));
    await p.evaluate(() => document.querySelector('#p-show').click()); await sleep(60);
    out.push('answer ' + await lv(p) + ' ' + await over(p));
    console.log(`${w}x${h} ${dir} ${star ? 'starred  ' : 'unstarred'}  ${out.join('   ')}`);
    await p.done();
  }
  await b.close();
})();
