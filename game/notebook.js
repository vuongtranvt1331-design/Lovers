import { createNotesDrawer } from '../js/notes.js';
import { PocketDB } from '../js/db.js';
import { FocusState } from '../js/state.js';
import { DAILY_QUESTS } from '../js/catalog.js';

// Both devices edit the same owner/day document.
export function bindNotebook(currentProfile, faces, pauseWorld, resumeWorld, onNotesChange) {
  const dialog = document.getElementById('notesDrawer');
  const progress = document.getElementById('bookProgress');
  const reward = DAILY_QUESTS.find((quest) => quest.id === 'complete_5_notes');
  const claimed = new Map();
  const exerciseChecked = new Set();
  const EXERCISE_NOTE = 'Tập thể dục';
  const exerciseKey = (owner, date) => 'pocket-exercise-note:' + owner + ':' + date;
  function alreadyReminded(owner, date) {
    try { return localStorage.getItem(exerciseKey(owner, date)) === '1'; } catch { return false; }
  }
  function markReminded(owner, date) {
    try { localStorage.setItem(exerciseKey(owner, date), '1'); } catch {}
  }
  function hasExerciseNote(tasks) {
    return tasks.some((t) => typeof t?.text === 'string' && t.text.trim().toLowerCase() === EXERCISE_NOTE.toLowerCase());
  }
  function maybeAddExerciseNote(owner, date, tasks, isOnline, fromCache, archived) {
    if (!isOnline || fromCache || archived || date !== FocusState.today() || owner !== currentProfile()) return;
    if (!FocusState.needsExercise(owner)) return;
    const token = owner + ':' + date;
    if (exerciseChecked.has(token) || alreadyReminded(owner, date)) return;
    exerciseChecked.add(token);
    if (hasExerciseNote(tasks)) {
      markReminded(owner, date);
      return;
    }
    markReminded(owner, date);
    PocketDB.notes.add(owner, date, EXERCISE_NOTE).catch(() => {
      exerciseChecked.delete(token);
      try { localStorage.removeItem(exerciseKey(owner, date)); } catch {}
    });
  }
  let online = false;
  let stop;
  let clock;
  let topList = [];
  let watchKey = '';
  let unsubTop;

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
    topList = [];
    onNotesChange?.();
    unsubTop = PocketDB.notes.subscribe(owner, date, (snap) => {
      if (watchKey !== key) return;
      setTopFrom(owner, date, snap.tasks);
    }, () => {});
  }

  function updateProgress(snapshot, count, phase) {
    const { owner, date, tasks, fromCache, archived } = snapshot;
    progress.textContent = phase === 'ready' ? '✓ ' + count + '/' + tasks.length : '…';
    if (phase === 'ready') {
      setTopFrom(owner, date, tasks);
      maybeAddExerciseNote(owner, date, tasks, online, fromCache, archived);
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
  function ensureExerciseNote(isOnline) {
    const owner = currentProfile();
    const date = FocusState.today();
    if (!isOnline || !FocusState.needsExercise(owner)) return;
    const token = owner + ':' + date;
    if (exerciseChecked.has(token) || alreadyReminded(owner, date)) return;
    exerciseChecked.add(token);
    let unsub;
    unsub = PocketDB.notes.subscribe(owner, date, (snap) => {
      if (snap.fromCache) return;
      unsub?.();
      exerciseChecked.delete(token);
      maybeAddExerciseNote(owner, date, snap.tasks, true, snap.fromCache, snap.archived);
    }, () => {
      unsub?.();
      exerciseChecked.delete(token);
    });
  }
  syncTopNotes();
  return { openNotes, topNotes: () => topList, syncTopNotes, ensureExerciseNote };
}
