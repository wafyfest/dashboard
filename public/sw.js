// Minimal service worker for PWA installability without stale cache interference
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // Network-first pass-through; avoids serving stale auth or live fest data
});
