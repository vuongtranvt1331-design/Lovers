import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as turn } from 'node:timers/promises';
import { session } from '../game/session.js';
import { FocusState } from '../js/state.js';
import { PocketDB } from '../js/db.js';

const now = Date.parse('2026-12-15T15:35:00+07:00');
const hour = 3600000;
function snapshot(revision, ppa = 'out_running', tbv = 'work_teaching') {
  const user = currentActivity => ({
    currentActivity, explicitSession: currentActivity !== 'home_idle',
    startTime: currentActivity === 'home_idle' ? null : now - 2 * hour,
    lastActivityTimestamp: now - 2 * hour, sessionVersion: 3,
    activityRewardClaims: {}, activityRewardAmounts: {},
  });
  return {revision, users: {ppa: user(ppa), tbv: user(tbv)}, messages: [], plant: {date: FocusState.today(now)}};
}

function setup(t, queued = []) {
  FocusState.clearRemote();
  const records = new Map(queued.map(([owner, activity], i) => {
    const id = String(i).repeat(32);
    return ['pocket-3d:demo:queue:' + id, JSON.stringify({id, owner, activity, at: now - 15000})];
  }));
  globalThis.location = new URL('http://localhost/?emulator=1');
  globalThis.document = {hidden: false, addEventListener() {}};
  globalThis.addEventListener = () => {};
  globalThis.localStorage = {
    get length() { return records.size; },
    key(i) { return [...records.keys()][i]; },
    getItem: k => records.get(k), setItem: (k,v) => records.set(k,v), removeItem: k => records.delete(k),
  };
  t.mock.timers.enable({apis:['setTimeout','setInterval','Date'], now});
  t.after(() => {
    FocusState.clearRemote();
    for (const key of ['location', 'document', 'addEventListener', 'localStorage']) delete globalThis[key];
  });
  let broadcast;
  const db = {calls: 0, subscriptions: 0, server: null};
  t.mock.method(PocketDB, 'onError', () => {});
  t.mock.method(PocketDB, 'subscribe', cb => {
    db.subscriptions++;
    broadcast = cb;
    cb({status:'connecting', raw:null});
  });
  t.mock.method(PocketDB, 'start', async () => {});
  t.mock.method(PocketDB, 'uploadDiagnostic', async () => {});
  t.mock.method(PocketDB, 'uploadOfflineActivity', async () => {});
  t.mock.method(PocketDB, 'reconnect', async () => broadcast({status:'online', raw:db.server}));
  t.mock.method(PocketDB, 'mutate', async transform => {
    db.calls++;
    await db.block;
    if (db.failure) throw db.failure;
    const old = db.server ?? {users: {}, plant: null, messages: [], revision: 0};
    const update = transform(structuredClone(old), []);
    db.server = {...structuredClone(update.draft), revision: old.revision + 1};
    return {...update, revision: db.server.revision};
  });
  const room = session(() => {}, () => {}, () => 'ppa');
  assert.equal(room.start(), room.ready);
  assert.equal(room.start(), room.ready);
  assert.equal(db.subscriptions, 1);
  return {room, db, broadcast};
}

test('launch waits through cache, the server snapshot and schedule settlement before either actor appears', async t => {
  const {room, db, broadcast} = setup(t);
  broadcast({status:'connecting', raw:snapshot(1,'home_idle','home_idle')});
  await turn();
  assert.equal(room.isReady, false);
  let release;
  db.block = new Promise(resolve => { release = resolve; });
  db.server = snapshot(2);
  db.server.users.tbv.scheduleAnchorAt = now - hour - 4000;
  db.server.users.tbv.activitySchedule = [{slot:1, startsAt:now - 4000, activity:'travel_driving_long'}];
  broadcast({status:'online', raw:db.server});
  await turn();
  assert.equal(room.isReady, false);
  assert.equal(db.calls, 1);
  release();
  const players = await room.ready;
  assert.equal(room.isReady, true);
  assert.deepEqual(db.server.users.tbv.activitySchedule, []);
  assert.equal(players.ppa.zone, 'park');
  assert.equal(players.tbv.zone, 'town');
  assert.equal(players.tbv.start, now - 4000);
  assert.equal(players.ppa.entered, -1000);
  assert.equal(players.tbv.entered, -1000);
  broadcast({status:'online', raw:snapshot(db.server.revision + 1, 'home_idle','travel_driving_long')});
  assert.equal(players.ppa.zone, 'home');
  assert.ok(players.ppa.entered >= 0);
});

