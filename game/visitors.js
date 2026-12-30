import { MathUtils } from 'three';
import { createGuest } from './guests/index.js';
import { parkWalkZ } from './park.js';

const edge = 9.4;
// Visitors use only the shop side. The far (left in portrait) pavement stays empty.
const shopLane = 1.22;
// Gait is the distance covered per second in each model's local coordinates.
const groups = {
  totoro:  {ids:['totoro'],                   sizes:[.83],         gap:0,    speed:1,    gait:.9},
  baymax:  {ids:['baymax'],                   sizes:[.8],          gap:0,    speed:.9,   gait:.9},
  hats:    {ids:['nobita','doraemon'],         sizes:[.78,.78],     gap:1.32, speed:1.05, gait:.78},
  minions: {ids:['minion','minion','minion'], sizes:[.81,.72,.77], gap:1.18, speed:1.16, gait:.9},
  runners: {ids:['jerry','tom'],              sizes:[.84,.8],      gap:1.85, speed:1.74, gait:1.8},
  santa:   {ids:['santa'],                    sizes:[.82],         gap:0,    speed:.96,  gait:.92},
  pikachu: {ids:['pikachu'],                  sizes:[.76],         gap:0,    speed:1.17, gait:.78},
  sisters: {ids:['elsa','anna'],              sizes:[.84,.81],     gap:1.63, speed:.94,  gait:.87}
};
const order = Object.keys(groups);
const shades = {nobita:.67, doraemon:.84, totoro:1.1, baymax:1, minion:.82, jerry:.53, tom:.79, santa:.97,
  pikachu:.72, elsa:.91, anna:.89};

function choosePass(random, previous, kind) {
  const choices = order.filter(key => key !== previous);
  kind ??= choices[Math.floor(random() * choices.length)];
  const group = groups[kind];
  return {
    ...group, kind,
    reverse: (kind === 'hats' || kind === 'sisters') && random() >= .5,
    speed: group.speed * (.89 + random() * .22),
    heading: random()
  };
}

// An encounter is scenery, never an activity, hit target or account event.
export function createVisitors(scene, shadow, cached, random = Math.random) {
  const pool = new Map();
  const guests = [];
  let place, arrival, prepareAt, pass, previous, footprint;

  function prepareOne(id) {
    const key = id === 'minion' ? id + guests.length : id;
    let guest = pool.get(key);
    if (!guest) {
      guest = createGuest(id);
      if (typeof guest.walk !== 'function') return false;
      const { root } = guest;
      // All visitors reuse a single soft contact shadow texture.
      footprint ??= shadow();
      const shade = footprint.clone();
      shade.position.y = .016;
      shade.scale.setScalar(shades[id]);
      root.add(shade);
      root.traverse(part => {
        part.castShadow = false;
        if (cached) part.layers.set(1);
      });
      pool.set(key,guest);
    }
    guest.root.visible = false;
    scene.add(guest.root);
    guests.push(guest);
    return true;
  }

  function hide() {
    for (const guest of guests) {
      guest.root.visible = false;
      scene.remove(guest.root);
    }
    guests.length = 0;
    pass = null;
  }

  function open(zone) {
    if (place === zone) return; // Keep the current pass on a phone rotation.
    hide();
    place = zone;
    arrival = null;
  }

  function frame(time, portrait) {
    if (place !== 'town' && place !== 'park') return;
    if (arrival == null) {
      prepareAt = time + .25;
      arrival = time + 1.5 + random() * 3;
    }
    if (!pass) {
      pass = choosePass(random, previous);
      pass.direction = pass.heading < (portrait ? .25 : .5) ? -1 : 1;
    }
    const {direction, reverse, speed, gap, sizes, gait, kind, ids} = pass;
    const distance = (time - arrival) * speed;
    if (distance >= 2 * edge + gap * (ids.length - 1)) {
      previous = kind;
      hide();
      arrival = time + 28 + random() * 30;
      prepareAt = arrival - 1.25;
      return;
    }
    // Build only the selected guests, on separate frames before their entrance.
    while (guests.length < ids.length && time >= prepareAt + guests.length * .45) {
      if (!prepareOne(ids[guests.length])) {
        previous = kind;
        hide();
        arrival = time + 28;
        prepareAt = arrival - 1.25;
        return;
      }
    }
    if (distance <= 0) return;
    for (let i=0; i<guests.length; i++) {
      const {root, body, head, walk} = guests[i];
      const along = distance - (reverse ? 1-i : i) * gap;
      const size = sizes[i];
      const x = direction * (along - edge);
      const margin = edge - Math.abs(x);
      root.visible = margin > 0;
      if (!root.visible) continue;
      const park = place === 'park';
      const z = park ? parkWalkZ(x) : shopLane;
      root.position.set(x,.003,z + (ids.length === 1 ? (park ? 0 : .06) : (i%2 ? -.045 : .045)));
      root.scale.setScalar(size * MathUtils.smoothstep(margin, 0, .56));
      root.rotation.y = direction * (Math.PI / 2 - (kind === 'runners' ? .043 : .095));
      walk(along / (size * gait) + i * .31);
      const glance = .5 + .5 * Math.cos(along * 1.34 + i * 1.7);
      const towardCamera = portrait && direction > 0;
      if (kind === 'pikachu') {
        // Keep the lightning bolt beside the silhouette from the phone camera.
        root.scale.x *= direction;
        if (!portrait) guests[i].tail.rotation.y += .98;
        head.rotation.y -= towardCamera ? .16 : .46+.27*glance;
      } else if (kind === 'sisters') {
        body.rotation.y -= direction * (towardCamera ? .055 : .24);
        head.rotation.y -= direction * (towardCamera ? .10 : .30+.16*glance);
      } else if (kind === 'santa') {
        // Keep the waving mitten on the viewer's side throughout the pass.
        // The mirrored rig must glance in its own local positive X direction.
        root.scale.x *= -direction;
        head.rotation.y += towardCamera ? .13 : .40 + .22 * glance;
        if (!portrait) body.rotation.y += .19;
      } else if (kind === 'hats') {
        head.rotation.y -= direction * (towardCamera ? .10 + .24 * glance : .38 + .52 * glance);
        head.rotation.x -= (i ? .37 : .27) + .104 * glance;
      } else if (kind === 'runners') {
        // Jerry looks back over his shoulder while Tom keeps his eyes on the chase.
        head.rotation.y -= direction * ((towardCamera ? .14 : .42) + (i ? .28*glance : 1.16*glance**3));
        head.rotation.x -= .21;
      } else if (head) {
        const turn = towardCamera ? .12 : .54 * (.76 + .39*glance);
        head.rotation.y -= direction * turn;
        if (kind === 'baymax') {
          body.rotation.y -= direction * turn * .77;
          head.rotation.x -= .12;
        }
        if (kind === 'minions') head.rotation.x -= .105;
      }
    }
  }
  return {open, frame};
}
