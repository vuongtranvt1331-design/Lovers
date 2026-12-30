import { journal } from './journal.js';
import { ACTIVITY_TITLES, canSelectActivity } from '../js/catalog.js';
import { FocusState } from '../js/state.js';
import { PocketDB } from '../js/db.js';
import { gameNow, syncGameClock } from '../js/gameTime.js';

export const zones = { home: 'Nhà', park: 'Công viên', school: 'Chỗ làm', town: 'Ra ngoài', garden: 'Vườn' };
export const profiles = ['ppa', 'tbv'];
const library = {
  home: {
    sofa: {
      home_idle: 'relax',
      home_bed_rot: 'phone',
      home_gaming: 'play',
      home_football: 'football',
      home_play_with_cofi: 'cofi'
    },
    bed: { home_sleeping: 'sleep', home_nap: 'sleep' },
    bath: { home_morning: 'wash', home_showering: 'shower', home_laundry: 'laundry' },
    kitchen: { home_cooking: 'cook', home_eating: 'eat', home_chores: 'clean' },
    desk: { home_desk_work: 'type', home_welding: 'weld' },
    books: { home_studying: 'read', home_french_studying: 'read' }
  },
  park: {
    bench: { out_bench: 'sit' },
    track: { out_walking: 'walk', out_running: 'run' },
    gym: { out_gym: 'exercise' },
    picnic: { social_dining: 'eat' }
  },
  school: {
    classroom: { work_teaching: 'teach' },
    library: { work_bored_staring: 'bored' },
    desks: {
      work_locked_in: 'type',
      work_fake_working: 'phone',
      work_counting_down: 'sit'
    },
    meeting: { work_meeting: 'read' },
    cafe: { work_coffee_escape: 'coffee' }
  },
  town: {
    study: { out_going_to_school: 'read' },
    shop: { out_errand: 'idle' },
    coffee: { social_cafe: 'coffee' },
    porch: { travel_hometown: 'chat' },
    car: { travel_driving_long: 'scooter' }
  }
};
// A menu belongs to an area. An animation can still need a separate seat
// and props within that area, even when its neighbour is already in use.
const destinations = { home_eating: 'dining', home_welding: 'workshop' };
const activities = {};
for (const [zone, locations] of Object.entries(library)) {
  for (const [area, options] of Object.entries(locations)) {
    for (const [id, action] of Object.entries(options)) {
      const spot = destinations[id] ?? area;
      activities[id] = { id, zone, area, spot, action, title: ACTIVITY_TITLES.get(id) };
    }
  }
}
export function optionsFor(zone, area, profile) {
  return (area ? Object.keys(library[zone]?.[area] ?? {}) : Object.values(library[zone] ?? {}).flatMap(Object.keys))
    .filter((id) => canSelectActivity(profile, id))
    .map((id) => activities[id]);
}

