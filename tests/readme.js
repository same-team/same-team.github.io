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
  // A group is opened by a press on its name, and one of its pads is pressed.
  const bring = async (page, id) => { await page.evaluate(id => document.querySelector(`#nav a[href="#${id}"]`).click(), id); await sleep(500); };
  // (The pointer leaves the pad afterwards, so the picture shows it as a phone does, with nothing hovering.)
  const play = async (page, id, pad, ms) => { await page.click(`#${id} li:nth-child(${pad}) .ph.tgt`); await page.mouse.move(2, 2); await sleep(ms); };

  await shoot('phone-groups', { w: 390, h: 844, dpr: 2, ls: pair }, () => sleep(200));
  await shoot('phone-group', { w: 390, h: 844, dpr: 2, ls: pair }, async page => {
    await bring(page, 'stop');
    await play(page, 'stop', 2, 1100);
  });
  await shoot('phone-practice', { w: 390, h: 844, dpr: 2, ls: pair }, async page => {
    await page.evaluate(() => { document.querySelector('button[data-view=practice]').click(); document.querySelector('#p-show').click(); });
    await sleep(700);
  });
  // The picture a link to the site shows when it is shared, and the icon a phone uses for a bookmark.
  const rings = size => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}"><circle cx="12.5" cy="16" r="7" fill="none" stroke="#7a2e14" stroke-width="2.6"/><circle cx="19.5" cy="16" r="7" fill="none" stroke="#7a2e14" stroke-width="2.6"/></svg>`;
  const draw = async (file, w, h, html) => {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h });
    await page.setContent(`<!doctype html><meta charset="utf-8"><body style="margin:0;width:${w}px;height:${h}px;background:#f6f0eb;color:#1f1411;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif">${html}`);
    await page.screenshot({ path: path.join(ROOT, file) });
    await page.close();
    console.log('wrote ' + file);
  };
  await draw('og.png', 1200, 630, `
    <div style="box-sizing:border-box;height:100%;padding:56px 72px;display:flex;flex-direction:column">
      <div style="display:flex;align-items:center;gap:22px">
        ${rings(104)}
        <div>
          <div style="font-size:66px;font-weight:700;letter-spacing:-.015em;line-height:1.1">Same Team</div>
          <div style="font-size:38px;color:#4f3f38;line-height:1.2" lang="uk">Одна команда</div>
        </div>
      </div>
      <div style="margin:auto 0;background:#ffffff;border-radius:36px;padding:40px 48px 44px;display:flex;align-items:center;gap:40px">
        <div style="flex:none;width:124px;height:124px;border-radius:50%;background:#7a2e14;display:grid;place-items:center"><svg viewBox="0 0 24 24" width="50" height="50"><path d="M7 4.5v15l13-7.5z" fill="#ffffff"/></svg></div>
        <div>
          <div style="font-size:86px;font-weight:700;letter-spacing:-.01em;line-height:1.2" lang="uk"><span style="background:#f5dfd5;text-decoration:underline;text-decoration-color:#7a2e14;text-decoration-thickness:6px;text-underline-offset:.17em;text-decoration-skip-ink:none">Ми одна </span>команда.</div>
          <div style="font-size:46px;margin-top:16px">We’re on the same team.</div>
        </div>
      </div>
      <div style="font-size:36px;font-weight:600;line-height:1.3">Words for making peace.</div>
      <div style="font-size:36px;line-height:1.3;color:#4f3f38">For couples who speak different languages.</div>
    </div>`);
  for (const [file, size] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
    await draw(file, size, size, `<div style="height:100%;display:grid;place-items:center">${rings(Math.round(size * 0.78))}</div>`);
  }
  await browser.close();
})();
