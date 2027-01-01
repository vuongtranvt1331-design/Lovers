import * as THREE from 'three';
import { RoundedBoxGeometry } from './RoundedBoxGeometry.js';
import { makeProp } from './props.js';
import { homeEffects } from './homeEffects.js';
import { homeDecor } from './homeDecor.js';
import { createCofi } from './cofi.js';
import { roomLayout } from './layout.js';
import { makeWeldingBench } from './places.js';

const cream = 0xfff3d6, white = 0xfffef7, gold = 0xffbb4c, coral = 0xf07960;
const oak = 0xc48456, pine = 0xeeb378, walnut = 0x885339, navy = 0x304456;
const sage = 0x84b899, fern = 0x426f63, sky = 0x8ed5e5, rose = 0xf0988e;
const sides = [-1, 1];
const halfPi = Math.PI / 2;
const peach = [0xe07e69, 0xffad97], honey = [0xe69a3c, 0xffca69], mint = [0x59b79a, 0xa1e6c5];
const readingChairs = [
  { id:'chairLeft', seat:[-7.137, 2.189, .37] },
  { id:'chairRight', seat:[-5.289, 2.189, -.37] }
];

export const CLEAN_SPEED = 1.05;
export const CLEAN_SWEEP = 6.5;
export const CLEAN_ROUTES = {
  landscape: {
    stops: [[-5.8, -1.2], [-3.2, 2.0], [1.6, 2.6], [2.4, -0.8]],
    legs: [
      [[-5.8, -1.2], [-4.2, -1.0], [-3.8, 1.0], [-3.2, 2.0]],
      [[-3.2, 2.0], [-2.0, 3.6], [1.0, 3.6], [1.6, 2.6]],
      [[1.6, 2.6], [2.8, 0.4], [2.4, -0.8]],
      [[2.4, -0.8], [2.6, 1.2], [0.8, 3.6], [-2.0, 3.6], [-4.2, 0.0], [-4.2, -1.0], [-5.8, -1.2]],
    ],
  },
  portrait: {
    stops: [[2.4, -2.6], [2.4, 0.2], [-0.2, 0.2], [0.8, 2.0]],
    legs: [
      [[2.4, -2.6], [2.4, 0.2]],
      [[2.4, 0.2], [-0.2, 0.2]],
      [[-0.2, 0.2], [0.8, 0.2], [0.8, 2.0]],
      [[0.8, 2.0], [0.8, 0.2], [2.4, 0.2], [2.4, -2.6]],
    ],
  },
};

const CLEAN_PLANS = Object.fromEntries(
  Object.entries(CLEAN_ROUTES).map(([key, route]) => {
    let cursor = 0;
    const legs = route.legs.map((pts, i) => {
      const segLens = [];
      let len = 0;
      for (let k = 0; k < pts.length - 1; k++) {
        const segLen = Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]);
        segLens.push(segLen);
        len += segLen;
      }
      const walkDur = len / CLEAN_SPEED;
      const dur = CLEAN_SWEEP + walkDur;
      const start = cursor;
      cursor += dur;
      const dx = pts[1][0] - pts[0][0];
      const dz = pts[1][1] - pts[0][1];
      const d = Math.hypot(dx, dz) || 1;
      const baseYaw = Math.atan2(dx, dz);
      return {
        stop: route.stops[i],
        pts,
        segLens,
        len,
        walkDur,
        start,
        dur,
        baseYaw,
        latX: dz / d,
        latZ: -dx / d,
      };
    });
    return [key, { legs, totalDur: cursor }];
  })
);

export function cleanState(portrait, t, index = 0) {
  const plan = CLEAN_PLANS[portrait ? 'portrait' : 'landscape'];
  const offset = index === 1 ? plan.totalDur / 2 : 0;
  const cycle = ((t + offset) % plan.totalDur + plan.totalDur) % plan.totalDur;
  let stopIndex = plan.legs.length - 1;
  for (let i = 0; i < plan.legs.length; i++) {
    if (cycle < plan.legs[i].start + plan.legs[i].dur) {
      stopIndex = i;
      break;
    }
  }
  const leg = plan.legs[stopIndex];
  const localT = cycle - leg.start;
  if (localT < CLEAN_SWEEP) {
    const env = Math.min(1, localT * 2.5, (CLEAN_SWEEP - localT) * 2.5);
    const sway = 0.08 * Math.sin(localT * 2.1) * env;
    return {
      stopIndex,
      sweeping: true,
      sweepFrac: localT / CLEAN_SWEEP,
      x: leg.stop[0] + leg.latX * sway,
      z: leg.stop[1] + leg.latZ * sway,
      yaw: leg.baseYaw + 0.2 * Math.sin(localT * 1.8) * env,
    };
  }
  let dist = (localT - CLEAN_SWEEP) * CLEAN_SPEED;
  const { pts, segLens } = leg;
  let x = pts[pts.length - 1][0];
  let z = pts[pts.length - 1][1];
  let yaw = leg.baseYaw;
  for (let k = 0; k < segLens.length; k++) {
    if (dist <= segLens[k] || k === segLens.length - 1) {
      const f = segLens[k] > 0 ? Math.min(1, Math.max(0, dist / segLens[k])) : 0;
      const [ax, az] = pts[k];
      const [bx, bz] = pts[k + 1];
      x = ax + (bx - ax) * f;
      z = az + (bz - az) * f;
      yaw = Math.atan2(bx - ax, bz - az);
      break;
    }
    dist -= segLens[k];
  }
  return { stopIndex, sweeping: false, sweepFrac: 1, x, z, yaw };
}

