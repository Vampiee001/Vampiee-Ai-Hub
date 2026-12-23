import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register service worker for offline capability and laptop PWA installation
registerSW({ immediate: true });

// Attach Mark's access code to API calls; ask once if the host requires it.
const origFetch = window.fetch.bind(window);
window.fetch = async (input: any, init: any = {}) => {
  const url = typeof input === 'string' ? input : input?.url || '';
  if (!url.includes('/api/')) return origFetch(input, init);
  const withCode = (code: string | null) => origFetch(input, {
    ...init,
    headers: { ...(init.headers || {}), ...(code ? { 'x-vampiee-access': code } : {}) },
  });
  let res = await withCode(localStorage.getItem('vampiee-access'));
  if (res.status === 401) {
    const code = window.prompt('Enter your Vampiee access code:');
    if (code) { localStorage.setItem('vampiee-access', code); res = await withCode(code); }
  }
  return res;
};

createRoot(document.getElementById('root')!).render(<App />);
