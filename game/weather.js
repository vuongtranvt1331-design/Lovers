import { icon } from './icons.js?v=pocket-3d-4';

export const forecastURL =
  'https://api.open-meteo.com/v1/forecast?latitude=21.0285&longitude=105.8542&timezone=Asia%2FHo_Chi_Minh&forecast_days=2&current=temperature_2m,precipitation,is_day,weather_code,cloud_cover,uv_index,wind_speed_10m&hourly=precipitation,precipitation_probability&daily=sunrise,sunset';
const CACHE = 'pocket-hanoi-forecast-v1';
const minute = 60000;
const localTime = (now) => new Date(now + 7 * 3600000).toISOString().slice(0, 16);

function skyCondition({ storm, rain, hot, current, night, code, cloud }) {
  if (storm) return ['Mưa dông', 'storm'];
  if (rain) return ['Trời mưa', 'drizzle'];
  if (hot) return ['Nắng gắt', 'rays'];
  if (!current) return night ? ['Ban đêm', 'moon'] : ['Ban ngày', 'weather'];
  if (code === 45 || code === 48) return ['Sương mù', 'clouds'];
  if (cloud >= 75) return ['Nhiều mây', 'clouds'];
  if (night) return ['Đêm quang', 'moon'];
  return cloud > 25 ? ['Có mây', 'weather'] : ['Trời nắng', 'rays'];
}

export function weatherAt(saved, now = Date.now()) {
  const local = localTime(now);
  const age = now - saved?.at;
  const fresh = age >= 0 && age < 90 * minute;
  const data = saved?.data;
  const day = data?.daily?.time?.indexOf(local.slice(0, 10)) ?? -1;
  const sunrise = data?.daily?.sunrise?.[day]?.slice(11, 16);
  const sunset = data?.daily?.sunset?.[day]?.slice(11, 16);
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
  const storm = [95, 96, 99].includes(code);
  const wet = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || storm;
  const mm = current?.precipitation ?? null;
  const uv = current?.uv_index ?? null;
  const rain = mm || (wet ? (storm ? 1.3 : 0.25) : 0);
  const hot = !night && !rain && (uv >= 8 || (temp >= 35 && cloud < 40));
  const hourly = data?.hourly;
  // Hourly precipitation is accumulated over the preceding hour.
  const hour = hourly?.time?.indexOf(localTime(now + 3600000).slice(0, 13) + ':00') ?? -1;
  const probability = fresh ? hourly?.precipitation_probability?.[hour] : null;
  const [name, symbol] = skyCondition({ storm, rain, hot, current, night, code, cloud });
  return {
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
    stamp: current?.time?.slice(11, 16),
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
    const key = JSON.stringify(w);
    if (last === key) return;
    last = key;
    byId('skyIcon').innerHTML = icon(w.symbol);
    byId('temperature').textContent = (w.temp == null ? '—' : Math.round(w.temp)) + '°C';
    byId('rain').textContent = fmt(w.mm) + ' mm';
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
      (saved && now >= saved.at && now - saved.at < 15 * minute)
    )
      return;
    pending = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(forecastURL, { signal: controller.signal, referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error('forecast');
      const data = await res.json();
      if (!Number.isFinite(data.current?.temperature_2m) || !Number.isFinite(data.current?.weather_code))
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
