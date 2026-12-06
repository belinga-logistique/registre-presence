// Service worker du registre de présence (généré à la construction).
// - Fichiers de l'application : servis depuis le téléphone (fonctionne sans réseau).
// - Page d'accueil : réseau d'abord (pour recevoir les mises à jour), téléphone si pas de réseau.
// - Données Supabase : jamais mises en cache ici (toujours le serveur, ou la file hors ligne de l'application).
const CACHE = 'presence-96fc5f71f9ac';
const FICHIERS = ["./","./assets/index-C-EuTW70.css","./assets/index-QDfMc6zh.js","./assets/face-api.esm-DMaQY5kn.js","./assets/icone-192.png","./assets/icone-512.png","./assets/logo.png","./manifest.webmanifest","./models/face_landmark_68_tiny_model-weights_manifest.json","./models/face_landmark_68_tiny_model.bin","./models/face_recognition_model-weights_manifest.json","./models/face_recognition_model.bin","./models/tiny_face_detector_model-weights_manifest.json","./models/tiny_face_detector_model.bin"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((cles) => Promise.all(cles.filter((k) => k.startsWith('presence-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => {
      const copie = r.clone();
      if (r.ok) caches.open(CACHE).then((c) => c.put('./', copie));
      return r;
    }).catch(() => caches.match('./', { ignoreSearch: true })));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req)));
});
