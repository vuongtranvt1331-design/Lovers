import { FocusState } from '../js/state.js';

const other = id => id === 'ppa' ? 'tbv' : 'ppa';
const time = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
});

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
  const readKey = id => 'pocket-chat-read-' + id;
  function getRead(owner) {
    try { return localStorage.getItem(readKey(owner)) || ''; } catch { return ''; }
  }
  function markRead(owner) {
    const id = lastId[other(owner)];
    if (!id) return;
    try { localStorage.setItem(readKey(owner), id); } catch {}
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
    const rows = document.createDocumentFragment();
    if (!log.length) {
      const empty = document.createElement('div');
      empty.className = 'chat-empty';
      empty.textContent = 'Chưa có tin nhắn.';
      rows.append(empty);
    }
    for (const msg of log) {
      const line = document.createElement('div');
      line.className = 'chat-message ' + msg.from;
      line.dataset.mine = String(owner === msg.from);
      const text = document.createElement('span');
      text.textContent = msg.text;
      const date = document.createElement('small');
      date.textContent = msg.from.toUpperCase() + ' · ' + time.format(msg.at);
      line.append(text, date);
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
        lastId[id] = msg ? (msg.id || String(msg.at ?? msg.text)) : '';
      }
    }
    if (view && panel.open && panel.dataset.menu === 'chat') markRead(view.owner);
    if (!view || !panel.open || panel.dataset.menu !== 'chat') return;
    controls();
    if (updated || !view.history.childElementCount) draw();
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
      <form id="chatForm">
        <input id="chatInput" placeholder="Nhắn cho ${name}…" aria-label="Nhắn cho ${name}" maxlength="49" autocomplete="off" enterkeyhint="send">
        <button id="chatSend" type="submit">Gửi</button>
      </form>
      <div id="chatStatus" role="status" hidden></div>`;
    const history = choices.querySelector('#chatHistory');
    const input = choices.querySelector('#chatInput');
    view = {owner, history, input, submit: choices.querySelector('#chatSend'),
      status: choices.querySelector('#chatStatus'), error: '', atEnd: true};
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
    markRead(owner);
    changed();
  }

  refresh();
  return {
    open,
    latest: id => last[id] || '',
    unread: id => Boolean(lastId[id] && lastId[id] !== getRead(other(id))),
    refresh
  };
}
