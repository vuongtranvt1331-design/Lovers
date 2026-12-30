import { gameNow } from '../js/gameTime.js';
import { weatherIcon } from './weatherIcons.js';

const hanoi = 'latitude=21.0285&longitude=105.8542&timezone=Asia%2FHo_Chi_Minh';
export const airQualityURL = 'https://air-quality-api.open-meteo.com/v1/air-quality?' + hanoi + '&current=pm2_5';
export const forecastURL =
  'https://api.open-meteo.com/v1/forecast?' + hanoi + '&forecast_days=7'
  + '&current=temperature_2m,precipitation,is_day,weather_code,cloud_cover,uv_index,wind_speed_10m'
  + '&hourly=temperature_2m,weather_code,is_day,precipitation_probability'
  + '&daily=weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max,sunrise,sunset';
const minute = 60000;
const localTime = (now) => new Date(now + 7 * 3600000).toISOString().slice(0, 16);

// A wintry scene is a game effect. Keep the actual Hanoi report intact for the HUD.
const snowCodes = new Set([71, 73, 75, 77, 85, 86]);
export function snowing(weather) {
  return (Number.isFinite(weather?.temp) && weather.temp < 15) || snowCodes.has(weather?.code);
}

export function scorching(weather) {
  return Number.isFinite(weather?.temp) && weather.temp > 32 && !snowing(weather);
}

// Reuse the Hanoi clock, solar hours, winter threshold and live report used
// by the scene. A bright sun shower alone should not darken the interface.
export function interfaceTheme(w) {
  const lowLightRain = w.rain > 0 && w.cloud >= 85 && (w.uv == null || w.uv <= 2);
  return w.night || snowing(w) || w.storm || lowLightRain ? 'dark' : 'light';
}

export function applyTheme(w) {
  const name = interfaceTheme(w);
  document.documentElement.dataset.theme = name;
  const dark = name === 'dark';
  const bar = document.querySelector('meta[name="theme-color"]');
  if (bar) bar.content = dark ? '#101e31' : '#213551';
  const at = gameNow();
  // Reuse the last choice only briefly for the next launch. Never extend it
  // across a known sunrise or sunset.
  const boundary = w.night ? w.sunrise || '06:00' : w.sunset || '18:00';
  const edge = Date.parse(w.local.slice(0, 10) + 'T' + boundary + ':00+07:00');
  const until = Math.min(at + 15 * minute, edge > at ? edge : Infinity);
  try { localStorage.setItem('pocket-ui-tone', JSON.stringify({at, until, dark})); } catch {}
}

const thunder = code => [95, 96, 99].includes(code);
const wetCode = code => (code >= 51 && code <= 67) || (code >= 80 && code <= 82);
const numeric = value => Number.isFinite(value) ? value : null;
const clock = value => typeof value === 'string' ? value.slice(11, 16) : null;

// Compare the same precision shown on the HUD. The three highest EEA hourly
// PM2.5 bands share red. These are concentrations (µg/m³), not AQI scores.
export function weatherColor(metric, reading) {
  if (!Number.isFinite(reading)) return 'unknown';
  const n = Math.round(reading);
  if (metric === 'temperature') return n < 15 ? 'blue' : n <= 25 ? 'green' : n <= 28 ? 'yellow' : 'red';
  if (reading < 0) return 'unknown';
  if (metric === 'pm25') return n <= 5 ? 'green' : n <= 15 ? 'yellow' : n <= 50 ? 'orange' : 'red';
  if (metric === 'uv') {
    const uv = Math.round(reading * 10) / 10;
    return uv < 3 ? 'green' : uv < 6 ? 'yellow' : uv < 8 ? 'orange' : 'red';
  }
  return 'unknown';
}

function skyCondition(code, night, cloud = 0, rain = 0, hot = false) {
  if (thunder(code)) return ['Mưa dông', 'storm'];
  if (snowCodes.has(code)) return ['Tuyết rơi', 'snow'];
  if (rain || wetCode(code)) return ['Trời mưa', 'drizzle'];
  if (code === 45 || code === 48) return ['Sương mù', 'fog'];
  if (hot) return ['Nắng gắt', 'rays'];
  if (code === 3 || cloud >= 75) return ['Nhiều mây', night ? 'nightClouds' : 'clouds'];
  if (code === 2 || cloud > 25) return ['Có mây', night ? 'nightClouds' : 'weather'];
  return night ? ['Đêm quang', 'moon'] : ['Trời nắng', 'rays'];
}

