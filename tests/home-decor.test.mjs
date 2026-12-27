import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHome } from '../game/home.js';

test('cached rooms change textiles and gift without altering seats or allocating new furniture', () => {
  for (const portrait of [false, true]) {
    const {root, spots, setDecor} = buildHome(portrait);
    const seats = structuredClone(spots);
    const fabrics = [], gifts = [];
    root.traverse(node => {
      if (node.userData.textile) fabrics.push(node);
      if (node.name.startsWith('gift-')) gifts.push(node);
    });
    assert.deepEqual(new Set(fabrics.map(n => n.userData.textile)),new Set(['bed','sofa','rug']));
    assert.ok(fabrics.every(n => n.userData.dynamic));
    const colors = () => fabrics.map(n => n.material.color.getHex());
    const neutral = colors();
    for (const gift of ['letter','breakfast','coffee','flowers']) {
      setDecor({gift, sofa:1, bed:2, rug:3});
      assert.deepEqual(gifts.filter(g => g.visible).map(g => g.name), ['gift-' + gift]);
      assert.ok(colors().every((v,i) => v !== neutral[i]));
    }
    setDecor({gift:'', sofa:0, rug:0, bed:0});
    assert.deepEqual(colors(),neutral);
    assert.ok(gifts.every(g => !g.visible));
    assert.deepEqual(spots,seats);
  }
});

test('photo frame ignores remote URLs and late images, and releases the old texture', (t) => {
  const images = [];
  const before = globalThis.Image;
  globalThis.Image = class {
    constructor(){ images.push(this); this.naturalWidth = 300; this.naturalHeight = 600; }
  };
  t.after(() => { if(before) globalThis.Image = before; else delete globalThis.Image; });
  const home = buildHome(true,{photo:'https://example.com/snapshot.jpg'});
  const photo = home.root.getObjectByName('memoryPrint');
  assert.equal(images.length,0);
  assert.equal(photo.visible,false);
  home.setDecor({photo:'data:image/jpeg;base64,AA=='});
  home.setDecor({photo:'data:image/png;base64,AQ=='});
  images[0].onload();
  assert.equal(photo.visible,false);
  images[1].onload();
  assert.equal(photo.visible,true);
  const map = photo.material.map;
  assert.equal(map.image,images[1]);
  assert.equal(map.repeat.y,.375);
  let released = false;
  map.addEventListener('dispose',()=>{ released = true; });
  home.setDecor({photo:''});
  assert.equal(photo.visible,false);
  assert.ok(released);
});