// Rebuild on room or orientation changes. One marker sits between the
// furnishings, independent of which profile is using the menu.
export function activityAreas(zone, spots) {
  const byId = new Map(spots.map(s => [s.id, s]));
  const areas = [];
  for (const spot of spots) {
    const menu = library[zone]?.[spot.id];
    if (!menu) continue;
    const ids = new Set(Object.keys(menu).map(id => activities[id].spot));
    const points = [...ids].map(id => byId.get(id).at);
    const at = spot.at.map((_, axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length);
    areas.push({id: spot.id, name: spot.name, at, grouped: ids.size > 1});
  }
  return areas;
}
const profileKey = 'pocket-focus-profile';
export function getProfile() {
  let saved;
  try { saved = sessionStorage.getItem(profileKey) ?? localStorage.getItem(profileKey); } catch {}
  return profiles.includes(saved) ? saved : 'ppa';
}
export function rememberProfile(id) {
  try { localStorage.setItem(profileKey, id); } catch {}
  try {
    sessionStorage.setItem(profileKey, id);
  } catch {}
}

export function session(notify, changed, currentProfile = getProfile) {
  const players = {};
  const known = new Set();
  let started = false, resolveReady;
  const ready = new Promise(resolve => { resolveReady = resolve; });
  let status = 'connecting';
  let lastError = null;
  let syncing = null;
  let unavailableSince = null, warning, warned = false;
  let store;
  try { store = localStorage; } catch {}
  const url = new URL(location.href);
  const demo = ['127.0.0.1','localhost'].includes(url.hostname) && url.searchParams.get('emulator') === '1';
  const prefix = 'pocket-3d:' + (demo ? 'demo:' : 'shared:') + 'queue:';
  const online = () => status === 'online' && navigator.onLine !== false;
  const log = journal({ store, prefix, db: PocketDB, state: FocusState, online, notify });
  const initialTime = gameNow();

  function connection() {
    if (online()) {
      clearTimeout(warning);
      warned = false;
      unavailableSince = null;
      return;
    }
    if (unavailableSince !== null) return;
    unavailableSince = gameNow();
    warning = setTimeout(() => {
      if (online()) return;
      warned = true;
      log.error(currentProfile(),status === 'connecting' ? 'timeout' : status === 'offline' ? 'offline' : 'connection');
      notify('Chưa kết nối được phòng chung. Hoạt động sẽ tự đồng bộ khi có mạng.');
    }, 5000);
  }
  function use(id, activity, start) {
    const item = (canSelectActivity(id, activity) && activities[activity]) || activities.home_idle;
    const old = players[id];
    players[id] = {
      ...item,
      start: start || initialTime,
      entered: !resolveReady && old ? (old.id === item.id ? old.entered : performance.now()) : -1000
    };
  }
  function applyRoom(settled = false) {
    const { users } = FocusState.data;
    const waiting = log.pending();
    const now = gameNow();
    for (const id of profiles) {
      const u = users[id];
      const latest = waiting.findLast(r => r.owner === id);
      const due = (u.activitySchedule ?? []).findLast(entry => entry.startsAt <= now);
      if (latest && latest.at >= (due?.startsAt ?? u.lastActivityTimestamp ?? 0)) use(id, latest.activity, latest.at);
      else if (due) use(id, due.activity, due.startsAt);
      else use(id, u.currentActivity, u.startTime ?? u.idleStartedAt);
    }
    // A connecting snapshot may be old. Wait for the server transaction unless
    // offline is confirmed and each profile has a real cache entry or command.
    const offline = status === 'offline' || navigator.onLine === false;
    if (resolveReady && (settled || offline)
      && profiles.every(id => known.has(id) || waiting.some(r => r.owner === id))) {
      resolveReady(players);
      resolveReady = null;
    }
    changed();
  }
  function refresh(force = false) {
    if (syncing || !online()) return syncing;
    syncing = Promise.resolve().then(() => sync(force)).finally(() => {
      syncing = null;
      changed();
    });
    changed();
    return syncing;
  }
  async function sync(force) {
    try {
      const queued = log.pending().length > 0;
      // Replay commands before settlement. Diagnostic-only uploads can wait
      // for the next tick instead of blocking the first frame on a slow link.
      if (queued || !resolveReady) await log.flush();
      if (!online() || log.pending().length) return;
      if (!resolveReady && !force && !queued && FocusState.nextRefreshAt() > gameNow()) return;
      // This also loads legacy user documents or creates both real profiles
      // when the server has explicitly confirmed the room does not yet exist.
      const updated = await FocusState.refresh();
      if (FocusState.persisted) for (const id of profiles) known.add(id);
      lastError = null;
      if (resolveReady || updated || force || queued) applyRoom(online() && !log.pending().length);
    } catch (error) {
      lastError = error?.code || error?.message || 'sync';
      console.error('Pocket Space sync error:', lastError);
      log.error(currentProfile(), 'sync');
      if (!online()) connection();
    }
  }
  function tick(waking = false) {
    if (document.hidden) return;
    if (online()) {
      void refresh(waking);
    } else {
      if (FocusState.nextRefreshAt() <= gameNow()) applyRoom();
      if (navigator.onLine !== false && (waking || warned || status !== 'connecting')) void PocketDB.reconnect().catch(() => {});
    }
  }
  function start() {
    if (started) return ready;
    started = true;
    for (const id of profiles) use(id, 'home_idle');
    for (const r of log.pending()) use(r.owner, r.activity, r.at);
    PocketDB.onError?.(code => log.error(currentProfile(),code));
    PocketDB.subscribe((feed) => {
      const was = status;
      status = feed.status;
      lastError = feed.error ? (feed.error.code || feed.error.message || 'connection') : (status === 'online' ? null : lastError);
      connection();
      let applied = false;
      if (feed.raw) {
        applied = FocusState.applyRemote(feed.raw);
        if (applied) {
          known.clear();
          for (const id of profiles) {
            if (canSelectActivity(id, feed.raw.users?.[id]?.currentActivity)) known.add(id);
          }
        }
      }
      if (applied || (resolveReady && (status === 'offline' || navigator.onLine === false))) applyRoom();
      else if (status !== was) changed();
      if (online() && was !== 'online') void refresh(true);
    });
    void PocketDB.start().catch(() => {});
    setInterval(() => tick(false), 10000);
    document.addEventListener('visibilitychange', async () => {
      if (document.hidden) return;
      await syncGameClock();
      tick(true);
    });
    addEventListener('online', () => {
      if (!online()) void PocketDB.reconnect().catch(() => {});
      else void syncGameClock().then(() => refresh(true));
    });
    addEventListener('storage', e => {
      if (e.key?.startsWith(prefix)) applyRoom();
    });
    return ready;
  }
  function keep(id, item, now, version) {
    log.queue(id, item.id, now, version);
    applyRoom();
    if (online()) void refresh(true);
    return true;
  }
  // Resolve the owner here, once per command. A location can never target a partner or a group.
  async function choose(item) {
    const id = currentProfile();
    if (!profiles.includes(id) || !canSelectActivity(id, item?.id)) return false;
    if (item.id === players[id].id) return true;
    const now = gameNow();
    const version = known.has(id) ? FocusState.data.users[id].sessionVersion : null;
    if (!online() || log.pending(id).length) return keep(id, item, now, version);
    let ok;
    try {
      ok = await FocusState.changeActivity(id, item.id, now, version ?? undefined);
    } catch (error) {
      log.error(id, 'activity');
      if (status === 'offline' || navigator.onLine === false || ['unavailable','deadline-exceeded'].includes(error.code))
        return keep(id, item, now, version);
      throw error;
    }
    applyRoom();
    if (!ok && players[id].id !== item.id)
      throw new Error('Hoạt động đã thay đổi trên máy khác. Vui lòng chọn lại.');
    return true;
  }
  function scheduleOf(id) {
    const user = FocusState.data?.users?.[id];
    const now = gameNow();
    const entries = (user?.activitySchedule ?? [])
      .filter(entry => entry.startsAt > now)
      .map(entry => ({
        ...entry,
        title: ACTIVITY_TITLES.get(entry.activity) || entry.activity
      }));
    const anchorAt = entries.length ? (user?.scheduleAnchorAt ?? null) : null;
    return { anchorAt, entries };
  }
  async function schedule(item, slot) {
    const id = currentProfile();
    if (!profiles.includes(id) || !canSelectActivity(id, item?.id) || ![1, 2].includes(slot)) return false;
    if (!online()) throw new Error('Cần có mạng để đặt lịch hàng chờ.');
    const now = gameNow();
    const user = FocusState.data?.users?.[id];
    const existingAnchor = user?.activitySchedule?.length && user.scheduleAnchorAt ? user.scheduleAnchorAt : null;
    if (existingAnchor && existingAnchor + slot * 3600000 <= now) await refresh(true);
    const freshUser = FocusState.data?.users?.[id];
    const instant = gameNow();
    const anchorAt = freshUser?.activitySchedule?.length && freshUser.scheduleAnchorAt ? freshUser.scheduleAnchorAt : instant;
    const startsAt = anchorAt + slot * 3600000;
    const existing = freshUser?.activitySchedule?.find(entry => entry.slot === slot);
    if (existing?.activity === item.id && existing.startsAt === startsAt) return true;
    const expectedVersion = known.has(id) ? freshUser?.scheduleVersion : undefined;
    const ok = await FocusState.scheduleActivity(id, item.id, startsAt, slot, anchorAt, instant, expectedVersion);
    applyRoom();
    if (!ok) throw new Error('Lịch hàng chờ vừa thay đổi. Hãy thử lại nhé.');
    return true;
  }
  async function cancelSchedule(slot) {
    const id = currentProfile();
    if (!profiles.includes(id) || ![1, 2].includes(slot)) return false;
    if (!online()) throw new Error('Cần có mạng để hủy lịch hàng chờ.');
    const freshUser = FocusState.data?.users?.[id];
    const expectedVersion = known.has(id) ? freshUser?.scheduleVersion : undefined;
    const ok = await FocusState.cancelScheduledActivity(id, slot, gameNow(), expectedVersion);
    applyRoom();
    if (!ok) throw new Error('Lịch này đã thay đổi hoặc hết hạn.');
    return true;
  }
  async function reconnect() {
    if (navigator.onLine === false) return false;
    try {
      await PocketDB.reconnect();
      if (online()) await refresh(true);
      return online() && !resolveReady && !lastError;
    } catch {
      return false;
    }
  }
  return {
    players,
    ready,
    get isReady() { return !resolveReady; },
    recordError: code => log.error(currentProfile(), code),
    start,
    reconnect,
    choose,
    scheduleOf,
    schedule,
    cancelSchedule,
    get status() {
      return status;
    },
    get lastError() {
      return lastError;
    },
    get syncing() {
      return Boolean(syncing);
    },
    get pending() {
      return log.pending().length;
    }
  };
}
