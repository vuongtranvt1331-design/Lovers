import test from 'node:test';
import assert from 'node:assert/strict';
import { airQualityURL, describeWeather, forecastURL, interfaceTheme, scorching, snowing, watchWeather, weatherAt, weatherColor } from '../game/weather.js';
import { renderForecast } from '../game/forecast.js';
import { createAtmosphere } from '../game/atmosphere.js';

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

test('interface follows Hanoi sunrise and sunset, including on a different device timezone', () => {
  const at = time => Date.parse('2026-12-22T' + time + '+07:00');
  for (const [time, name] of [['06:28','dark'], ['06:29','light'], ['17:19','light'], ['17:20','dark']]) {
    const saved = report();
    saved.at = at(time);
    assert.equal(interfaceTheme(weatherAt(saved, at(time))), name, time);
  }
  for (const [time, name] of [['05:59','dark'], ['06:00','light'], ['17:59','light'], ['18:00','dark']]) {
    assert.equal(interfaceTheme(weatherAt(null, at(time))), name, time);
  }
});

test('dark interface for cold, storm or gloomy rain but not ordinary sun showers', () => {
  const tone = data => interfaceTheme(weatherAt(report(data), instant));
  assert.equal(tone({temperature_2m:14.9}), 'dark');
  assert.equal(tone({temperature_2m:15}), 'light');
  assert.equal(tone({weather_code:95}), 'dark');
  assert.equal(tone({cloud_cover:90, precipitation:1, uv_index:1}), 'dark');
  assert.equal(tone({cloud_cover:90, precipitation:1, uv_index:4}), 'light');
  assert.equal(tone({weather_code:0, temperature_2m:29, uv_index:8}), 'light');
  const expired = report({temperature_2m:8});
  expired.at -= 91 * 60_000;
  assert.equal(interfaceTheme(weatherAt(expired, instant)), 'light');
});

function week() {
  const saved = report();
  const dates = Array.from({ length: 7 }, (_, i) => '2026-12-' + (22 + i));
  saved.data.daily = {
    time: dates,
    sunrise: dates.map(date => date + 'T06:29'),
    sunset: dates.map(date => date + 'T17:20'),
    temperature_2m_min: dates.map((_, i) => 12 + i),
    temperature_2m_max: dates.map((_, i) => 22 + i),
    precipitation_probability_max: [30, 95, 0, 30, 0, 10, 5],
    weather_code: [2, 95, 45, 61, 3, 71, 0],
  };
  const times = dates.flatMap(date => Array.from({ length: 24 }, (_, i) => date + 'T' + String(i).padStart(2, '0') + ':00'));
  saved.data.hourly = {
    time: times,
    temperature_2m: times.map((_, i) => 12 + Math.floor(i / 24)),
    weather_code: times.map((_, i) => i === 2 ? 2 : 0),
    precipitation_probability: times.map((_, i) => i % 24),
  };
  return saved;
}

test('one Hanoi forecast contains seven days of 24 ordered local hours and real sky conditions', () => {
  const params = new URL(forecastURL).searchParams;
  assert.equal(params.get('timezone'), 'Asia/Ho_Chi_Minh');
  assert.equal(params.get('forecast_days'), '7');
  assert.ok(params.get('hourly').includes('temperature_2m'));
  assert.ok(params.get('daily').includes('precipitation_probability_max'));
  const w = weatherAt(week(), instant);
  assert.equal(w.updated, '2026-12-22T17:15');
  assert.equal(w.local, w.updated);
  assert.deepEqual(w.days.map(d => d.symbol), ['weather', 'storm', 'fog', 'drizzle', 'clouds', 'snow', 'rays']);
  for (const [i, day] of w.days.entries()) {
    assert.equal(day.date, '2026-12-' + (22 + i));
    assert.equal(day.low, 12 + i);
    assert.equal(day.high, 22 + i);
    assert.equal(day.sunrise, '06:29');
    assert.equal(day.sunset, '17:20');
    assert.equal(day.hours.length, 24);
    assert.equal(day.hours[0].time, '00:00');
    assert.equal(day.hours[0].symbol, 'moon');
    assert.equal(day.hours[10].symbol, 'rays');
    assert.equal(day.hours[23].time, '23:00');
    assert.equal(day.hours[23].temp, 12 + i);
    assert.equal(day.hours[23].probability, 23);
  }
  assert.equal(w.days[0].hours[2].symbol, 'nightClouds');
  assert.equal(w.days[2].probability, 0);
});

