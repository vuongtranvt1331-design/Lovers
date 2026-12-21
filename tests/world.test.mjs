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
