import { createWorld } from './world.js';
import { icon } from './icons.js';
import { bindNotebook } from './notebook.js';
import { watchWeather, describeWeather, weatherAt } from './weather.js';
import { createAtmosphere } from './atmosphere.js';
import { bindTree } from './treePanel.js';
import { cloud, getProfile, optionsFor, profiles, rememberProfile, session, toggleMode, zones } from './session.js';
import { AudioEngine } from '../js/audio.js?v=pocket-3d-3';

const el = (id) => document.getElementById(id);
const canvas = el('scene'),
  modal = el('panel'),
  choices = el('choices'),
  notebook = el('notesDrawer');
const rotate = matchMedia('(orientation: portrait) and (max-width: 1024px)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let profile = getProfile(),
  zone,
  spots,
  view,
  sound = true,
  busy = false,
  menu = '',
  toastTimer;
let lastTick = 0,
  time = 0,
  request = 0,
  currentSpot;
let atmosphere,
  tree,
  weather = weatherAt(),
  volume = 0.7,
  effects = true;
const markers = new Map(),
  labels = new Map();
let initialCloudView = cloud;
const room = session(notify, () => {
  if (initialCloudView && room.status === 'online') {
    initialCloudView = false;
    if (zone !== players[profile].zone && !modal.open) switchZone(players[profile].zone);
  }
  changed();
});
const players = room.players;
const bond = document.createElement('div');
bond.id = 'bond';
bond.innerHTML = icon('heart');
const pointers = new Map();

function notify(message) {
  const toast = el('toast');
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(() => (toast.hidden = true), 2750);
}
function play(name = 'pop') {
  if (sound) void AudioEngine[name]();
}
function elapsed(player) {
  const min = Math.max(0, Math.floor((Date.now() - player.start) / 60000));
  if (!min) return 'Vừa bắt đầu';
  return (min >= 60 ? Math.floor(min / 60) + ' giờ ' : '') + (min % 60 ? (min % 60) + ' phút' : '');
}
function button(caption, click, style = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = style;
  b.setAttribute('aria-label', caption);
  b.addEventListener('click', click);
  return b;
}
function portrait(id) {
  const img = new Image();
  img.src = view.faces[id];
  img.alt = '';
  img.className = 'portrait ' + id;
  return img;
}
function showMenu(title, kind) {
  pointers.clear();
  atmosphere.pause();
  el('panelTitle').textContent = title;
  choices.replaceChildren();
  menu = kind;
  modal.dataset.menu = kind;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  schedule();
}
function dismiss() {
  if (!busy) modal.close();
}
function choice(title, detail, callback, active = false, graphic = null) {
  const b = button(title, callback, 'choice' + (active ? ' active' : ''));
  if (graphic) b.append(graphic);
  const name = document.createElement('span');
  name.textContent = title;
  if (detail) {
    const desc = document.createElement('small');
    desc.textContent = detail;
    name.append(desc);
  }
  b.append(name);
  b.insertAdjacentHTML('beforeend', icon(active ? 'check' : 'arrow'));
  choices.append(b);
  return b;
}
function hint(text) {
  const p = document.createElement('p');
  p.textContent = text;
  choices.append(p);
  return p;
}
function chooseProfile(id) {
  profile = id;
  rememberProfile(id);
  dismiss();
  switchZone(players[profile].zone);
  play('chime');
}
function profilePanel() {
  showMenu('Chọn nhân vật', 'switch');
  for (const id of profiles) {
    const p = players[id];
    choice(
      id.toUpperCase(),
      zones[p.zone] + ' · ' + p.title + ' · ' + elapsed(p),
      () => chooseProfile(id),
      id === profile,
      portrait(id)
    );
  }
}
function travelPanel() {
  showMenu('Đi đâu tiếp theo?', 'travel');
  for (const [key, title] of Object.entries(zones)) {
    const graphic = document.createElement('span');
    graphic.innerHTML = icon(key);
    const names = profiles.filter((id) => players[id].zone === key).map((id) => id.toUpperCase());
    choice(
      title,
      names.join(' & '),
      () => {
        dismiss();
        switchZone(key);
        play();
      },
      zone === key,
      graphic
    );
  }
}
function pause() {
  showMenu('Pocket Space', 'pause');
  choice('Tiếp tục', null, dismiss, true);
  const p = players[profile];
  const switcher = choice(
    'Đổi nhân vật',
    profile.toUpperCase() + ' · ' + zones[p.zone] + ' · ' + p.title,
    profilePanel,
    false,
    portrait(profile)
  );
  switcher.id = 'switch';
  const audio = document.createElement('div');
  audio.className = 'choice mixer';
  audio.innerHTML =
    '<button id="sound" aria-label="Âm thanh"></button><label for="volume">Âm thanh</label><input id="volume" type="range" min="0" max="100" step="1"><output for="volume"></output>';
  choices.append(audio);
  const level = el('volume');
  function showLevel() {
    const gain = sound ? volume : 0;
    AudioEngine.setLevel(gain);
    level.value = Math.round(gain * 100);
    audio.querySelector('output').textContent = level.value + '%';
    el('sound').innerHTML = icon(sound ? 'sound' : 'mute');
    el('sound').setAttribute('aria-pressed', String(sound));
    try {
      localStorage.setItem('pocket-3d-sound', sound ? 'on' : 'off');
      localStorage.setItem('pocket-3d-volume', String(volume));
    } catch {}
  }
  el('sound').onclick = () => {
    sound = !sound;
    showLevel();
    play('chime');
  };
  level.oninput = () => {
    sound = level.valueAsNumber > 0;
    if (sound) volume = level.valueAsNumber / 100;
    showLevel();
  };
  level.onchange = () => play('chime');
  showLevel();
  const cog = document.createElement('span');
  cog.innerHTML = icon('settings');
  choice('Cài đặt game', null, settings, false, cog);
  choice('Cách chơi', null, help);
  choice('Pocket Space 2D', 'Bonsai, ghi chú, nhiệm vụ và lịch sử trên Firebase', () => {
    location.href = './classic.html' + location.search;
  });
}
function settings() {
  showMenu('Cài đặt game', 'settings');
  choice(
    'Hiệu ứng thời tiết',
    effects ? 'Đang bật · Mưa, sấm sét và tia nắng' : 'Đang tắt · Vẫn giữ ngày và đêm',
    () => {
      effects = !effects;
      try {
        localStorage.setItem('pocket-3d-effects', effects ? 'on' : 'off');
      } catch {}
      settings();
      play();
    },
    effects
  );
  if (document.fullscreenEnabled) {
    choice(document.fullscreenElement ? 'Thoát toàn màn hình' : 'Toàn màn hình', null, async () => {
      dismiss();
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        notify('Trình duyệt chưa cho phép toàn màn hình.');
      }
    });
  }
  choice(
    cloud ? 'Chơi trên máy' : 'Vào phòng chung',
    cloud
      ? {
          online: 'Đang đồng bộ qua Firebase',
          connecting: 'Đang kết nối…',
          offline: 'Mất kết nối',
          error: 'Kết nối thất bại'
        }[room.status]
      : 'Đang chơi trên máy · Lưu riêng tại đây',
    () => {
      if (!toggleMode()) hint('Vui lòng cho phép trình duyệt lưu dữ liệu.');
    }
  );
  choice('Quay lại', null, pause);
}
function weatherPanel() {
  showMenu('Thời tiết Hà Nội', 'weather');
  for (const line of describeWeather(weather)) hint(line);
  const source = document.createElement('a');
  source.className = 'credit';
  source.href = 'https://open-meteo.com/';
  source.target = '_blank';
  source.rel = 'noopener noreferrer';
  source.textContent = 'Dữ liệu từ Open-Meteo · Làm tròn để hiển thị ↗';
  choices.append(source);
}
function help() {
  showMenu('Cách chơi', 'help');
  hint('Chạm dấu ! hoặc đồ vật để chọn hoạt động cho nhân vật đang điều khiển.');
  hint(
    'Đổi nhân vật trong menu tạm dừng. Nếu hai người ở khác khu, ảnh tròn trên thanh địa điểm chỉ nơi người kia đang ở.'
  );
  hint('Ghi chú mở sổ chung với bản 2D. Chạm ảnh PPA hoặc TBV để đổi sổ, chạm ngày ở giữa để xem lịch.');
  hint(cloud ? 'Chọn cùng hoạt động ở hai máy để chơi cùng nhau.' : 'Chọn Cả hai để hai người cùng làm một việc.');
  hint('Vào Vườn để tưới cây bằng số giọt đã tích trong phòng chung. Mưa trong game chỉ là hiệu ứng thời tiết.');
  hint(
    'Kéo để xem xung quanh. Chụm hai ngón hoặc lăn chuột để thu phóng. Chạm mũi tên để về vị trí của bạn. Chạm lại tên khu vực để xem toàn cảnh.'
  );
  hint(
    'Chơi trên máy lưu hoạt động riêng trong trình duyệt. Phòng chung dùng dữ liệu Firebase của Pocket Space 2D trên cả hai thiết bị. Thời gian thực vẫn trôi khi tạm dừng.'
  );
  choice('Quay lại', null, pause);
}
function follow(id) {
  switchZone(players[id].zone);
  view.locate(id);
}
function activityPanel(spot, both = false) {
  currentSpot = spot;
  showMenu(spot.name, 'actions');
  const other = profile === 'ppa' ? 'tbv' : 'ppa';
  const companion = players[other];
  const shared = companion.spot === spot.id;
  const who = profile.toUpperCase();
  const common = optionsFor(zone, spot.id, other).map((item) => item.id);
  if (!cloud) {
    const scope = document.createElement('div');
    scope.className = 'scope';
    for (const pair of [false, true]) {
      const pick = button(pair ? 'Cả hai' : who, () => activityPanel(spot, pair));
      pick.setAttribute('aria-pressed', String(both === pair));
      pick.textContent = pair ? 'Cả hai' : who;
      scope.append(pick);
    }
    choices.append(scope);
  } else hint(who + '  ·  ' + zones[zone]);
  if (shared) hint(other.toUpperCase() + ' · ' + companion.title + ' · ' + elapsed(companion));
  for (const item of optionsFor(zone, spot.id, profile)) {
    if (both && !common.includes(item.id)) continue;
    const join = companion.id === item.id;
    const active = players[profile].id === item.id && (!both || join);
    let detail = active ? elapsed(players[profile]) : join && !both ? 'Cùng ' + other.toUpperCase() : null;
    if (item.spot === 'car' && (both || shared)) detail = 'TBV cầm lái · PPA ngồi sau';
    choice(item.title, detail, () => selectAction(item, both), active);
  }
  if (!both && players[profile].spot === spot.id && players[profile].id !== 'home_idle') {
    choice('Về sofa nghỉ ngơi', null, () => selectAction(optionsFor('home', 'sofa', profile)[0]));
  }
}
async function selectAction(item, both = false) {
  if (busy) return;
  const same = players[profile].id === item.id && (!both || profiles.every((id) => players[id].id === item.id));
  if (same) {
    dismiss();
    view.locate(profile);
    return;
  }
  busy = true;
  el('close').disabled = true;
  for (const b of choices.querySelectorAll('button')) b.disabled = true;
  const feedback = hint('Đang lưu…');
  try {
    if (both && !cloud) await Promise.all(profiles.map((id) => room.choose(id, item)));
    else await room.choose(profile, item);
    if (item.zone !== zone) switchZone(item.zone);
    busy = false;
    dismiss();
    if (!isVisible(item.spot)) view.reset();
    const together = players.ppa.spot === players.tbv.spot;
    if (together) burst();
    play(together ? 'chime' : 'pop');
  } catch (error) {
    feedback.textContent = error.code ? 'Không lưu được vào phòng chung. Hãy kiểm tra kết nối.' : error.message;
    for (const b of choices.querySelectorAll('button')) b.disabled = false;
  } finally {
    busy = false;
    el('close').disabled = false;
  }
}
function burst() {
  if (reduced.matches) return;
  const spot = spots.find((s) => s.id === players[profile].spot);
  const [x, y] = view.project(...spot.at);
  for (let i = 0; i < 6; i++) {
    const heart = document.createElement('span');
    heart.innerHTML = icon('heart');
    const sprite = heart.firstChild;
    sprite.style.left = x - 12 + 'px';
    sprite.style.top = y + 'px';
    sprite.style.setProperty('--dx', (i - 2.5) * 24 + 'px');
    sprite.style.animationDelay = i * 0.09 + 's';
    el('effects').append(sprite);
    setTimeout(() => sprite.remove(), 2700);
  }
}

