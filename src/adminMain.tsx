import { createRoot } from 'react-dom/client';
import AdminDashboardApp from './components/AdminDashboardApp';
import { ErrorBoundary } from './components/ErrorBoundary';
import { initFirebase } from './firebase';
import { initNativeLiveAutoUpdater } from './utils/autoUpdater';
import { isNativeAndroidApp } from './utils/nativeBillFiles';
import './index.css';

if (typeof window !== 'undefined') {
  if (isNativeAndroidApp()) {
    initNativeLiveAutoUpdater();
  } else if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./admin-sw.js', { scope: './admin.html' })
        .then((registration) => {
          const check = () => {
            if (navigator.onLine === false) return;
            registration.update().catch(() => undefined);
          };
          check();
          window.addEventListener('online', check);
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') check();
          });
        })
        .catch((err) => {
          console.warn('Admin service worker registration skipped:', err);
        });
    });
  }
}

void initFirebase().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <ErrorBoundary>
      <AdminDashboardApp />
    </ErrorBoundary>
  );
});
