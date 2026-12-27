import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHome } from '../game/home.js';
import { furnitureCatalog, normaliseChoices, readDesign, unlockAt } from '../game/furniture.js';

test('cached rooms keep the old rug, recolor sofa and bed in place and have no gift or photo layers', () => {
  for (const portrait of [false,true]) {
    const {root, spots, setDecor} = buildHome(portrait);
    const seats = structuredClone(spots);
    const fabrics = [];
    root.traverse(node => {
      if (node.userData.textile) fabrics.push(node);
      assert.ok(!node.name.startsWith('gift-') && node.name !== 'memoryPrint');
    });
    assert.deepEqual(new Set(fabrics.map(n => n.userData.textile)),new Set(['bed','sofa','rug']));
    assert.ok(fabrics.every(n => n.userData.dynamic));
    const colors = () => fabrics.map(n => n.material.color.getHex());
    const neutral = colors();
    setDecor({sofa:1, bed:2, rug:3});
    assert.ok(colors().every((v,i) => v !== neutral[i]));
    setDecor({sofa:0, bed:0});
    assert.ok(colors().every((v,i) => fabrics[i].userData.textile === 'rug' ? v === 0x446e9f : v === neutral[i]));
    setDecor({rug:0});
    assert.deepEqual(colors(),neutral);
    assert.deepEqual(spots,seats);
  }
});

test('chairs share one selection and migrate the old mirrored color indices', () => {
  assert.deepEqual(normaliseChoices({chairLeft:1,chairRight:2}),{chairs:1});
  assert.deepEqual(normaliseChoices({chairRight:1}),{});
  assert.deepEqual(normaliseChoices({chairRight:2}),{chairs:2});
  assert.deepEqual(normaliseChoices({chairs:1,officePlant:2,plant:1,colors:{},fridge:9}),{chairs:1,officePlant:2,plant:1});
});

test('old palette is per profile, existing furniture and colors stay accessible after switching', () => {
  const legacy = {level:2, fabrics:{ppa:{bed:3,sofa:1,rug:2}, tbv:{bed:1,sofa:0,rug:1}}};
  const a = readDesign({meeting:2,chairLeft:1,chairRight:2}, legacy,'ppa');
  assert.deepEqual(a.colors,legacy.fabrics.ppa);
  assert.ok(['meeting-2','chairs-2','bed-color-3'].every(id=>a.owned.has(id)));
  const b = readDesign({colors:{sofa:2},owned:[...a.owned]},legacy,'ppa');
  assert.deepEqual(b.colors,{sofa:2,bed:3,rug:2});
  assert.ok(b.owned.has('meeting-2'));
  assert.deepEqual(readDesign({},legacy,'tbv').colors,legacy.fabrics.tbv);
  assert.deepEqual(readDesign({}, {sofa:2,rug:3,bed:'bad'},'tbv').colors,{sofa:2,rug:3,bed:0});
});

test('every bonsai level adds a design, and both room plant sets are free at level one', () => {
  const levels = id => [0,1,2].map(i => unlockAt(id,i));
  const all = Object.keys(furnitureCatalog).flatMap(levels);
  assert.deepEqual([...new Set(all)].sort(),[1,2,3,4,5,6,7,8,9]);
  for (const id of ['plant','officePlant']) assert.deepEqual(levels(id), [1,1,1]);
  for (const id of ['bed','sofa']) assert.deepEqual([0,1,2,3].map(i=>unlockAt(id,i,true)),[1,1,3,6]);
  assert.equal(unlockAt('rug',1,true),undefined);
});
