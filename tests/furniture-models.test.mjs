import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, OrthographicCamera, Vector3 } from 'three';
import { buildHome } from '../game/home.js';
import { buildWork } from '../game/places.js';

const rooms = {
  home: {
    ids: ['fridge','kitchen','bed','sofa','plant'],
    swatches: ['chairs'],
    build: (portrait, models) => buildHome(portrait, {}, models),
    actions: [['bed','sleep'],['kitchen','cook'],['sofa','relax'],['books','read']]
  },
  school: {
    ids: ['board','desks','meeting','officePlant'],
    build: buildWork,
    actions: [['classroom','teach'],['desks','type'],['meeting','meeting']]
  }
};

function checkAnchors(spots, ids, portrait) {
  const camera = new OrthographicCamera(-11,11,11,-11,.1,95);
  camera.position.set(...(portrait ? [18,21,1] : [2.55,16.7,19]));
  camera.lookAt(0,0,0);
  camera.updateMatrixWorld();
  assert.deepEqual(spots.map(s => s.id).sort(), [...ids].sort());
  for (const {id,at} of spots) {
    assert.equal(at.length, 3);
    assert.ok(at.every(Number.isFinite), id);
    const point = new Vector3(...at).project(camera);
    assert.ok(point.toArray().every(n => Math.abs(n) <= 1), id);
  }
}

function checkTextiles({root,setDecor}) {
  const fabric = new Map();
  const categories = new Set();
  root.traverse(node => {
    if (!node.userData.textile) return;
    categories.add(node.userData.textile);
    fabric.set(node.material, node.material.color.getHex());
  });
  assert.deepEqual(categories, new Set(['sofa','bed','rug']));
  setDecor({sofa:1, bed:2, rug:3});
  for (const [material,original] of fabric) assert.notEqual(material.color.getHex(), original);
}

function checkChairs({root,spots,furnitureSpots}, [base,cushion]) {
  const seats = spots.find(spot => spot.id === 'books').seats;
  const {at} = furnitureSpots.find(marker => marker.id === 'chairs');
  for (const i of [0,1]) assert.ok(Math.abs(at[i*2] - (seats[0][i]+seats[1][i])/2) < 1e-6);
  for (const id of ['chairLeft','chairRight']) {
    const chair = root.getObjectByName(id);
    assert.deepEqual(chair.children.map(mesh => mesh.material.color.getHex()),
      [base,base,cushion,base,base], id);
  }
}

function checkDoubleBed({root, spots}, portrait) {
  // In portrait the bedroom itself also has the name 'bed'.
  const beds = root.getObjectsByProperty('name', 'bed')
    .filter(group => group.children.some(mesh => mesh.userData.textile === 'bed'));
  assert.equal(beds.length, 1);
  const [bed] = beds;
  const widthAxis = portrait ? 'z' : 'x';
  const frame = new Box3().setFromObject(bed).getSize(new Vector3());
  assert.ok(Math.abs(frame[widthAxis] - 3) < .02, 'Keep the double bed within the original footprint');
  const parts = bed.children.map(mesh => {
    const bounds = new Box3().setFromObject(mesh);
    return {mesh, width:bounds.getSize(new Vector3())[widthAxis], top:bounds.max.y};
  });
  assert.equal(parts.filter(p => p.width > 2.9 && p.top > .82).length, 1, 'One headboard');
  assert.equal(parts.filter(p => p.width > 2.9 && Math.abs(p.top - .48) < .01).length, 1, 'One mattress');
  const covers = parts.filter(p => p.mesh.userData.textile === 'bed');
  assert.deepEqual(covers.map(p => p.mesh.userData.fabric).sort(), [0,1]);
  assert.ok(covers.every(p => p.width > 2.9 && p.top > .55 && p.top < .59), 'Continuous duvet and fold');
  const pillows = parts.filter(p => p.width > 1 && p.width < 1.2 && p.top > .6);
  assert.equal(pillows.length, 2);
  const {seats} = spots.find(spot => spot.id === 'bed');
  for (const [i, [x,z,yaw]] of seats.entries()) {
    const seat = bed.worldToLocal(new Vector3(x,0,z));
    assert.ok(Math.abs(seat.x - (i ? .6 : -.6)) < 1e-6 && Math.abs(seat.z) < 1e-6);
    assert.equal(yaw, portrait ? Math.PI / 2 : 0);
    assert.ok(pillows.some(({mesh}) => Math.abs(mesh.position.x - seat.x) < 1e-6 &&
      Math.abs(mesh.position.z + .66) < .05), 'A pillow aligned to each sleeper');
  }
}

const peach = [0xe07e69,0xffad97], honey = [0xe69a3c,0xffca69], mint = [0x59b79a,0xa1e6c5];
for (const [zone,{ids,swatches=[],build,actions}] of Object.entries(rooms)) {
  for (const portrait of [false,true]) {
    test(`${zone} furniture preserves markers and seats in ${portrait ? 'portrait' : 'landscape'}`, async () => {
      const original = build(portrait);
      checkAnchors(original.furnitureSpots,[...ids,...swatches],portrait);
      if (zone === 'home') {
        checkChairs(original,peach);
        checkDoubleBed(original,portrait);
      }
      for (const style of [1,2]) {
        const used = new Set();
        const models = zone === 'home' ? {chairs:style} : {};
        for (const id of ids) {
          const asset = id === 'officePlant' ? 'plant' : id;
          const {default: model} = await import(`../assets/furniture/${asset}-${style}.js`);
          models[id] = (...args) => { used.add(id); return model(...args); };
        }
        const room = build(portrait,models);
        assert.deepEqual(used, new Set(ids));
        assert.deepEqual(room.spots, original.spots);
        assert.deepEqual(room.furnitureSpots, original.furnitureSpots);
        // The projection desk/table variants have no decorative tabletop
        // plants. Every other pot, including the washer's, uses the selection.
        const pots = room.root.getObjectsByProperty('name','plant');
        assert.equal(pots.length, zone === 'home' ? 7 : style === 1 ? 15 : 12);
        assert.ok(pots.every(pot => pot.children[0].geometry === pots[0].children[0].geometry));
        if (zone === 'home') assert.ok(pots.some(pot => pot.parent.name === 'washer' && pot.userData.dynamic));
        for (const [spot,action] of actions) {
          const actor = { zone,spot,action };
          room.update(1.5,{ppa:actor,tbv:actor});
        }
        if (zone === 'home') {
          checkDoubleBed(room,portrait);
          checkTextiles(room);
          checkChairs(room,style === 1 ? honey : mint);
        }
      }
    });
  }
}
