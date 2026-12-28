const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Exercise the shipped service worker without opening real windows or sending pushes.
const source = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
const scope = 'https://example.org/Lovers/';
const targets = ['activity', 'chat', 'garden', 'notes', 'settings', 'weather'];

function fixture(windows = []) {
  const handlers = new Map(), shown = [], opened = [];
  const clients = {
    async matchAll() { return windows; },
    async openWindow(url) { opened.push(String(url)); }
  };
  const self = {
    clients,
    registration: {
      scope,
      async showNotification(title, options) {
        shown.push({title, ...structuredClone(options)});
      }
    },
    addEventListener(name, handler) { handlers.set(name, handler); }
  };
  vm.runInNewContext(source, {self, clients, URL, Request, Response, Headers, AbortController, console});

  async function fire(type, fields) {
    const pending = [];
    assert.ok(handlers.has(type), 'registered ' + type);
    handlers.get(type)({ ...fields, waitUntil(promise) { pending.push(promise); } });
    assert.ok(pending.length, type + ' keeps the worker alive with waitUntil');
    await Promise.all(pending);
  }
  async function push(data) {
    const count = shown.length;
    await fire('push', {data});
    assert.equal(shown.length, count + 1, 'one visible notification per push');
    return shown.at(-1);
  }
  async function click(data) {
    let closed = 0;
    await fire('notificationclick', {notification: {data, close() { closed++; }}});
    assert.equal(closed, 1);
  }
  return {push, click, opened};
}

function windowClient(url) {
  return {
    url, focusedCount: 0, messages: [],
    async focus() { this.focusedCount++; return this; },
    postMessage(message) { this.messages.push(structuredClone(message)); }
  };
}

test('all supported push destinations round-trip from a visible alert into a closed app', async () => {
  const worker = fixture();
  for (const target of targets) {
    for (const profile of ['ppa', 'tbv']) {
      const payload = {title:'Pocket Space', body:'Mở ứng dụng nhé!', tag:'activity0', target, profile};
      const alert = await worker.push({json: () => payload});
      assert.equal(alert.title, payload.title);
      assert.equal(alert.body, payload.body);
      assert.equal(alert.data.profile, profile);
      assert.equal(alert.data.target, target);
      await worker.click(alert.data);
      assert.equal(worker.opened.at(-1), scope + '#push/' + target + '/' + profile);
    }
  }
  assert.equal(worker.opened.length, targets.length * 2);
});

test('an unreadable or unexpected push still shows one alert leading to settings', async () => {
  const worker = fixture();
  for (const data of [
    null, { json() { throw new SyntaxError('invalid JSON'); } }, { json: () => null },
    { json: () => ({}) }, { json: () => ({ target:'unknown', profile:'tbv' }) }
  ]) {
    const alert = await worker.push(data);
    assert.ok(typeof alert.title === 'string' && alert.title.trim());
    assert.equal(alert.data.target, 'settings');
  }
});

test('click reuses the open app even with query and hash, leaving other projects alone', async () => {
  for (const suffix of ['', 'index.html?version=7#push/notes/tbv']) {
    const unrelated = windowClient('https://example.org/Other/');
    const app = windowClient(scope + suffix);
    const worker = fixture([unrelated, app]);
    await worker.click({target:'chat', profile:'ppa'});
    assert.equal(app.focusedCount, 1);
    assert.deepEqual(app.messages, [{type:'POCKET_OPEN', target:'chat', profile:'ppa'}]);
    assert.equal(unrelated.focusedCount, 0);
    assert.deepEqual(unrelated.messages, []);
    assert.deepEqual(worker.opened, []);
  }
});

test('unknown click destinations are restricted to the app settings in its own scope', async () => {
  const other = windowClient('https://example.org/Lovers-preview/');
  const worker = fixture([other]);
  await worker.click({target:'https://example.org/Other/', profile:'tbv'});
  assert.equal(other.focusedCount, 0);
  assert.deepEqual(worker.opened, [scope + '#push/settings/tbv']);
});

test('only the focused app window receives the route, not the notification text', async () => {
  const background = windowClient(scope);
  const foreground = windowClient(scope + 'index.html');
  foreground.focused = true;
  const worker = fixture([background, foreground]);
  const alert = await worker.push({json: () => ({target:'chat', profile:'tbv', body:'A private preview'})});
  await worker.click(alert.data);
  assert.deepEqual(alert.data, {target:'chat', profile:'tbv'});
  assert.equal(background.focusedCount, 0);
  assert.deepEqual(background.messages, []);
  assert.deepEqual(foreground.messages, [{type:'POCKET_OPEN', target:'chat', profile:'tbv'}]);
  assert.deepEqual(worker.opened, []);
});

test('a window unloaded before focus falls back to one fresh app window', async () => {
  const suspended = windowClient(scope);
  suspended.focus = async () => { throw new Error('Window unloaded'); };
  const worker = fixture([suspended]);
  await worker.click({target:'notes', profile:'unknown'});
  assert.deepEqual(worker.opened, [scope + '#push/notes/ppa']);
  assert.deepEqual(suspended.messages, []);
});
