import * as THREE from 'three';
import { RoundedBoxGeometry } from './RoundedBoxGeometry.js';
import { roomLayout } from './layout.js';
import { section } from './bonsai.js';
import { makeProp } from './props.js';

const cream = 0xfff0d8, porcelain = 0xfff9ef, ink = 0x364e54;
const oak = 0xce8552, honey = 0xedb579, walnut = 0x88503c;
const pink = 0xff8b9b, gold = 0xffc548, jade = 0x288c7a, sky = 0x8adbe1;
const books = [0x4999ba, 0xef7958, 0x5cb78b, 0xf6c558, 0x91669b, 0xf09199];
const tau = Math.PI * 2;

// Illuminate the animated layer without rebuilding the static shadow map.
// A single small radial texture serves the lamp lenses and the pools of light.
let glowMap;
function live(obj) {
  obj.userData.dynamic = true;
  obj.castShadow = false;
  return obj;
}
function glow(parent, color, x, y, z, w, h, level, flat = false) {
  if (!glowMap) {
    const n = 64, pixels = new Uint8Array(n * n * 4);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const r = Math.hypot(i - 31.5, j - 31.5) / 32;
        const alpha = Math.pow(Math.max(0, 1 - r), 2);
        pixels.set([255, 255, 255, 255 * alpha], (j * n + i) * 4);
      }
    }
    glowMap = new THREE.DataTexture(pixels, n, n);
    glowMap.magFilter = glowMap.minFilter = THREE.LinearFilter;
    glowMap.needsUpdate = true;
  }
  const config = {map:glowMap, color, transparent:true, opacity:level, blending:THREE.AdditiveBlending, depthWrite:false};
  const mesh = flat
    ? new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(config))
    : new THREE.Sprite(new THREE.SpriteMaterial(config));
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, 1);
  if (flat) mesh.rotation.x = -Math.PI / 2;
  parent.add(mesh);
  return live(mesh);
}

function litSurface(mesh, color) {
  mesh.material = new THREE.MeshBasicMaterial({color});
  return live(mesh);
}
const activeAt = (players, spot) => players?.ppa?.spot === spot || players?.tbv?.spot === spot;

// Geometry and material caches belong to a single scene so a discarded scene can be freed.
export function workshop() {
  const root = new THREE.Group();
  const materials = new Map();
  const cube = new THREE.BoxGeometry();
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 12);
  const sphere = new THREE.SphereGeometry(1, 10, 7);
  const bush = new THREE.DodecahedronGeometry(1, 0);
  const up = new THREE.Vector3(0, 1, 0);

  function shape(geometry, color, x, y, z, w, h, d, parent = root) {
    if (!materials.has(color)) {
      materials.set(color, new THREE.MeshStandardMaterial({color, roughness: .86}));
    }
    const mesh = new THREE.Mesh(geometry, materials.get(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const box = (...args) => shape(cube, ...args);
  function rounded(color, x, y, z, w, h, d, radius) {
    const geometry = new RoundedBoxGeometry(w, h, d, 1, radius);
    return shape(geometry, color, x, y, z, 1, 1, 1);
  }
  const ball = (...args) => shape(sphere, ...args);
  const tuft = (...args) => shape(bush, ...args);
  const disk = (color, x, y, z, r, h, parent) => shape(cylinder, color, x, y, z, r, h, r, parent);
  function rod(color, a, b, r) {
    const delta = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const center = new THREE.Vector3(...a).addScaledVector(delta, .5);
    const beam = disk(color, center.x, center.y, center.z, r, delta.length());
    beam.quaternion.setFromUnitVectors(up, delta.normalize());
    return beam;
  }
  function plant(x, y, z, size = 1, color = 0xe97948) {
    disk(color, x, y + size * .18, z, .21 * size, .36 * size);
    disk(color, x, y + size * .35, z, .25 * size, .095 * size);
    disk(0x794835, x, y + size * .4, z, .21 * size, .025 * size);
    for (let i = 0; i < 7; i++) {
      const angle = i * 2.4;
      const leaf = ball([0x338862, 0x72bf54, 0x4ba562][i % 3],
        x + Math.sin(angle) * .14 * size, y + (.6 + i * .026) * size,
        z + Math.cos(angle) * .14 * size, .119 * size, .36 * size, .069 * size);
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = angle;
      leaf.rotation.x = .96 - i * .12;
    }
  }
  function bookPile(x, y, z, count) {
    for (let i = 0; i < count; i++) {
      const dx = x + Math.sin(i * 5) * .05;
      box(books[i % books.length], dx, y + .055 + i * .11, z, .51, .11, .34);
      box(cream, dx, y + .055 + i * .11, z + .175, .45, .065, .014);
    }
  }
  function legSet(x, y, z, w, d, h, color, thickness = .08) {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        box(color, x + sx * w / 2, y + h / 2, z + sz * d / 2, thickness, h, thickness);
      }
    }
  }
  function seat(x, z, color, facing = 1) {
    legSet(x, 0, z, .59, .49, .42, walnut);
    rounded(color, x, .414, z, .8, .13, .72, .053);
    rounded(color, x, .75, z - .34 * facing, .8, .69, .12, .053);
    box(cream, x, 1.07, z - .34 * facing, .82, .065, .14);
  }
  function sofa(x, z, w, color, cushion) {
    legSet(x, 0, z, w - .4, .66, .25, walnut, .12);
    rounded(color, x, .32, z, w, .34, 1, .085);
    rounded(color, x, .77, z - .44, w, .75, .24, .104);
    for (const s of [-1, 1]) {
      rounded(cushion, x + s * (w - .42) / 4, .427, z + .08, (w - .45) / 2, .135, .77, .066);
      rounded(color, x + s * (w / 2 - .115), .53, z, .23, .6, 1.02, .11);
      const pillow = rounded(cream, x + s * (w / 2 - .44), .771, z - .19, .5, .54, .22, .111);
      pillow.rotation.z = -.18 * s;
      pillow.rotation.x = -.19;
    }
  }
  return {root, box, rounded, disk, rod, ball, tuft, plant, bookPile, legSet, seat, sofa};
}

// All dimensions here are relative to the standing actor, before the room turns.
export function makeWeldingBench(portrait) {
  const {root, box, rounded, disk, rod, ball, legSet} = workshop();
  const teal = 0x246268, steel = 0x89a6b9, silver = 0xd9e7e5, orange = 0xed6b36;
  root.name = 'workshop';
  root.position.set(portrait ? 6.64 : 6.39, 0, portrait ? 1.96 : 3.20);
  root.rotation.y = portrait ? Math.PI / 2 : 0;
  const {x,z} = root.position;
  const spot = {
    id: 'workshop', name: 'Bàn chế tạo', at: portrait ? [x+.68, 1.17, z] : [x, 1.17, z+.68],
    seats: [[x, z, root.rotation.y], [x, z, root.rotation.y]]
  };

  // Enamel frame, oak shelf, a two-drawer parts cabinet and a striped front rail.
  legSet(0, 0, .74, 2.34, .82, .68, teal, .118);
  box(oak, 0, .136, .74, 2.385, .095, .863);
  rounded(ink, 0, .672, .74, 2.714, .157, 1.028, .041);
  box(steel, 0, .751, .74, 2.709, .038, 1.033);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      box(gold, side * (.928 + i * .092), .67, 1.257, .046, .133, .012).rotation.z = -.46;
    }
  }
  box(teal, .643, .39, .729, .901, .432, .817);
  for (const h of [.286,.499]) {
    rounded(orange, .643, h, 1.146, .813, .182, .103, .022);
    box(cream, .643, h+.02, 1.216, .236, .041, .054);
  }
  // Spare coils on the lower shelf. A small screwdriver caddy and a hammer on top.
  for (const [cx, shade] of [[-.801, orange], [-.34, gold]]) {
    disk(shade, cx, .358, .955, .143, .281);
    for (const h of [.209,.491]) disk(ink, cx, h, .955, .182, .052);
  }
  rounded(teal, -1.058, .903, .963, .389, .266, .319, .045);
  box(gold, -1.058, .933, 1.126, .173, .068, .02);
  for (const s of [-1, 0, 1]) {
    rod(s === 0 ? gold : orange, [-1.06+s*.088,.996,.966], [-1.06+s*.145,1.215,.966+s*.051], .049);
  }
  rod(oak, [-1.19,.82,.418], [-.659,.82,.568], .049);
  rounded(ink, -.659,.831,.568, .133,.117,.34,.028).rotation.y = -.265;
  // The vise grips two plates. Their seam touches the tip at (.10, .90, .64).
  rounded(teal, .683, .81, .64, .59,.08,.422,.028);
  for (const jaw of [.445,.879]) {
    box(ink, jaw,.902,.64,.129,.164,.394);
    box(silver, jaw,.997,.64,.158,.048,.403);
  }
  rod(steel, [.92,.916,.64], [1.17,.916,.64], .059);
  rod(ink, [1.128,.818,.477], [1.128,1.014,.803], .024);
  ball(orange,1.128,1.014,.803,.052,.052,.052);
  box(ink, .035,.798,.64, .776,.056,.443);
  for (const s of [-1, 1]) box(steel, .1+s*.146,.861,.64,.278,.074,.363);
  box(silver,.1,.89,.64,.018,.02,.357);
  // A toothed brass wheel and its smaller mate, laid flat beside the assembly.
  for (const [cx,cz,r] of [[-.551,1.016,.161],[-.228,1.064,.098]]) {
    for (let i=0;i<5;i++) box(honey,cx,.818,cz,r*2.4,.06,r*.385).rotation.y=i*Math.PI/5;
    disk(gold,cx,.83,cz,r,.073);
    disk(ink,cx,.869,cz,r*.52,.016);
    disk(steel,cx,.88,cz,r*.26,.017);
  }

  const arc = glow(root,0x78d7ff,.1,.924,.64,1.46,1.46,.83);
  const core = glow(root,0xd5fbff,.1,.916,.64,.568,.568,1.5);
  const pool = glow(root,0x65caff,.1,.902,.64,1.62,1.21,.82,true);
  // One draw call for all the short, ballistic sparks. No full-screen light changes.
  const sparks = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(9*6), 3).setUsage(THREE.DynamicDrawUsage);
  sparks.setAttribute('position', positions);
  const colors = [];
  for (let i=0;i<9;i++) colors.push(1,.31,.025, 1,.94,.218);
  sparks.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  const streaks = live(new THREE.LineSegments(sparks,new THREE.LineBasicMaterial({vertexColors:true,transparent:true})));
  streaks.position.set(.1,.9,.64);
  streaks.frustumCulled = false;
  root.add(streaks);
  arc.visible = core.visible = pool.visible = streaks.visible = false;
  function update(t, players) {
    // Match the solo TBV phase in world.frame and the 2.2 s weld / 1 s inspection pose.
    const phase = (t+1.73)%3.2;
    const on = players?.tbv?.action === 'weld' && phase < 2.2;
    arc.visible = core.visible = pool.visible = streaks.visible = on;
    if (!on) return;
    const power = Math.min(1,phase*8,(2.2-phase)*8);
    arc.material.opacity = power*(.61+.07*Math.sin(phase*9));
    core.material.opacity = 1.23*power;
    pool.material.opacity = .53*power;
    streaks.material.opacity = power;
    for(let i=0;i<9;i++) {
      const age = (phase*2.7+i/9)%1;
      const angle = i*2.4;
      const vx = .74*Math.cos(angle), vz = .35+.31*Math.sin(angle);
      const vy = 1.53+.29*Math.cos(angle*2);
      const tail = Math.max(0,age-.123);
      positions.setXYZ(2*i, vx*tail, tail*(vy-1.85*tail), vz*tail);
      positions.setXYZ(2*i+1, vx*age, age*(vy-1.85*age), vz*age);
    }
    positions.needsUpdate = true;
  }
  return {root,spot,update};
}

