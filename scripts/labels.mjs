// Draws the ink masks for the paper bags and the burlap sack with the site's own typeface.
//   RAW_DIR=<dir> node scripts/labels.mjs      (needs Playwright)
import { createRequire } from 'node:module';
import path from 'node:path';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const raw = process.env.RAW_DIR ?? '.shots/raw';
const font = (file) => `data:font/woff2;base64,${readFileSync(`public/fonts/${file}`).toString('base64')}`;
const css = `
@font-face{font-family:S;src:url(${font('sansita-900.woff2')})}
@font-face{font-family:F;font-weight:400 700;src:url(${font('familjen-grotesk.woff2')})}
*{margin:0;box-sizing:border-box}body{background:#000;color:#fff;font-family:S;position:relative;overflow:hidden}`;

// Sun over a hill of embers: the house mark, also used on the page.
const mark = (size) => `<svg width="${size}" viewBox="0 0 64 64" fill="#fff"><path d="M32 6c3 9 14 13 14 25a14 14 0 0 1-28 0c0-6 3-9 6-13 1 4 3 5 5 5 0-6 0-11 3-17Z"/><path d="M4 58c4-9 15-14 28-14s24 5 28 14Z"/></svg>`;

const bag = (name, roast, notes) => `<style>${css}
body{width:1536px;height:1280px}
.f{position:absolute;left:77px;width:614px;top:250px;height:1030px;padding:64px 50px 0;text-align:left}
h1{font-size:152px;line-height:.8;letter-spacing:-.02em}
h2{font-size:104px;line-height:.9;margin-top:74px;color:#000}
.b{position:absolute;left:0;right:0;top:470px;height:330px;background:#fff;padding:38px 50px;color:#000}
.b h2{margin:0}
p{font:600 34px/1.25 F;color:#000;margin-top:12px}
.g{position:absolute;left:50px;right:50px;bottom:78px;font:600 34px/1.2 F;color:#fff;display:flex;justify-content:space-between}
.m{position:absolute;right:44px;top:66px}
</style><div class="f"><h1>Brasa<br>Mansa</h1><div class="m">${mark(118)}</div>
<div class="b"><h2>${name}</h2><p>${roast}<br>${notes}</p></div>
<div class="g"><span>Café torrado<br>em fogo baixo</span><span style="text-align:right">250 g<br>em grãos</span></div></div>`;

const sack = `<style>${css}
body{width:1024px;height:640px;text-align:center;padding-top:30px}
h1{font-size:220px;line-height:.78;letter-spacing:-.015em}p{font:700 62px/1.1 F;margin-top:34px}</style>
<h1>Brasa<br>Mansa</h1><p>Café cru, 60 kg</p>`;

const browser = await chromium.launch();
const shoot = async (file, html, width, height) => {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(raw, file) });
  await page.close();
};
await shoot('label_faisca.png', bag('Faísca', 'Torra clara', 'Laranja, mel, chá preto'), 1536, 1280);
await shoot('label_mansa.png', bag('Mansa', 'Torra média', 'Caramelo, castanha, cacau'), 1536, 1280);
await shoot('label_ticao.png', bag('Tição', 'Torra escura', 'Chocolate amargo, melado'), 1536, 1280);
await shoot('label_sack.png', sack, 1024, 640);
await browser.close();
