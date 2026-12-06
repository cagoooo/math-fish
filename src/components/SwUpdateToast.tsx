import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import { isNewerSwVersion } from '../utils/swVersionGate';

interface SwUpdateToastProps {
  /** Suppress popup while student is actively playing a 3D battle */
  suppressDuringBattle: boolean;
}

interface UpdateCandidate {
  version: string;
  notes?: string;
  waitingWorker: ServiceWorker | null;
}

const ACK_KEY = 'math_fish_sw_ack_version';
const DISMISS_KEY = 'math_fish_sw_dismiss_version';

function getCurrentPageBuildVersion(): string {
  if (typeof document === 'undefined') return '';
  const raw = document.querySelector('meta[name="math-fish-build"]')?.getAttribute('content') || '';
  // Guard against unreplaced local-dev placeholder without matching literal sentinel string
  if (!raw || raw.startsWith('__')) return '';
  return raw.trim();
}

function getWorkerVersion(worker: ServiceWorker): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const channel = new MessageChannel();
      const timer = setTimeout(() => resolve(null), 1500);
      channel.port1.onmessage = (e) => {
        clearTimeout(timer);
        resolve(typeof e.data?.version === 'string' ? e.data.version : null);
      };
      worker.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
    } catch {
      resolve(null);
    }
  });
}

function formatShortVersion(v: string): string {
  const m = v.match(/^v?(\d+\.\d+\.\d+)(?:-([0-9a-f]{4,}))?/i);
  if (!m) return v;
  return m[2] ? `v${m[1]} (${m[2].slice(0, 7)})` : `v${m[1]}`;
}

