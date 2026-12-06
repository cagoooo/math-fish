import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { attachGlobalChunkSelfHeal } from './utils/chunkSelfHeal';
import './styles.css';

// Prevent iOS Safari pinch/gesture zoom during fast mobile play
if (typeof window !== 'undefined') {
  const preventGesture = (e: Event) => {
    e.preventDefault();
  };
  window.addEventListener('gesturestart', preventGesture, { passive: false });
  window.addEventListener('gesturechange', preventGesture, { passive: false });
  window.addEventListener('gestureend', preventGesture, { passive: false });

  // Layer 2: Global Vite chunk-hash 404 self-heal (strictly isolated from regular SW updates)
  attachGlobalChunkSelfHeal();
}

// Unregister ONLY this app's Service Worker during localhost development
if (
  import.meta.env.DEV &&
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator
) {
  const ownScope = new URL('./', window.location.href).href;
  navigator.serviceWorker.getRegistrations().then((regs) => {
    regs
      .filter((r) => r.scope.startsWith(ownScope))
      .forEach((r) => void r.unregister());
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
