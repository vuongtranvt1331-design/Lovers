import { icon } from './icons.js';

// The standard pieces are part of the base rooms. Additional models are small,
// independent constructors, never dereferenced from arbitrary stored paths.
export const furnitureCatalog = {
  fridge:  ['Tủ lạnh', 'Cổ điển', 'Hai cánh', 'Khoang lạnh'],
  kitchen: ['Tủ bếp', 'Xanh ngọc', 'Gỗ sồi', 'Ánh ngọc trai'],
  bed:     ['Giường ngủ', 'Ấm áp', 'Gỗ tự nhiên', 'Giường nổi'],
  sofa:    ['Sofa', 'Êm ái', 'Gỗ tếch', 'Vỏ sò'],
  plant:   ['Cây trong nhà', 'Mặc định', 'Thông nhỏ', 'Cây đào'],
  officePlant: ['Cây chỗ làm', 'Mặc định', 'Thông nhỏ', 'Cây đào'],
  chairs: ['Đôi ghế đọc sách', 'Hồng đào', 'Mật ong', 'Bạc hà'],
  board:   ['Bảng dạy học', 'Bảng phấn', 'Bảng từ', 'Thiên văn'],
  desks:   ['Bàn giáo viên', 'Gỗ mật ong', 'Nâng hạ', 'Màn hình cong'],
  meeting: ['Bàn họp', 'Gỗ ấm', 'Bầu dục', 'Trình chiếu 3D']
};
const keys = Object.keys(furnitureCatalog);
// The first style is always available. Plant variants are shared assets, with
// independent choices for the two rooms. All other milestones are permanent.
const stages = {
  plant:[1,1], officePlant:[1,1], chairs:[1,3],
  sofa:[2,5], bed:[2,6], fridge:[3,7], kitchen:[3,7],
  board:[4,8], desks:[4,8], meeting:[4,9],
};
const palettes = {
  sofa:[['Bạc hà','#72be9b'],['Hồng đào','#f99a81'],['Mật ong','#f9c460'],['Xanh trời','#74a7dc']],
  bed:[['Xanh trời','#75a8ee'],['Hồng phấn','#ee909d'],['Xanh trà','#91b781'],['Kem bơ','#f6d889']],
};
const modelKey = (id,style) => (id === 'officePlant' ? 'plant' : id) + '-' + style;
export function unlockAt(id, option, color = false) {
  if (color) return palettes[id] ? [1,1,3,6][option] : undefined;
  return option === 0 ? 1 : stages[id]?.[option-1];
}
const validStage = n => Number.isInteger(n) && n >= 1 && n <= 9 ? n : 1;
const readLocal = key => {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
};
const swatches = {'Hồng đào':'#ffad97','Mật ong':'#ffca69','Bạc hà':'#82dfbf'};
const isSeat = id => id === 'chairs';
export function normaliseChoices(value) {
  const result = Object.fromEntries(keys.filter(id => [1,2].includes(value?.[id])).map(id => [id,value[id]]));
  // The right seat used reversed indices for peach and honey. Its only
  // non-default swatch that isn't already the new default is mint.
  if (!result.chairs && [1,2].includes(value?.chairLeft)) result.chairs = value.chairLeft;
  if (!result.chairs && value?.chairRight === 2) result.chairs = 2;
  return result;
}
export function readDesign(record, legacy, owner) {
  const styles = normaliseChoices(record);
  const old = legacy?.fabrics?.[owner] ?? legacy;
  const colors = {};
  for (const id of ['sofa','bed','rug']) {
    const value = record?.colors?.[id] ?? old?.[id];
    colors[id] = [1,2,3].includes(value) ? value : 0;
  }
  // Users can reselect their pre-update variants, even after trying other ones.
  const owned = new Set(Array.isArray(record?.owned) ? record.owned.filter(v => typeof v === 'string') : []);
  if (record?.chairRight === 2) owned.add('chairs-2');
  for (const [id,style] of Object.entries(styles)) owned.add(id + '-' + style);
  for (const id of Object.keys(palettes)) owned.add(id + '-color-' + colors[id]);
  return {styles, colors, owned};
}
const brush = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="16" height="7" rx="2" fill="#87dabb"/><path d="M18 6h3v6l-10 2v2"/><rect x="9" y="16" width="4" height="6" rx="1" fill="#ffc362"/></svg>';

