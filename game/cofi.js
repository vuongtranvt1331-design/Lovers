import * as T from 'three';
import { part as batch } from './characters.js';
import { cofiHead, coatBody, bell as makeBell, fur, white as cream } from './cofiModel.js';
import { cofiLetter } from './cofiLetter.js';
import { cofiRoutine, cofiPlaces, deliveryPlace } from './cofiRoutine.js';

// Ordered waypoints through open doorways and around the coffee table.
// Stop only in places with enough space to turn and stretch out.
const landscapeRoute = [
  [2.65, -.57], [2.59, .5], [2.49, 1.25], [2, 1.8],
  [1.43, 2.35], [1.18, 3.4], [.56, 3.67], [-1.8, 3.67],
  [-2.64, 3.32], [-2.87, 2.05], [-3.55, 1.54], [-4.04, .22],
  [-4.04, -1.32], [-5.57, -1.32], [-6.85, -1.32],
];
const portraitRoute = [
  // The rotated computers leave a clear aisle between the TV and the studio.
  [2.45, 1.902], [2.45, 1.571], [2.45, 1.194], [2.45, .841],
  [2.42, .566], [2.31, .289], [2.34, -.52], [2.04, -.15],
  [1.28, -.02], [.12, .045], [-1.15, .047], [-3.94, -.013],
  [-4.04, -1.32], [-4.12, -2.72], [-4.41, -3.91],
];
const stops = [0, 2, 4, 9, 10, 14];
const sofa = 4;
const spawnPoints = [2, sofa, 9, 10];
const FLOOR_Y = .042;
const JUMP_DURATION = .55;
const JUMP_ARC = .42;
const PERCH_SPEED = .65;
const FLOOR_SPEED = 1.06;
const EVADE_SPEED = 1.45;
const URGENT_EVADE_SPEED = 1.85;
const MIN_CLEANER_CLEARANCE = .85;
const VISIT_SECONDS = 32;

// A curled silhouette in the basket. The two batches move independently
// so Cofi can breathe and lift her head without sliding her paws.
function curledCat(parent) {
  const body = batch(parent, brush => {
    const {ball,line}=brush;
    coatBody(brush,-.117,.144,-.04,.374,.221,.288,1.45);
    ball(cream,.012,.092,.064,.247,.133,.211);
    for (const x of [.095,.259]) ball(cream,x,.056,.225,.09,.062,.093);
    line(fur,.087,[[-.297,.182,-.088],[-.39,.109,.109],[-.25,.101,.204],[-.039,.091,.245]]);
    ball(fur,-.038,.092,.244,.094,.084,.076);
  });
  body.name = 'Cofi nap';
  const {head:face}=cofiHead(body,batch,'nap');
  face.name = 'Cofi nuzzle';
  face.position.set(.217,.22,.097);
  body.visible = false;
  return (active, t, affection) => {
    body.visible = active;
    if (!active) return;
    body.scale.y = 1 + Math.sin(t*2.61)*.037;
    face.position.y = .22 + .123*affection;
    face.rotation.set(-.39-.34*affection,.058+.217*affection,.085+.19*affection);
  };
}

function isAtSpot(player, spotId) {
  return Boolean(player && player.spot === spotId && (!player.zone || player.zone === 'home'));
}

function minCleanerDist(x, z, cleaners) {
  let best = Infinity;
  for (let i = 0; i < cleaners.length; i++) {
    const d = Math.hypot(x - cleaners[i].x, z - cleaners[i].z);
    if (d < best) best = d;
  }
  return best;
}

