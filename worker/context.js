import { MINUTE_MS, today } from '../js/gameTime.js';
import { canSelectActivity } from '../js/catalog.js';

const room = 'https://firestore.googleapis.com/v1/projects/lovvers-95674/databases/(default)/documents/pocket_space/';
// Advisory times are separate from water thresholds. A reminder never
// changes an activity or ends the session.
const limits = {
  home_morning:20, home_showering:30, home_eating:60, social_dining:60,
  out_running:90, out_gym:120, home_nap:120, home_sleeping:600,
};

const fields = value => value?.mapValue?.fields;
const values = value => value?.arrayValue ? value.arrayValue.values ?? [] : null;
function integer(value) {
  const n = Number(value?.integerValue);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

// Only masked public GETs. A caller may reuse reads across devices by
// supplying one short-lived Map for a single cron run.
function read(path, mask, request, cache) {
  if (!mask.length) return null;
  const url = new URL(path, room);
  for (const key of mask) url.searchParams.append('mask.fieldPaths', key);
  if (cache?.has(url.href)) return cache.get(url.href);
  const pending = (async () => {
    try {
      const response = await request(url.href, { signal:AbortSignal.timeout(5000), redirect:'error' });
      return response.ok ? (await response.json()).fields : null;
    } catch {
      // A missing/offline document should not block the fixed reminders.
      return null;
    }
  })();
  cache?.set(url.href, pending);
  return pending;
}

function activityContext(result, user, profile, now) {
  if (!user) return;
  let activity = user.currentActivity?.stringValue;
  let start = integer(user.lastActivityTimestamp) ?? integer(user.startTime) ?? integer(user.idleStartedAt);
  // A scheduled change may already be due while neither phone is open.
  const anchor = integer(user.scheduleAnchorAt);
  const schedule = values(user.activitySchedule);
  if (anchor !== null && Array.isArray(schedule)) {
    for (const entry of schedule) {
      const item = fields(entry);
      const at = integer(item?.startsAt), slot = integer(item?.slot);
      const id = item?.activity?.stringValue;
      if ((slot === 1 || slot === 2) && at === anchor + slot * 60 * MINUTE_MS &&
          at <= now && at > (start ?? 0) && canSelectActivity(profile, id)) {
        start = at;
        activity = id;
      }
    }
  }
  if (!start || start > now || !canSelectActivity(profile, activity)) return;
  result.activityAt = start;
  if (activity !== 'home_idle') result.staleAt = start + (limits[activity] ?? 240) * MINUTE_MS;
}

function messageContext(result, messages, readId, profile, now, preview) {
  if (!Array.isArray(messages)) return;
  const partner = profile === 'ppa' ? 'tbv' : 'ppa';
  // The room stores the chat in send order. Never fall back to an older
  // notification if the newest incoming text has been read or expired.
  for (let i = messages.length - 1; i >= 0; --i) {
    const msg = fields(messages[i]);
    if (!['text','message'].includes(msg?.kind?.stringValue) ||
        msg.from?.stringValue?.toLowerCase() !== partner || msg.to?.stringValue?.toLowerCase() !== profile ||
        !msg.text?.stringValue?.trim()) continue;
    const at = integer(msg.at);
    if (!at || at > now || now - at > 3 * MINUTE_MS || (msg.id?.stringValue || String(at)) === readId) return;
    result.messageAt = at;
    if (preview) result.messagePreview = Array.from(msg.text.stringValue.trim().replace(/\s+/gu, ' ')).slice(0, 120).join('');
    return;
  }
}

export async function getPushContext(profile, nowMs, options = {}, request = fetch, cache) {
  const day = today(nowMs);
  const result = { day, activityAt:null, staleAt:null, messageAt:null, messagePreview:'', waterDue:null, notesLeft:null };
  if (profile !== 'ppa' && profile !== 'tbv') return result;
  const mask = [];
  if (options.activity) {
    for (const key of ['currentActivity','startTime','idleStartedAt','lastActivityTimestamp','activitySchedule','scheduleAnchorAt']) {
      mask.push('users.' + profile + '.' + key);
    }
  }
  if (options.water) mask.push('plant.date','plant.targetDrops','plant.dropsToday');
  if (options.messages) mask.push('messages','plant.chatRead');
  // Notebook v2 keeps taskOrder in sync with the keys of tasks. No need
  // to download any note text, or infer counts from a truncated preview.
  const [data, notes] = await Promise.all([
    read('plant_state', mask, request, cache),
    options.notes && read('notes_state/days/' + profile + '_' + day, ['taskOrder','doneIds'], request, cache),
  ]);
  const plant = fields(data?.plant);
  if (options.activity) activityContext(result, fields(fields(data?.users)?.[profile]), profile, nowMs);
  if (options.messages) {
    messageContext(result, values(data?.messages), fields(plant?.chatRead)?.[profile]?.stringValue,
      profile, nowMs, options.preview === true);
  }
  if (options.water && plant?.date?.stringValue === day) {
    const drops = integer(plant.dropsToday), target = integer(plant.targetDrops);
    if (drops !== null && target > 0) result.waterDue = drops < target;
  }
  const order = values(notes?.taskOrder), done = values(notes?.doneIds);
  if (Array.isArray(order) && Array.isArray(done)) {
    const remaining = new Set(order.map(id => id.stringValue));
    for (const id of done) remaining.delete(id.stringValue);
    result.notesLeft = remaining.size;
  }
  return result;
}
