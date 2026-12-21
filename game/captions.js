// Coordinates are CSS pixels, with (x,y) at the center of every rectangle.
function overlaps(a, b, gap = 4) {
  return Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap &&
    Math.abs(a.y - b.y) < (a.h + b.h) / 2 + gap;
}

// A grouped marker stays usable even when both workstations are occupied.
// Its button centre is about 14px above the projected pin tip.
export function placeAreaMarker(anchor, actors, width, height) {
  const [x, tip] = anchor;
  const y = tip - 14;
  const pin = {x, y, w: 44, h: 44};
  if (!actors.some(actor => overlaps(pin, actor, 1))) return anchor;
  let best = anchor, distance = Infinity;
  function tryPlace(cx, cy) {
    if (cx < 23 || cx > width - 23 || cy < 56 || cy > height - 62) return;
    const d = (cx - x) ** 2 + (cy - y) ** 2;
    pin.x = cx;
    pin.y = cy;
    if (d < distance && actors.every(actor => !overlaps(pin, actor, 1))) {
      distance = d;
      best = [cx, cy + 14];
    }
  }
  for (const actor of actors) {
    if (!overlaps({x, y, w:44, h:44}, actor, 1)) continue;
    const dx = actor.w / 2 + 25, dy = actor.h / 2 + 25;
    tryPlace(actor.x - dx, y);
    tryPlace(actor.x + dx, y);
    tryPlace(x, actor.y - dy);
    tryPlace(x, actor.y + dy);
  }
  return best;
}

// There are at most two senders. Choose their positions together so neither
// message is pushed far away from its speaker to accommodate the other one.
export function placeCaptions(actors, obstacles, width, height) {
  const senders = actors.filter(a => a.label && a.x >= 0 && a.x <= width && a.y >= 0 && a.y <= height);
  if (!senders.length) return [];
  function options(actor) {
    const { id, x, y, label: { w, h } } = actor;
    const dx = actor.w / 2 + w / 2 + 6;
    const dy = actor.h / 2 + h / 2 + 5;
    const positions = [];
    function add(cx, cy, cost) {
      const left = w / 2 + 6, top = h / 2 + 6;
      const item = { id, w, h, x: Math.max(left, Math.min(width - left, cx)),
        y: Math.max(top, Math.min(height - top, cy)) };
      if (actors.some(body => overlaps(item, body, 2))) return;
      const penalty = obstacles.reduce((n, obstacle) => n + (overlaps(item, obstacle) ? obstacle.cost : 0), 0);
      item.score = cost + penalty + Math.abs(item.x - x) / 20;
      positions.push(item);
    }
    add(x, y - dy, 0);
    add(x, y + dy, 1);
    for (const side of [-1, 1]) {
      add(x + side * w * .34, y - dy, 2);
      add(x + side * w * .34, y + dy, 3);
      add(x + side * dx, y, 5);
    }
    return positions.sort((a,b) => a.score - b.score);
  }
  const [first, second] = senders.map(options);
  if (!second?.length) return first.slice(0, 1);
  if (!first.length) return second.slice(0, 1);
  let best = null;
  let score = Infinity;
  for (const a of first) {
    for (const b of second) {
      if (a.score + b.score >= score) break;
      if (overlaps(a, b, 7)) continue;
      score = a.score + b.score;
      best = [a, b];
    }
  }
  return best ?? first.slice(0, 1);
}
