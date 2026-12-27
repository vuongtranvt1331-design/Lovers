import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHome } from '../game/home.js';
import { cofiRoutine } from '../game/cofiRoutine.js';

const home = (spot, action, start = 1) => Object.freeze({ zone:'home', spot, action, start });
const away = Object.freeze({ zone:'school', spot:'desk', action:'type' });
const empty = { ppa:away, tbv:away };
const weather = { local:'2026-12-27T08:00', night:false, temp:24, cloud:20, rain:0 };
const asleep = home('bed','sleep');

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
});

for (const portrait of [false, true]) {
  test('Cofi navigates, sleeps, reacts to a letter and follows live changes in ' +
    (portrait ? 'portrait' : 'landscape'), () => {
    const room = buildHome(portrait);
    const cat = room.cofi, nap = cat.getObjectByName('Cofi nap'), letter = cat.getObjectByName('Cofi letter');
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
    assert.ok(cat.visible && nap.visible && cat.position.y > .5);
    const foot = cat.position.clone();
    const face = cat.getObjectByName('Cofi nuzzle');
    const before = face.position.y;
    cat.userData.pet();
    advance(.5,sleepers);
    assert.ok(face.position.y > before);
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
    assert.ok(nap.visible && cat.position.y > .4);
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
  });
}
