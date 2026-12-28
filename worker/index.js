import { buildPushPayload } from '@block65/webcrypto-web-push';
import { getPushContext } from './context.js';
import { duePush, dueCommute, isQuiet } from './schedule.js';
import { commuteForecast, commuteMessage } from './commute.js';
import { validShifts } from '../js/commuteSchedule.js';

const origin = 'https://vuongtranvt1331-design.github.io';
const profiles = ['ppa','tbv'];
const validTime = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const bool = x => typeof x === 'boolean';

function settingsFor(input, previous) {
  if (!profiles.includes(input?.profile) || !Array.isArray(input.reminders) || input.reminders.length !== 4) return;
  const seen = new Set(), reminders = [];
  for (const slot of input.reminders) {
    if (!validTime(slot?.time) || !bool(slot.enabled) || (slot.enabled && seen.has(slot.time))) return;
    if (slot.enabled) seen.add(slot.time);
    reminders.push({time:slot.time, enabled:slot.enabled});
  }
  const {profile, stale, messages, water, notes, preview} = input;
  const {start, end, enabled} = input.quiet ?? {};
  if (![stale,messages,water,notes,preview,enabled].every(bool) ||
      !validTime(start) || !validTime(end) || (enabled && start === end)) return;
  const settings = {profile, stale, messages, water, notes, preview:messages && preview, reminders, quiet:{start,end,enabled}};
  // An older installed client can still save unrelated settings.
  const commute = input.commute === undefined && previous?.profile === profile ? previous.commute : input.commute;
  if (commute !== undefined) {
    if (!bool(commute?.enabled) || !validShifts(commute.times)) return;
    settings.commute = {enabled:commute.enabled, times:commute.times};
  }
  return settings;
}

// Do not turn a user-provided subscription into an arbitrary HTTP destination.
function subscriptionFor(input) {
  if (typeof input?.endpoint !== 'string' || input.endpoint.length > 2048) return;
  let url;
  try { url = new URL(input.endpoint); } catch { return; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash || url.pathname === '/') return;
  const host = url.hostname;
  if (!(host.endsWith('.push.apple.com') || host === 'fcm.googleapis.com' ||
        host === 'updates.push.services.mozilla.com' || host.endsWith('.notify.windows.com'))) return;
  const {auth, p256dh} = input.keys ?? {};
  if (typeof auth !== 'string' || typeof p256dh !== 'string' || !/^[\w-]{22}$/.test(auth) || !/^B[\w-]{86}$/.test(p256dh)) return;
  return {endpoint:url.href, expirationTime:null, keys:{auth,p256dh}};
}

const sql = (env, query, ...args) => args.length ? env.DB.prepare(query).bind(...args) : env.DB.prepare(query);
async function identity(sub) {
  // Only a browser in possession of the subscription can change its settings.
  const bytes = new TextEncoder().encode(JSON.stringify(sub));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,'0')).join('');
}
function testPush(delayed) {
  return {title:'Pocket Space · Thông báo thử',
    body:delayed ? 'Đây là lời nhắc đã hẹn. Chạm để mở cài đặt thông báo.' : 'Bạn đã nhận được thông báo trên máy này. Chạm để mở cài đặt.',
    target:'settings'};
}

async function deliver(env, row, item, request, receipt) {
  const subscription = JSON.parse(row.subscription);
  const profile = JSON.parse(row.settings).profile;
  try {
    const payload = await buildPushPayload({
      data:{title:item.title, body:item.body, target:item.target, profile},
      options:{ttl:item.target === 'chat' ? 300 : 150, urgency:'high'}
    }, subscription, {subject:origin + '/Lovers/', publicKey:env.VAPID_PUBLIC_KEY, privateKey:env.VAPID_PRIVATE_KEY});
    const response = await request(subscription.endpoint, {...payload, redirect:'error', signal:AbortSignal.timeout(8000)});
    if (receipt) receipt.status = response.status;
    if (response.status === 404 || response.status === 410) {
      await sql(env, 'DELETE FROM devices WHERE id=?', row.id).run();
      return 'expired';
    }
    return response.ok ? 'accepted' : 'rejected';
  } catch { return 'failed'; }
}

