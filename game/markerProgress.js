import { ACTIVITY_TITLES, WATER_ACTIVITY_CATEGORIES } from '../js/catalog.js';
import { matchesReminder } from '../js/db.js';

const normalize = text => text.trim().normalize('NFC').replace(/\s+/g, ' ').toLowerCase();

// Match a full activity title, not an arbitrary substring of a personal note.
// The shared reminders can be fulfilled by several different activities.
export function requiredActivities(tasks) {
  const pending = tasks.filter(t => !t.done && typeof t.text === 'string');
  const names = new Set(pending.map(t => normalize(t.text)));
  const exercise = pending.some(t => matchesReminder('exercise',t.id,t.text));
  const study = pending.some(t => matchesReminder('study',t.id,t.text));
  const required = new Set();
  for (const [id,title] of ACTIVITY_TITLES) {
    const group = WATER_ACTIVITY_CATEGORIES[id];
    if (names.has(normalize(title)) || (exercise && (group === 'walking' || group === 'sport')) ||
        (study && group === 'study')) required.add(id);
  }
  return required;
}

// The menu already filters activities by profile. A shared category that
// has reached its daily cap cannot offer another unclaimed drop today.
export function markerProgress(options, required, rewardFor) {
  let claimed = 0, available = 0, urgent = false;
  for (const {id} of options) {
    if (required?.has(id)) urgent = true;
    const reward = rewardFor(id);
    if (!reward.eligible) continue;
    if (reward.claimed && reward.amount > 0) claimed++;
    else if (reward.expected > 0) available++;
  }
  const total = claimed + available;
  const progress = !total ? 'neutral' : !claimed ? 'none' : available ? 'partial' : 'complete';
  return { progress, urgent, claimed, total };
}
