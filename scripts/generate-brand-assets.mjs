import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('H:/Akai/node_modules/playwright');

const ROOT = path.resolve('.');
const PUBLIC_DIR = path.join(ROOT, 'public');

function toDataUri(filePath, mime) {
  const buf = fs.readFileSync(filePath);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

/**
 * Wraps multiple PNG buffers (e.g. 16x16 and 32x32) into a standard Windows .ico file.
 */
function buildIcoFromPngs(entries) {
  const count = entries.length;
  const headerSize = 6 + count * 16;
  let offset = headerSize;

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Icon type
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  for (const { size, png } of entries) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); // Color palette
    entry.writeUInt8(0, 3); // Reserved
    entry.writeUInt16LE(1, 4); // Color planes
    entry.writeUInt16LE(32, 6); // Bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.png)]);
}

async function renderIcon(page, svgMarkup, size, outFile, maskable = false) {
  await page.setViewportSize({ width: size, height: size });
  const pad = maskable ? Math.round(size * 0.14) : 0;
  const bgStyle = maskable
    ? 'background: radial-gradient(circle at 50% 35%, #1e3a8a 0%, #0f172a 70%, #090e1c 100%);'
    : 'background: transparent;';

  await page.setContent(`<!doctype html>
  <html>
    <body style="margin:0;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;overflow:hidden;${bgStyle}">
      <div style="width:${size - pad * 2}px;height:${size - pad * 2}px;display:flex;">
        ${svgMarkup}
      </div>
    </body>
  </html>`);

  const png = await page.screenshot({
    path: path.join(PUBLIC_DIR, outFile),
    type: 'png',
    omitBackground: !maskable,
  });
  console.log(`[ICON OK] ${outFile} (${size}x${size}, ${(png.length / 1024).toFixed(1)} KB)`);
  return png;
}

