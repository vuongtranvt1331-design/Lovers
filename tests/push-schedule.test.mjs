import test from 'node:test';
import assert from 'node:assert/strict';
import { dueCommute, duePush, isQuiet } from '../worker/schedule.js';

const day = '2026-12-31';
const next = '2027-01-01';
const at = (time, date = day) => Date.parse(date + 'T' + time + '+07:00');
const slot = time => ({ enabled: true, time });
const standard = { profile: 'ppa', reminders: ['07:00','12:00','17:00','22:30'].map(slot),
  quiet: { enabled: true, start: '23:00', end: '06:30' } };

test('commute uses Hanoi departure minus an hour and never bypasses quiet hours', () => {
  const commute = {enabled:true,times:['13:00','07:29','00:30']};
  const prefs = {...standard,commute};
  assert.equal(dueCommute(standard, at('12:00')), null);
  assert.equal(dueCommute(prefs, at('11:59')), null);
  assert.equal(dueCommute(prefs, at('06:30')), null);
  assert.equal(dueCommute(prefs, at('23:30')), null);
  assert.equal(dueCommute(prefs, at('12:03')), null);
  assert.equal(dueCommute({commute},at('23:30')).scheduledAt, at('00:30',next)-3600000);
  assert.deepEqual(dueCommute(prefs,at('12:02:59')), {
    key:'commute', stamp:day+'T12:00', scheduledAt:at('12:00'), target:'weather'
  });
});

test('each Hanoi slot is eligible once per local day, including two delayed ticks', () => {
  const sent = {};
  for (const { time } of standard.reminders) {
    const now = at(time);
    assert.equal(duePush(standard, null, sent, now - 1), null);
    const push = duePush(standard, null, sent, now);
    assert.equal(push.stamp, day);
    assert.equal(push.target, 'activity');
    assert.deepEqual(duePush(standard, null, sent, now + 179999), push);
    assert.equal(duePush(standard, null, sent, now + 180000), null);
    sent[push.key] = push.stamp;
    assert.equal(duePush(standard, null, sent, now + 60000), null);
    assert.equal(duePush(standard, null, sent, at(time, next)).stamp, next);
  }
  assert.equal(Object.keys(sent).length, 4);
});

test('quiet hours include the start, exclude the end, and block delayed reminders', () => {
  for (const time of ['23:00', '00:01', '06:29:59']) assert.ok(isQuiet(standard, at(time)));
  for (const time of ['22:59:59', '06:30', '12:00']) assert.ok(!isQuiet(standard, at(time)));
  const settings = { quiet: { enabled:true, start:'12:00', end:'14:00' }, reminders:[slot('13:59')] };
  assert.ok(isQuiet(settings, at('12:00')));
  assert.equal(duePush(settings, {}, {}, at('13:59')), null);
  assert.equal(duePush(settings, {}, {}, at('14:00')), null);
  settings.quiet.start = '14:00';
  assert.ok(!isQuiet(settings, at('14:00')));
  settings.quiet = { ...standard.quiet, enabled:false };
  assert.ok(!isQuiet(settings, at('23:00')));
});

test('nothing carries across midnight, including at the year boundary', () => {
  const prefs = { reminders: [slot('23:59'), slot('00:01')] };
  assert.equal(duePush(prefs, {}, {}, at('23:59')).stamp, day);
  assert.equal(duePush(prefs, {}, {}, at('00:00',next)), null);
  assert.equal(duePush(prefs, {}, {}, at('00:01',next)).stamp, next);
  assert.equal(duePush(prefs, {activityAt:at('23:55')}, {}, at('00:01',next)), null);
});

test('a recent activity or a change during the retry window skips the fixed reminder', () => {
  const when = at('07:00');
  for (const change of ['06:45:01','06:59','07:00','07:01']) {
    assert.equal(duePush(standard, {activityAt:at(change)}, {}, when + 120000), null);
  }
  assert.ok(duePush(standard, {activityAt:at('06:45')}, {}, when));
});

test('stale reminders need a valid session, expire quickly, and never repeat on the same start', () => {
  const prefs = { stale:true, quiet:standard.quiet };
  const current = { activityAt:at('19:00'), staleAt:at('20:00:34') };
  assert.equal(duePush(prefs,current,{},at('20:00')),null);
  const push = duePush(prefs,current,{},at('20:01'));
  assert.equal(push.key,'stale');
  assert.equal(push.stamp,String(current.activityAt));
  const sent = { stale:push.stamp };
  assert.equal(duePush(prefs,current,sent,at('20:02')),null);
  assert.ok(duePush(prefs,{...current,activityAt:at('19:10')},sent,at('20:02')));
  assert.equal(duePush(prefs,current,{},at('20:03')),null);
  for (const activityAt of [undefined,null,0,NaN,at('20:00:34'),at('20:30')]) {
    assert.equal(duePush(prefs,{...current,activityAt},{},at('20:01')),null);
  }
  assert.equal(duePush(prefs,{...current,staleAt:at('23:00')},{},at('23:00')),null);
});

test('garden and notes depend on current-day context, with no private text in the payload', () => {
  const prefs = { water:true, notes:true, messages:true, profile:'tbv' };
  const context = Object.freeze({ day, waterDue:true, notesLeft:2, messageAt:at('20:00'), text:'private' });
  for (const [time, key, target] of [['21:00','water','garden'],['22:00','notes','notes']]) {
    const now = at(time);
    const push = duePush(prefs,context,{},now);
    assert.equal(push.key,key);
    assert.equal(push.target,target);
    assert.doesNotMatch(JSON.stringify(push),/private|tbv|ppa/i);
    assert.equal(duePush(prefs,context,{[key]:day},now),null);
    assert.equal(duePush(prefs,context,{},at(time,next)),null);
    assert.equal(duePush({ ...prefs, [key]:false },context,{},now),null);
    assert.equal(duePush(prefs,{day,waterDue:false,notesLeft:0},{},now),null);
    assert.equal(duePush(prefs,null,{},now),null);
  }
  assert.equal(duePush(prefs,context,{},context.messageAt),null);
});

test('fixed reminders ignore invalid, disabled, and duplicate slots', () => {
  const prefs = { reminders:[slot('bad'),{enabled:false,time:'07:00'},slot('07:00'),slot('07:00')] };
  const now = at('07:00');
  const push = duePush(prefs,{},null,now);
  assert.equal(push.key,'activity2');
  assert.equal(duePush(prefs,{},{[push.key]:push.stamp},now+60000),null);
});

test('different slots a minute apart stay on time and a simultaneous garden alert can follow', () => {
  const prefs = { reminders:[slot('20:59'),slot('21:00')], stale:true, water:true };
  const context = { day, activityAt:at('19:00'), staleAt:at('21:00'), waterDue:true };
  const sent = {};
  for (const [time, key] of [['20:59','activity0'],['21:00','activity1'],['21:01','water']]) {
    const push = duePush(prefs,context,sent,at(time));
    assert.equal(push.key,key);
    sent[key] = push.stamp;
  }
  assert.equal(duePush(prefs,context,sent,at('21:02')),null);
});
