import { PocketDB } from "./db.js";
import { today } from "./gameTime.js";

export function createNotesDrawer(currentProfile, canAct, onProgress) {
  const ui = Object.fromEntries([
    "drawer", "PPA", "TBV", "status", "scroll", "list", "compose", "input", "add", "close",
  ].map(key => [key, document.getElementById("notes" + key[0].toUpperCase() + key.slice(1))]));
  const drafts = { ppa: "", tbv: "" };
  let owner = "ppa";
  let currentDay = today();
  let snapshot = { tasks: [], archived: false, fromCache: false };
  let phase = "loading";
  let notice = "";
  let unsubscribe;
  let selectionToken = 0;
  let pending = false;
  let connected = false;
  let waitingTimer;
  let showWaiting = false;
  let rolledDay = "";
  let rollover;
  let rolloverAgain = false;
  let remainingByOwner = { ppa: 0, tbv: 0 };
  let announcement = "";
  let expandedId = null;
  let drag = null;
  let suppressedClickUntil = 0;

  const writable = () => !snapshot.archived && canAct() && phase === "ready" && !snapshot.fromCache;

  function renderOwner() {
    ui.drawer.dataset.owner = owner;
    ui.PPA.setAttribute("aria-pressed", String(owner === "ppa"));
    ui.TBV.setAttribute("aria-pressed", String(owner === "tbv"));
    ui.input.placeholder = "Thêm việc cho " + owner.toUpperCase() + "…";
  }

  function resetWaiting() {
    clearTimeout(waitingTimer);
    waitingTimer = undefined;
    showWaiting = false;
  }

  function renderStatus() {
    // Cached results often arrive a moment before the live subscription.
    // Keep the draft editable, but don't announce a disconnect during that gap.
    const waiting = !canAct() || phase === "loading" || snapshot.fromCache;
    if (!waiting) resetWaiting();
    else if (!showWaiting && waitingTimer === undefined && ui.drawer.open) {
      waitingTimer = setTimeout(() => {
        showWaiting = true;
        if (ui.drawer.open) renderStatus();
      }, 5000);
    }
    let message = notice;
    if (!message && showWaiting && !canAct()) message = "Bạn có thể nhập trước. Kết nối lại để đồng bộ và lưu việc.";
    if (!message && phase === "error" && canAct()) message = "Chưa tải được ghi chú. Hãy mở lại sổ để thử.";
    if (!message && showWaiting) message = "Đang tải ghi chú… Bạn có thể nhập trước.";
    if (!message && remainingByOwner[owner] > 0) {
      message = "Còn " + remainingByOwner[owner] + " việc đang chờ. Xóa bớt việc trong sổ để dành chỗ.";
    }
    const completed = snapshot.tasks.filter(note => note.done).length;
    onProgress?.(snapshot, completed, phase);
    const text = message || (pending ? "Đang lưu…" : announcement) || (waiting ? "" : completed + "/" + snapshot.tasks.length + " việc đã xong.");
    ui.status.hidden = false;
    ui.status.classList.toggle("sr-only", !message);
    ui.status.dataset.error = String(Boolean(notice) || phase === "error");
    if (ui.status.textContent !== text) ui.status.textContent = text;
  }

  function renderControls() {
    const canWrite = writable();
    // Draft entry must stay native and focusable while the server catches up.
    // Only committed actions depend on connection/snapshot readiness.
    ui.add.disabled = !canWrite || pending;
    for (const control of ui.list.querySelectorAll("input, button")) {
      control.disabled = !canWrite || control.dataset.unavailable === "true";
      if (pending) control.setAttribute("aria-disabled", "true");
      else control.removeAttribute("aria-disabled");
    }
    renderStatus();
  }

  function showMenu(id) {
    expandedId = id;
    for (const row of ui.list.querySelectorAll(".notes-item")) {
      const open = row.dataset.noteId === id;
      const menu = row.querySelector(".notes-row-menu");
      if (menu) menu.hidden = !open;
      row.querySelector(".notes-handle")?.setAttribute("aria-expanded", String(open));
    }
  }

  function moveTask(id, direction) {
    const index = snapshot.tasks.findIndex(note => note.id === id);
    if (index < 0 || index + direction < 0 || index + direction >= snapshot.tasks.length) return;
    const before = direction < 0 ? snapshot.tasks[index - 1].id : snapshot.tasks[index + 2]?.id ?? null;
    void save((profile, date) => PocketDB.notes.move(profile, date, id, before), () => {
      announcement = "Đã đổi thứ tự ghi chú.";
    });
  }

  function clearDrag() {
    if (!drag) return;
    cancelAnimationFrame(drag.scrollFrame);
    if (drag.handle.hasPointerCapture(drag.pointerId)) drag.handle.releasePointerCapture(drag.pointerId);
    drag = null;
    ui.list.classList.remove("is-drop-end");
    for (const row of ui.list.children) row.classList.remove("is-dragging", "notes-drop-before");
  }

  function updateDragTarget(y) {
    const others = [...ui.list.querySelectorAll(".notes-item")].filter(row => row.dataset.noteId !== drag.id);
    const before = others.find(row => {
      const box = row.getBoundingClientRect();
      return y < box.top + box.height / 2;
    });
    drag.before = before?.dataset.noteId ?? null;
    for (const row of others) row.classList.toggle("notes-drop-before", row === before);
    ui.list.classList.toggle("is-drop-end", !before);
  }

  function scrollWhileDragging() {
    if (!drag?.started) return;
    const bounds = ui.scroll.getBoundingClientRect();
    const movement = drag.y < bounds.top + 30 ? -6 : drag.y > bounds.bottom - 30 ? 6 : 0;
    const before = ui.scroll.scrollTop;
    ui.scroll.scrollTop += movement;
    updateDragTarget(drag.y);
    drag.scrollFrame = movement && ui.scroll.scrollTop !== before ? requestAnimationFrame(scrollWhileDragging) : null;
  }

  function startDrag(event, handle, note) {
    if (event.button !== 0 || pending || !writable()) return;
    drag = { id: note.id, handle, pointerId: event.pointerId, token: selectionToken,
      x: event.clientX, startY: event.clientY, y: event.clientY, started: false, before: null, scrollFrame: null };
    handle.setPointerCapture(event.pointerId);
  }

  function trackDrag(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag.y = event.clientY;
    if (!drag.started && Math.hypot(event.clientX - drag.x, event.clientY - drag.startY) < 7) return;
    if (!drag.started) showMenu(null);
    drag.started = true;
    drag.handle.closest(".notes-item").classList.add("is-dragging");
    updateDragTarget(drag.y);
    if (drag.scrollFrame === null) scrollWhileDragging();
    event.preventDefault();
  }

  function finishDrag(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const { id, before, token, started } = drag;
    clearDrag();
    if (!started) return;
    suppressedClickUntil = performance.now() + 350;
    if (token === selectionToken) void save((profile, date) => PocketDB.notes.move(profile, date, id, before), () => {
      announcement = "Đã đổi thứ tự ghi chú.";
    });
  }

  function makeRow(note, index) {
    const row = document.createElement("li");
    const entry = document.createElement("label");
    const text = document.createElement("span");
    row.className = "notes-item";
    row.dataset.noteId = note.id;
    entry.className = "notes-entry";
    text.className = "notes-text";
    text.textContent = note.text;
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = note.done;
    checkbox.addEventListener("change", () => {
      const checked = checkbox.checked;
      checkbox.checked = note.done;
      void save((profile, date) => PocketDB.notes.setDone(profile, date, note.id, checked));
    });
    entry.append(checkbox);
    entry.append(text);
    row.append(entry);
    const tools = document.createElement("div");
    tools.className = "notes-row-tools";
    const handle = document.createElement("button");
    handle.type = "button";
    handle.className = "notes-handle";
    handle.dataset.noteAction = "menu";
    handle.textContent = "⋯";
    handle.setAttribute("aria-label", "Đổi thứ tự " + note.text);
    handle.setAttribute("aria-expanded", String(expandedId === note.id));
    handle.addEventListener("click", () => {
      if (performance.now() < suppressedClickUntil) return;
      showMenu(expandedId === note.id ? null : note.id);
    });
    handle.addEventListener("pointerdown", event => startDrag(event, handle, note));
    handle.addEventListener("pointermove", trackDrag);
    handle.addEventListener("pointerup", finishDrag);
    handle.addEventListener("pointercancel", clearDrag);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "notes-delete";
    remove.dataset.noteAction = "delete";
    remove.textContent = "Xóa";
    remove.setAttribute("aria-label", "Xóa " + note.text);
    remove.addEventListener("click", () => void save((profile, date) => PocketDB.notes.remove(profile, date, note.id), () => {
      ensureRollover(true);
    }));
    tools.append(handle, remove);
    const menu = document.createElement("div");
    menu.className = "notes-row-menu";
    menu.id = "notes-menu-" + note.id;
    handle.setAttribute("aria-controls", menu.id);
    menu.hidden = expandedId !== note.id;
    menu.setAttribute("role", "group");
    menu.setAttribute("aria-label", "Sắp xếp ghi chú");
    const actions = [
      ["up", "↑ Lên", index === 0, () => moveTask(note.id, -1)],
      ["down", "↓ Xuống", index === snapshot.tasks.length - 1, () => moveTask(note.id, 1)],
    ];
    for (const [action, label, unavailable, callback] of actions) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button";
      button.dataset.noteAction = action;
      button.dataset.unavailable = String(unavailable);
      button.textContent = label;
      button.addEventListener("click", callback);
      menu.append(button);
    }
    row.append(tools, menu);
    return row;
  }

  function renderList() {
    clearDrag();
    const active = document.activeElement;
    const activeRow = active?.closest(".notes-item");
    const focusId = activeRow && ui.list.contains(activeRow) ? activeRow.dataset.noteId : null;
    const focusAction = active?.dataset.noteAction;
    const rows = snapshot.tasks.map(makeRow);
    ui.list.replaceChildren(...rows);
    renderControls();
    if (focusId) {
      const row = rows.find(item => item.dataset.noteId === focusId);
      const control = row?.querySelector(active.tagName === "INPUT" ? "input" : '[data-note-action="' + focusAction + '"]');
      (control && !control.disabled ? control : ui.scroll).focus({ preventScroll: true });
    }
  }

  function loadSelection(keepInput = false) {
    clearDrag();
    expandedId = null;
    const token = ++selectionToken;
    unsubscribe?.();
    unsubscribe = null;
    phase = "loading";
    notice = "";
    announcement = "";
    snapshot = { tasks: [], archived: false, fromCache: false };
    if (!keepInput) ui.input.value = drafts[owner];
    ui.scroll.scrollTop = 0;
    renderOwner();
    renderList();
    const failed = () => {
      if (token !== selectionToken || !ui.drawer.open) return;
      phase = "error";
      renderControls();
    };
    try {
      unsubscribe = PocketDB.notes.subscribe(owner, currentDay, next => {
        if (token !== selectionToken || !ui.drawer.open) return;
        snapshot = next;
        phase = "ready";
        renderList();
      }, failed);
    } catch {
      failed();
    }
  }

  function selectOwner(profile) {
    if (profile === owner) return;
    drafts[owner] = ui.input.value;
    owner = profile;
    loadSelection();
  }

  function ensureRollover(force = false) {
    if (!canAct() || (!force && rolledDay === currentDay)) return;
    if (rollover) {
      rolloverAgain ||= force;
      return;
    }
    const day = currentDay;
    rollover = Promise.resolve()
      .then(() => PocketDB.notes.rollover())
      .then(result => {
        remainingByOwner = result?.remainingByOwner ?? { ppa: 0, tbv: 0 };
        rolledDay = remainingByOwner.ppa || remainingByOwner.tbv ? "" : day;
        if (ui.drawer.open) renderStatus();
      })
      .catch(() => {
        if (ui.drawer.open && day === currentDay) {
          notice = "Chưa chuyển được việc dở sang hôm nay. Hãy mở lại sổ để thử.";
          renderStatus();
        }
      })
      .finally(() => {
        rollover = null;
        const again = rolloverAgain;
        rolloverAgain = false;
        if (again || day !== currentDay) ensureRollover(again);
      });
  }

  // Day keys remain internal so rewards, archive integrity and old scheduled notes
  // keep working. Always follow Hanoi midnight, including on a resumed tab.
  function watchClock(now = Date.now()) {
    const day = today(now);
    if (day === currentDay) return;
    currentDay = day;
    if (ui.drawer.open) loadSelection(true);
    ensureRollover();
  }

  async function save(action, onSaved) {
    const token = selectionToken;
    watchClock();
    if (token !== selectionToken || pending || !writable()) return;
    pending = true;
    notice = "";
    announcement = "";
    renderControls();
    try {
      const result = await action(owner, currentDay);
      if (result && ui.drawer.open && token === selectionToken) onSaved?.();
    } catch {
      if (ui.drawer.open && token === selectionToken) {
        notice = canAct() ? "Chưa lưu được ghi chú. Hãy thử lại." : "Mất kết nối. Thay đổi chưa được lưu.";
      }
    } finally {
      pending = false;
      if (ui.drawer.open) renderControls();
    }
  }

  function mount() {
    ui.PPA.addEventListener("click", () => selectOwner("ppa"));
    ui.TBV.addEventListener("click", () => selectOwner("tbv"));
    ui.compose.addEventListener("submit", event => {
      event.preventDefault();
      const raw = ui.input.value;
      const text = raw.trim();
      if (!text) return;
      void save(async (profile, date) => {
        const saved = await PocketDB.notes.add(profile, date, text);
        // The drawer may have switched profiles while the write was in flight.
        if (saved && drafts[profile] === raw) drafts[profile] = "";
        if (saved && owner === profile && ui.input.value === raw) ui.input.value = "";
        return saved;
      });
    });
    ui.close.addEventListener("click", () => ui.drawer.close());
    ui.drawer.addEventListener("cancel", event => {
      if (expandedId) {
        const row = [...ui.list.querySelectorAll(".notes-item")].find(item => item.dataset.noteId === expandedId);
        showMenu(null);
        row?.querySelector(".notes-handle").focus({ preventScroll: true });
        event.preventDefault();
        return;
      }
    });
    ui.drawer.addEventListener("close", () => {
      if (ui.drawer.open) return;
      resetWaiting();
      clearDrag();
      expandedId = null;
      selectionToken++;
      unsubscribe?.();
      unsubscribe = null;
      drafts[owner] = ui.input.value;
    });
    ui.drawer.addEventListener("click", event => {
      if (!event.target.closest(".notes-handle, .notes-row-menu")) showMenu(null);
    });
  }

  function open() {
    if (ui.drawer.open) return;
    currentDay = today();
    owner = currentProfile() === "tbv" ? "tbv" : "ppa";
    ui.drawer.showModal();
    loadSelection();
    ui[owner.toUpperCase()].focus({ preventScroll: true });
    ensureRollover(true);
  }

  function connectionChanged() {
    const next = canAct();
    if (connected === next) return;
    connected = next;
    if (connected) {
      watchClock();
      ensureRollover(true);
    }
    if (!ui.drawer.open) return;
    if (connected && phase === "error") loadSelection(true);
    else renderControls();
  }

  function report(message) {
    notice = message;
    if (ui.drawer.open) renderStatus();
  }

  return { mount, open, watchClock, connectionChanged, report };
}
