import test from 'node:test';
import assert from 'node:assert/strict';
import { weatherAt } from '../game/weather.js';

const instant = Date.parse('2026-12-22T17:15:00+07:00');
function report(current = {}) {
  return {
    at: instant,
    data: {
      current: { is_day: 1, weather_code: 1, temperature_2m: 26, uv_index: 2, precipitation: 0, ...current },
      daily: { time: ['2026-12-22'], sunrise: ['2026-12-22T06:29'], sunset: ['2026-12-22T17:20'] },
      hourly: { time: ['2026-12-22T17:00','2026-12-22T18:00'], precipitation_probability: [30, 70] }
    }
  };
}

test('Hanoi sunset flips the cached scene even between API calls', () => {
  assert.equal(weatherAt(report(), instant).night, false);
  assert.equal(weatherAt(report(), instant + 5 * 60_000).night, true);
  assert.equal(weatherAt(report(), instant).probability, 70);
});

test('rain and thunderstorms take priority over hot weather, independent of probability', () => {
  assert.equal(weatherAt(report({uv_index: 9}), instant).hot, true);
  assert.equal(weatherAt(report({temperature_2m: 36}), instant).hot, true);
  assert.equal(weatherAt(report({precipitation: 1.2}), instant).rain, 1.2);
  const storm = weatherAt(report({weather_code: 95, uv_index: 9}), instant);
  assert.ok(storm.storm && storm.rain > 0 && !storm.hot);
  assert.equal(weatherAt(report(), instant).rain, 0);
});

test('a stale forecast stops displaying weather metrics and triggering storms', () => {
  const stale = weatherAt(report({weather_code: 99}), instant + 91 * 60_000);
  assert.ok(stale.stale && stale.night && !stale.storm && stale.rain === 0);
  assert.equal(stale.temp, null);
  assert.equal(weatherAt(undefined, instant).mm, null);
  assert.equal(weatherAt(undefined, instant + 3600000).night, true);
});