function changed() {
  if (!view || !zone) return;
  const me = players[profile];
  const other = profile === 'ppa' ? 'tbv' : 'ppa';
  const partner = players[other];
  el('locate').title = profile.toUpperCase() + ' · ' + zones[me.zone] + ' · ' + me.title;
  for (const tab of el('zones').querySelectorAll('[data-zone]')) {
    const key = tab.dataset.zone;
    const bubble = tab.querySelector('.presence');
    const here = partner.zone !== me.zone && partner.zone === key;
    bubble.hidden = !here;
    tab.dataset.current = String(me.zone === key);
    if (here) bubble.replaceChildren(portrait(other));
    else bubble.replaceChildren();
    tab.title = zones[key] + (here ? ' · ' + other.toUpperCase() + ' · ' + partner.title : '');
  }
  for (const id of profiles) {
    const label = labels.get(id);
    label.dataset.me = id === profile;
    label.title = id.toUpperCase() + ' · ' + players[id].title;
  }
  if (!busy && modal.open) {
    if (menu === 'switch') profilePanel();
    if (menu === 'actions') activityPanel(currentSpot);
  }
}
function switchZone(key) {
  if (zone !== key) {
    zone = key;
    spots = view.open(zone);
    tree.setActive(zone === 'garden');
    for (const b of el('zones').querySelectorAll('[data-zone]'))
      b.setAttribute('aria-pressed', b.dataset.zone === zone);
    markers.clear();
    for (const [i, s] of spots.entries()) {
      const marker = button(
        s.name,
        () => {
          play();
          activityPanel(s);
        },
        'mark'
      );
      marker.innerHTML = '<i></i>';
      marker.dataset.spot = s.id;
      marker.style.setProperty('--delay', -i * 0.43 + 's');
      markers.set(s.id, marker);
    }
    el('markers').replaceChildren(...markers.values(), ...labels.values(), bond);
    if (!reduced.matches) canvas.animate([{ opacity: 0.93 }, { opacity: 1 }], { duration: 200 });
  } else view.reset();
  changed();
  schedule();
}
function isVisible(id) {
  const [x, y] = view.project(...spots.find((s) => s.id === id).at);
  return x > 25 && x < innerWidth - 25 && y > 56 && y < innerHeight - 55;
}
function place(node, x, y) {
  node.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
}
function drawLabels() {
  const a = view.actorPoint('ppa'),
    b = view.actorPoint('tbv');
  const same =
    a &&
    b &&
    players.ppa.spot === players.tbv.spot &&
    (players.ppa.spot !== 'track' || Math.hypot(a[0] - b[0], a[1] - b[1]) < innerHeight * 0.36);
  const gap = innerHeight < 500 ? 34 : 51;
  if (a && b && Math.abs(a[1] - b[1]) < gap) {
    const extra = Math.max(0, gap * (same ? 2 : 1.42) - Math.abs(a[0] - b[0])) / 2;
    const dir = a[0] <= b[0] ? 1 : -1;
    a[0] -= extra * dir;
    b[0] += extra * dir;
  }
  for (const [id, point] of [
    ['ppa', a],
    ['tbv', b]
  ]) {
    const label = labels.get(id);
    label.hidden = !point;
    if (point) place(label, point[0], point[1] - (innerHeight < 500 ? 3 : 7));
  }
  bond.hidden = !same;
  if (same) place(bond, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 14);
  for (const s of spots) {
    const m = markers.get(s.id);
    const present = s.id !== 'track' && profiles.some((id) => players[id].spot === s.id);
    m.hidden = present;
    if (!present) {
      const [x, h, z] = s.at;
      const ceiling = s.id === 'books' || s.id === 'desk' ? 1.05 : 1.36;
      const [mx, my] = view.project(x, Math.min(h, ceiling), z);
      place(m, mx, my);
    }
  }
}
function frame(now) {
  request = 0;
  if (document.hidden || rotate.matches || notebook.open) return;
  if (now - lastTick >= 1000 / 40) {
    time += Math.min((now - lastTick) / 1000, 0.1);
    lastTick = now;
    view.frame(time, players);
    atmosphere.draw(now, effects ? weather : {}, zone, view.project);
    drawLabels();
  }
  if (!modal.open || menu === 'actions') schedule();
}
function schedule() {
  if (!request && !document.hidden && !rotate.matches && !notebook.open) request = requestAnimationFrame(frame);
}
function bindInput() {
  function distance() {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, drag: false });
    if (pointers.size > 1) for (const p of pointers.values()) p.drag = true;
  };
  canvas.onpointermove = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const { clientX: x, clientY: y } = e;
    if (pointers.size === 2) {
      const before = distance();
      Object.assign(p, { x, y });
      const [a, b] = [...pointers.values()];
      if (before > 3) view.scale(distance() / before, (a.x + b.x) / 2, (a.y + b.y) / 2);
    } else if (p.drag || Math.hypot(x - p.x, y - p.y) > 5) {
      p.drag = true;
      view.pan(p.x, p.y, x, y);
      Object.assign(p, { x, y });
    }
  };
  canvas.onlostpointercapture = (e) => pointers.delete(e.pointerId);
  canvas.onpointerup = (e) => {
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (!p || p.drag) return;
    const s = view.select(e.clientX, e.clientY);
    play();
    if (zone === 'garden' && s) {
      tree.open();
      return;
    }
    if (s) activityPanel(s);
    else travelPanel();
  };
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      view.scale(Math.exp(-e.deltaY * 0.0016), e.clientX, e.clientY);
    },
    { passive: false }
  );
  document.addEventListener('keydown', (e) => {
    if (modal.open || notebook.open || e.repeat) return;
    if (e.key === 'Escape') pause();
    if (e.key === '+' || e.key === '=') view.scale(1.25);
    if (e.key === '-') view.scale(0.8);
    if (e.key === '0') view.reset();
  });
}
function setup() {
  for (const element of document.querySelectorAll('[data-icon]')) {
    element.innerHTML = icon(element.dataset.icon);
    if (element.ariaLabel) element.title = element.ariaLabel;
  }
  for (const [key, title] of Object.entries(zones)) {
    const tab = button(title, () => {
      initialCloudView = false;
      switchZone(key);
      play();
    });
    tab.dataset.zone = key;
    tab.innerHTML = icon(key) + '<span>' + title + '</span><b class="presence" hidden></b>';
    el('zones').insertBefore(tab, el('notesOpen'));
  }
  for (const id of profiles) {
    const tag = button(
      id.toUpperCase(),
      () => activityPanel(spots.find((s) => s.id === players[id].spot)),
      'actor'
    );
    tag.dataset.id = id;
    tag.textContent = id.toUpperCase();
    labels.set(id, tag);
  }
  el('weather').onclick = () => {
    play();
    weatherPanel();
  };
  el('pause').onclick = () => {
    play();
    pause();
  };
  el('close').onclick = dismiss;
  modal.oncancel = (e) => {
    if (busy) e.preventDefault();
  };
  modal.onclose = () => {
    menu = '';
    schedule();
  };
  modal.onpointerdown = (e) => {
    if (e.target !== modal) return;
    const rect = modal.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
      dismiss();
  };
  el('locate').onclick = () => {
    follow(profile);
    play();
  };
  try {
    sound = localStorage.getItem('pocket-3d-sound') !== 'off';
    const saved = Number(localStorage.getItem('pocket-3d-volume'));
    if (saved > 0 && saved <= 1) volume = saved;
    effects = localStorage.getItem('pocket-3d-effects') !== 'off';
  } catch {}
  AudioEngine.setLevel(sound ? volume : 0);
  document.addEventListener('pointerdown', () => void AudioEngine.unlock(), { once: true });
  bindInput();
  addEventListener('resize', () => {
    view.resize();
    schedule();
  });
  addEventListener('pageshow', (e) => {
    if (e.persisted) {
      profile = getProfile();
      switchZone(players[profile].zone);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(request);
      request = 0;
      atmosphere.pause();
    } else schedule();
  });
  canvas.onwebglcontextrestored = () => location.reload();
}
try {
  setup();
  view = createWorld(canvas);
  atmosphere = createAtmosphere(el('atmosphere'), () => {
    if (effects && !modal.open) play('thunder');
  });
  tree = bindTree({ view, profile: () => profile, showMenu, choice, hint, dismiss, notify, play, cloud });
  bindNotebook(
    () => profile,
    view.faces,
    () => {
      pointers.clear();
      atmosphere.pause();
      play();
    },
    schedule
  );
  room.start();
  switchZone(players[profile].zone);
  watchWeather((value) => {
    weather = value;
    view.setWeather(weather);
    if (modal.open && menu === 'weather') weatherPanel();
    schedule();
  });
  view.frame(0, players);
  drawLabels();
  el('loading').hidden = true;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
} catch (error) {
  console.error(error);
  el('loading').innerHTML =
    '<strong>Chưa mở được cảnh 3D</strong><span>Hãy bật WebGL và tải lại trang.</span><a href="./classic.html">Mở Pocket Space 2D</a>';
}
