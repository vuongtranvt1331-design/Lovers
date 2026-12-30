import { createNotesDrawer } from '../js/notes.js';
import { matchesReminder, NOTE_LIMIT, PocketDB } from '../js/db.js';
import { FocusState } from '../js/state.js';
import { DAILY_QUESTS } from '../js/catalog.js';
import { requiredActivities } from './markerProgress.js';
import { bindMoodPicker } from './moodPicker.js';
import { dateStart, DAY_MS, gameNow, today } from '../js/gameTime.js';

// Both devices edit the same owner/day document.
export function bindNotebook(currentProfile, faces, pauseWorld, resumeWorld, onNotesChange, play) {
  const dialog = document.getElementById('notesDrawer');
  const reward = DAILY_QUESTS.find((quest) => quest.id === 'complete_5_notes');
  const claimed = new Map();
  const syncing = new Set();
  const dirty = new Set();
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
  let required = new Set();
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

  async function reconcileReminders(snap, isOnline) {
    if (!isOnline || !snap || snap.fromCache || snap.archived || !FocusState.persisted) return;
    const owner = currentProfile();
    const date = FocusState.today();
    if (snap.owner !== owner || snap.date !== date) return;
    const token = owner + ':' + date;
    if (syncing.has(token)) {
      dirty.add(token);
      return;
    }
    syncing.add(token);
    try {
      // Move outstanding notes first. The transaction also rechecks the day
      // in case another phone has already moved or checked the same note.
      if (!(await ensureRolled(date))) return;
      if (currentProfile() !== owner || FocusState.today() !== date) return;
      const currentSnap = liveSnap && liveSnap.owner === owner && liveSnap.date === date && !liveSnap.fromCache
        ? liveSnap : snap;
      if (currentSnap.archived || currentSnap.fromCache) return;
      const needs = { exercise: FocusState.needsExercise(owner), study: FocusState.needsStudy(owner) };
      const studyStart = FocusState.data.users[owner].lastStudyStartedAt;
      let free = NOTE_LIMIT - currentSnap.tasks.length;
      const changes = {};
      for (const [kind, needed] of Object.entries(needs)) {
        if (needed === null) continue;
        const matches = currentSnap.tasks.filter(task => matchesReminder(kind, task.id, task.text));
        const pending = matches.some(t => !t.done);
        const noteKey = 'pocket-' + kind + '-note:' + token;
        const doneKey = 'pocket-' + kind + '-done:' + token;
        if (matches.length && !readFlag(noteKey)) writeFlag(noteKey);
        if (needed && readFlag(doneKey)) clearFlag(doneKey);
        const afterStart = kind === 'study' && matches[0]?.id !== 'auto_study' && matches[0]?.createdAt > (studyStart ?? 0);
        if (!needed && pending && !afterStart && !readFlag(doneKey)) {
          changes[kind] = 'complete';
        } else if (pending && matches.length > 1) {
          changes[kind] = 'ensure';
        } else if (needed && !matches.length && free > 0 && !readFlag(noteKey)) {
          changes[kind] = 'ensure';
          free--;
        }
      }
      if (!Object.keys(changes).length) return;
      await PocketDB.notes.syncReminders(owner, date, changes, studyStart);
      for (const [kind, action] of Object.entries(changes)) {
        if (action === 'complete') writeFlag('pocket-' + kind + '-done:' + token);
      }
    } catch {
      // The shared error handler reports a failed write. Retry on the next
      // confirmed snapshot without pretending the note was saved locally.
    } finally {
      syncing.delete(token);
      if (dirty.delete(token)) void reconcileReminders(liveSnap, roomOnline || online);
    }
  }

  function setTopFrom(owner, date, tasks) {
    if (owner !== currentProfile() || date !== FocusState.today()) return;
    const next = tasks.filter((t) => !t.done && typeof t.text === 'string' && t.text.trim()).slice(0, 3).map((t) => t.text.trim());
    const activities = requiredActivities(tasks);
    if (next.length === topList.length && next.every((v, i) => v === topList[i]) &&
        activities.size === required.size && [...activities].every(id => required.has(id))) return;
    topList = next;
    required = activities;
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
    required.clear();
    onNotesChange?.();
    unsubTop = PocketDB.notes.subscribe(owner, date, (snap) => {
      if (watchKey !== key) return;
      liveSnap = snap;
      setTopFrom(owner, date, snap.tasks);
      if (roomOnline || online) void reconcileReminders(snap, true);
    }, () => {});
  }

  function updateProgress(snapshot, count, phase) {
    refreshMoods();
    const { owner, date, tasks, fromCache, archived } = snapshot;
    if (phase === 'ready') {
      if (owner === currentProfile() && date === FocusState.today()) liveSnap = snapshot;
      setTopFrom(owner, date, tasks);
      void reconcileReminders(snapshot, online || roomOnline);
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
  const refreshMoods = bindMoodPicker(dialog, currentProfile, () => roomOnline, notes.report, play);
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
    clearTimeout(clock);
    if (!dialog.open || document.hidden) return;
    const now = gameNow();
    notes.watchClock(now);
    clock = setTimeout(tick, dateStart(today(now)) + DAY_MS - now + 25);
  }
  function openNotes() {
    if (dialog.open) return;
    pauseWorld();
    fitKeyboard();
    window.addEventListener('resize', fitKeyboard);
    window.visualViewport?.addEventListener('resize', fitKeyboard);
    window.visualViewport?.addEventListener('scroll', fitKeyboard);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('pageshow', tick);
    stop = PocketDB.subscribe((feed) => {
      const ready = feed.status === 'online';
      if (online === ready) return;
      online = ready;
      notes.connectionChanged();
    });
    notes.open();
    tick();
  }
  document.getElementById('notesOpen').onclick = openNotes;
  dialog.addEventListener('close', () => {
    stop?.();
    clearTimeout(clock);
    window.removeEventListener('pageshow', tick);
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
  function syncActivityNotes(isOnline) {
    roomOnline = Boolean(isOnline);
    refreshMoods();
    if (!roomOnline) return;
    syncTopNotes();
    if (liveSnap) void reconcileReminders(liveSnap, true);
  }
  syncTopNotes();
  return { openNotes, topNotes: () => topList, requiredActivities: () => required, syncTopNotes, syncActivityNotes };
}
