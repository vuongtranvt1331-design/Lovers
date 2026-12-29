import { BALANCE_VERSION, canSelectActivity, isRetiredOutdoor, DAILY_QUESTS, DAILY_WATER_MAX, stageTarget, STAGE_GROWTH_DAY_CAP,
  STAGE_PROGRESSION_DAYS, STAGE_TARGETS, WATER_ACTIVITY_CATEGORIES, WATER_ACTIVITY_MINUTES, WATER_REWARDS } from './catalog.js';
import { PocketDB } from './db.js';
import { DAY_MS, MINUTE_MS as MINUTE, dateStart, elapsedToday, nextDay, offsetDay, timestamp, today } from './gameTime.js';
import { MOODS } from './moods.js';

export const FocusState = (() => {
  const USERS = ['ppa', 'tbv'];
  const MOOD_IDS = new Set(['', ...MOODS.map(item => item.id)]);
  const QUESTS = new Map(DAILY_QUESTS.map(quest => [quest.id, quest]));
  const PAIR_QUESTS = DAILY_QUESTS.filter(quest => quest.pair);
  const QUEST_CLAIM_KEYS = new Set(DAILY_QUESTS.flatMap(quest => [
    ...USERS.map(user => quest.id + '_' + user), ...(quest.pair ? [quest.id + '_pair'] : []),
  ]));
  const WATERED_DAYS_PER_STAGE = STAGE_PROGRESSION_DAYS;
  const STREAK_LOSS_PER_MISSED_DAY = 5;
  const MISSED_DAYS_PER_DROP = 3;
  const MAX_CATCH_UP_DAYS = 366;
  const MANUAL_WATERING_VERSION = 1;
  const REWARD_RECEIPT_VERSION = 1;
  const ACTIVITY_SCHEDULE_VERSION = 1;
  const AUTO_QUEST_VERSION = 1;
  const ACTIVITY_REWARD_RULES_VERSION = 2;
  const PREVIOUS_MAINTENANCE_TARGETS = [150, 153, 198];
  const MAX_SETTLEMENT_EVENTS = 48;
  // Firestore Security Rules cap multi-document transactions at 20 document
  // accesses (get/exists/getAfter). plant_state + user_ppa + user_tbv use 8,
  // and each log segment (or live interaction) uses 3, so <= 4 segments is the
  // hard ceiling. Yielding at 2 segments guarantees every transaction stays <= 17.
  const MAX_TRANSACTION_LOG_SEGMENTS = 2;
  const SLEEP_TIERS = WATER_REWARDS.sleep.tiers;
  const SLEEP_TARGET_MS = SLEEP_TIERS.at(-1).minutes * MINUTE;
  const LEGACY_MINUTES = { study: 30, focus: 25, sport: 30, chores: 20 };
  const PREVIOUS_MINUTES = { study: 80, focus: 70, home_chores: 60 };
  const activityRules = new Map(Object.entries(WATER_ACTIVITY_CATEGORIES).map(([activity, category]) => {
    const rule = WATER_REWARDS[category];
    const minutes = WATER_ACTIVITY_MINUTES[activity] ?? rule.minutes;
    return [activity, { ...rule, minutes, legacyMinutes: LEGACY_MINUTES[category],
      previousMinutes: PREVIOUS_MINUTES[activity] ?? PREVIOUS_MINUTES[category] ?? minutes }];
  }));
  const MESSAGE_LIMIT = 160;
  const IDLE = 'home_idle';
  let model = null;
  let persisted = false;
  let revision = -1;
  let generation = 0;
  let queue = Promise.resolve();
  let idSequence = 0;

  const time = value => timestamp(value) ?? Date.now();
  const bounded = (value, fallback, max = Number.MAX_SAFE_INTEGER) =>
    Number.isFinite(value) ? Math.min(max, Math.max(0, Math.trunc(value))) : fallback;
  const ruleFor = activity => activityRules.get(activity);
  const receiptRule = activity => activity === 'out_heading_home' ? WATER_REWARDS.mobility : ruleFor(activity);
  const carryLimit = rule => Math.max(rule.minutes, rule.previousMinutes, rule.legacyMinutes ?? 0) * MINUTE - 1;
  const legacyReward = activity => activity === 'out_running' ? 15 : 10;
  const userKey = value => {
    const key = typeof value === 'string' ? value.toLowerCase() : '';
    return USERS.includes(key) ? key : '';
  };

  function id(prefix) {
    const token = globalThis.crypto?.randomUUID?.() || Date.now().toString(36) +
      '-' + (++idSequence).toString(36) + '-' + Math.random().toString(36).slice(2);
    return prefix + '-' + token;
  }

  function readRewardProgress(key, raw) {
    const progress = {};
    for (const [activity, entry] of Object.entries(raw || {})) {
      const rule = ruleFor(activity);
      if (!rule || !canSelectActivity(key, activity)) continue;
      const limit = rule.tiers ? SLEEP_TARGET_MS : carryLimit(rule);
      const elapsedMs = bounded(entry?.elapsedMs, 0, limit);
      if (elapsedMs) progress[activity] = {
        elapsedMs, pairedMs: rule.pairGroup ? bounded(entry?.pairedMs, 0, elapsedMs) : 0,
      };
    }
    return progress;
  }

  function readRewardTarget(rule, raw) {
    if (!rule?.minutes) return null;
    const saved = raw.rewardTargetMs;
    if (Number.isSafeInteger(saved) && [rule.minutes, rule.previousMinutes, rule.legacyMinutes].includes(saved / MINUTE)) return saved;
    // Existing sessions keep the deadline persisted before targets increased.
    return ((Object.hasOwn(raw, 'rewardProgress') ? rule.previousMinutes : rule.legacyMinutes) ?? rule.minutes) * MINUTE;
  }

  function readSchedule(key, raw) {
    const anchor = timestamp(raw?.scheduleAnchorAt);
    if (anchor === null || !Array.isArray(raw.activitySchedule)) return [];
    const entries = new Map();
    for (const item of raw.activitySchedule) {
      if (![1, 2].includes(item?.slot) || !canSelectActivity(key, item.activity)
        || item.startsAt !== anchor + item.slot * 60 * MINUTE) continue;
      entries.set(item.slot, { slot: item.slot, activity: item.activity, startsAt: item.startsAt });
    }
    return [...entries.values()].sort((a, b) => a.startsAt - b.startsAt);
  }

  function scheduleNeedsRecovery(raw, activitySchedule, anchor) {
    if (!raw || (!Object.hasOwn(raw, 'activitySchedule') && !Object.hasOwn(raw, 'scheduleAnchorAt'))) return false;
    const stored = raw.activitySchedule === undefined ? [] : raw.activitySchedule;
    const same = Array.isArray(stored) && stored.length === activitySchedule.length && stored.every((entry, index) => {
      const expected = activitySchedule[index];
      return entry && typeof entry === 'object' && !Array.isArray(entry)
        && Object.keys(entry).length === 3 && Object.keys(entry).every(key => ['slot', 'activity', 'startsAt'].includes(key))
        && entry.slot === expected.slot && entry.activity === expected.activity && entry.startsAt === expected.startsAt;
    });
    return !same || (raw.scheduleAnchorAt ?? null) !== anchor;
  }

  function activityDeadline(activity, start, target, progress, day) {
    if (start === null) return null;
    const rule = ruleFor(activity);
    if (rule?.tiers) return null;
    if (!rule) return start + DAY_MS;
    return start + Math.max(1, target - (today(start) === day ? progress[activity]?.elapsedMs ?? 0 : 0));
  }

  function readUser(key, raw, day, rewardMigrationDay) {
    const savedStart = timestamp(raw?.startTime);
    // Pre-upgrade saves did not distinguish a selected activity from the default clock.
    const explicitSession = raw?.explicitSession === true && savedStart !== null
      && canSelectActivity(key, raw.currentActivity) && raw.currentActivity !== IDLE;
    const currentActivity = explicitSession ? raw.currentActivity : IDLE;
    const startTime = explicitSession ? savedStart : null;
    const idleStartedAt = raw?.currentActivity === IDLE
      ? timestamp(raw.idleStartedAt) ?? timestamp(raw.lastActivityTimestamp) : null;
    const historyStart = startTime ?? idleStartedAt;
    const historyLoggedThrough = historyStart === null ? null
      : Math.max(historyStart, timestamp(raw?.historyLoggedThrough) ?? historyStart);
    const rewardProgress = raw?.waterDate === day ? readRewardProgress(key, raw.rewardProgress) : {};
    const hasRewardCursor = raw && Object.hasOwn(raw, 'nextRewardAt');
    const rule = ruleFor(currentActivity);
    const newlyRewarded = rewardMigrationDay && rule?.minutes && raw.rewardTargetMs == null
      && (rule.legacyMinutes == null || ['out_going_to_school', 'work_meeting'].includes(currentActivity));
    const rewardTargetMs = newlyRewarded ? rule.minutes * MINUTE : readRewardTarget(rule, raw);
    const rewardBlockStartedAt = newlyRewarded ? Math.max(startTime, dateStart(rewardMigrationDay))
      : explicitSession ? timestamp(raw.rewardBlockStartedAt) ?? startTime : null;
    const nextRewardAt = !rule?.minutes ? null : newlyRewarded
      ? rewardBlockStartedAt + rewardTargetMs : hasRewardCursor ? timestamp(raw.nextRewardAt)
        : timestamp(raw.plannedEndTime) ?? activityDeadline(currentActivity, startTime, rewardTargetMs, rewardProgress, day);
    const activitySchedule = readSchedule(key, raw);
    const scheduleAnchorAt = activitySchedule.length ? timestamp(raw.scheduleAnchorAt) : null;
    const pairedFocusMs = explicitSession ? bounded(raw.pairedFocusMs, 0, rewardTargetMs ?? 0) : 0;
    const pairedFocusThrough = explicitSession ? Math.max(startTime, timestamp(raw.pairedFocusThrough) ?? startTime) : null;
    const pairedFocusTodayMs = explicitSession ? bounded(raw.pairedFocusTodayMs,
      today(startTime) === today(pairedFocusThrough) ? pairedFocusMs : 0, pairedFocusMs) : 0;
    const hasRewardReceipt = activity => receiptRule(activity) || (key === 'ppa' && activity === 'travel_thailand');
    return {
      id: key,
      user: key,
      mood: MOOD_IDS.has(raw?.mood) ? raw.mood : '',
      moodVersion: bounded(raw?.moodVersion, 0),
      currentActivity,
      startTime,
      idleStartedAt,
      historyLoggedThrough,
      plannedEndTime: null,
      rewardBlockStartedAt,
      nextRewardAt,
      explicitSession,
      sessionVersion: Math.max(1, bounded(raw?.sessionVersion, 1)),
      lastActivityTimestamp: timestamp(raw?.lastActivityTimestamp) ?? savedStart,
      waterDropsToday: raw?.waterDate === day ? bounded(raw.waterDropsToday, 0) : 0,
      waterDropsAvailable: raw?.waterDate === day ? bounded(raw.waterDropsAvailable, 0) : 0,
      waterDate: day,
      rewardProgress,
      rewardTargetMs,
      activityRewardClaims: raw?.waterDate === day && raw?.activityRewardClaims
        ? Object.fromEntries(Object.entries(raw.activityRewardClaims).filter(([activity, claimed]) => claimed === true && hasRewardReceipt(activity))) : {},
      activityRewardAmounts: raw?.waterDate === day && raw?.activityRewardAmounts
        ? Object.fromEntries(Object.entries(raw.activityRewardAmounts).filter(([activity, amount]) => hasRewardReceipt(activity)
          && Number.isSafeInteger(amount) && amount > 0)) : {},
      activitySchedule,
      scheduleAnchorAt,
      scheduleVersion: bounded(raw?.scheduleVersion, 0) + Number(Boolean(scheduleNeedsRecovery(raw, activitySchedule, scheduleAnchorAt))),
      lastWateredDate: dateStart(raw?.lastWateredDate) !== null && raw.lastWateredDate <= day
        ? raw.lastWateredDate : null,
      creditedActivityStartTime: explicitSession && raw.creditedActivityStartTime === rewardBlockStartedAt ? rewardBlockStartedAt : null,
      oneTimeRewardHandled: explicitSession && raw.oneTimeRewardHandled === true,
      pairedFocusMs,
      pairedFocusThrough,
      pairedFocusTodayMs,
    };
  }

  function categories(raw) {
    return Object.fromEntries([...Object.keys(WATER_REWARDS), 'meal', 'thailand'].map(key => [key, bounded(raw?.[key], 0)]));
  }

  function dayCategories(raw) {
    return { ppa: categories(raw?.ppa), tbv: categories(raw?.tbv) };
  }

  function readDailyQuests(raw, date) {
    return Object.fromEntries(Object.entries(raw || {})
      .filter(([day, claims]) => dateStart(day) !== null && day <= date && claims && typeof claims === 'object')
      .map(([day, claims]) => {
        const accepted = Object.fromEntries(Object.entries(claims)
          .filter(([claim, done]) => done === true && QUEST_CLAIM_KEYS.has(claim)));
        for (const quest of PAIR_QUESTS) {
          if (USERS.some(user => accepted[quest.id + '_' + user])) accepted[quest.id + '_pair'] = true;
        }
        return [day, accepted];
      }));
  }

  function readPlant(raw, now) {
    const storedDate = dateStart(raw?.date) !== null ? raw.date : null;
    const date = storedDate ?? today(now);
    const historyStatusByDate = Object.fromEntries(Object.entries(raw?.historyStatusByDate || {})
      .filter(([key, status]) => dateStart(key) !== null && key <= date
        && ['success', 'failed', 'grace'].includes(status)));
    const waterHistoryByDate = Object.fromEntries(Object.entries(raw?.waterHistoryByDate || {})
      .filter(([key]) => dateStart(key) !== null && key <= date)
      .map(([key, totals]) => [key, { ppa: bounded(totals?.ppa, 0), tbv: bounded(totals?.tbv, 0) }]));
    const rewardHistoryByDate = Object.fromEntries(Object.entries(raw?.rewardHistoryByDate || {})
      .filter(([key]) => dateStart(key) !== null && key <= date)
      .map(([key, totals]) => [key, dayCategories(totals)]));
    const migrating = raw && bounded(raw.balanceVersion, 0) < BALANCE_VERSION;
    const oldStage = Math.max(1, bounded(raw?.currentStage, 1, migrating ? 5 : STAGE_TARGETS.length));
    const oldStreak = bounded(raw?.streakDays, bounded(raw?.consecutiveWateredDays, 0));
    const currentStage = migrating ? Math.min(STAGE_TARGETS.length,
      (oldStage - 1) * 2 + 1 + (oldStage < 5 && oldStreak >= WATERED_DAYS_PER_STAGE ? 1 : 0)) : oldStage;
    const streakDays = migrating ? Math.min(STAGE_GROWTH_DAY_CAP,
      oldStreak >= WATERED_DAYS_PER_STAGE && oldStage < 5 ? oldStreak - WATERED_DAYS_PER_STAGE : oldStreak)
      : bounded(oldStreak, 0, WATERED_DAYS_PER_STAGE);
    const stageGrowthDays = currentStage < STAGE_TARGETS.length
      ? migrating ? streakDays : bounded(raw?.stageGrowthDays, 0, STAGE_GROWTH_DAY_CAP) : 0;
    const legacyTargetDate = storedDate && Number.isSafeInteger(raw.targetDrops)
      && raw.targetDrops > 0 && raw.targetDrops <= DAILY_WATER_MAX
      && (migrating || raw.legacyTargetDate === date
        || (currentStage === STAGE_TARGETS.length && PREVIOUS_MAINTENANCE_TARGETS.includes(raw.targetDrops))) ? date : null;
    const evaluatedDate = dateStart(raw?.lastEvaluationDate) !== null && raw.lastEvaluationDate <= date
      ? raw.lastEvaluationDate : null;
    const lastEvaluationDate = storedDate && !Object.hasOwn(raw, 'lastEvaluationDate')
      ? offsetDay(storedDate, -1) : evaluatedDate;
    const chatRead = raw?.chatRead && typeof raw.chatRead === 'object' && !Array.isArray(raw.chatRead)
      ? {
          ppa: typeof raw.chatRead.ppa === 'string' && raw.chatRead.ppa.trim() ? raw.chatRead.ppa.trim() : null,
          tbv: typeof raw.chatRead.tbv === 'string' && raw.chatRead.tbv.trim() ? raw.chatRead.tbv.trim() : null,
        }
      : null;
    return {
      id: 'bonsai',
      currentStage,
      stageGrowthDays,
      streakDays,
      shieldAvailable: raw?.shieldAvailable === true,
      visualMilestone: migrating ? streakDays >= 7 ? 7 : 0
        : [0, 7].includes(raw?.visualMilestone) ? raw.visualMilestone : streakDays >= 7 ? 7 : 0,
      lastShieldUseDate: dateStart(raw?.lastShieldUseDate) !== null && raw.lastShieldUseDate <= date
        ? raw.lastShieldUseDate : null,
      consecutiveMissedDays: bounded(raw?.consecutiveMissedDays, bounded(raw?.consecutiveFailedDays, 0)),
      lastEvaluationDate,
      historyStatusByDate,
      waterHistoryByDate,
      rewardHistoryByDate,
      dailyQuests: readDailyQuests(raw?.dailyQuests, date),
      wilted: raw?.wilted === true,
      wateringVersion: bounded(raw?.wateringVersion, raw ? 0 : MANUAL_WATERING_VERSION),
      rewardProgressVersion: Math.max(1, bounded(raw?.rewardProgressVersion, 1)),
      rewardReceiptVersion: Math.max(REWARD_RECEIPT_VERSION, bounded(raw?.rewardReceiptVersion, REWARD_RECEIPT_VERSION)),
      balanceVersion: Math.max(BALANCE_VERSION, bounded(raw?.balanceVersion, BALANCE_VERSION)),
      activityScheduleVersion: Math.max(ACTIVITY_SCHEDULE_VERSION, bounded(raw?.activityScheduleVersion, ACTIVITY_SCHEDULE_VERSION)),
      autoQuestVersion: Math.max(AUTO_QUEST_VERSION, bounded(raw?.autoQuestVersion, AUTO_QUEST_VERSION)),
      activityRewardRulesVersion: Math.max(ACTIVITY_REWARD_RULES_VERSION,
        bounded(raw?.activityRewardRulesVersion, ACTIVITY_REWARD_RULES_VERSION)),
      legacyTargetDate,
      migrationGraceDate: dateStart(raw?.migrationGraceDate) !== null && raw.migrationGraceDate <= date
        ? raw.migrationGraceDate : null,
      stageEvolutionAt: migrating ? null : timestamp(raw?.stageEvolutionAt),
      stageEvolutionFrom: migrating ? null : Number.isSafeInteger(raw?.stageEvolutionFrom)
        && raw.stageEvolutionFrom >= 1 && raw.stageEvolutionFrom < currentStage ? raw.stageEvolutionFrom : null,
      date,
      dropsToday: bounded(raw?.dropsToday, 0),
      targetDrops: legacyTargetDate ? raw.targetDrops : stageTarget(currentStage, stageGrowthDays),
      ...(chatRead ? { chatRead } : {}),
    };
  }

  function readMessages(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.filter(entry => entry && typeof entry.id === 'string' && userKey(entry.from)
      && userKey(entry.to) && typeof entry.text === 'string' && typeof entry.kind === 'string'
      && timestamp(entry.at) !== null)
      .map(({ id, from, to, kind, text, at, order, questId, questDate, questStatus }) => ({
        id, from, to, kind, text, at, order: Number.isSafeInteger(order) && order > 0 ? order : 0,
        ...(kind === 'quest_request' && QUESTS.get(questId)?.pair && dateStart(questDate) !== null
          && ['pending', 'confirmed', 'declined'].includes(questStatus) ? { questId, questDate, questStatus } : {}),
      }))
      .sort((a, b) => a.order - b.order || a.at - b.at || a.id.localeCompare(b.id))
      .slice(-MESSAGE_LIMIT);
  }

  function migrateActivityRewards(user, saved, plant, logs) {
    if (!saved || (Object.hasOwn(saved, 'activityRewardClaims') && Object.hasOwn(saved, 'activityRewardAmounts'))) return;
    const amounts = {};
    const categoryTotals = categories();
    const seen = new Set();
    for (const entry of logs) {
      if (entry.kind !== 'pomodoro' || userKey(entry.user) !== user.id) continue;
      const end = timestamp(entry.endTimestamp);
      const creditDate = dateStart(entry.creditDate) !== null ? entry.creditDate : end === null ? null : today(end);
      if (creditDate !== plant.date || (entry.id && seen.has(entry.id))) continue;
      if (entry.id) seen.add(entry.id);
      const rule = receiptRule(entry.activity);
      const amount = bounded(entry.awardedWater, bounded(entry.waterDrops, 0));
      if (!rule || !amount) continue;
      amounts[entry.activity] = (amounts[entry.activity] ?? 0) + amount;
      categoryTotals[rule.category] += amount;
    }
    for (const [activity, amount] of Object.entries(amounts)) {
      user.activityRewardAmounts[activity] = amount;
      user.activityRewardClaims[activity] = true;
    }
    for (const [category] of Object.entries(WATER_REWARDS)) {
      const paid = creditedOn(plant, user, category, plant.date);
      const choices = [...activityRules].filter(([activity, rule]) => rule.category === category
        && canSelectActivity(user.id, activity));
      if (paid > 0 && choices.length === 1) {
        amounts[choices[0][0]] = paid;
        categoryTotals[category] = paid;
      }
      if (categoryTotals[category] === paid) {
        // Replace the earlier category-wide migration flags with exact receipts.
        for (const [activity, rule] of activityRules) {
          if (rule.category !== category) continue;
          delete user.activityRewardClaims[activity];
          delete user.activityRewardAmounts[activity];
          if (amounts[activity] > 0) {
            user.activityRewardClaims[activity] = true;
            user.activityRewardAmounts[activity] = amounts[activity];
          }
        }
        continue;
      }
      plant.migrationGraceDate = plant.date;
      // Unknown historical recipients stay claimed to avoid paying the same work twice.
      if (paid > categoryTotals[category]) {
        for (const [activity, rule] of activityRules) {
          if (rule.category === category) user.activityRewardClaims[activity] = true;
        }
      }
    }
  }

  function normalize(raw, now, legacyLogs = [], recentLogs = null) {
    const plant = readPlant(raw?.plant, now);
    const legacyRewards = raw?.plant && !raw.plant.activityRewardRulesVersion;
    const users = Object.fromEntries(USERS.map(key => {
      const saved = raw?.users?.[key];
      // Version 8 saved active showers with a null reward target. Start the
      // new clock from today's portion of that session, never a settled day.
      const migrate = legacyRewards || saved?.currentActivity === 'home_showering';
      const user = readUser(key, saved, plant.date, migrate ? today(now) : null);
      // The first server transaction backfills short, unrewarded sessions
      // from older builds. A live study session is immediately authoritative.
      if (ruleFor(user.currentActivity)?.category === 'study') {
        user.lastStudyStartedAt = user.startTime;
      } else if (Object.hasOwn(saved ?? {}, 'lastStudyStartedAt')) {
        user.lastStudyStartedAt = timestamp(saved.lastStudyStartedAt);
      } else if (recentLogs) {
        user.lastStudyStartedAt = null;
        for (const row of recentLogs) {
          if (row.user !== key || row.kind !== 'activity' || ruleFor(row.activity)?.category !== 'study') continue;
          const start = timestamp(row.startTimestamp);
          if (start !== null && start <= now && start > (user.lastStudyStartedAt ?? -1)) user.lastStudyStartedAt = start;
        }
      }
      if (isRetiredOutdoor(saved?.currentActivity) || (key === 'ppa' && saved?.currentActivity === 'travel_thailand')) {
        // Project the same version onto the UI that settlement will commit.
        const end = Math.min(now, user.activitySchedule[0]?.startsAt ?? now);
        setActivity(user, IDLE, Math.max(user.lastActivityTimestamp ?? 0, end));
      }
      return [key, user];
    }));
    const recoverWater = raw?.plant && !Object.hasOwn(raw.plant, 'waterHistoryByDate');
    const recoverCategories = raw?.plant && !Object.hasOwn(raw.plant, 'rewardHistoryByDate');
    for (const entry of legacyLogs) {
      const key = userKey(entry.user);
      const start = timestamp(entry.startTimestamp);
      if (entry.kind !== 'pomodoro' || !key || start === null) continue;
      const end = timestamp(entry.endTimestamp) ?? timestamp(start + entry.durationMinutes * MINUTE);
      if (end === null) continue;
      const day = today(end);
      if (day > plant.date) continue;
      const amount = bounded(entry.waterDrops, legacyReward(entry.activity));
      if (recoverWater) {
        const record = plant.waterHistoryByDate[day] ??= { ppa: 0, tbv: 0 };
        record[key] += amount;
      }
      const category = entry.activity === 'home_eating' ? 'meal' : receiptRule(entry.activity)?.category;
      if (recoverCategories && category) {
        const record = plant.rewardHistoryByDate[day] ??= dayCategories();
        record[key][category] += amount;
      }
    }
    for (const key of USERS) {
      const recorded = plant.waterHistoryByDate[plant.date]?.[key] ?? 0;
      const user = users[key];
      user.waterDropsToday = Math.max(user.waterDropsToday, recorded);
      migrateActivityRewards(user, raw?.users?.[key], plant, legacyLogs);
      const previousMealReward = creditedOn(plant, user, 'meal', plant.date);
      if (previousMealReward > 0) {
        user.activityRewardClaims.home_eating = true;
        user.activityRewardAmounts.home_eating ||= previousMealReward;
      }
      if (user.activityRewardClaims[user.currentActivity]) user.nextRewardAt = null;
      const paidSleep = creditedOn(plant, user, 'sleep', plant.date);
      if (paidSleep > 0) {
        user.activityRewardClaims.home_sleeping = true;
        user.activityRewardAmounts.home_sleeping = paidSleep;
      }
      // Older clients could persist a pending reward spanning two dates.
      // Rebase just the reward clock, never the actual session or its history.
      if (user.explicitSession && user.rewardBlockStartedAt < dateStart(plant.date))
        beginRewardBlock(user, dateStart(plant.date));
    }
    return { users, plant, messages: readMessages(raw?.messages) };
  }

  function updateTarget(draft) {
    const { plant, users } = draft;
    plant.waterHistoryByDate[plant.date] = {
      ppa: users.ppa.waterDropsToday,
      tbv: users.tbv.waterDropsToday,
    };
    plant.dropsToday = USERS.reduce((sum, key) => sum + users[key].waterDropsToday, 0);
    if (plant.dropsToday >= plant.targetDrops) {
      plant.historyStatusByDate[plant.date] = 'success';
      plant.wilted = false;
    }
  }

  function evaluateClosedDay(plant) {
    if (plant.lastEvaluationDate && plant.date <= plant.lastEvaluationDate) return;
    plant.lastEvaluationDate = plant.date;
    if (plant.dropsToday >= plant.targetDrops) {
      plant.historyStatusByDate[plant.date] = 'success';
      plant.wilted = false;
      plant.consecutiveMissedDays = 0;
      plant.streakDays = Math.min(WATERED_DAYS_PER_STAGE, plant.streakDays + 1);
      if (plant.currentStage < STAGE_TARGETS.length) plant.stageGrowthDays = Math.min(STAGE_GROWTH_DAY_CAP, plant.stageGrowthDays + 1);
      if (plant.streakDays === WATERED_DAYS_PER_STAGE && plant.currentStage < STAGE_TARGETS.length) {
        plant.stageEvolutionFrom = plant.currentStage;
        plant.stageEvolutionAt = dateStart(nextDay(plant.date));
        plant.currentStage += 1;
        plant.stageGrowthDays = 0;
        plant.streakDays = 0;
        plant.shieldAvailable = false;
        plant.visualMilestone = 0;
      } else if (plant.streakDays === 7 && plant.streakDays > plant.visualMilestone) {
        plant.visualMilestone = plant.streakDays;
        plant.shieldAvailable = true;
      }
      return;
    }
    if (plant.migrationGraceDate === plant.date) {
      plant.historyStatusByDate[plant.date] = 'grace';
      return;
    }
    plant.historyStatusByDate[plant.date] = 'failed';
    if (plant.shieldAvailable) {
      plant.shieldAvailable = false;
      plant.lastShieldUseDate = plant.date;
    } else {
      const lost = Math.min(plant.streakDays, STREAK_LOSS_PER_MISSED_DAY);
      plant.streakDays -= lost;
      plant.stageGrowthDays = Math.max(0, plant.stageGrowthDays - lost);
    }
    plant.consecutiveMissedDays += 1;
    plant.wilted = true;
    if (plant.consecutiveMissedDays % MISSED_DAYS_PER_DROP === 0) {
      if (plant.currentStage > 1) {
        plant.currentStage -= 1;
        plant.stageGrowthDays = 0;
        plant.shieldAvailable = false;
        plant.visualMilestone = 0;
      }
      plant.streakDays = 0;
    }
  }

  function rollTo(draft, day, logs) {
    const { plant, users } = draft;
    while (plant.date < day) {
      const boundary = dateStart(nextDay(plant.date));
      for (const user of Object.values(users)) closeActivity(user, boundary, logs);
      updateTarget(draft);
      evaluateClosedDay(plant);
      plant.date = nextDay(plant.date);
      plant.legacyTargetDate = null;
      plant.targetDrops = stageTarget(plant.currentStage, plant.stageGrowthDays);
      for (const key of USERS) {
        users[key].waterDate = plant.date;
        users[key].waterDropsToday = 0;
        users[key].waterDropsAvailable = 0;
        users[key].rewardProgress = {};
        users[key].activityRewardClaims = {};
        users[key].activityRewardAmounts = {};
        const user = users[key];
        if (user.explicitSession) beginRewardBlock(user, boundary);
      }
      plant.dropsToday = 0;
    }
  }

  function logInterval(key, activity, start, end, durationMinutes, kind) {
    return {
      id: id(kind), user: key, activity, startTimestamp: start, endTimestamp: end,
      durationMinutes, date: today(start), kind,
    };
  }

  function creditedOn(plant, user, category, day) {
    return plant.rewardHistoryByDate[day]?.[user.id]?.[category] ?? 0;
  }

  function award(draft, user, rule, start, deadline, waterDrops, logs) {
    // A block ending at 00:00 used only the closing day's time.
    const creditDate = today(deadline - 1);
    if (creditDate < draft.plant.date) return false;
    rollTo(draft, creditDate, logs);
    const plant = draft.plant;
    const used = creditedOn(plant, user, rule.category, creditDate);
    const granted = rule.cap === null ? waterDrops : Math.min(waterDrops, rule.cap - used);
    if (granted <= 0) return false;
    const daily = plant.rewardHistoryByDate[creditDate] ??= dayCategories();
    daily[user.id][rule.category] = used + granted;
    user.activityRewardAmounts[user.currentActivity] = (user.activityRewardAmounts[user.currentActivity] ?? 0) + granted;
    if (plant.wateringVersion < MANUAL_WATERING_VERSION) {
      user.waterDropsToday += granted;
      updateTarget(draft);
    } else {
      user.waterDropsAvailable += granted;
    }
    user.creditedActivityStartTime = user.rewardBlockStartedAt ?? user.startTime;
    const end = Math.min(deadline, start + DAY_MS);
    const entry = logInterval(user.id, user.currentActivity, start, end, (end - start) / MINUTE, 'pomodoro');
    logs.push({ ...entry, rewardCategory: rule.category, waterDrops: granted, creditDate,
      pairedBonus: Boolean(rule.pairGroup && granted > rule.reward) });
    return true;
  }

  function partnerOf(user) {
    return user.id === 'ppa' ? 'tbv' : 'ppa';
  }

  function pairedInterval(user, other, now) {
    const group = ruleFor(user.currentActivity)?.pairGroup;
    if (!group || !user.explicitSession || !other.explicitSession
        || ruleFor(other.currentActivity)?.pairGroup !== group) return null;
    const from = Math.max(user.pairedFocusThrough, user.rewardBlockStartedAt ?? user.startTime, other.startTime);
    const to = Math.min(now, user.nextRewardAt ?? Infinity);
    return to > from ? { from, to } : null;
  }

  function pairedDuration(user, other, now) {
    const interval = pairedInterval(user, other, now);
    return user.pairedFocusMs + (interval ? interval.to - interval.from : 0);
  }

  function freezePairing(draft, until) {
    for (const key of USERS) {
      const user = draft.users[key];
      if (!user.explicitSession || !ruleFor(user.currentActivity)?.pairGroup || user.nextRewardAt === null) continue;
      const interval = pairedInterval(user, draft.users[partnerOf(user)], until);
      const through = Math.max(user.pairedFocusThrough, Math.min(until, user.nextRewardAt));
      const day = today(through);
      if (day !== today(user.pairedFocusThrough)) user.pairedFocusTodayMs = 0;
      if (interval) {
        user.pairedFocusMs += interval.to - interval.from;
        user.pairedFocusTodayMs += Math.max(0, interval.to - Math.max(interval.from, dateStart(day)));
      }
      user.pairedFocusThrough = through;
    }
  }

  function beginRewardBlock(user, instant) {
    const rule = ruleFor(user.currentActivity);
    user.rewardTargetMs = rule?.minutes ? rule.minutes * MINUTE : null;
    user.rewardBlockStartedAt = user.explicitSession ? instant : null;
    user.nextRewardAt = user.explicitSession && rule?.minutes && !user.activityRewardClaims[user.currentActivity]
      ? activityDeadline(user.currentActivity, instant, user.rewardTargetMs, user.rewardProgress, user.waterDate) : null;
    user.creditedActivityStartTime = null;
    user.oneTimeRewardHandled = false;
    user.pairedFocusMs = 0;
    user.pairedFocusThrough = user.explicitSession ? instant : null;
    user.pairedFocusTodayMs = 0;
  }

  function setActivity(user, activity, instant) {
    const explicitSession = activity !== IDLE;
    if (ruleFor(activity)?.category === 'study') user.lastStudyStartedAt = instant;
    Object.assign(user, {
      currentActivity: activity,
      startTime: explicitSession ? instant : null,
      idleStartedAt: explicitSession ? null : instant,
      historyLoggedThrough: instant,
      plannedEndTime: null,
      explicitSession,
      lastActivityTimestamp: instant,
      sessionVersion: user.sessionVersion + 1,
    });
    beginRewardBlock(user, instant);
  }

  function closeActivity(user, instant, logs) {
    const start = user.historyLoggedThrough ?? user.startTime ?? user.idleStartedAt ?? instant;
    const end = Math.min(instant, start + DAY_MS);
    if (end > start) {
      logs.push(logInterval(user.id, user.currentActivity, start, end,
        (end - start) / MINUTE, 'activity'));
      user.historyLoggedThrough = end;
    }
  }

  function nextHistoryAt(user) {
    const through = user.historyLoggedThrough ?? user.startTime ?? user.idleStartedAt;
    return through === null ? Infinity : dateStart(nextDay(today(through)));
  }

  function rememberInterrupted(user, end) {
    const rule = ruleFor(user.currentActivity);
    if (!rule?.minutes || user.activityRewardClaims[user.currentActivity]) return;
    const elapsed = end - Math.max(user.rewardBlockStartedAt ?? user.startTime, dateStart(user.waterDate));
    if (elapsed <= 0) return;
    const previous = user.rewardProgress[user.currentActivity];
    const elapsedMs = Math.min(carryLimit(rule), (previous?.elapsedMs ?? 0) + elapsed);
    user.rewardProgress[user.currentActivity] = {
      elapsedMs, pairedMs: Math.min(elapsedMs, (previous?.pairedMs ?? 0) + user.pairedFocusTodayMs),
    };
  }

  function carriedIntoDeadline(user) {
    if (user.rewardTargetMs === null || user.nextRewardAt === null) return null;
    const saved = user.rewardProgress[user.currentActivity];
    const elapsedMs = user.rewardBlockStartedAt + user.rewardTargetMs - user.nextRewardAt;
    if (!saved || elapsedMs <= 0) return null;
    // A reduced target may use only part of a carry earned before the rebalance.
    return { elapsedMs, pairedMs: Math.floor(saved.pairedMs * elapsedMs / saved.elapsedMs) };
  }

  function segmentCount(entry) {
    if (!entry || entry.endTimestamp <= entry.startTimestamp) return entry?.waterDrops && entry?.creditDate ? 1 : 0;
    let count = 0;
    let start = entry.startTimestamp;
    let hasCreditDate = false;
    while (start < entry.endTimestamp) {
      const dateStr = today(start);
      if (entry.creditDate === dateStr) hasCreditDate = true;
      start = Math.min(entry.endTimestamp, dateStart(nextDay(dateStr)));
      count++;
    }
    if (entry.waterDrops && entry.creditDate && !hasCreditDate) count++;
    return count;
  }

  function totalSegments(logs) {
    let total = 0;
    for (const entry of logs) total += segmentCount(entry);
    return total;
  }

  // Sleep milestones are derived, so existing sleepers also qualify without
  // reselecting the activity. Only the same sleep block can upgrade 5 to 10.
  function sleepMilestone(user) {
    if (user.currentActivity !== 'home_sleeping' || !user.explicitSession) return null;
    const paid = user.activityRewardAmounts.home_sleeping ?? 0;
    const start = user.rewardBlockStartedAt;
    if (user.activityRewardClaims.home_sleeping && user.creditedActivityStartTime !== start) return null;
    const tier = SLEEP_TIERS.find(item => item.reward > paid);
    if (!tier) return null;
    const carry = user.rewardProgress.home_sleeping?.elapsedMs ?? 0;
    const at = minutes => start + Math.max(1, minutes * MINUTE - carry);
    const prior = SLEEP_TIERS.find(item => item.reward === paid);
    return { at: at(tier.minutes), from: prior ? at(prior.minutes) : start, amount: tier.reward - paid };
  }

  const rewardDueAt = user => user.nextRewardAt ?? sleepMilestone(user)?.at ?? null;

  function settle(draft, now, logs, meta = null) {
    for (let count = 0; count < MAX_SETTLEMENT_EVENTS; count++) {
      if (count > 0 && totalSegments(logs) >= MAX_TRANSACTION_LOG_SEGMENTS) {
        updateTarget(draft);
        return true;
      }
      const boundary = dateStart(nextDay(draft.plant.date));
      const eventAt = Math.min(boundary, ...USERS.flatMap(key => {
        const user = draft.users[key];
        return [rewardDueAt(user) ?? Infinity, user.activitySchedule[0]?.startsAt ?? Infinity, nextHistoryAt(user)];
      }));
      if (eventAt > now) {
        updateTarget(draft);
        return false;
      }
      // At midnight both profiles may finish a reward and log a day each.
      // Reserve the full four-log transaction budget for that boundary.
      if (eventAt === boundary && logs.length) {
        updateTarget(draft);
        return true;
      }
      freezePairing(draft, eventAt);
      // A reward exactly at a scheduled switch belongs to the outgoing activity.
      for (const key of USERS) {
        const user = draft.users[key];
        const sleep = sleepMilestone(user);
        if (sleep?.at === eventAt) {
          if (!award(draft, user, WATER_REWARDS.sleep, sleep.from, eventAt, sleep.amount, logs))
            user.creditedActivityStartTime = null;
          user.activityRewardClaims.home_sleeping = true;
          continue;
        }
        if (user.nextRewardAt !== eventAt) continue;
        const rule = ruleFor(user.currentActivity);
        if (today(eventAt) >= draft.plant.date && rule && !user.activityRewardClaims[user.currentActivity]) {
          const carry = carriedIntoDeadline(user);
          const pairedMs = user.pairedFocusMs + (carry?.pairedMs ?? 0);
          const bonus = rule.pairGroup && pairedMs * 5 >= user.rewardTargetMs * 4;
          const amount = bonus ? Math.ceil(rule.reward * 1.2) : rule.reward;
          award(draft, user, rule, user.rewardBlockStartedAt, eventAt, amount, logs);
          user.activityRewardClaims[user.currentActivity] = true;
          delete user.rewardProgress[user.currentActivity];
        }
        user.nextRewardAt = null;
        user.oneTimeRewardHandled = true;
      }
      rollTo(draft, today(eventAt), logs);
      for (const user of Object.values(draft.users)) {
        if (nextHistoryAt(user) <= eventAt) closeActivity(user, eventAt, logs);
      }
      for (const key of USERS) {
        const user = draft.users[key];
        if (user.activitySchedule[0]?.startsAt !== eventAt) continue;
        const selected = user.activitySchedule.shift();
        user.scheduleVersion += 1;
        if (!user.activitySchedule.length) user.scheduleAnchorAt = null;
        transitionActivity(draft, user, selected.activity, eventAt, logs);
        if (meta?.singleSchedule) {
          // Commit one user's scheduled switch per transaction under that user's
          // actor so Firestore rules take the direct actor==role path instead of
          // hitting List.removeAll() on maps in validAutomation().
          meta.actor = key;
          updateTarget(draft);
          return true;
        }
      }
    }
    updateTarget(draft);
    return true;
  }

  function transitionActivity(draft, user, activity, instant, logs) {
    freezePairing(draft, instant);
    if (user.currentActivity === 'home_sleeping' && !user.activityRewardClaims.home_sleeping) {
      const saved = user.rewardProgress.home_sleeping?.elapsedMs ?? 0;
      const elapsedMs = saved + Math.max(0, instant - user.rewardBlockStartedAt);
      if (elapsedMs) user.rewardProgress.home_sleeping = { elapsedMs, pairedMs: 0 };
    }
    rememberInterrupted(user, instant);
    closeActivity(user, instant, logs);
    setActivity(user, activity, instant);
  }

  function apply(raw, now, operation, legacyLogs, guard, proof, recentLogs = []) {
    const draft = normalize(raw, now, legacyLogs, recentLogs);
    const logs = [];
    const day = today(now);
    const daysAhead = (dateStart(day) - dateStart(draft.plant.date)) / DAY_MS;
    if (daysAhead > MAX_CATCH_UP_DAYS) {
      throw Object.assign(new Error('Đồng hồ hoặc dữ liệu cách quá 366 ngày. Hãy kiểm tra ngày giờ trước khi đồng bộ.'), {
        code: 'clock-range',
      });
    }
    // Older clients can still save these IDs. Retire one profile per commit,
    // just like scheduled switches, so neither profile rewrites the other's queue.
    const retiring = USERS.filter(key => {
      const saved = raw?.users?.[key];
      return isRetiredOutdoor(saved?.currentActivity) || (key === 'ppa' && saved?.currentActivity === 'travel_thailand')
        || (Array.isArray(saved?.activitySchedule) && saved.activitySchedule.some(item => isRetiredOutdoor(item?.activity)));
    });
    if (retiring.length) {
      const [actor, deferred] = retiring;
      if (deferred) draft.users[deferred] = raw.users[deferred];
      const saved = raw.users[actor];
      const end = draft.users[actor].idleStartedAt;
      if (saved.explicitSession && end !== null && saved.currentActivity !== IDLE) {
        const from = Math.max(timestamp(saved.startTime) ?? end, timestamp(saved.historyLoggedThrough) ?? 0);
        if (from < end && end - from <= MAX_CATCH_UP_DAYS * DAY_MS) {
          // Limit each outdoor catch-up to two log segments, including midnight.
          const until = isRetiredOutdoor(saved.currentActivity) ? Math.min(end, from + DAY_MS) : end;
          logs.push(logInterval(actor, saved.currentActivity, from, until, (until - from) / MINUTE, 'activity'));
          if (until < end) draft.users[actor] = { ...saved, historyLoggedThrough: until };
        }
      }
      return { draft, logs, actor, result: false, pendingSettlement: true };
    }
    if (day < draft.plant.date) {
      return { draft, logs, result: false };
    }
    if (USERS.some(key => scheduleNeedsRecovery(raw?.users?.[key], draft.users[key].activitySchedule,
      draft.users[key].scheduleAnchorAt))) return { draft, logs, result: false, pendingSettlement: true };
    for (const user of Object.values(draft.users)) {
      if (user.currentActivity === IDLE) user.idleStartedAt ??= now;
      user.historyLoggedThrough ??= user.startTime ?? user.idleStartedAt;
    }
    const evaluatedNow = () => Math.max(now, ...USERS.map(key => draft.users[key].lastActivityTimestamp ?? 0));
    const settlement = { singleSchedule: true, actor: null };
    if (settle(draft, now, logs, settlement)) {
      return {
        draft, logs, result: false, pendingSettlement: true,
        ...(settlement.actor ? { actor: settlement.actor } : {}),
        evaluatedAt: evaluatedNow(),
      };
    }
    // Leave enough Firestore rule budget when an operation also writes logs or messages.
    if (operation && totalSegments(logs) >= MAX_TRANSACTION_LOG_SEGMENTS) {
      return { draft, logs, result: false, pendingSettlement: true, evaluatedAt: evaluatedNow() };
    }
    // Finish pending legacy sessions under their original watering policy before upgrading.
    draft.plant.wateringVersion = Math.max(draft.plant.wateringVersion, MANUAL_WATERING_VERSION);
    const result = guard && !guard(draft) ? false : operation ? operation(draft, logs, proof) : undefined;
    const evaluatedAt = evaluatedNow();
    return { draft, logs, result, evaluatedAt };
  }

  function requiresLegacyLogs(raw) {
    return Object.values(raw.users).some(user => Object.hasOwn(user, 'timerStatus'))
      || Object.values(raw.users).some(user => !Object.hasOwn(user, 'activityRewardAmounts')
        || !Object.hasOwn(user, 'activityRewardClaims'))
      || (raw.plant && !Object.hasOwn(raw.plant, 'rewardHistoryByDate'));
  }

  function enqueue(task) {
    const result = queue.then(task);
    queue = result.catch(() => {});
    return result;
  }

  function adopt(draft, nextRevision) {
    if (!Number.isSafeInteger(nextRevision) || nextRevision < 0 || nextRevision <= revision) return false;
    const changed = JSON.stringify(model) !== JSON.stringify(draft);
    model = draft;
    revision = nextRevision;
    return changed;
  }

  function write(now, operation, { actor = 'system', action = 'refresh', guard, noteQuest } = {}) {
    const accountGeneration = generation;
    return enqueue(async () => {
      if (accountGeneration !== generation) return false;
      const instant = time(now);
      let change;
      try {
        do {
          change = await PocketDB.mutate(
            (raw, legacyLogs, proof, recentLogs) => apply(raw, instant, operation, legacyLogs, guard, proof, recentLogs),
            requiresLegacyLogs,
            { actor, action, now: instant, ...(noteQuest ? { noteQuest } : {}) },
          );
        } while (change?.pendingSettlement && accountGeneration === generation);
        if (!change) throw new Error('No server confirmation for Pocket Space change');
        if (!Number.isSafeInteger(change.revision) || change.revision < 0) {
          throw new Error('Missing server revision for Pocket Space change');
        }
      } catch (error) {
        if (accountGeneration === generation) persisted = false;
        throw error;
      }
      if (accountGeneration !== generation) return false;
      persisted = true;
      const changed = adopt(change.draft, change.revision);
      return operation ? change.result : changed;
    });
  }

  // Older builds kept daily reward receipts even before they tracked starts.
  function missingRecentReward(value, now, days, categories) {
    const key = userKey(value);
    if (!key || !model?.plant) return false;
    const day = today(now);
    for (let i = 0; i < days; i++) {
      const entry = model.plant.rewardHistoryByDate?.[offsetDay(day, -i)]?.[key];
      if (categories.some(category => entry?.[category] > 0)) return false;
    }
    return true;
  }

  function snapshot() {
    const current = model || normalize(null, Date.now());
    return {
      users: Object.fromEntries(USERS.map(key => {
        const user = current.users[key];
        return [key, { ...user, activitySchedule: user.activitySchedule.map(item => ({ ...item })),
          activityRewardClaims: { ...user.activityRewardClaims }, activityRewardAmounts: { ...user.activityRewardAmounts },
          rewardProgress: Object.fromEntries(Object.entries(user.rewardProgress)
          .map(([activity, progress]) => [activity, { ...progress }])) }];
      })),
      plant: {
        ...current.plant,
        historyStatusByDate: { ...current.plant.historyStatusByDate },
        waterHistoryByDate: Object.fromEntries(Object.entries(current.plant.waterHistoryByDate)
          .map(([day, totals]) => [day, { ...totals }])),
        rewardHistoryByDate: Object.fromEntries(Object.entries(current.plant.rewardHistoryByDate)
          .map(([day, totals]) => [day, { ppa: { ...totals.ppa }, tbv: { ...totals.tbv } }])),
        dailyQuests: Object.fromEntries(Object.entries(current.plant.dailyQuests)
          .map(([day, claims]) => [day, { ...claims }])),
        ...(current.plant.chatRead ? { chatRead: { ...current.plant.chatRead } } : {}),
      },
      messages: current.messages.map(message => ({ ...message })),
    };
  }

  function historySnapshot(dateKey) {
    const start = dateStart(dateKey);
    if (start === null) return Promise.resolve({ logs: [], users: {} });
    const end = dateStart(nextDay(dateKey));
    const accountGeneration = generation;
    return enqueue(async () => {
      if (accountGeneration !== generation) throw new Error('Pocket Space account changed');
      const history = await PocketDB.historyDay(dateKey, start, end);
      if (accountGeneration !== generation) throw new Error('Pocket Space account changed');
      const logs = history.logs.filter(entry => (entry.creditDate === dateKey && entry.awardedWater > 0)
          || (timestamp(entry.startTimestamp) !== null
          && entry.startTimestamp < end
          && (entry.endTimestamp ?? entry.startTimestamp + entry.durationMinutes * MINUTE) > start))
        .sort((a, b) => a.startTimestamp - b.startTimestamp || a.id.localeCompare(b.id))
        .map(entry => ({ ...entry }));
      const users = Object.fromEntries(USERS.map(key => [
        key, readUser(key, history.users?.[key], dateKey),
      ]));
      return { logs, users };
    });
  }

  function activityRewardStatus(value, activity, now = Date.now()) {
    const key = userKey(value);
    const rule = ruleFor(activity);
    if (!key || !rule || !canSelectActivity(key, activity)) return { eligible: false, claimed: false, amount: 0, expected: 0 };
    const instant = time(now);
    const state = model ?? normalize(null, instant);
    const user = state.users[key];
    const day = today(instant);
    const claimed = user.waterDate === day && user.activityRewardClaims[activity] === true;
    const amount = user.waterDate === day ? user.activityRewardAmounts[activity] ?? 0 : 0;
    let expected = rule.reward;
    if (rule.tiers) {
      expected = user.waterDate === day ? sleepMilestone(user)?.amount ?? (claimed ? 0 : SLEEP_TIERS[0].reward)
        : SLEEP_TIERS[0].reward;
    } else if (rule.pairGroup && user.currentActivity === activity && user.nextRewardAt !== null) {
      const paired = pairedDuration(user, state.users[partnerOf(user)], instant) + (carriedIntoDeadline(user)?.pairedMs ?? 0);
      if (paired * 5 >= user.rewardTargetMs * 4) expected = Math.ceil(rule.reward * 1.2);
    }
    const remaining = rule.cap === null ? expected : Math.max(0, rule.cap - creditedOn(state.plant, user, rule.category, day));
    return { eligible: true, claimed, amount, expected: claimed && !rule.tiers ? 0 : Math.min(expected, remaining) };
  }

  return {
    open(now = Date.now()) { return write(now, undefined, { action: 'open' }); },
    refresh(now = Date.now()) { return write(now); },

    applyRemote(raw) {
      if (!raw || !Number.isSafeInteger(raw.revision) || raw.revision < 0 || raw.revision < revision) return false;
      persisted = true;
      return adopt(normalize(raw, Date.now()), raw.revision);
    },

    clearRemote() {
      generation += 1;
      queue = Promise.resolve();
      model = null;
      revision = -1;
      persisted = false;
    },

    waterPlant(value, now = Date.now()) {
      const key = userKey(value);
      if (!key) return Promise.resolve(false);
      const instant = time(now);
      const day = today(instant);
      return write(instant, draft => {
        const user = draft.users[key];
        const amount = user.waterDropsAvailable;
        if (draft.plant.date !== day || !amount) return false;
        user.waterDropsAvailable = 0;
        user.waterDropsToday += amount;
        user.lastWateredDate = day;
        updateTarget(draft);
        return amount;
      }, { actor: key, action: 'waterPlant' });
    },

    completeQuest(value, quest, now = Date.now()) {
      const key = userKey(value);
      const info = QUESTS.get(quest);
      if (!key || !info || info.pair || info.automatic) return Promise.resolve(false);
      const instant = time(now);
      const day = today(instant);
      return write(instant, draft => {
        if (draft.plant.date !== day) return false;
        const claims = draft.plant.dailyQuests[day] ??= {};
        const claim = quest + '_' + key;
        if (claims[claim]) return false;
        claims[claim] = true;
        draft.users[key].waterDropsAvailable += info.reward;
        return true;
      }, { actor: key, action: 'completeQuest', guard: () => true });
    },

    completeNotesQuest(value, date, now = Date.now()) {
      const key = userKey(value);
      const info = QUESTS.get('complete_5_notes');
      const instant = time(now);
      const day = date ?? today(instant);
      if (!key || !info?.automatic || day !== today(instant)) return Promise.resolve(false);
      return write(instant, (draft, logs, proof) => {
        if (draft.plant.date !== day || proof?.owner !== key || proof.date !== day
          || proof.archived !== false || !Number.isSafeInteger(proof.completedCount)
          || proof.completedCount < info.noteTarget) return false;
        const claims = draft.plant.dailyQuests[day] ??= {};
        const claim = info.id + '_' + key;
        if (claims[claim]) return false;
        claims[claim] = true;
        draft.users[key].waterDropsAvailable += info.reward;
        return true;
      }, { actor: key, action: 'completeNotesQuest', noteQuest: { owner: key, date: day } });
    },

    requestQuest(value, quest, now = Date.now()) {
      const key = userKey(value);
      const info = QUESTS.get(quest);
      if (!key || !info?.pair) return Promise.resolve(null);
      const instant = time(now);
      const day = today(instant);
      return write(instant, draft => {
        if (draft.plant.dailyQuests[day]?.[quest + '_pair']) return null;
        if (draft.messages.some(message => message.kind === 'quest_request' && message.questId === quest
            && message.questDate === day && message.questStatus === 'pending')) return null;
        const order = (draft.messages.at(-1)?.order ?? 0) + 1;
        const message = {
          id: id('quest'), from: key, to: partnerOf(draft.users[key]), kind: 'quest_request',
          text: info.title, at: instant, order, questId: quest, questDate: day, questStatus: 'pending',
        };
        draft.messages = readMessages([...draft.messages, message]);
        return { ...message };
      }, { actor: key, action: 'requestQuest', guard: () => true });
    },

    respondToQuest(value, requestId, accept, now = Date.now()) {
      const key = userKey(value);
      if (!key || typeof requestId !== 'string' || typeof accept !== 'boolean') return Promise.resolve(false);
      const instant = time(now);
      const day = today(instant);
      return write(instant, draft => {
        const message = draft.messages.find(item => item.id === requestId);
        if (!message || message.kind !== 'quest_request' || message.to !== key
            || message.questDate !== day || message.questStatus !== 'pending') return false;
        const info = QUESTS.get(message.questId);
        if (!info?.pair) return false;
        const claim = message.questId + '_pair';
        if (draft.plant.dailyQuests[day]?.[claim]) return false;
        message.questStatus = accept ? 'confirmed' : 'declined';
        if (accept) {
          const claims = draft.plant.dailyQuests[day] ??= {};
          claims[claim] = true;
          for (const user of USERS) draft.users[user].waterDropsAvailable += info.reward;
        }
        return true;
      }, { actor: key, action: 'respondToQuest', guard: () => true });
    },

    setMood(value, mood, now = Date.now()) {
      const key = userKey(value);
      if (!key || !MOOD_IDS.has(mood)) return Promise.resolve(false);
      // Capture before queueing. A retry may observe a newer choice on another
      // device, even if that person has since cleared the mood again.
      const expected = model?.users[key]?.moodVersion ?? 0;
      const previous = model?.users[key]?.mood ?? '';
      return write(now, draft => {
        const user = draft.users[key];
        if (user.mood === mood) return true;
        user.mood = mood;
        user.moodVersion = expected === Number.MAX_SAFE_INTEGER ? 1 : expected + 1;
        return true;
      }, {
        actor: key, action: 'setMood',
        guard: draft => draft.users[key].moodVersion === expected && draft.users[key].mood === previous,
      });
    },

    changeActivity(value, activity, now = Date.now(), expectedSessionVersion) {
      const key = userKey(value);
      if (!key || !canSelectActivity(key, activity)) return Promise.resolve(false);
      const instant = time(now);
      const expected = expectedSessionVersion ?? model?.users[key]?.sessionVersion;
      return write(instant, (draft, logs) => {
        const user = draft.users[key];
        const partnerTimestamp = draft.users[partnerOf(user)].lastActivityTimestamp ?? 0;
        const transitionTime = Math.max(instant, partnerTimestamp);
        if (transitionTime > instant) settle(draft, transitionTime, logs);
        if (user.currentActivity === activity) return false;
        transitionActivity(draft, user, activity, transitionTime, logs);
        return true;
      }, {
        actor: key,
        action: 'changeActivity',
        guard: draft => (expected === undefined || draft.users[key].sessionVersion === expected)
          && instant >= (draft.users[key].lastActivityTimestamp ?? 0),
      });
    },

    scheduleActivity(value, activity, startsAt, slot, anchorAt, now = Date.now(), expectedScheduleVersion) {
      const key = userKey(value);
      const instant = time(now);
      if (!key || !canSelectActivity(key, activity) || ![1, 2].includes(slot)
        || timestamp(anchorAt) === null || timestamp(startsAt) === null
        || startsAt !== anchorAt + slot * 60 * MINUTE || startsAt <= instant || anchorAt > instant + 120000) {
        return Promise.resolve(false);
      }
      const expected = expectedScheduleVersion ?? model?.users[key]?.scheduleVersion;
      return write(instant, draft => {
        const user = draft.users[key];
        if (user.activitySchedule.length && user.scheduleAnchorAt !== anchorAt) return false;
        const previous = user.activitySchedule.find(item => item.slot === slot);
        if (previous?.activity === activity && previous.startsAt === startsAt) return false;
        user.activitySchedule = [...user.activitySchedule.filter(item => item.slot !== slot), { slot, activity, startsAt }]
          .sort((a, b) => a.startsAt - b.startsAt);
        user.scheduleAnchorAt = anchorAt;
        user.scheduleVersion += 1;
        return true;
      }, { actor: key, action: 'scheduleActivity', guard: draft => expected === undefined
        || draft.users[key].scheduleVersion === expected });
    },

    cancelScheduledActivity(value, slot, now = Date.now(), expectedScheduleVersion) {
      const key = userKey(value);
      if (!key || ![1, 2].includes(slot)) return Promise.resolve(false);
      const expected = expectedScheduleVersion ?? model?.users[key]?.scheduleVersion;
      return write(now, draft => {
        const user = draft.users[key];
        if (!user.activitySchedule.some(item => item.slot === slot)) return false;
        user.activitySchedule = user.activitySchedule.filter(item => item.slot !== slot);
        if (!user.activitySchedule.length) user.scheduleAnchorAt = null;
        user.scheduleVersion += 1;
        return true;
      }, { actor: key, action: 'cancelScheduledActivity', guard: draft => expected === undefined
        || draft.users[key].scheduleVersion === expected });
    },

    send(from, to, kind, text, now = Date.now()) {
      const sender = userKey(from);
      const recipient = userKey(to);
      const body = typeof text === 'string' ? text.trim().slice(0, 500) : '';
      if (!sender || !recipient || sender === recipient || kind !== 'text' || !body) {
        return Promise.resolve(null);
      }
      const instant = time(now);
      return write(instant, draft => {
        const order = (draft.messages.at(-1)?.order ?? 0) + 1;
        const message = { id: id('message'), from: sender, to: recipient, kind, text: body, at: instant, order };
        draft.messages = readMessages([...draft.messages, message]);
        return { ...message };
      }, { actor: sender, action: 'send', guard: () => true });
    },

    setChatRead(reader, messageId = null, now = Date.now()) {
      const key = userKey(reader);
      if (!key) return Promise.resolve(false);
      const next = typeof messageId === 'string' && messageId.trim() ? messageId.trim() : null;
      return write(time(now), draft => {
        const prev = draft.plant.chatRead ?? { ppa: null, tbv: null };
        if (draft.plant.chatRead && (prev[key] ?? null) === next) return false;
        draft.plant.chatRead = { ppa: prev.ppa ?? null, tbv: prev.tbv ?? null, [key]: next };
        return true;
      }, { actor: key, action: 'chatRead', guard: () => true });
    },

    historySnapshot,
    history(dateKey) { return historySnapshot(dateKey).then(history => history.logs); },

    elapsedMs(value, now = Date.now()) {
      const user = model?.users[userKey(value)];
      return elapsedToday(user?.idleStartedAt ?? user?.startTime, time(now));
    },
    targetMs(value) {
      return model?.users[userKey(value)]?.rewardTargetMs ?? null;
    },
    activityRewardStatus,
    pairGroup(activity) { return ruleFor(activity)?.pairGroup ?? null; },

    rewardInfo(value, now = Date.now()) {
      const user = model?.users[userKey(value)];
      const rule = ruleFor(user?.currentActivity);
      const instant = time(now);
      const day = today(instant);
      const nextCreditAt = rule ? rewardDueAt(user) : null;
      const carry = rule?.tiers && user.waterDate === day ? user.rewardProgress.home_sleeping
        : nextCreditAt === null ? null : carriedIntoDeadline(user);
      const carriedMs = carry?.elapsedMs ?? 0;
      const target = rule?.tiers ? SLEEP_TARGET_MS : user?.rewardTargetMs ?? null;
      const claimedToday = user?.waterDate === day && user.activityRewardClaims[user.currentActivity] === true;
      const pairedMs = rule?.pairGroup
        ? pairedDuration(user, model.users[partnerOf(user)], instant) + (carry?.pairedMs ?? 0) : 0;
      const status = activityRewardStatus(value, user?.currentActivity, instant);
      return {
        category: rule?.category ?? null,
        minutes: user?.rewardTargetMs != null ? user.rewardTargetMs / MINUTE : null,
        reward: rule?.reward ?? null,
        cap: rule?.cap ?? null,
        creditedToday: rule ? creditedOn(model.plant, user, rule.category, day) : 0,
        claimedToday,
        awardedToday: status.amount,
        expectedReward: status.expected,
        eligibility: !status.eligible ? 'no_reward' : status.claimed && !status.expected ? 'claimed'
          : status.expected === 0 ? 'daily_cap' : 'eligible',
        progressMs: target === null ? 0 : claimedToday && !status.expected ? target
          : Math.min(target, carriedMs + elapsedToday(user.rewardBlockStartedAt, instant)),
        carriedMs,
        remainingMs: nextCreditAt === null ? null : Math.max(0, nextCreditAt - instant),
        nextCreditAt,
        pairedMs,
        pairedRatio: rule?.pairGroup ? Math.min(1, pairedMs / target) : 0,
        sleepTiers: rule?.tiers ? SLEEP_TIERS.map(tier => ({ ...tier })) : [],
      };
    },

    nextRefreshAt(now = Date.now()) {
      if (!model) return time(now);
      const midnight = dateStart(nextDay(model.plant.date));
      const milestones = USERS.flatMap(key => [rewardDueAt(model.users[key]),
        model.users[key].activitySchedule[0]?.startsAt ?? null, nextHistoryAt(model.users[key])]);
      return Math.min(midnight ?? Infinity, ...milestones.filter(value => value !== null));
    },
    today,
    needsExercise(value, now = Date.now()) {
      return missingRecentReward(value, now, 2, ['sport', 'walking']);
    },
    needsStudy(value, now = Date.now()) {
      const user = model?.users[userKey(value)];
      if (!user) return false;
      if (user.lastStudyStartedAt === undefined) return null; // Await the initial history check.
      if (ruleFor(user.currentActivity)?.category === 'study' && user.startTime <= now) return false;
      const start = user.lastStudyStartedAt;
      if (start !== null && start <= now && today(start) >= offsetDay(today(now), -2)) return false;
      return missingRecentReward(value, now, 3, ['study']);
    },
    get data() { return snapshot(); },
    get persisted() { return persisted; },
  };
})();
