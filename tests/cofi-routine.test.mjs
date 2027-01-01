import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHome } from '../game/home.js';
import { createCharacter } from '../game/characters.js';
import { actorSeat } from '../game/layout.js';
import { cofiRoutine } from '../game/cofiRoutine.js';

const home = (spot, action, start = 1) => Object.freeze({ zone:'home', spot, action, start });
const away = Object.freeze({ zone:'school', spot:'desk', action:'type' });
const empty = { ppa:away, tbv:away };
const weather = { local:'2026-12-27T08:00', night:false, temp:24, cloud:20, rain:0 };
const asleep = home('bed','sleep');

function visibleIn(root, part) {
  let visible = false;
  root.traverseVisible(node => { if (node === part) visible = true; });
  return visible;
}

test('Cofi follows Hanoi time and actual conditions, without treating a missing reading as cold', () => {
  assert.equal(cofiRoutine(empty, weather), 'sun');
  assert.equal(cofiRoutine(empty, { ...weather, cloud:90 }), 'roam');
  assert.equal(cofiRoutine(empty, { ...weather, temp:null }), 'roam');
  assert.equal(cofiRoutine(empty, { ...weather, rain:.1 }), 'shelter');
  assert.equal(cofiRoutine(empty, { ...weather, storm:true }), 'shelter');
  assert.equal(cofiRoutine(empty, { ...weather, temp:14.9 }), 'warm');
  assert.equal(cofiRoutine(empty, { ...weather, temp:33 }), 'cool');
  assert.equal(cofiRoutine(empty, { local:'2026-12-27T22:00', night:true }), 'night');
  assert.equal(cofiRoutine(empty, { ...weather, local:'2026-12-27T15:00' }), 'roam');
});

test('Visits alternate between two activities, with play and avoiding the vacuum taking priority', () => {
  const players = { ppa:home('books','read'), tbv:home('kitchen','cook',2) };
  assert.deepEqual([0,1,2].map(turn => cofiRoutine(players,weather,turn)), ['kitchen','study','kitchen']);
  players.ppa = home('dining','eat');
  assert.equal(cofiRoutine(players,weather), 'kitchen');
  players.tbv = home('kitchen','clean');
  assert.equal(cofiRoutine(players,weather), 'avoid');
  players.ppa = home('sofa','cofi');
  assert.equal(cofiRoutine(players,weather), 'play');
  players.tbv = home('sofa','cofi');
  assert.equal(cofiRoutine(players,weather), 'jealous');
  players.ppa = home('sofa','relax');
  assert.equal(cofiRoutine(players,weather), 'play');
});

test('the sofa cuddle lifts both feet and lays TBV across PPA’s lap, with room for both faces', () => {
  const sofa = buildHome().spots.find(s => s.id === 'sofa');
  const pair = ['PPA','TBV'].map(createCharacter);
  const point = (actor, name) => actor.root.getObjectByName(name).getWorldPosition(actor.root.position.clone());
  for (let frame = 0; frame <= 30; frame++) {
    const lean = frame / 30;
    for (const [i,actor] of pair.entries()) {
      const [x,z,yaw] = actorSeat(sofa,'cofi','cofi',i,lean);
      actor.root.position.set(x,0,z);
      actor.root.rotation.y = yaw;
      actor.root.scale.setScalar(1.2);
      actor.pose('cuddle', frame/30, true, yaw, false, 0, {lean,sofa:true});
    }
    assert.ok(point(pair[0],'face').distanceTo(point(pair[1],'face')) > .83, 'clear the glasses while leaning in');
  }
  const [ppa,tbv] = pair;
  const head = point(tbv,'face');
  const towardPpa = point(ppa,'face').sub(head).normalize();
  const forward = joint => joint.getWorldDirection(head.clone());
  assert.ok(forward(tbv.face).dot(towardPpa) > .80, 'look toward PPA, away from the camera');
  assert.ok(forward(tbv.face.parent).dot(towardPpa) > .70, 'turn the chest inward too');
  assert.ok(head.x < ppa.root.position.x && point(tbv,'leftFoot').x > ppa.root.position.x);
  assert.ok(point(ppa,'leftHand').distanceTo(head) < .60);
  for (const foot of ['leftFoot','rightFoot']) {
    assert.ok(point(tbv,foot).y > .8);
    tbv.pose('cofi',1,false,0,false,0,{sofa:true});
    assert.ok(point(tbv,foot).y < .55);
    tbv.pose('cuddle',1,true,0,false,0,{lean:1,sofa:true});
  }
});