export function buildWork(portrait = false, furniture = {}) {
  const parts = workshop();
  // Custom desktop pots and floor planters use the office's smaller scale.
  // The desk/meeting variants also receive this function through their kit.
  if (typeof furniture.officePlant === 'function') {
    const planter = makeProp('plant', furniture.officePlant);
    parts.plant = (x, y, z, size = 1) => {
      const pot = planter.clone();
      pot.position.set(x,y,z);
      pot.scale.setScalar(size * .7);
      parts.root.add(pot);
    };
  }
  const {root, box, rounded, disk, rod, ball, plant, bookPile, legSet, seat, sofa} = parts;
  const layout = roomLayout(root, portrait);
  const sea = 0x437d80, mint = 0x8cd0be, paper = 0xfffef6;
  const stations = [], meetingBars = [];
  // All styles share the same model-space input, monitor and drawing anchors.
  const kit = { ...parts, mug, notebook, chalk, litSurface, CylinderGeometry: THREE.CylinderGeometry };
  function classicLamp(x) {
    const dx = x - .97, lx = x - .69;
    disk(ink, dx, .814, -1.815, .169, .054);
    rod(ink, [dx,.841,-1.815], [dx-.055,1.434,-1.815], .032);
    rod(ink, [dx-.055,1.434,-1.815], [lx,1.598,-1.96], .031);
    ball(gold, dx-.055, 1.434, -1.815, .057,.057,.057);
    ball(ink, lx, 1.572, -1.96, .068,.071,.068);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(.096,.206,.209,12),
      new THREE.MeshStandardMaterial({color:gold,roughness:.75}));
    shade.position.set(lx, 1.458, -1.96);
    shade.castShadow = true;
    root.add(shade);
    disk(cream, lx, 1.346, -1.96, .208, .032);
  }
  function workstation(x, user) {
    const lx = x - .69;
    const lamp = glow(root, 0xffb538, lx, 1.473, -1.808, 1.32, 1.32, .82);
    const pool = glow(root, 0xffc760, lx, .795, -1.987, 1.52, 1.14, .72, true);
    const edge = litSurface(box(sky, x, 1.398, -1.719, .924, .029, .064), 0x90f6ff);
    const power = litSurface(disk(sky, x, 1.137, -1.593, .06, .023), 0xaeffff);
    power.rotation.x = Math.PI/2;
    const light = live(new THREE.PointLight(0xa3eaff, 0, 1.6, 1.2));
    light.position.set(x,1.376,-2.06);
    root.add(light);
    const reflection = glow(root,0x61dfff,x,1.417,-1.731,2.18,1.41,.74);
    const key = litSurface(box(sky,x,.876,-2.412,.095,.023,.037),0xbffffe);
    const effects = [lamp, pool, edge, power, reflection, key];
    effects.forEach(obj=>obj.visible=false);
    stations.push((t, players)=>{
      const typing = players?.[user]?.id === 'work_locked_in';
      for (const obj of effects) obj.visible = typing;
      if (!typing) { light.intensity = 0; return; }
      const beat = t + (user === 'ppa' ? 0 : 1.18);
      const pulse = .5 + .5 * Math.sin(beat*4.2);
      light.intensity = .152 + .062*pulse;
      reflection.material.opacity = .41 + pulse*.21;
      key.position.x = x + Math.round(2.5*Math.sin(Math.floor(beat*6)*4.7))*.091;
      key.position.z = -2.487 + (Math.floor(beat*6)%3)*.067;
    });
  }

  function roomWall(x, z, w, d, h, paint) {
    box(paint, x, h / 2, z, w, h, d);
    box(sea, x, .11, z, w + .045, .22, d + .045);
    rounded(cream, x, h, z, w + .065, .105, d + .065, .039);
  }
  function rug(x, z, w, d, color, border) {
    box(color, x, .014, z, w, .025, d);
    for (const side of [-1, 1]) {
      box(border, x, .03, z + side * (d / 2 - .111), w - .187, .01, .036);
      box(border, x + side * (w / 2 - .111), .03, z, .036, .01, d - .197);
      for (let i=1; i<=13; i++) {
        box(border,x+w*(i/14-.5),.013,z+side*(d*.5+.041),.083,.017,.129);
      }
    }
  }
  function windowFrame(x, w) {
    box(sea, x, 1.665, -4.847, w + .084, 1.958, .119);
    box(sky, x, 1.665, -4.77, w, 1.869, .073);
    for (const dx of [-.5, 0, .5]) box(porcelain, x + dx * w, 1.665, -4.689, .083, 1.929, .091);
    for (const y of [.734, 1.896, 2.606]) box(porcelain, x, y, -4.683, w + .1, .09, .098);
    for (const offset of [-.29, .205]) {
      box(0xbef3ef, x + offset * w, 1.285, -4.722, .079, .871, .019).rotation.z = -.46;
    }
    box(cream, x, .72, -4.608, w + .276, .089, .364);
    box(mint, x, 2.708, -4.59, w + .253, .239, .248);
    for (let i = 0; i < 6; i++) {
      const scallop = disk(mint, x + w * (i - 2.5) / 6, 2.605, -4.598, w / 12, .16);
      scallop.rotation.x = Math.PI / 2;
    }
  }
  function bookcase(x, z, w, rows) {
    const height = rows * .553 + .174;
    box(walnut, x, height / 2, z - .22, w, height, .09);
    for (const side of [-1, 1]) box(oak, x + side * (w / 2 - .055), height / 2, z, .11, height, .497);
    for (let row = 0; row <= rows; row++) {
      const base = row * .553 + .111;
      box(honey, x, base, z, w + .076, .097, .499);
      if (row === rows) break;
      let left = x - w / 2 + .143;
      let count = row * 5;
      while (left < x + w / 2 - .32) {
        const bw = .097 + .031 * (count % 4);
        const bh = .399 - (count % 3) * .035;
        const center = left + bw * .5;
        box(books[(row + count) % books.length], center, base + .052 + bh / 2, z + .042, bw, bh, .341);
        box(cream, center, base + .169, z + .218, bw * .79, .04, .017);
        count++;
        left += bw + .016;
      }
    }
  }
  function mug(x, y, z, color) {
    disk(color, x, y + .119, z, .119, .238);
    disk(walnut, x, y + .239, z, .102, .012);
    disk(color, x + .119, y + .128, z, .075, .061).rotation.x = Math.PI / 2;
  }
  function notebook(x, y, z, color) {
    box(color, x, y, z, .63, .035, .394);
    for (const dx of [-.146, .146]) box(paper, x + dx, y + .024, z, .276, .033, .351);
    box(0x84958e, x + .048, y + .058, z - .034, .379, .028, .021).rotation.y = -.58;
  }
  function table(x, z, w, d, color) {
    legSet(x, .022, z, w - .27, d - .228, .65, walnut, .111);
    box(oak, x, .636, z, w - .169, .152, d - .126);
    rounded(color, x, .734, z, w, .106, d,.046);
  }
  // The classroom and library open onto a short central hall.
  box(oak, 0, -.17, 0, 18.054, .289, 10.028);
  for (let row = 0; row < 20; row++) {
    const plankPalette = [0xe7bd90, 0xedc394, 0xe6b688, 0xf1ca9b];
    let left = -9;
    for (let col = 0; left < 8.99; col++) {
      const width = Math.min(9 - left, col === 0 && row % 2 ? 1.8 : 3.6);
      box(plankPalette[(col + row * 3) % 4], left + width / 2, -.032, -4.75 + row * .5, width - .009, .064, .489);
      left += width;
    }
  }
  roomWall(0, -4.987, 18, .159, 3.08, 0xffe6b3);
  roomWall(-8.969, -2.56, .162, 4.826, 1.838, 0xffe6b3);
  roomWall(-8.969, 2.408, .162, 5.106, .854, 0xffe6b3);
  roomWall(8.969, -2.52, .162, 4.914, 1.398, 0xffe6b3);
  roomWall(8.969, 2.427, .162, 5.06, .615, 0xffe6b3);
  roomWall(-1.764, -3.002, .164, 3.95, 1.328, 0xb1d7c8);
  roomWall(2.351, -3.002, .164, 3.95, 1.328, 0xb1d7c8);
  roomWall(-5.833, .892, 6.21, .161, .932, 0xb1d7c8);
  roomWall(6.108, .302, 5.694, .161, .878, 0xb1d7c8);
  roomWall(-1.764, 3.938, .164, 2.127, .665, 0xb1d7c8);
  roomWall(2.351, 3.938, .164, 2.127, .665, 0xb1d7c8);
  box(sea, 0, -.021, 4.983, 18.085, .133, .09);
  for (const x of [-5.416, .284, 5.653]) box(oak, x, .615, -4.864, x === .284 ? 3.964 : 6.442, .079, .085);
  windowFrame(.294, 2.093);
  windowFrame(4.401, 2.397);
  windowFrame(7.303, 2.19);

  // A chalkboard with a hand-drawn solar system, geometry and arithmetic examples.
  const classroom = root.children.length;
  function chalk(points, color = cream, r = .023) {
    for (let i = 1; i < points.length; i++) rod(color, [...points[i - 1], -4.602], [...points[i], -4.602], r);
  }
  function classicBoard() {
    box(walnut, -5.437, 1.718, -4.759, 4.952, 2.203, .145);
    box(0x28554e, -5.437, 1.718, -4.662, 4.772, 2.016, .073);
    box(honey, -5.437, .694, -4.579, 4.996, .127, .339);
    // A row of colour-coded class pennants and a brass school bell.
    for(let i=0;i<11;i++){
      const x=-7.516+i*.412;
      rod(walnut,[x-.206,2.995,-4.74],[x+.206,2.995,-4.74],.017);
      box(books[i%6],x,2.946,-4.662,.218,.218,.034).rotation.z=Math.PI/4;
    }
    disk(gold,-8.446,2.108,-4.522,.213,.337);
    disk(honey,-8.446,1.947,-4.522,.263,.087);
    ball(walnut,-8.446,1.866,-4.522,.072,.093,.072);
    for (const [x, color] of [[-6.754, pink], [-6.355, porcelain], [-6.024, gold]]) {
      box(color, x, .791, -4.489, .226, .058, .065);
    }
    box(0x375568, -4.024, .805, -4.506, .391, .126, .153);
    function chalkCircle(x, y, radius, color) {
      const points = Array.from({length: 17}, (_, i) => [x + radius * Math.cos(i * tau / 16), y + radius * Math.sin(i * tau / 16)]);
      chalk(points, color, .019);
    }
    chalkCircle(-7.169, 2.179, .184, gold);
    for (let i = 0; i < 8; i++) {
      const point = radius => [-7.169 + radius * Math.cos(i * tau / 8), 2.179 + radius * Math.sin(i * tau / 8)];
      chalk([point(.256), point(.348)], gold, .021);
    }
    chalk([[-7.573, 1.047], [-6.207, 1.047], [-6.896, 1.784], [-7.573, 1.047]], sky);
    chalk([[-6.896, 1.784], [-6.896, 1.047]], sky, .014);
  }
  const palette = (furniture.board ? furniture.board(kit) : classicBoard())
    ?? { ink:cream, accent:pink, beam:0xffcc71, graph:gold, glow:0xffb440 };
  chalk([[-6.19, 2.35], [-5.98, 2.461], [-5.98, 1.917]], palette.ink);
  chalk([[-5.637, 2.161], [-5.245, 2.161]], palette.accent);
  chalk([[-5.439, 2.351], [-5.439, 1.973]], palette.accent);
  chalk([[-4.997, 2.35], [-4.787, 2.461], [-4.787, 1.917]], palette.ink);
  for (const y of [2.069, 2.254]) chalk([[-4.493, y], [-4.094, y]], palette.accent);
  const answerStart = root.children.length;
  chalk([[-3.855, 2.382], [-3.675, 2.482], [-3.462, 2.39], [-3.462, 2.262], [-3.861, 1.912], [-3.422, 1.912]], palette.ink);
  const answer = root.children.slice(answerStart).map(live);
  chalk([[-5.901, 1.674], [-5.901, 1.026], [-3.485, 1.026]], palette.ink);
  const graph = [[-5.825, 1.143], [-5.169, 1.52], [-4.73, 1.276], [-4.205, 1.398], [-3.729, 1.735]];
  chalk(graph, palette.graph ?? palette.beam);
  const underline = litSurface(box(cream,-6.2,1.83,-4.574,1,.056,.028),palette.beam);
  const chalkTip = glow(root,palette.glow ?? palette.beam,-6.2,1.83,-4.559,.55,.55,1.5);
  const chalkStick = litSurface(box(paper,-6.2,1.83,-4.518,.179,.075,.075),0xfff1c1);
  chalkStick.rotation.z = .67;
  underline.visible = chalkTip.visible = chalkStick.visible = false;
  disk(sea, -2.444, 2.408, -4.702, .39, .132).rotation.x = Math.PI / 2;
  disk(cream, -2.444, 2.408, -4.626, .341, .063).rotation.x = Math.PI / 2;
  const hands = [.209, .279].map(length => {
    const hand = box(ink, -2.444, 2.408, -4.563, .04, length, .029);
    hand.userData.dynamic = true;
    return hand;
  });
  rug(-5.405, -2.859, 4.841, 1.919, 0x66bda8, cream);
  plant(portrait ? -8.06 : -8.277, 0, -4.003, 1.489);
  bookcase(-2.519, -4.226, 1.052, 2);
  plant(-2.482, 1.272, -4.2, .606, pink);
  function studentDesk(x, z) {
    const w = 1.08, d = .54;
    legSet(x, .022, z, w - .2, d - .16, .52, walnut, .085);
    box(oak, x, .52, z, w - .12, .1, d - .1);
    box(honey, x, .595, z, w, .085, d);
  }
  function studentChair(x, z, color) {
    legSet(x, 0, z, .48, .42, .38, walnut, .07);
    rounded(color, x, .39, z, .66, .11, .58, .045);
    rounded(color, x, .54, z + .26, .66, .24, .09, .04);
    box(cream, x, .66, z + .26, .68, .045, .1);
  }
  function studentCat(x, z, palette, index) {
    const cat = new THREE.Group();
    cat.position.set(x, .445, z);
    cat.rotation.y = Math.PI;
    cat.scale.setScalar(1.26);
    const { fur, belly, collar, eye } = palette;
    const earGeo = new THREE.ConeGeometry(1, 1, 5);
    const makePart = (parent, geo, color, px, py, pz, sx, sy, sz) => {
      const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
      m.position.set(px, py, pz);
      m.scale.set(sx, sy, sz);
      m.userData.dynamic = true;
      m.castShadow = false;
      parent.add(m);
      return m;
    };
    const body = new THREE.Group();
    cat.add(body);
    // Seated upright body & cream chest
    makePart(body, new THREE.SphereGeometry(1, 12, 9), fur, 0, .24, -.02, .23, .27, .22);
    makePart(body, new THREE.SphereGeometry(1, 12, 9), belly, 0, .23, .11, .16, .2, .13);
    // Collar + tiny bell
    const ring = makePart(body, new THREE.TorusGeometry(.168, .03, 6, 16), collar, 0, .43, .01, 1, 1, 1);
    ring.rotation.x = Math.PI / 2;
    makePart(body, new THREE.SphereGeometry(1, 8, 6), gold, 0, .41, .185, .042, .042, .042);
    // Seated hind paws tucked on chair
    for (const s of [-1, 1]) {
      makePart(body, new THREE.SphereGeometry(1, 10, 7), belly, s * .14, .06, .13, .082, .06, .11);
    }
    // Front paws (animated: writing / raising paw)
    const leftPaw = new THREE.Group();
    leftPaw.position.set(-.15, .32, .14);
    body.add(leftPaw);
    makePart(leftPaw, new THREE.SphereGeometry(1, 10, 7), fur, 0, -.04, .11, .068, .072, .13);
    makePart(leftPaw, new THREE.SphereGeometry(1, 10, 7), belly, 0, -.05, .21, .07, .058, .072);
    const rightPaw = new THREE.Group();
    rightPaw.position.set(.15, .32, .14);
    body.add(rightPaw);
    makePart(rightPaw, new THREE.SphereGeometry(1, 10, 7), fur, 0, -.04, .11, .068, .072, .13);
    makePart(rightPaw, new THREE.SphereGeometry(1, 10, 7), belly, 0, -.05, .21, .07, .058, .072);
    // Tiny pencil in right paw
    const pencil = makePart(rightPaw, new THREE.CylinderGeometry(.016, .016, .24, 6), gold, 0, -.01, .24, 1, 1, 1);
    pencil.rotation.x = .65;
    // Head + ears + face
    const head = new THREE.Group();
    head.position.set(0, .61, .03);
    body.add(head);
    const sph = new THREE.SphereGeometry(1, 14, 10);
    makePart(head, sph, fur, 0, 0, 0, .285, .245, .255);
    makePart(head, sph, belly, 0, -.068, .14, .21, .135, .12);
    makePart(head, sph, 0xeb787b, 0, -.048, .258, .036, .026, .02);
    const catEyes = [], catEars = [];
    for (const s of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(s * .182, .205, -.01);
      ear.rotation.z = -s * .28;
      head.add(ear);
      makePart(ear, earGeo, fur, 0, 0, 0, .125, .225, .115);
      makePart(ear, earGeo, pink, 0, .01, .044, .072, .145, .07);
      catEars.push(ear);
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(s * .114, .014, .225);
      head.add(eyeGroup);
      makePart(eyeGroup, sph, eye, 0, 0, 0, .055, .068, .025);
      makePart(eyeGroup, sph, 0x151321, 0, .005, .012, .038, .054, .023);
      makePart(eyeGroup, sph, porcelain, -.015, .032, .035, .014, .016, .009);
      catEyes.push(eyeGroup);
      makePart(head, sph, pink, s * .168, -.058, .208, .04, .018, .012);
    }
    // Cute tail curving neatly out to the side on the chair cushion (clear of backrest)
    const tail = new THREE.Group();
    tail.position.set(.12, .11, -.12);
    body.add(tail);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(.12, .05, -.04),
      new THREE.Vector3(.22, .16, -.02), new THREE.Vector3(.25, .28, .03)
    ]);
    makePart(tail, new THREE.TubeGeometry(tailCurve, 8, .048, 6), fur, 0, 0, 0, 1, 1, 1);
    cat.visible = false;
    root.add(cat);
    return { cat, head, leftPaw, rightPaw, tail, catEyes, catEars, index };
  }
  const studentPalettes = [
    { fur: 0xf59238, belly: 0xfff5dc, collar: 0x42a5f5, eye: 0x62c778 },
    { fur: 0x361d12, belly: 0xfff7e2, collar: 0xff6f91, eye: 0xffd564 },
    { fur: 0x9fb2c4, belly: 0xf8fbff, collar: 0xffca28, eye: 0x64b5f6 },
  ];
  const studentCats = [];
  for (const [index, x] of [-7.389, -5.391, -3.39].entries()) {
    studentDesk(x, -.98);
    studentChair(x, -.14, index === 1 ? 0xf48d51 : sea);
    notebook(x - .08, .66, -.96, books[index]);
    if (index === 2) bookPile(x + .32, .64, -.99, 2);
    const backpack = books[index+2];
    rounded(backpack,x+.463,.247,-.268,.272,.478,.359,.093);
    rounded(cream,x+.463,.175,-.09,.234,.158,.098,.043);
    rounded(walnut,x+.463,.493,-.273,.11,.076,.074,.028);
    studentCats.push(studentCat(x, -.16, studentPalettes[index], index));
  }
  layout.turn('classroom', classroom, -5.405, -2.05, -5.994, -2.05, .84);
  // Padded reading corner between two tall shelves.
  bookcase(-1.133, -4.45, .986, 4);
  bookcase(1.722, -4.45, .986, 4);
  plant(.308, .774, -4.577, .771, 0xf2a147);
  rug(.289, -1.798, 3.292, 3.171, 0xec9183, cream);
  const library = root.children.length;
  sofa(.287, -2.372, 3.193, 0x408f84, 0x67c8ae);
  disk(walnut, .278, .217, -1.017, .275, .376);
  disk(honey, .278, .419, -1.017, .587, .098);
  bookPile(.188, .475, -1.053, 2);
  mug(.537, .474, -.959, porcelain);
  disk(walnut,-.103,.483,-1.214,.14,.037);
  disk(gold,-.103,.723,-1.214,.032,.465);
  disk(jade,-.103,1.019,-1.214,.166,.198);
  disk(honey,-.103,.926,-1.214,.173,.033);
  const readingLamp = glow(root,0xffc761,-.103,.968,-1.041,1.72,1.72,1.08);
  readingLamp.visible = false;
  layout.turn('library', library, .287, -2.372, -.334, -2.021);

  // Teachers' workstations. Monitors face the seated characters.
  rug(5.683, portrait ? -2.327 : -2.161, 5.653, portrait ? 4.616 : 3.859, 0x86b8ac, cream);
  plant(3.012, 0, -4.068, 1.306, 0xf6c15e);
  plant(8.303, 0, -4.019, 1.255, 0xe0845e);
  const desks = root.children.length;
  function classicDesk(x, user) {
    seat(x, -2.914, sea);
    table(x, -2.081, 2.411, 1.066, 0xffde9f);
    box(ink, x, .815, -1.774, .491, .061, .299);
    box(ink, x, .912, -1.713, .113, .226, .091);
    box(ink, x, 1.137, -1.704, .967, .513, .083);
    box(0x8bb7db, x, 1.137, -1.756, .909, .453, .033);
    box(0x556879, x, 1.137, -1.649, .867, .428, .048);
    disk(0xb1dfdf, x, 1.137, -1.615, .061, .022).rotation.x = Math.PI / 2;
    box(0xdedbce, x, .821, -2.409, .701, .068, .249);
    for (let i = 0; i < 3; i++) box(sea, x, .858, -2.487 + i * .067, .645, .019, .03);
    mug(x + .676, .784, -2.365, x > 6 ? pink : jade);
    // A stack of exercise books, a marking pen and the teachers' own colour tabs.
    for(let i=0;i<3;i++) {
      const dx=x-.691+i*.019;
      rounded(i===1?paper:cream,dx,.812+i*.047,-2.351,.472,.044,.324,.017).rotation.y=.067*i;
      box(user==='ppa'?pink:sky,dx+.159,.834+i*.047,-2.515,.073,.014,.087);
    }
    rod(0xd35e53,[x-.838,.948,-2.416],[x-.536,.948,-2.264],.022);
    classicLamp(x);
    plant(x + .871, .793, -1.882, .564, cream);
    box(oak, x + .847, .383, -2.094, .504, .703, .852);
    for (const h of [.216, .515]) {
      box(0xf9d394, x + .847, h, -1.658, .462, .268, .035);
      box(walnut, x + .847, h + .026, -1.623, .16, .035, .033);
    }
  }
  for (const [x,user] of [[4.419,'ppa'], [6.965,'tbv']]) {
    if (furniture.desks) furniture.desks(kit,x,user);
    else classicDesk(x,user);
    workstation(x,user);
  }
  layout.turn('desks', desks, 5.692, -2.081, 5.849, -2.327, .94);
  // Copier by the staff room entrance. The tray extends as the first sheet prints.
  const printer = root.children.length;
  rounded(0x72928d,0,.389,0,.917,.745,.692,.065);
  for (const y of [.228,.487]) {
    rounded(cream,0,y,.351,.819,.229,.062,.023);
    rounded(ink,0,y+.032,.389,.253,.057,.036,.015);
  }
  rounded(ink,0,.845,0,1.039,.195,.774,.049);
  rounded(porcelain,0,1.038,0,1.059,.221,.801,.068);
  rounded(sea,0,1.173,-.105,.784,.061,.446,.029);
  rounded(gold,.344,1.165,.257,.141,.048,.08,.023);
  const page=live(box(paper,0,.835,.417,.648,.021,.323));
  page.name='Copier paper';
  const copier = new THREE.Group();
  copier.add(...root.children.slice(printer));
  copier.position.set(2.977,.012,-.472);
  if(portrait) copier.rotation.y=Math.PI/2;
  root.add(copier);
  bookcase(8.102, -.144, 1.419, 1);
  plant(8.234, .724, -.145, .758);
  // The coffee counter has an espresso machine, stacked cups, baked goods and a café sofa.
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 6; j++) {
      box((i + j) % 2 ? 0xe3b092 : 0xffe0c3, -8.481 + i * .665, .011, 1.327 + j * .654, .651, .024, .641);
    }
  }
  box(jade, -8.176, .445, 2.77, 1.008, .88, 3.308);
  box(cream, -8.176, .899, 2.77, 1.142, .129, 3.377);
  for (let i = 0; i < 3; i++) {
    box(mint, -7.651, .485, 1.668 + i * 1.104, .047, .677, .99);
    box(gold, -7.613, .648, 1.668 + i * 1.104, .066, .059, .302);
  }
  box(ink, -8.212, 1.39, 1.839, .786, .859, .507);
  box(0xca6047, -8.212, 1.717, 1.952, .838, .317, .698);
  box(ink, -8.212, .999, 2.17, .768, .08, .321);
  for (const x of [-8.415, -8.059]) {
    disk(gold, x, 1.492, 2.181, .078, .16);
    mug(x, 1.045, 2.186, porcelain);
    disk(cream, x, 1.728, 2.312, .076, .04).rotation.x = Math.PI / 2;
  }
  disk(cream, -8.161, .999, 3.031, .393, .046);
  for (const offset of [-.165, .088]) ball(0xcf7b39, -8.157 + offset, 1.125, 3.059, .147, .125, .226);
  plant(-8.113, .967, 3.971, .82, 0xe77b62);
  const cafe = root.children.length;
  sofa(-5.143, 2.235, 3.377, 0xd77554, 0xf69571);
  table(-5.146, 3.151, 2.904, .88, cream);
  const steam = [];
  for (const x of [-5.879, -4.407]) {
    disk(mint, x, .809, 3.167, .255, .035);
    mug(x, .83, 3.167, porcelain);
    const puff = glow(root,0xfff7dc,x,1.19,3.167,.24,.53,.85);
    puff.visible=false;
    steam.push(puff);
  }
  plant(-5.136, .795, 3.219, .464, pink);
  layout.turn('cafe', cafe, -5.143, 2.235, -5.777, 2.934);
  plant(-2.773, .989, .904, .683, cream);
  // Meeting table and a whiteboard with magnets and coloured bars.
  rug(5.748, 2.727, 5.567, portrait ? 4.245 : 3.782, 0x5a92a4, 0xbbe4d3);
  const meeting = root.children.length;
  function classicMeeting() {
    table(5.782, 2.822, 4.392, 1.448, honey);
    for (const x of [4.692, 6.847]) {
      seat(x, 1.739, 0x37796e);
      seat(x, 3.928, 0x489d88, -1);
      notebook(x, .813, 2.504, jade);
      notebook(x, .813, 3.165, pink);
      mug(x + .485, .795, 2.594, porcelain);
    }
    plant(5.764, .788, 2.799, .716, cream);
  }
  const projection = furniture.meeting ? furniture.meeting(kit) : classicMeeting();
  for (const x of [4.334, 7.173]) box(ink, x, 1.01, .272, .085, 1.789, .114);
  box(sea, 5.753, 1.624, .272, 3.674, 1.477, .137);
  box(paper, 5.753, 1.624, .344, 3.464, 1.309, .043);
  for (let i = 0; i < 5; i++) {
    const height = [.39, .65, .53, .91, .79][i];
    const bar = live(box(books[i], 4.402 + i * .317, 1.134 + height / 2, .379, .216, height, .015));
    meetingBars.push({bar,height});
    box(0x86aaa9, 6.721, 2.013 - i * .178, .381, 1.026 - i * .086, .061, .013);
  }
  layout.turn('meeting', meeting, 5.782, 2.822, 5.82, 2.68, .96);
  plant(8.337, 0, 1.225, 1.462);
  rug(.272, 2.605, 2.314, 4.061, 0xc98369, 0xffd59a);
  for (let i = 0; i < 3; i++) {
    box(cream, .273, .036, 1.41 + i * 1.166, .471, .013, .471).rotation.y = Math.PI / 4;
    box(gold, .273, .049, 1.41 + i * 1.166, .251, .014, .251).rotation.y = Math.PI / 4;
  }
  // A pair of potted reading lamps framing the entrance.
  for(const x of [-1.388,1.91]) {
    plant(x,0,4.341,1.039,cream);
    disk(walnut,x,.85,4.341,.036,1.51);
    disk(gold,x,1.634,4.341,.319,.241);
    disk(cream,x,1.511,4.341,.328,.045);
    ball(honey,x,1.763,4.341,.069,.073,.069);
    glow(root,0xffb43a,x,1.519,4.401,1.4,1.5,.53);
  }
  // A furniture marker follows the actual object through roomLayout.turn.
  function marker(id, room, x, y, z) {
    return {id, at:layout.point(room, new THREE.Vector3(x,y,z)).toArray()};
  }
  let clockSecond;
  return {
    root,
    furnitureSpots: [
      marker('board', 'classroom', -5.437, 1.718, -4.62),
      marker('desks', 'desks', 5.692, .979, -2.081),
      marker('meeting', 'meeting', 5.782, .8, 2.822),
      {id:'officePlant', at:[-8.113, 1.45, 3.971]}
    ],
    spots: layout.seats([
      {id:'classroom', name:'Lớp học', at:[-5.398, 1.006, -3.103], seats:[[-6.181, -2.904, .194], [-4.598, -2.904, -.194]]},
      {id:'library', name:'Thư viện', at:[.282, .979, -2.369], seats:[[-.364, -2.372, .149], [.936, -2.372, -.149]]},
      {id:'desks', name:'Phòng giáo viên', at:[5.663, 1.044, -2.091], seats:[[4.419, -2.914, 0], [6.965, -2.914, 0]]},
      {id:'cafe', name:'Góc cà phê', at:[-5.138, .888, 3.163], seats:[[-5.879, 2.235, .165], [-4.407, 2.235, -.165]]},
      {id:'meeting', name:'Phòng họp', at:[5.777, .948, 2.791], seats:[[4.692, 1.739, .183], [6.847, 1.739, -.183]]}
    ]),
    update(t, players) {
      for (const station of stations) station(t,players);
      const teaching = activeAt(players,'classroom');
      const printing = activeAt(players,'desks');
      page.scale.z=printing ? .085+.505*((t*.348)%1) : .172;
      page.position.z=.341+page.scale.z*.5;
      for(let i=0;i<answer.length;i++) answer[i].visible=!teaching || t%5.7>i*.23;
      underline.visible = chalkTip.visible = chalkStick.visible = teaching;
      for (const s of studentCats) {
        s.cat.visible = teaching;
        if (!teaching) continue;
        const p = t + s.index * 1.9;
        const lookBoard = .5 + .5 * Math.sin(p * .72);
        const nap=s.index===2 ? Math.max(0,Math.sin(p*.52))**5 : 0;
        s.head.rotation.x = -.16 * lookBoard + .22 * (1 - lookBoard) + .04 * Math.sin(p * 3.1)+.58*nap;
        s.head.position.y=.61-.112*nap;
        s.head.rotation.y = .14 * Math.sin(p * .95) + (s.index - 1) * -.12;
        s.head.rotation.z = .05 * Math.sin(p * 1.7);
        const raise = s.index === 1 ? Math.pow(Math.max(0, Math.sin(t * .55)), 6) : 0;
        s.rightPaw.rotation.x = -1.15 * raise + .14 * Math.sin(p * 7.5) * (1 - raise);
        s.rightPaw.position.y = .32 + .18 * raise;
        s.leftPaw.rotation.x = .05 * Math.sin(p * 2.4);
        s.tail.rotation.z = .28 * Math.sin(p * 2.2);
        const blink = Math.max(.08, Math.min(1, (1 + Math.cos(p * 1.85)) * 18));
        for (const e of s.catEyes) e.scale.y = blink*(1-.95*nap);
        const twitch = Math.max(0, Math.cos(p * 1.4)) ** 28 * Math.sin(p * 24);
        s.catEars[0].rotation.z = .28 + .18 * twitch;
        s.catEars[1].rotation.z = -.28 - .1 * twitch;
      }
      if(teaching) {
        const length = Math.min(1,(t % 5.7)/3.7) * 2.824;
        chalkStick.visible = chalkTip.visible = t%5.7 < 3.7;
        underline.scale.x = length;
        underline.position.x = -6.205+length*.5;
        chalkTip.position.x = -6.205+length;
        chalkStick.position.x = chalkTip.position.x+.069;
        chalkStick.position.y = 1.896+.022*Math.sin(34*t);
      }
      const presenting = activeAt(players,'meeting');
      if (typeof projection === 'function') projection(t, presenting);
      meetingBars.forEach(({bar,height},i)=>{
        bar.scale.y = presenting ? .59 + .36*Math.sin(t*2.14+i*1.17) : height;
        bar.position.y = 1.134 + bar.scale.y/2;
      });
      readingLamp.visible = activeAt(players,'library');
      steam.forEach((puff,i)=>{
        puff.visible = players?.[i?'tbv':'ppa']?.spot==='cafe';
        const age=(t*.8+i*.48)%1;
        puff.position.y = 1.187+age*.562;
        puff.position.x = (i ? -4.407 : -5.879)+Math.sin(age*tau)*.055;
        puff.material.opacity = Math.sin(age*Math.PI)*1.22;
      });
      const second = Math.floor(Date.now() / 1000);
      if (clockSecond === second) return;
      clockSecond = second;
      const now = new Date(second * 1000);
      const minutes = now.getMinutes() + now.getSeconds() / 60;
      const angles = [(now.getHours() + minutes / 60) * tau / 12, minutes * tau / 60];
      hands.forEach((hand, i) => {
        const offset = hand.scale.y / 2;
        hand.position.x = -2.444 + offset * Math.sin(angles[i]);
        hand.position.y = 2.408 + offset * Math.cos(angles[i]);
        hand.rotation.z = -angles[i];
      });
    }
  };
}

