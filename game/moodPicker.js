import { MOODS } from '../js/moods.js';
import { FocusState } from '../js/state.js';

const moodOf = owner => FocusState.data?.users?.[owner]?.mood || '';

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
  let pending = false;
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

  function refresh() {
    if (!dialog.open) return;
    const owner = dialog.dataset.owner;
    const mine = owner === currentProfile();
    const mood = moodOf(owner);
    bar.dataset.selected = String(Boolean(mood));
    bar.setAttribute('aria-label', mine ? 'Cảm xúc của bạn. Chạm lại để bỏ chọn.' : 'Cảm xúc của ' + owner.toUpperCase());
    bar.setAttribute('aria-busy', String(pending));
    for (const button of buttons) {
      button.disabled = !mine || pending || !online();
      button.setAttribute('aria-pressed', String(mood === button.dataset.mood));
    }
  }

  async function select(id) {
    const owner = dialog.dataset.owner;
    if (owner !== currentProfile() || pending || !online()) return;
    pending = true;
    refresh();
    try {
      const saved = await FocusState.setMood(owner, moodOf(owner) === id ? '' : id);
      if (dialog.open && dialog.dataset.owner === owner) {
        report(saved ? '' : 'Cảm xúc vừa đổi trên máy khác. Bạn chọn lại nhé.');
        if (saved) play();
      }
    } catch {
      if (dialog.open && dialog.dataset.owner === owner) report('Chưa lưu được cảm xúc. Bạn thử lại nhé.');
    } finally {
      pending = false;
      refresh();
    }
  }
  return refresh;
}
