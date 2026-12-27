export const ACTIVITY_GROUPS = [
  ["Tại nhà", [
    ["home_idle", "Nghỉ ngơi", "🌿"], ["home_sleeping", "Đi ngủ", "☾"], ["home_morning", "Vệ sinh", "✿"],
    ["home_showering", "Tắm rửa", "🚿"], ["home_laundry", "Giặt quần áo", "🧺"],
    ["home_desk_work", "Làm việc ở nhà", "▤"], ["home_studying", "Học bài", "📖"],
    ["home_welding", "Hàn xì chế tạo", "⚙", "tbv"],
    ["home_french_studying", "Học tiếng Pháp", "🇫🇷", "tbv"],
    ["home_cooking", "Nấu ăn", "♨"],
    ["home_eating", "Dùng bữa", "◈"], ["home_chores", "Dọn nhà", "✧"],
    ["home_bed_rot", "Thư giãn trên sofa", "▣"], ["home_gaming", "Chơi game", "✚"],
    ["home_nap", "Chợp mắt", "☽"],
    ["home_football", "Xem bóng đá", "⚽", "tbv"], ["home_play_with_cofi", "Chơi với Cofi", "🐾", "ppa"],
  ]],
  ["Chỗ làm", [
    ["work_locked_in", "Tập trung", "✦"], ["work_teaching", "Dạy học", "📚"], ["work_meeting", "Họp", "▥"],
    ["work_bored_staring", "Ngồi thẫn thờ", "·"], ["work_fake_working", "Lén xem điện thoại", "▣"],
    ["work_coffee_escape", "Nghỉ uống cà phê", "♨"], ["work_counting_down", "Đợi tan làm", "◷"],
  ]],
  ["Ngoài trời", [
    ["out_walking", "Đi bộ", "◇"], ["out_running", "Chạy bộ", "➜"],
    ["out_bench", "Nghỉ ở công viên", "🌿"],
    ["out_gym", "Tập tạ", "✚"], ["out_errand", "Ghé cửa hàng", "▦"],
    ["out_going_to_school", "Đi học", "🎒"],
  ]],
  ["Đi chơi & đi xa", [
    ["social_cafe", "Hẹn ở quán cà phê", "♨"], ["social_dining", "Ăn ngoài", "◈"],
    ["travel_driving_long", "Đi xe máy", "➜"], ["travel_hometown", "Về quê", "⌂"],
  ]],
];
const activities = ACTIVITY_GROUPS.flatMap(([, group]) => group);
export const ACTIVITY_IDS = new Set(activities.map(([id]) => id));
// Past timeline entries keep their original title.
const retiredOutdoor = new Map([["out_lake", "Ngắm hồ"], ["out_heading_home", "Về nhà lúc chạng vạng"]]);
export const isRetiredOutdoor = activity => retiredOutdoor.has(activity);
export const ACTIVITY_TITLES = new Map([...activities, ...retiredOutdoor, ["travel_thailand", "Đi chơi Thái Lan"]]);
const activityProfiles = new Map(activities.map(([id, , , profile]) => [id, profile]));

export function canSelectActivity(user, activity) {
  const exclusiveProfile = activityProfiles.get(activity);
  return ACTIVITY_IDS.has(activity) && (exclusiveProfile === undefined || exclusiveProfile === user);
}

export const DAILY_QUESTS = [
  { id: "eat_veggies", title: "Ăn rau xanh", icon: "🥗", reward: 1 },
  { id: "early_shower", title: "Tắm sớm", icon: "🫧", reward: 1 },
  { id: "drink_water", title: "Uống nước ấm", icon: "🍵", reward: 1 },
  { id: "clean_desk", title: "Dọn bàn sạch sẽ", icon: "✨", reward: 1 },
  { id: "fresh_air", title: "Ra ngoài hít thở", icon: "🌿", reward: 1, hint: "Ở ngoài trời ít nhất 5 phút." },
  { id: "complete_5_notes", title: "Hoàn thành 5 ghi chú", icon: "☑", reward: 2, automatic: true, noteTarget: 5,
    hint: "Tự nhận khi tích đủ 5 việc trong sổ hôm nay." },
  { id: "hug_5s", title: "Ôm nhau 5 giây", icon: "🤗", reward: 2, pair: true },
  { id: "tbv_kiss_ppa", title: "TBV thơm má PPA", icon: "💋", reward: 2, pair: true },
  { id: "ppa_kiss_tbv", title: "PPA thơm má TBV", icon: "💋", reward: 2, pair: true },
];