for (const portrait of [false, true]) {
  test('only one Cofi appears as either player joins or leaves the sofa, portrait=' + portrait, () => {
    const room = buildHome(portrait);
    const sofa = room.spots.find(s => s.id === 'sofa');
    const actors = ['PPA','TBV'].map(createCharacter);
    const cat = room.cofi, mark = cat.getObjectByName('Cofi huff');
    const play = home('sofa','cofi'), idle = home('sofa','relax');
    let t = 0;
    for (const [ppa,tbv] of [[idle,play],[play,play],[play,idle],[play,play],[idle,idle]]) {
      const both = ppa === play && tbv === play;
      room.update(++t, {ppa,tbv}, weather);
      for (const [i,actor] of actors.entries()) {
        actor.pose(both ? 'cuddle' : [ppa,tbv][i].action, t, true, 0, portrait);
      }
      const visible = actors.filter(a => visibleIn(a.root, a.lapCat)).length;
      assert.equal(Number(cat.visible) + visible, 1);
      assert.equal(visibleIn(cat, mark), both);
      if (both) {
        const side = ([x,z]) => portrait ? -z : x;
        const seats = [0,1].map(i => side(actorSeat(sofa,'cofi','cofi',i)));
        assert.ok(seats[0] < seats[1] && seats[1] < side([cat.position.x,cat.position.z]));
      }
    }
  });

  test('Cofi keeps the same rig from takeoff through sleep and petting in ' +
    (portrait ? 'portrait' : 'landscape'), () => {
    const room = buildHome(portrait);
    const cat = room.cofi;
    const face = cat.getObjectByName('Cofi face');
    const nap = cat.getObjectByName('Cofi nap');
    const [left, right] = room.spots.find(s => s.id === 'bed').seats;
    const side = portrait ? 1 : 0;
    let tick = 0;
    // Starting on the floor, visit the free side, left corner, then the other side.
    // Observe every frame, including the delayed settling after Cofi lands.
    for (const [players, routine, target] of [
      [{ppa:asleep, tbv:away}, 'sleep', right[side]],
      [{ppa:asleep, tbv:asleep}, 'bedside', left[side] + (portrait ? .295 : -.295)],
      [{ppa:away, tbv:asleep}, 'sleep', left[side]]
    ]) {
      let peak = 0;
      function step() {
        room.update(tick++ / 20, players, weather);
        peak = Math.max(peak, cat.position.y);
        assert.ok(visibleIn(cat, face) && !nap.visible, 'Use the original walking rig even while asleep');
      }
      for (let frame = 0; frame < 300; frame++) step();
      assert.equal(cat.userData.routine, routine);
      const landed = cat.position.clone();
      assert.ok(landed.y > .5 && peak > landed.y + .08, 'Jump over the mattress edge and settle on it');
      assert.ok(Math.abs((portrait ? landed.z : landed.x) - target) < .3, 'Avoid the occupied pillow');
      const resting = face.position.y;
      assert.ok(resting < .14, 'Head lowers for sleep');
      cat.userData.pet();
      for (let i = 0; i < 10; i++) step();
      assert.ok(face.position.y > resting + .04, 'Petting lifts the sleeping head');
      for (let i = 0; i < 40; i++) step();
      assert.ok(Math.abs(face.position.y - resting) < .01 && cat.position.distanceTo(landed) < .01,
        'Cofi relaxes again without sliding across the covers');
    }
    // An empty home at night or in cold weather points to the same bed.
    const pillow = cat.position.clone();
    for (const sky of [{...weather, local:'2026-12-27T22:00', night:true}, {...weather, temp:12}]) {
      for (let i = 0; i < 30; i++) {
        room.update(tick++ / 20, empty, sky);
        assert.ok(visibleIn(cat, face) && !nap.visible && face.position.y < .14);
        assert.ok(cat.position.distanceTo(pillow) < .01, 'A change of routine must not wake Cofi on the same bed');
      }
    }
  });

  test('Cofi navigates, sleeps, reacts to a letter and follows live changes in ' +
    (portrait ? 'portrait' : 'landscape'), () => {
    const room = buildHome(portrait);
    const cat = room.cofi, nap = cat.getObjectByName('Cofi nap'), letter = cat.getObjectByName('Cofi letter');
    const walkingFace = cat.getObjectByName('Cofi face');
    let tick = 0;
    function advance(seconds, players, sky = weather) {
      const end = tick + Math.round(seconds * 20);
      while (tick < end) {
        room.update(tick++ / 20, players, sky);
        assert.ok(cat.position.toArray().every(Number.isFinite));
      }
    }
    const sleepers = { ppa:asleep, tbv:asleep };
    advance(12, sleepers);
    assert.equal(cat.userData.routine, 'bedside');
    assert.ok(cat.visible && !nap.visible && cat.position.y > .5);
    const foot = cat.position.clone();
    const busy = { ppa:home('books','read'), tbv:home('desk','type',2) };
    advance(26, busy);
    assert.equal(cat.userData.routine, 'work');
    assert.ok(!nap.visible && cat.position.distanceTo(foot) > 3);
    const desk = cat.position.clone();
    cat.userData.deliver('ppa');
    advance(.2, busy);
    assert.ok(letter.visible && cat.userData.routine === 'letter');
    assert.ok(cat.position.distanceTo(desk) < .4, 'walk to recipient without teleporting');
    advance(26, busy);
    assert.equal(cat.userData.routine, 'study');
    assert.ok(!letter.visible && cat.position.distanceTo(desk) > 3);
    advance(29, empty, { ...weather, rain:.5 });
    assert.equal(cat.userData.routine, 'shelter');
    assert.ok(visibleIn(cat, walkingFace) && !nap.visible && cat.position.y > .4, 'Keep the landing rig on the sofa');
    cat.userData.deliver('tbv');
    advance(.1,empty);
    assert.ok(!letter.visible, 'no delivery to an absent player');
    advance(26, empty, { ...weather, temp:35 });
    assert.equal(cat.userData.routine, 'cool');
    assert.ok(!nap.visible && cat.position.y < .1);
    advance(23, { ppa:home('kitchen','cook'), tbv:away });
    assert.ok(cat.userData.routine === 'kitchen' && cat.position.z < 0);
    advance(.1, { ppa:home('sofa','cofi'), tbv:away });
    assert.ok(!cat.visible, 'only the lap model should be shown');
    advance(3, { ppa:home('kitchen','clean'), tbv:asleep });
    assert.ok(cat.visible && cat.userData.routine === 'avoid');

    const relaxing = { ppa:home('sofa','relax'), tbv:home('sofa','relax') };
    const cloudy = { ...weather, cloud:90 };
    advance(1, relaxing, cloudy);
    assert.equal(cat.userData.routine, 'basket');
    assert.ok(visibleIn(cat, nap) && !visibleIn(cat, walkingFace), 'Only the basket uses the separate curled model');
    const face = cat.getObjectByName('Cofi nuzzle');
    const before = face.position.y;
    cat.userData.pet();
    advance(.5, relaxing, cloudy);
    assert.ok(face.position.y > before, 'The basket model still reacts to petting');
    advance(1, empty, cloudy);
    assert.ok(visibleIn(cat, walkingFace) && !nap.visible, 'Leave the basket using the walking model');
  });
}