// A push service accepting a request is different from iOS displaying it.
// Keep one test result per subscription, without payloads or endpoint URLs.
async function sendTest(env, row, delayed, request) {
  const host = new URL(JSON.parse(row.subscription).endpoint).hostname;
  const receipt = {provider:host.endsWith('.push.apple.com') ? 'Apple' : 'Web Push',
    at:Date.now(), status:0, delayed};
  const result = await deliver(env, row, testPush(delayed), request, receipt);
  if (result !== 'expired') {
    await sql(env,"UPDATE devices SET sent=json_set(sent,'$.test',json(?)) WHERE id=? AND since=? AND COALESCE(json_extract(sent,'$.test.at'),0)<=?",
      JSON.stringify(receipt),row.id,row.since,receipt.at).run();
  }
  return {result, receipt};
}

// Reserve the notification before sending. A successful chat write and
// the one-minute fallback can race. They must never deliver the same event twice.
async function sendOnce(env, row, item, request) {
  const jsonPath = '$.' + item.key;
  const claim = await sql(env, "UPDATE devices SET sent=json_set(sent,?,?) WHERE id=? AND since=? AND settings=? AND COALESCE(json_extract(sent,?), '') < ?",
    jsonPath, item.stamp, row.id, row.since, row.settings, jsonPath, item.stamp).run();
  if (!claim.meta.changes) return;
  const result = await deliver(env, row, item, request);
  if (result !== 'accepted' && result !== 'expired') {
    await sql(env, 'UPDATE devices SET sent=json_remove(sent,?) WHERE id=? AND json_extract(sent,?)=?',
      jsonPath,row.id,jsonPath,item.stamp).run();
  }
}

export async function tick(env, now = Date.now(), chatOnly = null, request = fetch) {
  const {results} = await sql(env, 'SELECT * FROM devices').all();
  const cache = new Map();
  for (const row of results) {
    const s = JSON.parse(row.settings);
    if (chatOnly && (!s.messages || chatOnly !== s.profile)) continue;
    if (!chatOnly && row.test_at && row.test_at <= now) {
      const taken = await sql(env,'UPDATE devices SET test_at=0 WHERE id=? AND test_at=?',row.id,row.test_at).run();
      if (taken.meta.changes && now - row.test_at < 180000) await sendTest(env, row, true, request);
    }
    if (isQuiet(s, now)) continue;
    const minute = Math.floor(now/60000 + 420) % 1440;
    const context = await getPushContext(s.profile, now, {
      activity:!chatOnly && (s.stale || s.reminders.some(r=>r.enabled)),
      messages:s.messages, preview:s.preview,
      water:!chatOnly && s.water && minute >= 1260 && minute <= 1262,
      notes:!chatOnly && s.notes && minute >= 1320 && minute <= 1322
    }, request, cache);
    const sent = JSON.parse(row.sent);
    const message = context.messageAt;
    if (s.messages && message && message > row.since && message > Number(sent.message || 0) && !isQuiet(s, message)) {
      await sendOnce(env, row, {key:'message', stamp:String(message), target:'chat',
        title:(s.profile === 'ppa' ? 'TBV' : 'PPA') + ' vừa nhắn cho bạn',
        body:(s.preview && context.messagePreview) || 'Chạm để mở cuộc trò chuyện.'}, request);
    }
    if (chatOnly) continue;
    const shift = dueCommute(s, now);
    const reminder = duePush(s,context,sent,now);
    // Weather replaces a simultaneous activity nudge, including retry ticks.
    // Chat, plant and notebook reminders keep their own routing and claims.
    const overlap = shift && reminder?.target === 'activity' &&
      (reminder.key === 'stale' || s.reminders.some((slot,i) =>
        reminder.key === 'activity' + i && slot.time === shift.stamp.slice(11)));
    if (shift && (!sent.commute || sent.commute < shift.stamp)) {
      const content = commuteMessage(s.profile, await commuteForecast(shift.scheduledAt, request, cache));
      if (content) await sendOnce(env, row, {...shift, ...content}, request);
      else if (overlap && now - shift.scheduledAt >= 120000) {
        // Weather was missing across the whole retry window. Retain the
        // ordinary activity nudge without inventing a forecast.
        await sendOnce(env, row, {...reminder, key:shift.key, stamp:shift.stamp}, request);
      }
    }
    // Exclude only the conflicting prompt. Otherwise it would win the
    // priority check on every retry and starve a 21h/22h garden or notes alert.
    const remaining = overlap
      ? duePush(s,context,{...sent, [reminder.key]:reminder.stamp},now)
      : reminder;
    if (remaining) await sendOnce(env,row,remaining,request);
  }
}

