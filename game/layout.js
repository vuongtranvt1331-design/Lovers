import { Group, Vector3 } from 'three';

export function actorSeat(spot, action, otherAction, i) {
  // One shared mattress. Bring the pair together on its right side so
  // Cofi has her own corner at the left, in either camera orientation.
  if (spot.id === 'bed' && action === 'sleep' && otherAction === 'sleep') {
    const [x, z, yaw] = spot.seats[i];
    const offset = .38 + (i ? -.309 : .309);
    return [x + offset * Math.cos(yaw), z - offset * Math.sin(yaw), yaw];
  }
  // Use the available side of the washbasin alongside a shower or laundry.
  if (spot.id !== 'bath') return spot.seats[i];
  const paired = action === otherAction;
  if (action === 'laundry') return spot.laundrySeats[paired ? i : 0];
  if (action === 'shower') return spot.showerSeats[paired ? i : 0];
  return spot.seats[paired ? i : Number(otherAction === 'shower')];
}

// Turn a furnished area and its occupants together, before baking the stationary meshes.
// +X points towards the viewer in portrait, +Z in landscape.
export function roomLayout(root, portrait) {
  const rooms = new Map();
  function turn(id, start, x, z, destX, destZ, scale = 1) {
    if (!portrait) return;
    const group = new Group();
    group.name = id;
    group.position.set(destX - z, 0, destZ + x * scale);
    group.rotation.y = Math.PI / 2;
    group.scale.x = scale;
    group.add(...root.children.slice(start));
    root.add(group);
    rooms.set(id, group);
  }
  function point(id, position) {
    return rooms.get(id)?.localToWorld(position) ?? position;
  }
  function seats(spots) {
    for (const spot of spots) {
      const group = rooms.get(spot.id);
      if (!group) continue;
      const place = ([x, z, yaw]) => {
        const p = point(spot.id, new Vector3(x, 0, z));
        return [p.x, p.z, yaw + group.rotation.y];
      };
      spot.seats = spot.seats.map(place);
      if (spot.laundrySeats) spot.laundrySeats = spot.laundrySeats.map(place);
      if (spot.showerSeats) spot.showerSeats = spot.showerSeats.map(place);
    }
    return spots;
  }
  return { turn, point, seats };
}
