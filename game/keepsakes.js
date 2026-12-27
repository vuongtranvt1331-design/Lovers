// Only rendered scenes go into the device album. The DOM, messages, notes and HUD
// never enter the image. A unique event key prevents duplicate automatic shots.
import { miniature } from './miniatures.js';
import { FocusState } from '../js/state.js';
import { isChristmasSeason } from '../js/gameTime.js';

export const presents = {
  coffee: ['Cà phê ấm', 'Mình để cà phê cho bạn trên bàn nhé ☕'],
  flowers: ['Hoa tươi', 'Một bó hoa trên bàn dành cho bạn 🌷'],
  breakfast: ['Bữa sáng', 'Bữa sáng của bạn sẵn sàng rồi 🍳'],
  letter: ['Thư tay', 'Mình để một lá thư cho bạn trên bàn 💌']
};
export function presentOf(messages, now = Date.now()) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.kind !== 'text' || !(now >= msg.at && now - msg.at < 86400000)) continue;
    for (const [key,[,text]] of Object.entries(presents)) if (msg.text === text) return key;
  }
  return '';
}
const fabrics = [
  ['sofa','Sofa',['Bạc hà','Hồng đào','Mật ong','Xanh trời'],['#72be9b','#f99a81','#f9c460','#74a7dc']],
  ['rug','Thảm',['Xanh ngọc','Đất nung','Hoa cà','Denim'],['#378077','#b86952','#b189b8','#507da2']],
  ['bed','Chăn',['Xanh trời','Hồng phấn','Xanh trà','Kem bơ'],['#75a8ee','#ee909d','#91b781','#f6d889']]
];
const moments = {
  home_cooking:'Bữa cơm đầu tiên', home_gaming:'Chung một tay cầm', out_running:'Cùng chạy trong công viên',
  home_studying:'Buổi đọc sách', home_desk_work:'Cùng ngồi vào bàn', work_teaching:'Một ngày đứng lớp',
  social_cafe:'Hẹn nhau ở quán quen', home_sleeping:'Một đêm mưa'
};
export function milestone({zone,players,weather,stage,preview}) {
  if (zone === 'garden') return !preview && stage > 1 ? ['tree-' + stage,'Bonsai cấp ' + stage] : null;
  const {ppa:a,tbv:b} = players;
  if (a.zone !== zone || b.zone !== zone || a.id !== b.id) return null;
  if (a.id === 'home_sleeping' && !(weather.rain && weather.night)) return null;
  if (weather.local?.startsWith('2027-01-01')) return ['anniversary','365 ngày bên nhau'];
  return moments[a.id] ? [a.id, moments[a.id]] : null;
}
const node = (type, text, cls) => {
  const n = document.createElement(type);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const tag = id => {
  const n = node('i', '', 'mini');
  n.innerHTML = miniature(id);
  return n;
};

function openAlbum(name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('photos', {keyPath:'id'});
    let blocked = false;
    req.onblocked = () => { blocked=true; reject(new Error('Album blocked')); };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      if (blocked) { db.close(); return; }
      db.onversionchange = () => db.close();
      resolve((method, arg) => new Promise((ok, fail) => {
        const tx = db.transaction('photos', method === 'getAll' ? 'readonly' : 'readwrite');
        const records = tx.objectStore('photos');
        let op;
        if (method==='add') {
          const count=records.count();
          count.onsuccess=()=>{
            if (count.result >= 40) tx.abort();
            else op = records.add(arg);
          };
        } else op = records[method](arg);
        tx.oncomplete = () => ok(op.result);
        tx.onabort = () => fail(tx.error);
      }));
    };
  });
}

