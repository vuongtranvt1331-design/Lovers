// Run with Node 24: node --test worker/check.mjs. No network or production keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { handle, tick } from './index.js';

function memoryD1(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  function d1(stmt, args = []) {
    return {
      bind: (...params) => d1(stmt, params),
      first: async () => stmt.get(...args) ?? null,
      all: async () => ({ results:stmt.all(...args) }),
      run: async () => ({ meta:{ changes:stmt.run(...args).changes } }),
    };
  }
  return { prepare:sql => d1(db.prepare(sql)) };
}

function keys() {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve:'prime256v1' });
  const { x, y, d } = privateKey.export({ format:'jwk' });
  const publicKey = Buffer.concat([Buffer.of(4), Buffer.from(x,'base64url'), Buffer.from(y,'base64url')]);
  return { publicKey:publicKey.toString('base64url'), privateKey:d };
}

function firestore(value) {
  if (typeof value === 'number') return { integerValue:String(value) };
  if (typeof value === 'string') return { stringValue:value };
  if (Array.isArray(value)) return { arrayValue:{ values:value.map(firestore) } };
  return { mapValue:{ fields:Object.fromEntries(Object.entries(value).map(([k,v]) => [k,firestore(v)])) } };
}

const settings = {
  profile:'ppa', stale:true, messages:true, preview:true, notes:true, water:true,
  quiet:{ enabled:true, start:'23:00', end:'06:30' },
  reminders:['07:00','12:00','17:00','22:30'].map(time => ({ time, enabled:true })),
};
const at = time => Date.parse('2026-12-27T' + time + ':00+07:00');
const endpoint = 'https://web.push.apple.com/local-test';
const origin = 'https://vuongtranvt1331-design.github.io';
const message = (when,id='1') => ({ id, kind:'text', from:'tbv', to:'ppa', at:when, text:'fixture message' });

function fixture(t) {
  const vapid = keys();
  const env = { DB:memoryD1(t), VAPID_PUBLIC_KEY:vapid.publicKey, VAPID_PRIVATE_KEY:vapid.privateKey };
  const subscription = { endpoint, keys:{ auth:randomBytes(16).toString('base64url'), p256dh:keys().publicKey } };
  const f = { now:at('08:00'), pushes:[], room:{}, notes:{}, pushStatus:201, offline:false };
  t.mock.method(Date, 'now', () => f.now);
  // Capture only transport metadata. Payload generation is performed by the real library.
  async function request(url, init) {
    if (url === endpoint) {
      const req = new Request(url,init);
      const bytes = Buffer.from(await req.arrayBuffer());
      f.pushes.push({ method:req.method, encoding:req.headers.get('content-encoding'),
        signed:req.headers.get('authorization')?.startsWith('vapid '), ttl:req.headers.get('ttl'),
        length:bytes.length, plain:bytes.includes('fixture message') });
      return new Response(null,{ status:f.pushStatus });
    }
    const path = new URL(url);
    if (path.hostname !== 'firestore.googleapis.com' || f.offline) throw new Error('offline');
    return Response.json(firestore(path.pathname.endsWith('/plant_state') ? f.room : f.notes).mapValue);
  }
  f.post = async (path, payload = {}, expected = 200) => {
    const jobs = [];
    const req = new Request('https://worker.invalid/' + path, { method:'POST',
      headers:{ Origin:origin, 'Content-Type':'application/json' },
      body:JSON.stringify(path === 'signal' ? payload : { subscription, ...payload }) });
    const res = await handle(req,env,{ waitUntil:job => jobs.push(job) },request);
    await Promise.all(jobs);
    assert.equal(res.status,expected,path);
    assert.equal(res.headers.get('access-control-allow-origin'),origin);
    return res.json();
  };
  f.subscribe = overrides => f.post('subscribe',{ settings:{ ...settings,...overrides } });
  f.tick = () => tick(env,f.now,null,request);
  f.device = () => env.DB.prepare('SELECT sent,test_at FROM devices').first();
  return f;
}

