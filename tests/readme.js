// The README's pictures, taken from the built page so they never show something it does not do.
// Usage: node readme.js     writes docs/images/*.png, og.png and the icons
const fs = require('fs'), path = require('path');
const { ROOT, launch, open, sleep } = require('./lib');

const pair = { ui: 'en', learn: 'uk', me: 'm', you: 'f', ours: 'same-team' };
const out = path.join(ROOT, 'docs', 'images');

(async () => {
  fs.mkdirSync(out, { recursive: true });
  // Playback is on (and muted) so a phrase can be caught mid-play, with its letters lit.
  const browser = await launch({ playback: true });
  const shoot = async (name, scene, steps) => {
    const page = await open(browser, scene);
    await steps(page);
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.screenshot({ path: path.join(out, name + '.png') });
    await page.done();
    console.log('wrote docs/images/' + name + '.png');
  };
  const play = async (page, row, ms) => { await page.click(`.group.on li:nth-child(${row}) .play`); await sleep(ms); };

  for (const dark of [false, true]) {
    await shoot('page-' + (dark ? 'dark' : 'light'), { w: 1280, h: 760, dpr: 2, dark, ls: { ...pair, group: 'sorry' } }, page => play(page, 2, 1500));
  }
  await shoot('phone-menu', { w: 390, h: 780, dpr: 2, ls: pair }, () => sleep(200));
  await shoot('phone-group', { w: 390, h: 780, dpr: 2, ls: pair }, async page => {
    await page.evaluate(() => document.querySelectorAll('#nav button')[4].click());
    await play(page, 3, 900);
  });
  await shoot('phone-practice', { w: 390, h: 780, dpr: 2, ls: pair }, async page => {
    await page.evaluate(() => { document.querySelector('[data-view=practice]').click(); document.querySelector('#p-show').click(); });
    await sleep(700);
  });

  // The picture a link to the site shows when it is shared, and the icons for a home screen.
  const rings = size => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}"><circle cx="12.5" cy="16" r="7" fill="none" stroke="#96462a" stroke-width="2.6"/><circle cx="19.5" cy="16" r="7" fill="none" stroke="#96462a" stroke-width="2.6"/></svg>`;
  const draw = async (file, w, h, html) => {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h });
    await page.setContent(`<!doctype html><meta charset="utf-8"><body style="margin:0;width:${w}px;height:${h}px;background:#faefe9;color:#2b1d19;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif">${html}`);
    await page.screenshot({ path: path.join(ROOT, file) });
    await page.close();
    console.log('wrote ' + file);
  };
  await draw('og.png', 1200, 630, `
    <div style="box-sizing:border-box;height:100%;padding:64px 80px;display:flex;flex-direction:column">
      <div style="display:flex;align-items:center;gap:22px">
        ${rings(84)}
        <div>
          <div style="font-size:54px;font-weight:700;letter-spacing:-.015em;line-height:1.1">Same Team</div>
          <div style="font-size:32px;color:#6d574f;line-height:1.2" lang="uk">Одна команда</div>
        </div>
      </div>
      <div style="margin:auto 0;background:#f3e0d6;border-radius:28px;padding:44px 52px">
        <div style="font-size:76px;font-weight:700;letter-spacing:-.01em;line-height:1.15" lang="uk"><span style="color:#96462a">Ми одна</span> команда.</div>
        <div style="font-size:34px;font-style:italic;color:#6d574f;margin-top:10px"><span style="color:#96462a">My odná</span> kománda.</div>
        <div style="font-size:40px;margin-top:14px">We’re on the same team.</div>
      </div>
      <div style="font-size:30px;color:#6d574f">Words for making peace, for couples who speak different languages.</div>
    </div>`);
  for (const [file, size] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
    await draw(file, size, size, `<div style="height:100%;display:grid;place-items:center">${rings(Math.round(size * 0.78))}</div>`);
  }
  await browser.close();
})();
