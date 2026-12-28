import test from 'node:test';
import assert from 'node:assert/strict';
import { commuteForecast, commuteMessage } from '../worker/commute.js';

const noon = Date.parse('2026-12-28T12:00:00+07:00');
const h = 3_600_000;
const times = ['12:00','13:00','14:00','19:00'].map(t => '2026-12-28T' + t);
const weather = {
  time:times, temperature_2m:[21, 25.4, 28, 18], apparent_temperature:[21, 26, 28, 18],
  wind_speed_10m:[0, 4, 0, 0], uv_index:[2, 3, 9, 0],
  precipitation_probability:[0, 0, 70, 0], weather_code:[1, 1, 80, 3]
};
// Deliberately omit noon from the air data. The two endpoints can have different offsets.
const air = { time:times.slice(1), pm2_5:[50.5, 4, 15] };
const mock = (w, a) => async url => Response.json({ hourly:url.includes('air-quality') ? a : w });

test('a noon reminder uses the departure hour in Hanoi, with correct hourly UV, rain and PM2.5', async () => {
  const forecast = await commuteForecast(noon, mock(weather, air));
  assert.deepEqual(forecast, {time:'13h', temp:25.4, feelsLike:26, wind:4, code:80, uv:9, rainChance:70, pm25:50.5, eveningTemp:18});
  const {title, body} = commuteMessage('ppa', forecast);
  assert.equal(title, 'TBV nhắc bạn 💙');
  assert.match(body, /13h.*25°C.*mưa.*áo mưa.*UV 9.*N95.*Tối còn 18°C.*áo khoác/);
  assert.equal(commuteMessage('tbv', forecast).title, 'PPA nhắc bạn 🩷');
  assert.equal(commuteMessage('unknown', forecast), null);
});

test('two devices share both in-flight requests and still get their own departure times', async () => {
  const calls = [], cache = new Map();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const request = async (url, init) => {
    calls.push({ url:new URL(url), init });
    await gate;
    return mock(weather, air)(url);
  };
  const first = commuteForecast(noon + 15 * 60_000, request, cache);
  const second = commuteForecast(noon + h, request, cache);
  assert.equal(calls.length, 2);
  release();
  assert.equal((await first).time, '13h15');
  assert.equal((await second).time, '14h');
  assert.equal(calls.length, 2);
  for (const {url, init} of calls) {
    assert.equal(url.searchParams.get('timezone'), 'Asia/Ho_Chi_Minh');
    assert.equal(url.searchParams.get('forecast_days'), '2');
    assert.equal(url.searchParams.get('latitude'), '21.0285');
    assert.equal(url.searchParams.get('longitude'), '105.8542');
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal);
  }
});

test('crossing midnight uses the next date and handles failed air requests independently', async () => {
  const request = async url => {
    if (url.includes('air-quality')) throw Error('Timeout');
    return Response.json({hourly:{
      time:['2026-12-28T00:00','2026-12-29T00:00','2026-12-29T01:00'],
      temperature_2m:[28,19,17], wind_speed_10m:[0,18,0], precipitation_probability:[90,80,0]
    }});
  };
  const forecast = await commuteForecast(noon + 11.5*h, request);
  assert.equal(forecast.time, '0h30');
  assert.equal(forecast.pm25, null);
  const {body} = commuteMessage('ppa', forecast);
  assert.match(body, /0h30.*19°C.*có gió.*áo khoác gió/);
  assert.doesNotMatch(body, /UV|mưa|N95|Tối còn/);
});

test('missing or invalid temperature suppresses a reminder, optional data never invents conditions', async () => {
  for (const w of [null, {}, {time:times, temperature_2m:[10,null]}, {time:times, temperature_2m:[10,'27']},
    {time:['2026-12-27T13:00'],temperature_2m:[23]}]) {
    assert.equal(await commuteForecast(noon, mock(w, air)), null);
  }
  assert.equal(await commuteForecast(noon, async () => new Response('', {status:503})), null);
  assert.equal(await commuteForecast(NaN, mock(weather,air)), null);
  assert.equal(commuteMessage('tbv', null), null);
  const sparse = await commuteForecast(noon, mock({
    time:times, temperature_2m:[0,25], apparent_temperature:[0,null],
    precipitation_probability:[0,99,101], uv_index:[1,7,-1]
  }, {time:times,pm2_5:[65,-1]}));
  assert.equal(sparse.pm25, null);
  assert.equal(commuteMessage('tbv', sparse).body, '13h khoảng 25°C. Mặc áo mỏng nhé.');
});

test('templates use apparent temperature, rounded PM2.5 and independent storm and UV advice', () => {
  const message = changes => commuteMessage('ppa', {time:'8h', temp:28, ...changes}).body;
  assert.match(message({feelsLike:15, code:95, pm25:51}), /dông.*áo ấm.*áo mưa.*N95/);
  assert.match(message({feelsLike:21}), /áo khoác mỏng/);
  assert.match(message({feelsLike:32}), /đồ thoáng mát/);
  assert.match(message({uv:8, feelsLike:32}), /dài tay thoáng.*UV 8.*che nắng/);
  assert.match(message({rainChance:50}), /mưa.*áo mưa/);
  assert.doesNotMatch(message({rainChance:49, pm25:50.49}), /N95|mưa/);
  assert.ok(message({time:'13h59', code:99, uv:13, pm25:100, eveningTemp:17}).length <= 200);
});
