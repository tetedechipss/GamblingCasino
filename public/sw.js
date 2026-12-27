// Service worker minimal : il rend le jeu « installable » comme une vraie application (sans barre d'adresse sur Android).
// Il ne garde rien en cache : le jeu se met à jour normalement.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
