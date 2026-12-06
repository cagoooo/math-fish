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
const notes = '雙人模式全面升級為左右雙獨立 3D 魚池（支援大觸屏多點零撞手、各自衝分/同題搶答、4連擊浪花加速與平板上下面對面翻轉）';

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
