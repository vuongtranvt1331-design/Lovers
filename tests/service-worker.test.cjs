const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {gunzipSync} = require('node:zlib');
const {createHash} = require('node:crypto');
// Execute the actual worker with in-memory browser APIs; no server or network.
const app = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(app, 'sw.js'), 'utf8');
const assets = fs.readdirSync(path.join(app, 'app')).map(name => 'app/' + name);
const game = assets.find(name => name.startsWith('app/scene-'));
const core = assets.find(name => name.startsWith('app/core-'));
const loader = assets.find(name => name.endsWith('.js'));
const styles = assets.find(name => name.endsWith('.css'));
const mime = name => name.endsWith('.js') ? 'text/javascript' : name.endsWith('.css') ? 'text/css'
  : name.endsWith('.html') ? 'text/html' : name.endsWith('.webmanifest') ? 'application/manifest+json'
    : name.endsWith('.woff2') ? 'font/woff2' : name.endsWith('.bin') ? 'application/octet-stream'
    : name.endsWith('.webp') ? 'image/webp' : name.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
const urlKey = request => typeof request === 'string' ? request : request.url ?? request.href;

function fixture(scope) {
  const stores = new Map(), handlers = new Map(), network = [], state = { offline: false, windows: [], skip: 0, updates: 0 };
  const scopeURL = new URL(scope);
  const caches = {
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
    async open(name) {
      if (state.storageBlocked) throw new Error('Storage blocked');
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return {
        async match(request) { return store.get(urlKey(request))?.clone(); },
        async put(request, response) {
          if (state.failPut && name.includes(':' + state.version + ':')) throw new Error('Quota');
          store.set(urlKey(request), response.clone());
        },
      };
    },
  };
  async function fetch(request, options = {}) {
    const url = new URL(urlKey(request));
    network.push(url.href);
    if (state.offline) throw new Error('Offline');
    if (state.hangBody) return new Response(new ReadableStream({
      start(controller) {
        options.signal.addEventListener('abort', () => {
          state.bodyAborts = (state.bodyAborts ?? 0) + 1;
          controller.error(Object.assign(new Error('Body download aborted'), { name: 'AbortError' }));
        }, { once: true });
      },
    }), { headers: { 'content-type': 'text/javascript' } });
    if (state.emptyStatus) return new Response(null, { status: state.emptyStatus });
    if (state.decodedBody) return new Response(state.decodedBody, { headers: {
      'content-type': 'text/javascript', 'content-encoding': 'gzip', 'content-length': '999',
    } });
    if (url.pathname.endsWith(state.failPath ?? '\u0000')) return new Response('Unavailable', { status: 503 });
    if (url.origin === 'https://www.gstatic.com') return new Response('export const cachedSDK = true;', { headers: { 'content-type': 'text/javascript' } });
    assert.equal(url.origin, scopeURL.origin);
    assert.ok(url.pathname.startsWith(scopeURL.pathname), 'scope never escapes into another project');
    let name = url.pathname.slice(scopeURL.pathname.length) || 'index.html';
    if (name === 'index.html' && state.nextHTML) return new Response(state.nextHTML, { headers: { 'content-type': 'text/html' } });
    const file = path.join(app, name);
    const body = fs.existsSync(file) ? fs.readFileSync(file) : null;
    if (!body) return new Response('Missing', { status: 404 });
    return new Response(body, { headers: { 'content-type': mime(name) } });
  }
  const self = {
    CompressionStream, DecompressionStream,
    registration: { scope, async update() { state.updates++; } },
    clients: { async matchAll() { return state.windows; }, claim() { throw new Error('must not claim'); } },
    async skipWaiting() { state.skip++; }, addEventListener(name, handler) { handlers.set(name, handler); },
  };
  const env = { self, caches, fetch, Request, Response, URL, Headers, AbortController, setTimeout, clearTimeout, console };
  vm.createContext(env);
  vm.runInContext(source + '\nglobalThis.swTest={SHELL_CACHE,PREFIX,VERSION,dependencies,fetchWithTimeout,BUNDLE_INTEGRITY};', env);
  state.version = env.swTest.VERSION;
  async function event(type, extra = {}) {
    const promises = [];
    const item = { waitUntil(value) { promises.push(Promise.resolve(value)); }, ...extra };
    handlers.get(type)(item);
    await Promise.all(promises);
    return item;
  }
  async function request(url, extra = {}) {
    const pending = [];
    const item = { request: { url: new URL(url, scope).href, method: 'GET', mode: 'cors', headers: new Headers(), referrer: '', ...extra },
      waitUntil(value) { pending.push(Promise.resolve(value)); }, respondWith(value) { item.response = Promise.resolve(value); } };
    handlers.get('fetch')(item);
    const response = item.response ? await item.response : undefined;
    await Promise.all(pending);
    return response;
  }
  return { env, state, stores, caches, network, event, request, ...env.swTest };
}

