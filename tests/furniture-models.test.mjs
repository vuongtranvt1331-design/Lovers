import assert from 'node:assert/strict';
import test from 'node:test';
import { OrthographicCamera, Vector3 } from 'three';
import { buildHome } from '../game/home.js';
import { buildWork } from '../game/places.js';

const rooms = {
  home: {
    ids: ['fridge','kitchen','bed','sofa','plant'],
    swatches: ['chairLeft','chairRight'],
    build: (portrait, models) => buildHome(portrait, {}, models),
    actions: [['bed','sleep'],['kitchen','cook'],['sofa','relax'],['books','read']]
  },
  school: {
    ids: ['board','desks','meeting'],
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

function checkChairs({root,spots,furnitureSpots}, left, right) {
  const seats = spots.find(spot => spot.id === 'books').seats;
  for (const [i,id] of rooms.home.swatches.entries()) {
    const [x,z] = seats[i];
    const {at} = furnitureSpots.find(marker => marker.id === id);
    assert.deepEqual([at[0],at[2]], [x,z]);
    const chair = root.getObjectByName(id);
    const [base,cushion] = i ? right : left;
    assert.deepEqual(chair.children.map(mesh => mesh.material.color.getHex()),
      [base,base,cushion,base,base], id);
  }
}

const peach = [0xe07e69,0xffad97], honey = [0xe69a3c,0xffca69], mint = [0x59b79a,0xa1e6c5];
for (const [zone,{ids,swatches=[],build,actions}] of Object.entries(rooms)) {
  for (const portrait of [false,true]) {
    test(`${zone} furniture preserves markers and seats in ${portrait ? 'portrait' : 'landscape'}`, async () => {
      const original = build(portrait);
      checkAnchors(original.furnitureSpots,[...ids,...swatches],portrait);
      if (zone === 'home') checkChairs(original,peach,honey);
      for (const style of [1,2]) {
        const used = new Set();
        const models = zone === 'home' ? {chairLeft:style,chairRight:3-style} : {};
        for (const id of ids) {
          const {default: model} = await import(`../assets/furniture/${id}-${style}.js`);
          models[id] = (...args) => { used.add(id); return model(...args); };
        }
        const room = build(portrait,models);
        assert.deepEqual(used, new Set(ids));
        assert.deepEqual(room.spots, original.spots);
        assert.deepEqual(room.furnitureSpots, original.furnitureSpots);
        for (const [spot,action] of actions) {
          const actor = { zone,spot,action };
          room.update(1.5,{ppa:actor,tbv:actor});
        }
        if (zone === 'home') {
          checkTextiles(room);
          checkChairs(room,style === 1 ? honey : mint,style === 1 ? mint : peach);
        }
      }
    });
  }
}