test('no cache never fabricates offline occupants after a timeout, and retry reads the shared profiles', async t => {
  const {room, db, broadcast} = setup(t);
  broadcast({status:'offline', raw:null});
  t.mock.timers.tick(5001);
  await turn();
  assert.equal(room.isReady, false);
  db.server = snapshot(8);
  assert.equal(await room.reconnect(), true);
  const {ppa,tbv} = await room.ready;
  assert.equal(ppa.id, 'out_running');
  assert.equal(tbv.id, 'work_teaching');
  assert.equal(PocketDB.uploadDiagnostic.mock.callCount(), 0);
  t.mock.timers.tick(10000);
  await turn();
  assert.equal(PocketDB.uploadDiagnostic.mock.callCount(), 1);
});

test('two pending offline selections can restore both locations when the local snapshot is empty', async t => {
  const {room,broadcast} = setup(t, [['ppa','out_bench'], ['tbv','work_teaching']]);
  assert.equal(room.isReady, false);
  broadcast({status:'offline',raw:null});
  const {ppa,tbv} = await room.ready;
  assert.equal(ppa.zone, 'park');
  assert.equal(tbv.zone, 'school');
  assert.equal(room.pending, 2);
});

test('a server-confirmed empty room initializes both idle sessions before unlocking', async t => {
  const {room, db, broadcast} = setup(t);
  broadcast({status:'online', raw:null});
  assert.equal(room.isReady, false);
  const players = await room.ready;
  assert.equal(db.calls, 1);
  for (const id of ['ppa','tbv']) {
    assert.equal(players[id].id, 'home_idle');
    assert.equal(players[id].start, db.server.users[id].idleStartedAt);
  }
});

test('confirmed offline launch overlays a pending command and projects the partner’s due schedule', async t => {
  const {room, db, broadcast} = setup(t, [['ppa','out_gym']]);
  const raw = snapshot(2);
  raw.users.tbv.scheduleAnchorAt = now - hour - 10000;
  raw.users.tbv.activitySchedule = [{slot:1, startsAt:now - 10000, activity:'out_going_to_school'}];
  broadcast({status:'connecting', raw});
  t.mock.timers.tick(5001);
  assert.equal(room.isReady, false);
  broadcast({status:'offline', raw});
  const {ppa,tbv} = await room.ready;
  assert.equal(db.calls, 0);
  assert.equal(ppa.id, 'out_gym');
  assert.equal(tbv.id, 'out_going_to_school');
});

test('a future offline selection cannot block launch or silently start a later session', async t => {
  const {room,db,broadcast} = setup(t,[['ppa','home_studying']]);
  const key = localStorage.key(0);
  const row = JSON.parse(localStorage.getItem(key));
  row.at = now + 3 * 24 * hour;
  localStorage.setItem(key, JSON.stringify(row));
  db.server = snapshot(5);
  broadcast({status:'online',raw:db.server});
  const players = await room.ready;
  assert.equal(room.pending,0);
  assert.equal(players.ppa.id,'out_running');
  assert.equal(JSON.parse(localStorage.getItem(key)).outcome,'superseded');
  assert.equal(room.lastError,null);
});

test('one profile is insufficient when the partner is missing from the cache', async t => {
  const {room, broadcast} = setup(t);
  const partial = snapshot(2);
  delete partial.users.tbv;
  broadcast({status:'offline', raw:partial});
  await turn();
  assert.equal(room.isReady, false);
  broadcast({status:'offline', raw:snapshot(3)});
  assert.equal((await room.ready).tbv.zone, 'school');
});

test('failed first refresh stays gated until a later successful sync', async t => {
  const {room, db, broadcast} = setup(t);
  db.server = snapshot(6,'home_sleeping','out_running');
  db.failure = Object.assign(new Error('unavailable'), {code:'unavailable'});
  t.mock.method(console, 'error', () => {});
  broadcast({status:'online', raw:db.server});
  await turn();
  assert.equal(room.isReady, false);
  assert.equal(room.lastError, 'unavailable');
  db.failure = null;
  t.mock.timers.tick(10000);
  await turn();
  assert.equal(room.isReady, true);
  assert.equal(room.lastError, null);
  assert.equal(room.players.tbv.zone, 'park');
});
