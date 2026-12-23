import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { isOwnApi } from './utils/api-origin';

// Register service worker for offline capability and laptop PWA installation
registerSW({ immediate: true });

// Attach Mark's access code to API calls; ask once if the host requires it.
const origFetch = window.fetch.bind(window);
window.fetch = async (input: any, init: any = {}) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url || '';
  if (!isOwnApi(url, window.location.href)) return origFetch(input, init);
  const withCode = (code: string | null) => {
    const headers = new Headers(init.headers ?? (input instanceof Request ? input.headers : undefined));
    if (code) headers.set('x-vampiee-access', code);
    return origFetch(input, { ...init, headers, redirect: 'error' });
  };
  let res = await withCode(localStorage.getItem('vampiee-access'));
  if (res.status === 401 && (await res.clone().json().catch(() => null))?.error === 'access_code_required') {
    const code = window.prompt('Enter your Vampiee access code:');
    if (code) { localStorage.setItem('vampiee-access', code); res = await withCode(code); }
  }
  return res;
};

createRoot(document.getElementById('root')!).render(<App />);
