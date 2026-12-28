import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Object3D } from 'three';
import { createVisitors } from '../game/visitors.js';
import { onPath, parkWalkZ } from '../game/park.js';

function setup(random, cached = true) {
  const scene = new Group();
  const guests = createVisitors(scene, () => new Object3D(), cached, random);
  const visible = () => scene.children.filter(node => node.visible);
  return {scene, guests, visible};
}

test('only town and park prepare visitors, once, outside the scenery cache', () => {
  const {scene, guests, visible} = setup(() => .5);
  for (const zone of ['home', 'school', 'garden']) {
    guests.open(zone);
    guests.frame(0);
    guests.frame(12);
    assert.equal(scene.children.length, 0);
  }
  guests.open('town');
  for (const t of [0, .3, .8, 2]) guests.frame(t);
  assert.equal(visible().length, 0);
  const pair = [...scene.children];
  assert.deepEqual(pair.map(node => node.name), ['nobita', 'doraemon']);
  for (const root of pair) root.traverse(part => {
    assert.equal(part.layers.mask, 2);
    assert.equal(part.castShadow, false);
  });
  guests.frame(12);
  assert.equal(visible().length, 2);
  const x = pair[0].position.x;
  guests.open('town');
  guests.frame(12, true);
  assert.equal(pair[0].position.x, x);
  guests.open('park');
  assert.equal(visible().length, 0);
  guests.frame(12);
  guests.frame(24);
  assert.equal(visible().length, 2);
  assert.equal(scene.children.length, 2);
  for (const [i, node] of pair.entries()) assert.equal(scene.children[i], node);
  guests.open('home');
  guests.frame(90);
  assert.equal(visible().length, 0);
});

test('random lead and direction, distance-based walking, cooldown and repeat', () => {
  const values = [0, .9, .1, .5, 0, .1, .9, .5];
  const {scene, guests, visible} = setup(() => values.shift(), false);
  guests.open('town');
  for (const t of [0,.4,.9,4]) guests.frame(t);
  const [boy, cat] = scene.children;
  assert.ok(boy.position.x > cat.position.x);
  const x = boy.position.x;
  const head = boy.getObjectByName('Nobita_Head');
  const orientation = head.quaternion.clone();
  guests.frame(4.25);
  assert.ok(boy.position.x > x);
  assert.ok(orientation.angleTo(head.quaternion) > .01);
  for (const node of visible()) {
    assert.ok(node.position.z > 1 && node.position.z < 1.5);
    assert.equal(node.layers.mask, 1);
  }
  guests.frame(22);
  guests.frame(49);
  assert.equal(visible().length, 0);
  guests.frame(55);
  assert.equal(visible().length, 2);
  assert.ok(cat.position.x < boy.position.x);
  const from = cat.position.x;
  guests.frame(56);
  assert.ok(cat.position.x < from);
  assert.equal(values.length, 0);
});

test('the paired crossing follows the park pavers clear of the running lanes', () => {
  const {guests, visible} = setup(() => .1);
  guests.open('park');
  let together = 0;
  for (let tick = 0; tick < 280; tick++) {
    guests.frame(tick / 10, true);
    const walkers = visible();
    for (const node of walkers) {
      const {x, z} = node.position;
      assert.ok(Math.abs(z - parkWalkZ(x)) < .06);
      assert.equal(onPath(x, z), false);
      assert.ok(Number.isFinite(node.rotation.y));
    }
    if (walkers.length === 2) {
      together++;
      assert.ok(walkers[0].position.distanceTo(walkers[1].position) > 1.25);
    }
  }
  assert.ok(together > 150);
  assert.equal(visible().length, 0);
});
