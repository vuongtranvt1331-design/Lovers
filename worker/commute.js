import { GAME_TIME_ZONE, MINUTE_MS, timestamp } from '../js/gameTime.js';
export { commuteMessage } from '../js/commuteMessage.js';

const hour = 60 * MINUTE_MS;
const hanoi = 'latitude=21.0285&longitude=105.8542&timezone=' + encodeURIComponent(GAME_TIME_ZONE) + '&forecast_days=2';
const weatherURL = 'https://api.open-meteo.com/v1/forecast?' + hanoi +
  '&hourly=temperature_2m,apparent_temperature,wind_speed_10m,precipitation_probability,weather_code,uv_index';
const airURL = 'https://air-quality-api.open-meteo.com/v1/air-quality?' + hanoi + '&hourly=pm2_5';

// Keep one pair of requests per cron run, even when two devices leave at different times.
function hourly(url, request, cache) {
  if (!cache.has(url)) cache.set(url, (async () => {
    try {
      const response = await request(url, { redirect:'error', signal:AbortSignal.timeout(5000) });
      if (response.ok) return (await response.json()).hourly;
    } catch { /* A missing air report must not block the weather reminder. */ }
    return null;
  })());
  return cache.get(url);
}

function sample(data, stamp, key, low = -80, high = 80) {
  const index = Array.isArray(data?.time) ? data.time.indexOf(stamp) : -1;
  const value = index >= 0 && Array.isArray(data[key]) ? data[key][index] : null;
  return Number.isFinite(value) && value >= low && value <= high ? value : null;
}

// nowMs is the scheduled notification time, not the actual (potentially late) cron tick.
export async function commuteForecast(nowMs, request = fetch, cache = new Map()) {
  if (timestamp(nowMs) === null) return null;
  const local = nowMs + hour + 7 * hour;
  const departure = new Date(local).toISOString();
  const at = departure.slice(0, 13) + ':00';
  const h = Number(departure.slice(11, 13)), m = departure.slice(14, 16);
  // Open-Meteo stamps hourly UV, precipitation and rain codes at the END
  // of their interval. Temperature, wind and PM2.5 are instantaneous.
  const end = new Date(local + hour).toISOString().slice(0, 13) + ':00';
  const [weather, air] = await Promise.all([hourly(weatherURL, request, cache), hourly(airURL, request, cache)]);
  const temp = sample(weather, at, 'temperature_2m');
  if (temp === null) return null;
  return {
    time: h + 'h' + (m === '00' ? '' : m), temp,
    feelsLike: sample(weather, at, 'apparent_temperature') ?? temp,
    wind: sample(weather, at, 'wind_speed_10m', 0, 500),
    rainChance: sample(weather, end, 'precipitation_probability', 0, 100),
    code: sample(weather, end, 'weather_code', 0, 99),
    uv: sample(weather, end, 'uv_index', 0, 40),
    pm25: sample(air, at, 'pm2_5', 0, 5000),
    eveningTemp: h >= 12 && h < 18 ? sample(weather, at.slice(0, 10) + 'T19:00', 'temperature_2m') : null
  };
}
