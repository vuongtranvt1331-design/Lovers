import * as T from './three.module.js';

const fur = 0x34313c, cream = 0xfff5dd, pink = 0xff9d91, nose = 0xeb787b;

// Ordered waypoints through open doorways and around the coffee table.
// Stop only in places with enough space to turn and stretch out.
const landscapeRoute = [
  [2.65, -.83], [2.59, .5], [2.49, 1.25], [2, 1.8],
  [1.43, 2.35], [1.18, 3.4], [.56, 3.67], [-1.8, 3.67],
  [-2.64, 3.32], [-2.87, 2.05], [-3.76, 1.3], [-4.04, .22],
  [-4.04, -1.32], [-5.57, -1.32], [-6.85, -1.32],
];
const portraitRoute = [
  // The rotated computers leave a clear aisle between the TV and the studio.
  [2.45, 1.902], [2.45, 1.571], [2.45, 1.194], [2.45, .841],
  [2.42, .566], [2.31, .289], [2, .116], [1.32, .052],
  [1.28, -.02], [.12, .045], [-1.15, .047], [-3.94, -.013],
  [-4.04, -1.32], [-4.12, -2.72], [-4.41, -3.91],
];
const stops = [0, 2, 4, 9, 10, 14];
const sofa = 4;
const spawnPoints = [2, sofa, 9, 10];

