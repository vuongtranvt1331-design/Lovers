import { createNobita } from './nobita.js';
import { createDoraemon } from './doraemon.js';
import { addHat } from './hat.js';
import { createTotoro } from './totoro.js';
import { createBaymax } from './baymax.js';
import { createMinion } from './minion.js';
import { createRunner } from './runners.js';
import { createSanta } from './santa.js';
import { createPikachu } from './pikachu.js';
import { createSister } from './sisters.js';
import { BufferAttribute } from 'three';

// Keep float positions for joint alignment. Static normals and colours can
// use normalized integers; quantize shared limbs only once per geometry.
function compact(root) {
  root.traverse(({geometry: g}) => {
    if (!g || g.attributes.normal.normalized) return;
    const {normal, color} = g.attributes;
    const normals = Int8Array.from(normal.array, n => Math.round(127 * n));
    const colors = Uint16Array.from(color.array, c => Math.round(65535 * Math.max(0, Math.min(c, 1))));
    g.setAttribute('normal', new BufferAttribute(normals, 3, true));
    g.setAttribute('color', new BufferAttribute(colors, 3, true));
  });
}

export function createGuest(id) {
  let guest;
  if (id === 'tom' || id === 'jerry') guest = createRunner(id);
  else if (id === 'baymax') guest = createBaymax();
  else if (id === 'totoro') guest = createTotoro();
  else if (id === 'minion') guest = createMinion();
  else if (id === 'santa') guest = createSanta();
  else if (id === 'pikachu') guest = createPikachu();
  else if (id === 'elsa' || id === 'anna') guest = createSister(id);
  else if (id === 'nobita' || id === 'doraemon') {
    const {root, head, pose} = (id === 'nobita' ? createNobita : createDoraemon)(addHat);
    head.rotation.order = 'YXZ';
    guest = {root, head, walk: pose};
  } else throw new RangeError('Unknown guest ' + id);
  guest.root.name = id;
  compact(guest.root);
  return guest;
}
