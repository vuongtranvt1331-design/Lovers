import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACTIVITY_IDS, canSelectActivity } from '../js/catalog.js';
import { createCharacter } from '../game/characters.js';
import { buildHome } from '../game/home.js';
import { actorSeat } from '../game/layout.js';
import { buildPark, onPath, routeAt, parkSpotAt } from '../game/park.js';
import { buildTown, buildWork } from '../game/places.js';
import { Matrix4, Vector3 } from 'three';
import { createSnow } from '../game/snow.js';
import { placeAreaMarker, placeCaptions } from '../game/captions.js';

test('snow switches between fixed outdoor surfaces without accumulating any geometry', () => {
  const {mesh, update} = createSnow();
  const geometry = mesh.geometry;
  const pos = geometry.attributes.position;
  const before = pos.array.slice();
  assert.equal(mesh.visible, false);
  for (const zone of ['home', 'garden', 'park', 'town', 'school']) {
    update(zone, true);
    const range = {...geometry.drawRange};
    assert.ok(range.count > 0 && Number.isFinite(range.count));
    if (zone === 'home' || zone === 'school') {
      for (let i = range.start; i < range.start + range.count; i++) {
        const id = geometry.index.getX(i);
        assert.ok(Math.abs(pos.getX(id)) >= 9 || Math.abs(pos.getZ(id)) >= 5);
      }
    }
    for (let i = 0; i < 50; i++) update(zone, true);
    assert.deepEqual(geometry.drawRange, range);
    assert.equal(mesh.visible, true);
    update(zone, false);
    assert.equal(mesh.visible, false);
  }
  assert.equal(mesh.geometry, geometry);
  assert.deepEqual(pos.array, before);
});

test('nearby senders get separate, visible captions without covering each other', () => {
  for (const [w, h] of [[320,568], [390,844], [844,390]]) {
    const speakers = ['ppa', 'tbv'].map((id,i) => ({
      id, x:w/2+44*(i-.5), y:h/2, w:44, h:58, label:{w:143,h:41}
    }));
    const boxes = placeCaptions(speakers, []);
    assert.equal(boxes.length, 2);
    const clear = (a,b) => Math.abs(a.x-b.x) >= (a.w+b.w)/2 || Math.abs(a.y-b.y) >= (a.h+b.h)/2;
    for (const box of boxes) {
      assert.ok(box.x >= box.w/2 && box.x <= w - box.w/2 && box.y >= box.h/2 && box.y <= h - box.h/2);
      assert.ok(speakers.every(person => clear(box,person)));
    }
    assert.ok(clear(...boxes));
  }
});

test('panning through every edge moves both captions with their speakers, even offscreen', () => {
  const people = ['ppa', 'tbv'].map((id,i) => ({
    id, x: 170 + 47 * i, y: 220, w: 44, h: 57, label: {w: 151, h: 39}
  }));
  const pins = [{x: 154, y: 171, w: 37, h: 40, cost: 16}];
  const initial = placeCaptions(people, pins);
  assert.equal(initial.length, 2);
  for (const [dx, dy] of [[-154,0],[-190,0],[-800,0],[207,0],[912,0],[0,-214],[0,-500],[0,950]]) {
    const shift = rect => ({...rect, x: rect.x + dx, y: rect.y + dy});
    const moved = placeCaptions(people.map(shift), pins.map(shift));
    assert.equal(moved.length, 2);
    for (const box of initial) {
      const current = moved.find(item => item.id === box.id);
      assert.ok(Math.abs(current.x - box.x - dx) < 1e-6);
      assert.ok(Math.abs(current.y - box.y - dy) < 1e-6);
    }
  }
});