export function createCofi(portrait = false) {
  const route = portrait ? portraitRoute : landscapeRoute;
  const cofi = new T.Group();
  cofi.name = 'Cofi';
  const materials = new Map();
  const sphere = new T.SphereGeometry(1, 14, 10);
  const ear = new T.ConeGeometry(1, 1, 5);
  const branch = (parent, x, y, z) => {
    const g = new T.Group();
    parent.add(g);
    g.position.set(x, y, z);
    return g;
  };
  function part(parent, color, x, y, z, w, h, d, geo = sphere) {
    if (!materials.has(color)) materials.set(color, new T.MeshLambertMaterial({ color }));
    const m = new T.Mesh(geo, materials.get(color));
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    parent.add(m);
    return m;
  }
  function curve(parent, color, radius, points) {
    const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
    part(parent, color, 0, 0, 0, 1, 1, 1, new T.TubeGeometry(path, 8, radius, 6));
  }

  const shade = new T.Mesh(new T.CircleGeometry(1, 20),
    new T.MeshBasicMaterial({ color: 0x3e2734, transparent: true, opacity: .23, depthWrite: false }));
  shade.rotation.x = -Math.PI / 2;
  shade.scale.set(.33, .51, 1);
  cofi.add(shade);
  const chest = branch(cofi, 0, .34, -.055);
  part(chest, fur, 0, 0, 0, .246, .228, .38);
  part(chest, cream, 0, -.02, .208, .197, .209, .22);
  const head = branch(chest, 0, .219, .302);
  part(head, fur, 0, 0, 0, .349, .292, .292);
  part(head, cream, 0, -.084, .161, .278, .171, .144);
  part(head, cream, 0, .019, .238, .083, .182, .063);
  const eyes = [], ears = [], paws = [], whiskers = [];
  for (const s of [-1, 1]) {
    const e = branch(head, s * .223, .247, -.013);
    ears.push(e);
    e.rotation.z = -s * .285;
    part(e, fur, 0, 0, 0, .153, .277, .15, ear);
    part(e, pink, 0, .016, .057, .087, .18, .086, ear);
    const eye = branch(head, s * .139, .014, .27);
    eyes.push(eye);
    part(eye, 0xffd177, 0, 0, 0, .067, .082, .031);
    part(eye, 0x151321, 0, .007, .016, .049, .069, .029);
    part(eye, 0xffffff, -.019, .042, .045, .017, .019, .01);
    part(head, pink, s * .207, -.073, .252, .048, .021, .015);
    curve(head, fur, .01, [[0, -.086, .31], [s * .041, -.126, .306], [s * .086, -.103, .294]]);
    for (const j of [-1, 1]) {
      const whisker = part(head, cream, s * .322, -.086 + j * .037, .216, .131, .011, .011);
      whisker.rotation.z = s * j * .138;
      whiskers.push(whisker);
    }
    for (const f of [-1, 1]) {
      const paw = branch(cofi, s * .128, 0, f * .215 - .05);
      part(paw, fur, 0, .168, 0, .09, .158, .105);
      part(paw, cream, 0, .065, .024, .094, .073, .119);
      paws.push({ paw, f, phase: s * f });
    }
  }
  part(head, nose, 0, -.063, .31, .048, .032, .026);
  const tail = branch(chest, 0, .017, -.303);
  curve(tail, fur, .071, [[0, 0, 0], [0, .093, -.142], [0, .286, -.19], [.041, .458, -.172]]);
  curve(tail, cream, .072, [[.041, .458, -.172], [.107, .544, -.144], [.208, .551, -.119]]);
  part(tail, cream, .208, .551, -.119, .073, .074, .073);
  cofi.traverse(node => { node.userData.dynamic = true; });

  let at = spawnPoints[Math.floor(Math.random() * spawnPoints.length)];
  let destination = at, pause = 3.2, lying = false;
  let last = 0, phase = 0, down = 0, yaw = -.25;
  cofi.position.set(route[at][0], .042, route[at][1]);
  cofi.rotation.y = yaw;
  head.rotation.x = -.46;

  function update(t, players) {
    const dt = T.MathUtils.clamp(t - last, 0, .1);
    last = t;
    if (players.ppa.action === 'cofi') {
      cofi.visible = false;
      return;
    }
    if (!cofi.visible) {
      cofi.visible = true;
      at = destination = sofa;
      cofi.position.set(route[sofa][0], .042, route[sofa][1]);
      yaw = -.25;
      down = 0;
      pause = 2.6;
      lying = false;
    }
    if (at === destination && (pause -= dt) <= 0) {
      const choices = stops.filter(i => i !== at);
      destination = choices[Math.floor(Math.random() * choices.length)];
      lying = false;
    }
    const p = cofi.position;
    const inAisle = portrait && p.x > 2.16 && p.z > .3;
    let stride = 0, targetYaw = inAisle ? 0 : -.26;
    if (at !== destination) {
      const next = at + Math.sign(destination - at);
      const [x, z] = route[next];
      const dx = x - p.x, dz = z - p.z;
      targetYaw = Math.atan2(dx, dz);
      // Turn before moving, so a reversal never looks like walking backwards.
      if (down < .1 && Math.cos(yaw - targetYaw) > .85) {
        const length = Math.hypot(dx, dz);
        const step = Math.min(length, dt * 1.06);
        phase += step * 10.6;
        stride = 1;
        if (step >= length) {
          p.x = x;
          p.z = z;
          at = next;
          if (at === destination) {
            lying = Math.random() < .43;
            pause = (lying ? 6 : 2) + Math.random() * 4;
          }
        } else {
          p.x += dx * step / length;
          p.z += dz * step / length;
        }
      }
    }
    const angle = Math.atan2(Math.sin(targetYaw - yaw), Math.cos(targetYaw - yaw));
    yaw += T.MathUtils.clamp(angle, -dt * 5, dt * 5);
    cofi.rotation.y = yaw;
    down = T.MathUtils.damp(down, lying ? 1 : 0, 5, dt);
    chest.position.y = .34 - down * .127 + Math.sin(t * 3.2) * .009 + Math.abs(Math.sin(phase)) * .028 * stride;
    head.position.y = .219 - .126 * down;
    head.rotation.x = -.46 + .26 * down + Math.cos(phase * 2) * stride * .048;
    head.rotation.y = Math.sin(t * 1.65) * (stride ? .08 : inAisle ? .12 : .31);
    head.rotation.z = Math.sin(t * 1.93) * .092 + .18 * down;
    // Tuck the neck and tail while turning in the narrow passage.
    const tuck = inAisle ? Math.abs(Math.sin(yaw)) : 0;
    for (const whisker of whiskers) whisker.rotation.y = inAisle ? Math.sign(whisker.position.x) * .94 : 0;
    head.position.z = .302 - .14 * tuck;
    tail.position.z = -.303 + .147 * tuck;
    tail.rotation.z = Math.sin(t * 3) * (inAisle ? .18 : .44) + (inAisle ? .72 : 1.48) * down;
    tail.rotation.y = Math.cos(t * 2.33) * .24;
    const twitch = Math.max(0, Math.cos(t * 1.32)) ** 32 * Math.sin(t * 26);
    ears[0].rotation.z = .285 + .22 * twitch;
    ears[1].rotation.z = -.285 - .11 * twitch;
    for (const eye of eyes) eye.scale.y = Math.max(.09, Math.min(1 - down, (1 + Math.cos(t * 1.93)) * 18));
    for (const { paw, phase: sign, f } of paws) {
      paw.position.z = .215 * f - .05 + Math.sin(phase) * sign * stride * .099 + f * down * .061;
      paw.position.y = Math.max(0, Math.cos(phase) * sign) * stride * .081;
      paw.scale.y = 1 - .4 * down;
    }
  }
  return { cofi, update };
}
