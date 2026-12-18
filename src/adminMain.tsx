import { createRoot } from 'react-dom/client';
import AdminDashboardApp from './components/AdminDashboardApp';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <AdminDashboardApp />
  </ErrorBoundary>
);
