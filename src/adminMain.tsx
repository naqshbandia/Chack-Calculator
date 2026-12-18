import { createRoot } from 'react-dom/client';
import AdminDashboardApp from './components/AdminDashboardApp';
import { ErrorBoundary } from './components/ErrorBoundary';
import { initFirebase } from './firebase';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./admin-sw.js', { scope: './admin.html' })
      .catch((err) => {
        console.warn('Admin service worker registration skipped:', err);
      });
  });
}

void initFirebase().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <ErrorBoundary>
      <AdminDashboardApp />
    </ErrorBoundary>
  );
});
