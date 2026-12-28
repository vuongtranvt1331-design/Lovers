import { MathUtils } from 'three';
import { createGuest } from './guests/index.js';
import { parkWalkZ } from './park.js';

const size = .78;
const spacing = 1.32;
const edge = 9.4;

// Ambient visitors use the scene clock only. No account, activity or hit target.
export function createVisitors(scene, shadow, cached, random = Math.random) {
  const guests = [];
  let place, arrival, firstFrame, pass;

  function prepareOne(id) {
    const guest = createGuest(id);
    const { root, head } = guest;
    head.rotation.order = 'YXZ';
    const shade = shadow();
    // The shadow follows translation and scale but stays flat below the rig.
    shade.position.y = .016;
    shade.scale.setScalar(id === 'nobita' ? .67 : .84);
    root.add(shade);
    root.traverse(part => {
      part.castShadow = false;
      if (cached) part.layers.set(1);
    });
    root.visible = false;
    scene.add(root);
    guests.push(guest);
  }

  function hide() {
    for (const guest of guests) guest.root.visible = false;
    pass = null;
  }

  function open(zone) {
    if (place === zone) return; // Reflow on rotation keeps the current crossing.
    hide();
    place = zone;
    firstFrame = null;
  }

  function frame(time, portrait) {
    if (place !== 'town' && place !== 'park') return;
    if (firstFrame == null) {
      firstFrame = time;
      arrival = time + 1.5 + random() * 3;
      return;
    }
    // Build the pair once on separate frames, after the scenery is ready.
    if (guests.length < 2 && time - firstFrame >= .25 + guests.length * .45)
      prepareOne(guests.length ? 'doraemon' : 'nobita');
    if (time < arrival || guests.length < 2) return;
    if (!pass) {
      pass = {
        direction: random() < (portrait ? .25 : .5) ? -1 : 1,
        leader: random() < .5 ? 0 : 1,
        speed: .93 + random() * .24
      };
    }
    const {direction, leader, speed} = pass;
    const distance = (time - arrival) * speed;
    if (distance >= 2 * edge + spacing) {
      hide();
      arrival = time + 28 + random() * 30;
      return;
    }
    for (const [i, {root, head, walk}] of guests.entries()) {
      const along = distance - (i === leader ? 0 : spacing);
      const x = direction * (along - edge);
      const margin = edge - Math.abs(x);
      root.visible = margin > 0;
      if (!root.visible) continue;
      const z = place === 'park' ? parkWalkZ(x) : 1.22;
      root.position.set(x, .003, z + (i ? -.045 : .045));
      root.scale.setScalar(size * MathUtils.smoothstep(margin, 0, .56));
      root.rotation.y = direction * (Math.PI / 2 - .125);
      // Drive foot contact by distance. Offset the two gaits and glance out occasionally.
      walk(along / (size * .78) + i * .31);
      const glance = .5 + .5 * Math.cos(along * 1.34 + i * 1.7);
      const towardCamera = portrait && direction > 0;
      head.rotation.y -= direction * (towardCamera ? .10 + .24 * glance : .38 + .52 * glance);
      head.rotation.x -= (i ? .37 : .27) + .104 * glance;
    }
  }
  return {open, frame};
}
