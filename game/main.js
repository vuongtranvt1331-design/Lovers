import { placeAreaMarker, placeCaptions } from './captions.js';
import { bindChat } from './chat.js';
import { notificationClient } from './pushClient.js';
import { showNotificationSettings } from './notificationSettings.js';
import { FocusState } from '../js/state.js';
import { WATER_ACTIVITY_CATEGORIES, WATER_ACTIVITY_MINUTES, WATER_REWARDS } from '../js/catalog.js';
import { icon } from './icons.js';
import { miniature } from './miniatures.js';
import { markerProgress } from './markerProgress.js';
import { elapsedToday, gameNow, isChristmasSeason } from '../js/gameTime.js';
import { furnitureEditor } from './furniture.js';
import { bindNotebook } from './notebook.js';
import { partnerMood } from './moodPicker.js';
import { renderForecast } from './forecast.js';
import { watchWeather, weatherAt, scorching, applyTheme } from './weather.js';
import { createAtmosphere } from './atmosphere.js';
import { bindTree } from './treePanel.js';
import { activityAreas, getProfile, optionsFor, profiles, rememberProfile, session, zones } from './session.js';
import { AudioEngine } from '../js/audio.js';

const el = (id) => document.getElementById(id);
const canvas = el('scene'),
  modal = el('panel'),
  choices = el('choices'),
  notebook = el('notesDrawer');
