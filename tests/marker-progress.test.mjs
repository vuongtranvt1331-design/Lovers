import test from 'node:test';
import assert from 'node:assert/strict';
import { markerProgress, requiredActivities } from '../game/markerProgress.js';
import { optionsFor } from '../game/session.js';
import { WATER_ACTIVITY_CATEGORIES } from '../js/catalog.js';

function status(area, profile, claimed = [], notes = [], capped = []) {
  return markerProgress(optionsFor('home',area,profile), requiredActivities(notes), id => ({
    eligible:!!WATER_ACTIVITY_CATEGORIES[id], claimed:claimed.includes(id),
    amount:claimed.includes(id) ? 8 : 0, expected:claimed.includes(id) || capped.includes(id) ? 0 : 8,
  }));
}

test('water markers reflect claims in the current profile, not decorative activities', () => {
  assert.equal(status('sofa','tbv').progress,'none');
  assert.equal(status('sofa','tbv',['home_play_with_cofi']).progress,'complete');
  assert.equal(status('sofa','ppa').progress,'none');
  assert.equal(status('sofa','ppa',['home_play_with_cofi']).progress,'complete');
  const claims = ['home_desk_work'];
  assert.equal(status('desk','ppa',claims).progress,'complete');
  assert.equal(status('desk','tbv',claims).progress,'partial');
  assert.equal(status('desk','tbv',claims,[],['home_welding']).progress,'complete');
  assert.equal(status('desk','ppa',[]).progress,'none');
});

test('a pending note beyond the top three overrides the marker until closed without changing water progress', () => {
  const notes = ['a','b','c',' Học   tiếng Pháp '].map(text => ({ text }));
  const claims = ['home_studying','home_french_studying'];
  assert.deepEqual(status('books','tbv',claims,notes), { progress:'complete', claimed:2, total:2, urgent:true });
  assert.equal(status('books','ppa',claims,notes).urgent,false);
  notes[3].done = true;
  assert.deepEqual(status('books','tbv',claims,notes), { progress:'complete', claimed:2, total:2, urgent:false });
});

test('only open notes activate study and exercise reminders', () => {
  const pending = requiredActivities([{ text:'Tập thể dục' },{ id:'auto_study', text:'Học bài' }]);
  for (const id of ['out_running','out_walking','out_gym','home_studying','out_going_to_school','home_french_studying']) {
    assert.ok(pending.has(id));
  }
  assert.equal(requiredActivities([{ text:'Học bài',done:true },{ text:'Mua sách học bài' }]).size,0);
});