function forecastDays(data, now) {
  const { daily, hourly } = data ?? {};
  if (!Array.isArray(daily?.time)) return [];
  // Open-Meteo already returns local dates. Never parse these strings in the device's time zone.
  const hours = new Map((Array.isArray(hourly?.time) ? hourly.time : []).map((stamp, i) => [stamp, i]));
  const days = [];
  for (let offset = 0; offset < 7; offset++) {
    const date = localTime(now + offset * 86400000).slice(0, 10);
    const d = daily.time.indexOf(date);
    if (d < 0) continue;
    const low = numeric(daily.temperature_2m_min?.[d]);
    const high = numeric(daily.temperature_2m_max?.[d]);
    if (low === null || high === null) continue;
    const sunrise = clock(daily.sunrise?.[d]), sunset = clock(daily.sunset?.[d]);
    const code = daily.weather_code?.[d];
    const [name, symbol] = code == null ? ['Chưa rõ', 'weather'] : skyCondition(code, false);
    const day = { date, low, high, probability: numeric(daily.precipitation_probability_max?.[d]),
      name, symbol, sunrise, sunset, hours: [] };
    for (let h = 0; h < 24; h++) {
      const time = String(h).padStart(2, '0') + ':00';
      const i = hours.get(date + 'T' + time);
      if (i === undefined) continue;
      const temp = numeric(hourly.temperature_2m?.[i]);
      const code = hourly.weather_code?.[i];
      const night = hourly.is_day?.[i] != null ? !hourly.is_day[i]
        : time < (sunrise || '06:00') || time >= (sunset || '18:00');
      const [name, symbol] = code == null ? ['Chưa rõ', night ? 'moon' : 'weather'] : skyCondition(code, night);
      day.hours.push({ time, temp, probability: numeric(hourly.precipitation_probability?.[i]), name, symbol });
    }
    days.push(day);
  }
  return days;
}

// PM2.5 is an hourly model estimate, not a reading from a local station.
// Match the provider's Hanoi hour rather than the phone's local time or the fetch time.
function airForHour(data, local) {
  const sample = data?.current;
  return typeof sample?.time === 'string' && sample.time.slice(0, 13) === local.slice(0, 13)
    && Number.isFinite(sample.pm2_5) && sample.pm2_5 >= 0;
}

export function weatherAt(saved, now = gameNow(), air) {
  const local = localTime(now);
  const age = now - saved?.at;
  const fresh = age >= 0 && age < 90 * minute;
  const updated = Number.isFinite(saved?.at) && saved.at > 0 && age >= 0 ? localTime(saved.at) : null;
  const data = updated ? saved.data : null;
  const day = data?.daily?.time?.indexOf?.(local.slice(0, 10)) ?? -1;
  const sunrise = clock(data?.daily?.sunrise?.[day]);
  const sunset = clock(data?.daily?.sunset?.[day]);
  const current = fresh ? data?.current : null;
  const time = local.slice(11);
  const night =
    sunrise && sunset
      ? time < sunrise || time >= sunset
      : current?.is_day != null
        ? !current.is_day
        : time < '06:00' || time >= '18:00';
  const code = current?.weather_code;
  const cloud = current?.cloud_cover ?? 0;
  const temp = current?.temperature_2m ?? null;
  const storm = thunder(code);
  const wet = wetCode(code) || storm;
  const mm = current?.precipitation ?? null;
  const uv = current?.uv_index >= 0 ? numeric(current.uv_index) : null;
  const pm25 = airForHour(air, local) ? air.current.pm2_5 : null;
  const rain = mm || (wet ? (storm ? 1.3 : 0.25) : 0);
  const hot = !night && !rain && (uv >= 8 || (temp >= 35 && cloud < 40));
  const hourly = data?.hourly;
  // Hourly precipitation is accumulated over the preceding hour.
  const hour = hourly?.time?.indexOf?.(localTime(now + 3600000).slice(0, 13) + ':00') ?? -1;
  const probability = fresh ? hourly?.precipitation_probability?.[hour] : null;
  const [name, symbol] = current ? skyCondition(code, night, cloud, rain, hot)
    : night ? ['Ban đêm', 'moon'] : ['Ban ngày', 'weather'];
  return {
    local,
    updated,
    days: forecastDays(data, now),
    night,
    hot,
    storm,
    rain,
    cloud,
    mm,
    temp,
    uv,
    pm25,
    airStamp: pm25 == null ? null : clock(air.current.time),
    code,
    name,
    symbol,
    probability,
    sunrise,
    sunset,
    wind: current?.wind_speed_10m ?? null,
    minutes: (current?.interval || 900) / 60,
    stamp: clock(data?.current?.time) || clock(updated),
    stale: !current || age >= 16 * minute
  };
}
const fmt = (number) => (number == null ? '—' : String(Math.round(number * 10) / 10).replace('.', ','));
export function describeWeather(w) {
  return [
    w.name + ' · ' + fmt(w.temp) + ' °C · UV ' + fmt(w.uv),
    w.pm25 == null ? 'Chưa có PM2.5 giờ này' : 'Bụi mịn PM2.5 · ' + fmt(w.pm25) + ' µg/m³ lúc ' + w.airStamp,
    'Mưa trong ' + w.minutes + ' phút qua · ' + fmt(w.mm) + ' mm',
    'Khả năng mưa giờ này · ' + fmt(w.probability) + '%',
    'Gió · ' + fmt(w.wind) + ' km/h',
    ...(w.sunrise && w.sunset ? ['Bình minh ' + w.sunrise + ' · Hoàng hôn ' + w.sunset] : []),
    w.stamp
      ? (w.stale ? 'Dữ liệu đã lưu lúc ' : 'Cập nhật lúc ') + w.stamp + ' · Giờ Hà Nội'
      : 'Đang dùng giờ Hà Nội. Chưa có dữ liệu thời tiết mới.'
  ];
}

