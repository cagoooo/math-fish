import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './styles.css';

// Prevent iOS Safari pinch/gesture zoom during fast mobile play
if (typeof window !== 'undefined') {
  const preventGesture = (e: Event) => {
    e.preventDefault();
  };
  window.addEventListener('gesturestart', preventGesture, { passive: false });
  window.addEventListener('gesturechange', preventGesture, { passive: false });
  window.addEventListener('gestureend', preventGesture, { passive: false });
}

// Unregister any leftover Service Worker during localhost development
if (
  import.meta.env.DEV &&
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator
) {
  navigator.serviceWorker.getRegistrations().then((regs) => {
    regs.forEach((r) => void r.unregister());
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
