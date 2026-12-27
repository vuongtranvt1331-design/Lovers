import test from 'node:test';
import assert from 'node:assert/strict';
import { getPushContext } from '../worker/context.js';

const now = Date.parse('2026-12-27T17:05:00Z');
const minute = 60_000;
const day = '2026-12-28';
const empty = { day, activityAt:null, staleAt:null, messageAt:null, messagePreview:'', waterDue:null, notesLeft:null };

// Build the REST shape including the empty array representation.
function value(raw) {
  if (raw === null) return { nullValue:null };
  if (typeof raw === 'string') return { stringValue:raw };
  if (typeof raw === 'number') return { integerValue:String(raw) };
  if (Array.isArray(raw)) return { arrayValue:raw.length ? { values:raw.map(value) } : {} };
  return { mapValue:{ fields:Object.fromEntries(Object.entries(raw).map(([k,v]) => [k,value(v)])) } };
}

function fixture(room, notes) {
  const calls = [];
  async function request(url, init) {
    const { pathname, searchParams } = new URL(url);
    const path = pathname.split('/pocket_space/')[1];
    calls.push({ path, mask:searchParams.getAll('mask.fieldPaths'), method:init?.method ?? 'GET' });
    const raw = path === 'plant_state' ? room : notes;
    if (raw instanceof Error) throw raw;
    return raw ? Response.json(value(raw).mapValue) : new Response(null, { status:404 });
  }
  return { calls, request };
}

test('no Firebase read when all reminder checks are off or the profile is invalid', async () => {
  const { request, calls } = fixture();
  assert.deepEqual(await getPushContext('ppa',now,{ preview:true },request), empty);
  assert.deepEqual(await getPushContext('../other',now,{ notes:true },request), empty);
  assert.equal(calls.length, 0);
});

test('activity clocks, including a queued change while both devices are closed', async () => {
  const anchor = now - 61*minute;
  const ppa = { currentActivity:'home_sleeping', lastActivityTimestamp:anchor,
    scheduleAnchorAt:anchor, activitySchedule:[
      { slot:1, activity:'home_showering', startsAt:anchor+60*minute },
      { slot:2, activity:'home_eating', startsAt:anchor+120*minute },
    ] };
  const { request, calls } = fixture({ users:{ ppa } });
  const check = () => getPushContext('ppa',now,{ activity:true },request);
  assert.deepEqual(await check(), { ...empty, activityAt:now-minute, staleAt:now+29*minute });
  assert.ok(calls[0].mask.every(key => key.startsWith('users.ppa.')));
  ppa.activitySchedule[0].activity = 'invalid';
  assert.equal((await check()).staleAt, anchor + 600*minute);
  ppa.currentActivity = 'home_idle';
  ppa.lastActivityTimestamp = null;
  ppa.idleStartedAt = now - minute;
  assert.deepEqual(await check(), { ...empty, activityAt:now-minute });
});

test('only show new unread partner text and opt in to a preview separately', async () => {
  const msg = { from:'PPA', to:'TBV', id:'a', at:now-6000, kind:'text', text:'Hi\n   😊' };
  const room = { plant:{ chatRead:{} }, messages:[ msg,
    { ...msg, from:'tbv', to:'ppa', id:'reply' }, { ...msg, kind:'quest_request' } ] };
  const { request, calls } = fixture(room);
  const check = (preview = false) => getPushContext('tbv',now,{ messages:true, preview },request);
  assert.deepEqual(await check(), { ...empty, messageAt:msg.at });
  assert.deepEqual(calls[0], { path:'plant_state', mask:['messages','plant.chatRead'], method:'GET' });
  assert.equal((await check(true)).messagePreview, 'Hi 😊');
  room.plant.chatRead.tbv = 'a';
  assert.deepEqual(await check(true), empty);
  room.plant.chatRead.tbv = null;
  msg.at = now - 3*minute - 1;
  assert.deepEqual(await check(true), empty);
  msg.at = now + minute;
  assert.deepEqual(await check(true), empty);
});

test('notes count every unfinished task in Hanoi today without retrieving the note bodies', async () => {
  const notes = { taskOrder:['1','2','3','4','5'], doneIds:['2'] };
  const { request, calls } = fixture(new Error('offline'), notes);
  const options = { notes:true, activity:true, water:true };
  assert.deepEqual(await getPushContext('tbv',now,options,request), { ...empty, notesLeft:4 });
  assert.deepEqual(calls[1], { path:'notes_state/days/tbv_'+day, mask:['taskOrder','doneIds'], method:'GET' });
  notes.doneIds = [];
  assert.equal((await getPushContext('tbv',now,options,request)).notesLeft, 5);
  delete notes.taskOrder;
  assert.deepEqual(await getPushContext('tbv',now,options,request), empty);
});

test('water uses today’s actual contributions and tick-local reads can be shared', async () => {
  const plant = { date:day, dropsToday:57, targetDrops:62 };
  const { request, calls } = fixture({ plant });
  const tick = new Map();
  const collect = p => getPushContext(p,now,{ water:true },request,tick);
  const [a,b] = await Promise.all([collect('ppa'),collect('tbv')]);
  assert.deepEqual(a, { ...empty, waterDue:true });
  assert.deepEqual(a,b);
  assert.equal(calls.length, 1);
  plant.dropsToday = 75;
  assert.equal((await getPushContext('tbv',now,{ water:true, notes:true },request)).waterDue, false);
  plant.date = '2026-12-27';
  assert.deepEqual(await getPushContext('tbv',now,{ water:true },request), empty);
});
