import * as THREE from 'three';
import {RoundedBoxGeometry} from './RoundedBoxGeometry.js';
import {createGardenMilestones} from './gardenMilestones.js';

const bark = 0x894734, oak = 0xd98348, honey = 0xfab65c, canvas = 0xffefc7;
const iron = 0x334353, sage = 0x398976, orange = 0xe46a3f, red = 0xc94f3e;
const tau = Math.PI * 2;
const sides = [-1, 1];

// One soft falloff texture is shared by the light bulbs, fire and lanterns.
function glowTexture() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const dx = (i % size + .5) / size - .5;
    const dy = (Math.floor(i / size) + .5) / size - .5;
    const alpha = Math.max(0, 1 - 2 * Math.hypot(dx, dy)) ** 2.4;
    data.set([255, 255, 255, Math.round(255 * alpha)], i * 4);
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function buildCamp() {
  const root = new THREE.Group();
  root.name = 'Campsite';
  const materials = new Map();
  const cube = new THREE.BoxGeometry();
  const round = new THREE.CylinderGeometry(1, 1, 1, 12);
  const stone = new THREE.DodecahedronGeometry();
  const leaf = new THREE.IcosahedronGeometry();
  const up = new THREE.Vector3(0, 1, 0);
  let seed = 8431;
  function random() {
    seed = seed * 16807 % 2147483647;
    return seed / 2147483647;
  }
  function group(x, z, yaw = 0) {
    const node = new THREE.Group();
    node.position.set(x, 0, z);
    node.rotation.y = yaw;
    root.add(node);
    return node;
  }
  function part(geometry, color, x, y, z, w, h, d, parent = root) {
    if (!materials.has(color)) materials.set(color, new THREE.MeshLambertMaterial({color}));
    const obj = new THREE.Mesh(geometry, materials.get(color));
    obj.position.set(x, y, z);
    obj.scale.set(w, h, d);
    obj.castShadow = h > .08;
    obj.receiveShadow = true;
    parent.add(obj);
    return obj;
  }
  const box = (...args) => part(cube, ...args);
  const rock = (...args) => part(stone, ...args);
  const disk = (color, x, y, z, r, h, parent) => part(round, color, x, y, z, r, h, r, parent);
  function cushion(color, x, y, z, w, h, d, radius, parent) {
    return part(new RoundedBoxGeometry(w, h, d, 1, radius), color, x, y, z, 1, 1, 1, parent);
  }
  function pole(color, a, b, r, parent) {
    const start = new THREE.Vector3(...a);
    const delta = new THREE.Vector3(...b).sub(start);
    const center = start.addScaledVector(delta, .5);
    const obj = disk(color, center.x, center.y, center.z, r, delta.length(), parent);
    obj.quaternion.setFromUnitVectors(up, delta.normalize());
  }
  function patch(color, x, z, w, d, y = .003) {
    const obj = part(round, color, x, y, z, w, .006, d);
    obj.rotation.y = random() * .3;
    return obj;
  }
  function moving(obj) {
    obj.userData.dynamic = true;
    obj.frustumCulled = false;
    root.add(obj);
    return obj;
  }

  const lights = [];
  const lanterns = [];
  function lantern(x, y, z) {
    disk(iron, x, y + .066, z, .163, .133);
    disk(iron, x, y + .465, z, .173, .076);
    disk(iron, x, y + .525, z, .105, .092);
    for (const side of sides) {
      pole(iron, [x + side * .14, y + .116, z], [x + side * .14, y + .431, z], .015);
      pole(iron, [x + side * .119, y + .515, z], [x, y + .687, z], .011);
    }
    const glass = moving(new THREE.Mesh(round, new THREE.MeshBasicMaterial({color:0xffdf77})));
    glass.position.set(x, y + .279, z);
    glass.scale.set(.13, .309, .13);
    lights.push([x, y + .279, z, 1.5]);
    lanterns.push(glass);
  }

  // The turf gently rounds off into the shared yard, with a level centre for the bonsai.
  cushion(0xa1cd79, 0, -.212, 0, 18.45, .418, 10.45, .208);
  // Soft hills above the orchard and a path to the gate on tall screens.
  const hillShape = new THREE.IcosahedronGeometry(1,1);
  for(let i=0;i<9;i++) {
    const hill=part(hillShape,[0x80b58a,0x6ca788,0x8bb88a][i%3],
      -12+i*3,-.746,-14.3-2.1*Math.sin(i*2.72),4.85,3.26+Math.sin(i),4.472);
    hill.castShadow=false;
  }
  for(let i=0;i<15;i++){
    const z=6.728+i*.677, x=(i%2-.5)*.336+1.103*Math.sin(i*.37);
    part(round,i%2 ? 0xffedc1:0xffe2a5,x,-.193,z,.509,.087,.299).rotation.y=.31*Math.sin(i);
    for (const sign of sides) {
      const offset=x+sign*(1.939+.375*Math.sin(i*2.83+sign));
      rock(i%2 ? 0x78ad5a:0x7ab86e,offset,-.102,z,.641,.423,.519);
      for(let j=0;j<4;j++) {
        rock([0xfba2ad,0xffdda3,0xfff0c2,0xe87c83][j],offset+.252*Math.sin(i+j),
          .218,z+.196*Math.cos(i+j),.115,.111,.131);
      }
    }
  }
  for (let i = 0; i < 188; i++) {
    const x = random() * 17.7 - 8.85, z = random() * 9.68 - 4.84;
    if (Math.hypot(x, z) < 2.58) continue;
    patch(i % 2 ? 0x8bcb61 : 0xb0e27b, x, z, random() * .21 + .072, .081);
  }
  const moss = [0x39885d, 0x5cae51, 0x76bc56, 0x529e5b];
  const stones = [0xc2ae99, 0x9c9088, 0xe1cdb2, 0xb6a68d];
  const blooms = [0xffcd3b, 0xff8374, 0xfffbe3, 0xeb82a5];
  function border(x, z, size) {
    patch(0x7cbd52, x, z, .99 * size, .739 * size);
    for (let i = 0; i < 4; i++) {
      const r = (.32 + random() * .26) * size;
      rock(moss[i], x + size * (random() - .5), r * .5, z + size * (random() - .5) * .68,
        r * 1.17, r * (1 + .42 * random()), r).rotation.y = i;
    }
    for (let i = 0; i < 8; i++) {
      const fx = x + (random() - .5) * 1.37 * size;
      const fz = z + (.19 + random() * .5) * size;
      rock(moss[i % 4], fx, .167, fz, .178, .24, .174);
      rock(blooms[Math.floor(random() * 4)], fx, .356 + .053 * random(), fz, .126, .13, .117);
    }
  }
  for (let i = 0; i < 11; i++) border(-8.17 + i * 1.63, -4.72, .97 + .51 * random());
  for (const side of sides) {
    for (let i = 0; i < 5; i++) border(8.69 * side, -3.31 + i * 1.62, 1.16);
    border(side * 7.81, 4.22, .92);
    border(side * 6.32, 4.45, .85);
    border(side * 2.34, 4.36, .78);
    for (let i = 0; i < 9; i++) {
      const r = .075 + .158 * random();
      rock(stones[i % 4], side * (2.21 + random() * .75), .35 * r, (random() - .5) * 3.49,
        r, r * .803, r * .885);
    }
  }
  // Sandstone footpaths line up with the two gates outside the campsite.
  for (const side of sides) {
    for (let i = 0; i < 5; i++) {
      const x = side * (4.11 - .482 * i) + .148 * Math.sin(i * 1.9);
      const z = 4.834 - .699 * i;
      part(round, i % 2 ? 0xffedc1 : 0xffe2a5, x, .016, z, .539, .071, .273)
        .rotation.y = -side * (.27 + random() * .36);
    }
  }
  // A curved stone border leaves open space around the pot and its roots.
  for (let i = 0; i < 23; i++) {
    const a = tau * i / 23;
    if (Math.cos(a) > .36) continue;
    const x = Math.sin(a) * 2.34, z = Math.cos(a) * 2.34;
    rock(stones[(i + 2) % 4], x, .056, z, .32, .132, .211).rotation.y = a;
  }

  // Pitched canvas tent and a pair of bedrolls visible inside its open front.
  const tent = group(-5.732, -2.221, .295);
  const roofWidth = 1.995, roofHeight = 2.524;
  const slope = Math.hypot(roofWidth, roofHeight);
  const pitch = Math.atan2(roofHeight, roofWidth);
  box(bark, 0, .048, 0, 3.94, .084, 3.342, tent);
  box(0xf1b265, 0, .103, 0, 3.73, .059, 3.18, tent);
  const end = new THREE.BufferGeometry();
  end.setAttribute('position', new THREE.Float32BufferAttribute([
    -roofWidth, 0, 0, roofWidth, 0, 0, 0, roofHeight, 0
  ], 3));
  end.computeVertexNormals();
  part(end, 0xba5337, 0, .061, -1.62, 1, 1, 1, tent);
  for (const side of sides) {
    const cx = side * roofWidth / 2, cy = roofHeight / 2 + .091;
    const angle = -side * pitch;
    box(0xffb53e, cx, cy, 0, slope, .108, 3.471, tent).rotation.z = angle;
    for (const z of [-1.67, -.876, .908, 1.677]) {
      box(Math.abs(z) > 1.5 ? red : 0xffcd6a, cx, cy, z, slope + .023, .149, .122, tent).rotation.z = angle;
    }
    box(orange, side * 1.844, .286, .034, .61, .134, 3.512, tent).rotation.z = angle;
    pole(honey, [side * roofWidth, .064, 1.704], [-side * .142, 2.791, 1.704], .064, tent);
    for (const sz of [-1, 1]) {
      const fixed = [side * 2.399, .071, sz * 1.803];
      pole(canvas, [side * 1.294, 1.063, sz * 1.313], fixed, .019, tent);
      disk(bark, fixed[0], .096, fixed[2], .065, .192, tent);
    }
    cushion(side === 1 ? sage : red, side * .575, .227, .073, 1.022, .199, 2.495, .099, tent);
    cushion(canvas, side * .575, .369, -.678, .818, .234, .583, .114, tent);
    for (const z of [.82, 1.004]) box(canvas, side * .575, .329, z, .924, .012, .076, tent);
    const fold = disk(canvas, side * 1.193, 1.037, 1.707, .132, 1.966, tent);
    fold.rotation.z = side * .612;
    disk(red, side * 1.19, 1.04, 1.707, .149, .159, tent).rotation.z = side * .612;
  }
  pole(bark, [0, 2.613, -1.799], [0, 2.613, 1.895], .053, tent);
  const pennant = new THREE.BufferGeometry();
  pennant.setAttribute('position', new THREE.Float32BufferAttribute([
    -.198,0,0, 0,-.376,0, .198,0,0
  ], 3));
  pennant.computeVertexNormals();
  function garland(a, b, count, sag, flags = false) {
    let last = a;
    for (let i = 1; i <= count; i++) {
      const u = i / count;
      const x = THREE.MathUtils.lerp(a[0], b[0], u);
      const y = THREE.MathUtils.lerp(a[1], b[1], u) - 4 * sag * u * (1 - u);
      const z = THREE.MathUtils.lerp(a[2], b[2], u);
      const next = [x, y, z];
      pole(iron, last, next, .019);
      last = next;
      if (i === count) continue;
      if (flags && i % 2 === 0) {
        part(pennant, [orange, sage, canvas, 0xf3b947][i / 2 % 4], x, y, z, 1, 1, 1);
      } else {
        disk(iron, x, y - .054, z, .05, .131);
        lights.push([x, y - .168, z, .879]);
      }
    }
  }
  const posts = [[-8.37, 2.922, .611], [-3.248, 3.175, -3.869], [2.836, 3.081, -3.987],
    [7.883, 3.238, -3.643], [7.948, 2.676, 1.59]];
  for (const [x, y, z] of posts) {
    disk(bark, x, y * .5, z, .074, y + .235);
    disk(honey, x, y + .122, z, .103, .087);
    disk(iron, x, .113, z, .128, .222);
  }
  garland(posts[0], posts[1], 13, .359);
  garland(posts[1], posts[2], 12, .49);
  garland(posts[2], posts[3], 11, .654, true);
  garland(posts[3], posts[4], 9, .386);
  lantern(-3.711, .01, -.592);

  // 2x trophy pedestals (Bronze: 365 days, Silver, Gold) in front of the tent.
  const trophies = group(-5.65, 2.062, -.214);
  const unlocked365 = Date.now() >= new Date('2027-01-01T00:00:00+07:00').getTime();
  const rimGeo = new THREE.TorusGeometry(0.34, 0.032, 8, 20);
  const handleGeo = new THREE.TorusGeometry(0.15, 0.035, 8, 14, Math.PI);
  const pedestals = [
    { x: -1.18, z: 0.08, w: 1.02, h: 0.98, d: 1.02, capW: 1.14, capD: 1.14, color: 0xcd7f32, unlocked: unlocked365 },
    { x: 0, z: -0.18, w: 1.06, h: 1.32, d: 1.06, capW: 1.18, capD: 1.18, color: 0xd9e2ec, unlocked: false },
    { x: 1.18, z: 0.08, w: 1.02, h: 1.12, d: 1.02, capW: 1.14, capD: 1.14, color: 0xffd24c, unlocked: false },
  ];
  for (const p of pedestals) {
    box(0x8c7b6b, p.x, p.h / 2, p.z, p.w, p.h, p.d, trophies);
    box(0xe8dcc8, p.x, p.h + 0.07, p.z, p.capW, 0.14, p.capD, trophies);
    const mat = new THREE.MeshLambertMaterial({
      color: p.color,
      transparent: !p.unlocked,
      opacity: p.unlocked ? 1 : 0.42
    });
    const cup = new THREE.Group();
    cup.position.set(p.x, p.h + 0.14, p.z);
    const base = new THREE.Mesh(round, mat);
    base.position.y = 0.04;
    base.scale.set(0.30, 0.08, 0.30);
    const stem = new THREE.Mesh(round, mat);
    stem.position.y = 0.25;
    stem.scale.set(0.14, 0.34, 0.14);
    const bowl = new THREE.Mesh(round, mat);
    bowl.position.y = 0.62;
    bowl.scale.set(0.34, 0.44, 0.34);
    const rim = new THREE.Mesh(rimGeo, mat);
    rim.position.y = 0.84;
    rim.rotation.x = Math.PI / 2;
    cup.add(base, stem, bowl, rim);
    for (const side of sides) {
      const handle = new THREE.Mesh(handleGeo, mat);
      handle.position.set(side * 0.31, 0.64, 0);
      handle.rotation.z = -side * Math.PI / 2;
      cup.add(handle);
    }
    cup.traverse(m => { m.userData.dynamic = true; m.castShadow = p.unlocked; });
    trophies.add(cup);
  }
  lantern(-7.55, .047, 1.65);

  // Folding chairs face the warm stone fire pit. The log ends show the lighter cut grain.
  const fireX = 5.51, fireZ = 1.046;
  patch(0xd0a262, fireX, fireZ, 1.928, 1.652);
  patch(0x724b3c, fireX, fireZ, 1.026, .994, .012);
  for (let i = 0; i < 14; i++) {
    const a = tau * i / 14;
    rock(stones[i % 4], fireX + Math.sin(a) * 1.064, .18, fireZ + Math.cos(a) * 1.055,
      .326, .241 + random() * .117, .252).rotation.y = a;
  }
  for (const s of sides) {
    const chair = group(fireX + s * 1.353, -1.031, -s * .49);
    const fabric = s === 1 ? orange : sage;
    for (const d of sides) {
      const x = d * .557;
      pole(bark, [x,.013,.533], [x,.713,-.504], .052, chair);
      pole(bark, [x,.013,-.544], [x,.713,.514], .052, chair);
      pole(iron, [x,.517,-.29], [x,1.426,-.61], .041, chair);
      box(honey, x, .737, .009, .13, .072, 1.109, chair);
    }
    cushion(fabric, 0, .482, .013, 1.091, .136, .831, .062, chair);
    box(fabric, 0, .951, -.454, 1.136, .921, .112, chair).rotation.x = -.327;
    for (const h of [1.162, 1.276]) box(canvas, 0, h, -.473 - (h - 1.162) * .339,
      1.078, .043, .024, chair).rotation.x = -.327;
    const x = fireX + s * .337, z = fireZ + s * .343;
    pole(bark, [fireX - .649, .284, z], [fireX + .649, .284, z], .144);
    pole(honey, [fireX - .662, .284, z], [fireX + .662, .284, z], .109);
    pole(bark, [x, .551, fireZ - .654], [x, .551, fireZ + .654], .144);
    pole(honey, [x, .551, fireZ - .667], [x, .551, fireZ + .667], .109);
  }
  lantern(5.533, .008, -1.628);
  lantern(3.888, .008, 3.386);

  // Keep the warm lights in a handful of instanced draws over the cached scenery.
  const glow = glowTexture();
  const stamp = new THREE.Object3D();
  const bulbs = moving(new THREE.InstancedMesh(stone, new THREE.MeshBasicMaterial({color:0xffec95}), lights.length));
  const haloMaterial = new THREE.MeshBasicMaterial({
    map:glow, color:0xffb743, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending
  });
  const halos = moving(new THREE.InstancedMesh(new THREE.PlaneGeometry(), haloMaterial, lights.length));
  lights.forEach(([x,y,z,size], i) => {
    stamp.position.set(x, y, z);
    stamp.scale.setScalar(.097);
    stamp.rotation.set(0,0,0);
    stamp.updateMatrix();
    bulbs.setMatrixAt(i, stamp.matrix);
    stamp.scale.setScalar(size);
    stamp.rotation.x = -.68;
    stamp.updateMatrix();
    halos.setMatrixAt(i, stamp.matrix);
  });
  const groundLight = moving(new THREE.Mesh(new THREE.PlaneGeometry(6.573, 5.437), haloMaterial.clone()));
  groundLight.position.set(fireX,.073,fireZ);
  groundLight.rotation.x = -Math.PI / 2;
  const tentLight = moving(new THREE.Mesh(new THREE.PlaneGeometry(4.74, 3.97), haloMaterial.clone()));
  tentLight.position.set(-5.315, .429, -.983);
  tentLight.rotation.x = -Math.PI / 2;
  const fireGlow = moving(new THREE.Mesh(new THREE.PlaneGeometry(3.771,3.771), haloMaterial.clone()));
  fireGlow.position.set(fireX, .951, fireZ + .399);
  fireGlow.rotation.x = -.68;
  const tongues = [];
  const flame = new THREE.LatheGeometry([
    new THREE.Vector2(0, -.5), new THREE.Vector2(.83, -.41), new THREE.Vector2(1, -.23),
    new THREE.Vector2(.92, -.088), new THREE.Vector2(.53, .138),
    new THREE.Vector2(.291, .305), new THREE.Vector2(0, .5)
  ], 8);
  const vertices = flame.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const bend = .59 * Math.sin(vertices.getY(i) * 7 + .8);
    vertices.setX(i, vertices.getX(i) + bend);
  }
  for (let i = 0; i < 7; i++) {
    const angle = tau * i / 7;
    const color = [0xff7426, 0xffb932, 0xff9939, 0xffde66, 0xff7418, 0xffcd52, 0xff8c22][i];
    const mesh = moving(new THREE.Mesh(flame,new THREE.MeshBasicMaterial({color})));
    mesh.position.set(fireX + .243 * Math.sin(angle), .947, fireZ + .25 * Math.cos(angle));
    tongues.push(mesh);
  }
  const sparks = moving(new THREE.InstancedMesh(leaf, new THREE.MeshBasicMaterial({color:0xffce64}), 12));
  const milestones = createGardenMilestones(root, glow);
  let night = false;
  function setNight(value) {
    night = value;
    bulbs.material.color.set(value ? 0xfff4aa : 0xffd364);
    for (const light of lanterns) light.material.color.set(value ? 0xffed9a : 0xffca47);
    haloMaterial.opacity = value ? .87 : .17;
    tentLight.material.opacity = value ? .61 : .094;
  }
  function update(t) {
    milestones.update(t, night);
    const flicker = Math.sin(t * 5.71) * .067 + Math.sin(t * 11.92) * .042;
    groundLight.material.opacity = (night ? .93 : .233) * (1 + flicker);
    fireGlow.material.opacity = (night ? .8 : .31) * (1 + flicker);
    tongues.forEach((mesh,i) => {
      const height = .764 + (i % 3) * .159 + Math.sin(t * 6.94 + i * 2.357) * .159 + flicker;
      mesh.scale.set(.239, height, .239);
      mesh.position.y = .483 + height / 2;
      mesh.rotation.z = .168 * Math.sin(t * 4.61 + i * 2.51);
    });
    for (let i = 0; i < sparks.count; i++) {
      const u = (t * .7 + i * .627) % 1;
      stamp.position.set(fireX + Math.sin(i * 2.6 + u * 3) * .361 + u * .27, .882 + 1.52 * u, fireZ + Math.cos(i * 5) * .41);
      stamp.scale.setScalar(.039 * Math.sin(Math.PI * u));
      stamp.updateMatrix();
      sparks.setMatrixAt(i,stamp.matrix);
    }
    sparks.instanceMatrix.needsUpdate = true;
  }
  setNight(false);
  update(0);
  return {root, setNight, update, setStage: milestones.setStage};
}
