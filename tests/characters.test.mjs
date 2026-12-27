import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCharacter } from '../game/characters.js';
import { createCofi } from '../game/cofi.js';
import { Color, Mesh, Raycaster, Vector3 } from 'three';

test('both sofa poses keep a two-handed grip through each sip, glance and kiss', () => {
  for (const name of ['PPA','TBV']) {
    const {root, pose} = createCharacter(name);
    const mug = root.getObjectByName('teaMug');
    for (let i = 0; i < 120; i++) {
      const t = i * .1;
      const kiss = t > 9.2 && t < 11.6 ? Math.sin(Math.PI * (t-9.2)/2.4)**2 : 0;
      pose('relax', t, true, .18, true, kiss, {sofa:true, pet:.33, greeting:.25});
      assert.ok(mug.visible);
      for (const side of ['left','right']) {
        const hand = root.getObjectByName(side+'Hand');
        const ankle = root.getObjectByName(side+'Foot');
        const distance = hand.position.distanceTo(mug.position);
        assert.ok(distance > .12 && distance < .18);
        assert.ok(ankle.getWorldPosition(new Vector3()).z > .36);
      }
    }
    const torso = root.getObjectByName('face').parent;
    assert.ok(torso.scale.x > 1);
    pose('sleep', 1);
    assert.deepEqual(torso.scale.toArray(),[1,1,1]);
    assert.ok(!mug.visible && root.getObjectByName('pajamas').visible);
    pose('cook', 1);
    assert.ok(root.getObjectByName('apron').visible);
    pose('teach', 1);
    assert.ok(!root.getObjectByName('apron').visible && root.getObjectByName('teacherBadge').visible);
    pose('walk', 1, false, 0, true, 0, {cold:true});
    assert.ok(root.getObjectByName('scarf').visible);
    pose('shower', 1);
    assert.ok(!root.getObjectByName('scarf').visible && !root.getObjectByName('pajamas').visible);
  }
});

test('Cofi naps only once in the sofa basket, nuzzles and returns to roaming', () => {
  const catBed = new Vector3(-1.95,.222,2.19);
  const {cofi, update} = createCofi(false, {sofa:{catBed, yaw:0, entryIdx:4}});
  const sofa = {zone:'home',spot:'sofa', action:'relax'};
  const players = {ppa:{...sofa}, tbv:{...sofa}};
  update(0, players);
  const nap = cofi.getObjectByName('Cofi nap');
  const face = cofi.getObjectByName('Cofi nuzzle');
  const y = face.position.y;
  assert.ok(nap.visible && cofi.position.equals(catBed));
  cofi.userData.pet();
  update(.1,players);
  assert.ok(face.position.y > y);
  players.ppa.action = 'cofi';
  update(.2, players);
  assert.ok(!cofi.visible);
  players.ppa.action = 'read';
  update(.3, players);
  assert.ok(cofi.visible && !nap.visible && !cofi.position.equals(catBed));
});

test('Cofi keeps a brown crown, white blaze and asymmetric muzzle in every pose', () => {
  const {cofi}=createCofi();
  const ppa=createCharacter('PPA');
  ppa.pose('cofi',1);
  const lap=ppa.root.getObjectByName('Cofi lap');
  assert.ok(lap.visible);
  for (const part of [cofi.getObjectByName('Cofi face'),cofi.getObjectByName('Cofi nuzzle'),
    lap.getObjectByName('Cofi face')]) {
    const mesh=new Mesh(part.geometry,part.material);
    function sample(x,y,top=false) {
      const ray=top
        ? new Raycaster(new Vector3(x,1,y),new Vector3(0,-1,0))
        : new Raycaster(new Vector3(x,y,1),new Vector3(0,0,-1));
      const hit=ray.intersectObject(mesh,false)[0];
      assert.ok(hit, 'no gap in the coat');
      return new Color().fromBufferAttribute(mesh.geometry.attributes.color,hit.face.a).getHex();
    }
    for(const x of [-.071,.001,.071]) assert.equal(sample(x,.016,true),0x4b3028);
    assert.equal(sample(.001,.08),0xfffcf4);
    assert.equal(sample(-.065,-.052),0x4b3028);
    assert.equal(sample(.065,-.052),0xfffcf4);
    assert.equal(sample(.027,-.124),0x4b3028);
  }
  ppa.pose('relax',1.5);
  assert.equal(lap.visible,false);
});
