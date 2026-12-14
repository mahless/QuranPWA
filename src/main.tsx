import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import {registerAutoUpdatePWA, recoverFromChunkError} from './utils/pwaUpdate';
import App from './App.tsx';
import './index.css';
import {bootstrapHistoryGuard} from './utils/backNavigationGuard';

// Import local fonts for offline support
import "@fontsource/cairo/400.css";
import "@fontsource/cairo/700.css";
import "@fontsource/amiri/400.css";
import "@fontsource/amiri/700.css";

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    void recoverFromChunkError();
  });

  if ('serviceWorker' in navigator) {
    if (import.meta.env.PROD) {
      registerAutoUpdatePWA(registerSW);
    } else {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => {
          registrations.forEach((registration) => {
            void registration.unregister();
          });
        })
        .catch(() => {});
    }
  }
}

bootstrapHistoryGuard();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