export async function handle(req, env, ctx, request = fetch) {
  const source = req.headers.get('Origin');
  const path = new URL(req.url).pathname;
  const allowed = source === origin || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(source);
  const headers = {'Cache-Control':'no-store', Vary:'Origin'};
  if (allowed) Object.assign(headers, {'Access-Control-Allow-Origin':source, 'Access-Control-Allow-Headers':'Content-Type',
    'Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Max-Age':'86400'});
  const reply = (data,status=200) => Response.json(data,{status,headers});
  if (req.method === 'GET' && path === '/health') {
    await sql(env,'SELECT 1 FROM devices LIMIT 1').first();
    return reply({ready:Boolean(env.VAPID_PRIVATE_KEY && env.VAPID_PUBLIC_KEY), commute:true});
  }
  if (!allowed) return reply({error:'origin'},403);
  if (req.method === 'OPTIONS') return new Response(null,{status:204,headers});
  if (req.method !== 'POST' || !req.headers.get('content-type')?.startsWith('application/json')) return reply({error:'request'},400);
  if (Number(req.headers.get('content-length')) > 8192) return reply({error:'size'},413);
  const raw = await req.text();
  if (raw.length > 8192) return reply({error:'size'},413);
  let body;
  try { body=JSON.parse(raw); } catch { return reply({error:'json'},400); }
  const now = Date.now();
  if (path === '/signal' && profiles.includes(body?.profile)) {
    // Only wake a read of the committed room. Never accept chat text from this route.
    const updated = await sql(env,'INSERT INTO signals(profile,last_at) VALUES(?,?) ON CONFLICT(profile) DO UPDATE SET last_at=excluded.last_at WHERE last_at < ?',
      body.profile, now, now-1500).run();
    if (updated.meta.changes) ctx.waitUntil(tick(env,now,body.profile,request));
    return reply({ok:true},202);
  }
  const sub = subscriptionFor(body?.subscription);
  if (!sub) return reply({error:'subscription'},400);
  const id = await identity(sub);
  if (path === '/disable') {
    await sql(env, 'DELETE FROM devices WHERE id=?',id).run();
    return reply({ok:true});
  }
  const row = await sql(env,'SELECT * FROM devices WHERE id=?',id).first();
  if (path === '/check') return reply({settings:row ? JSON.parse(row.settings) : null, receipt:row ? JSON.parse(row.sent).test : undefined});
  if (path === '/subscribe') {
    const old = row && JSON.parse(row.settings);
    const settings = settingsFor(body.settings, old);
    if (!settings) return reply({error:'settings'},400);
    if (!row && (await sql(env,'SELECT count(*) AS n FROM devices').first()).n >= 12) return reply({error:'limit'},429);
    const keep = old && old.profile === settings.profile;
    const since = keep && (old.messages || !settings.messages) ? row.since : now;
    await sql(env, 'INSERT INTO devices(id,subscription,settings,since) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET settings=excluded.settings,since=excluded.since,sent=CASE WHEN ? THEN sent ELSE ? END,test_at=CASE WHEN ? THEN test_at ELSE 0 END',
      id,JSON.stringify(sub),JSON.stringify(settings),since,keep?1:0,'{}',keep?1:0).run();
    return reply({settings});
  }
  if (!row) return reply({error:'expired'},410);
  if (path !== '/test') return reply({error:'route'},404);
  const delayed = body.delay === 60;
  const updated = await sql(env,'UPDATE devices SET last_test=?,test_at=CASE WHEN ? THEN ? ELSE test_at END WHERE id=? AND last_test<=?',
    now,delayed?1:0,now+60000,id,now-3500).run();
  if (!updated.meta.changes) return reply({error:'slow'},429);
  if (delayed) return reply({queued:true});
  const {result,receipt} = await sendTest(env,row,false,request);
  return result === 'accepted' ? reply({accepted:true,receipt}) : reply({error:result},result === 'expired'?410:502);
}

export default {
  async fetch(req,env,ctx) {
    try { return await handle(req,env,ctx); }
    catch { return Response.json({error:'unavailable'},{status:503}); }
  },
  scheduled(event,env,ctx) { ctx.waitUntil(tick(env,Date.now())); }
};
