import { createNotesDrawer } from '../js/notes.js?v=pocket-3d-3';
import { PocketDB } from '../js/db.js?v=pocket-3d-3';
import { FocusState } from '../js/state.js?v=pocket-3d-3';
import { DAILY_QUESTS } from '../js/catalog.js?v=pocket-3d-3';

// Both games edit the same owner/day document. Local play only affects avatar activities.
export function bindNotebook(currentProfile, faces, pauseWorld, resumeWorld) {
  const dialog = document.getElementById('notesDrawer');
  const progress = document.getElementById('bookProgress');
  const reward = DAILY_QUESTS.find((quest) => quest.id === 'complete_5_notes');
  const claimed = new Map();
  let online = false;
  let stop;
  let clock;

  function updateProgress(snapshot, count, phase) {
    const { owner, date, tasks, fromCache, archived } = snapshot;
    progress.textContent = phase === 'ready' ? '✓ ' + count + '/' + tasks.length : '…';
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
    // The transaction rechecks completion and prevents duplicate rewards across 2D and 3D.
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
    if (!viewport) return;
    dialog.style.setProperty('--view', viewport.height + 'px');
    dialog.classList.toggle('compact', viewport.height < 270);
    dialog.classList.toggle('tiny', viewport.height < 165);
    dialog.style.top = viewport.offsetTop + 'px';
  }
  function tick() {
    if (dialog.open && !document.hidden) notes.watchClock();
  }
  document.getElementById('notesOpen').onclick = () => {
    if (dialog.open) return;
    pauseWorld();
    fitKeyboard();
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
    // Subscribing to the selected day lazily starts the original Firestore connection.
    notes.open();
  };
  dialog.addEventListener('close', () => {
    stop?.();
    clearInterval(clock);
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
}