async function renderOgCard(page) {
  const bgUri = toDataUri(path.join(PUBLIC_DIR, 'assets', 'nightmarket-bg.jpg'), 'image/jpeg');
  const logoUri = toDataUri(path.join(PUBLIC_DIR, 'assets', 'smes-logo.png'), 'image/png');
  const captainUri = toDataUri(path.join(PUBLIC_DIR, 'assets', 'char_fish_captain_sheet.jpg'), 'image/jpeg');
  const foxUri = toDataUri(path.join(PUBLIC_DIR, 'assets', 'char_math_fox_sheet.jpg'), 'image/jpeg');
  const grandpaUri = toDataUri(path.join(PUBLIC_DIR, 'assets', 'char_grandpa_sheet.jpg'), 'image/jpeg');
  const catUri = toDataUri(path.join(PUBLIC_DIR, 'assets', 'char_robo_cat_sheet.jpg'), 'image/jpeg');

  await page.setViewportSize({ width: 1200, height: 630 });
  await page.setContent(`<!doctype html>
  <html lang="zh-Hant">
  <head>
    <meta charset="UTF-8" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@700;900&display=swap" rel="stylesheet" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        width: 1200px;
        height: 630px;
        overflow: hidden;
        font-family: 'Noto Sans TC', 'Microsoft JhengHei', system-ui, sans-serif;
        position: relative;
        background: #0c1222;
        color: #fff;
      }
      .bg {
        position: absolute;
        inset: 0;
        background: url(${bgUri}) center/cover no-repeat;
        filter: saturate(1.15) brightness(0.86);
      }
      .overlay {
        position: absolute;
        inset: 0;
        background: linear-gradient(102deg, rgba(10, 16, 34, 0.94) 0%, rgba(12, 20, 42, 0.86) 52%, rgba(12, 20, 42, 0.42) 100%);
      }
      .top-bar {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 10px;
        background: linear-gradient(90deg, #ef4444 0%, #fbbf24 50%, #38bdf8 100%);
      }
      .content {
        position: relative;
        z-index: 2;
        width: 100%;
        height: 100%;
        padding: 46px 56px;
        display: grid;
        grid-template-columns: 1.14fr 0.96fr;
        gap: 28px;
        align-items: center;
      }
      .school-badge {
        display: inline-flex;
        align-items: center;
        gap: 12px;
        background: rgba(15, 23, 42, 0.86);
        border: 2px solid rgba(251, 191, 36, 0.65);
        border-radius: 999px;
        padding: 8px 20px 8px 10px;
        font-size: 20px;
        font-weight: 700;
        color: #fef3c7;
        margin-bottom: 22px;
        box-shadow: 0 10px 24px rgba(0,0,0,0.45);
      }
      .school-badge img {
        width: 40px;
        height: 40px;
        border-radius: 50%;
        background: #fff;
        padding: 2px;
      }
      .kicker {
        font-size: 25px;
        font-weight: 900;
        color: #fde047;
        letter-spacing: 0.06em;
        margin-bottom: 10px;
        text-shadow: 0 3px 12px rgba(0,0,0,0.7);
      }
      h1 {
        font-size: 66px;
        font-weight: 900;
        line-height: 1.1;
        white-space: nowrap;
        margin-bottom: 18px;
        background: linear-gradient(135deg, #ffffff 0%, #fef08a 45%, #fb923c 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        filter: drop-shadow(0 6px 18px rgba(0,0,0,0.65));
      }
      .subtitle {
        font-size: 24px;
        font-weight: 700;
        line-height: 1.5;
        color: #e2e8f0;
        margin-bottom: 28px;
        max-width: 620px;
      }
      .pills {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
      }
      .pill {
        padding: 10px 18px;
        border-radius: 14px;
        font-size: 19px;
        font-weight: 900;
        border: 2px solid rgba(251, 191, 36, 0.55);
        background: rgba(15, 23, 42, 0.82);
        color: #fef3c7;
        box-shadow: 0 8px 18px rgba(0,0,0,0.4);
      }
      .pill--cyan {
        border-color: rgba(56, 189, 248, 0.7);
        color: #bae6fd;
      }
      .right-stage {
        display: flex;
        flex-direction: column;
        gap: 18px;
        align-items: center;
      }
      .lantern-sign {
        width: 100%;
        text-align: center;
        padding: 16px 22px;
        border-radius: 22px;
        background: linear-gradient(180deg, rgba(185, 28, 28, 0.96), rgba(127, 29, 29, 0.96));
        border: 4px solid #fbbf24;
        box-shadow: 0 18px 38px rgba(0,0,0,0.55);
      }
      .lantern-sign small {
        display: block;
        font-size: 17px;
        font-weight: 700;
        color: #fde68a;
        margin-bottom: 4px;
      }
      .lantern-sign strong {
        font-size: 46px;
        font-weight: 900;
        letter-spacing: 0.04em;
        color: #ffffff;
      }
      .cast-grid {
        width: 100%;
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 14px;
      }
      .cast-card {
        display: flex;
        align-items: center;
        gap: 12px;
        background: rgba(15, 23, 42, 0.88);
        border: 2.5px solid rgba(251, 191, 36, 0.55);
        border-radius: 18px;
        padding: 10px 12px;
        box-shadow: 0 12px 26px rgba(0,0,0,0.5);
      }
      .avatar {
        width: 62px;
        height: 62px;
        border-radius: 14px;
        background-repeat: no-repeat;
        background-size: 315% auto;
        background-position: 6% 16%;
        background-color: #fef3c7;
        border: 2px solid rgba(255,255,255,0.4);
        flex-shrink: 0;
      }
      .cast-card b {
        display: block;
        font-size: 18px;
        white-space: nowrap;
        color: #fffbeb;
      }
      .cast-card span {
        display: block;
        font-size: 13.5px;
        white-space: nowrap;
        color: #93c5fd;
        font-weight: 700;
      }
    </style>
  </head>
  <body>
    <div class="bg"></div>
    <div class="overlay"></div>
    <div class="top-bar"></div>
    <div class="content">
      <div>
        <div class="school-badge">
          <img src="${logoUri}" alt="石門國小校徽" />
          <span>桃園市龍潭區石門國民小學・鱻魚特色學園</span>
        </div>
        <div class="kicker">🏮 石門夜市撈金魚 3D 數學競技場</div>
        <h1>數學×活魚大作戰</h1>
        <p class="subtitle">一邊逛石門夜市撈金魚，一邊練就閃電心算力！支援單人挑戰 AI 與雙人即時 PK。</p>
        <div class="pills">
          <span class="pill">🎮 單人 AI / 雙人對戰</span>
          <span class="pill pill--cyan">🧮 加減乘除・9×9・方程</span>
          <span class="pill">🦸 4 位 3D 角色</span>
          <span class="pill pill--cyan">🏆 雲端去識別化英雄榜</span>
        </div>
      </div>

      <div class="right-stage">
        <div class="lantern-sign">
          <small>✨ 限時搶撈石門黃金活魚 ✨</small>
          <strong>7 × 8 = ?</strong>
        </div>
        <div class="cast-grid">
          <div class="cast-card">
            <div class="avatar" style="background-image:url(${captainUri})"></div>
            <div><b>小鱻魚隊長</b><span>黃金活魚 +20%</span></div>
          </div>
          <div class="cast-card">
            <div class="avatar" style="background-image:url(${grandpaUri})"></div>
            <div><b>夜市阿公</b><span>古早厚紙網</span></div>
          </div>
          <div class="cast-card">
            <div class="avatar" style="background-image:url(${foxUri})"></div>
            <div><b>神算小狐</b><span>疾風連擊倍率</span></div>
          </div>
          <div class="cast-card">
            <div class="avatar" style="background-image:url(${catUri})"></div>
            <div><b>招財機甲貓</b><span>磁力精準撈網</span></div>
          </div>
        </div>
      </div>
    </div>
  </body>
  </html>`, { waitUntil: 'networkidle' });

  // Wait for Noto Sans TC webfont to finish loading
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);

  const outPath = path.join(PUBLIC_DIR, 'og-preview.png');
  const buf = await page.screenshot({ path: outPath, type: 'png' });
  const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
  console.log(`[OG OK] og-preview.png (1200x630, ${(buf.length / 1024).toFixed(1)} KB, sha256=${hash})`);
  return hash;
}