test('subscribe, check, immediate test, throttle and one delayed delivery across two ticks', async t => {
  const f = fixture(t);
  assert.deepEqual(await f.post('check'), { settings:null });
  assert.deepEqual(await f.subscribe(), { settings });
  assert.deepEqual(await f.post('check'), { settings });
  assert.deepEqual(await f.post('test'), { accepted:true, receipt:{status:201,at:f.now,provider:'Apple',delayed:false} });
  assert.deepEqual(f.pushes,[{ method:'POST', encoding:'aes128gcm', signed:true, ttl:'150', length:4096, plain:false }]);
  assert.deepEqual(await f.post('test',{},429), { error:'slow' });
  f.now += 4000;
  assert.deepEqual(await f.post('test',{ delay:60 }), { queued:true });
  f.now += 59999;
  await f.tick();
  assert.equal(f.pushes.length,1);
  f.now++;
  await Promise.all([f.tick(),f.tick()]);
  assert.equal(f.pushes.length,2);
  assert.equal((await f.device()).test_at,0);
  assert.deepEqual((await f.post('check')).receipt, {status:201,at:f.now,provider:'Apple',delayed:true});
});

test('a push provider rejection never reports success', async t => {
  const f = fixture(t);
  await f.subscribe();
  f.pushStatus = 403;
  assert.deepEqual(await f.post('test',{},502), {error:'rejected'});
  assert.equal((await f.post('check')).receipt.status,403);
});

test('chat signal plus cron sends newest unread once, ignores previous and read messages', async t => {
  const f = fixture(t);
  await f.subscribe();
  f.room.messages = [message(f.now-1000)];
  await f.tick();
  assert.equal(f.pushes.length,0);
  f.now += 2000;
  f.room.messages.push(message(f.now,'2'));
  await Promise.all([f.post('signal',{ profile:'ppa' },202),f.tick()]);
  await f.tick();
  assert.deepEqual(f.pushes, [{ method:'POST', encoding:'aes128gcm', signed:true, ttl:'300', length:4096, plain:false }]);
  assert.deepEqual(JSON.parse((await f.device()).sent),{ message:String(f.now) });
  f.now += 2000;
  f.room.messages.push(message(f.now,'3'));
  f.room.plant = { chatRead:{ ppa:'3' } };
  await f.post('signal',{ profile:'ppa' },202);
  assert.equal(f.pushes.length,1);
});

test('failed delivery releases the claim, then a successful retry sticks', async t => {
  const f = fixture(t);
  await f.subscribe();
  f.now += 5000;
  f.room.messages = [message(f.now)];
  f.pushStatus = 503;
  await f.tick();
  assert.deepEqual(JSON.parse((await f.device()).sent),{});
  f.pushStatus = 201;
  await f.tick();
  await f.tick();
  assert.equal(f.pushes.length,2);
});

test('fixed reminders survive offline Firestore, suppress recent activity, honor quiet and deduplicate', async t => {
  const f = fixture(t);
  await f.subscribe();
  f.now = at('12:00');
  f.room.users = { ppa:{ currentActivity:'home_eating', startTime:f.now-300000 } };
  await f.tick();
  assert.equal(f.pushes.length,0);
  f.now = at('17:00');
  f.offline = true;
  await f.tick();
  f.now += 60000;
  await f.tick();
  f.offline = false;
  f.now = at('21:00');
  f.room.plant = { date:'2026-12-27', targetDrops:30, dropsToday:20 };
  await f.tick();
  f.now = at('22:00');
  f.notes = { taskOrder:['a','b'], doneIds:['a'] };
  await f.tick();
  f.now = at('23:00');
  f.room.messages = [message(f.now)];
  await f.tick();
  assert.equal(f.pushes.length,3);
  assert.deepEqual(Object.keys(JSON.parse((await f.device()).sent)),['activity2','water','notes']);
});

test('switching profile cancels pending tests and disabling removes the device', async t => {
  const f = fixture(t);
  await f.subscribe();
  await f.post('test',{ delay:60 });
  f.now += 5000;
  await f.subscribe({ profile:'tbv' });
  f.now += 60000;
  f.room.messages = [message(f.now)];
  await f.tick();
  await f.post('test',{ delay:60 });
  assert.deepEqual(await f.post('disable'),{ ok:true });
  f.now += 60000;
  await f.tick();
  assert.equal(f.pushes.length,0);
  assert.equal(await f.device(),null);
  assert.deepEqual(await f.post('test',{},410),{ error:'expired' });
});

for (const status of [404,410]) test('expired endpoint ' + status + ' is removed', async t => {
  const f = fixture(t);
  await f.subscribe();
  f.pushStatus = status;
  assert.deepEqual(await f.post('test',{},410),{ error:'expired' });
  assert.deepEqual(await f.post('check'),{ settings:null });
  assert.equal(f.pushes.length,1);
});
