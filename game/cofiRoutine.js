import { scorching, snowing } from './weather.js';

// Only the home scene has a cat. A desk at school or a picnic in the
// park must not attract her to the desk or kitchen back home.
const atHome = player => player && (!player.zone || player.zone === 'home');

function companion(player) {
  if (!atHome(player)) return null;
  switch (player.spot) {
    case 'kitchen': return player.action === 'clean' ? null : 'kitchen';
    case 'dining': return 'kitchen';
    case 'books': return 'study';
    case 'desk':
    case 'workshop': return 'work';
    case 'sofa': return player.action === 'relax' ? null : 'company';
    case 'bed': return 'sleep';
    default: return null;
  }
}

function quietPlace(weather) {
  // weatherAt already supplies Hanoi civil time, including when offline.
  const hour = Number(weather.local?.slice(11, 13));
  if (snowing(weather)) return 'warm';
  if (weather.storm || weather.rain > 0) return 'shelter';
  if (scorching(weather) || weather.hot) return 'cool';
  if (hour >= 22 || hour < 6) return 'night';
  if (!weather.night && hour < 11 && weather.cloud < 55 && weather.temp != null) return 'sun';
  return null;
}

export function cofiRoutine(players, weather = {}, turn = 0) {
  const a = players.ppa, b = players.tbv;
  const ppaPlays = atHome(a) && a.action === 'cofi';
  const tbvPlays = atHome(b) && b.action === 'cofi';
  if (ppaPlays && tbvPlays) return 'jealous';
  if (ppaPlays || tbvPlays) return 'play';
  if ((atHome(a) && a.action === 'clean') || (atHome(b) && b.action === 'clean')) return 'avoid';
  const left = companion(a), right = companion(b);
  if (left === 'sleep' && right === 'sleep') return 'bedside';
  if (left && right && left !== right) {
    // Visit both people. Start with the one who just began a new activity.
    const rightFirst = (b.start ?? 0) > (a.start ?? 0);
    return rightFirst === (turn % 2 === 0) ? right : left;
  }
  // On longer sessions, take an occasional break to explore or find
  // shelter. Do not wake up when the only person at home is asleep.
  const activity = left || right;
  if (activity === 'sleep' || (activity && turn % 3 !== 2)) return activity;
  const quiet = quietPlace(weather);
  if (atHome(a) && atHome(b) && a.spot === 'sofa' && b.spot === 'sofa' &&
      a.action === 'relax' && b.action === 'relax') {
    return quiet === 'sun' || quiet === 'cool' ? quiet : 'basket';
  }
  if (quiet) return quiet;
  if (turn % 3 !== 2 && ((atHome(a) && a.spot === 'sofa') || (atHome(b) && b.spot === 'sofa'))) return 'company';
  return 'roam';
}

// Index into the collision-tested path for each floor plan. A missing
// perch is safe: the cat can always rest on the rug at the same waypoint.
export function cofiPlaces(portrait) {
  const front = portrait ? Math.PI / 2 : 0;
  const bed = { index: 14, yaw: front, perch: 'bed', curled: true };
  return {
    kitchen: { index: portrait ? 6 : 0, yaw: portrait ? 3 : 2.9, alert: true },
    work: portrait ? { index: 0, yaw: front, perch: 'cabinet' } : { index: 3, yaw: 1.85 },
    study: portrait ? { index: 11, yaw: -.83, nook: { wp: 11, pos: [-4.03, 1.1] } } : { index: 10, yaw: -1.3 },
    company: { index: portrait ? 10 : 4, yaw: front, perch: 'sofa' },
    sleep: bed, warm: bed, night: bed,
    bedside: { index: 14, yaw: front, perch: 'foot', curled: true },
    shelter: { index: portrait ? 10 : 4, yaw: front, perch: 'sofa', curled: true },
    cool: { index: portrait ? 9 : 8, yaw: front + .12 },
    sun: { index: 14, yaw: front - .32, perch: 'bed' },
    entrance: { index: 11, yaw: front },
  };
}

// Stop outside the bathroom and the workshop. These are viewing points,
// not shortcuts through a partition or onto an occupied chair.
export function deliveryPlace(player, sharingBed = false) {
  if (!atHome(player)) return null;
  if (player.spot === 'sofa') return 'company';
  if (player.spot === 'bed') return sharingBed ? 'bedside' : 'sleep';
  return companion(player) || 'entrance';
}
