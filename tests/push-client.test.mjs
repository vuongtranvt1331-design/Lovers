import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

// No globals or networking are shared with the app. Exercise the client with a
// synthetic public key and a fake browser, independent of the deployment URL.
const source = readFileSync(new URL('../game/pushClient.js', import.meta.url), 'utf8')
  .replace(/^import .* from ['"]\.\/pushConfig\.js['"];?/m, '')
  .replace(/^export function /gm, 'function ');
const key = Buffer.alloc(65, 0xfb);
key[0] = 4;
const device = { endpoint:'https://push.example.invalid/device', keys:{p256dh:'test',auth:'test'} };
const origin = 'https://worker.example.invalid';

function fixture({configured=true, installed=true, existing=false, blockedStorage=false, secure=true} = {}) {
  const calls = [], subscriptions = [], stored = new Map(), timers = new Map();
  const state = { subscribed:existing, unsubscriptions:0 };
  const subscription = {
    toJSON: () => structuredClone(device),
    async unsubscribe() { state.unsubscriptions++; state.subscribed = false; return true; }
  };
  const registration = { pushManager:{
    async getSubscription() { return state.subscribed ? subscription : null; },
    async subscribe(options) {
      subscriptions.push(options);
      if (state.denied) throw new DOMException('Denied','NotAllowedError');
      state.subscribed = true;
      return subscription;
    }
  }};
  const navigator = {userAgent:'iPhone', standalone:installed, serviceWorker:{ready:Promise.resolve(registration)}};
  const window = {isSecureContext:secure, Notification:{permission:'default'}, PushManager:class {}};
  const localStorage = {
    getItem(k) { if (blockedStorage) throw Error('storage blocked'); return stored.get(k) ?? null; },
    setItem(k,v) { if (blockedStorage) throw Error('storage blocked'); stored.set(k,v); }
  };
  const env = {
    window, navigator, localStorage, matchMedia:()=>({matches:false}), atob, AbortController,
    pushOrigin:configured ? origin : '', pushPublicKey:key.toString('base64url'),
    setTimeout(fn, delay) { timers.set(fn,delay); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
    async fetch(url, init) {
      const body = JSON.parse(init.body);
      calls.push({url, init, body});
      if (state.offline) throw new TypeError('offline');
      if (state.respond) return state.respond(body,init);
      return Response.json({settings:body.settings ?? null});
    }
  };
  const api = vm.runInNewContext(source + '\n({defaultReminders,notificationClient,signalChat})', env);
  const client = api.notificationClient(() => 'ppa');
  return { api, client, window, navigator, state, stored, calls, subscriptions, timers };
}

test('a test without the Cloudflare endpoint cannot send or display a local notification', async () => {
  const {client, navigator, calls} = fixture({configured:false});
  let shown = false;
  (await navigator.serviceWorker.ready).showNotification = () => { shown = true; };
  await assert.rejects(client.test());
  await assert.rejects(client.test(60));
  assert.equal(shown,false);
  assert.equal(calls.length,0);
});

test('iOS Home Screen app, browser tab, disabled push URL and HTTP are distinguished', () => {
  const {client} = fixture();
  assert.ok(client.state().supported && !client.state().isIosBrowser);
  assert.equal(client.state().settings.profile, 'ppa');
  assert.equal(client.state().settings.preview, false);
  assert.deepEqual(Array.from(client.state().settings.reminders, r=>r.time), ['07:00','12:00','17:00','22:30']);
  assert.equal(fixture({installed:false}).client.state().isIosBrowser,true);
  assert.equal(fixture({secure:false}).client.state().supported,false);
  const off = fixture({configured:false});
  assert.equal(off.client.state().configured,false);
  off.api.signalChat('ppa');
  assert.equal(off.calls.length,0);
});

test('checking is silent, enabling subscribes within the gesture and persists only accepted preferences', async () => {
  const {api,client,calls,subscriptions,stored,timers} = fixture();
  await client.check();
  assert.equal(subscriptions.length,0);
  assert.equal(calls.length,0);
  const prefs = api.defaultReminders('tbv');
  const pending = client.enable(prefs);
  assert.equal(subscriptions.length,1, 'subscribe is called before yielding to the event loop');
  assert.equal(subscriptions[0].userVisibleOnly,true);
  assert.deepEqual(Buffer.from(subscriptions[0].applicationServerKey),key);
  assert.equal(client.state().busy,true);
  assert.equal(client.state().enabled,false);
  assert.equal(stored.size,0);
  await assert.rejects(client.enable(prefs), /Đang xử lý/);
  await pending;
  assert.equal(client.state().enabled,true);
  assert.equal(calls[0].url,origin+'/subscribe');
  assert.deepEqual(calls[0].body,{settings:structuredClone(prefs),subscription:device});
  assert.deepEqual(JSON.parse([...stored.values()][0]),structuredClone(prefs));
  assert.equal(api.notificationClient(()=>'ppa').state().settings.profile,'tbv');
  await client.save({...prefs,water:false});
  assert.equal(client.state().settings.water,false);
  assert.equal(subscriptions.length,1);
  assert.equal(timers.size,0);
});

test('a previously installed app recovers settings even when local storage is blocked', async () => {
  const {api,client,state,calls,subscriptions} = fixture({existing:true,blockedStorage:true});
  state.respond = () => Response.json({settings:api.defaultReminders('tbv')});
  await client.check();
  assert.equal(calls[0].url,origin+'/check');
  assert.deepEqual(calls[0].body,{subscription:device});
  assert.ok(client.state().enabled);
  assert.equal(client.state().settings.profile,'tbv');
  assert.equal(subscriptions.length,0);
});

test('permission denied or an unconfirmed registration never shows as enabled', async () => {
  const {client,state,calls,stored,subscriptions} = fixture();
  const prefs = client.state().settings;
  await client.check();
  state.denied = true;
  await assert.rejects(client.enable(prefs), /chưa cho phép/i);
  assert.equal(calls.length,0);
  state.denied = false;
  state.offline = true;
  await assert.rejects(client.enable(prefs), /kiểm tra mạng/i);
  assert.equal(client.state().enabled,false);
  assert.equal(stored.size,0);
  await assert.rejects(client.test(), /bật thông báo trước/i);
  state.offline = false;
  state.respond = () => Response.json({});
  await assert.rejects(client.enable(prefs), /Chưa lưu/);
  assert.equal(client.state().busy,false);
  assert.equal(client.state().enabled,false);
  state.respond = null;
  await client.enable(prefs);
  assert.equal(subscriptions.length,2,'retry reuses the browser subscription');
  assert.equal(client.state().error,'');
});

test('immediate tests require acceptance, delayed tests require queueing, expired devices are cleared', async () => {
  const {client,state,calls} = fixture();
  await client.check();
  await client.enable(client.state().settings);
  state.respond = () => Response.json({accepted:true});
  await client.test();
  assert.equal(calls.at(-1).url,origin+'/test');
  assert.deepEqual(calls.at(-1).body,{subscription:device,delay:0});
  await assert.rejects(client.test(60), /Chưa gửi/);
  state.respond = () => Response.json({queued:true});
  await client.test(60);
  assert.equal(calls.at(-1).body.delay,60);
  await assert.rejects(client.test(), /Chưa gửi/);
  state.respond = () => Response.json({error:'expired'},{status:410});
  await assert.rejects(client.test(), /hết hạn/);
  assert.equal(client.state().enabled,false);
  assert.equal(state.unsubscriptions,1);
});

test('the app does not confirm a work reminder until the server saves it', async () => {
  const {client,state} = fixture();
  await client.check();
  const settings = client.state().settings;
  await client.enable(settings);
  const commute = {enabled:true,times:['13:00']};
  state.respond = () => Response.json({settings});
  await assert.rejects(client.save({...settings,commute}), /giờ đi làm/);
  assert.equal(client.state().settings.commute, undefined);
  state.respond = null;
  await client.save({...settings,commute});
  assert.deepEqual(client.state().settings.commute, commute);
});

test('failed edits and offline disable keep the last confirmed state', async () => {
  const {client,state,calls} = fixture();
  await client.check();
  const original = client.state().settings;
  await client.enable(original);
  state.respond = () => Response.json({error:'settings'},{status:400});
  await assert.rejects(client.save({...original,profile:'tbv'}), /giờ nhắc/);
  assert.equal(client.state().settings.profile,'ppa');
  state.offline = true;
  await assert.rejects(client.disable(), /kiểm tra mạng/i);
  assert.equal(client.state().enabled,true);
  assert.equal(state.unsubscriptions,0);
  state.offline = false;
  state.respond = () => Response.json({ok:true});
  await client.disable();
  assert.equal(calls.at(-1).url,origin+'/disable');
  assert.deepEqual(calls.at(-1).body,{subscription:device});
  assert.equal(state.unsubscriptions,1);
  assert.equal(client.state().enabled,false);
});

test('the chat wake-up is best effort, posting only the profile without credentials or a referrer', async () => {
  const {api,state,calls,timers} = fixture();
  state.offline = true;
  api.signalChat('tbv');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length,1);
  const [{url,init,body}] = calls;
  assert.equal(url,origin+'/signal');
  assert.deepEqual(body,{profile:'tbv'});
  assert.equal(init.method,'POST');
  assert.equal(init.keepalive,true);
  assert.equal(init.credentials,'omit');
  assert.equal(init.referrerPolicy,'no-referrer');
  assert.equal(init.redirect,'error');
  assert.equal(timers.size,0);
});

test('a stalled service worker times out and can be checked again without prompting', async () => {
  const {client,navigator,timers,subscriptions} = fixture();
  const ready = navigator.serviceWorker.ready;
  navigator.serviceWorker.ready = new Promise(()=>{});
  const pending = client.check();
  const [[timeout]] = timers;
  timeout();
  await assert.rejects(pending, /Chưa tải xong/);
  assert.equal(client.state().busy,false);
  assert.equal(timers.size,0);
  navigator.serviceWorker.ready = ready;
  await client.check();
  assert.equal(client.state().error,'');
  assert.equal(subscriptions.length,0);
});

test('a slow worker request aborts and an unlinked device can register without a second prompt', async () => {
  const {client,state,timers,subscriptions} = fixture({existing:true});
  await client.check();
  assert.equal(client.state().enabled,false);
  state.respond = (_, {signal}) => new Promise((resolve,reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), {once:true});
  });
  const pending = client.enable(client.state().settings);
  const [[timeout]] = timers;
  timeout();
  await assert.rejects(pending,/kiểm tra mạng/i);
  assert.equal(timers.size,0);
  assert.equal(client.state().enabled,false);
  assert.equal(client.state().busy,false);
  state.respond = null;
  await client.enable(client.state().settings);
  assert.ok(client.state().enabled);
  assert.equal(subscriptions.length,0);
});