test('home workshop sparks align with the TBV torch, then go dark during inspection and on exit', () => {
  const {root, pose} = createCharacter('TBV');
  const torch = root.getObjectByName('weldingTorch');
  assert.ok(!createCharacter('PPA').root.getObjectByName('weldingTorch'));
  for (const portrait of [false,true]) {
    const home = buildHome(portrait);
    const bench = home.root.getObjectByName('workshop');
    const sparks = bench.children.find(child => child.isLineSegments);
    const [x,z,yaw] = home.spots.find(s => s.id === 'workshop').seats[1];
    const players = {ppa:{action:'type',spot:'desk'}, tbv:{action:'weld',spot:'workshop'}};
    root.position.set(x,0,z);
    root.rotation.y = yaw;
    root.scale.setScalar(1.08);
    for (const t of [0, .96, 2.24]) {
      home.update(t,players);
      pose('weld', t + 1.73, false, yaw, portrait);
      assert.ok(torch.visible);
      const distance = torch.getWorldPosition(new Vector3()).distanceTo(sparks.getWorldPosition(new Vector3()));
      assert.equal(sparks.visible, t !== .96);
      if (sparks.visible) assert.ok(distance < .001);
      else assert.ok(distance > .04);
    }
    players.tbv = {action:'type',spot:'desk'};
    home.update(2.25,players);
    pose('type',3.98);
    assert.ok(!sparks.visible && !torch.visible);
  }
});

test('washer door faces the room, with the toilet immediately to its right in both layouts', () => {
  for (const portrait of [false, true]) {
    const home = buildHome(portrait);
    const washer = home.root.getObjectByName('washer');
    const toilet = home.root.getObjectByName('toilet');
    const face = washer.getWorldDirection(new Vector3());
    const front = portrait ? new Vector3(1,0,0) : new Vector3(0,0,1);
    const right = portrait ? new Vector3(0,0,-1) : new Vector3(1,0,0);
    const delta = toilet.getWorldPosition(new Vector3()).sub(washer.getWorldPosition(new Vector3()));
    assert.ok(face.dot(front) > .99);
    assert.ok(delta.dot(right) > .75 && delta.dot(right) < 1.25);
    assert.ok(Math.abs(delta.dot(front)) < .25);
  }
});

test('the washer vibrates and turns while either person does laundry, then settles', () => {
  for (const portrait of [false, true]) {
    const home = buildHome(portrait);
    const washer = home.root.getObjectByName('washer');
    const drum = washer.getObjectByName('washerDrum');
    const rest = washer.position.clone();
    // World batching must leave the housing and the moving drum together.
    washer.traverse(node => { if (node.isMesh) assert.ok(node.userData.dynamic); });
    const players = { ppa: {action: 'wash'}, tbv: {action: 'laundry'} };
    home.update(.1, players);
    assert.ok(drum.visible);
    const start = drum.rotation.z;
    const offset = washer.position.distanceTo(rest);
    assert.ok(offset > 0 && offset < .03);
    players.ppa.action = 'laundry';
    home.update(.3, players);
    assert.notEqual(drum.rotation.z, start);
    assert.ok(Math.abs(washer.rotation.z) > 0 && Math.abs(washer.rotation.z) < .02);
    players.tbv.action = 'wash';
    home.update(.4, players);
    assert.ok(drum.visible);
    players.ppa.action = 'shower';
    home.update(.5, players);
    assert.equal(drum.visible, false);
    assert.equal(drum.rotation.z, 0);
    assert.deepEqual(washer.position, rest);
    assert.equal(washer.rotation.z, 0);
  }
});

test('bathroom users stay apart, face the washer at arm’s reach and get their own shower stream', () => {
  for (const portrait of [false, true]) {
    const home = buildHome(portrait);
    const bath = home.spots.find(s => s.id === 'bath');
    const door = home.root.getObjectByName('washerDrum').getWorldPosition(new Vector3());
    const spray = home.root.getObjectByName('showerSpray');
    const actions = ['shower', 'wash', 'laundry', null];
    for (const a of actions) for (const b of actions) {
      const first = a && actorSeat(bath, a, b, 0);
      const second = b && actorSeat(bath, b, a, 1);
      if (a && b) {
        assert.ok(Math.hypot(first[0] - second[0], first[1] - second[1]) > 1, [a,b].join('/'));
      }
      home.update(.85, {ppa:{action:a}, tbv:{action:b}});
      const bathers = Number(a === 'shower') + Number(b === 'shower');
      assert.equal(spray.visible, bathers > 0);
      if (bathers) assert.equal(spray.count, bathers * spray.instanceMatrix.count / 2);
      for (const [action, seat] of [[a, first], [b, second]]) {
        if (!seat) continue;
        const [x,z,yaw] = seat;
        if (action === 'laundry') {
          const dx = door.x - x, dz = door.z - z;
          const distance = Math.hypot(dx, dz);
          assert.ok(distance > .6 && distance < 1.1);
          assert.ok((dx * Math.sin(yaw) + dz * Math.cos(yaw)) / distance > .9);
        }
        if (action === 'shower') {
          // Check droplets in world space, so a portrait-only rotation bug fails here.
          let nearby = 0;
          const matrix = new Matrix4(), point = new Vector3();
          for (let i = 0; i < spray.count; i++) {
            spray.getMatrixAt(i, matrix);
            spray.localToWorld(point.setFromMatrixPosition(matrix));
            if (point.y < 1.7 && Math.hypot(point.x - x, point.z - z) < .75) nearby++;
          }
          assert.ok(nearby > 5);
        }
      }
    }
  }
});

