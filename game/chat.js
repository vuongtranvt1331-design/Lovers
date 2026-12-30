import { FocusState } from '../js/state.js';
import { gameNow } from '../js/gameTime.js';
import { signalChat } from './pushClient.js';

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
const SENT_ICON = '<svg viewBox="0 0 18 14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 7.4 7.7 10.6 14.3 3.6"/></svg>';
const READ_ICON = '<svg viewBox="0 0 18 14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.6 7.4 4.8 10.6 11.4 3.6"/><path d="M6.4 7.4 9.6 10.6 16.2 3.6"/></svg>';

function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function dayLabel(ts, now = gameNow()) {
  const d = new Date(ts);
  const today = new Date(now);
  const startOfDay = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOfDay(today) - startOfDay(d)) / 86400000);
  if (diffDays === 0) return 'Hôm nay';
  if (diffDays === 1) return 'Hôm qua';
  return d.getFullYear() === today.getFullYear() ? dayShort.format(d) : dayFull.format(d);
}

export function messageKey(msg) {
  return msg ? (msg.id || String(msg.at ?? msg.text)) : '';
}

export function seenCutoffIndex(messages, readMessageId) {
  if (!readMessageId) return -1;
  return messages.findIndex(msg => messageKey(msg) === readMessageId);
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
  function getDbRead(owner) {
    const dbRead = FocusState.data?.plant?.chatRead;
    return dbRead && typeof dbRead === 'object' ? (dbRead[owner] || '') : '';
  }
  function getRead(owner) {
    if (Object.hasOwn(pendingRead, owner)) return pendingRead[owner] || '';
    const dbRead = FocusState.data?.plant?.chatRead;
    if (dbRead && typeof dbRead === 'object') return dbRead[owner] || '';
    try { return localStorage.getItem(readKey(owner)) || ''; } catch { return ''; }
  }
  function isUnread(senderId) {
    return Boolean(lastId[senderId] && lastId[senderId] !== getRead(other(senderId)));
  }
  function markRead(owner) {
    const targetId = lastId[other(owner)] || '';
    if (!targetId) return;
    try { localStorage.setItem(readKey(owner), targetId); } catch {}
    if (online() && getDbRead(owner) !== targetId && pendingRead[owner] !== targetId) {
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
    const {owner, input, submit, status, error} = view;
    const ready = online();
    const busy = sending.has(owner);
    submit.disabled = busy || !ready || !input.value.trim();
    status.textContent = !ready ? 'Đang chờ kết nối. Tin nhắn vẫn ở đây.' : busy ? 'Đang gửi…' : error;
    status.hidden = !status.textContent;
  }

  function draw() {
    const {history, owner} = view;
    const previous = history.scrollTop;
    const partnerReadId = getRead(other(owner));
    view.partnerRead = partnerReadId;
    const seenCutoff = seenCutoffIndex(log, partnerReadId);
    const rows = document.createDocumentFragment();
    if (!log.length) {
      const empty = document.createElement('div');
      empty.className = 'chat-empty';
      empty.textContent = 'Chưa có tin nhắn.';
      rows.append(empty);
    }
    const now = gameNow();
    let lastDay = '';
    for (let i = 0; i < log.length; i++) {
      const msg = log[i];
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
      const mine = owner === msg.from;
      const line = document.createElement('div');
      line.className = 'chat-message ' + msg.from;
      line.dataset.mine = String(mine);
      if (mine) {
        const seen = seenCutoff >= 0 && i <= seenCutoff;
        const receipt = document.createElement('span');
        receipt.className = 'chat-receipt ' + (seen ? 'read' : 'sent');
        receipt.title = seen ? 'Đã đọc' : 'Đã gửi';
        receipt.setAttribute('aria-label', seen ? 'Đã đọc' : 'Đã gửi');
        receipt.innerHTML = seen ? READ_ICON : SENT_ICON;
        line.append(receipt);
      }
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
    const messages = chatMessages(FocusState.data?.messages ?? []);
    const updated = messages.length !== log.length || messages.some((msg, i) =>
      msg.id !== log[i].id || msg.text !== log[i].text);
    if (updated) {
      log = messages;
      for (const id of ['ppa','tbv']) {
        const msg = log.findLast(m => m.from === id);
        last[id] = msg?.text || '';
        lastId[id] = messageKey(msg);
      }
    }
    if (!view || !panel.open || panel.dataset.menu !== 'chat') return;
    const partnerId = other(view.owner);
    const partnerRead = getRead(partnerId);
    if (updated || partnerRead !== view.partnerRead || !view.history.childElementCount) draw();
    const latestFromPartner = lastId[partnerId];
    if (latestFromPartner && online() && getDbRead(view.owner) !== latestFromPartner && view.syncedRead !== latestFromPartner) {
      view.syncedRead = latestFromPartner;
      markRead(view.owner);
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
    signalChat(other(owner));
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
      <form id="chatForm">
        <input id="chatInput" placeholder="Nhắn cho ${name}…" aria-label="Nhắn cho ${name}" maxlength="49" autocomplete="off" enterkeyhint="send">
        <button id="chatSend" type="submit">Gửi</button>
      </form>
      <div id="chatStatus" role="status" hidden></div>`;
    const history = choices.querySelector('#chatHistory');
    const input = choices.querySelector('#chatInput');
    view = {owner, history, input, submit: choices.querySelector('#chatSend'),
      status: choices.querySelector('#chatStatus'), error: '', atEnd: true,
      partnerRead: null, syncedRead: ''};
    input.value = drafts[owner];
    input.oninput = () => {
      drafts[owner] = input.value;
      view.error = '';
      controls();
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
    const latestFromPartner = lastId[other(owner)];
    if (latestFromPartner && (isUnread(other(owner)) || (online() && getDbRead(owner) !== latestFromPartner))) {
      view.syncedRead = latestFromPartner;
      markRead(owner);
    }
  }

  refresh();
  return {
    open,
    latest: id => last[id] || '',
    unread: isUnread,
    refresh
  };
}
