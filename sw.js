/* Pocket Space offline shell.
 * npm run build updates the release and all content-addressed file names.
 * A waiting worker must only
 * replace an active one after the UI sends the explicit SKIP_WAITING message.
 */
'use strict';

const VERSION = 'PPA1.0.2-7ee8b57171c5';
const BUNDLE = ["app/core-8d30c5b65252.bin","app/scene-86d32cfa553a.bin","app/start-351c053d5e34.js","app/style-4d8371e9369f.css"];
const BUNDLE_INTEGRITY = {"app/core-8d30c5b65252.bin":"sha384-NWapC7WMdofiij5LIBzixRwDzki9/ZfwSFei15O+wT4d6pScVzLsB9uo3++y800/","app/scene-86d32cfa553a.bin":"sha384-GCUF2oJeH+nbp2sZOlHTlXzF4MkKH0UcQSeX6dI4eNECxAMALfgaYAVY4dbA+pYu"};
const SCOPE = new URL(self.registration.scope);
const PREFIX = 'pocket-space:' + encodeURIComponent(SCOPE.pathname) + ':';
const SHELL_CACHE = PREFIX + VERSION + ':shell';
const NAVIGATION_TIMEOUT = 3500;
const INSTALL_TIMEOUT = 20000;
const SHELL_FILES = ['index.html', 'manifest.webmanifest', ...BUNDLE, 'game/nunito.woff2', 'assets/cofi-frame.webp',
  'assets/icons/icon.svg', 'assets/icons/cofi-wordmark.webp', 'assets/icons/icon-192.png', 'assets/icons/icon-512.png',
  'assets/icons/apple-touch-icon.png', 'assets/icons/moods.webp'];
const FIREBASE_MODULES = new Set(['firebase-app.js', 'firebase-firestore.js']
  .map(name => 'https://www.gstatic.com/firebasejs/10.14.1/' + name));
const shellPaths = new Set(SHELL_FILES.map(path => localURL(path).pathname));

function localURL(path) { return new URL(path, SCOPE); }
function inScope(url) { return url.origin === SCOPE.origin && url.pathname.startsWith(SCOPE.pathname); }
function appNavigation(url) {
  return inScope(url) && [SCOPE.pathname, localURL('index.html').pathname].includes(url.pathname);
}