const passengerGap = .55;

// The driver's seat is at the local origin. +Z points along the road.
function buildScooter() {
  const {root, box, rounded, disk, ball, rod} = workshop();
  const mint = 0x44cbb0, trim = 0x188984, ivory = 0xffefc7;
  const leather = 0x8b442d, tire = 0x252d3c, silver = 0xb1cbcc;
  // Each transverse section describes z, half width, bottom and top.
  // Rounded sections keep the seat continuous across the change in height.
  function shell(color, sections) {
    const n = 20, positions = [], indices = [];
    const round = t => Math.sign(t) * Math.pow(Math.abs(t), .62);
    sections.forEach(([z, w, bottom, top], row) => {
      for (let j = 0; j < n; j++) {
        const angle = j * tau / n;
        const x = w * round(Math.cos(angle));
        const y = (bottom + top + (top - bottom) * round(Math.sin(angle))) / 2;
        positions.push(x, y, z);
        if (row > 0) {
          const a = (row - 1) * n + j, b = (row - 1) * n + (j + 1) % n;
          indices.push(a, b, a + n, b, b + n, a + n);
        }
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({color, roughness: .7}));
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
  function wheel(z) {
    const radius = .317;
    const outer = new THREE.Mesh(new THREE.TorusGeometry(.235, .082, 10, 28),
      new THREE.MeshStandardMaterial({color:tire, roughness:.94}));
    outer.rotation.y = Math.PI / 2;
    outer.position.set(0, radius, z);
    outer.castShadow = outer.receiveShadow = true;
    root.add(outer);
    disk(ivory, 0, radius, z, .226, .164).rotation.z = Math.PI / 2;
    disk(ink, 0, radius, z, .194, .17).rotation.z = Math.PI / 2;
    disk(silver, 0, radius, z, .166, .176).rotation.z = Math.PI / 2;
    disk(trim, 0, radius, z, .076, .194).rotation.z = Math.PI / 2;
    for (let i = 0; i < 6; i++) {
      const a = tau * i / 6;
      disk(ink, 0, radius + .12 * Math.cos(a), z + .12 * Math.sin(a), .024, .182).rotation.z = Math.PI / 2;
    }
  }
  wheel(-.622);
  wheel(.844);
  shell(mint, [
    [-1.057, 0, .489, .489], [-1.021,.162,.386,.585], [-.915,.255,.35,.625],
    [-.713,.302,.349,.636], [-.49,.295,.349,.635], [-.259,.235,.344,.622],
    [-.034,.197,.299,.585], [.12,.165,.297,.538], [.215,.119,.321,.388], [.237,0,.361,.361]
  ]);
  shell(ivory, [
    [-.809,0,.615,.615], [-.764,.22,.604,.638], [-.66,.272,.605,.652],
    [-.456,.269,.602,.653], [-.237,.245,.586,.628], [0,.223,.544,.59],
    [.124,.179,.538,.578], [.219,0,.561,.561]
  ]);
  shell(leather, [
    [-.809,0,.662,.662], [-.781,.154,.637,.693], [-.719,.241,.625,.719],
    [-.55,.274,.632,.725], [-.404,.269,.625,.717], [-.254,.244,.603,.692],
    [-.102,.227,.557,.682], [0,.22,.565,.68], [.131,.19,.554,.665],
    [.198,.123,.568,.648], [.228,0,.608,.608]
  ]);
  rounded(mint, 0, .324, .302, .697, .106, .669, .052);
  rounded(ink, 0, .379, .286, .609, .023, .501, .01);
  rounded(0xe45147, 0, .532, -1.024, .285, .118, .087, .041);
  box(ivory, 0, .403, -1.006, .206, .112, .037).rotation.x = -.165;
  for (const z of [-.986, -.897, -.808]) rod(silver, [-.191,.681,z], [.191,.681,z], .019);
  // Curved front mudguard, fork and leg shield.
  shell(mint, [
    [.487,0,.497,.497], [.572,.142,.477,.629], [.729,.193,.502,.702],
    [.866,.197,.525,.715], [1.053,.157,.526,.667], [1.177,.096,.526,.582],
    [1.212,0,.537,.537]
  ]);
  rounded(mint, 0, .679, .615, .657, .747, .228, .106).rotation.x = -.226;
  rounded(ivory, 0, .824, .702, .153, .369, .056, .025).rotation.x = -.226;
  for (let i = 0; i < 3; i++) box(trim, 0, .765 + i * .053, .753 - i * .012, .094, .019, .025);
  for (const s of [-1, 1]) {
    rod(silver, [s * .101, .317, .844], [s * .101, .738, .617], .039);
    rod(silver, [s * .191,.681,-.986], [s * .191,.681,-.808], .023);
    rod(silver, [s * .191,.681,-.963], [s * .229,.578,-.826], .022);
    ball(mint, s * .233, .469, -.674, .149, .157, .336);
    for (let i = 0; i < 3; i++) {
      rounded(trim, s * .38, .443 + i * .037, -.699, .017, .019, .174, .008);
    }
    rod(silver,[s * .183,.378,-.275],[s * .336,.378,-.275],.033);
    rounded(ink, s * .295, .368, -.275, .182, .044, .187, .021);
    ball(gold, s * .261, .829, .699, .048, .078, .045);
    rod(silver, [s * .178, 1.074, .489], [s * .366, 1.316, .526], .017);
    ball(trim, s * .386, 1.352, .535, .103, .083, .043);
    ball(0xafdef1, s * .386, 1.352, .513, .088, .069, .031);
    rod(ink, [s * .252, 1.085, .445], [s * .455, 1.085, .445], .036);
    rod(silver, [s * .451, 1.085, .445], [s * .474, 1.085, .445], .039);
  }
  rod(silver, [-.28, 1.085, .445], [.28, 1.085, .445], .022);
  disk(trim, 0, .991, .508, .071, .206);
  rounded(mint, 0, 1.074, .531, .568, .191, .241, .092);
  ball(mint, 0, 1.108, .643, .208, .192, .215);
  disk(ivory, 0, 1.118, .793, .17, .073).rotation.x = Math.PI / 2;
  disk(0xffda6a, 0, 1.118, .841, .137, .045).rotation.x = Math.PI / 2;
  ball(0xfff5bf, 0, 1.118, .864, .114, .114, .036);
  root.name = 'Scooter';
  return root;
}

export function buildTown(portrait = false) {
  const {root, box, rounded, disk, rod, ball, tuft, plant, seat, legSet, bookPile} = workshop();
  const layout = roomLayout(root, portrait);
  const coral = 0xd56e5e, teal = 0x347969, lime = 0x92c947, stone = 0xe8cfac;
  const lanterns = [];
  function lantern(x, y, z, color) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    disk(walnut, 0, -.129, 0, .018, .257, group);
    ball(color, 0, -.487, 0, .237, .311, .237, group);
    for (const height of [-.214, -.769]) disk(gold, 0, height, 0, .135, .059, group);
    disk(0xe8993d, 0, -.875, 0, .047, .16, group);
    group.traverse(part => { part.userData.dynamic = true; });
    root.add(group);
    lanterns.push(group);
  }
  function tree(x, z, s) {
    disk(walnut, x, s * .86, z, s * .134, 1.72 * s);
    for (const side of [-1, 1]) {
      rod(walnut, [x, s, z], [x + side * s * .5, 1.6 * s, z + .1], .082 * s);
      ball(side < 0 ? 0x5e9766 : 0x7ab367, x + side * .38 * s, 1.9 * s, z, .743 * s, .831 * s, .773 * s);
    }
    ball(0x91bd62, x, 2.49 * s, z, .828 * s, .776 * s, .839 * s);
    for (let i = 0; i < 7; i++) {
      const a = i * tau / 7;
      ball(0xf29b24, x + .663 * Math.sin(a) * s, (2.106 + .559 * Math.cos(a)) * s, z + .586 * s,
        .103 * s, .11 * s, .099 * s);
    }
  }
  function canopy(cx, width, main) {
    const panel = width / 13;
    for (let i = -6; i <= 6; i++) {
      const x = cx + i * panel;
      const color = i % 2 ? cream : main;
      box(color, x, 2.844, -4.093, panel, .1, 1.714).rotation.x = .31;
      rounded(color, x, 2.476, -3.308, panel + .002, .303, .153, .064);
    }
    for (const side of [-1, 1]) {
      const x = cx + side * (width / 2 - .091);
      rod(walnut, [x, 1.887, -4.756], [x, 2.511, -3.377], .04);
    }
    // Bougainvillea trailing from narrow Old Quarter balconies.
    const wall=main===coral ? 0xffdaa1 : 0xf8bd78;
    box(wall,cx,3.94,-4.99,width,1.47,.284);
    box(cream,cx,4.731,-4.99,width+.075,.13,.41);
    for(const side of [-1,1]) {
      const x=cx+side*1.433;
      rounded(walnut,x,3.945,-4.799,1.907,1.227,.163,.092);
      box(0x95cac6,x,3.945,-4.703,1.731,1.078,.061);
      box(cream,x,3.945,-4.662,.064,1.077,.037);
      for(const dir of [-1,1]) {
        const shutter=x+dir*1.046;
        rounded(teal,shutter,3.945,-4.703,.284,1.223,.153,.057);
        for(let i=0; i<6; i++) box(0x71ae92,shutter,3.524+i*.168,-4.612,.222,.052,.045);
      }
      rounded(oak,x,3.424,-4.481,2.201,.347,.433,.054);
      for(let i=0;i<13;i++){
        const a=x-.971+.163*i;
        ball(i%2?0x538855:0x86b562,a,3.586+.059*Math.cos(i*2),-4.323,.193,.179,.182);
        ball(i%3?0xea7d8d:0xffbbad,a,3.673+.079*Math.sin(i),-4.203,.113,.117,.126);
        if(i%5===0) for(let j=0;j<4;j++) {
          ball(0x48945e,a,3.449-.122*j,-4.212+j*.069,.109,.129,.124);
          ball(0xf78da8,a+.067,3.404-.12*j,-4.088+j*.07,.071,.079,.093);
        }
      }
    }
  }
  function groceryBin(x, z, color) {
    box(walnut, x, .348, z, .861, .612, .778);
    for (const side of [-1, 1]) {
      box(honey, x + side * .402, .641, z, .082, .408, .785);
      box(oak, x, .536, z + side * .369, .802, .348, .074);
    }
    for (const y of [.208, .456, .703]) box(honey, x, y, z + .396, .883, .096, .081);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        ball(color, x + (i - 1) * .242, .8 + .041 * j, z + (j - 1) * .232, .131, .141, .131);
      }
    }
    box(cream, x, .613, z + .458, .33, .193, .044);
    box(jade, x, .61, z + .487, .204, .037, .019);
  }
  // Paving, a recessed street, kerbstones and pedestrian crossings.
  box(0xc49374, 0, -.17, 0, 18, .297, 10);
  for (let i = 0; i < 18; i++) {
    for (let j = 0; j < 6; j++) {
      box((i + 2 * j) % 4 ? stone : 0xefd9b8, -8.5 + i, -.027, -4.5 + j, .981, .058, .982);
    }
    // Keep a continuous walking lane between the displays and the scooter lane.
    box(i % 3 ? stone : 0xefd9b8, -8.5 + i, -.027, 1.26, .981, .058, .515);
    box(cream, -8.5 + i, .009, 1.591, .979, .075, .164);
    box(cream, -8.5 + i, .009, 4.907, .979, .075, .177);
  }
  box(0x787f88, 0, -.056, 2.986, 18, .107, 3.74);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) box(cream, side * (2.07 + i * 1.727), .004, 3.003, .982, .012, .089);
    for (let i = 0; i < 6; i++) box(cream, side * 7.207, .004, 2.016 + i * .475, 1.427, .011, .219);
    for (const z of [1.79, 4.632]) box(0xffdb86, side * 4.5, .004, z, 9, .011, .059);
  }
  const reflections=[];
  for (const x of [-7.9,-4.06,4.98,7.79]) {
    const wet=glow(root,0xffde92,x,.025,2.635,1.09,4.012,.42,true);
    wet.name='Wet pavement';
    reflections.push(wet);
  }
  // Tree-lined stone pavement outside the scooter lane.
  for(let i=0;i<22;i++){
    box(i%2?0xf5dfbe:0xe7c9a2,-8.59+i*.818,-.104,5.564,.805,.209,1.153);
  }
  for(const x of [-7.76,-3.22,3.012,7.927]){
    rounded(cream,x,.176,5.787,1.394,.413,.694,.093);
    rounded(0x684b3a,x,.38,5.787,1.265,.077,.599,.035);
    tree(x,5.79,.689);
    for(let i=0;i<8;i++) {
      ball(i%2?jade:lime,x-.499+.144*i,.473,5.786,.154,.123,.13);
      ball(i%2?porcelain:gold,x-.509+.144*i,.601,5.809,.069,.071,.068);
    }
  }
  // Passers-by take the far sidewalk and shelter under their hats in the rain.
  const pedestrians = [0x5b92aa,0xf79f7b].map((colour,i)=>{
    const passer = section(root);
    const sphere = new THREE.SphereGeometry(1,9,6);
    passer.add(sphere,colour,0,.439,0,.253,.309,.236);
    passer.add(sphere,0xe9ae7f,.057,.832,0,.252,.24,.235);
    passer.add(sphere,0x553f37,-.043,.91,0,.269,.224,.251);
    for(const sign of [-1,1]){
      passer.add(sphere,ink,.249,.856,sign*.106,.039,.048,.044);
      passer.add(sphere,colour,.018,.471,sign*.21,.099,.196,.098);
      passer.add(sphere,ink,sign*.079,.156,sign*.124,.123,.149,.091);
      passer.add(sphere,cream,sign*.079+.043,.077,sign*.124,.144,.074,.103);
    }
    if(i===0) passer.add(new THREE.ConeGeometry(.443,.294,16),0xf8d287,.044,1.168,0);
    else passer.add(sphere,0x823e2f,-.213,1.043,0,.188,.183,.18);
    const model=passer.finish();
    model.name='Pedestrian';
    return model;
  });

  // Produce shop. The fruit crates frame the open space under the awning.
  box(0xffc962, -5.993, 1.613, -4.889, 5.959, 3.23, .206);
  box(teal, -5.993, 3.193, -4.889, 6.046, .221, .26);
  box(teal, -5.993, .332, -4.686, 5.916, .654, .448);
  for (let row = 0; row < 3; row++) {
    const y = .626 + row * .504;
    box(honey, -5.914, y, -4.521, 5.078, .086, .507);
    for (let i = 0; i < 17; i++) {
      const x = -8.176 + i * .285;
      const color = books[(Math.floor(i / 3) + row * 2) % books.length];
      if (row % 2) {
        disk(color, x, y + .198, -4.51, .11, .317);
        disk(cream, x, y + .366, -4.51, .088, .061);
        disk(porcelain, x, y + .191, -4.51, .112, .096);
      } else {
        box(color, x, y + .227, -4.501, .226, .37, .234);
        box(cream, x, y + .239, -4.38, .164, .111, .019);
      }
    }
  }
  canopy(-5.993, 5.956, jade);
  for (const x of [-8.644, -3.149]) {
    box(teal, x, 1.219, -4.432, .169, 2.443, .682);
    box(honey, x, .706, -4.432, .221, .155, .713);
  }
  groceryBin(-8.191, -2.993, coral);
  groceryBin(-8.191, -1.914, lime);
  groceryBin(-8.191, -.839, 0xffa326);
  groceryBin(-5.016, -3.671, 0xffaa2c);
  groceryBin(-3.947, -3.671, coral);
  plant(-3.042, .029, -3.731, .92, teal);
  const shop = root.children.length;
  rounded(coral, -5.963, .192, -1.472, .562, .377, .415, .064);
  rounded(cream, -5.963, .381, -1.472, .589, .064, .452, .032);
  for (const side of [-1, 1]) ball(side < 0 ? jade : gold, -5.963 + side * .121, .415, -1.472, .118, .116, .131);
  layout.turn('shop', shop, -6.32, -2.417, -6.968, -1.97);
  plant(-8.229, 0, .336, 1.113);
  // Bicycle parked in front of the shop, a basket on its handlebars.
  for (const x of [-6.739, -5.341]) {
    disk(ink, x, .424, .348, .421, .101).rotation.x = Math.PI / 2;
    disk(0xd6e5cd, x, .424, .348, .348, .119).rotation.x = Math.PI / 2;
    disk(ink, x, .424, .348, .07, .163).rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) box(0xa1ab9e, x, .424, .414, .031, .685, .024).rotation.z = i * Math.PI / 3;
  }
  const bikeFrame = [[-6.739,.424], [-6.084,.386], [-6.245,1.002], [-6.739,.424],
    [-6.245,1.002], [-5.521,.911], [-6.084,.386], [-5.521,.911], [-5.341,.424]];
  for (let i = 1; i < bikeFrame.length; i++) rod(coral, [...bikeFrame[i-1],.47], [...bikeFrame[i],.47], .041);
  rounded(walnut, -6.252, 1.052, .47, .329, .092, .192, .043);
  rod(ink, [-5.521, .911, .47], [-5.607, 1.251, .47], .039);
  box(ink, -5.607, 1.251, .47, .067, .065, .546);
  rounded(oak, -5.144, 1.033, .47, .44, .346, .427, .048);
  box(honey, -5.144, 1.171, .47, .477, .084, .469);
  for (let i = 0; i < 4; i++) tuft(i % 2 ? pink : cream, -5.29 + i * .099, 1.27 + i % 2 * .06, .48, .129, .14, .136);

  // A little school gate and outdoor reading bench beside the market.
  const study = root.children.length;
  // Centre the bench behind the streetlamp so its post passes between the readers.
  const gateX = -4.317, gateZ = portrait ? -2.214 : -2.636;
  for (const side of [-1, 1]) {
    const x = gateX + side * 1.147;
    box(teal, x, 1.038, gateZ, .165, 2.076, .204);
    box(cream, x, .266, gateZ, .289, .535, .349);
    box(gold, x, .539, gateZ, .319, .104, .383);
  }
  rounded(teal, gateX, 2.058, gateZ, 2.616, .708, .259, .093);
  rounded(gold, gateX, 2.412, gateZ, 2.769, .135, .454, .04);
  for (const side of [-1, 1]) {
    rounded(cream, gateX + side * .189, 2.067, gateZ + .158, .362, .388, .082, .033).rotation.z = side * .156;
    for (const dy of [-.059, .053]) {
      box(oak, gateX + side * .189, 2.067 + dy, gateZ + .205, .221, .026, .033).rotation.z = side * .156;
    }
    disk(gold, gateX + side * .874, 2.067, gateZ + .128, .088, .055).rotation.x = Math.PI/2;
  }
  legSet(gateX, 0, -1.559, 1.922, .477, .421, teal, .108);
  rounded(honey, gateX, .427, -1.559, 2.456, .143, .749, .041);
  for (const h of [.66, .921]) rounded(oak, gateX, h, -1.923, 2.408, .213, .094, .04);
  for (const side of [-1,1]) box(teal, gateX + side * .961, .728, -1.967, .095, .621, .12);
  rounded(coral, gateX - .974, .341, -.957, .464, .633, .344, .099);
  rounded(gold, gateX - .974, .268, -.786, .357, .239, .131, .052);
  rounded(walnut, gateX - .974, .678, -.957, .197, .087, .076, .027);
  bookPile(gateX + .969, .033, -.889, 3);
  layout.turn('study', study, gateX, -1.559, -3.462, -1.532);

  // Café terrace, tall glass doors and a wall-mounted cup sign.
  box(0xffdfa4, -.116, 1.633, -4.879, 5.767, 3.268, .196);
  box(walnut, -.116, 3.219, -4.857, 5.819, .161, .304);
  for (const x of [-1.825, -.118, 1.589]) {
    box(walnut, x, 1.151, -4.721, 1.522, 2.258, .165);
    box(0x86c7ca, x, 1.358, -4.619, 1.355, 1.615, .083);
    for (const y of [.572, 1.638]) box(cream, x, y, -4.537, 1.384, .082, .097);
    box(cream, x, 1.369, -4.532, .069, 1.577, .098);
    for (const side of [-1, 1]) box(0xb3e3da, x + side * .339, 1.082, -4.564, .068, .814, .027).rotation.z = -.428;
  }
  canopy(-.116, 5.752, coral);
  disk(walnut, -.116, 2.673, -3.24, .595, .147).rotation.x = Math.PI / 2;
  disk(gold, -.116, 2.673, -3.154, .513, .067).rotation.x = Math.PI / 2;
  rounded(porcelain, -.171, 2.604, -3.094, .505, .348, .148, .073);
  disk(porcelain, .104, 2.613, -3.108, .139, .083).rotation.x = Math.PI / 2;
  disk(gold, .117, 2.613, -3.061, .073, .029).rotation.x = Math.PI / 2;
  for (const x of [-.278, -.082]) rounded(cream, x, 2.906, -3.056, .042, .17, .045, .02).rotation.z = -.25;
  for (const x of [-2.364, 2.072]) {
    plant(x, 0, -3.961, 1.245, 0x5ca194);
    lantern(x, 2.434, -3.26, coral);
  }
  rounded(0xc86f45, -.115, .004, -1.808, 4.763, .035, 3.209, .017);
  for (let i = 0; i < 12; i++) box(i % 2 ? honey : 0xefab67, -.115, .024, -3.243 + i * .263, 4.67, .019, .248);
  const coffee = root.children.length;
  for (const side of [-1, 1]) {
    const x = -.115 + side * .777;
    seat(x, -2.427, teal);
    seat(x, -.591, teal, -1);
    disk(walnut, x, .387, -1.524, .086, .724);
    disk(walnut, x, .08, -1.524, .353, .094);
    disk(cream, x, .732, -1.524, .69, .105);
    disk(0x91572f, x, .958, -1.524, .127, .35);
    disk(porcelain, x, 1.132, -1.524, .112, .028);
    rod(coral, [x, 1.136, -1.524], [x - side * .109, 1.39, -1.541], .02);
    disk(porcelain, x + side * .379, .8, -1.492, .214, .035);
    ball(0xc97435, x + side * .379, .87, -1.492, .168, .099, .114);
  }
  layout.turn('coffee', coffee, -.115, -1.524, -.115, -1.559);
  if (portrait) tree(-1.94, .134, .53);
  else tree(-2.003, .039, .705);
  tree(2.733, -.105, .91);

  // A courtyard with terracotta tiles, a low garden wall and a tiled country house.
  box(0x9bcf63, 5.956, .008, -1.987, 6.02, .022, 5.968);
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 5; j++) {
      box((i + j) % 3 ? 0xd58456 : 0xe59965, 3.626 + .615 * i, .026, -4.435 + j * .636, .607, .043, .624);
    }
  }
  for (let i = 0; i < 4; i++) box(stone, 5.798, .022, -1.219 + i * .588, 2.107, .041, .483);
  box(0xffd591, 5.859, 1.317, -4.847, 5.751, 2.611, .23);
  for (const x of [3.493, 4.694, 5.884, 7.074, 8.263]) {
    box(walnut, x, 1.212, -4.626, 1.083, 2.326, .209);
    box(0xb96942, x, .503, -4.518, .864, .654, .062);
    box(0x574337, x, 1.608, -4.518, .864, 1.204, .062);
    for (let i = 0; i < 5; i++) box(oak, x + (i - 2) * .162, 1.605, -4.453, .055, 1.213, .073);
    for (const y of [1.342, 1.869]) box(oak, x, y, -4.445, .905, .054, .079);
  }
  for (const x of [3.344, 8.357]) {
    disk(walnut, x, 1.18, -3.42, .128, 2.302);
    disk(cream, x, .156, -3.42, .209, .278);
    disk(oak, x, 2.225, -3.42, .196, .256);
  }
  box(walnut, 5.864, 2.36, -3.399, 5.897, .21, .251);
  for (let i = 0; i < 26; i++) {
    const x = 2.937 + i * .235;
    box(coral, x, 2.839, -4.087, .237, .135, 2.025).rotation.x = .369;
    rod(i % 2 ? 0xb34738 : 0xc45438, [x, 3.236, -5.018], [x, 2.523, -3.139], .077);
  }
  box(walnut, 5.86, 3.239, -4.994, 6.211, .188, .153);
  lantern(4.141, 2.275, -3.364, coral);
  lantern(7.578, 2.275, -3.364, coral);
  if (portrait) tree(8.351, -2.761, .753);
  else tree(8.351, -1.323, 1.071);
  for (const x of [3.947, 7.488]) {
    rounded(cream, x, .178, .397, 1.469, .337, .621, .054);
    for (let i = 0; i < 9; i++) {
      const px = x + (i - 4) * .13;
      const pz = .391 + (i % 2 ? .131 : -.129);
      tuft(jade, px, .43, pz, .188, .198, .175);
      tuft([gold, pink, coral][i % 3], px, .592, pz, .126, .119, .131);
    }
  }
  const porch = root.children.length;
  legSet(3.87, .032, -1.978, .823, .541, .523, walnut);
  box(honey, 3.87, .581, -1.978, 1.048, .127, .784);
  plant(3.862, .65, -1.978, .826, 0x5ca194);
  layout.turn('porch', porch, 5.848, -2.223, 5.872, -2.002, .93);

  const scooter = buildScooter();
  // The lens and road reflection use the vehicle's local coordinates so both
  // follow the forks on the return bend, without moving a scene light.
  const headlight = glow(scooter,0xffef96,0,1.115,.939,1.24,1.24,1.45);
  const tail = glow(scooter,0xff4832,0,.542,-1.095,.79,.79,1.12);
  const beam = glow(scooter,0xffecad,0,.058,2.182,1.84,3.068,.61,true);
  headlight.visible = tail.visible = beam.visible = false;
  const lamp = litSurface(box(gold,-5.996,2.282,-3.36,4.29,.078,.083),0xffdd78);
  const shopGlow = glow(root,0xffc854,-5.996,2.199,-3.198,5.152,1.64,.75);
  const signGlow = glow(root,0xffc458,-.116,2.69,-2.984,2.51,2.51,.65);
  lamp.visible = shopGlow.visible = signGlow.visible = false;
  const yaw = 1.04, roadZ = 3.02;
  scooter.position.set(0, 0, roadZ);
  scooter.rotation.y = yaw;
  root.add(scooter);
  return {
    root, scooter,
    spots: layout.seats([
      {id:'shop', name:'Ghé cửa hàng', at:[-6.32, .761, -2.339], seats:[[-7.04, -2.417, .261], [-5.6, -2.417, -.261]]},
      {id:'study', name:'Đi học', at:[portrait ? -3.46 : gateX, 1.056, -1.53], seats:[[gateX - .73, -1.559, .132], [gateX + .73, -1.559, -.132]]},
      {id:'coffee', name:'Hẹn ở quán cà phê', at:[-.115, .833, -1.585], seats:[[-.892, -2.427, .215], [.662, -2.427, -.215]]},
      {id:'porch', name:'Về quê', at:[5.838, .649, -2.215], seats:[[5.139, -2.223, .191], [6.557, -2.223, -.191]]},
      {id:'car', name:'Đi xe máy', at:[0, .917, roadZ], seats:[
        [-passengerGap * Math.sin(yaw), roadZ - passengerGap * Math.cos(yaw), yaw], [0, roadZ, yaw]
      ]}
    ]),
    update(t, players, weather={}) {
      for (const wet of reflections) {
        wet.visible=Boolean(weather.rain);
        wet.material.opacity=weather.night ? .65 : .19;
      }
      pedestrians.forEach((person,i)=>{
        const phase=t*(i===0 ? .112 : .085)+i*2.47;
        const direction=Math.cos(phase);
        const x=8.52*Math.sin(phase);
        const pass=1-Math.min(Math.abs(x-8.52*Math.sin(t*(i===0 ? .085 : .112)+(1-i)*2.47))/1.31,1);
        person.position.set(x,.045+.045*Math.abs(Math.sin(t*4)),5.095+(i ? 1 : -1)*.246*pass);
        person.rotation.y=direction>=0 ? 0 : Math.PI;
        person.rotation.x=.044*Math.sin(t*4);
      });
      headlight.visible = tail.visible = beam.visible = activeAt(players,'car');
      lamp.visible = shopGlow.visible = Boolean(weather.night)||activeAt(players,'shop');
      signGlow.visible = Boolean(weather.night)||activeAt(players,'coffee');
      signGlow.material.opacity = .42+.13*Math.sin(t*2.89);
      lanterns.forEach((light, i) => { light.rotation.z = Math.sin(t * 1.551 + i * .44) * .078; });
    }
  };
}