export function createCofi(portrait = false, perches = null) {
  const route = portrait ? portraitRoute : landscapeRoute;
  const places = cofiPlaces(portrait);
  const sofaEntry = portrait ? 10 : sofa;
  // Verified open-floor side pockets (>= 1.02u from all cleaner paths) for dead-end / 2-cleaner pinch escapes.
  const alcoves = portrait
    ? []
    : [
        { wp: 0, pos: [1.35, -.83] },
        { wp: 7, pos: [-2.75, 4.32] },
      ];
  const perchKeys = ['bed', 'sofa'].filter(key => perches?.[key]);

  const cofi = new T.Group();
  cofi.name = 'Cofi';
  const branch = (parent, x, y, z) => {
    const g = new T.Group();
    parent.add(g);
    g.position.set(x, y, z);
    return g;
  };
  const walker = branch(cofi,0,0,0);
  const showBasketCat = curledCat(cofi);
  const shade = new T.Mesh(new T.CircleGeometry(1, 20),
    new T.MeshBasicMaterial({ color: 0x3e2734, transparent: true, opacity: .23, depthWrite: false }));
  shade.rotation.x = -Math.PI / 2;
  shade.scale.set(.33, .51, 1);
  walker.add(shade);
  const chest = branch(walker, 0, .34, -.055);
  batch(chest, brush => {
    coatBody(brush,0,0,0,.27,.243,.388);
    brush.ball(cream,0,-.019,.204,.218,.218,.244);
    brush.ball(0x7eafb5,0,-.017,.239,.227,.061,.224);
  });
  const bell = batch(chest,brush=>makeBell(brush,0,0,0,1.47));
  bell.position.set(0,-.067,.462);
  const {head,eyes,lids,ears,whiskers} = cofiHead(chest,batch,'walk');
  head.position.set(0,.219,.302);
  const letter = cofiLetter(head, batch);
  const paws = [];
  for (const s of [-1,1]) {
    for (const f of [-1,1]) {
      const paw = batch(walker,({ball})=>{
        ball(cream,0,.168,0,.09,.158,.105);
        ball(cream,0,.065,.024,.094,.073,.119);
      });
      paw.position.set(s*.128,0,f*.215-.05);
      paws.push({paw,f,phase:s*f});
    }
  }
  const tail = batch(chest,({ball,line})=>{
    line(fur,.079,[[0,0,0],[0,.093,-.142],[0,.286,-.19],
      [.041,.458,-.172],[.107,.544,-.144],[.208,.551,-.119]]);
    ball(fur,.208,.551,-.119,.079,.079,.079);
  });
  tail.position.set(0,.017,-.303);
  const frown = batch(head, ({line}) => {
    for (const s of [-1,1]) line(0xf6dabc,.012,[[s*.052,.036,.193],[s*.135,.079,.15]]);
  });
  const huff = batch(cofi, ({line}) => {
    for (const s of [-1,1]) for (const d of [-1,1]) {
      const arc = [[s*.034,d*.145,0],[s*.053,d*.068,0],[s*.145,d*.034,0]];
      line(cream,.038,arc);
      line(0xf34037,.024,arc.map(([x,y])=>[x,y,.029]));
    }
  });
  huff.name = 'Cofi huff';
  huff.visible = frown.visible = false;
  function sitBesideCouple(t, purr) {
    const flick = Math.sin(t*7);
    const glance = Math.sin(t*1.8);
    chest.position.y = .36 + .011 * flick;
    chest.rotation.x = -.43;
    head.position.set(0,.25,.28);
    head.rotation.set(-.24 - .24*purr,-.32 + .22*glance,.08*glance);
    bell.position.x = 0;
    for (const whisker of whiskers) whisker.rotation.y = 0;
    ears[0].rotation.z = .82 + .06*flick;
    ears[1].rotation.z = -.82 + .06*flick;
    eyes.scale.y = .68;
    frown.visible = eyes.visible = purr < .5;
    lids.visible = !eyes.visible;
    tail.position.z = -.31;
    tail.rotation.set(0,.28*flick,-1.63 + .17*flick);
    for (const {paw,f} of paws) {
      paw.position.setY(0).setZ(f > 0 ? .15 : -.2);
      paw.scale.y = f > 0 ? 1.38 : .78;
    }
    huff.position.set(.21,1.16 + .025*glance,.06);
    huff.rotation.set(-.72,.24,.12*flick);
    huff.scale.setScalar(1+.12*Math.sin(t*5));
  }
  cofi.traverse(node => { node.userData.dynamic = true; });

  let mode = 'floor'; // 'floor' | 'jumpUp' | 'perch' | 'jumpDown'
  let at = spawnPoints[Math.floor(Math.random() * spawnPoints.length)];
  let movingTo = at;
  let destination = at;
  let pause = 3.2;
  let lying = false;
  let initialized = false;
  let last = 0, phase = 0, down = 0, yaw = -.25;
  let activePerch = null;
  let perchIdx = 0;
  let perchTarget = 0;
  let perchWalksLeft = 0;
  let perchCooldown = 0;
  let activeAlcove = null;
  let jump = null;
  let affection = 0;
  let routine, goal, stay = 0, visit = 0, previousA, previousB;
  let recipient, mailUntil = 0;
  // A short local reaction to a new chat event, never a replay of saved mail.
  cofi.userData.deliver = id => {
    recipient = id;
    mailUntil = last + 23;
  };
  cofi.userData.pet = () => {
    affection = 1.8;
    if (mode === 'floor' && at === destination && movingTo === at) pause = Math.max(2, pause);
  };

  cofi.position.set(route[at][0], FLOOR_Y, route[at][1]);
  cofi.rotation.y = yaw;
  head.rotation.x = -.46;

  function freePerchIndices(key, players) {
    const perch = perches?.[key];
    if (!perch?.points?.length) return [];
    if (key === 'foot' || key === 'cabinet') return goal?.perch === key ? [0] : [];
    const ppaHere = isAtSpot(players?.ppa, key);
    const tbvHere = isAtSpot(players?.tbv, key);
    if (ppaHere && tbvHere) return [];
    if (ppaHere) return [perch.points.length - 1];
    if (tbvHere) return [0];
    return perch.points.map((_, i) => i);
  }

  function nearbyFreePerch(players, maxWpDist = 1) {
    const p = cofi.position;
    let bestKey = null;
    let bestScore = Infinity;
    for (const key of perchKeys) {
      const perch = perches[key];
      const wpDist = Math.min(Math.abs(at - perch.entryIdx), Math.abs(movingTo - perch.entryIdx));
      if (wpDist > maxWpDist) continue;
      const free = freePerchIndices(key, players);
      if (!free.length) continue;
      const d = Math.hypot(p.x - route[perch.entryIdx][0], p.z - route[perch.entryIdx][1]);
      if (d < bestScore) {
        bestScore = d;
        bestKey = key;
      }
    }
    return bestKey;
  }

  function nearbyAlcove(maxDist = 1.9) {
    const p = cofi.position;
    let best = null;
    let bestD = maxDist;
    for (const item of alcoves) {
      const d = Math.hypot(p.x - item.pos[0], p.z - item.pos[1]);
      if (d < bestD) {
        bestD = d;
        best = item;
      }
    }
    return best;
  }

  function startJumpUp(key, players) {
    const perch = perches[key];
    const free = freePerchIndices(key, players);
    if (!free.length) return false;
    const p = cofi.position;
    let chosen = free[0];
    let bestD = Infinity;
    for (const idx of free) {
      const pt = perch.points[idx];
      const d = Math.hypot(pt.x - p.x, pt.z - p.z);
      if (d < bestD) {
        bestD = d;
        chosen = idx;
      }
    }
    const target = perch.points[chosen];
    mode = 'jumpUp';
    activePerch = key;
    perchIdx = chosen;
    perchTarget = chosen;
    lying = false;
    activeAlcove = null;
    jump = {
      t: 0,
      dur: JUMP_DURATION,
      fromX: p.x,
      fromY: p.y,
      fromZ: p.z,
      toX: target.x,
      toY: perch.y,
      toZ: target.z,
      yaw: Math.atan2(target.x - p.x, target.z - p.z),
    };
    return true;
  }

  function pickSafeLandingIdx(entryIdx, cleaners) {
    if (!cleaners.length || minCleanerDist(route[entryIdx][0], route[entryIdx][1], cleaners) >= 1.35) {
      return entryIdx;
    }
    let bestIdx = entryIdx;
    let bestDist = minCleanerDist(route[entryIdx][0], route[entryIdx][1], cleaners);
    for (let offset = 1; offset < route.length; offset++) {
      for (const cand of [entryIdx - offset, entryIdx + offset]) {
        if (cand < 0 || cand >= route.length) continue;
        const d = minCleanerDist(route[cand][0], route[cand][1], cleaners);
        if (d >= 1.45) return cand;
        if (d > bestDist) {
          bestDist = d;
          bestIdx = cand;
        }
      }
    }
    return bestIdx;
  }

  function startJumpDown(cleaners) {
    const perch = perches[activePerch];
    const landIdx = pickSafeLandingIdx(perch.entryIdx, cleaners);
    const [lx, lz] = route[landIdx];
    const p = cofi.position;
    mode = 'jumpDown';
    lying = false;
    at = landIdx;
    movingTo = landIdx;
    destination = landIdx;
    jump = {
      t: 0,
      dur: JUMP_DURATION,
      fromX: p.x,
      fromY: p.y,
      fromZ: p.z,
      toX: lx,
      toY: FLOOR_Y,
      toZ: lz,
      yaw: Math.atan2(lx - p.x, lz - p.z),
    };
  }

  function advanceJump(dt, players, cleaners) {
    const p = cofi.position;
    jump.t += dt;
    const u = Math.min(1, jump.t / jump.dur);
    const arcSin = Math.sin(Math.PI * u);
    p.x = T.MathUtils.lerp(jump.fromX, jump.toX, u);
    p.z = T.MathUtils.lerp(jump.fromZ, jump.toZ, u);
    p.y = T.MathUtils.lerp(jump.fromY, jump.toY, u) + JUMP_ARC * arcSin;
    const angle = Math.atan2(Math.sin(jump.yaw - yaw), Math.cos(jump.yaw - yaw));
    yaw += T.MathUtils.clamp(angle, -dt * 12, dt * 12);
    down = T.MathUtils.damp(down, 0, 14, dt);
    shade.material.opacity = .23 * (1 - .55 * arcSin);

    if (u >= 1) {
      p.set(jump.toX, jump.toY, jump.toZ);
      shade.material.opacity = .23;
      if (mode === 'jumpUp') {
        const free = freePerchIndices(activePerch, players);
        if (!free.includes(perchIdx)) {
          // Spot became occupied mid-leap: bounce straight back down cleanly.
          startJumpDown(cleaners);
          return arcSin;
        }
        mode = 'perch';
        perchWalksLeft = 1 + Math.floor(Math.random() * 2);
        if (free.length > 1 && Math.random() < .5) {
          lying = false;
          pause = .8 + Math.random() * 1.1;
        } else {
          lying = true;
          pause = 6 + Math.random() * 5;
        }
      } else {
        mode = 'floor';
        activePerch = null;
        lying = false;
        pause = 1.2 + Math.random() * 1.8;
        perchCooldown = 8;
      }
      jump = null;
    }
    return arcSin;
  }

  function chooseFloorDestination(cleaners) {
    let choices = stops.filter(i => i !== at);
    if (cleaners.length) {
      const safe = choices.filter(i => {
        if (!portrait && i === 0) return false;
        return minCleanerDist(route[i][0], route[i][1], cleaners) >= 1.65;
      });
      if (safe.length) choices = safe;
    }
    return choices[Math.floor(Math.random() * choices.length)];
  }

  function face(direction, dt) {
    const angle = direction - yaw;
    yaw += T.MathUtils.clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -dt * 5, dt * 5);
  }

  function stepToward(tx, tz, speed, dt, turnRate, minCos, maxDown, cleaners, allowCloser = false) {
    const p = cofi.position;
    const dx = tx - p.x;
    const dz = tz - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-4) return { arrived: true, stride: 0, targetYaw: yaw };
    const targetYaw = Math.atan2(dx, dz);
    const angle = Math.atan2(Math.sin(targetYaw - yaw), Math.cos(targetYaw - yaw));
    yaw += T.MathUtils.clamp(angle, -dt * turnRate, dt * turnRate);
    if (down >= maxDown || Math.cos(yaw - targetYaw) <= minCos) {
      return { arrived: false, stride: 0, targetYaw };
    }
    const step = Math.min(dist, dt * speed);
    const nx = step >= dist ? tx : p.x + dx * step / dist;
    const nz = step >= dist ? tz : p.z + dz * step / dist;
    if (cleaners.length && !allowCloser) {
      const curD = minCleanerDist(p.x, p.z, cleaners);
      const nextD = minCleanerDist(nx, nz, cleaners);
      if (nextD < MIN_CLEANER_CLEARANCE && nextD < curD) {
        return { arrived: false, stride: 0, targetYaw, blocked: true };
      }
    }
    p.x = nx;
    p.z = nz;
    phase += step * 10.6;
    return { arrived: step >= dist, stride: 1, targetYaw };
  }

  function update(t, players, cleaners = [], weather = {}) {
    const dt = initialized ? T.MathUtils.clamp(t - last, 0, .1) : .016;
    last = t;
    // Reset the visiting order on real activity changes, not room snapshots.
    const a = players.ppa?.id ?? players.ppa?.action;
    const b = players.tbv?.id ?? players.tbv?.action;
    if (previousA !== a || previousB !== b) {
      previousA = a;
      previousB = b;
      visit = t;
    }
    const base = cofiRoutine(players, weather, Math.floor((t - visit) / VISIT_SECONDS));
    const carrying = recipient && t < mailUntil && base !== 'play' && base !== 'jealous' && !cleaners.length
      ? deliveryPlace(players[recipient], base === 'bedside') : null;
    if (!carrying) recipient = null;
    const next = carrying || base;
    const change = next !== routine || letter.visible !== Boolean(carrying);
    if (change) {
      routine = next;
      const target = places[next];
      // Night, cold and a sleeping owner can all point to the very same bed.
      if (!goal || goal !== target || carrying || letter.visible) stay = 0;
      goal = target;
      letter.visible = Boolean(carrying);
      cofi.userData.routine = carrying ? 'letter' : routine;
      if (mode === 'floor') {
        pause = .24;
        lying = false;
        destination = goal?.index ?? movingTo;
      }
    }
    const basket = perches?.sofa?.catBed;
    const nap = !!basket && routine === 'basket';
    affection = Math.max(0, affection - dt);
    const purr = Math.sin(Math.PI * affection / 1.8);
    showBasketCat(nap, t, purr);
    walker.visible = !nap;
    const jealous = routine === 'jealous' && !!perches?.sofa?.rightSeat;
    huff.visible = jealous;
    if (jealous) sitBesideCouple(t, purr);
    else {
      frown.visible = false;
      chest.rotation.x = 0;
    }
    if (nap || jealous) {
      cofi.visible = true;
      cofi.position.copy(jealous ? perches.sofa.rightSeat : basket);
      cofi.rotation.y = perches.sofa.yaw - (jealous ? .29 : 0);
      mode = 'basket';
      initialized = true;
      return;
    }
    if (routine === 'play') {
      cofi.visible = false;
      initialized = true;
      return;
    }
    if (!initialized) {
      initialized = true;
      // Start a short walk away on first entry. Later changes always use the
      // doorways, including changes that arrive while Cofi is in mid-air.
      if (goal && !cleaners.length) {
        at = movingTo = goal.index + (goal.index < 7 ? 2 : -2);
        cofi.position.set(route[at][0], FLOOR_Y, route[at][1]);
      }
      // If a cleaner is already standing right on the initial random floor spawn, start at a clear stop.
      if (cleaners.length && minCleanerDist(cofi.position.x, cofi.position.z, cleaners) < 1.5) {
        const safeIdx = pickSafeLandingIdx(at, cleaners);
        at = movingTo = destination = safeIdx;
        cofi.position.set(route[safeIdx][0], FLOOR_Y, route[safeIdx][1]);
      }
    }
    if (!cofi.visible || mode === 'basket') {
      cofi.visible = true;
      mode = 'floor';
      activePerch = null;
      jump = null;
      activeAlcove = null;
      perchCooldown = 0;
      const respawnIdx = pickSafeLandingIdx(sofaEntry, cleaners);
      at = movingTo = destination = respawnIdx;
      cofi.position.set(route[respawnIdx][0], FLOOR_Y, route[respawnIdx][1]);
      yaw = -.25;
      down = 0;
      pause = 2.6;
      lying = false;
      shade.material.opacity = .23;
    }

    if (perchCooldown > 0) perchCooldown = Math.max(0, perchCooldown - dt);

    const p = cofi.position;
    let stride = 0;
    let jumpArcSin = 0;
    let evading = false;
    let inAisle = false;
    const restingYaw = carrying ? (portrait ? Math.PI / 2 : 0) : goal?.yaw;
    let settling = false;

    if (mode === 'jumpUp' || mode === 'jumpDown') {
      jumpArcSin = advanceJump(dt, players, cleaners);
    } else if (mode === 'perch') {
      const perch = perches[activePerch];
      p.y = perch.y;
      shade.material.opacity = .23;
      const free = freePerchIndices(activePerch, players);
      const crowded = !free.length || perch.points.some((pt, idx) =>
        !free.includes(idx) && Math.hypot(p.x - pt.x, p.z - pt.z) < .78
      );
      if (crowded || (goal && goal.perch !== activePerch)) {
        startJumpDown(cleaners);
        jumpArcSin = advanceJump(dt, players, cleaners);
      } else if (goal && perchIdx === perchTarget) {
        face(restingYaw, dt);
        settling = true;
      } else {
        if (!free.includes(perchTarget)) {
          perchTarget = free[0];
          lying = false;
        }
        if (perchIdx === perchTarget) {
          face(perch.yaw, dt);
          if ((pause -= dt) <= 0) {
            if (perchWalksLeft > 0 && free.length > 1) {
              const others = free.filter(i => i !== perchIdx);
              if (others.length) {
                perchTarget = others[Math.floor(Math.random() * others.length)];
                lying = false;
              } else {
                perchWalksLeft = 0;
              }
            } else if (!lying && Math.random() < .45) {
              lying = true;
              pause = 6 + Math.random() * 5;
            } else {
              const entry = route[perch.entryIdx];
              if (cleaners.length && minCleanerDist(entry[0], entry[1], cleaners) < 1.45) {
                pause = 1.5;
              } else {
                startJumpDown(cleaners);
                jumpArcSin = advanceJump(dt, players, cleaners);
              }
            }
          }
        } else {
          lying = false;
          const pt = perch.points[perchTarget];
          const res = stepToward(pt.x, pt.z, PERCH_SPEED, dt, 5, .85, .1, []);
          stride = res.stride;
          if (res.arrived) {
            perchIdx = perchTarget;
            perchWalksLeft = Math.max(0, perchWalksLeft - 1);
            lying = Math.random() < .75;
            pause = lying ? (6 + Math.random() * 5) : (1.5 + Math.random() * 2);
          }
        }
        down = T.MathUtils.damp(down, lying ? 1 : 0, 5, dt);
      }
    } else {
      // 'floor' state
      p.y = FLOOR_Y;
      shade.material.opacity = .23;
      inAisle = portrait && p.x > 2.16 && p.z > .3;
      const curCleanerDist = cleaners.length ? minCleanerDist(p.x, p.z, cleaners) : Infinity;

      // 1. If a cleaner approaches near a free sofa or bed perch, leap straight onto it!
      let jumped = false;
      if (cleaners.length && curCleanerDist < 1.35) {
        const escapePerch = nearbyFreePerch(players, 1);
        if (escapePerch && startJumpUp(escapePerch, players)) {
          jumpArcSin = advanceJump(dt, players, cleaners);
          jumped = true;
        }
      }

      if (!jumped) {
        // Side trips always return to their entrance, even on activity changes.
        if (goal?.nook && at === goal.index && movingTo === at && !activeAlcove) {
          activeAlcove = goal.nook;
        }
        if (activeAlcove && activeAlcove === goal?.nook) {
          const [x,z] = activeAlcove.pos;
          const res = stepToward(x, z, FLOOR_SPEED, dt, 6, .8, .15, cleaners);
          stride = res.stride;
          if (res.arrived) {
            settling = true;
            face(restingYaw, dt);
          }
        } else if (activeAlcove) {
          evading = curCleanerDist < 1.6;
          lying = false;
          const wp = route[activeAlcove.wp];
          const exitClear = !cleaners.length || minCleanerDist(wp[0], wp[1], cleaners) >= 1.65;
          if (!exitClear) {
            const dAlcove = Math.hypot(activeAlcove.pos[0] - p.x, activeAlcove.pos[1] - p.z);
            if (dAlcove > .04) {
              const res = stepToward(activeAlcove.pos[0], activeAlcove.pos[1], URGENT_EVADE_SPEED, dt, 16, .35, .5, cleaners, true);
              stride = res.stride;
            } else {
              face(-.26, dt);
            }
          } else {
            const res = stepToward(wp[0], wp[1], FLOOR_SPEED, dt, 6, .8, .15, cleaners);
            stride = res.stride;
            if (res.arrived) {
              at = movingTo = activeAlcove.wp;
              activeAlcove = null;
              destination = goal?.index ?? chooseFloorDestination(cleaners);
            }
          }
        } else if (cleaners.length && curCleanerDist < 1.75) {
          // 3. Active cleaner evasion along route (with 2-cleaner pinch detection)
          evading = true;
          lying = false;
          const speed = curCleanerDist < 1.15 ? URGENT_EVADE_SPEED : EVADE_SPEED;

          const cands = new Set();
          if (movingTo !== at) {
            cands.add(at);
            cands.add(movingTo);
            if (Math.hypot(route[at][0] - p.x, route[at][1] - p.z) < .2) {
              if (at > 0) cands.add(at - 1);
              if (at < route.length - 1) cands.add(at + 1);
            }
            if (Math.hypot(route[movingTo][0] - p.x, route[movingTo][1] - p.z) < .2) {
              if (movingTo > 0) cands.add(movingTo - 1);
              if (movingTo < route.length - 1) cands.add(movingTo + 1);
            }
          } else {
            if (at > 0) cands.add(at - 1);
            if (at < route.length - 1) cands.add(at + 1);
          }

          let bestCand = -1;
          let bestScore = -Infinity;
          let bestAheadMin = 0;
          for (const idx of cands) {
            const [cx, cz] = route[idx];
            const dx = cx - p.x;
            const dz = cz - p.z;
            const len = Math.hypot(dx, dz);
            if (len < 1e-4) continue;
            const p1 = Math.min(len, .35);
            const p2 = Math.min(len, 1.1);
            const d1 = minCleanerDist(p.x + dx * p1 / len, p.z + dz * p1 / len, cleaners);
            const d2 = minCleanerDist(p.x + dx * p2 / len, p.z + dz * p2 / len, cleaners);
            const wpDist = minCleanerDist(cx, cz, cleaners);
            const delta = d1 - curCleanerDist;
            if (d1 < MIN_CLEANER_CLEARANCE && delta <= 0) continue;
            const aheadMin = Math.min(d1, d2, wpDist);
            const score = delta * 4.0 + Math.min(aheadMin, 2.5) * .9;
            if (score > bestScore) {
              bestScore = score;
              bestCand = idx;
              bestAheadMin = aheadMin;
            }
          }

          // Detect dead-end or 2-cleaner pinch (no route neighbor stays comfortably clear)
          const pinched = bestCand === -1 || (cleaners.length >= 2 && bestAheadMin < 1.45) || (bestScore < .25 && curCleanerDist < 1.45);
          const escapeAlcove = pinched ? nearbyAlcove(2.1) : null;
          if (escapeAlcove) {
            activeAlcove = escapeAlcove;
            const res = stepToward(escapeAlcove.pos[0], escapeAlcove.pos[1], URGENT_EVADE_SPEED, dt, 16, .35, .5, cleaners, true);
            stride = res.stride;
          } else if (bestCand !== -1) {
            if (movingTo !== at && bestCand === at) {
              const prev = at;
              at = movingTo;
              movingTo = prev;
            } else {
              if (movingTo !== at && bestCand !== movingTo) {
                // Stepping onward from a nearby endpoint
                at = Math.abs(bestCand - movingTo) === 1 ? movingTo : at;
              }
              movingTo = bestCand;
            }
            destination = movingTo;
            const [tx, tz] = route[movingTo];
            const res = stepToward(tx, tz, speed, dt, 15, .35, .5, cleaners);
            stride = res.stride;
            if (res.arrived) {
              at = movingTo;
              const newDist = minCleanerDist(p.x, p.z, cleaners);
              if (newDist >= 1.75) {
                destination = at;
                pause = 1.4 + Math.random() * 2;
              }
            }
          }
        } else {
          // 4. Finish the current edge before changing direction. Never cut
          // diagonally across furniture when a new activity is selected.
          if (goal) {
            destination = goal.index;
            lying = false;
            if (movingTo === at && at === destination) {
              if (goal.perch && startJumpUp(goal.perch, players)) {
                jumpArcSin = advanceJump(dt, players, cleaners);
                jumped = true;
              } else {
                settling = true;
              }
            }
          } else if (at === destination && movingTo === at) {
            if ((pause -= dt) <= 0) {
              const localPerch = perchCooldown <= 0 ? nearbyFreePerch(players, 0) : null;
              const hopChance = cleaners.length ? .75 : .55;
              if (localPerch && Math.random() < hopChance && startJumpUp(localPerch, players)) {
                jumpArcSin = advanceJump(dt, players, cleaners);
                jumped = true;
              } else {
                destination = chooseFloorDestination(cleaners);
                lying = false;
              }
            }
          }

          if (!jumped) {
            if (movingTo === at && at !== destination) {
              const next = at + Math.sign(destination - at);
              if (cleaners.length && minCleanerDist(route[next][0], route[next][1], cleaners) < 1.35) {
                const escapePerch = nearbyFreePerch(players, 0);
                if (escapePerch && perchCooldown <= 0 && startJumpUp(escapePerch, players)) {
                  jumpArcSin = advanceJump(dt, players, cleaners);
                  jumped = true;
                } else {
                  destination = chooseFloorDestination(cleaners);
                  if (destination === at || Math.sign(destination - at) === Math.sign(next - at)) {
                    destination = at;
                    pause = 1.2;
                  }
                }
              } else {
                movingTo = next;
              }
            }

            if (!jumped) {
              if (movingTo !== at) {
                const [tx, tz] = route[movingTo];
                const res = stepToward(tx, tz, carrying ? 1.48 : FLOOR_SPEED, dt, 5, .85, .1, cleaners);
                stride = res.stride;
                if (res.blocked) {
                  const prev = at;
                  at = movingTo;
                  movingTo = prev;
                  destination = movingTo;
                } else if (res.arrived) {
                  at = movingTo;
                  if (!goal && at === destination) {
                    const localPerch = perchCooldown <= 0 ? nearbyFreePerch(players, 0) : null;
                    if (localPerch && Math.random() < .5 && startJumpUp(localPerch, players)) {
                      jumpArcSin = advanceJump(dt, players, cleaners);
                      jumped = true;
                    } else {
                      lying = Math.random() < .43;
                      pause = (lying ? 6 : 2) + Math.random() * 4;
                    }
                  }
                }
              } else {
                face(restingYaw ?? (inAisle ? 0 : -.26), dt);
              }
            }
          }
        }
      }
      if (!jumped && !settling) {
        down = T.MathUtils.damp(down, lying ? 1 : 0, evading ? 16 : 5, dt);
      }
    }

    if (settling) {
      stay += dt;
      if (carrying) mailUntil = Math.min(mailUntil, t + 5);
      // Cofi occasionally looks up at a reader or a moving keyboard.
      const watching = (routine === 'study' || routine === 'work') && stay % 17 < 2.6;
      lying = !carrying && !goal.alert && !watching && stay > (goal.curled ? .6 : 2.6);
      down = T.MathUtils.damp(down, lying ? 1 : 0, 5, dt);
    } else stay = 0;
    // Use the landing rig all the way through the nap. Only the separate
    // sofa basket uses the small curled model. Ease out the idle head and
    // tail movements as the paws settle, keeping breathing and petting.
    const awake = 1 - T.MathUtils.smoothstep(down, .2, 1);
    const sniff = settling && goal.alert && !carrying ? .5 + .5 * Math.cos(stay * 5) : 0;
    const listen = settling && (routine === 'study' || routine === 'work') && !carrying;
    const tilt = listen ? Math.sin(stay * 2.5) * Math.max(0, 1 - (stay % 17) / 3) : 0;
    const stretch = settling && routine === 'sun' ? down * Math.max(0, Math.sin(stay * .68)) ** 6 : 0;
    const sprawl = settling && routine === 'cool' ? down : 0;
    bell.position.x = Math.sin(phase*1.3)*.038*stride;
    cofi.rotation.y = yaw;
    chest.position.y = .34 - down * .127 + Math.sin(t * 3.2) * .009 + Math.abs(Math.sin(phase)) * .028 * stride + jumpArcSin * .035;
    head.position.y = .219 - .126 * down + .052 * sniff + .049 * stretch + .105 * down * purr;
    head.rotation.x = -.46 + .26 * down + Math.cos(phase * 2) * stride * .048 - jumpArcSin * .22;
    head.rotation.y = Math.sin(t * 1.65) * (stride || jumpArcSin ? .08 : inAisle ? .12 : .31) * awake;
    head.rotation.z = Math.sin(t * 1.93) * .092 * awake + .18 * down + .29*purr + .38*tilt;
    head.rotation.x -= .23*purr + .36*sniff + .27*stretch;
    // Tuck the neck and tail while turning in the narrow passage.
    const tuck = inAisle ? Math.abs(Math.sin(yaw)) : 0;
    for (const whisker of whiskers) whisker.rotation.y = inAisle ? Math.sign(whisker.position.x) * .94 : 0;
    head.position.z = .302 - .14 * tuck;
    tail.position.z = -.303 + .147 * tuck;
    // Fold the tail along the flank so it stays above the blanket.
    tail.rotation.z = Math.sin(t * 3) * (inAisle ? .18 : .44) * awake + (inAisle ? .72 * down : .52 + 1.27 * down);
    tail.rotation.y = .78 * (1 - awake) + Math.cos(t * 2.33) * .24 * awake
      + Math.sin(t*9)*purr*(.16 + .27 * awake) + Math.sin(t*6)*sniff*.46;
    const twitch = Math.max(0, Math.cos(t * (weather.storm ? 3.2 : 1.32))) ** 32 * Math.sin(t * 26);
    ears[0].rotation.z = .285 + .22 * twitch + .19*purr;
    ears[1].rotation.z = -.285 - .11 * twitch - .19*purr;
    const lidHeight = Math.min(1 - down, 1 - purr, (1 + Math.cos(t * 1.93)) * 18);
    eyes.scale.y = Math.max(.12, lidHeight) * (stride || jumpArcSin ? 1 : .84);
    eyes.visible = lidHeight >= .22;
    lids.visible = !eyes.visible;
    for (const { paw, phase: sign, f } of paws) {
      paw.position.z = .215 * f - .05 + Math.sin(phase) * sign * stride * .099 +
        f * (down * .061 + jumpArcSin * .13 + sprawl * .089) + (f > 0 ? .081 * stretch : 0);
      paw.position.y = Math.max(0, Math.cos(phase) * sign) * stride * .081 + jumpArcSin * .06;
      paw.scale.y = 1 - .4 * down;
    }
  }
  return { cofi, update };
}