test('only explicitly requested furniture is cached for this release and remains available offline',async () => {
  const f = fixture('https://example.test/Lovers/');
  await f.event('install');
  assert.equal(f.network.some(url => url.includes('/furniture/')),false);
  const model = 'assets/furniture/fridge-1.js?v=' + f.VERSION;
  const code = await (await f.request(model)).text();
  assert.match(code,/export default/);
  f.state.offline = true;
  assert.equal(await (await f.request(model)).text(),code);
  assert.equal(await f.request('assets/furniture/fridge-1.js?v=older'),undefined);
  assert.equal(await f.request('assets/furniture/other-1.js?v='+f.VERSION),undefined);
});

for (const scope of ['https://example.test/Lovers/', 'http://127.0.0.1:8787/']) {
  test('offline shell, safe updates and data isolation at ' + scope, async () => {
    const f = fixture(scope);
    await f.event('install');
    assert.equal(f.state.skip, 0, 'install never skips waiting');
    const shell = f.stores.get(f.SHELL_CACHE);
    assert.deepEqual(await f.caches.keys(), [f.SHELL_CACHE], 'one game shell per release');
    const expected = new Set(['index.html', 'manifest.webmanifest', 'game/nunito.woff2', 'assets/cofi-frame.webp', ...assets,
      ...['icon.svg', 'cofi-wordmark.webp', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'moods.webp'].map(name => 'assets/icons/' + name),
    ]);
    for (const name of expected) assert.ok(shell.has(new URL(name, scope).href), name + ' canonical file');
    for (const href of f.network.filter(url => url.startsWith(scope))) {
      assert.ok(expected.has(href.slice(scope.length).split('?')[0]), 'unexpected install request: ' + href);
    }
    assert.equal(shell.size, expected.size + 2, 'no duplicate cache entries or source modules');
    assert.equal(f.network.length, shell.size, 'no repeated URLs at installation');
    for (const name of ['firebase-app.js', 'firebase-firestore.js']) assert.ok(shell.has('https://www.gstatic.com/firebasejs/10.14.1/' + name));
    f.state.offline = true;
    const html = await (await f.request('?emulator=1', { mode: 'navigate' })).text();
    assert.ok(html.includes('Pocket Space'));
    assert.ok(html.includes('id="scene"'));
    assert.ok(html.includes('id="notesDrawer"'));
    assert.ok(html.includes('id="notesInput"'));
    assert.ok(html.includes('id="gardenBar"'));
    assert.ok(html.includes(f.VERSION) && html.includes(loader) && html.includes(styles));
    assert.equal(html.match(/id="loading"/g)?.length, 1);
    assert.ok(html.includes('(COFI Update)'));
    const script = await (await f.request(loader)).text();
    const parts = {};
    for (const name of [core,game]) {
      const bin = Buffer.from(await (await f.request(name)).arrayBuffer());
      const integrity = 'sha384-' + createHash('sha384').update(bin).digest('base64');
      assert.equal(integrity, f.BUNDLE_INTEGRITY[name]);
      assert.ok(script.includes(path.basename(name)) && script.includes(integrity));
      parts[name] = gunzipSync(bin).toString();
    }
    const gameCode = parts[core] + parts[game];
    assert.ok(parts[core].includes('firebase-firestore.js'));
    assert.ok(!parts[game].includes('firebase-firestore.js'), 'the world must not open a second room');
    assert.ok(parts[game].includes('createWorld'));
    assert.ok(!parts[game].includes('Pedestrian'), 'legacy pedestrians must not ship in the cached scene');
    for (const token of ['home_showering','home_welding','home_play_with_cofi','gardenBar','notesDrawer','notes_state','firebase-firestore.js','open-meteo.com','AudioContext']) {
      assert.ok(gameCode.includes(token), 'compiled game includes ' + token);
    }
    assert.equal(await (await f.request('index.html', { mode: 'navigate' })).text(), html);
    assert.ok((await (await f.request(styles)).text()).includes('nunito.woff2'));
    assert.ok((await f.request('game/nunito.woff2')).ok);
    const manifest = await (await f.request('manifest.webmanifest')).json();
    assert.equal(manifest.orientation, 'any');
    for (const icon of manifest.icons) assert.ok((await f.request(icon.src)).ok, 'offline PWA icon ' + icon.src);
    for (const icon of ['icon.svg', 'apple-touch-icon.png', 'moods.webp']) assert.ok((await f.request('assets/icons/' + icon)).ok);
    assert.ok((await f.request('assets/cofi-frame.webp')).ok);
    assert.equal(shell.get('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js').headers.get('x-pocket-cache'), 'gzip');
    assert.ok((await (await f.request('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js')).text()).includes('cachedSDK'));
    assert.equal(f.state.skip, 0);

    f.state.offline = false;
    f.state.nextHTML = '<!doctype html><title>Different future release</title>';
    assert.equal(await (await f.request('./', { mode: 'navigate' })).text(), html);
    assert.equal(f.state.updates, 1);
    const oldName = f.PREFIX + 'older:shell';
    const old = await f.caches.open(oldName);
    await old.put(new URL('game/world.js?v=older', scope).href, new Response('old world'));
    await old.put(new URL('game/three.module.js', scope).href, new Response('old engine'));
    assert.equal(await (await f.request('game/three.module.js', { referrer: new URL('game/world.js?v=older', scope).href })).text(), 'old engine');
    const obsoleteImages = f.PREFIX + 'older:images';
    const otherScope = 'pocket-space:%2Fother%2F:older:images';
    await f.caches.open(obsoleteImages);
    await f.caches.open(otherScope);
    f.state.windows = [{ url: scope }];
    await f.event('activate');
    assert.ok(f.stores.has(oldName), 'open old tab keeps its cache');
    assert.ok(!f.stores.has(obsoleteImages), 'obsolete runtime image cache is removed');
    assert.ok(f.stores.has(otherScope), 'cache cleanup stays within the installation scope');
    const windowClient = {url:scope,id:'current',postMessage:msg=>{windowClient.message=msg;}};
    const ready = version => f.event('message',{data:{type:'SHELL_READY',version},source:windowClient});
    await ready('old');
    assert.equal(windowClient.message.type,'UPDATE_READY');
    await ready(f.VERSION);
    assert.ok(f.stores.has(oldName),'second tab needs the previous scene');
    f.state.windows = [windowClient];
    await ready(f.VERSION);
    assert.ok(!f.stores.has(oldName),'remove old scenes after the new one boots');
    assert.ok(f.stores.has(f.SHELL_CACHE));
    assert.ok(f.stores.has(otherScope));
    const messages = [];
    await f.event('message', { data: { type: 'SKIP_WAITING' }, ports: [{ postMessage(value) { messages.push(value); } }] });
    assert.equal(f.state.skip, 1); assert.equal(messages[0].type, 'SKIP_WAITING_ACK');

    for (const [url, extra] of [
      ['https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen/channel?database=x', {}],
      ['https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js', {}],
      ['https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js', {}],
      ['v1/projects/demo-pocket-space/databases/(default)/documents', {}],
      ['some-user-data.json', {}], ['FIREBASE-SETUP.md', { mode: 'navigate' }],
      ['assets/unlisted.png', {}], ['another-page.html', { mode: 'navigate' }],
      [loader, { method: 'POST' }], ['game/nunito.woff2', { headers: new Headers({ Range: 'bytes=0-100' }) }],
    ]) assert.equal(await f.request(url, extra), undefined, 'must not intercept ' + url);
    f.state.windows = [];
    await f.event('activate');
    assert.equal(f.stores.has(oldName), false);
    assert.ok(f.stores.has(otherScope));
    assert.ok(f.stores.has(f.SHELL_CACHE));
  });
}

