import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACTIVITY_IDS, canSelectActivity } from '../js/catalog.js';
import { createCharacter } from '../game/characters.js';
import { buildHome } from '../game/home.js';
import { buildPark, onPath, routeAt } from '../game/park.js';
import { buildTown, buildWork } from '../game/places.js';
import { Vector3 } from '../game/three.module.js';

test('the playable spots offer exactly the activities allowed for each profile', async (t) => {
  globalThis.location = new URL('http://localhost/');
  t.after(() => {
    delete globalThis.location;
  });
  const { optionsFor, profiles, zones } = await import('../game/session.js');
  const builders = { home: buildHome, park: buildPark, school: buildWork, town: buildTown };
  // The garden is shared care, never an activity that replaces a running timer.
  assert.ok(zones.garden);
  const destinations = Object.keys(zones)
    .filter((zone) => zone !== 'garden')
    .flatMap((zone) => builders[zone]().spots.map((spot) => ({ zone, spot })));

  for (const profile of profiles) {
    const activities = [];
    for (const { zone, spot } of destinations) {
      const options = optionsFor(zone, spot.id, profile);
      assert.ok(options.length, `${profile} has no activity at ${spot.id}`);
      for (const item of options) {
        assert.equal(item.zone, zone);
        assert.equal(item.spot, spot.id);
        assert.ok(item.action && item.title, item.id);
        activities.push(item.id);
      }
    }
    const eligible = [...ACTIVITY_IDS].filter((id) => canSelectActivity(profile, id));
    assert.deepEqual(activities.sort(), eligible.sort());
  }
});

test('an offline command affects only the selected profile and the room sees a single replay', async (t) => {
  const data = new Map(), uploads = [], diagnostics = [], toasts = [];
  globalThis.location = new URL('http://localhost/?emulator=1');
  globalThis.localStorage = {
    get length() { return data.size; },
    key(i) { return [...data.keys()][i]; },
    getItem: k => data.get(k), setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k)
  };
  globalThis.document = { hidden:false, addEventListener() {} };
  globalThis.addEventListener = () => {};
  t.mock.timers.enable({ apis: ['setTimeout','setInterval'] });
  const {session,optionsFor} = await import('../game/session.js');
  const {PocketDB} = await import('../js/db.js?v=pocket-3d-4');
  const {FocusState} = await import('../js/state.js?v=pocket-3d-4');
  let broadcast;
  t.mock.method(PocketDB, 'subscribe', cb => { broadcast = cb; cb({status:'connecting'}); });
  t.mock.method(PocketDB, 'start', async () => {});
  t.mock.method(PocketDB, 'uploadDiagnostic', async r => diagnostics.push(r));
  t.mock.method(PocketDB, 'uploadOfflineActivity', async r => uploads.push(r));
  t.mock.method(FocusState, 'refresh', async () => {});
  const calls = [];
  t.mock.method(FocusState, 'changeActivity', async (owner,activity) => { calls.push([owner,activity]); return true; });
  t.after(() => {
    delete globalThis.location;
    delete globalThis.localStorage;
    delete globalThis.document;
    delete globalThis.addEventListener;
  });
  let active = 'ppa';
  const room = session(msg => toasts.push(msg), () => {}, () => active);
  room.start();
  broadcast({status:'offline'});
  t.mock.timers.tick(4999);
  assert.equal(toasts.length,0);
  t.mock.timers.tick(1);
  assert.equal(toasts.length,1);
  const work = optionsFor('home', 'desk', active)[0];
  const football = optionsFor('home', 'sofa', 'tbv').find(option => option.id === 'home_football');
  assert.ok(football);
  assert.equal(await room.choose(football), false);
  assert.equal(await room.choose(work), true);
  assert.equal(room.players.tbv.id, 'home_idle');
  active = 'tbv';
  assert.equal(await room.choose(football), true);
  assert.equal(room.players.ppa.id, 'home_desk_work');
  assert.equal(calls.length, 0);
  broadcast({status:'online'});
  broadcast({status:'online'});
  for (let i=0; i<15 && data.size; i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(diagnostics.length,1);
  assert.equal(uploads.length,2);
  assert.equal(data.size,0);
  assert.deepEqual(calls.sort(), [['ppa','home_desk_work'],['tbv','home_football']]);
});