export function keepsakes({view, room, profile, showMenu, choice, hint, dismiss, notify, play, choices, modal, pause, capture, scene, changed, editFurniture}) {
  const key = 'pocket-miniature-v1' + (new URL(location.href).searchParams.has('emulator') ? '-demo' : '');
  let prefs = {}, photos = [], store, ready = false, saving = false, gift = '', candidate = '', since = 0;
  function readPrefs() {
    let p;
    try { p=JSON.parse(localStorage.getItem(key)); } catch {}
    if (!p || typeof p !== 'object' || Array.isArray(p)) p = {};
    if (!Array.isArray(p.seen)) p.seen = [];
    return p;
  }
  prefs = readPrefs();
  // Keep the legacy shared palette as the starting point for both profiles.
  const paletteFor = () => prefs.fabrics?.[profile()] ?? prefs;
  const update = () => {
    const {sofa,rug,bed} = paletteFor();
    view.setDecor({sofa,rug,bed,gift,photo:photos.find(p => p.id === prefs.print)?.url || ''});
  };
  function save(next) {
    try {
      const latest=readPrefs();
      const result = {...latest, ...next};
      if (next.seen) result.seen=[...new Set([...latest.seen,...next.seen])];
      if (next.level) result.level=Math.max(latest.level||1,next.level);
      localStorage.setItem(key, JSON.stringify(result));
      prefs = result;
      update();
      return true;
    } catch { return false; }
  }
  update();
  async function load() {
    ready=false;
    try {
      store ||= await openAlbum(key);
      photos = (await store('getAll')).sort((a,b)=>b.at-a.at);
      update();
    } catch { store=null; }
    ready=true;
    if (modal.open && modal.dataset.menu==='album') album();
  }
  void load();
  window.addEventListener('storage', e=>{
    if (e.key!==key && e.key!==key+'-album') return;
    prefs=readPrefs();
    update();
    if(e.key===key+'-album') void load();
  });
  function albumChanged() {
    try { localStorage.setItem(key+'-album',String(Date.now())); } catch {}
  }
  const show = (title, kind) => {
    showMenu(title,kind);
    const back = node('button','‹','return-pause');
    back.setAttribute('aria-label','Về menu');
    back.onclick = pause;
    modal.querySelector('header').prepend(back);
  };
  function sync() {
    const data = FocusState.data;
    const fresh = presentOf(data?.messages ?? []);
    if (fresh !== gift) { gift = fresh; update(); }
    const level = data?.plant?.currentStage || 1;
    if (level > (prefs.level || 1)) save({level});
  }
  function decorate() {
    show('Màu vải · ' + profile().toUpperCase(), 'decorate');
    const level = prefs.level || 1;
    hint('Đổi màu trên thiết bị này. Màu mới mở theo cấp Bonsai và được giữ lại khi cây héo.');
    for (const [id,label,names,palette] of fabrics) {
      const group = node('section','', 'fabrics');
      const title = node('b',label + ' · ' + names[paletteFor()[id] || 0]);
      const row = node('div');
      const set = (index) => {
        for(const [i,sw] of [...row.children].entries()) {
          sw.setAttribute('aria-pressed', String(index===i));
          if (!sw.disabled) sw.textContent = index === i ? '✓' : '';
        }
      };
      for (const [i,name] of names.entries()) {
        const stage = [1,1,3,6][i];
        const sw = node('button');
        sw.style.setProperty('--swatch', palette[i]);
        sw.title = name;
        sw.setAttribute('aria-label',label + ' · ' + name + (level < stage ? ' · Mở ở cấp ' + stage : ''));
        if (level < stage) { sw.disabled = true; sw.textContent='Cấp '+stage; }
        sw.onclick = () => {
          const {sofa,rug,bed} = paletteFor();
          if (save({fabrics:{...readPrefs().fabrics,[profile()]:{sofa,rug,bed,[id]:i}}})) {
            title.textContent=label+' · '+name;
            set(i);
            play();
            capture(false);
          } else title.textContent='Không lưu được trên máy';
        };
        row.append(sw);
      }
      set(paletteFor()[id] || 0);
      group.append(title,row);
      choices.append(group);
    }
    choice('Xem căn nhà', null, () => { dismiss(); scene.home(); }, true, tag('sofa'));
  }

  function give() {
    const from = profile(), to = from === 'ppa' ? 'tbv' : 'ppa';
    show('Tặng ' + to.toUpperCase(), 'gifts');
    const detail = hint('Chạm để gửi lời nhắn. Món quà mới nhất sẽ ở trên bàn phòng khách trong 24 giờ.');
    for (const [id,[label,text]] of Object.entries(presents)) {
      choice(label,text,async () => {
        if (sending || profile() !== from) return;
        if (room.status !== 'online') { detail.textContent='Đợi kết nối lại để tặng quà nhé.'; return; }
        sending=true;
        for(const b of choices.querySelectorAll('button')) b.disabled=true;
        detail.textContent='Đang gửi…';
        try {
          if (!await FocusState.send(from,to,'text',text)) throw Error();
          changed();
          play('chime');
          if (modal.open && detail.isConnected && profile()===from) { dismiss(); scene.home(); }
          notify('Đã tặng ' + label.toLowerCase() + ' cho ' + to.toUpperCase());
        } catch {
          detail.textContent='Chưa gửi được. Hãy thử lại khi có mạng.';
          if (!modal.open || !detail.isConnected) notify(detail.textContent);
          if (detail.isConnected) for(const b of choices.querySelectorAll('button')) b.disabled=false;
        } finally { sending=false; }
      },false,tag(id));
    }
  }
  let sending = false, retryAt = 0;
  async function shoot(id, title, auto = false) {
    if (saving || !store || !ready) return;
    saving = true;
    const original = choices.firstElementChild;
    try {
      const url = capture(true, auto);
      if (!url?.startsWith('data:image/')) throw Error();
      const item = {id, title, at:Date.now(), url};
      await store('add',item);
      albumChanged();
      photos.unshift(item);
      if (auto) save({seen:[...prefs.seen,id]});
      if (modal.open && modal.dataset.menu==='album' && original?.isConnected) album();
      else notify('Đã lưu kỷ niệm · '+title);
      play('chime');
    } catch (error) {
      retryAt=Date.now()+60000;
      if (auto && error?.name==='ConstraintError') void load();
      else if (!auto && modal.open && modal.dataset.menu==='album') hint('Không lưu được ảnh. Hãy kiểm tra dung lượng máy.');
      else notify('Không lưu được ảnh trên máy.');
    } finally { saving = false; }
  }
  function inspect(p) {
    showMenu(p.title,'print');
    const image=node('img','','memory-large');
    image.src=p.url;
    image.alt=p.title;
    choices.append(image);
    const pinned=prefs.print===p.id;
    choice(pinned?'Gỡ khỏi khung ảnh':'Đặt vào khung ảnh ở nhà',null,()=>{
      if (save({print:pinned?'':p.id})) { dismiss(); scene.home(); play(); }
      else hint('Không lưu được thay đổi.');
    },true,tag('album'));
    const link=node('a','Tải ảnh','choice');
    link.href=p.url;
    link.download='Pocket-Space-'+p.at+'.jpg';
    choices.append(link);
    choice('Xóa ảnh',null,()=>{
      showMenu('Xóa ảnh này?', 'remove');
      choice('Giữ lại', null, ()=>inspect(p),true);
      choice('Xóa khỏi thiết bị', null, async ()=>{
        try {
          await store('delete',p.id);
          albumChanged();
          photos=photos.filter(other=>other.id!==p.id);
          if (prefs.print===p.id) save({print:''});
          update();
          if(modal.open && modal.dataset.menu==='remove') album();
        } catch {hint('Không thể xóa ảnh.');}
      });
    });
    choice('Trở về album',null,album);
  }
  function album() {
    show('Kỷ niệm','album');
    if (!store || !ready) {
      hint(ready ? 'Bộ nhớ ảnh không khả dụng trong trình duyệt này.' : 'Đang mở album…');
      if (ready) choice('Thử lại',null,()=>{ void load(); album(); });
      return;
    }
    const snap = choice('Chụp cảnh hiện tại',null,()=>shoot('snap-'+Date.now(),scene.title()),true,tag('camera'));
    snap.disabled=photos.length>=40;
    if(snap.disabled) hint('Album đủ 40 ảnh. Hãy tải ảnh về và xóa bớt để chụp tiếp.');
    choice('Tự lưu khoảnh khắc · '+(prefs.manual?'Tắt':'Bật'),null,()=>{
      if (save({manual:!prefs.manual})) album();
      else hint('Không lưu được cài đặt.');
    },!prefs.manual);
    hint('Ảnh trên máy này chỉ có cảnh 3D. Chạm ảnh để tải về hoặc đặt vào khung ở nhà.');
    if (!photos.length) return;
    const grid=node('div','','album-grid');
    for(const p of photos) {
      const card=node('button');
      const photo=node('img');
      photo.alt='';
      photo.loading='lazy';
      photo.src=p.url;
      card.append(photo,node('b',(prefs.print===p.id?'♥ ':'')+p.title),node('small',new Date(p.at).toLocaleDateString('vi-VN')));
      card.onclick=()=>inspect(p);
      grid.append(card);
    }
    choices.append(grid);
  }

  function tick(zone,weather,preview) {
    if (gift && !presentOf(FocusState.data?.messages ?? [])) {gift='';update();}
    if (!ready || !store || prefs.manual || saving || photos.length>=40 || modal.open || Date.now()<retryAt ||
        room.status!=='online' || room.pending || document.hidden) return;
    const event = milestone({zone,players:room.players,weather,stage:FocusState.data?.plant?.currentStage,preview});
    if (!event) { candidate=''; return; }
    const [id,title] = event;
    if (candidate!==id) {candidate=id;since=Date.now();return;}
    if (Date.now()-since < 2300 || photos.some(p=>p.id===id) || prefs.seen?.includes(id)) return;
    const subjects=zone === 'garden' ? [view.project(0,.5,0),view.project(0,3.3,0)]
      : [view.actorHit('ppa'),view.actorHit('tbv')];
    if (subjects.some(point=>{
      if (!point) return true;
      const [x,y,unit=24]=point;
      return x<unit*.7 || y<unit || x>=scene.width()-unit*.7 || y>=scene.height()-unit;
    })) return;
    void shoot(id,title,true);
  }
  function shortcuts() {
    const row=node('div','','studio-row');
    for(const [id,title,open] of [['sofa','Trang trí',editFurniture],['album','Kỷ niệm',album],['flowers','Tặng quà',give]]) {
      const button=node('button',title);
      button.prepend(tag(id));
      button.onclick=()=>{ play(); open(); };
      row.append(button);
    }
    choices.append(row);
    choice('Màu vải',null,decorate,false,tag('sofa'));
    if (isChristmasSeason()) {
      let enabled=false;
      try { enabled = localStorage.getItem('pocket-3d-festive')==='on'; } catch {}
      choice('Trang phục & cây Noel · '+(enabled?'Bật':'Tắt'), 'Tải lại khi đổi',()=>{
        try {
          localStorage.setItem('pocket-3d-festive',enabled?'off':'on');
          location.reload();
        } catch {hint('Không lưu được tuỳ chọn.');}
      },enabled);
    }
  }
  return {sync,shortcuts,tick,refreshProfile:update};
}
