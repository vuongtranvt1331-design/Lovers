// Overpacked Mini-Game Embed SDK (ES Module)
// Mounts Overpacked inside any parent web game (React, Vue, Phaser, Three.js, Unity WebGL, Electron, etc.)
// with full cross-network Co-op support and bidirectional event/command messaging.

export function mountOverpacked(container, options = {}) {
  const target = typeof container === 'string' ? document.querySelector(container) : container;
  if (!target) throw new Error('OverpackedEmbed: container element not found');

  const {
    entryUrl = './index.html',
    skipIntro = true,
    embed = true,
    relay = '',
    iceServers = null,
    room = '',
    autojoin = false,
    skin = '',
    sound,
    width = '100%',
    height = '100%',
    className = 'overpacked-embed-frame',
    onReady,
    onEvent,
    onLevelStart,
    onLevelComplete,
    onLevelFailed,
    onRoomCreated,
    onRoomJoined,
    onRoomClosed,
    onExit
  } = options;

  const url = new URL(entryUrl, typeof location !== 'undefined' ? location.href : 'http://localhost/');
  if (embed) url.searchParams.set('embed', '1');
  if (skipIntro) url.searchParams.set('skipIntro', '1');
  if (relay) url.searchParams.set('relay', relay);
  if (room) url.searchParams.set('room', String(room).toUpperCase());
  if (autojoin) url.searchParams.set('autojoin', '1');
  if (skin) url.searchParams.set('skin', skin);

  const iframe = document.createElement('iframe');
  iframe.src = url.href;
  iframe.className = className;
  iframe.allow = 'autoplay; fullscreen; clipboard-read; clipboard-write; gamepad';
  iframe.allowFullscreen = true;
  iframe.style.width = width;
  iframe.style.height = height;
  iframe.style.border = '0';
  iframe.style.display = 'block';
  iframe.title = 'Overpacked Mini-Game';

  const queue = [];
  let isReady = false;
  let destroyed = false;

  function post(command, extra = {}) {
    if (destroyed) return;
    const msg = { target: 'overpacked', command, ...extra };
    if (!isReady && command !== 'configure') {
      queue.push(msg);
      return;
    }
    try {
      iframe.contentWindow?.postMessage(msg, '*');
    } catch {}
  }

  function handleMessage(e) {
    if (destroyed || e.source !== iframe.contentWindow) return;
    const data = e.data;
    if (!data || data.source !== 'overpacked') return;

    if (data.event === 'ready') {
      isReady = true;
      const cfg = {};
      if (relay) cfg.relay = relay;
      if (Array.isArray(iceServers) && iceServers.length) cfg.iceServers = iceServers;
      if (skin) cfg.skin = skin;
      if (typeof sound === 'boolean') cfg.sound = sound;
      if (Object.keys(cfg).length) post('configure', { config: cfg });
      while (queue.length) {
        try { iframe.contentWindow?.postMessage(queue.shift(), '*'); } catch {}
      }
      onReady?.(data);
    }
    onEvent?.(data);
    if (data.event === 'levelStart') onLevelStart?.(data);
    else if (data.event === 'levelComplete') onLevelComplete?.(data);
    else if (data.event === 'levelFailed') onLevelFailed?.(data);
    else if (data.event === 'roomCreated') onRoomCreated?.(data);
    else if (data.event === 'roomJoined') onRoomJoined?.(data);
    else if (data.event === 'roomClosed') onRoomClosed?.(data);
    else if (data.event === 'exit') onExit?.(data);
  }

  window.addEventListener('message', handleMessage);
  target.appendChild(iframe);

  return {
    iframe,
    get ready() { return isReady; },
    send: post,
    configure(config) { post('configure', { config }); },
    openCoop(roomCode = '', shouldAutoJoin = false) {
      post('openCoop', { room: roomCode, autojoin: shouldAutoJoin });
    },
    createRoom(opts = {}) { post('createRoom', opts); },
    joinRoom(code) { post('joinRoom', { code }); },
    startSolo(houseId, tier = 1) { post('startSolo', { houseId, tier }); },
    startDuo(houseId, tier = 1) { post('startDuo', { houseId, tier }); },
    pause() { post('pause'); },
    resume() { post('resume'); },
    menu() { post('menu'); },
    mute() { post('mute'); },
    unmute() { post('unmute'); },
    requestState() { post('getState'); },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      window.removeEventListener('message', handleMessage);
      iframe.remove();
    }
  };
}

export default { mount: mountOverpacked, mountOverpacked };