test('stale changes and closed days are retained only in the separate journal across reloads', async () => {
  const {journal} = await import('../game/journal.js');
  const values = new Map(), sent = [], errors = [];
  const store = {
    get length() { return values.size; },
    key(i) { return [...values.keys()][i]; },
    getItem: k=>values.get(k), setItem:(k,v)=>values.set(k,v), removeItem:k=>values.delete(k)
  };
  const state = {
    today: at => at < 100 ? '2026-12-20' : '2026-12-21',
    data: { plant:{date:'2026-12-21'}, users: { ppa:{sessionVersion:3, lastActivityTimestamp:104} } },
    changeActivity: async () => assert.fail('would overwrite the current room')
  };
  const config = {
    store, state, prefix:'test:', online:()=>true, notify:()=>{},
    db: { uploadDiagnostic:async r=>errors.push(r), uploadOfflineActivity:async r=>sent.push(r) }
  };
  journal(config).queue('ppa','home_chores',90,1);
  journal(config).queue('ppa','home_cooking',102,2);
  const restored = journal(config);
  assert.equal(restored.pending('ppa').length,2);
  await Promise.all([restored.flush(), restored.flush()]);
  assert.deepEqual(sent.map(r=>r.outcome), ['superseded','superseded']);
  assert.equal(errors.length,1);
  assert.equal(values.size,0);
});

test('Cofi moves around the house and appears only once during play', () => {
  const home=buildHome();
  const players={ppa:{action:'relax'},tbv:{action:'read'}};
  const start=home.cofi.position.clone();
  let distance=0;
  for (let tick=0;tick<250;tick++){
    home.update(tick/10,players);
    distance=Math.max(distance,start.distanceTo(home.cofi.position));
  }
  assert.ok(distance>0.5);
  players.ppa.action='cofi';
  home.update(26,players);
  assert.equal(home.cofi.visible,false);
  players.ppa.action='type';
  home.update(27,players);
  assert.equal(home.cofi.visible,true);
});

test('each occupied desk turns on its own light and monitor, and powers down when vacant', () => {
  const home = buildHome();
  const lights = [], screens = new Set();
  const work = { spot: 'desk', action: 'type', id: 'home_desk_work' };
  const away = { spot: 'track', action: 'run', id: 'out_running' };
  for (const [ppa, tbv, count] of [[work, away, 1], [work, work, 2], [away, work, 1], [away, away, 0]]) {
    home.update(1, { ppa, tbv });
    lights.length = 0;
    screens.clear();
    home.root.traverseVisible(node => {
      if (node.isPointLight && node.intensity > 0) lights.push(node);
      const map = node.material?.map;
      if (map?.isDataTexture && map.image.width === 80) screens.add(map);
    });
    assert.equal(lights.length, count);
    assert.equal(screens.size, count);
  }
});

test('both park lanes stay on the track and travel continuously through repeated laps', () => {
  assert.equal(onPath(0, 0), false);
  for (const lane of [0, 1]) {
    let previous = routeAt(-1, lane);
    let laps = 0;
    for (let i = -19; i <= 2000; i++) {
      const distance = i / 20;
      const { x, z, yaw } = routeAt(distance, lane);
      const partner = routeAt(distance, 1 - lane);
      const dx = x - previous.x,
        dz = z - previous.z;
      assert.ok(onPath(x, z));
      assert.ok(Math.hypot(x - partner.x, z - partner.z) > 1, 'runners overlap');
      assert.ok(Math.hypot(dx, dz) < 0.07, 'jump between segments');
      assert.ok(dx * Math.sin(yaw) + dz * Math.cos(yaw) > 0.03, 'wrong heading or stalled');
      if (previous.x < 0 && x >= 0 && z > 0 && i > 1) laps++;
      previous = { x, z };
    }
    assert.ok(laps >= 2);
  }
});

test('the passenger sits directly behind the driver and both rigs reset after dismounting', () => {
  const { scooter, spots } = buildTown();
  const [rear, front] = spots
    .find((spot) => spot.id === 'car')
    .seats.map(([x, z]) => scooter.worldToLocal(new Vector3(x, 0, z)));
  assert.ok(Math.abs(rear.x) < 0.001 && front.length() < 0.001);
  assert.ok(rear.z < -0.45 && rear.z > -0.65, 'passenger must be within hugging distance');

  for (const [id, action] of [
    ['PPA', 'hugRide'],
    ['TBV', 'scooter']
  ]) {
    const { root, pose } = createCharacter(id);
    function idlePose() {
      pose('idle', 0);
      root.updateMatrixWorld();
      const transforms = [];
      root.traverseVisible((node) => transforms.push(node.matrixWorld.toArray()));
      return transforms;
    }
    const before = idlePose();
    pose(action, 2, true, Math.PI / 2);
    assert.deepEqual(idlePose(), before);
  }
});
