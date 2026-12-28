import { reminderTime } from '../js/commuteSchedule.js';

// The Worker clock is UTC. Keep the same Hanoi calendar as js/gameTime.js.
const MINUTE = 60_000;
const HANOI = 7 * 60 * MINUTE;
const activityTitles = ['Chào buổi sáng!', 'Đến giờ nghỉ trưa rồi!', 'Chào buổi chiều!', 'Buổi tối của bạn thế nào?'];

function minutes(time) {
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

function quietAt(quiet, minute) {
  if (!quiet?.enabled) return false;
  const start = minutes(quiet.start), end = minutes(quiet.end);
  if (start === null || end === null || start === end) return false;
  return start < end ? minute >= start && minute < end : minute >= start || minute < end;
}

export function isQuiet(settings, nowMs) {
  return quietAt(settings?.quiet, Math.floor((nowMs + HANOI) / MINUTE) % 1440);
}

// Only invoked by cron. The stamp is ordered by the local *send* time,
// so a late tick, a rearranged list or two devices cannot replay a shift.
export function dueCommute(settings, nowMs) {
  if (!settings?.commute?.enabled || !Number.isSafeInteger(nowMs) || isQuiet(settings, nowMs)) return null;
  const clock = new Date(nowMs + HANOI);
  const minute = clock.getUTCHours() * 60 + clock.getUTCMinutes();
  let latest = null;
  for (const time of settings.commute.times) {
    const at = reminderTime(time);
    const m = minutes(at);
    if (m === null || minute < m || minute - m > 2 || quietAt(settings.quiet, m)) continue;
    const scheduledAt = nowMs - (minute - m) * MINUTE - nowMs % MINUTE;
    if (!latest || scheduledAt > latest.scheduledAt) {
      latest = { key:'commute', stamp:clock.toISOString().slice(0,10) + 'T' + at, scheduledAt, target:'weather' };
    }
  }
  return latest;
}

// Return at most one notification. Only the caller records a successful
// delivery as sent[key] = stamp. No time, profile or note data is persisted here.
export function duePush(settings, context, sent, nowMs) {
  if (!settings || !Number.isSafeInteger(nowMs) || nowMs < 0 || isQuiet(settings, nowMs)) return null;
  const clock = new Date(nowMs + HANOI);
  if (!Number.isFinite(clock.getTime())) return null;
  const day = clock.toISOString().slice(0, 10);
  const minute = clock.getUTCHours() * 60 + clock.getUTCMinutes();
  const midnight = nowMs - minute * MINUTE - nowMs % MINUTE;
  // Two minutes of cron jitter are fine. Don't catch up after quiet time or midnight.
  const due = m => m !== null && m >= 0 && m <= minute && minute - m <= 2 && !quietAt(settings.quiet, m);
  const { activityAt, staleAt } = context ?? {};
  const active = Number.isSafeInteger(activityAt) && activityAt > 0 && activityAt <= nowMs;
  const reminded = new Set();
  for (let i = 0; i < activityTitles.length; i++) {
    const slot = settings.reminders?.[i];
    if (!slot?.enabled) continue;
    const m = minutes(slot.time);
    if (!due(m)) continue;
    // Compare against the planned time, so a skipped reminder stays skipped
    // when the next cron tick crosses the 15-minute threshold.
    if (active && activityAt > midnight + (m - 15) * MINUTE) continue;
    const key = 'activity' + i;
    if (sent?.[key] === day) {
      reminded.add(m);
      continue;
    }
    if (reminded.has(m)) continue;
    return { key, stamp: day, title: activityTitles[i],
      body: 'Bạn đang làm gì? Chạm để cập nhật hoạt động.', target: 'activity' };
  }

  if (!reminded.size && settings.stale && active && Number.isSafeInteger(staleAt) &&
      staleAt > activityAt && staleAt <= nowMs && due(Math.floor((staleAt - midnight) / MINUTE)) &&
      sent?.stale !== String(activityAt)) {
    return { key: 'stale', stamp: String(activityAt), title: 'Vẫn tiếp tục hoạt động này?',
      body: 'Nếu đã đổi hoạt động, bạn nhớ cập nhật Pocket Space nhé.', target: 'activity' };
  }

  if (context?.day !== day) return null;
  if (settings.water && context.waterDue === true && due(21 * 60) && sent?.water !== day) {
    return { key: 'water', stamp: day, title: 'Bonsai đang khát nước',
      body: 'Cây vẫn cần thêm nước hôm nay. Ghé vườn tưới cây nhé!', target: 'garden' };
  }
  if (settings.notes && Number.isSafeInteger(context.notesLeft) && context.notesLeft > 0 &&
      due(22 * 60) && sent?.notes !== day) {
    return { key: 'notes', stamp: day, title: 'Ghé sổ ghi chú nhé',
      body: 'Hôm nay bạn còn ' + context.notesLeft + ' việc chưa hoàn thành.', target: 'notes' };
  }
  return null;
}
