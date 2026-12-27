import { pushOrigin, pushPublicKey } from './pushConfig.js';

export function defaultReminders(profile) {
  return {
    profile, reminders:['07:00','12:00','17:00','22:30'].map(time => ({time,enabled:true})),
    stale:true, messages:true, preview:false, water:true, notes:true,
    quiet:{enabled:true, start:'23:00', end:'06:30'}
  };
}
function decodeKey(value) {
  const b64 = value.replace(/-/g,'+').replace(/_/g,'/');
  return Uint8Array.from(atob(b64 + '='.repeat((4 - b64.length%4)%4)), c=>c.charCodeAt(0));
}

const errors = {
  subscription:'Địa chỉ nhận thông báo của trình duyệt này chưa được hỗ trợ.',
  expired:'Đăng ký đã hết hạn. Hãy bật lại thông báo.',
  slow:'Vui lòng chờ vài giây trước khi thử lại.',
  limit:'Phòng đã đủ thiết bị nhận thông báo.',
  rejected:'Dịch vụ đẩy đã từ chối yêu cầu. Hãy thử tắt và bật lại.',
  settings:'Vui lòng kiểm tra lại giờ nhắc.',
};
async function post(path, data, keepalive=false) {
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),14000);
  try {
    const result = await fetch(pushOrigin+path, {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data),
      signal:controller.signal, keepalive, credentials:'omit', redirect:'error', referrerPolicy:'no-referrer'
    });
    const response = await result.json();
    if (!result.ok) throw Object.assign(new Error(errors[response.error] || 'Dịch vụ chưa gửi được. Hãy thử lại.'), {code:response.error});
    return response;
  } catch (e) {
    if (typeof e.code === 'string') throw e;
    throw Error('Không kết nối được dịch vụ thông báo. Hãy kiểm tra mạng và thử lại.');
  } finally { clearTimeout(timer); }
}

// Wake a server read only after Firestore commits. Never forward a message body
// or subscription from the sender. The scheduled check covers failed requests.
export function signalChat(profile) {
  if (pushOrigin) void post('/signal',{profile},true).catch(()=>{});
}

export function notificationClient(currentProfile) {
  const storageKey = 'pocket-device-reminders-v1';
  let saved, busy = false, error = '', reg, subscription, enabled = false;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch {}
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints>1);
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches ||
    matchMedia('(display-mode: fullscreen)').matches;
  const supported = window.isSecureContext && 'Notification' in window &&
    'serviceWorker' in navigator && 'PushManager' in window;
  const state = () => ({
    supported, isIosBrowser:ios && !standalone, configured:!!(pushOrigin && pushPublicKey),
    permission:window.Notification?.permission ?? 'default', enabled, busy, error, settings:saved || defaultReminders(currentProfile())
  });
  function remember(settings) {
    saved = settings;
    try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch {}
  }
  async function run(operation) {
    if (busy) throw Error('Đang xử lý. Hãy đợi một chút.');
    busy = true;
    error = '';
    try { return await operation(); }
    catch(e) {
      if (e.code === 'expired') {
        enabled = false;
        await subscription?.unsubscribe().catch(()=>{});
        subscription = null;
      }
      error = e.name === 'NotAllowedError' ? 'Bạn chưa cho phép Pocket Space gửi thông báo.' :
        e.name === 'AbortError' ? 'Không đăng ký được. Kiểm tra kết nối rồi thử lại.' :
        e.message || 'Không thực hiện được yêu cầu.';
      throw Error(error);
    } finally { busy = false; }
  }
  async function storeSubscription(settings) {
    if (!subscription) throw Error('Vui lòng bật thông báo trước.');
    const data = await post('/subscribe',{settings,subscription:subscription.toJSON()});
    if (!data.settings) throw Error('Chưa lưu được thông báo.');
    remember(data.settings);
    enabled = true;
  }
  return {
    state,
    localTest: () => run(async () => {
      const permission = window.Notification.permission === 'granted' ? 'granted' :
        await window.Notification.requestPermission();
      if (permission !== 'granted') throw Error('Bạn chưa cho phép Pocket Space gửi thông báo.');
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification('Pocket Space · Thử trên máy', {
        body:'Chạm để thử mở cuộc trò chuyện. Không có tin nhắn nào được gửi.',
        data:{target:'chat', profile:currentProfile()}, tag:'pocket-local-test',
        icon:'./assets/icons/icon-192.png', lang:'vi'
      });
    }),
    check: () => run(async () => {
      let timeout;
      try {
        reg = await Promise.race([navigator.serviceWorker.ready,
          new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Chưa tải xong. Hãy mở lại ứng dụng khi có mạng.')),9000);})]);
      } finally {clearTimeout(timeout);}
      subscription = await reg.pushManager.getSubscription();
      if (!subscription) { enabled=false; return; }
      const data = await post('/check',{subscription:subscription.toJSON()});
      enabled = Boolean(data.settings);
      if (enabled) remember(data.settings);
    }),
    enable: settings => run(async () => {
      if (!reg) throw Error('Hãy đóng rồi mở lại mục Thông báo để kết nối.');
      // First asynchronous operation in the tap gesture. WebKit asks the user
      // directly when pushManager.subscribe is called from the Home Screen app.
      if (!subscription) subscription = await reg.pushManager.subscribe({
        userVisibleOnly:true, applicationServerKey:decodeKey(pushPublicKey)
      });
      await storeSubscription(settings);
    }),
    save: settings => run(()=>storeSubscription(settings)),
    test: (delay=0) => run(async () => {
      if (!enabled || !subscription) throw Error('Vui lòng bật thông báo trước.');
      const response = await post('/test',{subscription:subscription.toJSON(),delay});
      if (!(delay ? response.queued : response.accepted)) throw Error('Chưa gửi được thông báo thử.');
    }),
    disable: () => run(async () => {
      if (subscription) {
        await post('/disable',{subscription:subscription.toJSON()});
        enabled = false;
        await subscription.unsubscribe();
        subscription = null;
      }
      enabled = false;
    })
  };
}
