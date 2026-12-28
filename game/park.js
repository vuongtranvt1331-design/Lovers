import * as THREE from 'three';
import { workshop } from './places.js';
import { section } from './bonsai.js';

const cream = 0xfff0cb, porcelain = 0xfff9ef, ink = 0x34445c;
const oak = 0xd88950, honey = 0xf5ba69, walnut = 0x884933;
const pink = 0xff8b9b, gold = 0xffc548;
const tau = 2 * Math.PI;
const { sin, cos } = Math;
const radius = 2.61;
const turnX = 4.88, turnZ = .99;
const bend = radius * Math.PI / 2;
const straight = 2 * turnX;
const side = 2 * turnZ;
const halfLap = straight + side + 2 * bend;
const lap = 2 * halfLap;

// Use a shared centerline distance so paired walkers stay alongside each other.
// The second half of the oval mirrors the first about the park center.
function sample(distance, offset) {
  const arc = ((distance + turnX) % lap + lap) % lap;
  const s = arc % halfLap;
  const sign = arc < halfLap ? 1 : -1;
  const r = radius + offset;
  let x, z, yaw;
  if (s < straight) {
    x = s - turnX;
    z = turnZ + r;
    yaw = Math.PI / 2;
  } else if (s < straight + bend) {
    const a = (s - straight) / radius;
    x = turnX + r * Math.sin(a);
    z = turnZ + r * Math.cos(a);
    yaw = Math.PI / 2 + a;
  } else if (s < straight + bend + side) {
    x = turnX + r;
    z = turnZ - (s - straight - bend);
    yaw = Math.PI;
  } else {
    const a = (s - straight - bend - side) / radius;
    x = turnX + r * Math.cos(a);
    z = -turnZ - r * Math.sin(a);
    yaw = Math.PI + a;
  }
  return { x: sign * x, z: sign * z, yaw: sign > 0 ? yaw : yaw + Math.PI };
}

export function routeAt(distance, lane) {
  return sample(distance, lane === 0 ? .64 : -.64);
}

export function parkWalkZ(x) {
  return -5.70 + .09 * Math.cos(x * .75);
}

export function onPath(x, z) {
  const dx = Math.max(0, Math.abs(x) - turnX);
  const dz = Math.max(0, Math.abs(z) - turnZ);
  return Math.abs(Math.hypot(dx, dz) - radius) <= 1.33;
}

export function parkSpotAt(x, z, portrait = false) {
  if (onPath(x, z)) return 'track';
  if (x < -2.2) return null; // The pond is scenery.
  if (x > 2.25) return 'gym';
  return (portrait ? x < -.18 : z < -.47) ? 'bench' : 'picnic';
}

