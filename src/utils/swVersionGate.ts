export const MATH_FISH_CACHE_PREFIX = 'math-fish-';

export interface ParsedBuildVersion {
  semver: [number, number, number];
  hash: string;
}

export function parseSwVersion(v: string): ParsedBuildVersion | null {
  const m = String(v ?? '')
    .trim()
    .match(/^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9a-z]+))?/i);
  if (!m) return null;
  return {
    semver: [Number(m[1]), Number(m[2]), Number(m[3])],
    hash: (m[4] || '').toLowerCase(),
  };
}

/**
 * 版本更新閘門：
 * - 完全相同 -> false（忽略重複事件）
 * - semver 較新（數值比對，避免 1.9 > 1.10 陷阱） -> true
 * - semver 較舊 -> false（忽略 CDN 邊緣殘留舊檔）
 * - 同 semver 但 git hash 不同 -> true（未 bump 版本的新 commit 仍要更新）
 * - 同 semver 同 hash（僅時間戳不同） -> false（同 code 重建不是新版）
 * - 任一邊格式無法解析 -> true（fail-open，寧可提示不漏真更新）
 */
export function isNewerSwVersion(candidateVer: string, currentVer: string): boolean {
  const cand = String(candidateVer ?? '').trim();
  const curr = String(currentVer ?? '').trim();
  if (!cand || !curr) return true;
  if (cand === curr) return false;

  const w = parseSwVersion(cand);
  const a = parseSwVersion(curr);
  if (!w || !a) return true;

  for (let i = 0; i < 3; i++) {
    if (w.semver[i] > a.semver[i]) return true;
    if (w.semver[i] < a.semver[i]) return false;
  }

  if (!w.hash || !a.hash) return false;
  return w.hash !== a.hash;
}

/**
 * 共用網域快取隔離守則：只辨識並管理 math-fish- 前綴的快取，絕不波及 cagoooo.github.io 其他工具。
 */
export function isOwnCacheName(cacheKey: string): boolean {
  return String(cacheKey).startsWith(MATH_FISH_CACHE_PREFIX);
}
