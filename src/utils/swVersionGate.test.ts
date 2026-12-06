import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { isNewerSwVersion, isOwnCacheName } from './swVersionGate';

describe('swVersionGate Service Worker 版本閘門與快取隔離', () => {
  it('完全相同的版本判定為非新版', () => {
    expect(isNewerSwVersion('1.2.0-abc1234', '1.2.0-abc1234')).toBe(false);
  });

  it('同版號同雜湊只差時間戳判定為非新版（防 CI 重跑假更新）', () => {
    expect(isNewerSwVersion('1.2.0-abc1234-9999', '1.2.0-abc1234-1111')).toBe(false);
  });

  it('semver 較舊一律忽略（防 CDN 殘留舊版循環）', () => {
    expect(isNewerSwVersion('1.1.9-fffffff', '1.2.0-abc1234')).toBe(false);
    expect(isNewerSwVersion('1.9.9-abc1234', '1.10.0-abc1234')).toBe(false);
  });

  it('semver 較新正確放行（含 1.10.0 > 1.9.9 數值比對陷阱）', () => {
    expect(isNewerSwVersion('1.2.1-abc1234', '1.2.0-abc1234')).toBe(true);
    expect(isNewerSwVersion('1.10.0-abc1234', '1.9.9-zzzzzzz')).toBe(true);
  });

  it('同 semver 但 git hash 不同放行（涵蓋未 bump 的 hotfix）', () => {
    expect(isNewerSwVersion('1.2.0-def5678', '1.2.0-abc1234')).toBe(true);
  });

  it('任一邊格式無法解析時採用 fail-open', () => {
    expect(isNewerSwVersion('legacy-v1', '1.2.0-abc1234')).toBe(true);
    expect(isNewerSwVersion('1.2.0-abc1234', '')).toBe(true);
  });

  it('共用網域快取隔離：只匹配 math-fish- 前綴，絕不誤刪他站快取', () => {
    expect(isOwnCacheName('math-fish-1.1.0-abc1234')).toBe(true);
    expect(isOwnCacheName('akai-3.6.223')).toBe(false);
    expect(isOwnCacheName('workbox-precache-v2-https://cagoooo.github.io/course/')).toBe(false);
    expect(isOwnCacheName('google-fonts-cache')).toBe(false);
  });

  it('public/sw.js activate 只刪 math-fish- 舊快取，保留現行版與他站快取', async () => {
    const swCode = fs
      .readFileSync(path.resolve('public/sw.js'), 'utf8')
      .replace(/__BUILD_VERSION__/g, '1.2.0-new1234');

    const listeners: Record<string, (e: unknown) => void> = {};
    const deleted: string[] = [];
    const existingKeys = [
      'math-fish-1.1.0-old0000',
      'math-fish-1.2.0-new1234',
      'other-site-v1',
      'workbox-precache-v2-https://cagoooo.github.io/Akai/',
    ];

    const sandbox = {
      self: {
        location: { origin: 'https://cagoooo.github.io' },
        addEventListener: (type: string, fn: (e: unknown) => void) => {
          listeners[type] = fn;
        },
        clients: {
          claim: () => Promise.resolve(),
          matchAll: () => Promise.resolve([]),
        },
      },
      caches: {
        keys: () => Promise.resolve(existingKeys),
        delete: (k: string) => {
          deleted.push(k);
          return Promise.resolve(true);
        },
      },
      URL,
      Request,
      Response,
    };
    vm.runInNewContext(swCode, sandbox);

    let waitPromise: Promise<unknown> | null = null;
    listeners.activate({
      waitUntil: (p: Promise<unknown>) => {
        waitPromise = p;
      },
    });
    await waitPromise;

    expect(deleted).toEqual(['math-fish-1.1.0-old0000']);
  });

  it('public/sw.js 導覽請求繞過 HTTP 快取（cache: no-cache, redirect: manual）', async () => {
    const swCode = fs
      .readFileSync(path.resolve('public/sw.js'), 'utf8')
      .replace(/__BUILD_VERSION__/g, '1.2.0-new1234');

    const listeners: Record<string, (e: unknown) => void> = {};
    let capturedReq: Request | null = null;
    const sandbox = {
      self: {
        location: { origin: 'https://cagoooo.github.io' },
        addEventListener: (type: string, fn: (e: unknown) => void) => {
          listeners[type] = fn;
        },
      },
      caches: {
        open: () => Promise.resolve({ put: () => Promise.resolve(), match: () => Promise.resolve(undefined) }),
        match: () => Promise.resolve(undefined),
      },
      fetch: (req: Request) => {
        capturedReq = req;
        return Promise.resolve({ ok: true, type: 'basic', clone: () => ({}) });
      },
      URL,
      Request,
      Response,
    };
    vm.runInNewContext(swCode, sandbox);

    let responded: Promise<unknown> | null = null;
    listeners.fetch({
      request: {
        method: 'GET',
        mode: 'navigate',
        url: 'https://cagoooo.github.io/math-fish/',
      },
      respondWith: (p: Promise<unknown>) => {
        responded = p;
      },
    });
    await responded;

    expect(capturedReq).not.toBeNull();
    expect(capturedReq!.cache).toBe('no-cache');
    expect(capturedReq!.redirect).toBe('manual');
  });
});
