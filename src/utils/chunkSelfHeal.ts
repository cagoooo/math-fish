import { isOwnCacheName } from './swVersionGate';

const CHUNK_RELOAD_FLAG = 'math-fish-chunk-reload-attempted';
const CHUNK_ERROR_RE =
  /Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError|error loading dynamically imported module/i;

export function isChunkLoadErrorMessage(message: unknown): boolean {
  return CHUNK_ERROR_RE.test(String(message ?? ''));
}

function getOwnScopePrefix(): string {
  try {
    return new URL('./', window.location.href).href;
  } catch {
    return window.location.origin + '/';
  }
}

/**
 * 一次性 Vite chunk hash 404 自癒（僅限明確 chunk 錯誤使用，絕不與一般 SW 更新共用）：
 * - sessionStorage 限制同分頁最多自癒一次，防止無限 reload
 * - 共用網域鐵則：僅解除本專案 scope 的 SW，僅清除 math-fish- 前綴快取
 */
export async function attemptChunkSelfHeal(reasonMessage: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (!isChunkLoadErrorMessage(reasonMessage)) return false;

  try {
    if (sessionStorage.getItem(CHUNK_RELOAD_FLAG) === '1') {
      console.warn('[ChunkSelfHeal] 本分頁已嘗試自癒過一次，停止自動重載以避免循環');
      return false;
    }
    sessionStorage.setItem(CHUNK_RELOAD_FLAG, '1');
  } catch {
    // Ignore storage restriction
  }

  console.warn('[ChunkSelfHeal] 偵測到舊版分塊 404，啟動一次性自癒重載：', reasonMessage);

  // Brief unobtrusive floating toast so user understands why page reloads
  try {
    if (!document.getElementById('chunk-heal-toast')) {
      const el = document.createElement('div');
      el.id = 'chunk-heal-toast';
      el.setAttribute('role', 'status');
      el.textContent = '🚀 偵測到網站已更新，正在為您自動同步最新版本...';
      el.style.cssText = [
        'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:99999',
        'background:#0f172a;color:#fef3c7;border:2px solid #fbbf24;border-radius:14px',
        'padding:12px 18px;font-weight:800;font-size:14px;box-shadow:0 16px 40px rgba(0,0,0,0.55)',
      ].join(';');
      document.body.appendChild(el);
    }
  } catch {
    // Ignore DOM errors
  }

  try {
    if ('serviceWorker' in navigator) {
      const ownScope = getOwnScopePrefix();
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        regs
          .filter((r) => r.scope.startsWith(ownScope))
          .map((r) => r.unregister()),
      );
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter(isOwnCacheName).map((k) => caches.delete(k)));
    }
  } catch (err) {
    console.warn('[ChunkSelfHeal] 清理本專案快取失敗，仍嘗試重整：', err);
  }

  setTimeout(() => {
    window.location.reload();
  }, 1100);
  return true;
}

export function attachGlobalChunkSelfHeal(): () => void {
  if (typeof window === 'undefined') return () => {};

  const onError = (event: ErrorEvent) => {
    const msg = event.error?.message || event.message || '';
    if (isChunkLoadErrorMessage(msg)) {
      void attemptChunkSelfHeal(msg);
    }
  };

  const onRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    const msg = typeof reason === 'string' ? reason : reason?.message || '';
    if (isChunkLoadErrorMessage(msg)) {
      void attemptChunkSelfHeal(msg);
    }
  };

  window.addEventListener('error', onError, true);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError, true);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}
