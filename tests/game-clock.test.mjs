import test from 'node:test';
import assert from 'node:assert/strict';

test('a fast or slow phone uses the network day without altering system time', async t => {
  const clock = await import('../js/gameTime.js?network');
  const utc = Date.parse('2026-12-31T23:59:00+07:00');
  let wall = utc + 3 * clock.DAY_MS;
  t.mock.method(Date, 'now', () => wall);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls++;
    assert.match(url, /^\.\/sw\.js\?clock=/);
    assert.equal(init.method, 'HEAD');
    assert.equal(init.cache, 'no-store');
    return new Response(null, {headers:{Date:new Date(utc).toUTCString()}});
  });
  await Promise.all([clock.syncGameClock(),clock.syncGameClock()]);
  assert.equal(calls,1);
  assert.equal(clock.today(),'2026-12-31');
  assert.equal(Date.now(),wall);
  assert.ok(Math.abs(clock.gameNow()-utc)<2000);
  wall = utc - 600000;
  assert.ok(Math.abs(clock.gameNow()-utc)<2000);
  assert.ok(await clock.syncGameClock());
  assert.ok(Math.abs(clock.gameNow()-utc)<2000);
});

test('a failed, stale or dateless response cannot overwrite a good sample', async t => {
  const clock = await import('../js/gameTime.js?offline');
  const responses = [{Date:new Date(Date.now()-600000).toUTCString()}, {},
    {Date:new Date(0).toUTCString(), Age:'3600'}];
  t.mock.method(globalThis, 'fetch', async () => {
    if (!responses.length) throw Error('offline');
    return new Response(null,{headers:responses.shift()});
  });
  assert.equal(await clock.syncGameClock(),true);
  for (let i=0;i<3;i++) {
    assert.equal(await clock.syncGameClock(),false);
    assert.ok(Math.abs(Date.now()-clock.gameNow()-600000)<2000);
  }
});