async function main() {
  const svgMarkup = fs.readFileSync(path.join(PUBLIC_DIR, 'favicon.svg'), 'utf8');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1 });

    const png16 = await renderIcon(page, svgMarkup, 16, 'favicon-16.png', false);
    const png32 = await renderIcon(page, svgMarkup, 32, 'favicon-32.png', false);
    const ico = buildIcoFromPngs([
      { size: 16, png: png16 },
      { size: 32, png: png32 },
    ]);
    fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon.ico'), ico);
    console.log(`[ICO OK] favicon.ico (${(ico.length / 1024).toFixed(1)} KB)`);

    await renderIcon(page, svgMarkup, 180, 'apple-touch-icon.png', true);
    await renderIcon(page, svgMarkup, 192, 'icon-192.png', false);
    await renderIcon(page, svgMarkup, 512, 'icon-512.png', false);
    await renderIcon(page, svgMarkup, 192, 'icon-maskable-192.png', true);
    await renderIcon(page, svgMarkup, 512, 'icon-maskable-512.png', true);

    const ogHash = await renderOgCard(page);

    // Auto-update ?v=<hash> inside index.html if present
    const indexPath = path.join(ROOT, 'index.html');
    const html = fs.readFileSync(indexPath, 'utf8');
    const updated = html.replace(/og-preview\.png(?:\?v=[a-f0-9]+)?/g, `og-preview.png?v=${ogHash}`);
    if (updated !== html) {
      fs.writeFileSync(indexPath, updated, 'utf8');
      console.log(`[HTML OK] Updated og-preview.png?v=${ogHash} in index.html`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
