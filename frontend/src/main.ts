import './components/project-dashboard-app';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration is optional in non-secure dev environments.
    });
  });
}
