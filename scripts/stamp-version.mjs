import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('.');
const DIST_DIR = path.join(ROOT, 'dist');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

function getGitShortHash() {
  const fromEnv = process.env.GITHUB_SHA;
  if (fromEnv && /^[0-9a-f]{7,}$/i.test(fromEnv)) {
    return fromEnv.slice(0, 7).toLowerCase();
  }
  try {
    return execSync('git rev-parse --short=7 HEAD', { encoding: 'utf8' }).trim().toLowerCase();
  } catch {
    return 'local00';
  }
}

const appVersion = String(PKG.version || '1.0.0');
const gitHash = getGitShortHash();
// Deterministic per commit (no timestamp) to prevent false-positive SW updates on CI reruns
const buildVersion = `${appVersion}-${gitHash}`;
const notes = '3D 指哪撈哪精準點擊、開局 3-2-1 倒數、最後 10 秒 Fever Time 衝刺 1.5x、記住偏好與個人最高分、雙人錯題診斷切換、老師一鍵派題 QR Code';

const swPath = path.join(DIST_DIR, 'sw.js');
const htmlPath = path.join(DIST_DIR, 'index.html');
const verJsonPath = path.join(DIST_DIR, 'version.json');

if (!fs.existsSync(swPath) || !fs.existsSync(htmlPath)) {
  console.error('[stamp-version] dist/sw.js or dist/index.html missing. Run vite build first.');
  process.exit(1);
}

const swRaw = fs.readFileSync(swPath, 'utf8');
const swStamped = swRaw.replace(/__BUILD_VERSION__/g, buildVersion);
fs.writeFileSync(swPath, swStamped, 'utf8');

const htmlRaw = fs.readFileSync(htmlPath, 'utf8');
const htmlStamped = htmlRaw.replace(/__PAGE_BUILD_VERSION__/g, buildVersion);
fs.writeFileSync(htmlPath, htmlStamped, 'utf8');

const versionPayload = {
  version: buildVersion,
  appVersion,
  gitHash,
  notes,
};
fs.writeFileSync(verJsonPath, `${JSON.stringify(versionPayload, null, 2)}\n`, 'utf8');

// Strict sentinel self-check (exact tokens only, avoiding Firebase SDK __UPPERCASE__ false positives)
const swCheck = fs.readFileSync(swPath, 'utf8');
const htmlCheck = fs.readFileSync(htmlPath, 'utf8');
if (swCheck.includes('__BUILD_VERSION__')) {
  console.error('[stamp-version] ERROR: __BUILD_VERSION__ still present in dist/sw.js');
  process.exit(1);
}
if (htmlCheck.includes('__PAGE_BUILD_VERSION__')) {
  console.error('[stamp-version] ERROR: __PAGE_BUILD_VERSION__ still present in dist/index.html');
  process.exit(1);
}

console.log(`[stamp-version] OK -> ${buildVersion} (dist/sw.js, dist/index.html, dist/version.json)`);
