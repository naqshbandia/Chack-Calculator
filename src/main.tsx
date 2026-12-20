import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { initFirebase } from './firebase';
import { initNativeLiveAutoUpdater } from './utils/autoUpdater';
import { isNativeAndroidApp } from './utils/nativeBillFiles';
import './index.css';

if (typeof window !== 'undefined') {
  const path = window.location.pathname.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  if (path.endsWith('/admin') || path.endsWith('/admin/') || params.get('admin') === '1') {
    window.location.replace('./admin.html');
  } else if (isNativeAndroidApp()) {
    initNativeLiveAutoUpdater();
  } else if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let hasReloaded = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !hasReloaded) {
        hasReloaded = true;
        window.location.reload();
      }
    });

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        void updateSW(true);
      },
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;

        const checkForUpdate = () => {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
          registration.update().catch(() => {
            // ignore offline update check errors
          });
        };

        // Check immediately, on app resume, on reconnect, and periodically
        checkForUpdate();
        window.addEventListener('online', checkForUpdate);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            checkForUpdate();
          }
        });
        window.setInterval(checkForUpdate, 15 * 60 * 1000);
      },
    });
  }
}

void initFirebase();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