test('failed mandatory shell download or cache write preserves the installed release', async () => {
  const bad = fixture('https://example.test/Lovers/');
  const oldName = bad.PREFIX + 'stable:shell';
  await (await bad.caches.open(oldName)).put('https://example.test/Lovers/index.html', new Response('stable'));
  bad.state.failPath = '/' + game;
  await assert.rejects(bad.event('install'));
  assert.equal(bad.stores.has(bad.SHELL_CACHE), false);
  assert.ok(bad.stores.has(oldName));
  bad.state.failPath = null;
  bad.state.failPut = true;
  await assert.rejects(bad.event('install'));
  assert.equal(bad.stores.has(bad.SHELL_CACHE), false);
  assert.ok(bad.stores.has(oldName));
});

test('a device without stream support still opens its offline SDK modules', async () => {
  const f = fixture('https://example.test/Lovers/');
  f.env.self.CompressionStream = f.env.self.DecompressionStream = undefined;
  await f.event('install');
  f.state.offline = true;
  for (const file of ['firebase-app.js','firebase-firestore.js']) {
    const url = 'https://www.gstatic.com/firebasejs/10.14.1/' + file;
    assert.equal(f.stores.get(f.SHELL_CACHE).get(url).headers.get('x-pocket-cache'), null);
    assert.ok((await (await f.request(url)).text()).includes('cachedSDK'));
  }
});

