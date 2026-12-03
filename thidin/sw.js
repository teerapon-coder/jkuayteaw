/* ที่ดินรอบตัว — service worker
   - ตัวแอป: cache ไว้ใช้ออฟไลน์
   - ภาพแผนที่ดาวเทียม: เก็บแผ่นที่เคยเปิดไว้ (จำกัดจำนวน) ให้กลับมาดูได้แม้ไม่มีเน็ต */
const APP = 'landplot-app-v3';
const TILES = 'landplot-tiles-v1';
const TILE_MAX = 1200;
const SHELL = [
  './', 'index.html', 'manifest.json', 'icon.svg',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(APP).then(c => Promise.allSettled(SHELL.map(u => c.add(new Request(u, {mode:'no-cors'})))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== APP && k !== TILES).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

async function trimTiles(){
  const c = await caches.open(TILES);
  const keys = await c.keys();
  if (keys.length > TILE_MAX) {
    for (let i = 0; i < keys.length - TILE_MAX; i++) await c.delete(keys[i]);
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // แผ่นภาพแผนที่ -> cache first แล้วค่อยโหลดใหม่
  if (/arcgisonline\.com|tile\.openstreetmap\.org/.test(url.hostname)) {
    e.respondWith((async () => {
      const c = await caches.open(TILES);
      const hit = await c.match(req);
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res && (res.ok || res.type === 'opaque')) { c.put(req, res.clone()); trimTiles(); }
        return res;
      } catch (err) {
        return hit || Response.error();
      }
    })());
    return;
  }

  // ตัวแอป -> network first (ไม่ใช้แคชของเบราว์เซอร์ เพื่อให้ได้เวอร์ชันล่าสุดเสมอ)
  e.respondWith((async () => {
    try {
      const res = await fetch(new Request(req, {cache:'no-store'}));
      if (res && res.ok && url.origin === self.location.origin) {
        const c = await caches.open(APP); c.put(req, res.clone());
      }
      return res;
    } catch (err) {
      const hit = await caches.match(req);
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const idx = await caches.match('index.html') || await caches.match('./');
        if (idx) return idx;
      }
      return Response.error();
    }
  })());
});