export function buildHome(portrait = false, decor = {}, furniture = {}) {
  const root = new THREE.Group();
  root.name = 'Home';
  const materials = new Map();
  const cube = new THREE.BoxGeometry();
  const disc = new THREE.CylinderGeometry(1, 1, 1, 20);
  const sphere = new THREE.SphereGeometry(1, 10, 6);
  const layout = roomLayout(root, portrait);
  const effects = homeEffects(root, layout);
  const styling = homeDecor({ box, group });

  function part(parent, geometry, color, x, y, z) {
    if (!materials.has(color)) {
      materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: .82 }));
    }
    const mesh = new THREE.Mesh(geometry, materials.get(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function box(parent, color, x, y, z, w, h, d, radius = 0) {
    if (radius) {
      return part(parent, new RoundedBoxGeometry(w, h, d, 1, radius), color, x, y, z);
    }
    const mesh = part(parent, cube, color, x, y, z);
    mesh.scale.set(w, h, d);
    return mesh;
  }

  function cylinder(parent, color, x, y, z, radius, height) {
    const mesh = part(parent, disc, color, x, y, z);
    mesh.scale.set(radius, height, radius);
    return mesh;
  }

  function oval(parent, color, x, y, z, rx, ry, rz) {
    const mesh = part(parent, sphere, color, x, y, z);
    mesh.scale.set(rx, ry, rz);
    return mesh;
  }

  function group(parent, x, y, z, yaw = 0) {
    const result = new THREE.Group();
    result.position.set(x, y, z);
    result.rotation.y = yaw;
    parent.add(result);
    return result;
  }

  // Share one plant model per room. Each copy retains the scale and parent
  // of its original pot, including the one on the moving washing machine.
  const planter = makeProp('plant', furniture.plant);
  function prop(id, x, y, z, size = 1, yaw = 0, parent = root, model) {
    const item = id === 'plant' ? planter.clone() : makeProp(id, model);
    if ((id === 'plant' || id === 'lamp') && parent === root) {
      effects.contact(x,z,1.32*size,1.13*size,false,y+(y === 0 ? .048 : .006));
    }
    if (id === 'bed' || id === 'sofa') {
      for (const piece of item.children) {
        if (piece.userData.fabric !== undefined) styling.textile(piece, id, piece.userData.fabric);
      }
    }
    item.position.set(x, y, z);
    item.rotation.y = yaw;
    if (Array.isArray(size)) item.scale.set(...size);
    else item.scale.setScalar(size);
    parent.add(item);
    return item;
  }

  function wall(x, z, width, height, color, yaw = 0) {
    const panel = group(root, x, 0, z, yaw);
    box(panel, color, 0, height / 2, 0, width, height, .15);
    box(panel, 0xc6a17c, 0, height * .145, 0, width, height * .29, .18);
    box(panel, cream, 0, height * .29, 0, width, .046, .21);
    box(panel, oak, 0, .064, 0, width, .128, .22);
    box(panel, cream, 0, height, 0, width + .04, .112, .249, .042);
    for (const s of sides) {
      box(panel, 0xeac496, s * (width / 2 - .055), height / 2, 0, .11, height, .212);
    }
    return panel;
  }

  function windowFrame(x, y, width, height, curtain) {
    const frame = group(root, x, y, -4.775);
    box(frame, oak, 0, 0, 0, width + .19, height + .17, .1);
    box(frame, 0xbce9ed, 0, 0, .055, width, height, .045);
    // Layers of distant hills, contained within each pane.
    for (const s of sides) {
      oval(frame, s < 0 ? 0x8dcd93 : 0xb8db7a, s * width * .235,
        -height * .31, .082, width * .245, height * .178, .009);
      for (const dx of [0, .11]) {
        box(frame, 0xe5f7f1, s * width * .24 + dx, .1, .098,
          dx === 0 ? .055 : .029, height * .47, .01).rotation.z = -.55;
      }
    }
    for (const s of [-1, 0, 1]) {
      box(frame, cream, s * width / 2, 0, .115, .066, height + .05, .074);
      box(frame, cream, 0, s * height / 2, .117, width, .066, .07);
    }
    box(frame, pine, 0, -height / 2 - .056, .137, width + .29, .094, .26, .02);
    if (!curtain) return;
    box(frame, walnut, 0, height / 2 + .12, .224, width + .64, .047, .047);
    for (const s of sides) {
      oval(frame, pine, s * (width / 2 + .32), height / 2 + .12, .224, .069,.069,.069);
      for (let i = 0; i < 3; i++) {
        const piece = box(frame, i === 1 ? rose : 0xffb6a5, s * (width / 2 + .11 - i * .147),
          -.04, .22 + (i % 2) * .063, .18, height + .34, .14, .05);
        effects.curtain(piece, s);
      }
      box(frame, cream, s * (width / 2 - .005), -.28, .241, .497, .105, .27, .041);
    }
  }

  function rug(x, z, w, d, color, custom = false) {
    const trim = 0xf8e2bf;
    const carpet = group(root, x, .013, z);
    const base = box(carpet, color, 0, 0, 0, w, .024, d);
    if (custom) styling.textile(base, 'rug', 0);
    for (const s of sides) {
      box(carpet, trim, 0, .013, s * (d / 2 - .12), w - .19, .008, .034);
      box(carpet, trim, s * (w / 2 - .12), .013, 0, .034, .008, d - .19);
      for (let i = 0; i < 12; i++) {
        box(carpet, trim, s * (w / 2 + .04), -.003, d * ((i + .5) / 12 - .5), .09, .01, d / 27);
      }
      for (const corner of sides) {
        const motif = group(carpet, s * (w / 2 - .46), .016, corner * (d / 2 - .46), Math.PI / 4);
        box(motif, trim, 0, 0, 0, .214, .009, .214);
        box(motif, gold, 0, .01, 0, .09, .008, .09);
      }
    }
  }

  function bouquet(x, y, z, size = 1) {
    const vase = group(root, x, y, z);
    vase.scale.setScalar(size);
    oval(vase, 0x66bba9, 0, .15, 0, .17, .18, .17);
    cylinder(vase, cream, 0, .27, 0, .108, .061);
    for (let i = 0; i < 5; i++) {
      const angle = i * 2.4;
      const stem = group(vase, 0, .27, 0, angle);
      stem.rotation.order = 'YXZ';
      stem.rotation.x = .48 * Math.cos(angle);
      cylinder(stem, fern, 0, .16, 0, .013, .32);
      oval(stem, [white, gold, coral][i % 3], 0, .339, 0, .092, .079, .092);
    }
  }

  function floorTiles(x0, x1, count, c1, c2) {
    const w = (x1 - x0) / count;
    const d = 4.4 / 6;
    box(root, 0xb2bfb3, (x0 + x1) / 2, -.033, -2.8, x1 - x0, .044, 4.4);
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < 6; j++) {
        box(root, (i + j) % 2 ? c1 : c2, x0 + w * (i + .5), -.016, -5 + d * (j + .5),
          w - .015, .032, d - .015).castShadow = false;
      }
    }
  }

  function shell() {
    box(root, fern, 0, -.176, 0, 18.09, .238, 10.09, .064);
    box(root, oak, 0, -.044, 0, 18, .05, 10);
    const grain = [0xefbc84, 0xeeb47a, 0xe7ae7a, 0xf2bf8a];
    for (let row = 0; row < 25; row++) {
      const end = row < 11 ? -3.35 : 9;
      const z = -4.8 + row * .4;
      let x = -9;
      let index = 0;
      while (x < end) {
        const length = Math.min(index ? 3.4 : 1.3 + (row * 5 % 4) * .62, end - x);
        if (length > .011) {
          box(root, grain[(index * 3 + row) % 4], x + length / 2, -.014, z,
            length - .013, .028, .387).castShadow = false;
          if(length > 1 && (index + row) % 3 === 0) {
            const line = oval(root, 0xd79f70, x + length*.38, .0004, z+.065, length*.21,.002,.014);
            line.castShadow = false;
          }
        }
        index++;
        x += length;
      }
    }
    floorTiles(-3.35, .65, 5, 0xc4ecea, white);
    floorTiles(.65, 9, 11, 0xf9f4d7, 0xfff9e8);
    wall(-6.125, -4.92, 5.65, portrait ? .83 : 2.67, 0xffd9be);
    wall(-1.35, -4.92, 4, portrait ? .83 : 2.67, 0xd5f5ed);
    wall(4.785, -4.92, 8.27, 2.67, 0xffe4b5);
    for (const s of sides) {
      wall(s * 8.922, -2.714, 4.42, portrait ? (s < 0 ? 2.67 : .54) : 1.72, cream, halfPi);
      wall(s * 8.922, 2.256, 5.47, portrait && s < 0 ? 1.87 : .65, cream, halfPi);
    }
    for (const x of [-3.35, .65]) {
      wall(x, -3.66, 2.54, portrait ? (x < 0 ? 2.25 : .63) : 1.58, cream, halfPi);
      wall(x, -1.41, 1.96, .86, cream, halfPi);
    }
    wall(-6.82, -.47, 4.25, portrait ? .78 : 1.4, 0xffe5c4);
    wall(-2.15, -.47, 2.41, .83, cream);
    wall(5.55, -.47, 3.8, 1.01, cream);
    for (const x of [-3.43, 2.67]) {
      wall(x, 3.87, 2.245, .67, cream, halfPi);
    }
    wall(-7.25, 4.918, 3.32, .36, cream);
    wall(-.5, 4.918, 5.82, .36, cream);
    wall(7.02, 4.918, 3.8, .36, cream);
  }

  function bedroom() {
    windowFrame(-6.15, 1.767, 3.13, 1.185, true);
    rug(-6.15, -2.899, portrait ? 4.05 : 4.579, 3.597, 0xe28f79);
    effects.contact(-6.15, -3.22, 4.79, 4.53);
    prop('bed', -6.15, 0, -3.425, [1, .733, 1.105], 0, root, furniture.bed);
    const x = portrait ? -8.015 : -8.135;
    cylinder(root, walnut, x, .053, -3.96, .24, .106);
    cylinder(root, oak, x, .311, -3.96, .071, .551);
    cylinder(root, pine, x, .6, -3.96, .329, .102);
    prop('lamp', x, .649, -3.96, .463);
    prop('plant', portrait ? -4.315 : -4.037, 0, -3.87, portrait ? .651 : .81);
  }

  // The first position is used by either bather when the shower is not shared.
  const showerSeats = [[-2.547, -3.137, .12], [-1.177, -3.131, -.12]];
  function bath() {
    // Face all four fixtures into the room. The whole row turns together on phones.
    const shower = prop('shower', -2.713, 0, -4.16, [.704, 1.075, .908]);
    effects.shower(shower, showerSeats);
    const vanity = prop('vanity', -1.672, 0, -4.355, [.755, .883, .913]);
    effects.basin(vanity);
    const washer = prop('washer', -.681, 0, -4.21, .873);
    prop('toilet', .155, 0, -4.24, .824);
    prop('towelRack', -2.95, 0, -1.591, .9, halfPi);
    prop('plant', .024, 1.23, -.076, .466, 0, washer);
    effects.washer(washer);
    rug(-1.011, -1.845, 2.74, 1.116, 0x67b1cc);
  }

  function kitchen() {
    windowFrame(2.957, 1.808, 1.789, 1.253);
    const yaw = portrait ? halfPi : 0;
    const model = typeof furniture.kitchen === 'function' ? furniture.kitchen : undefined;
    prop('fridge', 1.351, 0, -4.238, 1.065, yaw, root, furniture.fridge);
    prop('kitchenSink', portrait ? 1.22 : 2.879, 0, portrait ? -2.684 : -4.368,
      [1, .915, 1.018], yaw, root, model);
    prop('counter', portrait ? 1.22 : 4.716, 0, portrait ? -1.165 : -4.38,
      [portrait ? .627 : .973, .869, .942], yaw, root, model);
    if (model) {
      prop('wallCabinets', 5.167, 1.682, -4.616, 1, 0, root, model);
    } else {
      for (let i = 0; i < 3; i++) {
        const x = 4.293 + i * .874;
        box(root, fern, x, 2.089, -4.616, .87, .815, .449, .031);
        box(root, sage, x, 2.082, -4.36, .823, .752, .077, .028);
        box(root, cream, x, 1.846, -4.289, .275, .043, .062, .012);
      }
    }
    // Two places on a freestanding cooking island.
    const island = root.children.length;
    if (model) {
      prop('island', 3.121, 0, -1.94, 1, 0, root, model);
    } else {
      box(root, walnut, 3.121, .372, -1.94, 3.096, .735, .849, .048);
      box(root, pine, 3.121, .741, -1.94, 3.253, .102, .973, .042);
      for (let i = 0; i < 4; i++) {
        const x = 1.988 + i * .755;
        box(root, sage, x, .418, -1.502, .723, .562, .074, .019);
        box(root, cream, x, .585, -1.449, .295, .046, .069, .019);
      }
    }
    for (const side of sides) {
      const x = 3.121 + side * .708;
      const z = -2.186;
      cylinder(root, navy, x, .818, z, .297, .055);
      cylinder(root, side < 0 ? coral : fern, x, .912, z, .256, .173);
      cylinder(root, white, x, .993, z, .258, .031);
      cylinder(root, 0xfba042, x, 1.009, z, .229, .018);
      const soup = group(root,x,1.022,z);
      for (const s of sides) {
        box(root, navy, x + s * .28, .936, z, .107, .053, .094, .016);
        oval(soup, s < 0 ? cream : fern, .105 * s, 0, -.017, .065, .02, .053);
      }
      effects.pot(soup, side);
    }
    box(root, oak, 3.144, .813, -1.819, .542, .036, .363, .015).rotation.y = -.22;
    for (const s of sides) oval(root, coral, 3.123 + .099 * s, .906, -1.821, .089, .091, .089);

    layout.turn('kitchen', island, 3.121, -2.716, 2.73, -2.67);
    windowFrame(7.82, 1.783, 1.551, 1.29);
    prop('plant', 8.134, 0, -4.038, .937);
    const dining = root.children.length;
    prop('table', 6.926, 0, -2.129, [1.045, .787, 1.041]);
    for (const side of sides) {
      const x = 6.926 + side * .64;
      effects.contact(x, -2.48, 2.65, 3.45);
      prop('chair', x, 0, -3.025, [1.147, .74, 1.03]);
      cylinder(root, white, x, .778, -2.42, .247, .044);
      cylinder(root, 0xffd898, x, .806, -2.42, .187, .029);
      oval(root, coral, x + .071, .846, -2.383, .072, .044, .061);
      oval(root, 0x74ac49, x - .076, .845, -2.475, .081, .05, .061);
      cylinder(root, sky, x + .329, .849, -2.339, .072, .175);
    }
    bouquet(6.92, .762, -1.866, .87);
    layout.turn('dining', dining, 6.926, -2.129, 7.195, -2.472);
  }

  function library() {
    const shelf = group(root, -6.412, 0, -.027);
    shelf.scale.set(1.185,1.37,1.06);
    box(shelf, 0x73412c, 0, .655, -.227, 3.05, 1.308, .092);
    for (const x of [-1.49, .135, 1.49]) box(shelf, oak, x, .655, 0, .083, 1.31, .542);
    for (let level = 0; level < 2; level++) {
      const y = .075 + level * .607;
      box(shelf, pine, 0, y, .016, 3.101, .084, .58, .016);
      const covers = [cream, sage, fern, 0x689aa3, 0xbd6444, 0xd89a40, 0x596f82];
      for (let i = 0; i < 15; i++) {
        const x = i < 8 ? -1.318 + .179 * i : .31 + (i - 8) * .174;
        const h = .339 + .035 * ((i + level * 3) % 5);
        box(shelf, covers[(i * 5 + level) % covers.length], x, y + .046 + h / 2,
          .067, .153, h, .318, .015);
        box(shelf, cream, x, y + .113, .23, .132, .027, .015);
      }
    }
    box(shelf, pine, 0, 1.301, 0, 3.133, .105, .605, .024);
    prop('plant', -7.818, 1.852, -.022, .573);
    if (!furniture.plant) {
      for (let i=0;i<8;i++) {
        oval(root, i%2 ? fern : 0x6c9e45, -7.818+.082*Math.sin(i*2.1),
          2.025-.106*i,.17+Math.min(.23,i*.08),.106,.137,.061).rotation.z=.75*Math.cos(i*2.4);
      }
    }
    effects.clock(shelf);
    styling.frame(root,-5.27,2.119,.059);
    rug(-6.13, 2.706, 4.323, 3.584, 0xb18ca7);
    prop('lamp', -8.303, 0, 1.027, 1.084);
    const [color,cushion] = [peach,honey,mint][furniture.chairs] ?? peach;
    for (const {id,seat:[x,z,yaw]} of readingChairs) {
      const seat = group(root, x, 0, z, yaw);
      seat.name = id;
      effects.contact(x,2.246,3.066,2.95);
      oval(seat, color, 0, .292, -.089, .777, .321, .768);
      oval(seat, color, 0, .632, -.395, .661, .605, .393);
      oval(seat, cushion, 0, .487, .119, .57, .122, .549);
      for (const s of sides) oval(seat, color,s*.585,.522,-.008,.188,.244,.505).rotation.x=.102;
    }
    effects.contact(-6.214,3.381,1.93,1.58);
    cylinder(root, walnut, -6.214, .206, 3.381, .283, .413);
    cylinder(root, pine, -6.214, .438, 3.381, .495, .107);
    prop('books', -6.253, .496, 3.4, 1);
    prop('plant', -8.273, 0, 3.784, 1.098);
  }

  const basket = new THREE.Vector3(-1.95,.222,2.19);
  const loungePlant = portrait ? [-2.67,-.028] : [-2.99,.249];
  function lounge() {
    prop('plant', loungePlant[0], 0, loungePlant[1], 1.09);
    prop('lamp', portrait ? 1.397 : 1.682, 0, .531, .942);
    rug(-.54, 2.598, portrait ? 4.535 : 5.053, 3.854, 0x318f86, true);
    for (const s of sides) effects.contact(-.54+s*.847,1.18,3.95,2.58,true);
    prop('sofa', -.54, 0, 1.04, [1.482, .786, 1.224], 0, root, furniture.sofa);
    // Wicker nap basket, located in the same coordinates as the sleeping cat.
    effects.contact(basket.x,basket.z,2.39,1.69,true);
    oval(root,0xb16c41,basket.x,.114,basket.z,.68,.095,.423);
    oval(root,0xf5c17b,basket.x,.155,basket.z,.69,.087,.416);
    oval(root,0xffebc5,basket.x,.176,basket.z,.603,.086,.356);
    for(let i=-5;i<=5;i++) {
      const a = i*.269;
      oval(root,0xd7914f,basket.x+.66*Math.sin(a),.136,basket.z+.383*Math.cos(a),.038,.075,.036);
    }
    const tableZ = 3.062;
    effects.contact(-.54,tableZ,4.22,2.15,true);
    prop('table', -.54, 0, tableZ, [.895, .473, .706]);
    bouquet(-.92, .459, tableZ+.069, .70);
    for (const s of sides) {
      const x = -.54 + s * .721;
      const cup = group(root, x, .539, tableZ-.11);
      cylinder(cup, cream, 0, 0, 0, .089, .169);
      cylinder(cup, walnut, 0, .084, 0, .069, .014);
      effects.coffee(cup,s);
    }
    box(root, navy, .015, .486, tableZ+.143, .111, .043, .296, .019).rotation.y = -.311;
    box(root, walnut, -.54, .171, 4.478, 3.02, .294, .533, .044);
    box(root, pine, -.54, .36, 4.478, 3.153, .104, .596, .025);
    const tv = prop('tv', -.54, .412, 4.524, .841, Math.PI);
    effects.television(tv);
  }

  function studio() {
    rug(5.829, 2.261, portrait ? 4.82 : 5.171, 4.514, 0x66849c);
    prop('cabinet', 5.735, 0, .051, [1.62, .885, 1.137]);
    effects.fan(prop('fan', portrait ? 6.406 : 6.246, .999, .061, .651));
    prop('books', portrait ? 5.035 : 5.195, .999, .093, .958);
    prop('plant', portrait ? 7.75 : 8.158, 0, .29, 1.219);
    for (const side of sides) {
      const [seatX, seatZ, yaw] = deskSeat(side);
      effects.contact(seatX,seatZ+.62,3.99,3.23);
      const desk = group(root, seatX, 0, seatZ, yaw);
      prop('chair', 0, 0, 0, [1.213, .743, 1.104], 0, desk);
      for (const s of sides) {
        box(desk, walnut, s * .89, .377, .809, .11, .731, .686, .023);
      }
      box(desk, pine, 0, .699, .804, 2.115, .107, 1.016, .035);
      box(desk, fern, 0, .766, .671, 1.416, .025, .627);
      box(desk, navy, 0, .791, .524, .686, .064, .226, .023);
      for (let i = 0; i < 3; i++) {
        box(desk, sky, 0, .824, .464 + i * .06, .604, .006, .025);
      }
      oval(desk, cream, .496, .821, .545, .081, .056, .114);
      box(desk, navy, 0, .817, .99, .424, .073, .233, .026);
      box(desk, navy, 0, .967, .981, .094, .288, .092);
      box(desk, navy, 0, 1.128, 1.084, 1.023, .575, .112, .047).rotation.x = .122;
      box(desk, navy, 0, 1.128, 1.029, .934, .492, .018).rotation.x = .122;
      const sticker = group(desk, 0, 1.12, 1.153);
      for (const s of sides) {
        oval(sticker, side > 0 ? sky : rose, s * .038, 0, 0, .052, .086, .019).rotation.z = -s * .714;
      }
      // Articulated desk lamp, bent toward the keyboard.
      const x = .854 * side;
      cylinder(desk, navy, x, .789, .973, .13, .065);
      box(desk, navy, x, 1.051, 1.024, .046, .51, .046).rotation.x=.21;
      oval(desk, gold, x, 1.301, 1.075, .053, .053, .053);
      box(desk, navy, x, 1.393, .878, .046, .046, .451).rotation.x=.44;
      const hood = group(desk, x, 1.427, .678);
      hood.rotation.z = -side * .41;
      hood.rotation.x = .22;
      part(hood,new THREE.CylinderGeometry(.086,.182,.177,14),side<0?rose:sage,0,0,0);
      cylinder(hood, cream, 0, -.092, 0, .185, .026);
      effects.workstation(desk, hood, sticker, side);
      cylinder(desk,side<0?rose:sky,-.79*side,.874,.551,.082,.236);
      for(let i=0;i<3;i++) {
        const pencil=cylinder(desk,[gold,coral,fern][i],-.79*side+.041*(i-1),1.052,.551,.015,.293);
        pencil.rotation.z=.126*(1-i);
      }
    }
  }

  function deskSeat(side) {
    return [5.807 + side * (portrait ? 1.405 : 1.605), .818, -side * (portrait ? .275 : .348)];
  }
  function furnish(id, build, x, z, targetX, targetZ) {
    const first = root.children.length;
    build();
    layout.turn(id, first, x, z, targetX, targetZ);
  }
  shell();
  furnish('bed', bedroom, -6.15, -2.8, -6.79, -2.695);
  furnish('bath', bath, -1.35, -2.72, -1.14, -2.69);
  kitchen();
  furnish('books', library, -6.12, 2.26, -6.08, 2.24);
  furnish('sofa', lounge, -.54, 2.60, -.29, 2.24);
  furnish('desk', studio, 5.807, 2.678, 6, 2.29);
  effects.reading();

  const spots = layout.seats([
    { id: 'bed', name: 'Phòng ngủ', at: [-6.15, 1.39, -3.25],
      seats: [[-6.75, -3.425, 0], [-5.55, -3.425, 0]] },
    { id: 'bath', name: 'Phòng tắm', at: [-1.422, 1.982, -2.805],
      seats: [[-2.197, -3.043, .31], [-1.043, -3.043, -.31]], showerSeats,
      laundrySeats: [[.09, -3.174, -2.29], [-1.452, -3.174, 2.29]] },
    { id: 'kitchen', name: 'Nhà bếp', at: [3.121, 2.031, -2.637],
      seats: [[2.413, -2.716, 0], [3.829, -2.716, 0]],
      sinkSeat: portrait ? [2.04, -2.394, -halfPi] : [2.589, -3.55, Math.PI] },
    { id: 'dining', name: 'Bàn ăn', at: [6.926, 1.984, -2.767],
      seats: [[6.286, -3.025, .088], [7.566, -3.025, -.088]] },
    { id: 'books', name: 'Góc đọc sách', at: [-6.213, 1.979, 2.189],
      seats: readingChairs.map(({seat}) => [...seat]) },
    { id: 'sofa', name: 'Phòng khách', at: [-.54, 2.08, 1.1],
      seats: [[-1.25, 1.38, .18], [.17, 1.38, -.18]] },
    { id: 'desk', name: 'Bàn làm việc', at: [5.807, 1.438, 1.185],
      seats: sides.map(deskSeat) },
  ]);
  if (portrait) {
    // Keep each marker between the two new positions, above the furniture.
    for (const spot of spots) {
      const [a, b] = spot.seats;
      spot.at = [(a[0] + b[0]) / 2, spot.at[1], (a[1] + b[1]) / 2];
    }
  }

  // The maker's bench occupies the front of the studio in both orientations.
  const bench = makeWeldingBench(portrait);
  root.add(bench.root);
  spots.push(bench.spot);
  const perches = {
    sofa: {
      catBed: layout.point('sofa', basket.clone()),
      rightSeat: layout.point('sofa', new THREE.Vector3(.60,.50,1.24)),
      entryIdx: portrait ? 10 : 4,
      y: 0.49,
      yaw: portrait ? halfPi : 0,
      points: [
        layout.point('sofa', new THREE.Vector3(-1.18, 0, 1.22)),
        layout.point('sofa', new THREE.Vector3(-0.54, 0, 1.22)),
        layout.point('sofa', new THREE.Vector3(0.10, 0, 1.22)),
      ],
    },
    // The couple settles to the right, leaving the left corner for Cofi.
    foot: {
      entryIdx: 14, y: .59, yaw: portrait ? halfPi : 0,
      points: [layout.point('bed', new THREE.Vector3(-7.045, 0, -3.00))],
    },
    bed: {
      entryIdx: 14,
      y: 0.568,
      yaw: portrait ? halfPi : 0,
      points: [
        layout.point('bed', new THREE.Vector3(-6.85, 0, -2.90)),
        layout.point('bed', new THREE.Vector3(-5.45, 0, -2.90)),
      ],
    },
  };
  if (portrait) {
    // The seated characters hide the passage behind their desks in this view.
    perches.cabinet = {
      entryIdx: 0, y: 1, yaw: halfPi,
      points: [layout.point('desk', new THREE.Vector3(5.735, 0, .051))],
    };
  }
  const { cofi, update: roam } = createCofi(portrait, perches);
  root.add(cofi);
  // Small floor dust/paper clusters placed at the 4 cleaning stops, swept clean as cleaners pass.
  const cleanPlan = CLEAN_PLANS[portrait ? 'portrait' : 'landscape'];
  const cleanStops = CLEAN_ROUTES[portrait ? 'portrait' : 'landscape'].stops;
  const crumbOffsets = [
    [-0.14, 0.12, 0.13, 0.04, 0.11, 0.3],
    [0.15, 0.18, 0.11, 0.038, 0.09, 1.4],
    [0.02, -0.14, 0.12, 0.042, 0.1, 2.2],
    [-0.18, -0.06, 0.09, 0.034, 0.08, 0.9],
  ];
  const trash = cleanStops.map((stop, idx) => {
    const cluster = new THREE.Group();
    cluster.position.set(stop[0], 0.025, stop[1]);
    cluster.userData.dynamic = true;
    cluster.visible = false;
    crumbOffsets.forEach(([ox, oz, sx, sy, sz, ry], k) => {
      const m = new THREE.Mesh(
        cube,
        new THREE.MeshLambertMaterial({ color: (idx + k) % 2 ? 0xfff3d6 : 0xc8b8a6 })
      );
      m.position.set(ox, sy * 0.5, oz);
      m.scale.set(sx, sy, sz);
      m.rotation.y = ry + idx * 0.7;
      m.castShadow = false;
      m.receiveShadow = true;
      m.userData.dynamic = true;
      cluster.add(m);
    });
    root.add(cluster);
    return cluster;
  });
  function update(t, players, weather) {
    effects.update(t, players);
    bench.update(t, players);
    const cleaners = [];
    if (players?.ppa?.action === 'clean') cleaners.push(0);
    if (players?.tbv?.action === 'clean') cleaners.push(1);
    const states = cleaners.map((i) => ({ i, state: cleanState(portrait, t, i) }));
    roam(t, players, states.map(({ state }) => ({ x: state.x, z: state.z })), weather);
    for (let s = 0; s < trash.length; s++) {
      if (!states.length) {
        trash[s].visible = false;
        continue;
      }
      let level = 1;
      const stopStart = cleanPlan.legs[s].start;
      for (const { i, state } of states) {
        let playerLevel;
        if (state.stopIndex === s && state.sweeping) {
          playerLevel = Math.max(0, 1 - state.sweepFrac / 0.85);
        } else {
          const offset = i === 1 ? cleanPlan.totalDur / 2 : 0;
          const cycle = ((t + offset) % cleanPlan.totalDur + cleanPlan.totalDur) % cleanPlan.totalDur;
          const age = ((cycle - stopStart) % cleanPlan.totalDur + cleanPlan.totalDur) % cleanPlan.totalDur;
          if (age < CLEAN_SWEEP) {
            playerLevel = Math.max(0, 1 - age / (CLEAN_SWEEP * 0.85));
          } else if (age < CLEAN_SWEEP + 7.5) {
            playerLevel = 0;
          } else if (age < CLEAN_SWEEP + 12.5) {
            playerLevel = (age - (CLEAN_SWEEP + 7.5)) / 5;
          } else {
            playerLevel = 1;
          }
        }
        level = Math.min(level, playerLevel);
      }
      trash[s].visible = level > 0.02;
      if (trash[s].visible) trash[s].scale.setScalar(level);
    }
  }
  styling.setDecor(decor);
  const tvPoint = layout.point('sofa', new THREE.Vector3(-.54,.45,4.86)).toArray();
  // Marker anchors share room transforms with their models. The fridge stays
  // in its corner even when the island turns towards a portrait camera.
  const furnitureSpots = [
    { id:'fridge', at:[1.351,1.12,-4.238] },
    { id:'kitchen', at:layout.point('kitchen',new THREE.Vector3(3.121,.73,-1.94)).toArray() },
    { id:'bed', at:layout.point('bed',new THREE.Vector3(-6.15,.56,-3.425)).toArray() },
    { id:'sofa', at:layout.point('sofa',new THREE.Vector3(-.54,.69,1.04)).toArray() },
    { id:'plant', at:layout.point('sofa',new THREE.Vector3(loungePlant[0],.97,loungePlant[1])).toArray() },
    { id:'chairs', at:layout.point('books',new THREE.Vector3(-6.213,.62,2.189)).toArray() }
  ];
  return { root, spots, furnitureSpots, cofi, update, tvPoint, setDecor:styling.setDecor };
}