test('blocked runtime storage falls back to the live 3D document, module and icon', async () => {
  const f = fixture('https://example.test/Lovers/');
  f.state.storageBlocked = true;
  assert.ok((await f.request('./', { mode: 'navigate' })).ok);
  assert.ok((await f.request(loader)).ok);
  assert.ok((await f.request('assets/icons/icon.svg')).ok);
  assert.equal(f.network.length, 3);
});

test('a blocked Firebase CDN does not prevent local play and is retried on reconnect', async () => {
  const f = fixture('https://example.test/Lovers/');
  const sdk = 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
  f.state.failPath = '/firebase-app.js';
  await f.event('install');
  assert.equal(f.stores.get(f.SHELL_CACHE).has(sdk), false);
  f.state.offline = true;
  assert.ok((await f.request(loader)).ok);
  f.state.failPath = null;
  f.state.offline = false;
  assert.ok((await f.request(sdk)).ok);
  f.state.offline = true;
  assert.ok((await f.request(sdk)).ok);
});

test('fetch deadline stays active after headers until the full body is read', { timeout: 2000 }, async () => {
  const f = fixture('https://example.test/Lovers/');
  f.state.hangBody = true;
  await assert.rejects(f.fetchWithTimeout(new Request('https://example.test/Lovers/game/main.js'), 15), { name: 'AbortError' });
  assert.equal(f.state.bodyAborts, 1);
});

test('buffered responses remove stale transfer headers and preserve bodyless statuses', async () => {
  const f = fixture('https://example.test/Lovers/');
  const request = new Request('https://example.test/Lovers/game/main.js');
  f.state.decodedBody = 'export const ready = true;';
  const response = await f.fetchWithTimeout(request, 1000);
  assert.equal(await response.text(), f.state.decodedBody);
  assert.equal(response.headers.has('content-encoding'), false);
  assert.equal(response.headers.has('content-length'), false);
  f.state.decodedBody = null;
  for (const status of [204, 205, 304]) {
    f.state.emptyStatus = status;
    const empty = await f.fetchWithTimeout(request, 1000);
    assert.equal(empty.status, status);
    assert.equal(empty.body, null);
  }
});
