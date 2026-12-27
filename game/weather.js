import { weatherIcon } from './weatherIcons.js';

export const forecastURL =
  'https://api.open-meteo.com/v1/forecast?latitude=21.0285&longitude=105.8542&timezone=Asia%2FHo_Chi_Minh&forecast_days=7'
  + '&current=temperature_2m,precipitation,is_day,weather_code,cloud_cover,uv_index,wind_speed_10m'
  + '&hourly=temperature_2m,weather_code,is_day,precipitation_probability'
  + '&daily=weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max,sunrise,sunset';
const CACHE = 'pocket-hanoi-forecast-v1';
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
  const at = Date.now();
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

export function weatherAt(saved, now = Date.now()) {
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
  const uv = current?.uv_index ?? null;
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
  let saved,
    last,
    pending = false,
    retryAt = 0;
  const byId = (id) => document.getElementById(id);
  function show() {
    const w = weatherAt(saved);
    // The modal needs a new active hour, sunrise/sunset, and freshness transitions.
    // The changing minute alone should not interrupt scrolling.
    const key = [saved?.at, w.local.slice(0, 13), w.night, w.stale, w.temp, w.uv].join('/');
    if (last === key) return;
    last = key;
    byId('skyIcon').innerHTML = weatherIcon(w.symbol);
    byId('temperature').textContent = (w.temp == null ? '—' : Math.round(w.temp)) + '°C';
    byId('uv').textContent = 'UV ' + fmt(w.uv);
    byId('weather').dataset.stale = w.stale;
    byId('weather').title = 'Hà Nội · ' + describeWeather(w).join(' · ');
    onChange(w);
  }
  async function refresh() {
    if (document.hidden) return;
    const now = Date.now();
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE));
      if (cached?.at > 0 && cached.at <= now && cached.at > (saved?.at || 0) && cached.data?.current)
        saved = cached;
    } catch {}
    show();
    if (
      pending ||
      now < retryAt ||
      navigator.onLine === false ||
      (saved && now >= saved.at && now - saved.at < 15 * minute
        && saved.data.daily?.time?.[0] === localTime(now).slice(0, 10)
        && saved.data.daily?.temperature_2m_max?.length && saved.data.hourly?.temperature_2m?.length)
    )
      return;
    pending = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(forecastURL, { signal: controller.signal, referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error('forecast');
      const data = await res.json();
      if (!Number.isFinite(data.current?.temperature_2m) || !Number.isFinite(data.current?.weather_code)
        || !data.daily?.temperature_2m_max?.length || !data.hourly?.temperature_2m?.length)
        throw new Error('forecast');
      saved = { at: Date.now(), data };
      try {
        localStorage.setItem(CACHE, JSON.stringify(saved));
      } catch {}
    } catch {
      retryAt = Date.now() + 3 * minute;
    } finally {
      pending = false;
      clearTimeout(timeout);
    }
    show();
  }
  document.addEventListener('visibilitychange', refresh);
  addEventListener('online', () => {
    retryAt = 0;
    void refresh();
  });
  addEventListener('pageshow', refresh);
  setInterval(refresh, minute);
  void refresh();
}
