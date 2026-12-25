import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register the production service worker for offline shell caching & updates
registerSW({
  immediate: true,
  onOfflineReady() {
    window.dispatchEvent(new CustomEvent('lessonforge-offline-ready'));
  },
  onNeedRefresh() {
    window.dispatchEvent(new CustomEvent('lessonforge-sw-update'));
  },
});

createRoot(document.getElementById('root')!).render(<App />);