// Only route to known screens within this installation. Never open a URL
// supplied in a push payload or persist the contents of a received message.
function pushRoute(data) {
  const target = ['activity','chat','garden','notes','settings','weather'].includes(data?.target)
    ? data.target : 'settings';
  return {target, profile: data?.profile === 'tbv' ? 'tbv' : 'ppa'};
}
self.addEventListener('push', event => {
  let data;
  try { data = event.data?.json(); } catch {}
  const route = pushRoute(data);
  const title = typeof data?.title === 'string' && data.title.trim() ? data.title.slice(0, 80) : 'Pocket Space';
  const body = typeof data?.body === 'string' ? data.body.slice(0, 240) : 'Chạm để mở Pocket Space.';
  event.waitUntil(self.registration.showNotification(title, {
    body, data: route, icon: localURL('assets/icons/icon-192.png').href,
    tag: 'pocket-' + route.profile + '-' + route.target, lang: 'vi'
  }));
});
self.addEventListener('notificationclick', event => {
  const route = pushRoute(event.notification.data);
  event.notification.close();
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({type:'window', includeUncontrolled:true});
    const windows = clients.filter(client => appNavigation(new URL(client.url)));
    const current = windows.find(client => client.focused) || windows[0];
    const url = localURL('./#push/' + route.target + '/' + route.profile).href;
    if (current) {
      try {
        await current.focus();
        current.postMessage({type:'POCKET_OPEN', ...route});
        return;
      } catch { /* iOS may have unloaded the window between matchAll and focus. */ }
    }
    await self.clients.openWindow(url);
  })());
});
function isFirebase(url) { return FIREBASE_MODULES.has(url.href); }
function shellRequest(url) {
  return inScope(url) && shellPaths.has(url.pathname) && !appNavigation(url);
}
// An older tab can still request an older, content-addressed asset after
// SKIP_WAITING. Only serve the narrowly scoped game files from a prior shell.
function previousAsset(url) {
  if (!inScope(url)) return false;
  const file = url.pathname.slice(SCOPE.pathname.length);
  return /^(?:app\/(?:core|scene|start|style)-[a-f0-9]{12}\.(?:js|css|bin)|(?:game|js)\/[\w.-]+\.(?:js|css|ttf))$/.test(file);
}
async function fetchWithTimeout(request, timeout) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(request, { signal: controller.signal });
    if (response.status === 0) return response;
    // Drain the body while its deadline is active. Retaining many unread fetch
    // responses can stall browser connection slots before the atomic cache phase.
    const body = [204, 205, 304].includes(response.status) ? null : await response.arrayBuffer();
    const headers = new Headers(response.headers);
    // Fetch already decoded the bytes; do not describe the buffered body using
    // the network transfer's compressed encoding or content length.
    headers.delete('content-encoding');
    headers.delete('content-length');
    return new Response(body, { status: response.status, statusText: response.statusText, headers });
  }
  finally { clearTimeout(timer); }
}
function requestFor(url) {
  // Reuse the browser's first download of immutable files during installation.
  const immutable = isFirebase(url) || url.pathname.startsWith(SCOPE.pathname + 'app/');
  return new Request(url, { cache: immutable ? 'force-cache' : 'reload',
    integrity: BUNDLE_INTEGRITY[url.pathname.slice(SCOPE.pathname.length)] || '',
    credentials: url.origin === SCOPE.origin ? 'same-origin' : 'omit',
    mode: url.origin === SCOPE.origin ? 'same-origin' : 'cors' });
}
function usable(response) { return response && response.ok && response.type !== 'opaque'; }
function executable(response, url) {
  if (!usable(response)) return false;
  const type = response.headers.get('content-type') || '';
  if (url.pathname.endsWith('.js')) return /(?:javascript|ecmascript)/i.test(type);
  if (url.pathname.endsWith('.css')) return /text\/css/i.test(type);
  if (url.pathname.endsWith('.html')) return /text\/html/i.test(type);
  if (url.pathname.endsWith('.webp')) return /image\/webp/i.test(type);
  if (/\.(bin|woff2)$/.test(url.pathname)) return !/text\/html/i.test(type);
  return true;
}
function dependencies(body, url) {
  const found = [];
  const patterns = url.pathname.endsWith('.html')
    ? [/(?:src|href)\s*=\s*["']([^"']+)["']/g]
    : url.pathname.endsWith('.js')
      ? [/\b(?:import|export)\s+(?:[^;]*?\sfrom\s*)?["']([^"']+)["']/g,
        /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g]
      : [/@import\s+(?:url\(\s*)?["']([^"']+)["']/g];
  for (const pattern of patterns) {
    for (const match of body.matchAll(pattern)) {
      const item = new URL(match[1], url);
      if (!inScope(item)) continue;
      if (/\.(?:js|css)$/.test(item.pathname)) {
        // Fail installation for a missing manifest entry instead of installing
        // a shell that cannot boot without the network.
        if (!shellPaths.has(item.pathname)) throw new Error('Unlisted shell module: ' + item.pathname);
        found.push(item);
      }
    }
  }
  return found;
}

async function installShell() {
  const responses = new Map();
  const queued = new Map();
  for (const path of SHELL_FILES) {
    const url = localURL(path);
    queued.set(url.href, url);
  }
  // Build the complete import graph before publishing any cache. Imported query
  // strings are retained; v= is never ignored when choosing a script response.
  while (queued.size) {
    const batch = [...queued.values()];
    queued.clear();
    await Promise.all(batch.map(async url => {
      if (responses.has(url.href)) return;
      const response = await fetchWithTimeout(requestFor(url), INSTALL_TIMEOUT);
      if (!executable(response, url)) throw new Error('Offline shell unavailable: ' + url.href);
      responses.set(url.href, response);
      if (inScope(url) && /\.(html|js|css)$/.test(url.pathname)) {
        for (const dependency of dependencies(await response.clone().text(), url)) {
          if (!responses.has(dependency.href)) queued.set(dependency.href, dependency);
        }
      }
    }));
  }
  try {
    const cache = await caches.open(SHELL_CACHE);
    await Promise.all([...responses].map(([url, response]) => cache.put(url, response)));
  } catch (error) {
    // The unique version is not served until installation succeeds. A failed
    // install cannot touch the active release's cache.
    await caches.delete(SHELL_CACHE);
    throw error;
  }
}
// CacheStorage receives decoded HTTP responses. Keep just the two static SDK
// modules compressed where both native stream APIs work. Never store user data.
async function packSDK(response) {
  if (!self.CompressionStream || !self.DecompressionStream || !response.body) return response;
  try {
    const compressed = response.clone().body.pipeThrough(new self.CompressionStream('gzip'));
    const headers = new Headers(response.headers);
    headers.set('x-pocket-cache', 'gzip');
    return new Response(await new Response(compressed).arrayBuffer(), {headers});
  } catch { return response; }
}
function unpackSDK(response) {
  if (response.headers.get('x-pocket-cache') !== 'gzip') return response;
  const headers = new Headers(response.headers);
  headers.delete('x-pocket-cache');
  return new Response(response.body.pipeThrough(new self.DecompressionStream('gzip')), {headers});
}
async function cacheFirebase(request) {
  const response = await fetchWithTimeout(request, 7000);
  if (executable(response, new URL(request.url))) {
    try {
      await (await caches.open(SHELL_CACHE)).put(request, await packSDK(response.clone()));
    } catch { /* A storage limit must not block a live connection. */ }
  }
  return response;
}
self.addEventListener('install', event => {
  // Local play can boot even if the optional online SDK is unreachable.
  event.waitUntil(installShell().then(() => {
    const downloads = Array.from(FIREBASE_MODULES, href => cacheFirebase(requestFor(new URL(href))));
    return Promise.allSettled(downloads);
  }));
  // Deliberately no skipWaiting(): existing tabs keep their installed release.
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Explicit updates may leave another tab open on the previous release.
    // Keep its exact cached URLs until no app window is open.
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const keepPreviousShell = windows.some(client => inScope(new URL(client.url)));
    const outdated = (await caches.keys()).filter(name => name.startsWith(PREFIX)
      && name !== SHELL_CACHE && (!keepPreviousShell || name.endsWith(':images')));
    await Promise.all(outdated.map(name => caches.delete(name)));
  })().catch(() => {}));
  // No clients.claim(): activation never swaps scripts into an existing tab.
});
// Activation often happens with the old PWA still open. Retire its cached
// scenes only once the new world has booted and no other tab needs them.
async function releaseReady(client, version) {
  if (!client || !inScope(new URL(client.url))) return;
  if (version !== VERSION) {
    client.postMessage({type:'UPDATE_READY'});
    return;
  }
  const windows = await self.clients.matchAll({type:'window', includeUncontrolled:true});
  if (windows.some(w => w.id !== client.id && inScope(new URL(w.url)))) return;
  const keys = await caches.keys();
  if (self.registration.installing || self.registration.waiting) return;
  await Promise.all(keys.filter(name => name.startsWith(PREFIX) && name.endsWith(':shell')
    && name !== SHELL_CACHE).map(name => caches.delete(name)));
}
self.addEventListener('message', event => {
  if (event.data?.type === 'SHELL_READY') {
    event.waitUntil(releaseReady(event.source, event.data.version).catch(() => {}));
  }
  if (event.data?.type === 'SKIP_WAITING') {
    event.ports?.[0]?.postMessage({ type: 'SKIP_WAITING_ACK', version: VERSION });
    event.waitUntil(self.skipWaiting());
  } else if (event.data?.type === 'GET_VERSION') {
    event.ports?.[0]?.postMessage({ type: 'SW_VERSION', version: VERSION, scope: SCOPE.href });
  }
});

