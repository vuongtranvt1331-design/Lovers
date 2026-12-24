import { FocusState } from '../js/state.js';

const other = id => id === 'ppa' ? 'tbv' : 'ppa';
const clock = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit', minute: '2-digit'
});
const dayShort = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit'
});
const dayFull = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit', year: 'numeric'
});

function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function dayLabel(ts, now = Date.now()) {
  const d = new Date(ts);
  const today = new Date(now);
  const startOfDay = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOfDay(today) - startOfDay(d)) / 86400000);
  if (diffDays === 0) return 'Hôm nay';
  if (diffDays === 1) return 'Hôm qua';
  return d.getFullYear() === today.getFullYear() ? dayShort.format(d) : dayFull.format(d);
}

// Filter only the view. Old interactions stay in the shared room, and emoji
// typed by a player remain ordinary messages, even if they match a former preset.
export function chatMessages(messages) {
  return messages
    .filter(msg => (msg.kind === 'text' || msg.kind === 'message')
      && msg.to.toLowerCase() === other(msg.from.toLowerCase()) && msg.text.trim())
    .map(msg => ({...msg, from: msg.from.toLowerCase()}));
}

export function bindChat({profile, showMenu, notify, play, online, changed, recordError}) {
  const panel = document.getElementById('panel');
  const choices = document.getElementById('choices');
  const drafts = {ppa: '', tbv: ''};
  const sending = new Set();
  let log = [], view;
  const last = {ppa: '', tbv: ''};
  const lastId = {ppa: '', tbv: ''};
  const pendingRead = {};
  const readSeq = {ppa: 0, tbv: 0};
  const readKey = id => 'pocket-chat-read-' + id;
  function getRead(owner) {
    if (Object.hasOwn(pendingRead, owner)) return pendingRead[owner] || '';
    const dbRead = FocusState.data?.plant?.chatRead;
    if (dbRead && typeof dbRead === 'object') return dbRead[owner] || '';
    try { return localStorage.getItem(readKey(owner)) || ''; } catch { return ''; }
  }
  function isUnread(senderId) {
    return Boolean(lastId[senderId] && lastId[senderId] !== getRead(other(senderId)));
  }
  function setRead(owner, markAsRead) {
    const targetId = markAsRead ? (lastId[other(owner)] || null) : null;
    try {
      if (targetId) localStorage.setItem(readKey(owner), targetId);
      else localStorage.removeItem(readKey(owner));
    } catch {}
    if (online()) {
      const seq = ++readSeq[owner];
      pendingRead[owner] = targetId;
      void FocusState.setChatRead(owner, targetId)
        .catch(() => { recordError?.('sync'); })
        .finally(() => {
          if (readSeq[owner] !== seq) return;
          delete pendingRead[owner];
          changed();
        });
    }
    changed();
  }

  function fit() {
    if (!view || !panel.open || panel.dataset.menu !== 'chat') return;
    const {width, height, offsetTop = 0, offsetLeft = 0} =
      window.visualViewport || {width: innerWidth, height: innerHeight};
    panel.style.setProperty('--chat-x', offsetLeft + width / 2 + 'px');
    panel.style.setProperty('--chat-y', offsetTop + height / 2 + 'px');
    panel.style.setProperty('--chat-height', height + 'px');
    panel.style.setProperty('--chat-width', width + 'px');
    panel.classList.toggle('chat-compact', height < 265);
    panel.classList.toggle('chat-tiny', height < 190);
    if (view.atEnd) view.history.scrollTop = view.history.scrollHeight;
  }

  function controls() {
    const {owner, input, submit, toggle, status, error} = view;
    const ready = online();
    const busy = sending.has(owner);
    submit.disabled = busy || !ready || !input.value.trim();
    const partnerId = other(owner);
    const hasPartnerMsg = Boolean(lastId[partnerId]);
    toggle.hidden = !hasPartnerMsg;
    if (hasPartnerMsg) {
      const unreadNow = isUnread(partnerId);
      toggle.textContent = unreadNow ? 'Đánh dấu đã đọc' : 'Đánh dấu chưa đọc';
      toggle.dataset.unread = String(unreadNow);
      toggle.disabled = !ready;
      toggle.title = !ready
        ? 'Đang chờ kết nối để đồng bộ trạng thái đọc'
        : unreadNow
          ? 'Đánh dấu tin nhắn là đã đọc trên mọi thiết bị'
          : 'Đánh dấu tin nhắn là chưa đọc trên mọi thiết bị';
    }
    status.textContent = !ready ? 'Đang chờ kết nối. Tin nhắn vẫn ở đây.' : busy ? 'Đang gửi…' : error;
    status.hidden = !status.textContent;
  }

  function draw() {
    const {history, owner} = view;
    const previous = history.scrollTop;
    const rows = document.createDocumentFragment();
    if (!log.length) {
      const empty = document.createElement('div');
      empty.className = 'chat-empty';
      empty.textContent = 'Chưa có tin nhắn.';
      rows.append(empty);
    }
    const now = Date.now();
    let lastDay = '';
    for (const msg of log) {
      const key = dayKey(msg.at);
      if (key !== lastDay) {
        lastDay = key;
        const divider = document.createElement('div');
        divider.className = 'chat-date';
        const badge = document.createElement('span');
        badge.textContent = dayLabel(msg.at, now);
        divider.append(badge);
        rows.append(divider);
      }
      const line = document.createElement('div');
      line.className = 'chat-message ' + msg.from;
      line.dataset.mine = String(owner === msg.from);
      const bubble = document.createElement('span');
      bubble.className = 'chat-bubble';
      const text = document.createElement('span');
      text.className = 'chat-text';
      text.textContent = msg.text;
      const stamp = document.createElement('time');
      stamp.className = 'chat-time';
      stamp.textContent = clock.format(msg.at);
      bubble.append(text, stamp);
      line.append(bubble);
      rows.append(line);
    }
    history.replaceChildren(rows);
    history.scrollTop = view.atEnd ? history.scrollHeight : previous;
  }

  function refresh() {
    const prevLastId = {...lastId};
    const messages = chatMessages(FocusState.data?.messages ?? []);
    const updated = messages.length !== log.length || messages.some((msg, i) =>
      msg.id !== log[i].id || msg.text !== log[i].text);
    if (updated) {
      log = messages;
      for (const id of ['ppa','tbv']) {
        const msg = log.findLast(m => m.from === id);
        last[id] = msg?.text || '';
        lastId[id] = msg ? (msg.id || String(msg.at ?? msg.text)) : '';
      }
    }
    if (!view || !panel.open || panel.dataset.menu !== 'chat') return;
    if (updated || !view.history.childElementCount) draw();
    const partnerId = other(view.owner);
    if (updated && lastId[partnerId] && lastId[partnerId] !== prevLastId[partnerId] && isUnread(partnerId)) {
      setRead(view.owner, true);
      return;
    }
    controls();
  }

  async function send() {
    const {owner, input} = view;
    const raw = input.value;
    const text = [...raw.trim()].slice(0, 49).join('');
    if (!text || sending.has(owner) || profile() !== owner) return;
    if (!online()) return controls();
    sending.add(owner);
    view.error = '';
    controls();
    let saved;
    try {
      saved = await FocusState.send(owner, other(owner), 'text', text);
    } catch {
      recordError('sync');
    } finally {
      sending.delete(owner);
    }
    const active = view?.owner === owner && panel.open && panel.dataset.menu === 'chat';
    if (!saved) {
      const error = 'Chưa gửi được. Hãy thử lại nhé.';
      if (active) {
        view.error = error;
        controls();
      } else notify(error);
      return;
    }
    if (drafts[owner] === raw) {
      drafts[owner] = '';
      if (active) view.input.value = '';
    }
    if (active) view.atEnd = true;
    refresh();
    changed();
    play('chime');
    if (active) view.history.scrollTop = view.history.scrollHeight;
  }

  function open() {
    const owner = profile();
    const name = other(owner).toUpperCase();
    showMenu('Trò chuyện với ' + name, 'chat');
    choices.innerHTML = `
      <div id="chatHistory" role="log" aria-label="Tin nhắn gần đây" tabindex="0"></div>
      <button id="chatReadToggle" type="button" hidden></button>
      <form id="chatForm">
        <input id="chatInput" placeholder="Nhắn cho ${name}…" aria-label="Nhắn cho ${name}" maxlength="49" autocomplete="off" enterkeyhint="send">
        <button id="chatSend" type="submit">Gửi</button>
      </form>
      <div id="chatStatus" role="status" hidden></div>`;
    const history = choices.querySelector('#chatHistory');
    const input = choices.querySelector('#chatInput');
    const toggle = choices.querySelector('#chatReadToggle');
    view = {owner, history, input, submit: choices.querySelector('#chatSend'),
      toggle, status: choices.querySelector('#chatStatus'), error: '', atEnd: true};
    input.value = drafts[owner];
    input.oninput = () => {
      drafts[owner] = input.value;
      view.error = '';
      controls();
    };
    toggle.onclick = () => {
      if (!online() || !lastId[other(owner)]) return;
      setRead(owner, isUnread(other(owner)));
      play?.('pop');
    };
    choices.querySelector('form').onsubmit = e => {
      e.preventDefault();
      send();
    };
    history.onscroll = () => {
      if (view?.history === history) view.atEnd = history.scrollHeight - history.scrollTop - history.clientHeight < 18;
    };
    window.addEventListener('resize', fit);
    window.visualViewport?.addEventListener('resize', fit);
    window.visualViewport?.addEventListener('scroll', fit);
    panel.addEventListener('close', () => {
      view = null;
      window.removeEventListener('resize', fit);
      window.visualViewport?.removeEventListener('resize', fit);
      window.visualViewport?.removeEventListener('scroll', fit);
    }, {once:true});
    fit();
    refresh();
    if (isUnread(other(owner))) setRead(owner, true);
  }

  refresh();
  return {
    open,
    latest: id => last[id] || '',
    unread: isUnread,
    refresh
  };
}