export function watchWeather(onChange) {
  // Independent cache and retry windows let either source paint immediately.
  const forecast = {
    key: 'pocket-hanoi-forecast-v1', url: forecastURL,
    valid: data => Number.isFinite(data?.current?.temperature_2m) && Number.isFinite(data.current.weather_code)
      && data.daily?.temperature_2m_max?.length && data.hourly?.temperature_2m?.length,
    fresh: (saved, now) => now - saved.at < 15 * minute
      && saved.data.daily?.time?.[0] === localTime(now).slice(0, 10) && forecast.valid(saved.data)
  };
  const air = {
    key: 'pocket-hanoi-air-v1', url: airQualityURL,
    valid: (data, now) => airForHour(data, localTime(now)),
    fresh: (saved, now) => air.valid(saved.data, now)
  };
  const feeds = [forecast, air];
  let last;
  const byId = (id) => document.getElementById(id);
  function reading(id, value, text) {
    const node = byId(id);
    node.textContent = text;
    node.dataset.weatherColor = weatherColor(id, value);
  }
  function show() {
    const w = weatherAt(forecast.saved, gameNow(), air.saved?.data);
    // The modal needs a new active hour, sunrise/sunset, and freshness transitions.
    // The changing minute alone should not interrupt scrolling.
    const key = [forecast.saved?.at, w.local.slice(0, 13), w.night, w.stale, w.temp, w.uv, w.pm25].join('/');
    if (last === key) return;
    last = key;
    byId('skyIcon').innerHTML = weatherIcon(w.symbol);
    reading('temperature', w.temp, (w.temp == null ? '—' : Math.round(w.temp)) + '°C');
    reading('uv', w.uv, 'UV ' + fmt(w.uv));
    reading('pm25', w.pm25, 'PM2.5 ' + (w.pm25 == null ? '—' : Math.round(w.pm25)));
    byId('weather').dataset.stale = w.stale;
    byId('weather').title = 'Hà Nội · ' + describeWeather(w).join(' · ');
    onChange(w);
  }
  async function load(feed, now) {
    if (feed.pending || now < feed.retryAt ||
        (feed.saved && now >= feed.saved.at && feed.fresh(feed.saved, now))) return;
    feed.pending = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(feed.url, { signal: controller.signal, referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error('forecast');
      const data = await res.json();
      const at = gameNow();
      if (!feed.valid(data, at)) throw new Error('forecast');
      feed.saved = { at, data };
      try {
        localStorage.setItem(feed.key, JSON.stringify(feed.saved));
      } catch {}
    } catch {
      feed.retryAt = gameNow() + 3 * minute;
    } finally {
      feed.pending = false;
      clearTimeout(timeout);
    }
    show();
  }
  function refresh() {
    if (document.hidden) return;
    const now = gameNow();
    for (const feed of feeds) {
      try {
        const cached = JSON.parse(localStorage.getItem(feed.key));
        if (cached?.at > (feed.saved?.at || 0) && cached.at <= now && cached.data?.current)
          feed.saved = cached;
      } catch {}
    }
    show();
    if (navigator.onLine !== false) return Promise.all(feeds.map(feed => load(feed, now)));
  }
  document.addEventListener('visibilitychange', refresh);
  addEventListener('online', () => {
    for (const feed of feeds) feed.retryAt = 0;
    void refresh();
  });
  addEventListener('pageshow', refresh);
  setInterval(refresh, minute);
  void refresh();
}