export function furnitureEditor({view,zone,visit,redraw,dismiss,notify,play}) {
  const world = document.getElementById('world');
  const release = document.querySelector('meta[name="pocket-release"]')?.content || 'dev';
  const demo = new URL(location.href).searchParams.has('emulator');
  const storageKey = owner => 'pocket-furniture-v1:' + owner + (demo ? '-demo' : '');
  const legacyKey = 'pocket-miniature-v1' + (demo ? '-demo' : '');
  const stageKey = 'pocket-furniture-stage-v1' + (demo ? '-demo' : '');
  let level = Math.max(validStage(readLocal(legacyKey).level), validStage(readLocal(stageKey)));
  const models = new Map(), pending = new Map(), failed = new Set();
  let saved = {}, draft, savedColors, colors, owned, owner, previous, selected, entry = 0;
  const unlocked = (id,i,color=false) => level >= unlockAt(id,i,color) || owned.has(id+(color ? '-color-' : '-')+i);
  const modal = document.createElement('dialog');
  modal.id = 'furnitureEditor';
  modal.setAttribute('aria-label','Trang trí nội thất');
  modal.innerHTML =
    '<div class="furn-head"><button id="cancelFurniture" aria-label="Hủy thay đổi" title="Hủy">' + icon('x') + '</button>' +
    '<div class="furn-tabs"><button data-room="home" aria-label="Nhà">' + icon('home') + '</button><button data-room="school" aria-label="Chỗ làm">' + icon('school') + '</button></div>' +
    '<button id="saveFurniture">' + icon('check') + 'Lưu</button></div>' +
    '<div class="furn-pins"></div><div class="furn-panel"><div class="furn-caption">' +
    '<b aria-live="polite"></b><span></span></div><div class="furn-styles"></div>' +
    '<div class="furn-colors" role="group" hidden></div><p role="status" hidden></p></div>';
  document.body.append(modal);
  const find = selector => modal.querySelector(selector);
  const pins = find('.furn-pins'), panel = find('.furn-panel'), status = find('p');
  const styleButtons = [0,1,2].map(i => {
    const btn = document.createElement('button');
    btn.dataset.style = i;
    btn.innerHTML = '<i>' + icon('check') + '</i><span></span><small></small>';
    btn.onclick = () => preview(i);
    find('.furn-styles').append(btn);
    return btn;
  });
  const colorBar = find('.furn-colors');
  const colorButtons = [0,1,2,3].map(i => {
    const btn = document.createElement('button');
    btn.dataset.color = i;
    btn.onclick = () => {
      if (!palettes[selected] || !unlocked(selected,i,true) || colors[selected] === i) return;
      colors[selected] = i;
      view.setDecor({...colors});
      controls();
      play();
    };
    colorBar.append(btn);
    return btn;
  });

  async function fetchModel(id, style) {
    if (isSeat(id)) return true;
    const key = modelKey(id,style);
    if (models.has(key)) return true;
    if (pending.has(key)) return pending.get(key);
    const url = new URL('assets/furniture/' + key + '.js', document.baseURI);
    url.searchParams.set('v',release);
    if (failed.has(key)) url.searchParams.set('retry',String(entry));
    const task = import(url.href).then(module => {
      if (typeof module.default !== 'function') throw Error('Missing furniture constructor');
      models.set(key,module.default);
      failed.delete(key);
      return true;
    }).catch(() => {
      failed.add(key);
      return false;
    }).finally(() => pending.delete(key));
    pending.set(key,task);
    return task;
  }
  function apply(values) {
    const loaded = {};
    for (const [id,style] of Object.entries(values)) {
      const model = isSeat(id) ? style : models.get(modelKey(id,style));
      if (model) loaded[id] = model;
    }
    view.setFurniture(loaded);
  }
  // On boot or profile change request only that player's saved models.
  async function load(id) {
    const design = readDesign(readLocal(storageKey(id)), readLocal(legacyKey), id);
    const choices = design.styles;
    const result = await Promise.all(Object.entries(choices).map(([key,style]) => fetchModel(key,style)));
    owner = id;
    saved = choices;
    savedColors = design.colors;
    owned = design.owned;
    view.setDecor(savedColors);
    apply(saved);
    return result.every(Boolean);
  }
  function reposition() {
    if (!modal.open) return;
    const head = find('.furn-head').getBoundingClientRect();
    const bounds = panel.getBoundingClientRect();
    view.editCamera({top:head.bottom+5, bottom:modal.clientHeight-bounds.top+5});
    const used = [];
    for (const {id,at} of view.furnitureSpots()) {
      const pin = find('[data-piece="'+id+'"]');
      if (!pin) continue;
      let [x,y] = view.project(...at);
      // Leave the object visible below its touch target.
      pin.dataset.x=x;
      pin.dataset.y=y;
      const lift = id==='fridge' ? 1.12 : id==='plant' || id==='officePlant' ? .94 : .68;
      y=view.project(at[0],at[1]+lift,at[2])[1] - 15;
      x = Math.max(23,Math.min(modal.clientWidth-23,x));
      y = Math.max(head.bottom+22,Math.min(bounds.top-22,y));
      // Keep close neighbours independently tappable in short landscape views.
      for (const [px,py] of used) {
        if (Math.abs(x-px)<44 && Math.abs(y-py)<44) {
          if (py+45<=bounds.top-20) y=py+45;
          else y=py-45;
        }
      }
      used.push([x,y]);
      pin.style.left = x+'px';
      pin.style.top = y+'px';
    }
  }
  function controls() {
    find('.furn-caption b').textContent = furnitureCatalog[selected][0];
    find('.furn-caption span').textContent = owner.toUpperCase() + ' · Bonsai cấp ' + level;
    for (const btn of pins.children) btn.setAttribute('aria-pressed',String(btn.dataset.piece===selected));
    for (const [i,btn] of styleButtons.entries()) {
      const key = modelKey(selected,i);
      const locked = !unlocked(selected,i);
      btn.disabled = locked || i>0 && !isSeat(selected) && !models.has(key);
      btn.dataset.locked = String(locked);
      btn.querySelector('small').innerHTML = locked ? icon('lock') + 'Cấp ' + unlockAt(selected,i) : '';
      const label = furnitureCatalog[selected][i+1];
      btn.querySelector('span').textContent = label;
      btn.classList.toggle('color-choice',isSeat(selected));
      btn.style.setProperty('--swatch',swatches[label] || 'transparent');
      btn.setAttribute('aria-pressed',String((draft[selected] || 0)===i));
    }
    const palette = palettes[selected];
    colorBar.hidden = !palette;
    if (palette) {
      colorBar.setAttribute('aria-label', selected === 'bed' ? 'Màu chăn' : 'Màu sofa');
      for (const [i,btn] of colorButtons.entries()) {
        const [name,hex] = palette[i];
        const picked = colors[selected] === i;
        btn.disabled = !unlocked(selected,i,true);
        const label = btn.disabled ? name + ' · Mở ở cấp ' + unlockAt(selected,i,true) : name;
        btn.title = label;
        btn.setAttribute('aria-label',label);
        btn.setAttribute('aria-pressed',String(picked));
        btn.style.setProperty('--swatch',hex);
        btn.innerHTML = '<i>' + (btn.disabled ? icon('lock') + unlockAt(selected,i,true) : picked ? icon('check') : '') + '</i>';
      }
    }
    const unavailable = [1,2].some(i => unlocked(selected,i) && failed.has(modelKey(selected,i)));
    status.hidden = !unavailable;
    status.textContent = unavailable ? 'Thiếu mẫu. Kết nối mạng rồi mở lại Trang trí.' : '';
    reposition();
    redraw();
  }
  function preview(style) {
    if (!unlocked(selected,style) || (draft[selected] || 0) === style) return;
    if (style) draft[selected] = style;
    else delete draft[selected];
    apply(draft);
    visit(zone(),true);
    controls();
    play();
  }
  function room(key) {
    visit(key,true);
    for (const tab of modal.querySelectorAll('[data-room]')) tab.setAttribute('aria-pressed',String(tab.dataset.room===key));
    pins.replaceChildren();
    const points = view.furnitureSpots();
    selected = points[0].id;
    for (const {id} of points) {
      const pin = document.createElement('button');
      pin.dataset.piece = id;
      pin.innerHTML = brush;
      pin.title = furnitureCatalog[id][0];
      pin.setAttribute('aria-label',pin.title);
      pin.onclick = () => { selected=id; controls(); play(); };
      pins.append(pin);
    }
    controls();
  }
  async function open() {
    if (modal.open) return;
    ++entry;
    level = Math.max(level,validStage(readLocal(stageKey)));
    previous = {zone:zone(),camera:view.cameraState()};
    draft = {...saved};
    colors = {...savedColors};
    dismiss();
    world.classList.add('furnishing');
    modal.showModal();
    room(previous.zone==='school' ? 'school' : 'home');
    await preload(entry);
  }
  async function preload(n) {
    // Only fetch unlocked designs. The two rooms share the same plant modules.
    await Promise.all(keys.filter(id=>!isSeat(id)).flatMap(id => [1,2].map(async style => {
      if (!unlocked(id,style)) return;
      await fetchModel(id,style);
      if (modal.open && entry===n && selected===id) {
        styleButtons[style].disabled = !models.has(modelKey(id,style));
      }
    })));
    if (!modal.open || n!==entry) return;
    apply(draft);
    visit(zone(),true);
    controls();
  }
  function unlock(current) {
    if (validStage(current) <= level) return;
    level = Math.max(current,validStage(readLocal(stageKey)));
    try { localStorage.setItem(stageKey,JSON.stringify(level)); } catch {}
    if (modal.open) {
      controls();
      void preload(entry);
    }
  }
  function close(save) {
    if (!modal.open) return;
    if (save) {
      // Styles and colors commit together, and the two profiles never share a key.
      try { localStorage.setItem(storageKey(owner), JSON.stringify({...draft, colors, owned:[...owned]})); }
      catch {
        status.textContent='Máy chưa lưu được. Hãy kiểm tra dung lượng rồi thử lại.';
        status.hidden=false;
        return;
      }
      saved = draft;
      savedColors = colors;
    }
    modal.close();
    world.classList.remove('furnishing');
    view.setDecor(savedColors);
    apply(saved);
    visit(previous.zone,true);
    view.editCamera(null,previous.camera);
    redraw();
    if (save) { notify('Đã lưu nội thất của '+owner.toUpperCase()+' trên máy này.'); play('chime'); }
  }
  for (const tab of modal.querySelectorAll('[data-room]')) tab.onclick = () => room(tab.dataset.room);
  modal.onclick = e => {
    if (e.target !== modal) return;
    let closest, distance = 41;
    for (const pin of pins.children) {
      const d = Math.hypot(e.clientX-Number(pin.dataset.x),e.clientY-Number(pin.dataset.y));
      if (d<distance) { closest=pin; distance=d; }
    }
    closest?.click();
  };
  find('#saveFurniture').onclick = () => close(true);
  find('#cancelFurniture').onclick = () => close(false);
  modal.oncancel = event => { event.preventDefault(); close(false); };
  return {open,load,unlock,reposition,get active(){return modal.open;}};
}
