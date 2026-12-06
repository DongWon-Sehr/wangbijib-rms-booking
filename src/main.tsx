import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/encode-sans-semi-condensed/400.css';
import '@fontsource/encode-sans-semi-condensed/600.css';
import './i18n';
import './index.css';
import { App } from './App';

// After a deploy an open tab may request a file that no longer exists: reload once to pick up the new build
// (10s guard against a loop; the error boundary's "new version" screen shows instead).
window.addEventListener('vite:preloadError', (e) => {
  const last = Number(sessionStorage.getItem('chunk-reload-at') ?? 0);
  if (Date.now() - last < 10_000) return;
  sessionStorage.setItem('chunk-reload-at', String(Date.now()));
  e.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