test('offline forecasts preserve the fetch stamp and drop expired Hanoi dates at local midnight', () => {
  const saved = week();
  const midnight = Date.parse('2026-12-23T00:00:00+07:00');
  const w = weatherAt(saved, midnight);
  assert.ok(w.stale);
  assert.equal(w.temp, null);
  assert.equal(w.local, '2026-12-23T00:00');
  assert.equal(w.updated, '2026-12-22T17:15');
  assert.equal(w.stamp, '17:15');
  assert.equal(w.days.length, 6);
  assert.equal(w.days[0].date, '2026-12-23');
  assert.equal(w.days[0].hours[0].temp, 13);
  assert.deepEqual(weatherAt(saved, midnight + 6 * 86400000).days, []);
  assert.deepEqual(weatherAt(report(), instant).days, []);
  assert.deepEqual(weatherAt(undefined, instant).days, []);
});

function airSample(pm2_5, time = '2026-12-22T17:00') {
  return { current: { time, pm2_5 } };
}

test('HUD colors follow the visible temperature, UV index and hourly dust level independently', () => {
  const ranges = {
    temperature: [[-1,'blue'], [14.4,'blue'], [14.5,'green'], [25,'green'], [25.9,'yellow'], [28,'yellow'], [29,'red']],
    uv: [[0,'green'], [2.9,'green'], [3,'yellow'], [5.9,'yellow'], [6,'orange'], [7.9,'orange'], [8,'red'], [13,'red']],
    pm25: [[0,'green'], [5.4,'green'], [5.5,'yellow'], [15,'yellow'], [16,'orange'], [50,'orange'], [50.5,'red']]
  };
  for (const [metric, entries] of Object.entries(ranges)) {
    for (const [value, color] of entries) assert.equal(weatherColor(metric, value), color, metric + ' ' + value);
    for (const bad of [null,undefined,NaN,Infinity,'0']) assert.equal(weatherColor(metric, bad), 'unknown');
  }
  assert.equal(weatherAt(report({uv_index:-1}), instant).uv, null);
});

test('current readings in the forecast reuse HUD colors without painting missing data green', () => {
  const container = {closest: () => ({scrollTop:0}), querySelector: () => ({})};
  renderForecast(container, weatherAt(report({uv_index:7.3}),instant,airSample(51)), false);
  assert.match(container.innerHTML, /data-weather-color="yellow">26°C/);
  assert.match(container.innerHTML, /data-weather-color="orange">7,3/);
  assert.match(container.innerHTML, /data-weather-color="red">51 µg\/m³/);
  renderForecast(container, weatherAt(null,instant), false);
  assert.equal(container.innerHTML.match(/data-weather-color="unknown">—/g).length, 3);
});

test('air and UV use the same Hanoi coordinates, preserving real zeroes and rejecting missing or stale dust values', () => {
  const forecast = new URL(forecastURL), air = new URL(airQualityURL);
  assert.equal(air.origin, 'https://air-quality-api.open-meteo.com');
  assert.equal(air.searchParams.get('current'), 'pm2_5');
  for (const key of ['latitude','longitude','timezone'])
    assert.equal(air.searchParams.get(key), forecast.searchParams.get(key));
  const w = weatherAt(report({uv_index: 0}), instant, airSample(0));
  assert.equal(w.uv, 0);
  assert.equal(w.pm25, 0);
  assert.equal(w.airStamp, '17:00');
  assert.match(describeWeather(w).join(' '), /PM2\.5 · 0 µg\/m³ lúc 17:00/);
  for (const bad of [null,undefined,NaN,-1,Infinity,'45']) {
    assert.equal(weatherAt(report(), instant, airSample(bad)).pm25, null);
  }
  const old = weatherAt(report(), instant, airSample(50, '2026-12-21T17:00'));
  assert.equal(old.pm25, null);
  assert.equal(old.temp, 26);
  const airOnly = weatherAt(null, instant, airSample(24.7));
  assert.equal(airOnly.pm25, 24.7);
  assert.equal(airOnly.uv, null);
});