async function shellCaches() {
  const names = await caches.keys();
  return [SHELL_CACHE, ...names.filter(name => name.startsWith(PREFIX) && name.endsWith(':shell') && name !== SHELL_CACHE)];
}
async function cachedShellResource(request) {
  const names = await shellCaches();
  // Unversioned imports (Three.js/gameTime) inherit their versioned parent module's
  // cache, allowing an old tab to finish safely after an explicit update.
  if (request.referrer) {
    const parent = new URL(request.referrer);
    if (inScope(parent) && parent.searchParams.has('v') && /\.(js|css)$/.test(parent.pathname)) {
      for (const name of names) {
        const cache = await caches.open(name);
        if (await cache.match(parent.href)) {
          const response = await cache.match(request);
          if (response) return response;
          break;
        }
      }
    }
  }
  for (const name of names) {
    const response = await (await caches.open(name)).match(request);
    if (response) return response;
  }
  return null;
}
async function navigate(request, event) {
  let shell;
  try { shell = await (await caches.open(SHELL_CACHE)).match(localURL('index.html').href); }
  catch { /* Storage can be purged/disabled independently of network access. */ }
  try {
    const response = await fetchWithTimeout(request, NAVIGATION_TIMEOUT);
    if (usable(response) && /text\/html/i.test(response.headers.get('content-type') || '')) {
      if (!shell || await response.clone().text() === await shell.clone().text()) return response;
      // A newer HTML document must wait for its complete matching JS/CSS release.
      // Runtime navigation never overwrites the immutable installed shell.
      event.waitUntil(self.registration.update().catch(() => {}));
      return shell;
    }
  } catch { /* Timeout/offline: use the installed coherent app shell. */ }
  return shell || new Response('<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pocket Space</title><body style="background:#F4F8F3;color:#2D4A34;font:18px system-ui;padding:24px"><p>Kết nối mạng và mở lại Pocket Space để tải bản ngoại tuyến.</p></body></html>',
    { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
}
function furnitureRequest(url) {
  return inScope(url) && url.searchParams.get('v') === VERSION &&
    /^assets\/furniture\/(?:fridge|kitchen|bed|sofa|plant|board|desks|meeting)-[12]\.js$/.test(url.pathname.slice(SCOPE.pathname.length));
}
async function furnitureResource(request, url) {
  url.searchParams.delete('retry');
  let cache;
  try {
    cache = await caches.open(SHELL_CACHE);
    const saved = await cache.match(url.href);
    if (saved) return saved;
  } catch { /* Network-only when the browser has disabled cache storage. */ }
  const response = await fetchWithTimeout(request, 8000);
  if (cache && usable(response) && /javascript/i.test(response.headers.get('content-type') || '')) {
    try { await cache.put(url.href,response.clone()); } catch { /* Model still works for this session. */ }
  }
  return response;
}
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (request.mode === 'navigate' && appNavigation(url)) {
    event.respondWith(navigate(request, event));
  } else if (furnitureRequest(url)) {
    event.respondWith(furnitureResource(request, url));
  } else if (isFirebase(url) || shellRequest(url) || previousAsset(url)) {
    event.respondWith(cachedShellResource(request).catch(() => null)
      .then(response => {
        if (isFirebase(url)) return response ? unpackSDK(response) : cacheFirebase(request);
        return response || fetch(request);
      }));
  }
  // No catch-all: Firestore, emulator requests, APIs, messages, authentication,
  // analytics and every other non-whitelisted URL go directly to the network.
});
