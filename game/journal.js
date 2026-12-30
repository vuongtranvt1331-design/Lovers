import { canSelectActivity, isRetiredOutdoor } from '../js/catalog.js';
import { gameNow } from '../js/gameTime.js';

// One key per event so that simultaneous tabs cannot replace each other's pending writes.
// Names and note contents never enter the diagnostic stream.
const codes = new Set(['offline','timeout','connection','activity','notes','garden','conflict','sync']);
const roles = ['ppa', 'tbv'];
function eventId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function journal({ store, prefix, db, state, online, notify }) {
  const memory = new Map();
  const recent = new Map();
  let flushing;
  function list() {
    const records = new Map();
    try {
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (!key?.startsWith(prefix)) continue;
        try {
          const r = JSON.parse(store.getItem(key));
          if (key !== prefix + r.id || !/^[a-f0-9]{32}$/.test(r.id) || !roles.includes(r.owner) ||
              !Number.isSafeInteger(r.at) || r.at < 1) continue;
          if (isRetiredOutdoor(r.activity)) {
            // Archive an old offline command without replaying a removed activity.
            records.set(r.id, { ...r, outcome: r.outcome || 'superseded' });
          } else if (r.activity ? canSelectActivity(r.owner, r.activity) : codes.has(r.code)) records.set(r.id,r);
        } catch {}
      }
    } catch {}
    for (const [id,r] of memory) records.set(id,r);
    return [...records.values()].sort((a,b) => a.at - b.at || a.id.localeCompare(b.id));
  }
  function save(record) {
    try {
      store.setItem(prefix + record.id, JSON.stringify(record));
      memory.delete(record.id);
    } catch {
      memory.set(record.id,record);
      if (record.activity) notify('Bộ nhớ máy đã đầy. Hãy giữ trang mở đến khi có mạng.');
    }
  }
  function pending(owner) {
    return list().filter(r => r.activity && !r.outcome && (!owner || r.owner === owner));
  }
  function queue(owner, activity, at, version) {
    if (!canSelectActivity(owner, activity)) return;
    const prev = pending(owner).at(-1);
    const expected = prev ? (prev.version == null ? null : prev.version + 1) : version;
    save({ id:eventId(), owner, activity, at:Math.max(at, (prev?.at ?? 0) + 1), version:expected });
  }
  function error(owner, code) {
    if (!codes.has(code) || !roles.includes(owner)) return;
    const at = gameNow();
    const key = owner + '/' + code;
    if (at - (recent.get(key) ?? 0) < 60000) return;
    recent.set(key,at);
    save({ id:eventId(), owner, code, at });
  }
  async function replay(r) {
    // A legacy offline command with a future date must not block every sync
    // or start an activity automatically days later. Keep it in the journal.
    if (r.at > gameNow() + 120000) return false;
    const {users,plant} = state.data;
    const current = users[r.owner];
    // The room may already have committed this exact transition before connectivity was lost.
    if (current.currentActivity === r.activity && current.lastActivityTimestamp === r.at) return true;
    if (state.today(r.at) < plant.date || current.lastActivityTimestamp > r.at ||
        (r.version != null && current.sessionVersion !== r.version)) return false;
    if (current.currentActivity === r.activity) return true;
    const ok = await state.changeActivity(r.owner, r.activity, r.at, current.sessionVersion);
    const after = state.data.users[r.owner];
    return ok || (after.currentActivity === r.activity && after.lastActivityTimestamp === r.at);
  }
  async function drain() {
    let conflict = false;
    // Settle changes in timestamp order before advancing the shared clock. A stale session
    // still gets its own cloud record, without changing a finalized day or newer session.
    for (const r of pending()) {
      if (!online()) return;
      const applied = await replay(r);
      if (!applied) {
        error(r.owner,'conflict');
        conflict = true;
      }
      save({ ...r, outcome:applied ? 'applied' : 'superseded' });
    }
    if (conflict) notify('Đã giữ phiên mới hơn trong phòng chung. Việc trước đó được lưu riêng.');
    // The reporting channel cannot block the shared room or cause a second reward.
    for (const r of list()) {
      if (!online()) break;
      if (r.at > gameNow() + 120000) continue;
      if (r.activity && !r.outcome) continue;
      try {
        if (r.activity) await db.uploadOfflineActivity(r);
        else await db.uploadDiagnostic(r);
        memory.delete(r.id);
        try { store.removeItem(prefix+r.id); } catch {}
      } catch {
        // Keep only unacknowledged events for the next sync.
      }
    }
  }
  function flush() {
    if (!flushing) {
      const locks = globalThis.navigator?.locks;
      const task = locks ? locks.request(prefix, drain) : drain();
      flushing = task.finally(() => { flushing = null; });
    }
    return flushing;
  }
  return { pending, queue, error, flush };
}
