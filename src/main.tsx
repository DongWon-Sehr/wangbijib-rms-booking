import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/encode-sans-semi-condensed/400.css';
import '@fontsource/encode-sans-semi-condensed/600.css';
import './i18n';
import './index.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