function joggingTrack(root, box) {
  // Extrude each marking along exactly the same arcs as the moving figures.
  function strip(color, inner, outer, y, start = 0, length = lap) {
    const points = [], triangles = [];
    const steps = Math.ceil(length / .135);
    for (let i = 0; i <= steps; i++) {
      for (const offset of [inner, outer]) {
        const {x, z} = sample(start + length * i / steps, offset);
        points.push(x, y, z);
      }
      const k = i * 2;
      if (i > 0) triangles.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.setIndex(triangles);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({color}));
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  strip(0xf2c88e, -1.336, 1.336, .017);
  strip(0xcd806a, -1.26, 0, .032);
  strip(0xda8e71, 0, 1.26, .032);
  strip(cream, -1.228, -1.173, .037);
  strip(cream, 1.173, 1.228, .037);
  for (let i = 0; i < 48; i++) strip(cream, -.024, .024, .039, i * lap / 48, lap / 89);
  for (const direction of [-1, 1]) {
    for (const lane of [-.64, .64]) {
      const z = direction * (turnZ + radius + lane);
      for (const x of [-2.04, 3.46, 3.83]) {
        for (const s of [-1, 1]) {
          box(cream, direction * x, .042, z + s * .137, .084, .01, .379).rotation.y = -direction * s * .674;
        }
      }
    }
  }
  box(cream, -4.16, .043, 3.6, .094, .009, 2.386);
  for (let i = 0; i < 16; i++) {
    box(cream, -4.32 - (i % 2) * .126, .044, 2.487 + i * .148, .126, .009, .148);
  }
}

export function buildPark(portrait = false) {
  const {root, box, rounded, disk, rod, ball, tuft, legSet} = workshop();
  // Turn the furnishings in each clearing, keeping the surrounding running lanes fixed.
  // The quarter turn maps (x, z) to (z, -x) around the center of that clearing.
  function faceViewer(start, pivotX, centerX, ...spots) {
    if (!portrait) return;
    const group = new THREE.Group();
    group.add(...root.children.slice(start));
    group.position.set(centerX, 0, pivotX);
    group.rotation.y = Math.PI / 2;
    root.add(group);
    for (const spot of spots) {
      const [x, y, z] = spot.at;
      spot.at = [centerX + z, y, pivotX - x];
      spot.seats = spot.seats.map(([x, z, yaw]) => [centerX + z, pivotX - x, yaw + Math.PI / 2]);
    }
  }
  const grass = 0x9ccc79, bark = 0x925231;
  const grassTints = [0x549967, 0x8bc260, 0x3f8860];
  let seed = 39621;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function tree(x, z, scale, blossoms = false) {
    const colors = blossoms ? [0xe88293, 0xffbdba, 0xf3989f] : grassTints;
    disk(bark, x, .9 * scale, z, .19 * scale, 1.8 * scale);
    disk(bark, x, .13 * scale, z, .25 * scale, .26 * scale);
    for (const s of [-1, 1]) {
      rod(bark, [x, scale, z], [x + .72 * s * scale, 1.8 * scale, z], .108 * scale);
      ball(colors[s === 1 ? 0 : 2], x + s * .56 * scale, 1.94 * scale, z + .1 * scale,
        .87 * scale, .79 * scale, .91 * scale);
    }
    ball(colors[1], x, 2.49 * scale, z, 1.08 * scale, .972 * scale, 1.09 * scale);
    ball(colors[0], x + .1 * scale, 2 * scale, z + .64 * scale, .8 * scale, .7 * scale, .69 * scale);
    for(let i=0;i<6;i++) {
      const a=i*tau/6;
      ball(i%2 ? colors[1] : colors[0],x+.89*scale*cos(a),2.27*scale,z+.89*scale*sin(a),.414*scale,.438*scale,.464*scale);
      if(blossoms) ball(cream,x+.91*scale*cos(a),2.67*scale,z+.88*scale*sin(a),.091,.084,.092);
    }
    if (blossoms) {
      for (let i = 0; i < 17; i++) {
        const angle = random() * tau;
        const r = random() * .87;
        tuft(0xffd4d6, x + scale * Math.cos(angle) * r, scale * (2.3 + Math.sin(angle) * r),
          z + scale * (1.18 - r * .31), .11 * scale, .102 * scale, .115 * scale);
      }
    }
  }
  function flowerBed(x, z, width, count) {
    for (let i = 0; i < count; i++) {
      const fx = x + width * (random() - .5);
      const fz = z + .53 * (random() - .5);
      const fy = .14 + random() * .12;
      tuft(grassTints[i % 3], fx, fy * .54, fz, .17, fy, .14);
      tuft([0xff7094, 0xffcb3e, 0xfff5e1, 0xff8a4f][i % 4], fx, fy + .1, fz + .035, .12, .116, .11);
    }
  }
  function lamp(x, z) {
    disk(ink, x, .135, z, .18, .27);
    disk(ink, x, 1.11, z, .059, 1.98);
    disk(gold, x, 1.91, z, .1, .13);
    disk(ink, x, 2, z, .21, .13);
    disk(0xffedaa, x, 2.26, z, .2, .42);
    disk(ink, x, 2.5, z, .27, .075);
    disk(ink, x, 2.57, z, .17, .09);
    ball(ink, x, 2.69, z, .085, .1, .085);
  }

  box(grass, 0, -.16, 0, 18, .31, 10);
  // A flagstone path between the picket fence and the outer running lane.
  box(grass, 0, -.163, -5.77, 18.8, .309, 1.56);
  for (let i = 0; i < 22; i++) {
    const x = (i - 10.5) * .85;
    rounded(i % 3 ? 0xf4d5a0 : 0xffe4b7, x, -.044, parkWalkZ(x),
      .827, .093, .998, .043);
  }
  joggingTrack(root, box);
  for (let i = 0; i < 92; i++) {
    const x = random() * 17.75 - 8.875, z = random() * 9.7 - 4.85;
    if (!onPath(x, z)) tuft(i % 2 ? 0xb5dc76 : 0x85c558, x, -.004, z, .14, .013, .08);
  }
  tree(-8.706, -4.704, .774, true);
  tree(8.706, -4.704, .803);
  if (portrait) {
    tree(-1.58, 1.953, .706);
    tree(-1.58, -1.953, .706, true);
  } else {
    tree(-2.064, -1.411, .766);
    tree(2.098, -1.387, .762, true);
  }
  for (const s of [-1, 1]) {
    flowerBed(8.291 * s, 4.468, 1.03, 14);
    flowerBed(8.412 * s, -4.487, .62, 10);
    if (portrait) flowerBed(-1.52, 1.928 * s, .92, 11);
    else flowerBed(1.672 * s, -1.671, 1.1, 11);
    lamp(8.54 * s, s > 0 ? -3.44 : 3.44);
    for (let i = 0; i < 7; i++) {
      const x = s * (7.51 + i * .216);
      tuft(grassTints[i % 3], x, .153, 4.761, .22, .207, .211);
    }
  }
  flowerBed(-2.47, 1.824, .95, 11);
  flowerBed(2.546, 1.648, .6, 9);

  // A sugarcane-juice cart in the grass beyond the running lanes.
  const cartStart=root.children.length;
  const green=0x489f80;
  rounded(green,0,.521,0,1.291,.65,.762,.092);
  rounded(cream,0,.844,0,1.354,.103,.811,.046);
  for(const s of [-1,1]){
    disk(oak,s*.542,1.296,-.214,.043,1.035);
    for(const [color,r,z] of [[ink,.226,.352],[cream,.157,.398],[oak,.072,.435]])
      disk(color,s*.453,.221,z,r,.097).rotation.x=Math.PI/2;
    for(let i=0;i<2;i++){
      const x=s*(.127+i*.231);
      disk(i ? 0x9dc963 : 0xe48a42,x,1.051,.134,.094,.309);
      disk(cream,x,1.204,.134,.101,.048);
      disk(pink,x,1.292,.134,.017,.139).rotation.z=s*.17;
    }
  }
  for(let i=-3;i<=3;i++){
    const color=i%2 ? 0xf5bb53 : cream;
    rounded(color,i*.217,1.765,0,.22,.119,1.071,.042).rotation.x=.133;
    rounded(color,i*.217,1.613,.499,.22,.242,.109,.052);
  }
  const cart=new THREE.Group();
  cart.add(...root.children.slice(cartStart));
  rounded(0xf2d9ac,8.11,-.075,4.622,1.85,.175,1.474,.075);
  cart.position.set(8.11,.014,4.622);
  cart.rotation.y=portrait ? 1.31 : -.34;
  root.add(cart);

  const pebble=new THREE.IcosahedronGeometry(1,1);
  const birds=[-1,1].map((sign)=>{
    const bird=section(root);
    bird.add(pebble,0xae7249,0,.165,0,.168,.143,.127);
    bird.add(pebble,cream,.081,.142,0,.124,.112,.117);
    bird.add(pebble,0x8b5941,.104,.289,0,.109,.108,.119);
    bird.add(pebble,gold,.207,.267,0,.071,.032,.048);
    bird.add(pebble,0x815338,-.179,.17,0,.129,.048,.076,0,0,-.447);
    for(const i of [-1,1]) {
      bird.add(pebble,ink,.134,.303,.102*i,.023,.027,.019);
      bird.add(pebble,0x875637,-.039,.178,.097*i,.132,.076,.048);
    }
    const mesh=bird.finish();
    mesh.name='Sparrow';
    mesh.rotation.y=sign;
    return mesh;
  });
  const petals=new THREE.InstancedMesh(pebble,new THREE.MeshLambertMaterial({color:0xffc3bf}),21);
  const stamp=new THREE.Object3D();
  petals.userData.dynamic=true;
  petals.frustumCulled=false;
  root.add(petals);

  // Two seats on a wooden lookout, with an open view across the water.
  const pondStart = root.children.length;
  const lakeX = -4.08, lakeZ = -.683;
  function ellipse(color, x, y, z, rx, rz) {
    const surface = disk(color, x, y, z, 1, .019);
    surface.scale.set(rx, .019, rz);
    return surface;
  }
  ellipse(0x5abdac, lakeX, .012, lakeZ, 1.915, 1.425);
  ellipse(0x58d3d8, lakeX, .028, lakeZ, 1.827, 1.338);
  ellipse(0x42bdd0, lakeX, .047, lakeZ, 1.571, 1.089);
  for (let i = 0; i < 37; i++) {
    const angle = (i / 37) * tau;
    const x = lakeX + Math.cos(angle) * 1.824;
    const z = lakeZ + Math.sin(angle) * 1.334;
    if (z > -.03 && Math.abs(x - lakeX) < 1.47) continue;
    tuft([0xa99f90, 0xdacdb5, 0xb1a891][i % 3], x, .072, z, .14 + random() * .124,
      .107 + random() * .101, .11 + random() * .065);
  }
  for (let i = 0; i < 17; i++) {
    const angle = random() * tau, radius = Math.sqrt(random());
    ellipse(i % 3 ? 0x8fe4df : 0xc9f8eb, lakeX + radius * 1.51 * Math.cos(angle),
      .062, lakeZ + radius * 1.02 * Math.sin(angle), .105 + random() * .116, .018);
  }
  for (const [x,z] of [[-5.51,-.766],[-5.24,-.315],[-3.16,-1.371],[-2.824,-.542]]) {
    ellipse(0x56a765, x, .082, z, .201, .174);
    ellipse(0x78c161, x + .175, .086, z - .12, .131, .109);
    for (let i = 0; i < 5; i++) {
      ball(pink, x + .079 * Math.cos(i * tau / 5), .135, z + .079 * Math.sin(i * tau / 5), .067, .071, .068);
    }
    ball(gold, x, .178, z, .057, .055, .057);
  }
  function duck(size) {
    const group = new THREE.Group();
    ball(porcelain, 0, .12, 0, .313, .201, .195, group);
    ball(porcelain, .18, .342, 0, .174, .18, .168, group);
    ball(0xffa939, .361, .305, 0, .104, .045, .079, group);
    ball(cream, -.064, .14, .15, .165, .104, .064, group);
    for (const side of [-1, 1]) ball(ink, .253, .38, side * .141, .026, .032, .026, group);
    group.traverse(obj => { obj.userData.dynamic = true; });
    group.scale.setScalar(size);
    root.add(group);
    return group;
  }
  const ducks = [duck(.86), duck(.58)];
  const fish=section(root);
  fish.add(pebble,0xf38646,0,0,0,.18,.033,.087);
  fish.add(pebble,cream,-.156,0,0,.063,.027,.096);
  const koi=fish.finish();
  for (let i = 0; i < 8; i++) box(i % 3 ? oak : honey, lakeX, .029, .195 + i * .184, 2.91, .088, .171);
  for (const x of [lakeX - 1.408, lakeX + 1.408]) {
    for (const z of [.233, 1.487]) {
      disk(walnut, x, .216, z, .122, .452);
      disk(honey, x, .455, z, .129, .036);
    }
  }
  faceViewer(pondStart, lakeX, -3.86);

  // The bench sits on a small plaza in the shade of two trees.
  const plazaStart = root.children.length;
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 3; j++) {
      box((i + j) % 3 ? 0xf2ce9e : 0xeec38d, -1.31 + i * .56, .001, -.535 - j * .567, .55, .019, .552);
    }
  }
  legSet(.12, 0, -1.187, 2.68, .58, .44, ink, .105);
  for (const x of [-1.22, 1.46]) {
    box(ink, x, .83, -1.507, .106, 1.042, .099);
    box(ink, x, .677, -1.187, .13, .092, .77);
    box(ink, x, .58, -.877, .111, .242, .103);
  }
  for (let i = 0; i < 4; i++) {
    box(i % 2 ? oak : honey, .12, .436, -1.472 + i * .191, 3.08, .092, .165);
    box(i % 2 ? honey : oak, .12, .69 + i * .187, -1.537, 3.08, .157, .09);
  }
  // Striped parasol, picnic blanket, wicker basket and low meal table.
  const umbrellaX = portrait ? -2.012 : -2.184;
  const shadeRadius = portrait ? .795 : .993;
  disk(walnut, umbrellaX, 1.22, .833, .052, 2.45);
  disk(walnut, umbrellaX, .057, .833, .28, .105);
  for (let i = 0; i < 12; i++) {
    const fabric = new THREE.CylinderGeometry(.04, shadeRadius, .53, 2, 1, false, i * tau / 12, tau / 12);
    const shade = new THREE.Mesh(fabric, new THREE.MeshStandardMaterial({ color: i % 2 ? 0xf76d5b : cream, side: THREE.DoubleSide }));
    shade.position.set(umbrellaX, 2.5, .833);
    shade.castShadow = shade.receiveShadow = true;
    root.add(shade);
  }
  disk(gold, umbrellaX, 2.81, .833, .108, .139);
  for (let i = 0; i < 9; i++) {
    for (let j = 0; j < 6; j++) {
      box([0xf07771, 0xffb4a2, 0xffefd3][i % 2 + j % 2], -1.59 + i * .399, .014, .259 + j * .349, .399, .031, .349);
    }
  }
  for (const x of [-.76, .76]) {
    disk(0xc68043, x, .233, .833, .445, .411);
    disk(0xffcc73, x, .438, .833, .456, .092);
  }
  legSet(0, 0, 1.636, 2.38, .56, .627, walnut);
  box(honey, 0, .647, 1.636, 2.69, .118, .81);
  for (const x of [-.72, .75]) {
    disk(cream, x, .722, 1.519, .235, .041);
    disk(0xd97d3c, x, .786, 1.519, .154, .08);
    disk(0xa8cf66, x, .832, 1.519, .17, .035);
    ball(0xf4b451, x, .858, 1.519, .157, .086, .157);
  }
  disk(0xe4814b, 0, .886, 1.644, .119, .36);
  disk(cream, 0, 1.076, 1.644, .084, .074);
  box(oak, 1.814, .239, 1.472, .64, .39, .49);
  for (const x of [1.59, 2.03]) box(honey, x, .502, 1.472, .054, .506, .069);
  box(honey, 1.814, .767, 1.472, .502, .069, .078);
  for (let i = 0; i < 5; i++) ball(i % 2 ? 0xe65b48 : 0x90bc47, 1.602 + i * .1,
    .48, 1.472 + (i % 2 ? .081 : -.081), .124, .127, .123);

  const bench = {id:'bench', name:'Ghế công viên', at:[.12,.84,-1.187], seats:[[-.518,-1.187,.15],[.758,-1.187,-.15]]};
  const picnic = {id:'picnic', name:'Dã ngoại', at:[0,.894,1.636], seats:[[-.76,.833,.12],[.76,.833,-.12]]};
  faceViewer(plazaStart, 0, 0, bench, picnic);

  // Training mats, pull-up bar, weights and a textured perimeter.
  const gymStart = root.children.length;
  box(0x67bcb7, 4.295, .012, -.025, 3.145, .032, 3.245);
  const barZ = portrait ? -.895 : -1.479;
  for (const x of [2.881, 5.699]) {
    disk(ink, x, 1.259, barZ, .081, 2.52);
    disk(gold, x, 2.558, barZ, .128, .198);
    disk(0x52607a, x, .104, barZ, .198, .24);
    disk(gold, x, 1.58, barZ, .116, .119);
  }
  rod(ink, [2.881, 2.424, barZ], [5.699, 2.424, barZ], .067);
  const freeWeights = [];
  for (const x of [3.598, 5.122]) {
    const pair = new THREE.Group();
    root.add(pair);
    freeWeights.push(pair);
    box(0xf8e4b9, x, .036, -.101, 1.198, .028, 2.227);
    box(x < 4 ? 0x55639a : 0xee8163, x, .054, -.101, 1.106, .021, 2.123);
    for (const dx of [-.25, .25]) {
      pair.add(rod(ink, [x + dx - .162, .157, 1.25], [x + dx + .162, .157, 1.25], .042));
      for (const offset of [-.12, .12]) {
        disk(0x424659, x + dx + offset, .157, 1.25, .119, .104, pair).rotation.z = Math.PI / 2;
      }
    }
    pair.traverse(part => { part.userData.dynamic = true; });
  }
  const gym = {id:'gym', name:'Sân tập', at:[4.36,.6,-.101], seats:[[3.598,-.101,.1],[5.122,-.101,-.1]]};
  faceViewer(gymStart, 4.36, 4.295, gym);
  return {
    root,
    spots: [
      bench, picnic,
      {id:'track', name:'Đường chạy', at:[.234,.14,3.6], seats:[[0,4.24,Math.PI/2],[0,2.96,Math.PI/2]]},
      gym
    ],
    update(t, players, weather = {}) {
      const wind=Math.min(1,(weather.wind??6)/40);
      for(let i=0;i<petals.count;i++){
        const f=(t*(.226+i%4*.025)+i*.639)%1;
        stamp.position.set((portrait ? -1.58 : 2.098)+.74*Math.sin(i*7.39)+f*(1.178+wind),
          2.2*(1-f)+.084,(portrait ? -1.953 : -1.387)+.779*Math.cos(2*f+i)+.331*Math.sin(6*f+i));
        const k=Math.sin(Math.PI*f);
        stamp.scale.set(.094*k,.032*k,.057*k);
        stamp.rotation.set(6*f+i,3*f,5*f+i);
        stamp.updateMatrix();
        petals.setMatrixAt(i,stamp.matrix);
      }
      petals.instanceMatrix.needsUpdate=true;
      const active=players?.ppa?.spot==='track'||players?.tbv?.spot==='track';
      birds.forEach((bird,i)=>{
        const u=(t+i*.26)%12;
        const fly=active?Math.max(0,Math.sin(u*.82))**2:0;
        const hop=Math.max(0,Math.sin(t*3.31+i))**6;
        bird.position.set(i*.618+1.59-.53*fly,.059+.103*hop+1.657*fly,2.04+fly*.92);
        bird.rotation.x=.264*Math.sin(u*16)*fly;
        bird.rotation.z=.151*hop;
      });
      koi.position.set(lakeX+.653*Math.cos(.96*t),.076,lakeZ+.303*Math.sin(.96*t));
      koi.rotation.y=-Math.atan2(.303*Math.cos(.96*t),-.653*Math.sin(.96*t));
      freeWeights[0].visible = players?.ppa?.spot !== 'gym';
      freeWeights[1].visible = players?.tbv?.spot !== 'gym';
      ducks.forEach((bird, index) => {
        const phase = .465 * t - index * 1.32;
        bird.position.set(lakeX + .789 * Math.sin(phase), .081 + .023 * Math.sin(t * 3 + index),
          lakeZ - .373 * Math.cos(phase) - .123);
        bird.rotation.y = -Math.atan2(.373 * Math.sin(phase), .789 * Math.cos(phase));
      });
    }
  };
}
