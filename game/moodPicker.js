import { MOODS } from '../js/moods.js';
import { FocusState } from '../js/state.js';

const profileOf = owner => FocusState.data?.users?.[owner];
const moodOf = owner => profileOf(owner)?.mood || '';

export function partnerMood(owner) {
  const node = document.getElementById('partnerMood');
  const choice = MOODS.find(({id}) => id === moodOf(owner));
  const id = choice?.id || '';
  if (node.dataset.mood !== id) {
    node.dataset.mood = id;
    node.hidden = !id;
  }
  return choice?.label || '';
}

export function bindMoodPicker(dialog, currentProfile, online, report, play) {
  const bar = dialog.querySelector('#moodPicker');
  // Keep local intent separate from the confirmed room and from the other profile.
  const pending = new Map();
  let errorOwner;
  const selected = owner => pending.get(owner)?.value ?? moodOf(owner);
  const buttons = MOODS.map(({ id, label }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.mood = id;
    button.setAttribute('aria-label', label);
    button.innerHTML = '<i class="mood-face" aria-hidden="true"></i>';
    button.onclick = () => select(id);
    bar.append(button);
    return button;
  });

  function render() {
    if (!dialog.open) return;
    const owner = dialog.dataset.owner;
    const mine = owner === currentProfile();
    const mood = mine ? selected(owner) : moodOf(owner);
    bar.dataset.selected = String(Boolean(mood));
    bar.setAttribute('aria-label', mine ? 'Cảm xúc của bạn. Chạm lại để bỏ chọn.' : 'Cảm xúc của ' + owner.toUpperCase());
    for (const button of buttons) {
      button.disabled = !mine;
      button.setAttribute('aria-pressed', String(mood === button.dataset.mood));
    }
  }

  function select(id) {
    const owner = dialog.dataset.owner;
    if (owner !== currentProfile()) return;
    const profile = profileOf(owner);
    const job = pending.get(owner) ?? { saving: false, value: profile?.mood };
    job.value = job.value === id ? '' : id;
    job.version = profile?.moodVersion ?? 0;
    pending.set(owner, job);
    refresh();
    play();
    if (errorOwner === owner) {
      errorOwner = undefined;
      report('');
    }
  }

  // setMood captures a revision at call time. Wait for each write before
  // sending only the latest tap, including an explicit clear ('').
  async function flush(owner, job) {
    job.saving = true;
    const conflict = 'Cảm xúc vừa đổi trên máy khác. Bạn chọn lại nhé.';
    let error = '';
    while (online()) {
      const { value, version } = job;
      const current = profileOf(owner);
      if (value === (current?.mood ?? '')) break;
      if (version !== (current?.moodVersion ?? 0)) {
        error = conflict;
        break;
      }
      try {
        const saved = await FocusState.setMood(owner, value);
        if (!saved) {
          if (job.version !== version) continue;
          if (job.value !== moodOf(owner)) error = conflict;
          break;
        }
      } catch {
        if (job.value !== value) continue;
        error = 'Chưa lưu được cảm xúc. Bạn thử lại nhé.';
        break;
      }
      if (job.value === value) break;
      // Advance only over our own write, never over a newer remote edit.
      if (job.version === version) job.version = version === Number.MAX_SAFE_INTEGER ? 1 : version + 1;
    }
    job.saving = false;
    if (!online() && !error && job.value !== moodOf(owner)) return;
    pending.delete(owner);
    render();
    if (error && dialog.open && dialog.dataset.owner === owner && currentProfile() === owner) {
      errorOwner = owner;
      report(error);
    }
  }

  function refresh() {
    render();
    if (!online()) return;
    for (const [owner, job] of pending) {
      if (!job.saving) void flush(owner, job);
    }
  }
  return refresh;
}
