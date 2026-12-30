export const GAME_TIME_ZONE = 'Asia/Ho_Chi_Minh';
export const MINUTE_MS = 60_000;
export const DAY_MS = 24 * 60 * MINUTE_MS;
const VIETNAM_OFFSET_MS = 7 * 60 * MINUTE_MS;

// Only the game clock is corrected. Keep Date, Firebase and animation clocks intact.
let sample;
let pending;
export function gameNow() {
  const wall = Date.now();
  if (!sample) return wall;
  const elapsed = Math.round(performance.now() - sample.tick);
  // Protect live sessions from a manual clock jump. On wake we also resample
  // because performance.now() can pause while a phone sleeps.
  return sample.server + (Math.abs(wall - sample.wall - elapsed) > 30000 ? elapsed : wall - sample.wall);
}

export function syncGameClock() {
  if (pending) return pending;
  if (globalThis.navigator?.onLine === false) return Promise.resolve(false);
  pending = sampleTime().finally(() => { pending = null; });
  return pending;
}

async function sampleTime() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2400);
  try {
    // A HEAD request skips the offline GET cache and carries no room data.
    const start = performance.now();
    const response = await fetch('./sw.js?clock=' + Math.floor(start), {
      method: 'HEAD', cache: 'no-store', credentials: 'omit', redirect: 'error', signal: controller.signal
    });
    const tick = performance.now();
    const wall = Date.now();
    const date = Date.parse(response.headers.get('date'));
    const age = Number(response.headers.get('age'));
    if (!response.ok || !Number.isFinite(date) || !Number.isFinite(age) || age < 0 || age > 5
        || tick - start > 2500 || controller.signal.aborted) return false;
    const server = date + Math.round(age * 1000 + 500 + (tick - start) / 2);
    sample = { wall, tick, server: Math.abs(server - wall) < 2000 ? wall : server };
    return true;
  } catch {
    // An unavailable time source must not prevent an offline launch.
    return false;
  } finally { clearTimeout(timer); }
}

export function timestamp(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= Date.UTC(9999, 11, 30)
    ? value : null;
}

export function today(epoch = gameNow()) {
  return new Date((timestamp(epoch) ?? gameNow()) + VIETNAM_OFFSET_MS).toISOString().slice(0, 10);
}

export function dateStart(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const [year, month, day] = key.split('-').map(Number);
  if (year < 1970) return null;
  const result = Date.UTC(year, month - 1, day) - VIETNAM_OFFSET_MS;
  if (result < 0 || timestamp(result) === null || today(result) !== key) return null;
  return result;
}

export function offsetDay(key, offset) {
  const start = dateStart(key);
  if (start === null || !Number.isInteger(offset)) return null;
  const result = start + offset * DAY_MS;
  return timestamp(result) === null ? null : today(result);
}

export const nextDay = key => offsetDay(key, 1);

// Keep the actual session start for history and optimistic locking.
export function elapsedToday(start, now = gameNow()) {
  if (timestamp(start) === null) return 0;
  return Math.max(0, Math.min(now - start, (now + VIETNAM_OFFSET_MS) % DAY_MS));
}

export function isChristmasSeason(epoch = gameNow()) {
  return today(epoch).slice(5, 7) === '12';
}