const autoFollow = matchMedia('(pointer: coarse) and (orientation: landscape) and (max-width: 1024px)');
function scenePoint(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let profile = getProfile(),
  zone,
  spots,
  areas,
  view,
  sound = true,
  busy = false,
  menu = '',
  toastTimer;
let lastTick = 0,
  sceneDirty = false,
  pendingVisit,
  lastHudSec = 0,
  lastNoteSlot = -1,
  time = 0,
  request = 0,
  currentArea,
  dockTimer;
const clockFormat = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' });
function setDockHidden(hidden) {
  clearTimeout(dockTimer);
  if (hidden && pendingVisit) {
    pendingVisit = null;
    highlightZone(zone);
    schedule();
  }
  el('world').classList.toggle('dock-hidden', hidden || modal.open || notebook.open);
}
function showDockSoon() {
  clearTimeout(dockTimer);
  dockTimer = setTimeout(() => setDockHidden(false), 90);
}
let chat, atmosphere, editor,
  tree,
  book,
  weather = weatherAt(),
  volume = 0.7,
  effects = true;
const hitAreas = new Map(), markers = new Map(),
  labels = new Map();
let started = false;
const room = session(notify, () => {
  if (started) changed();
}, () => profile);
const players = room.players;
const hearts = new Map(profiles.map(id => {
  const heart = document.createElement('span');
  heart.className = 'together-heart';
  heart.dataset.id = id;
  heart.setAttribute('aria-hidden', 'true');
  heart.innerHTML = icon('heart');
  return [id, heart];
}));
const catTarget = button('Vuốt ve Cofi', () => {
  if (zone !== 'home' || !view.cofiPoint()) return;
  view.pet();
  play();
  const playWithCofi = optionsFor('home', 'sofa', profile).find(item => item.action === 'cofi');
  if (playWithCofi && players[profile].id !== playWithCofi.id) {
    showMenu('Cofi', 'cofi');
    choice('Vuốt ve Cofi', 'Giữ hoạt động hiện tại', () => { view.pet(); dismiss(); });
    actionChoice(playWithCofi);
  }
}, 'cofi');
catTarget.title = 'Vuốt ve Cofi';
catTarget.hidden = true;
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
function elapsed(player, compact = false) {
  const min = Math.floor(elapsedToday(player.start) / 60000);
  if (compact) return min >= 60 ? Math.floor(min / 60) + 'h' + String(min % 60).padStart(2, '0') : min + ' phút';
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
function updateAmbience() {
  AudioEngine.setCicadas(effects && scorching(weather) && !document.hidden && !modal.open && !notebook.open && !editor?.active);
}
function showMenu(title, kind) {
  modal.querySelector('.return-pause')?.remove();
  modal.querySelector('#switch')?.remove();
  pointers.clear();
  atmosphere.pause();
  el('panelTitle').textContent = title;
  choices.replaceChildren();
  menu = kind;
  modal.dataset.menu = kind;
  if (!modal.open) modal.showModal();
  setDockHidden(true);
  updateAmbience();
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
async function chooseProfile(id) {
  if (busy || editor.active) return;
  busy = true;
  choices.inert = true;
  const loaded = await editor.load(id);
  profile = id;
  rememberProfile(id);
  choices.inert = false;
  busy = false;
  dismiss();
  switchZone(players[profile].zone,true);
  if (autoFollow.matches) view.locate(profile, true);
  if (!loaded) notify('Một số mẫu chưa tải được. Đang dùng đồ mặc định.');
  play('chime');
}
function updateSwitcher(switcher, other) {
  const partner = players[other];
  const activity = partner.title + ' · ' + zones[partner.zone];
  switcher.querySelector('span').textContent = activity;
  switcher.querySelector('small').textContent = ' · ' + elapsed(partner, true);
  switcher.title = 'Đổi sang ' + other.toUpperCase() + ' · ' + activity + ' · ' + elapsed(partner);
  switcher.setAttribute('aria-label', switcher.title);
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
function connectionSummary() {
  if (navigator.onLine === false) {
    return { state: 'offline', label: 'Mất kết nối mạng' };
  }
  if (room.status === 'offline') {
    return { state: 'offline', label: 'Mất kết nối' };
  }
  if (room.status === 'connecting') {
    return { state: 'connecting', label: 'Đang kết nối…' };
  }
  if (room.status === 'error' || room.lastError) {
    return { state: 'offline', label: 'Chưa đồng bộ · Lỗi kết nối' };
  }
  if (room.syncing) {
    return { state: 'connecting', label: 'Đang đồng bộ…' };
  }
  if (room.pending > 0) {
    return { state: 'connecting', label: 'Chưa đồng bộ (' + room.pending + ')' };
  }
  return { state: 'online', label: 'Đã đồng bộ' };
}
function updateConnectionIndicator(node = el('connectionIndicator')) {
  if (!node) return;
  const info = connectionSummary();
  node.dataset.state = info.state;
  node.querySelector('.conn-label').textContent = info.label;
  node.setAttribute('aria-label', info.label + ' · Chạm để kiểm tra lại');
  node.title = info.label + ' · Chạm để kiểm tra lại';
}
const notifications = notificationClient(() => profile);
function openNotifications() {
  showNotificationSettings({modal, choices, showMenu, pause, client: notifications});
}
function gallery() {
  showMenu('Gallery', 'gallery');
  const back = button('Về Menu', pause, 'return-pause');
  back.textContent = '‹';
  modal.querySelector('header').prepend(back);
  const picture = document.createElement('div');
  picture.className = 'gallery-art';
  picture.innerHTML = miniature('album');
  choices.append(picture);
  hint('Thư viện ảnh đang được xây dựng.');
  hint('Sắp tới, hai bạn có thể lưu ảnh chung ở đây.');
}

function pause() {
  showMenu('Menu', 'pause');
  const other = profile === 'ppa' ? 'tbv' : 'ppa';
  const switcher = button('Đổi nhân vật', () => chooseProfile(other), 'choice');
  switcher.id = 'switch';
  switcher.append(portrait(other));
  const details = document.createElement('div');
  details.innerHTML = '<b>Đổi nhân vật · ' + other.toUpperCase() + '</b><span></span><small></small>';
  switcher.append(details);
  updateSwitcher(switcher, other);
  switcher.insertAdjacentHTML('beforeend', icon('swap'));
  modal.querySelector('header').prepend(switcher);

  const controls = document.createElement('div');
  controls.className = 'pause-controls';
  choices.append(controls);
  const soundRow = document.createElement('div');
  soundRow.className = 'sound-row';
  const audio = document.createElement('div');
  audio.className = 'choice mixer';
  audio.innerHTML =
    '<div class="volume-fill"></div><input id="volume" type="range" min="0" max="100" step="1" aria-label="Âm lượng">';
  soundRow.append(audio);
  controls.append(soundRow);
  const level = el('volume');
  function showLevel() {
    const gain = sound ? volume : 0;
    const pct = Math.round(gain * 100);
    AudioEngine.setLevel(gain);
    level.value = pct;
    level.setAttribute('aria-valuetext', pct + '%');
    audio.style.setProperty('--level', pct + '%');
    try {
      localStorage.setItem('pocket-3d-sound', sound ? 'on' : 'off');
      localStorage.setItem('pocket-3d-volume', String(volume));
    } catch {}
  }
  function applyPercent(pct) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    sound = clamped > 0;
    if (sound) volume = clamped / 100;
    showLevel();
  }
  function setFromClientX(clientX) {
    const rect = audio.getBoundingClientRect();
    if (!rect.width) return;
    applyPercent(((clientX - rect.left) / rect.width) * 100);
  }
  let dragging = false;
  audio.onpointerdown = (e) => {
    if (e.button !== 0) return;
    dragging = true;
    audio.setPointerCapture(e.pointerId);
    setFromClientX(e.clientX);
  };
  audio.onpointermove = (e) => {
    if (dragging) setFromClientX(e.clientX);
  };
  audio.onpointerup = audio.onpointercancel = (e) => {
    if (!dragging) return;
    dragging = false;
    if (audio.hasPointerCapture(e.pointerId)) audio.releasePointerCapture(e.pointerId);
    play('chime');
  };
  level.oninput = () => applyPercent(level.valueAsNumber);
  level.onchange = () => { if (!dragging) play('chime'); };
  showLevel();
  const conn = button('Trạng thái đồng bộ', async () => {
    if (conn.disabled) return;
    play();
    if (navigator.onLine === false) {
      notify('Thiết bị đang ngoại tuyến. Hãy kiểm tra Wi-Fi hoặc 4G.');
      updateConnectionIndicator(conn);
      return;
    }
    conn.disabled = true;
    conn.dataset.state = 'connecting';
    conn.querySelector('.conn-label').textContent = 'Đang đồng bộ…';
    const ok = await room.reconnect();
    conn.disabled = false;
    updateConnectionIndicator(conn);
    notify(ok ? 'Đã đồng bộ phòng chung.' : 'Chưa đồng bộ được. Hãy thử lại sau.');
  }, 'choice conn-indicator');
  conn.id = 'connectionIndicator';
  conn.innerHTML = '<i class="conn-dot" aria-hidden="true"></i><span class="conn-label"></span>';
  updateConnectionIndicator(conn);
  const settings = document.createElement('div');
  settings.className = 'pause-settings';
  controls.append(settings);
  function toggle(id, title, shortLabel, enabled, apply) {
    const control = button(title, () => {
      if (apply(!enabled) === false) return;
      enabled = !enabled;
      paint();
      play();
    }, 'choice pause-toggle');
    function paint() {
      control.setAttribute('aria-pressed', String(enabled));
      control.innerHTML = '<span>' + shortLabel + '</span>' + icon(enabled ? 'check' : 'x');
    }
    control.id = id;
    control.title = title;
    paint();
    settings.append(control);
    return control;
  }
  toggle('toggleWeather', 'Hiệu ứng thời tiết', 'Thời tiết', effects, value => {
    effects = value;
    view.setWeather(weather, effects);
    try { localStorage.setItem('pocket-3d-effects', effects ? 'on' : 'off'); } catch {}
  });
  if (isChristmasSeason()) {
    let festive = false;
    try { festive = localStorage.getItem('pocket-3d-festive') === 'on'; } catch {}
    const toggleOutfit = toggle('toggleFestive', 'Trang\u00a0phục Noel', 'Noel', festive, value => {
      try {
        localStorage.setItem('pocket-3d-festive', value ? 'on' : 'off');
        location.reload();
      } catch { notify('Không lưu được tùy chọn.'); return false; }
    });
    toggleOutfit.title = 'Đổi trang phục và cây Noel, sau đó tải lại';
    toggleOutfit.setAttribute('aria-label', toggleOutfit.title);
  }
  function setting(id, title, graphic, action) {
    const control = button(title, action, 'choice');
    control.id = id;
    control.title = title;
    control.innerHTML = icon(graphic) + '<span>' + title + '</span>';
    return control;
  }
  if (document.fullscreenEnabled) {
    settings.append(setting('fullscreen', document.fullscreenElement ? 'Thu nhỏ' : 'Toàn màn hình', 'expand', async () => {
      dismiss();
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch { notify('Trình duyệt chưa cho phép toàn màn hình.'); }
    }));
  }
  const actions = document.createElement('div');
  actions.className = 'pause-actions';
  actions.append(setting('openNotifications', 'Thông báo', 'bell', openNotifications), conn);
  controls.append(actions);

  const row = document.createElement('div');
  row.className = 'studio-row';
  for (const [id, name, image, open] of [
    ['openGallery', 'Gallery', 'album', gallery],
    ['openFurniture', 'Trang trí', 'sofa', editor.open],
  ]) {
    const control = button(name, () => { play(); open(); });
    control.id = id;
    control.innerHTML = miniature(image) + name;
    row.append(control);
  }
  const resume = button('Tiếp tục', dismiss, 'choice');
  resume.id = 'resume';
  resume.innerHTML = '<span>Tiếp tục</span>' + icon('check');
  controls.append(row, resume);
  const footer = document.createElement('footer');
  footer.className = 'pause-footer';
  const release = document.querySelector('meta[name="pocket-version"]')?.content
    || document.querySelector('meta[name="pocket-release"]')?.content || 'dev';
  const ver = document.createElement('small');
  ver.className = 'pause-version';
  ver.textContent = 'Phiên bản · ' + release;
  footer.append(ver);
  choices.append(footer);
  offerUpdate();
}
function weatherPanel() {
  showMenu('Thời tiết Hà Nội', 'weather');
  renderForecast(choices, weather, effects);
}
function follow(id) {
  switchZone(players[id].zone);
  view.locate(id);
}
function rewardInfo(item) {
  const status = FocusState.activityRewardStatus(profile, item.id);
  if (!status.eligible) return '0 giọt';
  if (item.id === 'home_sleeping' && status.amount === 5 && status.expected > 0)
    return 'Đã nhận 5 giọt · Đủ 8h thêm 5';
  if (status.claimed) return 'Đã nhận ' + status.amount + ' giọt';
  if (!status.expected) return 'Đã đủ hạn mức ngày';
  const rule = WATER_REWARDS[WATER_ACTIVITY_CATEGORIES[item.id]];
  if (rule.tiers) return rule.tiers.map(t => t.minutes / 60 + 'h ' + t.reward).join(' · ') + ' giọt/ngày';
  const other = profile === 'ppa' ? 'tbv' : 'ppa';
  const companionGroup = FocusState.pairGroup(players[other]?.id);
  const pairedEligible = Boolean(rule.pairGroup && companionGroup === rule.pairGroup);
  const bonusAmount = pairedEligible ? Math.min(rule.cap, Math.ceil(rule.reward * 1.2)) : status.expected;
  const shown = Math.max(status.expected, bonusAmount);
  const hasBonus = rule.pairGroup && shown > rule.reward;
  return (WATER_ACTIVITY_MINUTES[item.id] ?? rule.minutes) + ' phút · +' + shown + ' giọt'
    + (hasBonus ? ' (+20% cùng nhau)' : '');
}
function queueStrip(target = choices) {
  const { entries } = room.scheduleOf(profile);
  if (!entries.length) return;
  const bar = document.createElement('div');
  bar.className = 'queue-bar';
  bar.setAttribute('aria-label', 'Hàng chờ hoạt động');
  for (const entry of entries) {
    const pill = document.createElement('div');
    pill.className = 'queue-pill';
    const text = document.createElement('span');
    text.textContent = 'T+' + entry.slot + ' · ' + clockFormat.format(entry.startsAt) + ' · ' + entry.title;
    const cancel = button('Hủy lịch T+' + entry.slot, () => cancelQueuedSlot(entry.slot), 'queue-cancel');
    cancel.innerHTML = icon('x');
    pill.append(text, cancel);
    bar.append(pill);
  }
  target.append(bar);
}
function closeSlotPicker() {
  choices.querySelector('.slot-picker')?.remove();
  for (const b of choices.querySelectorAll('.choice.expanded')) b.classList.remove('expanded');
}
function openSlotPicker(item, trigger, restoring = false) {
  const already = trigger.classList.contains('expanded');
  closeSlotPicker();
  if (already) return;
  trigger.classList.add('expanded');
  const { anchorAt, entries } = room.scheduleOf(profile);
  const base = entries.length && anchorAt ? anchorAt : gameNow();
  const active = players[profile].id === item.id;
  const picker = document.createElement('div');
  picker.className = 'slot-picker';
  picker.dataset.activity = item.id;
  picker.setAttribute('role', 'group');
  picker.setAttribute('aria-label', 'Chọn thời điểm cho ' + item.title);
  const makeSlotBtn = (label, sub, style, onClick, isSelected = false) => {
    const btn = button(label + ' · ' + sub, onClick, 'slot-btn ' + style + (isSelected ? ' selected' : ''));
    const b = document.createElement('b');
    b.textContent = label;
    const small = document.createElement('small');
    small.textContent = sub;
    btn.append(b, small);
    return btn;
  };
  picker.append(makeSlotBtn('T0', active ? 'Đang làm' : 'Ngay bây giờ', 'now', () => selectAction(item), active));
  for (const slot of [1, 2]) {
    const match = entries.find(e => e.slot === slot);
    const same = match?.activity === item.id;
    const timeText = clockFormat.format(base + slot * 3600000);
    const sub = same ? timeText + ' · Bỏ' : match ? timeText + ' · Đổi' : timeText;
    picker.append(makeSlotBtn('T+' + slot, sub, 'later', () => {
      if (same) void cancelQueuedSlot(slot);
      else void scheduleAction(item, slot);
    }, same));
  }
  picker.append(makeSlotBtn('Hủy', 'Đóng', 'cancel', () => {
    play();
    closeSlotPicker();
  }));
  trigger.after(picker);
  if (!restoring) picker.scrollIntoView({ block: 'nearest', behavior: reduced.matches ? 'auto' : 'smooth' });
}
function actionChoice(item, detail) {
  const active = players[profile].id === item.id;
  const { entries } = room.scheduleOf(profile);
  const scheduled = entries.filter(e => e.activity === item.id);
  const b = choice(item.title, detail, () => {
    play();
    openSlotPicker(item, b);
  }, active);
  const reward = document.createElement('small');
  const description = rewardInfo(item);
  reward.className = 'reward' + (description === '0 giọt' ? ' disabled' : '');
  reward.innerHTML = icon('drop');
  reward.append(description);
  const span = b.querySelector('span');
  if (scheduled.length) {
    const badges = document.createElement('span');
    badges.className = 'slot-badges';
    for (const entry of scheduled) {
      const tag = document.createElement('em');
      tag.className = 'slot-badge';
      tag.textContent = 'T+' + entry.slot + ' · ' + clockFormat.format(entry.startsAt);
      badges.append(tag);
    }
    span.append(badges);
  }
  span.append(reward);
  b.setAttribute('aria-description', description);
  return b;
}
function interact(id) {
  if (busy) return;
  if (id === profile) {
    setDockHidden(true);
    book?.openNotes();
  } else {
    play();
    chat.open();
  }
}
function activityPanel(area, refreshing = false) {
  if (!area) return;
  const available = optionsFor(zone, area.id, profile);
  if (!available.length) return;
  // A room update can arrive between choosing an activity and tapping its time.
  const expanded = refreshing && choices.querySelector('.slot-picker')?.dataset.activity;
  const scrollTop = modal.scrollTop;
  const add = (item, detail) => {
    const trigger = actionChoice(item, detail);
    if (expanded === item.id) openSlotPicker(item, trigger, true);
  };
  currentArea = area;
  showMenu(profile.toUpperCase() + ' · ' + area.name, 'actions');
  queueStrip();
  const other = profile === 'ppa' ? 'tbv' : 'ppa';
  const companion = players[other];
  const shared = companion.zone === zone && companion.area === area.id;
  if (shared) hint(other.toUpperCase() + ' · ' + companion.title + ' · ' + elapsed(companion));
  for (const item of available) {
    const join = companion.id === item.id;
    const active = players[profile].id === item.id;
    let detail = active ? elapsed(players[profile]) : join ? 'Tham gia cùng ' + other.toUpperCase() : null;
    if (item.spot === 'car' && shared) detail = 'TBV cầm lái · PPA ngồi sau';
    add(item, detail);
  }
  if (players[profile].zone === zone && players[profile].area === area.id && area.id !== 'sofa') {
    add(optionsFor('home', 'sofa', profile)[0], 'Về sofa');
  }
  if (refreshing) modal.scrollTop = scrollTop;
}
async function scheduleAction(item, slot) {
  if (busy) return;
  busy = true;
  el('close').disabled = true;
  for (const b of choices.querySelectorAll('button')) b.disabled = true;
  try {
    await room.schedule(item, slot);
    play('chime');
    const entry = room.scheduleOf(profile).entries.find(e => e.slot === slot);
    notify('Đã hẹn T+' + slot + (entry ? ' (' + clockFormat.format(entry.startsAt) + ')' : '') + ' · ' + item.title);
    busy = false;
    if (menu === 'actions') activityPanel(currentArea);
  } catch (error) {
    notify(error.code ? 'Không lưu được lịch. Hãy kiểm tra kết nối.' : error.message);
    for (const b of choices.querySelectorAll('button')) b.disabled = false;
  } finally {
    busy = false;
    el('close').disabled = false;
  }
}
async function cancelQueuedSlot(slot) {
  if (busy) return;
  busy = true;
  el('close').disabled = true;
  for (const b of choices.querySelectorAll('button')) b.disabled = true;
  try {
    await room.cancelSchedule(slot);
    play('pop');
    notify('Đã hủy lịch T+' + slot);
    busy = false;
    if (menu === 'actions') activityPanel(currentArea);
  } catch (error) {
    notify(error.code ? 'Không hủy được lịch. Hãy kiểm tra kết nối.' : error.message);
    for (const b of choices.querySelectorAll('button')) b.disabled = false;
  } finally {
    busy = false;
    el('close').disabled = false;
  }
}
async function selectAction(item) {
  if (busy) return;
  const owner = profile;
  const direct = !modal.open;
  if (players[profile].id === item.id) {
    dismiss();
    follow(profile);
    return;
  }
  busy = true;
  el('close').disabled = true;
  for (const b of choices.querySelectorAll('button')) b.disabled = true;
  const feedback = direct ? null : hint('Đang lưu…');
  try {
    if (!(await room.choose(item))) throw new Error('Hoạt động này không dành cho nhân vật đang chọn.');
    if (direct && (modal.open || zone !== item.zone || profile !== owner)) return;
    if (item.zone !== zone) switchZone(item.zone);
    busy = false;
    dismiss();
    if (!isVisible(item.spot)) view.reset();
    const together = players.ppa.spot === players.tbv.spot;
    if (autoFollow.matches || view.zoomed || (item.action === 'cofi' && canvas.clientWidth < 1025))
      view.locate(owner, autoFollow.matches && !view.zoomed);
    play(together || item.action === 'cofi' ? 'chime' : 'pop');
  } catch (error) {
    const message = error.code ? 'Không lưu được vào phòng chung. Hãy kiểm tra kết nối.' : error.message;
    if (feedback) feedback.textContent = message;
    else notify(message);
    for (const b of choices.querySelectorAll('button')) b.disabled = false;
  } finally {
    busy = false;
    el('close').disabled = false;
  }
}
function updateHud() {
  const id = profile === 'ppa' ? 'tbv' : 'ppa';
  const player = players[id];
  const me = players[profile];
  if (!player || !me || !view) return;
  const chip = el('partner');
  const partnerImg = chip.querySelector('img');
  if (chip.dataset.id !== id) {
    chip.dataset.id = id;
    partnerImg.src = view.faces[id];
  }
  const moodLabel = partnerMood(id);
  chip.classList.toggle('with-mood', !!moodLabel);
  const together = me.zone === player.zone && me.id === player.id;
  chip.classList.toggle('together', together);
  if (together) {
    const sec = Math.floor(elapsedToday(Math.max(me.start, player.start)) / 1000);
    const min = Math.floor(sec / 60);
    const sharedTime = me.id === 'out_running'
      ? String(min).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0')
      : min < 1 ? '00:' + String(sec).padStart(2, '0')
      : min < 60 ? min + ' phút' : Math.floor(min / 60) + 'h ' + min % 60 + 'p';
    chip.querySelector('b').textContent = player.title;
    chip.querySelector('small').textContent = sharedTime;
    chip.title = 'Cùng nhau · ' + player.title + ' · ' + sharedTime;
  } else {
    const minutes = Math.floor(elapsedToday(player.start) / 60000);
    const time = minutes < 60 ? minutes + ' phút' : Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'p';
    chip.querySelector('b').textContent = player.title;
    chip.querySelector('small').textContent = time;
    chip.title = player.title + ' · ' + time;
  }
  chip.setAttribute('aria-label', 'Nhắn tin · ' + id.toUpperCase() + ' · ' + chip.title + (moodLabel ? ' · ' + moodLabel : ''));
}
function updateOwnNoteLabel() {
  const label = labels.get(profile);
  if (!label) return;
  const items = book?.topNotes() ?? [];
  const slot = Math.floor(Date.now() / 6000);
  lastNoteSlot = slot;
  const text = items.length ? 'Tôi cần ' + items[slot % items.length] : '';
  label.dataset.unread = 'false';
  label.dataset.compact = 'false';
  if (label.firstChild.textContent !== text) label.firstChild.textContent = text;
  label.setAttribute('aria-label', text ? 'Mở ghi chú · ' + text : 'Mở ghi chú');
}
function updateMarkers() {
  const now = gameNow();
  const required = book?.requiredActivities();
  const rewardFor = id => FocusState.activityRewardStatus(profile, id, now);
  for (const [id, marker] of markers) {
    const state = markerProgress(optionsFor(zone,id,profile), required, rewardFor);
    marker.dataset.progress = state.progress;
    marker.dataset.urgent = String(state.urgent);
    const description = state.total ? 'Đã nhận nước ' + state.claimed + '/' + state.total : 'Không có thưởng nước';
    marker.setAttribute('aria-description', description + (state.urgent ? ' · Có việc trong ghi chú' : ''));
  }
}
let lastMessage;
function updatePresence() {
  for (const tab of el('zones').querySelectorAll('[data-zone]')) {
    const key = tab.dataset.zone;
    const bubble = tab.querySelector('.presence');
    const here = profiles.filter(id => players[id].zone === key);
    const occupants = here.join(' ');
    if (bubble.dataset.occupants !== occupants) {
      bubble.dataset.occupants = occupants;
      bubble.hidden = !here.length;
      if (here.length === 2) bubble.innerHTML = icon('heart');
      else bubble.replaceChildren(...here.map(portrait));
    }
    const details = here.map(id => id.toUpperCase() + ' · ' + players[id].title);
    tab.title = [zones[key], ...details].join(' · ');
    if (details.length) tab.setAttribute('aria-description', details.join(', '));
    else tab.removeAttribute('aria-description');
  }
}
function changed() {
  if (!view || !zone) return;
  book?.syncTopNotes();
  const me = players[profile];
  const locate = el('locate');
  const locateLabel = view.zoomed && zone === me.zone ? 'Thu nhỏ toàn cảnh' : 'Về vị trí của tôi';
  locate.title = locateLabel;
  locate.setAttribute('aria-label', locateLabel);
  updatePresence();
  updateHud();
  chat.refresh();
  editor?.unlock(FocusState.data?.plant?.currentStage);
  const latest = FocusState.data?.messages?.at(-1);
  if (lastMessage !== undefined && latest?.kind === 'text' && lastMessage !== latest.id && gameNow()-latest.at < 12000)
    view.received(latest.to.toLowerCase());
  lastMessage = latest?.id || '';
  book?.syncActivityNotes(room.status === 'online');
  updateMarkers();
  for (const id of profiles) {
    const label = labels.get(id);
    label.dataset.me = id === profile;
    if (id === profile) {
      updateOwnNoteLabel();
    } else {
      const raw = chat.latest(id) || '';
      const isUnread = chat.unread(id);
      const compact = !isUnread;
      const text = compact ? '...' : raw;
      label.dataset.unread = String(isUnread);
      label.dataset.compact = String(compact);
      if (label.firstChild.textContent !== text) label.firstChild.textContent = text;
      label.setAttribute('aria-label', id.toUpperCase() + (compact ? ' · Mở tin nhắn' : raw ? ' · ' + raw : ''));
    }
    hitAreas.get(id).setAttribute('aria-label', (id === profile ? 'Mở ghi chú của ' : 'Nhắn tin với ') + id.toUpperCase());
  }
  if (!busy && modal.open) {
    if (menu === 'pause') {
      updateConnectionIndicator();
      const switcher = el('switch');
      if (switcher) updateSwitcher(switcher, profile === 'ppa' ? 'tbv' : 'ppa');
    }
    if (menu === 'actions') activityPanel(currentArea, true);
    if (menu === 'chat') drawLabels();
  }
}
function highlightZone(key) {
  for (const tab of el('zones').querySelectorAll('[data-zone]')) {
    const pressed = String(tab.dataset.zone === key);
    if (tab.getAttribute('aria-pressed') !== pressed) tab.setAttribute('aria-pressed', pressed);
  }
}
function visitFromDock(key) {
  play();
  if (view.isPrepared(key)) return switchZone(key);
  highlightZone(key);
  // On a cold visit let the highlighted button paint before building geometry.
  // Newer taps, popups and direct trips invalidate this request.
  const visit = pendingVisit = Symbol(key);
  requestAnimationFrame(() => setTimeout(() => {
    if (pendingVisit !== visit) return;
    switchZone(key);
  }, 0));
}
// Prepare one detached room at a time. Reuse the selected furniture and never
// fetch unselected designs, change a player's location or block the startup gate.
function warmDestinations() {
  const queue = Object.keys(zones);
  function next() {
    if (!queue.length) return;
    if (document.hidden) {
      document.addEventListener('visibilitychange', next, { once: true });
      return;
    }
    const paused = document.querySelector('dialog[open]');
    if (paused) {
      paused.addEventListener('close', next, { once: true });
      return;
    }
    const idle = () => {
      if (!document.hidden && !pendingVisit && !pointers.size && !editor.active && !modal.open && !notebook.open) {
        while (queue.length && view.isPrepared(queue[0])) queue.shift();
        const key = queue.shift();
        if (key) view.prepare(key);
      }
      if (queue.length) setTimeout(next, started ? 350 : 0);
    };
    if (window.requestIdleCallback) window.requestIdleCallback(idle, { timeout: 1200 });
    else setTimeout(idle, started ? 120 : 0);
  }
  next();
}
function switchZone(key,force=false) {
  pendingVisit = null;
  highlightZone(key);
  if (zone !== key || force) {
    spots = view.open(key);
    zone = key;
    areas = activityAreas(zone, spots);
    tree.setActive(zone === 'garden');
    updateAmbience();
    markers.clear();
    for (const [i, s] of areas.entries()) {
      const marker = button(
        s.name,
        () => {
          play();
          activityPanel(s);
        },
        'mark'
      );
      marker.innerHTML = '<i>' + miniature(s.id) + '</i>';
      marker.dataset.spot = s.id;
      marker.style.setProperty('--delay', -i * 0.43 + 's');
      markers.set(s.id, marker);
    }
    el('markers').replaceChildren(...markers.values(), ...hitAreas.values(), ...labels.values(), ...hearts.values(), catTarget);
  } else if (!view.atOverview) view.reset();
  sceneDirty = true;
  changed();
  schedule();
}
function isVisible(id) {
  const [x, y] = view.project(...spots.find((s) => s.id === id).at);
  return x > 25 && x < canvas.clientWidth - 25 && y > 56 && y < canvas.clientHeight - 55;
}
function place(node, x, y) {
  node.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
}
function drawLabels() {
  if (editor.active) { editor.reposition(); return; }
  const locate = el('locate');
  const locateLabel = view.zoomed && zone === players[profile]?.zone ? 'Thu nhỏ toàn cảnh' : 'Về vị trí của tôi';
  if (locate.title !== locateLabel) {
    locate.title = locateLabel;
    locate.setAttribute('aria-label', locateLabel);
  }
  const height = canvas.clientHeight;
  const cat = zone === 'home' && view.cofiPoint();
  catTarget.hidden = !cat;
  if (cat) {
    const title=players[profile].action==='cofi'?'Vuốt ve Cofi':'Chơi với Cofi';
    if(catTarget.title!==title) {
      catTarget.title=title;
      catTarget.setAttribute('aria-label',title);
    }
    place(catTarget, cat[0], cat[1]);
    const size = Math.max(44, Math.round(cat[2]));
    if (catTarget.style.width !== size + 'px') catTarget.style.width = catTarget.style.height = size + 'px';
  }
  const together = players.ppa.id === players.tbv.id || (players.ppa.spot === 'car' && players.tbv.spot === 'car');
  const actors = [], obstacles = [];
  const width = canvas.clientWidth;
  for (const id of profiles) {
    const hit = hitAreas.get(id);
    const node = labels.get(id);
    const heart = hearts.get(id);
    const center = view.actorHit(id);
    heart.hidden = !center || !together;
    hit.hidden = !center;
    node.hidden = !center || !node.textContent;
    if (!center) continue;
    const [x, y, unit] = center;
    place(hit, x, y);
    const size = Math.max(44, Math.round(unit * 1.08));
    if (hit.style.width !== size + 'px') {
      hit.style.width = size + 'px';
      hit.style.height = Math.round(size * 1.25) + 'px';
    }
    const label = !node.hidden && { w: node.offsetWidth, h: node.offsetHeight };
    const h = Math.max(size * 1.25, unit * 1.97);
    actors.push({ id, x, y, w: size, h, label });
    if (!heart.hidden) {
      const cradled = players.ppa.action === 'cofi' && players.tbv.action === 'cofi';
      const side = (id === 'ppa' ? -1 : 1) * (cradled ? -1 : 1);
      place(heart, x + side * size * .46, y - h / 2 - 2);
    }
  }
  for (const s of areas) {
    const m = markers.get(s.id);
    const present = !s.grouped && s.id !== 'track' && s.id !== 'sofa' && profiles.some((id) => players[id].spot === s.id);
    m.hidden = present;
    if (!present) {
      const [x, h, z] = s.at;
      const ceiling = s.id === 'books' || s.id === 'desk' ? 1.05 : 1.36;
      const anchor = s.id === 'sofa' && profiles.some(id=>players[id].spot === 'sofa')
        ? view.project(...view.tvPoint()) : view.project(x, Math.min(h, ceiling), z);
      // Use the stationary furniture point, not a pin adjusted for screen edges.
      obstacles.push({ x: anchor[0], y: anchor[1] - 14, w: 37, h: 40, cost: 16, marker: m, grouped: s.grouped || s.id==='sofa' });
    }
  }
  const positioned = placeCaptions(actors, obstacles);
  const occupied = positioned.length ? actors.concat(positioned) : actors;
  for (const pin of obstacles) {
    const anchor = [pin.x, pin.y + 14];
    const [mx, my] = pin.grouped ? placeAreaMarker(anchor, occupied, width, height) : anchor;
    place(pin.marker, mx, my);
  }
  for (const actor of actors) {
    if (!actor.label) continue;
    const node = labels.get(actor.id);
    const box = positioned.find(item => item.id === actor.id);
    const visible = box && box.x + box.w / 2 > 0 && box.x - box.w / 2 < width
      && box.y + box.h / 2 > 0 && box.y - box.h / 2 < height;
    node.style.visibility = visible ? 'visible' : 'hidden';
    if (box) place(node, box.x, box.y);
  }
}
function frame(now) {
  request = 0;
  if (document.hidden || notebook.open) return;
  if (pendingVisit) return;
  if (editor.active) {
    editor.reposition();
    view.frame(time,players);
    return;
  }
  if (sceneDirty || now - lastTick >= 1000 / 40) {
    sceneDirty = false;
    time += Math.max(0, Math.min((now - lastTick) / 1000, 0.1));
    lastTick = now;
    view.frame(time, players);
    atmosphere.draw(now, effects ? weather : {}, zone, view.project);
    drawLabels();
    const sec = Math.floor(now / 1000);
    if (sec !== lastHudSec) {
      lastHudSec = sec;
      if (players.ppa?.zone === players.tbv?.zone && players.ppa?.id === players.tbv?.id) updateHud();
      const slot = Math.floor(Date.now() / 6000);
      if (slot !== lastNoteSlot && (book?.topNotes().length ?? 0) > 1) {
        updateOwnNoteLabel();
        drawLabels();
      }
    }
  }
  if (!modal.open || menu === 'actions') schedule();
}
function schedule() {
  if (!request && !document.hidden && !notebook.open) request = requestAnimationFrame(frame);
}
function bindInput() {
  function distance() {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || editor.active) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { ...scenePoint(e), drag: false });
    if (pointers.size > 1) for (const p of pointers.values()) p.drag = true;
  };
  canvas.onpointermove = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const { x, y } = scenePoint(e);
    if (pointers.size === 2) {
      setDockHidden(true);
      const before = distance();
      Object.assign(p, { x, y });
      const [a, b] = [...pointers.values()];
      if (before > 3) view.scale(distance() / before, (a.x + b.x) / 2, (a.y + b.y) / 2);
    } else if (p.drag || Math.hypot(x - p.x, y - p.y) > 8) {
      p.drag = true;
      setDockHidden(true);
      view.pan(p.x, p.y, x, y);
      Object.assign(p, { x, y });
    }
  };
  canvas.onlostpointercapture = canvas.onpointercancel = (e) => {
    pointers.delete(e.pointerId);
    if (!pointers.size) setDockHidden(false);
  };
  canvas.onpointerup = (e) => {
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (p?.drag) {
      if (!pointers.size) setDockHidden(false);
      return;
    }
    if (!p) return;
    const { x, y } = scenePoint(e);
    const s = view.select(x, y);
    play();
    if (zone === 'garden' && s) {
      if (s.id === 'trophy') {
        const target = new Date('2027-01-01T00:00:00+07:00').getTime();
        const daysLeft = Math.max(0, Math.ceil((target - gameNow()) / 86400000));
        notify(daysLeft > 0 ? '🏆 365 ngày yêu nhau (còn ' + daysLeft + ' ngày)' : '🏆 365 ngày yêu nhau');
        return;
      }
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
      setDockHidden(true);
      showDockSoon();
      const { x, y } = scenePoint(e);
      view.scale(Math.exp(-e.deltaY * 0.0016), x, y);
    },
    { passive: false }
  );
  document.addEventListener('keydown', (e) => {
    if (modal.open || notebook.open || editor.active || e.repeat) return;
    if (e.key === 'Escape') pause();
    if (e.key === '+' || e.key === '=') view.scale(1.25);
    if (e.key === '-') view.scale(0.8);
    if (e.key === '0') view.reset();
  });
}
function setup() {
  let quietTimer;
  const pins = el('markers');
  const reveal = () => {
    clearTimeout(quietTimer);
    pins.classList.remove('subtle');
    quietTimer = setTimeout(()=>pins.classList.add('subtle'),6200);
  };
  document.addEventListener('pointerdown',reveal,{passive:true});
  document.addEventListener('keydown',reveal);
  reveal();
  for (const element of document.querySelectorAll('[data-icon]')) {
    element.innerHTML = icon(element.dataset.icon);
    if (element.ariaLabel) element.title = element.ariaLabel;
  }
  for (const [key, title] of Object.entries(zones)) {
    const tab = button(title, () => visitFromDock(key));
    tab.dataset.zone = key;
    tab.innerHTML = icon(key) + '<span>' + title + '</span><b class="presence" hidden></b>';
    el('zones').insertBefore(tab, el('notesOpen'));
  }
  // Include the padding between and around the painted keys in the tap area.
  const dock = el('zones');
  dock.addEventListener('click', e => {
    if (e.target !== dock) return;
    for (const tab of dock.children) {
      const edge = tab.getBoundingClientRect().right;
      const next = tab.nextElementSibling;
      if (!next || e.clientX < (edge + next.getBoundingClientRect().left) / 2) {
        tab.click();
        break;
      }
    }
  });
  for (const id of profiles) {
    const tag = button(id.toUpperCase(), () => {
      if (busy) return;
      if (id === profile) {
        setDockHidden(true);
        book?.openNotes();
      } else {
        play();
        chat.open();
      }
    }, 'actor');
    tag.dataset.id = id;
    tag.append(document.createElement('span'));
    labels.set(id, tag);
    const hit = button(id.toUpperCase(), () => interact(id), 'character-hit');
    hit.dataset.id = id;
    hitAreas.set(id, hit);
  }
  el('partner').onclick = () => interact(profile === 'ppa' ? 'tbv' : 'ppa');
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
    setDockHidden(false);
    updateAmbience();
    schedule();
  };
  el('notesOpen').addEventListener('click', () => setDockHidden(true));
  notebook.addEventListener('close', () => setDockHidden(false));
  modal.onpointerdown = (e) => {
    if (e.target !== modal) return;
    const rect = modal.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
      dismiss();
  };
  el('locate').onclick = () => {
    if (view.zoomed && zone === players[profile].zone) view.reset();
    else follow(profile);
    play();
    schedule();
  };
  try {
    sound = localStorage.getItem('pocket-3d-sound') !== 'off';
    const saved = Number(localStorage.getItem('pocket-3d-volume'));
    if (saved > 0 && saved <= 1) volume = saved;
    effects = localStorage.getItem('pocket-3d-effects') !== 'off';
  } catch {}
  AudioEngine.setLevel(sound ? volume : 0);
  function unlockSound() {
    document.removeEventListener('pointerdown', unlockSound);
    document.removeEventListener('keydown', unlockSound);
    void AudioEngine.unlock();
  }
  document.addEventListener('pointerdown', unlockSound);
  document.addEventListener('keydown', unlockSound);
  bindInput();
  let width = canvas.clientWidth, height = canvas.clientHeight, density = devicePixelRatio;
  function resizeWorld() {
    if (!view || !canvas.clientWidth || !canvas.clientHeight) return;
    if (width === canvas.clientWidth && height === canvas.clientHeight && density === devicePixelRatio) return;
    if (pointers.size) setDockHidden(false);
    pointers.clear();
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    density = devicePixelRatio;
    spots = view.resize();
    areas = activityAreas(zone, spots);
    if (editor.active) editor.reposition();
    lastTick = 0;
    if (!document.hidden) {
      // ResizeObserver runs before paint. Reproject the scene and its labels
      // together, even while the game is frozen behind a dialog.
      view.frame(time, players);
      drawLabels();
      lastTick = performance.now();
    }
    if (!modal.open || menu === 'actions') schedule();
  }
  // Observe the actual play area because mobile browser bars can change dvh without a window resize.
  if ('ResizeObserver' in window) new ResizeObserver(resizeWorld).observe(canvas);
  else addEventListener('resize', resizeWorld);
  addEventListener('pageshow', (e) => {
    if (e.persisted && !editor.active && getProfile() !== profile) void chooseProfile(getProfile());
  });
  document.addEventListener('visibilitychange', () => {
    updateAmbience();
    if (document.hidden) {
      cancelAnimationFrame(request);
      request = 0;
      atmosphere.pause();
    } else { updateHud(); schedule(); }
  });
  canvas.onwebglcontextrestored = () => location.reload();
}
export async function boot(scene) {
  const loading = el('loading');
  const retry = loading.querySelector('button');
  const sync = room.start();
  registerOffline();
  async function reconnect() {
    retry.disabled = true;
    try {
      if (!await room.reconnect() && !room.isReady) showSyncIssue();
    }
    finally { retry.disabled = false; }
  }
  function showSyncIssue() {
    if (room.lastError === 'permission-denied' || room.lastError === 'clock-range') {
      loading.querySelector('[role=status]').textContent = 'Chưa đồng bộ được. Kiểm tra ngày giờ tự động trên máy rồi thử lại.';
    }
    retry.hidden = false;
  }
  retry.onclick = reconnect;
  const slow = setTimeout(() => {
    if (!room.isReady) showSyncIssue();
  },6500);
  sync.then(() => {
    if (retry.onclick === reconnect) retry.hidden = true;
  });
  // Start building the world as soon as its own download finishes. Never
  // select a map or mount controls until both players have a known location.
  let loaded;
  try {
    const {createWorld} = await scene;
    try { view = createWorld(canvas); }
    catch (error) { throw Object.assign(new Error('WebGL initialization failed',{cause:error}),{name:'WebGLError'}); }
    editor = furnitureEditor({
      view, zone:()=>zone, visit:switchZone, dismiss, notify, play,
      redraw() { view.frame(time,players); if (!editor.active) drawLabels(); }
    });
    loaded = await editor.load(profile);
    warmDestinations();
    await sync;
  } finally {
    clearTimeout(slow);
  }
  view.resize();
  setup();
  editor.unlock(FocusState.data?.plant?.currentStage);
  chat = bindChat({ profile: () => profile, showMenu, notify, play, online: () => room.status === 'online', changed, recordError: room.recordError });
  setInterval(() => { if (!document.hidden) updateHud(); }, 5000);
  atmosphere = createAtmosphere(el('atmosphere'), () => {
    if (effects && !modal.open) play('thunder');
  });
  tree = bindTree({ view, profile: () => profile, showMenu, choice, hint, dismiss, notify, play, recordError: room.recordError });
  book = bindNotebook(
    () => profile,
    view.faces,
    () => {
      pointers.clear();
      atmosphere.pause();
      AudioEngine.setCicadas(false);
      play();
    },
    () => { updateAmbience(); schedule(); },
    () => { updateOwnNoteLabel(); updateMarkers(); if (areas) drawLabels(); },
    play
  );
  started = true;
  switchZone(players[profile].zone);
  if (autoFollow.matches) view.locate(profile, true);
  watchWeather((value) => {
    weather = value;
    applyTheme(weather);
    view.setWeather(weather, effects);
    updateAmbience();
    if (modal.open && menu === 'weather') renderForecast(choices, weather, effects);
    schedule();
  });
  view.frame(0, players);
  drawLabels();
  el('world').removeAttribute('inert');
  el('world').removeAttribute('aria-busy');
  loading.hidden = true;
  reportRelease();
  sceneDirty = false;
  lastTick = performance.now();
  if (!loaded) notify('Một số mẫu chưa tải được. Đang dùng đồ mặc định.');
  void followPush();
}
// Both cold starts and taps on an already running app open the same view.
// Never interrupt an in-progress write or discard a furniture edit.
let pendingPush, routing = false, routeRetry;
function receivePush({target, profile: owner}) {
  if (!profiles.includes(owner) || !['chat','settings','activity','notes','garden','weather'].includes(target)) return;
  pendingPush = {target, owner};
  void followPush();
}
async function followPush() {
  if (!pendingPush || !started || routing) return;
  clearTimeout(routeRetry);
  if (busy || editor.active) {
    routeRetry = setTimeout(followPush, 500);
    return;
  }
  const {target, owner} = pendingPush;
  pendingPush = null;
  routing = true;
  try {
    if (profile === owner && target === 'chat' && modal.open && menu === 'chat') return;
    for (const dialog of [modal, notebook]) {
      if (!dialog.open) continue;
      const closed = new Promise(resolve => dialog.addEventListener('close', resolve, {once:true}));
      dialog.close();
      await closed;
    }
    if (profile !== owner) await chooseProfile(owner);
    if (target === 'chat') chat.open();
    else if (target === 'settings') openNotifications();
    else if (target === 'weather') weatherPanel();
    else if (target === 'notes') book.openNotes();
    else if (target === 'garden') switchZone('garden');
    else {
      switchZone(players[profile].zone);
      activityPanel(areas.find(a => a.id === players[profile].area) || areas[0]);
    }
  } catch { notify('Chưa mở được mục này. Bạn thử lại nhé.'); }
  finally {
    routing = false;
    if (pendingPush) void followPush();
  }
}
let updateReady = false;
function offerUpdate() {
  const stamp = document.querySelector('.pause-version');
  if (!updateReady || !stamp || el('applyUpdate')) return;
  const apply = button('Mở phiên bản mới', () => location.reload(), 'choice');
  apply.id = 'applyUpdate';
  apply.textContent = 'Mở phiên bản mới';
  stamp.before(apply);
}
function reportRelease() {
  navigator.serviceWorker?.controller?.postMessage({
    type: 'SHELL_READY', version: document.querySelector('meta[name=pocket-release]')?.content
  });
}
function registerOffline() {
  function readPushHash() {
    const match = /^#push\/(activity|chat|garden|notes|settings|weather)\/(ppa|tbv)$/.exec(location.hash);
    if (!match) return;
    history.replaceState(history.state, '', location.pathname + location.search);
    receivePush({target:match[1], profile:match[2]});
  }
  window.addEventListener('hashchange', readPushHash);
  readPushHash();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', e => {
      if (e.data?.type === 'POCKET_OPEN') receivePush(e.data);
      if (e.data?.type === 'UPDATE_READY') {
        updateReady = true;
        offerUpdate();
      }
    });
    navigator.serviceWorker.addEventListener('controllerchange', reportRelease);
    // Keep this document on its current immutable assets. The updated
    // worker serves the new release on the next visit without a mid-boot reload.
    navigator.serviceWorker.register('./sw.js', {updateViaCache:'none'}).then((reg) => {
      const activate = (worker) => worker?.postMessage({ type: 'SKIP_WAITING' });
      if (reg.waiting && navigator.serviceWorker.controller) activate(reg.waiting);
      const watchInstallation = () => {
        const next = reg.installing;
        next?.addEventListener('statechange', () => {
          if (next.state === 'installed' && navigator.serviceWorker.controller) activate(next);
        });
      };
      watchInstallation();
      reg.addEventListener('updatefound', watchInstallation);
      let checked = performance.now();
      document.addEventListener('visibilitychange', () => {
        if (document.hidden || navigator.onLine === false) return;
        reportRelease();
        if (performance.now() - checked < 60000) return;
        checked = performance.now();
        void reg.update().catch(() => {});
      });
    }).catch(() => {});
  }
}