test('a shared pin leaves the players tappable while staying near their furniture', () => {
  const anchor = [110, 389];
  const actors = [{x:110, y:376, w:44,h:60}, {x:158, y:376, w:44,h:60}];
  assert.deepEqual(placeAreaMarker(anchor, [], 390, 844), anchor);
  const [mx,my] = placeAreaMarker(anchor, actors, 390, 844);
  assert.ok(Math.hypot(mx - anchor[0], my - anchor[1]) < 64);
  assert.ok(actors.every(a => Math.abs(mx-a.x) >= 44 || Math.abs(my-14-a.y) >= 52));
});

test('each area lists its activities once and keeps the correct physical destination', async (t) => {
  globalThis.location = new URL('http://localhost/');
  t.after(() => {
    delete globalThis.location;
  });
  const { activityAreas, optionsFor, profiles, zones } = await import('../game/session.js');
  const builders = { home: buildHome, park: buildPark, school: buildWork, town: buildTown };
  // The garden is shared care, never an activity that replaces a running timer.
  assert.ok(zones.garden);
  assert.equal(zones.school, 'Chỗ làm');
  assert.equal(zones.town, 'Ra ngoài');
  const destinations = Object.keys(zones)
    .filter((zone) => zone !== 'garden')
    .flatMap((zone) => {
      const {spots} = builders[zone]();
      return activityAreas(zone, spots).map(area => ({zone, area, spots}));
    });

  for (const vertical of [false, true]) {
    assert.ok(!buildPark(vertical).spots.some(s => s.id === 'pond'));
    assert.equal(parkSpotAt(-4, 0, vertical), null);
    const {spots} = buildHome(vertical);
    const areas = activityAreas('home', spots);
    assert.deepEqual(areas.map(a => a.id), ['bed','bath','kitchen','books','sofa','desk']);
    assert.deepEqual(areas.filter(a => a.grouped).map(a => a.id), ['kitchen','desk']);
  }

  for (const profile of profiles) {
    const gaming = optionsFor('home', 'sofa', profile).filter(a => a.id === 'home_gaming');
    assert.deepEqual(gaming.map(a => [a.title, a.spot, a.action]), [['Chơi game', 'sofa', 'play']]);
    assert.deepEqual(optionsFor('home','kitchen',profile).map(a => [a.id, a.spot]),
      [['home_cooking','kitchen'], ['home_eating','dining'], ['home_chores','kitchen']]);
    const desks = [['home_desk_work','desk']];
    if (profile === 'tbv') desks.push(['home_welding','workshop']);
    assert.deepEqual(optionsFor('home','desk',profile).map(a => [a.id, a.spot]), desks);
    assert.deepEqual(optionsFor('home', 'bath', profile).map(a => a.id), ['home_morning', 'home_showering', 'home_laundry']);
    assert.equal(optionsFor('town', 'study', profile)[0].id, 'out_going_to_school');
    assert.deepEqual(optionsFor('town', 'car', profile).map(a => a.id), ['travel_driving_long']);
    assert.deepEqual(optionsFor('park', 'pond', profile), []);
    assert.ok(!optionsFor('school', null, profile).some(a => a.id === 'out_going_to_school'));
    const activities = [];
    for (const { zone, area, spots } of destinations) {
      const options = optionsFor(zone, area.id, profile);
      assert.ok(options.length, `${profile} has no activity at ${area.id}`);
      for (const item of options) {
        assert.equal(item.zone, zone);
        assert.equal(item.area, area.id);
        assert.ok(spots.some(s => s.id === item.spot));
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
  const {PocketDB} = await import('../js/db.js');
  const {FocusState} = await import('../js/state.js');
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
  const removed = {id: 'a'.repeat(32), owner: 'ppa', at: 108, activity: 'out_lake', version: 3};
  values.set('test:'+removed.id, JSON.stringify(removed));
  const restored = journal(config);
  assert.equal(restored.pending('ppa').length,2);
  await Promise.all([restored.flush(), restored.flush()]);
  assert.deepEqual(sent.map(r=>r.outcome), ['superseded','superseded','superseded']);
  assert.equal(sent.at(-1).activity, removed.activity);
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

test('portrait seats face the viewer and stay side by side in each room', () => {
  for (const build of [buildHome, buildWork, buildPark, buildTown]) {
    const normal = build().spots;
    const portrait = build(true).spots;
    assert.deepEqual(portrait.map(s => s.id), normal.map(s => s.id));
    for (const spot of portrait) {
      if (spot.id === 'car' || spot.id === 'track') continue;
      const [a, b] = spot.seats;
      if (spot.id === 'workshop') assert.deepEqual(a, b);
      else assert.ok(a[1] - b[1] > 1, spot.id + ' should have two seats from left to right');
      for (const [x,z,yaw] of spot.seats) {
        assert.ok(Math.sin(yaw) > .75, spot.id + ' should face the portrait camera');
        assert.ok(Math.abs(x) < 9 && Math.abs(z) < 5, spot.id + ' is outside the room');
        if (build === buildPark) assert.equal(parkSpotAt(x, z, true), spot.id);
      }
    }
  }
});

for (const portrait of [false, true]) test('desk lights follow screens in ' + (portrait ? 'portrait' : 'landscape'), () => {
  const home = buildHome(portrait);
  const desks = home.spots.find(s => s.id === 'desk').seats;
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
    for (const [i, state] of [ppa, tbv].entries()) {
      if (state !== work) continue;
      const [x,z,yaw] = desks[i];
      const expected = new Vector3(x + .777 * Math.sin(yaw), 1.264, z + .777 * Math.cos(yaw));
      assert.ok(lights.some(lamp => lamp.position.distanceTo(expected) < .01));
    }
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

test('shower keeps both hands moving at the hairline and restores the entire everyday outfit on exit', () => {
  for (const id of ['PPA', 'TBV']) {
    const {root, pose} = createCharacter(id);
    const visibleMeshes = () => {
      const ids = [];
      root.traverseVisible(node => { if (node.isMesh) ids.push(node.id); });
      return ids;
    };
    const everyday = visibleMeshes();
    const wrap = root.getObjectByName('bathTowel');
    const foam = root.getObjectByName('shampooFoam');
    const hands = ['leftHand', 'rightHand'].map(name => root.getObjectByName(name));
    assert.ok(!wrap.visible && !foam.visible);
    pose(id === 'TBV' ? 'weld' : 'read', 1);
    pose('shower', 0);
    const start = hands.map(hand => hand.position.clone());
    const lather = foam.scale.y;
    for (let n = 1; n <= 40; n++) {
      pose('shower', n * .1, true, 0, n > 20);
      assert.ok(wrap.visible && foam.visible);
      for (const [index, hand] of hands.entries()) {
        const contact = foam.parent.worldToLocal(hand.getWorldPosition(new Vector3()));
        assert.ok(contact.y > .23 && contact.y < .38);
        assert.ok(contact.x * (index ? 1 : -1) > .29);
        assert.ok(contact.length() > .45 && contact.length() < .61);
        if (n === 4) assert.ok(hand.position.distanceTo(start[index]) > .035);
      }
    }
    assert.notEqual(foam.scale.y, lather);
    pose('idle', 0);
    assert.deepEqual(visibleMeshes(), everyday);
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
