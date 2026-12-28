import { createNobita } from './nobita.js';
import { createDoraemon } from './doraemon.js';
import { addHat } from './hat.js';

// Both rigs face +Z. They travel .78 local units per second, with a 1.2 s cycle.
export function createGuest(id) {
  const {root, head, pose} = (id === 'nobita' ? createNobita : createDoraemon)(addHat);
  root.name = id;
  return {root, head, walk: pose};
}
