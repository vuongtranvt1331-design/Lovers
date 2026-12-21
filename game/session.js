import { ACTIVITY_TITLES, canSelectActivity } from '../js/catalog.js?v=pocket-3d-3';
import { FocusState } from '../js/state.js?v=pocket-3d-3';
import { PocketDB } from '../js/db.js?v=pocket-3d-3';

export const zones = { home: 'Nhà', park: 'Công viên', school: 'Trường học', town: 'Phố nhỏ', garden: 'Vườn' };
export const profiles = ['ppa', 'tbv'];
const library = {
  home: {
    sofa: {
      home_idle: 'sit',
      home_bed_rot: 'phone',
      home_gaming: 'play',
      home_football: 'football',
      home_play_with_cofi: 'cofi'
    },
    bed: { home_sleeping: 'sleep', home_nap: 'sleep' },
    bath: { home_morning: 'wash' },
    kitchen: { home_cooking: 'cook', home_chores: 'clean' },
    desk: { home_desk_work: 'type' },
    books: { home_studying: 'read', home_french_studying: 'read' },
    dining: { home_eating: 'eat' }
  },
  park: {
    pond: { out_lake: 'chat' },
    bench: { out_bench: 'sit' },
    track: { out_walking: 'walk', out_running: 'run' },
    gym: { out_gym: 'exercise' },
    picnic: { social_dining: 'eat' }
  },
  school: {
    classroom: { work_teaching: 'teach' },
    library: { out_going_to_school: 'read' },
    desks: {
      work_locked_in: 'type',
      work_bored_staring: 'bored',
      work_fake_working: 'phone',
      work_counting_down: 'sit'
    },
    meeting: { work_meeting: 'read' },
    cafe: { work_coffee_escape: 'coffee' }
  },
  town: {
    shop: { out_errand: 'idle' },
    coffee: { social_cafe: 'coffee' },
    porch: { travel_hometown: 'chat' },
    car: { travel_driving_long: 'scooter', out_heading_home: 'scooter' }
  }
};
const activities = {};
for (const [zone, locations] of Object.entries(library)) {
  for (const [spot, options] of Object.entries(locations)) {
    for (const [id, action] of Object.entries(options)) {
      activities[id] = { id, zone, spot, action, title: ACTIVITY_TITLES.get(id) };
    }
  }
}
export function optionsFor(zone, spot, profile) {
  return Object.keys(library[zone][spot])
    .filter((id) => canSelectActivity(profile, id))
    .map((id) => activities[id]);
}
const profileKey = 'pocket-focus-profile';
const localKey = (id) => 'pocket-3d-local-' + id;
const modeKey = 'pocket-3d-mode';
function read(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
const hosted = !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && location.protocol === 'https:';
export const cloud = read(modeKey, hosted ? 'online' : 'local') === 'online';
export function toggleMode() {
  if (!save(modeKey, cloud ? 'local' : 'online')) return false;
  location.reload();
  return true;
}
export function getProfile() {
  let saved = read(profileKey);
  try {
    saved = sessionStorage.getItem(profileKey) ?? saved;
  } catch {}
  return profiles.includes(saved) ? saved : 'ppa';
}
export function rememberProfile(id) {
  save(profileKey, id);
  try {
    sessionStorage.setItem(profileKey, id);
  } catch {}
}

export function session(notify, changed) {
  const players = {};
  let status = cloud ? 'connecting' : 'local';
  let syncing = false;
  const initialTime = Date.now();
  function use(id, activity, start) {
    const item = (canSelectActivity(id, activity) && activities[activity]) || activities.home_idle;
    const old = players[id];
    players[id] = {
      ...item,
      start: start || initialTime,
      entered: old ? (old.id === item.id ? old.entered : performance.now()) : -1000
    };
  }
  function loadLocal(id) {
    let record;
    try {
      record = JSON.parse(read(localKey(id), 'null'));
    } catch {}
    use(id, record?.activity, record?.start);
    if (!record) save(localKey(id), JSON.stringify({ activity: 'home_idle', start: initialTime }));
  }
  function applyRoom() {
    const { users } = FocusState.data;
    for (const id of profiles) {
      const u = users[id];
      use(id, u.currentActivity, u.startTime ?? u.idleStartedAt);
    }
    changed();
  }
  async function refresh(force = false) {
    if (status !== 'online' || syncing || (!force && FocusState.nextRefreshAt() > Date.now())) return;
    syncing = true;
    try {
      await FocusState.refresh();
      applyRoom();
    } catch {
      notify('Chưa thể đồng bộ. Kiểm tra kết nối trong menu tạm dừng.');
    } finally {
      syncing = false;
    }
  }
  function start() {
    if (!cloud) {
      for (const id of profiles) loadLocal(id);
      addEventListener('storage', (e) => {
        const id = profiles.find((role) => localKey(role) === e.key);
        if (id) {
          loadLocal(id);
          changed();
        }
      });
      return;
    }
    for (const id of profiles) use(id, 'home_idle');
    PocketDB.subscribe((feed) => {
      const was = status;
      status = feed.status;
      if (feed.raw && FocusState.applyRemote(feed.raw)) applyRoom();
      if (status === 'online' && was !== 'online') void refresh(true);
      if (was !== status && ['error', 'offline'].includes(status))
        notify('Mất kết nối. Có thể chuyển sang chơi trên máy trong menu.');
    });
    void PocketDB.start().catch(() => {});
    setInterval(() => {
      if (!document.hidden) void refresh();
    }, 10000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void refresh();
    });
  }
  async function choose(id, item) {
    if (!canSelectActivity(id, item.id)) return false;
    if (item.id === players[id].id) return true;
    const now = Date.now();
    if (cloud) {
      if (status !== 'online') throw new Error('Chưa kết nối phòng chung. Hãy thử lại hoặc chọn chơi trên máy.');
      const version = FocusState.data.users[id].sessionVersion;
      const ok = await FocusState.changeActivity(id, item.id, now, version);
      applyRoom();
      if (!ok && players[id].id !== item.id)
        throw new Error('Hoạt động đã thay đổi trên máy khác. Vui lòng chọn lại.');
    } else {
      const saved = save(localKey(id), JSON.stringify({ activity: item.id, start: now }));
      use(id, item.id, now);
      changed();
      if (!saved) notify('Trình duyệt chỉ giữ phiên này tới khi đóng trang.');
    }
    return true;
  }
  return {
    players,
    start,
    choose,
    get status() {
      return status;
    }
  };
}