test('a recent legacy cache triggers one immediate refresh and minute ticks leave the modal intact', async t => {
  const changes = [], nodes = new Map();
  let now = instant, timer, saved = { ...report({ uv_index: 0 }), at: instant - 60_000 };
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'setInterval', fn => { timer = fn; });
  const forecast = week().data;
  forecast.current.uv_index = 4.74;
  const api = t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => forecast }));
  globalThis.document = { addEventListener() {}, getElementById(id) {
    if (!nodes.has(id)) nodes.set(id, { dataset: {} });
    return nodes.get(id);
  } };
  globalThis.localStorage = {
    getItem: key => JSON.stringify(key === 'pocket-hanoi-air-v1' ? {at:instant,data:airSample(22.7)} : saved),
    setItem: (_, text) => { saved = JSON.parse(text); },
  };
  globalThis.addEventListener = () => {};
  t.after(() => { delete globalThis.document; delete globalThis.localStorage; delete globalThis.addEventListener; });
  watchWeather(w => changes.push(w));
  assert.equal(nodes.get('uv').textContent, 'UV 0');
  assert.equal(nodes.get('uv').dataset.weatherColor, 'green');
  assert.equal(nodes.get('temperature').dataset.weatherColor, 'yellow');
  assert.equal(nodes.get('pm25').textContent, 'PM2.5 23');
  assert.equal(nodes.get('pm25').dataset.weatherColor, 'orange');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(nodes.get('uv').textContent, 'UV 4,7');
  assert.equal(nodes.get('uv').dataset.weatherColor, 'yellow');
  assert.deepEqual(changes.map(w => w.days.length), [0, 7]);
  now += 60_000;
  await timer();
  assert.equal(changes.length, 2);
  assert.equal(api.mock.callCount(), 1);
  now += 4 * 60_000;
  await timer();
  assert.equal(changes.length, 3);
  assert.ok(changes.at(-1).night);
});

test('weather paints during a slow air request, retries independently and renews PM2.5 on the Hanoi hour', async t => {
  const nodes = new Map(), events = {}, storage = new Map(), calls = [];
  let now = instant, tick, finishAir;
  const changes = [];
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'setInterval', fn => { tick = fn; });
  const pending = new Promise(resolve => { finishAir = resolve; });
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);
    if (url === forecastURL) return { ok:true, json:async()=>week().data };
    if (calls.filter(s=>s===airQualityURL).length === 1) return pending;
    const data = now < instant+45*60000 ? airSample(12.7) : airSample(0,'2026-12-22T18:00');
    return { ok:true, json:async()=>data };
  });
  globalThis.document = { hidden:false, addEventListener(){}, getElementById(id) {
    if (!nodes.has(id)) nodes.set(id, { dataset:{} });
    return nodes.get(id);
  }};
  globalThis.localStorage = {getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
  globalThis.addEventListener = (name, handler) => { events[name] = handler; };
  t.after(() => { delete globalThis.document; delete globalThis.localStorage; delete globalThis.addEventListener; });
  watchWeather(w => changes.push(w));
  await new Promise(resolve=>setImmediate(resolve));
  await tick();
  assert.deepEqual(calls, [forecastURL, airQualityURL]);
  assert.equal(changes.at(-1).days.length, 7);
  assert.equal(nodes.get('pm25').textContent, 'PM2.5 —');
  assert.equal(nodes.get('pm25').dataset.weatherColor, 'unknown');
  finishAir({ok:false});
  await new Promise(resolve=>setImmediate(resolve));
  now += 60000;
  await tick();
  assert.equal(calls.length, 2);
  events.online();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(nodes.get('pm25').textContent, 'PM2.5 13');
  assert.equal(nodes.get('pm25').dataset.weatherColor, 'yellow');
  assert.equal(calls.length, 3);
  assert.equal(storage.size, 2);
  now = instant + 44*60000;
  await tick();
  assert.equal(calls.at(-1), forecastURL);
  assert.equal(calls.length, 4);
  now += 60000;
  document.hidden = true;
  await tick();
  assert.equal(calls.length, 4);
  document.hidden = false;
  await events.pageshow();
  assert.equal(calls.length, 5);
  assert.equal(calls.at(-1), airQualityURL);
  assert.equal(nodes.get('pm25').textContent, 'PM2.5 0');
  assert.equal(nodes.get('pm25').dataset.weatherColor, 'green');
  assert.equal(changes.at(-1).airStamp, '18:00');
});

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

test('snow uses the unrounded sub-15°C temperature or a snow code without changing the Hanoi report', () => {
  const cold = report({ temperature_2m: 14.99, weather_code: 95, precipitation: 1.2 });
  const current = weatherAt(cold, instant);
  assert.ok(snowing(current));
  assert.equal(current.temp, 14.99);
  assert.equal(current.mm, 1.2);
  assert.equal(current.name, 'Mưa dông');
  assert.ok(!snowing(weatherAt(report({ temperature_2m: 15 }), instant)));
  assert.ok(!snowing(weatherAt(cold, instant + 91 * 60_000)));
  for (const missing of [undefined, {}, { temp: null }, { temp: NaN }]) assert.ok(!snowing(missing));
  for (const code of [71, 73, 75, 77, 85, 86]) assert.ok(snowing({ temp: 15, code }));
});

