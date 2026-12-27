import test from 'node:test';
import assert from 'node:assert/strict';
import { milestone, presentOf, presents } from '../game/keepsakes.js';

const now = Date.UTC(2026, 11, 25, 7);
const message = (id,at=now) => ({at,kind:'text',text:presents[id][1]});
test('newest gift survives ordinary chat until exactly 24 hours after delivery', () => {
  const feed = [message('coffee',now-17), message('flowers'), {kind:'text',text:'Hello',at:now+1}];
  assert.equal(presentOf(feed,now+86399999),'flowers');
  assert.equal(presentOf(feed,now+86400000),'');
  assert.equal(presentOf([{...message('breakfast'),kind:'reaction'}, message('letter',now+1)],now),'');
  for (const key of Object.keys(presents)) assert.equal(presentOf([message(key)],now),key);
});
function together(zone,id) {
  return {zone,players:{ppa:{zone,id},tbv:{zone,id}},weather:{}};
}
test('only a joint activity visible on the current map makes a keepsake', () => {
  for (const [zone,id] of [['home','home_cooking'],['park','out_running']]) {
    const frame = together(zone,id);
    assert.equal(milestone(frame)[0],id);
    assert.equal(milestone({...frame,zone:'town'}),null);
    frame.players.ppa.id = 'home_idle';
    assert.equal(milestone(frame),null);
  }
});
test('sleeping photo requires both rain and nighttime', () => {
  const frame = together('home','home_sleeping');
  for (const weather of [{rain:true}, {night:true}, {}]) assert.equal(milestone({...frame,weather}),null);
  assert.equal(milestone({...frame,weather:{rain:true,night:true}})[0],'home_sleeping');
});
test('previewing garden stages cannot unlock a memory', () => {
  const garden = {zone:'garden',stage:9};
  assert.equal(milestone({...garden,preview:true}),null);
  assert.equal(milestone({...garden,stage:1}),null);
  assert.equal(milestone(garden)[0],'tree-9');
});
