import { createNotesDrawer } from '../js/notes.js';
import { PocketDB } from '../js/db.js';
import { FocusState } from '../js/state.js';
import { DAILY_QUESTS } from '../js/catalog.js';

const EXERCISE_NOTE_ID = 'auto_exercise';
const EXERCISE_NOTE = 'Tập thể dục';

function isExerciseTask(task) {
  return task?.id === EXERCISE_NOTE_ID
    || (typeof task?.text === 'string' && task.text.trim().toLowerCase() === EXERCISE_NOTE.toLowerCase());
}

// Both devices edit the same owner/day document.
export function bindNotebook(currentProfile, faces, pauseWorld, resumeWorld, onNotesChange) {
  const dialog = document.getElementById('notesDrawer');
  const progress = document.getElementById('bookProgress');
  const reward = DAILY_QUESTS.find((quest) => quest.id === 'complete_5_notes');
  const claimed = new Map();
  const exerciseBusy = new Set();
  const remindedKey = (owner, date) => 'pocket-exercise-note:' + owner + ':' + date;
  const doneKey = (owner, date) => 'pocket-exercise-done:' + owner + ':' + date;
  function readFlag(key) {
    try { return localStorage.getItem(key) === '1'; } catch { return false; }
  }
  function writeFlag(key) {
    try { localStorage.setItem(key, '1'); } catch {}
  }
  function clearFlag(key) {
    try { localStorage.removeItem(key); } catch {}
  }

  let online = false;
  let roomOnline = false;
  let stop;
  let clock;
  let topList = [];
  let watchKey = '';
  let unsubTop;
  let liveSnap = null;
  let rolledDay = '';
  let rolloverTask = null;

  function ensureRolled(date) {
    if (rolledDay === date) return Promise.resolve(true);
    if (!rolloverTask) {
      rolloverTask = PocketDB.notes.rollover()
        .then(() => { rolledDay = date; return true; })
        .catch(() => false)
        .finally(() => { rolloverTask = null; });
    }
    return rolloverTask;
  }

  async function reconcileExercise(snap, isOnline) {
    if (!isOnline || !snap || snap.fromCache || snap.archived || !FocusState.data?.plant) return;
    const owner = currentProfile();
    const date = FocusState.today();
    if (snap.owner !== owner || snap.date !== date) return;
    const token = owner + ':' + date;
    if (exerciseBusy.has(token)) return;
    exerciseBusy.add(token);
    try {
      // Always carry over unfinished notes from previous days first so an
      // existing unfinished "Tập thể dục" stays in place without duplicating.
      if (!(await ensureRolled(date))) return;
      if (currentProfile() !== owner || FocusState.today() !== date) return;
      const currentSnap = liveSnap && liveSnap.owner === owner && liveSnap.date === date && !liveSnap.fromCache
        ? liveSnap : snap;
      if (currentSnap.archived || currentSnap.fromCache) return;
      const matches = currentSnap.tasks.filter(isExerciseTask);
      const unfinished = matches.filter((t) => !t.done);
      const needs = FocusState.needsExercise(owner);
      if (needs) {
        clearFlag(doneKey(owner, date));
        if (unfinished.length > 1) {
          await PocketDB.notes.ensureExercise(owner, date);
        } else if (matches.length === 0 && !readFlag(remindedKey(owner, date))) {
          writeFlag(remindedKey(owner, date));
          try {
            await PocketDB.notes.ensureExercise(owner, date);
          } catch {
            clearFlag(remindedKey(owner, date));
          }
        } else if (matches.length > 0) {
          writeFlag(remindedKey(owner, date));
        }
      } else if (unfinished.length > 0 && !readFlag(doneKey(owner, date))) {
        writeFlag(doneKey(owner, date));
        try {
          await PocketDB.notes.completeExercise(owner, date);
        } catch {
          clearFlag(doneKey(owner, date));
        }
      }
    } finally {
      exerciseBusy.delete(token);
    }
  }

  function setTopFrom(owner, date, tasks) {
    if (owner !== currentProfile() || date !== FocusState.today()) return;
    const next = tasks.filter((t) => !t.done && typeof t.text === 'string' && t.text.trim()).slice(0, 3).map((t) => t.text.trim());
    if (next.length === topList.length && next.every((v, i) => v === topList[i])) return;
    topList = next;
    onNotesChange?.();
  }

  function syncTopNotes() {
    const owner = currentProfile();
    const date = FocusState.today();
    const key = owner + ':' + date;
    if (watchKey === key && unsubTop) return;
    unsubTop?.();
    watchKey = key;
    liveSnap = null;
    topList = [];
    onNotesChange?.();
    unsubTop = PocketDB.notes.subscribe(owner, date, (snap) => {
      if (watchKey !== key) return;
      liveSnap = snap;
      setTopFrom(owner, date, snap.tasks);
      if (roomOnline || online) void reconcileExercise(snap, true);
    }, () => {});
  }

  function updateProgress(snapshot, count, phase) {
    const { owner, date, tasks, fromCache, archived } = snapshot;
    progress.textContent = phase === 'ready' ? '✓ ' + count + '/' + tasks.length : '…';
    if (phase === 'ready') {
      if (owner === currentProfile() && date === FocusState.today()) liveSnap = snapshot;
      setTopFrom(owner, date, tasks);
      void reconcileExercise(snapshot, online || roomOnline);
    }
    if (
      phase !== 'ready' ||
      !online ||
      fromCache ||
      archived ||
      date !== FocusState.today() ||
      !reward ||
      count < reward.noteTarget ||
      claimed.get(owner) === date
    )
      return;
    // The transaction rechecks completion and prevents duplicate rewards across devices.
    claimed.set(owner, date);
    FocusState.completeNotesQuest(owner, date).catch(() => claimed.delete(owner));
  }
  const notes = createNotesDrawer(currentProfile, () => online, updateProgress);
  notes.mount();
  for (const owner of ['ppa', 'tbv']) {
    document.querySelector('#notes' + owner.toUpperCase() + ' img').src = faces[owner];
  }

  function fitKeyboard() {
    const viewport = window.visualViewport;
    const { width, height, offsetTop = 0, offsetLeft = 0 } =
      viewport || { width: innerWidth, height: innerHeight };
    // Center in the visible screen, including Safari's offset when the keyboard opens.
    dialog.style.setProperty('--view-width', width + 'px');
    dialog.style.setProperty('--view-height', height + 'px');
    dialog.classList.toggle('compact', height < 270);
    dialog.classList.toggle('tiny', height < 165);
    dialog.classList.toggle('narrow', width < 500);
    dialog.style.top = offsetTop + height / 2 + 'px';
    dialog.style.left = offsetLeft + width / 2 + 'px';
  }
  function tick() {
    if (dialog.open && !document.hidden) notes.watchClock();
  }
  function openNotes() {
    if (dialog.open) return;
    pauseWorld();
    fitKeyboard();
    window.addEventListener('resize', fitKeyboard);
    window.visualViewport?.addEventListener('resize', fitKeyboard);
    window.visualViewport?.addEventListener('scroll', fitKeyboard);
    document.addEventListener('visibilitychange', tick);
    clock = setInterval(tick, 10000);
    stop = PocketDB.subscribe((feed) => {
      const ready = feed.status === 'online';
      if (online === ready) return;
      online = ready;
      notes.connectionChanged();
    });
    notes.open();
  }
  document.getElementById('notesOpen').onclick = openNotes;
  dialog.addEventListener('close', () => {
    stop?.();
    clearInterval(clock);
    window.removeEventListener('resize', fitKeyboard);
    document.removeEventListener('visibilitychange', tick);
    window.visualViewport?.removeEventListener('resize', fitKeyboard);
    window.visualViewport?.removeEventListener('scroll', fitKeyboard);
    resumeWorld();
  });
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      dialog.close();
  });
  function syncExerciseNote(isOnline) {
    roomOnline = Boolean(isOnline);
    if (!roomOnline) return;
    syncTopNotes();
    if (liveSnap) void reconcileExercise(liveSnap, true);
  }
  syncTopNotes();
  return { openNotes, topNotes: () => topList, syncTopNotes, syncExerciseNote };
}
