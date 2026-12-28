// Times are local wall-clock values in Hanoi. Store departures, never the
// derived reminder times, so the settings form and Worker agree at midnight.
export const maxShifts = 3;
export const defaultShift = '13:00';

export function reminderTime(time) {
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  return String((Number(time.slice(0, 2)) + 23) % 24).padStart(2, '0') + time.slice(2);
}

export function validShifts(times) {
  return Array.isArray(times) && times.length >= 1 && times.length <= maxShifts &&
    times.every(time => reminderTime(time) !== null) && new Set(times).size === times.length;
}