export const BALANCE_VERSION = 2;
export const STAGE_GROWTH_DAY_CAP = 9;
export const STAGE_PROGRESSION_DAYS = 10;
export const STAGE_DAILY_INCREASES = [1, 1, 1, 1, 1, 1, 1, 1, 0];
export const STAGE_MAINTENANCE_RATIO = 0.85;

export const WATER_REWARDS = {
  sleep: { category: "sleep", minutes: null, reward: null, cap: 10, wakeOnly: true,
    tiers: [{ minutes: 420, reward: 5 }, { minutes: 480, reward: 10 }] },
  study: { category: "study", minutes: 40, reward: 8, cap: 20, pairGroup: "study" },
  focus: { category: "focus", minutes: 50, reward: 6, cap: 24, pairGroup: "work" },
  sport: { category: "sport", minutes: 30, reward: 10, cap: 20, pairGroup: "sport" },
  chores: { category: "chores", minutes: 30, reward: 4, cap: 8, pairGroup: "chores" },
  care: { category: "care", minutes: 15, reward: 2, cap: 6, pairGroup: "care" },
  nutrition: { category: "nutrition", minutes: 15, reward: 2, cap: 2, pairGroup: "nutrition" },
  walking: { category: "walking", minutes: 25, reward: 4, cap: 4, pairGroup: "walking" },
  mobility: { category: "mobility", minutes: 20, reward: 2, cap: 4, pairGroup: "mobility" },
  connection: { category: "connection", minutes: 45, reward: 3, cap: 6, pairGroup: "connection" },
};
export const WATER_ACTIVITY_MINUTES = {
  out_running: 30, out_gym: 20, home_cooking: 20, home_chores: 30,
  home_morning: 10, home_nap: 20, travel_driving_long: 60, travel_hometown: 60,
};
export const WATER_ACTIVITY_CATEGORIES = {
  home_sleeping: "sleep", home_studying: "study", home_french_studying: "study",
  home_desk_work: "focus", work_locked_in: "focus", work_teaching: "focus", office_focus_typing: "focus",
  out_running: "sport", out_gym: "sport", home_cooking: "chores", home_chores: "chores", home_laundry: "chores",
  out_going_to_school: "study", work_meeting: "focus", home_welding: "focus",
  home_morning: "care", home_showering: "care", home_nap: "care", home_play_with_cofi: "care",
  home_eating: "nutrition", out_walking: "walking",
  out_errand: "mobility", travel_driving_long: "mobility",
  social_cafe: "connection", social_dining: "connection", travel_hometown: "connection",
};

export const DAILY_WATER_MAX_BY_PROFILE = Object.fromEntries(["ppa", "tbv"].map(profile => {
  const activityMaximum = Object.entries(WATER_REWARDS).reduce((sum, [category, rule]) => {
    const eligibleCount = Object.entries(WATER_ACTIVITY_CATEGORIES)
      .filter(([activity, group]) => group === category && canSelectActivity(profile, activity)).length;
    const award = rule.pairGroup ? Math.ceil(rule.reward * 1.2) : rule.reward;
    return sum + Math.min(rule.cap, rule.wakeOnly ? rule.cap : eligibleCount * award);
  }, 0);
  return [profile, activityMaximum + DAILY_QUESTS.reduce((sum, quest) => sum + quest.reward, 0)];
}));
export const DAILY_WATER_MAX_PER_PROFILE = Math.max(...Object.values(DAILY_WATER_MAX_BY_PROFILE));
export const DAILY_WATER_MAX = Object.values(DAILY_WATER_MAX_BY_PROFILE).reduce((sum, maximum) => sum + maximum, 0);
export const STAGE_TARGETS = [62, 72, 82, 92, 102, 112, 122, 132, Math.ceil(DAILY_WATER_MAX * STAGE_MAINTENANCE_RATIO)];

export function stageTarget(stage, growthDays) {
  const index = stage - 1;
  return STAGE_TARGETS[index] + STAGE_DAILY_INCREASES[index] * growthDays;
}