test('heat starts above 32°C without changing the sunlight threshold or overriding snow', () => {
  const hotAir = weatherAt(report({ temperature_2m: 32.01 }), instant);
  assert.equal(hotAir.hot, false);
  assert.ok(scorching(hotAir));
  assert.ok(scorching({ temp: 33, night: true }));
  for (const w of [{ temp: 32 }, { temp: 34, code: 85 }, { temp: Infinity }, {}]) assert.ok(!scorching(w));
});

test('heat trails stay on outdoor ground, animate in portrait, freeze on reduced motion and disappear when disabled', t => {
  const motion = { matches: false };
  globalThis.matchMedia = () => motion;
  globalThis.devicePixelRatio = 2;
  t.after(() => { delete globalThis.matchMedia; delete globalThis.devicePixelRatio; });
  let paths = [], clips = 0, clears = 0;
  const ctx = {
    setTransform() {}, save() {}, restore() {}, beginPath() {}, closePath() {}, rect() {},
    moveTo() {}, lineTo() {}, stroke() {}, clearRect() { clears++; },
    createLinearGradient() { return { addColorStop() {} }; },
    bezierCurveTo(...args) { paths.push(args); },
    clip(rule) { assert.equal(rule, 'evenodd'); clips++; },
  };
  const canvas = { clientWidth: 390, clientHeight: 844, getContext: () => ctx };
  const view = createAtmosphere(canvas);
  function frame(time, zone, temp = 33) {
    paths = [];
    view.draw(time, { temp }, zone, (x, y, z) => [195 - z * 30, 422 + x * 30 - y * 16]);
    return paths;
  }
  const trails = frame(400, 'park');
  assert.ok(trails.length > 4 && trails.flat().every(Number.isFinite));
  assert.notDeepEqual(frame(800, 'park'), trails);
  motion.matches = true;
  assert.deepEqual(frame(1100, 'town'), frame(1700, 'town'));
  assert.equal(clips, 0);
  for (const zone of ['home', 'school']) assert.ok(frame(1800, zone).length);
  assert.equal(clips, 2);
  const before = clears;
  assert.equal(frame(1900, 'garden', 32).length, 0);
  assert.equal(clears, before + 1);
});

test('snow clips to outdoor space, replaces rain and sun, freezes with reduced motion and clears when disabled', t => {
  const motion = { matches: false };
  globalThis.matchMedia = () => motion;
  globalThis.devicePixelRatio = 1;
  t.after(() => { delete globalThis.matchMedia; delete globalThis.devicePixelRatio; });
  let flakes = [], clips = [], strokes = [], clears = 0;
  const ctx = {
    setTransform() {}, save() {}, restore() {}, beginPath() {}, closePath() {}, fill() {}, rect() {},
    moveTo() {}, lineTo() {}, clearRect() { clears++; },
    arc(x, y, r) { flakes.push([x, y, r]); },
    clip(rule) { clips.push(rule); },
    stroke() { strokes.push(this.strokeStyle); },
  };
  const canvas = { clientWidth: 390, clientHeight: 844, getContext: () => ctx };
  const view = createAtmosphere(canvas, () => assert.fail('Snow must suppress thunder'));
  const project = (x, y, z) => [195 - z * 30, 422 + x * 30 - y * 16];
  function frame(time, zone, weather = { temp: 10, storm: true, rain: 2 }) {
    flakes = [];
    view.draw(time, weather, zone, project);
    return flakes;
  }
  const home = frame(0, 'home');
  assert.ok(home.length > 0 && home.every(f => f.every(Number.isFinite)));
  assert.notDeepEqual(frame(25000, 'school'), home);
  assert.deepEqual(clips, ['evenodd', 'evenodd']);
  assert.ok(!strokes.includes('#a6e2ff'), 'no rain strokes');
  motion.matches = true;
  const still = frame(31000, 'park', { temp: 14, hot: true });
  assert.deepEqual(frame(32000, 'park'), still);
  assert.equal(clips.length, 2);
  const beforeOff = clears;
  assert.equal(frame(34000, 'park', {}).length, 0);
  assert.equal(clears, beforeOff + 1);
});
