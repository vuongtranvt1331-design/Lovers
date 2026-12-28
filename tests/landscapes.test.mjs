import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCamp } from '../game/campsite.js';
import { buildPark } from '../game/park.js';
import { buildTown, buildWork } from '../game/places.js';

test('garden changes are reversible through nine previews, with no new geometry', () => {
  const garden = buildCamp();
  const additions = ['Meadow','Picket fence','Butterflies','Lotus pond','Swing seat','Festoon lights','Cherry grove','Blossom arch'];
  const count = garden.root.children.length;
  for (const stage of [1,2,3,4,5,6,7,8,9,5,1,9]) {
    garden.setStage(stage);
    garden.update(stage);
    additions.forEach((name,i)=>{
      const node = garden.root.getObjectByName(name);
      assert.equal(node.visible,stage>=i+2,name);
      assert.ok(node.userData.dynamic);
    });
    assert.equal(count,garden.root.children.length);
  }
  garden.setNight(true);
  garden.update(10);
  assert.equal(garden.root.getObjectByName('Butterflies').visible,false);
  assert.equal(garden.root.getObjectByName('Fireflies').visible,true);
  garden.setStage(2);
  garden.update(11);
  assert.equal(garden.root.getObjectByName('Fireflies').visible,false);
});

test('park, workplace and street details animate and return to idle in both layouts', () => {
  for(const portrait of [false,true]) {
    const town=buildTown(portrait), school=buildWork(portrait), park=buildPark(portrait);
    const wet=town.root.getObjectByName('Wet pavement');
    // Animated visitors are managed outside the scenery by createVisitors.
    for (const place of [town, park]) assert.equal(place.root.getObjectByName('Pedestrian'), undefined);
    const bird=park.root.getObjectByName('Sparrow');
    const page=school.root.getObjectByName('Copier paper');
    town.update(1,{}, {rain:1,night:true});
    assert.ok(wet.visible);
    const nightOpacity=wet.material.opacity;
    town.update(2,{}, {rain:1});
    assert.ok(wet.visible && wet.material.opacity < nightOpacity);
    town.update(4,{}, {rain:0});
    assert.equal(wet.visible,false);
    school.update(2,{ppa:{spot:'desks'}});
    const length=page.scale.z;
    school.update(2,{});
    assert.ok(page.scale.z<length);
    park.update(1.9,{tbv:{spot:'track'}});
    assert.ok(bird.position.y>1);
    park.update(1.9,{});
    assert.ok(bird.position.y<.25);
  }
});
