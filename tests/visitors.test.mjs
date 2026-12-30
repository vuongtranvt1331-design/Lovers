import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Object3D, Vector3 } from 'three';
import { createGuest } from '../game/guests/index.js';
import { createVisitors } from '../game/visitors.js';
import { onPath, parkWalkZ } from '../game/park.js';

function setup(random, cached = true) {
  const scene = new Group();
  const guests = createVisitors(scene, () => new Object3D(), cached, random);
  const visible = () => scene.children.filter(node => node.visible);
  return {scene, guests, visible};
}

test('only town and park prepare visitors, once, outside the scenery cache', () => {
  const {scene, guests, visible} = setup(() => .31);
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
  // First the boy leads, then Jerry runs ahead, then the cat in a hat leads.
  const values = [0, .31, .1, .5, .9, 0, .48, .5, .1, 0, .31, .9, .5, .1];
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
  assert.equal(scene.children.length, 0);
  guests.frame(49);
  assert.equal(visible().length, 0);
  guests.frame(55);
  assert.deepEqual(visible().map(n=>n.name), ['jerry','tom']);
  const [jerry, tom] = visible();
  assert.ok(jerry.position.x < tom.position.x);
  const lead = jerry.position.x;
  guests.frame(56);
  assert.ok(jerry.position.x < lead);
  guests.frame(63);
  assert.equal(scene.children.length, 0);
  guests.frame(96);
  assert.equal(visible()[0],boy);
  assert.equal(visible()[1],cat);
  assert.ok(cat.position.x < boy.position.x);
  const from = cat.position.x;
  guests.frame(97);
  assert.ok(cat.position.x < from);
  assert.equal(values.length, 0);
});

test('the paired crossing follows the park pavers clear of the running lanes', () => {
  const {guests, visible} = setup(() => .31);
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

const groups = [['totoro'], ['baymax'], ['nobita','doraemon'], ['minion','minion','minion'], ['jerry','tom'],
  ['santa'], ['pikachu'], ['elsa','anna']];
test('all visitor groups alternate without repeats, keep within the geometry budget and detach', () => {
  for (const [i, ids] of groups.entries()) {
    const {scene, guests, visible} = setup(() => (i+.5)/groups.length);
    guests.open('park');
    guests.frame(0);
    guests.frame(10);
    assert.deepEqual(visible().map(n => n.name), ids);
    let triangles = 0, meshes = 0;
    const buffers = visible().map(root => {
      const geometries = [];
      root.traverse(({geometry:g}) => {
        if (!g) return;
        assert.ok(g.attributes.normal.normalized && g.attributes.color.normalized);
        triangles += g.index.count/3;
        meshes++;
        geometries.push(g);
      });
      return geometries;
    });
    assert.ok(triangles > 0 && triangles < 9000 && meshes <= 24, ids.join(','));
    if (ids.length === 3) {
      for (const [k,g] of buffers[0].entries()) {
        assert.equal(buffers[1][k],g);
        assert.equal(buffers[2][k],g);
      }
      const shoes = visible().map(root=>root.getObjectByName('Minion_LShoe'));
      assert.equal(new Set(shoes).size, 3);
      assert.notEqual(shoes[0].position.z,shoes[1].position.z);
    }
    guests.frame(35);
    assert.equal(scene.children.length,0);
    guests.frame(35 + 28 + (i+.5)/groups.length*30 + 6);
    assert.ok(visible().length);
    assert.notDeepEqual(visible().map(n => n.name), ids);
    guests.open('garden');
    assert.equal(scene.children.length,0);
  }
});

test('Santa waves while walking and repeats his four-stride cycle without a pose jump', () => {
  const {root,walk} = createGuest('santa');
  const joint = key => root.getObjectByName('Santa_' + key);
  const capture = () => {
    root.updateMatrixWorld(true);
    return ['Wave','Pom','Sack','Head','LBoot','RBoot'].map(key=>joint(key).matrixWorld.clone());
  };
  const start = capture();
  walk(2);
  assert.ok(joint('Wave').rotation.z > 2);
  walk(4);
  for (const [i,m] of capture().entries()) {
    assert.ok(m.elements.every((x,j)=>Math.abs(x - start[i].elements[j]) < 1e-6));
  }
  for (const direction of [-1,1]) {
    const values=[.5,.68,.55,direction < 0 ? .1 : .8];
    const {guests,visible}=setup(()=>values.shift());
    guests.open('town');
    guests.frame(0);
    guests.frame(10);
    const [santa]=visible();
    assert.equal(santa.name,'santa');
    assert.equal(Math.sign(santa.scale.x),-direction);
    const scale = santa.scale.x;
    guests.frame(10,true);
    assert.equal(santa.scale.x,scale);
  }
});

test('new visitors have seamless secondary movement on ears, tail, braids and cape', () => {
  for(const [id,joints] of [['pikachu',['LEar','REar','Bolt']],['anna',['Train','Hem','BraidL','BraidR']],
    ['elsa',['Train','Hem','BraidL']]]) {
    const {root,walk}=createGuest(id);
    for(const name of joints) {
      const joint=root.getObjectByName(name);
      walk(0);
      const start=joint.quaternion.clone();
      walk(.196);
      assert.ok(joint.quaternion.angleTo(start)>.001,id+' '+name);
      walk(4);
      assert.ok(joint.quaternion.angleTo(start)<1e-6);
    }
  }
});

test('all town encounters use the shop pavement, leaving the opposite sidewalk empty', () => {
  const seen = new Set();
  for (let index=0;index<8;index++) {
    const {guests,visible} = setup(() => (index+.5)/8);
    guests.open('town');
    for (let t=0;t<32;t+=.5) {
      guests.frame(t,t%1===0);
      for (const root of visible()) {
        seen.add(root.name);
        assert.ok(root.position.z>1 && root.position.z<1.5);
      }
    }
  }
  assert.equal(seen.size,11);
});

test('every visitor alternates two articulated feet through both stride and lift', () => {
  const rigs = {
    pikachu:['LPaw','RPaw'], anna:['LBoot','RBoot'], elsa:['LBoot','RBoot'],
    santa:['Santa_LBoot','Santa_RBoot'],
    nobita:['Nobita_LShoe','Nobita_RShoe'], doraemon:['Dora_ShoeL','Dora_ShoeR'],
    baymax:['Baymax_LFoot','Baymax_RFoot'], totoro:['totoro-foot-0','totoro-foot-1'],
    minion:['Minion_LShoe','Minion_RShoe'], tom:['FootL','FootR'], jerry:['FootL','FootR']
  };
  for (const [id,bones] of Object.entries(rigs)) {
    const {root,walk} = createGuest(id);
    const feet = bones.map(name=>root.getObjectByName(name));
    const samples = [[],[]];
    for (let i=0; i<=120; i++) {
      walk(i/60);
      feet.forEach((foot,k)=>samples[k].push(foot.getWorldPosition(new Vector3())));
    }
    for (const [k,points] of samples.entries()) {
      const ys=points.map(p=>p.y), zs=points.map(p=>p.z);
      assert.ok(Math.max(...ys)-Math.min(...ys) > .025, id+' lift');
      assert.ok(Math.max(...zs)-Math.min(...zs) > .14, id+' stride');
      assert.ok(points.some((p,i)=>p.z > samples[1-k][i].z + .07), id+' alternate');
    }
  }
});
