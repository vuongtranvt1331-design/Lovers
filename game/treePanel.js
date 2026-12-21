import { PocketDB } from '../js/db.js?v=pocket-3d-3';
import { FocusState } from '../js/state.js?v=pocket-3d-3';
import { STAGE_PROGRESSION_DAYS, STAGE_TARGETS } from '../js/catalog.js?v=pocket-3d-3';

const levels = [
  'Mầm hạt',
  'Mầm vươn',
  'Chồi non',
  'Uốn cành',
  'Bonsai mini',
  'Kết nụ',
  'Đơm hoa',
  'Nở rộ',
  'Cổ thụ'
];
const ids = ['ppa', 'tbv'];
const el = (id) => document.getElementById(id);
export function bindTree({ view, profile, showMenu, choice, hint, dismiss, notify, play, cloud }) {
  let stop,
    clock,
    status,
    preview = 0,
    pending = false,
    active = false,
    refreshing = false,
    loaded = false;
  function read() {
    const { users, plant } = FocusState.data;
    const today = plant.date === FocusState.today();
    const values = ids.map((id) => (today ? users[id].waterDropsToday : 0));
    const available = today ? users[profile()].waterDropsAvailable : 0;
    return { plant, values, total: values[0] + values[1], target: plant.targetDrops, available, today };
  }
  function render() {
    if (!active) return;
    const { plant, values, total, target, available, today } = read();
    const live = loaded && today;
    const online = status === 'online';
    el('gardenTotal').textContent = live
      ? total + ' / ' + target + ' giọt' + (online ? '' : ' · cũ')
      : online || status === 'connecting'
        ? 'Đang đồng bộ…'
        : 'Chưa kết nối';
    for (const [i, id] of ids.entries()) {
      const share = el(id + 'Share');
      share.dataset.checked = String(live && values[i] > 0);
      share.querySelector('b').textContent = live ? Math.round((values[i] * 100) / target) + '%' : '—';
      share.title = id.toUpperCase() + (live ? ' · ' + values[i] + ' giọt' : '');
      el(id + 'Water').style.width = (live ? (values[i] * 100) / Math.max(total, target) : 0) + '%';
    }
    const stage = plant.currentStage;
    el('plantName').textContent = loaded ? stage + ' · ' + levels[stage - 1] : 'Bonsai';
    el('treeAmount').textContent =
      live && online ? 'Tưới cây · ' + available : online || status === 'connecting' ? 'Đang tải…' : 'Kết nối lại';
    el('careRow').hidden = Boolean(preview);
    el('previewRow').hidden = !preview;
    if (preview) el('previewLabel').textContent = 'Xem thử · ' + preview + '/9 · ' + levels[preview - 1];
    view.setTree({ stage: preview || stage, wilted: !preview && plant.wilted, watered: !preview && total > 0 });
  }

  async function refresh() {
    if (!active || refreshing || document.hidden || status !== 'online') return;
    refreshing = true;
    try {
      if (!cloud && (!loaded || FocusState.nextRefreshAt() <= Date.now())) {
        await FocusState.refresh();
        loaded = true;
      }
    } catch {
      if (active) notify('Chưa cập nhật được tiến độ cây.');
    } finally {
      refreshing = false;
      render();
    }
  }

  function setActive(on) {
    active = on;
    el('treeTools').hidden = !active;
    preview = 0;
    stop?.();
    clearInterval(clock);
    if (!active) return;
    status = 'connecting';
    stop = PocketDB.subscribe((feed) => {
      const previous = status;
      status = feed.status;
      if (feed.raw) {
        if (!cloud) FocusState.applyRemote(feed.raw);
        loaded = true;
      }
      render();
      if (previous !== status && status === 'online') void refresh();
    });
    void PocketDB.start().catch(() => render());
    clock = setInterval(refresh, 15000);
    render();
  }

  function browse(stage) {
    dismiss();
    preview = stage;
    view.reset();
    play();
    render();
  }
  async function water() {
    if (pending || !active || preview || status !== 'online') return;
    const id = profile();
    pending = true;
    dismiss();
    try {
      const spent = await FocusState.waterPlant(id);
      if (!active) return;
      if (spent) {
        preview = 0;
        view.water();
        play('waterDrop');
        notify(id.toUpperCase() + ' đã tưới ' + spent + ' giọt');
      } else notify('Bạn đã dùng hết số giọt hiện có.');
    } catch {
      notify('Chưa tưới được. Hãy kiểm tra kết nối rồi thử lại.');
    } finally {
      pending = false;
      render();
    }
  }
  function open() {
    if (!active || pending) return;
    if (preview) {
      browse(0);
      return;
    }
    const { plant, values, total, target, available, today } = read();
    showMenu('Bonsai của hai đứa', 'water');
    if (!loaded || status !== 'online' || !today) {
      hint('Cần kết nối với sổ chung để tưới. Cây sẽ cập nhật khi có mạng.');
      choice('Kết nối lại', null, () => {
        dismiss();
        void PocketDB.reconnect()
          .then(refresh)
          .catch(() => notify('Chưa kết nối được với vườn chung.'));
      });
    } else {
      const progress = Math.min(STAGE_PROGRESSION_DAYS, plant.streakDays + Number(total >= target));
      hint(
        'Cấp ' +
          plant.currentStage +
          ' · ' +
          levels[plant.currentStage - 1] +
          (plant.wilted ? ' · Héo' : '') +
          (plant.currentStage === 9 ? '' : ' · ' + progress + '/' + STAGE_PROGRESSION_DAYS + ' ngày')
      );
      hint('PPA ' + values[0] + ' giọt  ·  TBV ' + values[1] + ' giọt');
      if (available)
        choice(
          'Tưới ' + available + ' giọt',
          profile().toUpperCase() + ' · Dùng hết số giọt đang giữ',
          water,
          true
        ).id = 'confirmWater';
      else
        hint(
          profile().toUpperCase() +
            ' chưa có giọt để tưới. Hoàn thành 5 ghi chú hôm nay hoặc tích nước từ hoạt động trong phòng chung.'
        );
    }
    choice('Xem 9 giai đoạn', 'Mỗi cấp cần 10 ngày tưới đủ.', () => browse(plant.currentStage));
  }
  for (const id of ids) el(id + 'Share').querySelector('img').src = view.faces[id];
  el('treeWater').onclick = el('gardenBar').onclick = open;
  el('treeLevel').onclick = () => browse(FocusState.data.plant.currentStage);
  el('exitPreview').onclick = () => browse(0);
  el('treePrev').onclick = () => browse(preview === 1 ? STAGE_TARGETS.length : preview - 1);
  el('treeNext').onclick = () => browse(preview === STAGE_TARGETS.length ? 1 : preview + 1);
  document.addEventListener('visibilitychange', refresh);
  return { setActive, open };
}