export const SwUpdateToast: React.FC<SwUpdateToastProps> = ({ suppressDuringBattle }) => {
  const [candidate, setCandidate] = useState<UpdateCandidate | null>(null);
  const [updating, setUpdating] = useState(false);

  const lastAnnouncedRef = useRef<string>('');
  const regRef = useRef<ServiceWorkerRegistration | null>(null);
  const silenceUntilRef = useRef<number>(0);

  const revealIfValid = useCallback((next: UpdateCandidate) => {
    if (Date.now() < silenceUntilRef.current) return;
    const targetVer = next.version.trim();
    const pageVer = getCurrentPageBuildVersion();

    if (targetVer) {
      if (lastAnnouncedRef.current === targetVer) return;
      try {
        if (sessionStorage.getItem(ACK_KEY) === targetVer) return;
        if (sessionStorage.getItem(DISMISS_KEY) === targetVer) return;
      } catch {
        // Ignore storage restrictions
      }
      if (pageVer && !isNewerSwVersion(targetVer, pageVer)) {
        return;
      }
      lastAnnouncedRef.current = targetVer;
    }

    setCandidate(next);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const params = new URLSearchParams(window.location.search);
    // Built-in visual preview hook for verifying banner styling on desktop & mobile
    if (params.get('swdemo') === '1') {
      setCandidate({
        version: '1.2.0-preview',
        notes: '已新增專屬 Favicon、社群預覽卡與自動更新通知',
        waitingWorker: null,
      });
      return;
    }

    // Quad-layer gate #1: 15-second silence window right after an explicit SW refresh
    if (params.has('__sw_refresh')) {
      silenceUntilRef.current = Date.now() + 15_000;
      params.delete('__sw_refresh');
      const cleanUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
    }

    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

    let cancelled = false;
    let reloaded = false;
    const pageVer = getCurrentPageBuildVersion();

    const inspectWaitingWorker = async (worker: ServiceWorker, reg: ServiceWorkerRegistration) => {
      const active = reg.active || navigator.serviceWorker.controller;
      const [waitingVer, activeVer] = await Promise.all([
        getWorkerVersion(worker),
        active ? getWorkerVersion(active) : Promise.resolve(null),
      ]);
      if (cancelled) return;

      const baseVer = pageVer || activeVer || '';
      if (waitingVer && baseVer && !isNewerSwVersion(waitingVer, baseVer)) {
        // Fake/stale update from CDN edge or identical rebuild: do NOT show and do NOT SKIP_WAITING
        return;
      }

      let notes: string | undefined;
      try {
        const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (r.ok) {
          const d = (await r.json()) as { notes?: string };
          notes = d.notes;
        }
      } catch {
        // Optional notes
      }
      if (cancelled) return;

      revealIfValid({
        version: waitingVer || 'new',
        notes,
        waitingWorker: worker,
      });
    };

    const watchInstalling = (worker: ServiceWorker, reg: ServiceWorkerRegistration) => {
      worker.addEventListener('statechange', () => {
        // Only treat as update when an existing controller was already active (not first install)
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          void inspectWaitingWorker(worker, reg);
        }
      });
    };

    const pollVersionAndTriggerUpdate = async () => {
      if (cancelled || Date.now() < silenceUntilRef.current) return;
      try {
        const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { version?: string; notes?: string };
        const remoteVer = String(data.version || '').trim();
        if (!remoteVer || !pageVer) return;
        if (!isNewerSwVersion(remoteVer, pageVer)) return;

        // Ask browser to check sw.js; if a waiting worker appears it passes through version gate
        const reg = regRef.current;
        if (reg) {
          await reg.update().catch(() => {});
          if (reg.waiting) {
            void inspectWaitingWorker(reg.waiting, reg);
            return;
          }
        }
      } catch {
        // Offline or transient CDN error: ignore quietly
      }
    };

    const onControllerChange = () => {
      if (reloaded) return;
      reloaded = true;
      const url = new URL(window.location.href);
      url.searchParams.set('__sw_refresh', String(Date.now()));
      window.location.replace(url.toString());
    };

    const onSwMessage = (e: MessageEvent) => {
      if (e.data?.type !== 'SW_ACTIVATED') return;
      const activatedVer = String(e.data?.version || '').trim();
      if (!pageVer || !activatedVer || !isNewerSwVersion(activatedVer, pageVer)) return;
      revealIfValid({ version: activatedVer, waitingWorker: null });
    };

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    navigator.serviceWorker.addEventListener('message', onSwMessage);

    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        if (cancelled) return;
        regRef.current = reg;

        // Check if a newer SW is already waiting upon page load
        if (reg.waiting && navigator.serviceWorker.controller) {
          void inspectWaitingWorker(reg.waiting, reg);
        }
        if (reg.installing) {
          watchInstalling(reg.installing, reg);
        }
        reg.addEventListener('updatefound', () => {
          if (reg.installing) watchInstalling(reg.installing, reg);
        });
      })
      .catch((err) => {
        console.warn('[SW] 註冊略過：', err);
      });

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void pollVersionAndTriggerUpdate();
      }
    };
    const onFocus = () => void pollVersionAndTriggerUpdate();
    const onOnline = () => void pollVersionAndTriggerUpdate();
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) void pollVersionAndTriggerUpdate();
    };

    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    window.addEventListener('pageshow', onPageShow);
    document.addEventListener('visibilitychange', onVisibility);

    const firstTimer = window.setTimeout(() => void pollVersionAndTriggerUpdate(), 5_000);
    const intervalId = window.setInterval(() => void pollVersionAndTriggerUpdate(), 3 * 60 * 1000);

    return () => {
      cancelled = true;
      window.clearTimeout(firstTimer);
      window.clearInterval(intervalId);
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('pageshow', onPageShow);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [revealIfValid]);

  const handleApplyUpdate = () => {
    if (!candidate || updating) return;
    setUpdating(true);
    try {
      if (candidate.version) sessionStorage.setItem(ACK_KEY, candidate.version);
    } catch {
      // Ignore storage errors
    }

    const worker = candidate.waitingWorker || regRef.current?.waiting || null;
    if (worker) {
      worker.postMessage({ type: 'SKIP_WAITING' });
      // Safe fallback only reloads (never unregisters SW or wipes cache) after 8s if controllerchange missed
      window.setTimeout(() => {
        const url = new URL(window.location.href);
        url.searchParams.set('__sw_refresh', String(Date.now()));
        window.location.replace(url.toString());
      }, 8_000);
    } else {
      const url = new URL(window.location.href);
      url.searchParams.set('__sw_refresh', String(Date.now()));
      window.location.replace(url.toString());
    }
  };

  const handleDismiss = () => {
    if (candidate?.version) {
      try {
        sessionStorage.setItem(DISMISS_KEY, candidate.version);
      } catch {
        // Ignore storage errors
      }
    }
    setCandidate(null);
  };

  if (!candidate || suppressDuringBattle) return null;

  return (
    <aside className="sw-update-card" role="alert" aria-live="polite">
      <span className="sw-update-card__sticker">NEW</span>
      <div className="sw-update-card__icon" aria-hidden="true">
        <Sparkles size={20} />
      </div>
      <div className="sw-update-card__body">
        <strong className="sw-update-card__title">
          有新版本可以用了！
          <span className="sw-update-card__ver">{formatShortVersion(candidate.version)}</span>
        </strong>
        <p className="sw-update-card__desc">
          {candidate.notes || '點一下重新載入，立即體驗最新功能並避免看到舊版畫面。'}
        </p>
      </div>
      <div className="sw-update-card__actions">
        <button
          type="button"
          className="sw-update-card__btn"
          onClick={handleApplyUpdate}
          disabled={updating}
        >
          <RefreshCw size={15} className={updating ? 'spin-icon' : ''} />
          {updating ? '更新中...' : '立即更新'}
        </button>
        <button
          type="button"
          className="sw-update-card__close"
          onClick={handleDismiss}
          aria-label="稍後再說"
          title="稍後再說"
        >
          <X size={17} />
        </button>
      </div>
    </aside>
  );
};
