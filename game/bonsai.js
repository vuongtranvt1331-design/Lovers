import * as T from './three.module.js';
import { RoundedBoxGeometry } from './RoundedBoxGeometry.js';

const { sin, cos, PI } = Math;
const tau = 2 * PI;
const jade = 0x267c72, pine = 0x164c50, brass = 0xffbe52, porcelain = 0xffe5ac;
const glaze = new T.MeshLambertMaterial({vertexColors: true});
const orb = new T.IcosahedronGeometry(1, 1);
const smooth = new T.SphereGeometry(1, 18, 12);
const petalShape = new T.DodecahedronGeometry(1);
const stone = new T.IcosahedronGeometry(1, 0);
const box = new RoundedBoxGeometry(1, 1, 1, 2, .077);
const disk = new T.CylinderGeometry(1, 1, 1, 36);
const leaf = new T.SphereGeometry(1, 12, 8);
const bud = leaf.attributes.position;
for (let i = 0; i < bud.count; i++) {
  const x = bud.getX(i);
  const taper = 1 - .71 * Math.abs(x);
  bud.setXYZ(i, x, bud.getY(i) * taper + .6 * (1 - x * x), bud.getZ(i) * taper);
}
leaf.computeVertexNormals();

function attach(parent, mesh) {
  mesh.userData.dynamic = true;
  mesh.layers.enable(1);
  parent.add(mesh);
  return mesh;
}

// Bake each rigid section into one mesh. Only the foliage pads move independently.
function section(parent, x = 0, y = 0, z = 0) {
  const positions = [], normals = [], colors = [], indices = [];
  const point = new T.Vector3(), tint = new T.Color(), matrix = new T.Matrix4();
  const normal = new T.Matrix3(), angles = new T.Euler(0, 0, 0, 'YXZ');

  function add(shape, color, px = 0, py = 0, pz = 0, w = 1, h = 1, d = 1, rx = 0, ry = 0, rz = 0) {
    matrix.makeRotationFromEuler(angles.set(rx, ry, rz));
    matrix.scale(point.set(w, h, d)).setPosition(px, py, pz);
    normal.getNormalMatrix(matrix);
    tint.set(color);
    const start = positions.length / 3;
    const a = shape.attributes;
    for (let i = 0; i < a.position.count; i++) {
      point.fromBufferAttribute(a.position, i).applyMatrix4(matrix);
      positions.push(point.x, point.y, point.z);
      point.fromBufferAttribute(a.normal, i).applyNormalMatrix(normal);
      normals.push(point.x, point.y, point.z);
      colors.push(tint.r, tint.g, tint.b);
    }
    if (shape.index) {
      for (const index of shape.index.array) indices.push(start + index);
    } else {
      for (let i = 0; i < a.position.count; i++) indices.push(start + i);
    }
  }

  function branch(color, points, bottom, top = bottom) {
    const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
    const steps = points.length * 3;
    const shape = new T.TubeGeometry(curve, steps, 1, 8);
    const vertices = shape.attributes.position;
    for (let i = 0; i <= steps; i++) {
      const center = curve.getPointAt(i / steps);
      const radius = bottom + (top - bottom) * i / steps;
      for (let j = 0; j <= 8; j++) {
        const k = i * 9 + j;
        point.fromBufferAttribute(vertices, k).sub(center).multiplyScalar(radius).add(center);
        vertices.setXYZ(k, point.x, point.y, point.z);
      }
    }
    add(shape, color);
  }

  function finish() {
    const shape = new T.BufferGeometry();
    shape.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    shape.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    shape.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    shape.setIndex(indices);
    const mesh = attach(parent, new T.Mesh(shape, glaze));
    mesh.position.set(x, y, z);
    return mesh;
  }
  return {add, branch, finish};
}

function lathe(profile) {
  return new T.LatheGeometry(profile.map(p => new T.Vector2(...p)), 40);
}

function pot(base, stage) {
  const {add, branch} = base;
  if (stage <= 2) {
    // Freckled cream stoneware with a scalloped handle and hand-painted heart.
    add(disk, 0x99502d, 0, .117, 0, 1.119, .22, 1.119);
    add(lathe([[1.02,.17],[1.32,.32],[1.54,.59],[1.67,.98],[1.7,1.27],[1.62,1.33],[1.55,1.18]]), 0xffd59a);
    add(disk, 0xd17544, 0, 1.29, 0, 1.716, .104, 1.716);
    add(disk, porcelain, 0, 1.355, 0, 1.742, .096, 1.742);
    add(disk, 0xad6041, 0, 1.412, 0, 1.589, .041, 1.589);
    branch(0xe59755, [[1.43,1.12,0],[2.05,1.276,0],[2.278,1.06,0],[2.22,.71,0],[1.92,.49,0],[1.38,.54,0]], .148);
    for (const side of [-1, 1]) {
      add(smooth, 0xe86756, side * .104, .82, 1.605, .168, .26, .062, .22, 0, -side * .652);
    }
    for (let i = 0; i < 25; i++) {
      const a = (i + 1) * tau / 26;
      const r = i % 2 ? 1.69 : 1.58;
      add(orb, 0xde935b, r * sin(a), i % 2 ? 1.105 : .719, r * cos(a), .044, .038, .044);
    }
    return 1.442;
  }
  if (stage === 3) {
    add(disk, 0x984527, 0, .1, 0, 1.66, .2, 1.24);
    add(lathe([[1.624,.161],[1.854,.31],[2.02,.64],[2.04,.876]]), 0xe58a4e, 0, 0, 0, 1, 1, .719);
    add(disk, 0xb15531, 0, .86, 0, 2.095, .153, 1.513);
    add(disk, brass, 0, .939, 0, 2.081, .033, 1.511);
    return .962;
  }
  for (const s of [-1, 1]) {
    for (const side of [-1, 1]) add(box, pine, s * 1.618, .143, side * .991, .445, .286, .424);
  }
  add(box, pine, 0, .412, 0, 4.051, .485, 2.669);
  add(box, jade, 0, .513, 0, 4.121, .434, 2.733);
  add(box, 0x123f43, 0, .784, 0, 4.386, .231, 2.932);
  add(box, 0x409583, 0, .887, 0, 4.41, .092, 2.957);
  add(box, stage > 4 ? brass : 0x75bfa2, 0, .66, 0, 4.15, .052, 2.755);
  if (stage >= 6) {
    for (const sign of [-1, 1]) {
      for (const side of [-1, 1]) {
        add(box, brass, sign * 1.746, .492, side * 1.375, .083, .313, .033);
        add(box, brass, sign * 1.61, .431, side * 1.375, .318, .061, .03);
      }
    }
    add(box, brass, 0, .492, 1.371, .224, .224, .064, 0, 0, PI / 4);
    add(box, jade, 0, .492, 1.401, .104, .104, .044, 0, 0, PI / 4);
  }
  return .94;
}

function grow(parent, stage, dry) {
  // Seed the little stones and blossoms so a change in hydration preserves their placement.
  let seed = 6937 + stage;
  const random = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
  const pads = [];
  const base = section(parent);
  const {add, branch} = base;
  const level = pot(base, stage);
  const sapling = stage <= 2, young = stage <= 3;
  const shade = dry ? 0x737555 : 0x167459;
  const moss = dry ? 0x9a915c : 0x69ad46;
  const palette = dry ? [0x888361,0xad9a62,0xb7ac74] : [0x439f59,0x7ec74b,0xb3dd55];
  const bark = dry ? 0x79503a : 0x834221;
  const earth = dry ? 0xb8a08b : 0x663628;
  const width = sapling ? 1.485 : 1.946;
  add(young ? disk : box, earth, 0, level - .022, 0, young ? width : 3.971, .077, young ? 1.394 : 2.528);
  for (let i = 0; i < 39; i++) {
    const a = i * 2.4, r = Math.sqrt(i / 42);
    const x = cos(a) * width * r, z = sin(a) * (sapling ? 1.28 : 1.106) * r;
    const size = .073 + random() * .119;
    const sprig = i % 3 !== 0 && !sapling;
    const color = sprig ? (i % 2 ? moss : palette[0]) : [0xad8571,0xeabf8a,0xc6b9a8,0x845e55][i % 4];
    add(sprig ? orb : stone, color, x, level + .041, z, size * 1.32, size * .71, size, 0, a);
  }
  if (dry) {
    for (let i = 0; i < 5; i++) {
      const x = -.9 + i * .43;
      branch(0x745340, [[x,level+.021,.15],[x+.11,level+.021,.51],[x-.16,level+.021,.849]], .017);
      add(leaf, palette[i % 3], x, level + .096, .99, .21, .049, .108, .322, i * 2);
    }
  }

  if (sapling) {
    const stem = dry ? 0x868041 : 0x479c42;
    const fork = stage === 1 ? 2.532 : 3.21;
    branch(stem, [[0,level,0],[-.066,1.98,0],[.089,2.33,-.032],[0,fork,-.033]], .107, .071);
    for (let i = 0; i < stage * 2; i++) {
      const side = i % 2 ? -1 : 1;
      const node = section(parent, 0, fork - (i > 1 ? .901 : .011), -.033);
      const size = stage === 1 ? 1.024 : i > 1 ? .779 : .729;
      const color = dry ? palette[i % 3] : [0x80cd46,0x94d63f,0x51b852,0x64bf3d][i];
      node.add(leaf, color, size, 0, 0, size, size * .219, size * .521);
      node.branch(dry ? 0xd1bd7e : 0xd9ee78, [[0,0,0],[size * .53,size * .269,0],
        [size,size * .347,0],[size * 1.79,size * .131,0]], .031, .009);
      const mesh = node.finish();
      mesh.rotation.set(.16, (side < 0 ? PI : 0) + side * (i > 1 ? -.383 : .01),
        (dry ? -.438 : .378) + .094 * (i % 2), 'YXZ');
      pads.push({mesh, tilt: mesh.rotation.z});
    }
  } else {
    const age = stage - 3;
    const trunk = .196 + age * .043;
    const top = 3.34 + .151 * age;
    const main = [[-.31,level,0],[.081,1.39,.054],[.319,1.821,.025],
      [-.362,2.413,-.042],[.079,top-.553,-.222],[-.315,top,-.37]];
    branch(bark, main, trunk, .105);
    for (let i = 0; i < 3; i++) {
      const ridge = main.map(([x,y,z], j) => {
        const r = (1 - j / 5) * (trunk - .102) + .102, a = .653 * (i - 1) + .428 * sin(j * 2.75);
        return [x + r * sin(a), y, z + r * cos(a)];
      });
      branch(i === 0 ? 0x633222 : 0xae6535, ridge, trunk * .208, .012);
    }
    for (let i = 0; i < 7; i++) {
      const a = i * tau / 7;
      const x = cos(a) * (1.21 + .055 * age), z = sin(a) * .983;
      branch(i % 2 ? bark : 0x9c5531, [[.031,1.438,0],[x*.27,1.194,z*.49],
        [x*.689,level+.116,z*.719],[x,level+.024,z]], trunk * .643, .019);
    }
    const pad = (x, y, z, w, h, d, from) => {
      const height = y - (dry ? .18 : 0);
      if (from) {
        const [ax, ay, az] = from;
        branch(bark, [from, [ax + (x-ax)*.39,ay+.078,az*.5], [x*.83, height-.332,z], [x,height,z]],
          trunk * .487, .065);
      }
      const crown = section(parent, x, height, z);
      const high = h * (dry ? .653 : 1);
      crown.add(orb, shade, 0, 0, 0, w, high * .742, d);
      for (let i = 0; i < 27; i++) {
        const a = i * 2.39996, r = Math.sqrt(i / 27);
        const px = w * cos(a) * r * .867, pz = d * sin(a) * r * .86;
        const py = high * (.816 - r * r * (dry ? 1.434 : .878));
        const color = palette[(i + (r < .58 ? 1 : 0)) % 3];
        const size = .258 + random() * .127;
        crown.add(orb, color, px, py, pz, w * size, high * .59, d * size, 0, a);
        crown.add(stone, palette[2], px, py + high * .514, pz, w * .19, .064, d * .129, 0, -a, dry ? -.54 : .22);
      }
      if (stage >= 6) {
        const count = [5, 6, 12, 10][stage - 6];
        for (let i = 0; i < count; i++) {
          const a = (i + .122) * 2.39996, radius = .27 + .66 * Math.sqrt(i / count);
          const px = w * cos(a) * radius;
          const pz = d * sin(a) * radius + .076;
          const py = high * (1.427 - radius * radius * (dry ? 1.434 : .953));
          const petal = dry ? 0xc49895 : [0xff93ae, 0xffc2be, 0xfff6d9, 0xff7293][i % 4];
          if (stage === 6) {
            crown.add(orb, petal, px, py, pz, .076, .104, .076);
          } else {
            const scale = .838 + .382 * random();
            for (let k = 0; k < 5; k++) {
              const angle = k * tau / 5 + a;
              crown.add(petalShape, petal, px + .09 * scale * cos(angle), py + .059 * scale * sin(angle),
                pz - .067 * scale * sin(angle), .087 * scale, .069 * scale, .076 * scale);
            }
            crown.add(stone, dry ? 0x9c8260 : 0xffbd29, px, py+.034, pz+.035, .065, .058, .058);
          }
        }
      }
      const mesh = crown.finish();
      mesh.rotation.z = dry ? -.168 * Math.sign(x) : 0;
      pads.push({mesh, tilt: mesh.rotation.z});
    };
    const extent = age * .084;
    pad(-.315,top,-.37,1.02 + extent,.426,.767 + extent * .44);
    pad(-1.449-extent,top-.704,.06,.742+extent*.57,.333,.601+extent*.55, main[3]);
    pad(1.271+extent,top-1.049,.131,.796+extent*.7,.366,.603+extent*.72, main[2]);
    if (stage >= 5) pad(-1.425-extent,1.87,.563,.802,.298,.616, main[2]);
    if (stage >= 8) pad(1.106,top-.389,-.717,.845,.292,.734, main[4]);
    if (stage === 9) {
      pad(2.583,2.642,.251,.654,.262,.54, [1.482,2.946,.14]);
      const bell = section(parent, 2.242, 2.504, .437);
      const red = dry ? 0xb3745e : 0xee4141;
      const gold = dry ? 0xa68751 : brass;
      bell.branch(red, [[0,0,0],[0,-.402,0]], .026);
      for (const s of [-1, 1]) {
        bell.add(orb, red, s*.091, -.246, 0, .104,.064,.054, 0, 0, .3*s);
      }
      bell.add(lathe([[.183,-.713],[.175,-.65],[.129,-.594],[.118,-.478],[.052,-.393],[0,-.39]]), gold);
      bell.add(smooth, gold, 0,-.746,0,.065,.08,.065);
      pads.push({mesh: bell.finish(), tilt: 0, bell: true});
    }
  }
  base.finish();
  return {pads, level};
}

function softDisk(color, opacity) {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {tint: {value: new T.Color(color)}, opacity: {value: opacity}},
    vertexShader: `
      varying vec2 coord;
      void main() {
        coord = uv * 2.0 - 1.0;
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 coord;
      uniform vec3 tint;
      uniform float opacity;
      void main() {
        float alpha = 1.0 - smoothstep(0.0, 1.0, length(coord));
        gl_FragColor = vec4(tint, alpha * opacity);
        #include <colorspace_fragment>
      }`,
  });
}

export function createBonsai() {
  const root = new T.Group();
  const plant = new T.Group();
  const foliage = glaze.clone();
  root.add(plant);
  const plane = new T.PlaneGeometry();
  const shadow = attach(root, new T.Mesh(plane, softDisk(0x362325, .65)));
  shadow.position.y = .062;
  shadow.rotation.x = -PI / 2;
  shadow.scale.set(6.6, 4.41, 1);

  const stamp = new T.Object3D();
  function particles(shape, material, count) {
    const pool = attach(root, new T.InstancedMesh(shape, material, count));
    pool.instanceMatrix.setUsage(T.DynamicDrawUsage);
    pool.frustumCulled = false;
    pool.visible = false;
    return pool;
  }
  const star = new T.Shape();
  star.moveTo(0, 1);
  for (let i = 1; i <= 8; i++) {
    const r = i % 2 ? .262 : 1;
    star.lineTo(.769 * r * sin(i*PI/4), r * cos(i*PI/4));
  }
  const stars = particles(new T.ShapeGeometry(star), new T.MeshBasicMaterial({color:0xfff490}), 16);
  const glow = particles(plane, softDisk(0xffbc37, .6), 16);
  const drops = particles(orb, new T.MeshBasicMaterial({color:0x77dcff}), 45);
  let stage = 0, dry = false, night = false, watered = false, wind = 0;
  let model, waterStart = null, lastTime = 0;

  function setState(state) {
    const next = T.MathUtils.clamp(Math.floor(state.stage ?? stage), 1, 9);
    const wilted = state.wilted ?? dry;
    if (next !== stage || wilted !== dry) {
      for (const mesh of plant.children) mesh.geometry.dispose();
      plant.clear();
      stage = next;
      dry = wilted;
      model = grow(plant, stage, dry);
      for (const {mesh, bell} of model.pads) {
        if (!bell) mesh.material = foliage;
      }
    }
    night = state.night ?? night;
    foliage.color.setScalar(night ? 1.46 : 1);
    watered = state.watered ?? watered;
    wind = T.MathUtils.clamp((state.wind ?? wind) || 0, 0, 60);
    stars.visible = glow.visible = !dry;
    stars.count = glow.count = Math.min(16, 4 + stage + (night ? 2 : 0) + (watered ? 2 : 0));
    glow.material.uniforms.opacity.value = night ? .77 : .41;
  }

  function water() {
    waterStart = lastTime;
    drops.visible = true;
  }

  function update(t) {
    lastTime = t;
    const gust = (1 + wind * .029) * (.72 + .28 * sin(t * .849));
    const phase = t * (1.38 + .022 * wind);
    for (let i = 0; i < model.pads.length; i++) {
      const {mesh, tilt, bell} = model.pads[i];
      const sway = sin(phase + i * .531) * gust;
      mesh.rotation.z = tilt + (dry ? 0 : sway * (bell ? .153 : .043));
    }
    if (!dry) {
      stamp.rotation.set(-.686, 0, 0);
      for (let i = 0; i < stars.count; i++) {
        const a = i * 2.4 + .163 * t;
        const radius = (stage < 3 ? 1.76 : 2.13 + stage * .081) * (.88 + .136 * sin(i));
        stamp.position.set(radius * cos(a), 2.532 + sin(t * .693 + i * 7.715) * (1.161 + stage * .082), radius * sin(a) * .65);
        const glint = .5 + .5 * sin(i * 4.5 + t * 2.37);
        const size = (.033 + glint * glint * .142) * (watered ? 1.156 : 1);
        stamp.scale.setScalar(size);
        stamp.updateMatrix();
        stars.setMatrixAt(i, stamp.matrix);
        stamp.scale.setScalar(size * (night ? 5.36 : 3.926));
        stamp.updateMatrix();
        glow.setMatrixAt(i, stamp.matrix);
      }
      stars.instanceMatrix.needsUpdate = glow.instanceMatrix.needsUpdate = true;
    }
    if (waterStart !== null) {
      const age = t - waterStart;
      if (age >= 2) {
        waterStart = null;
        drops.visible = false;
        return;
      }
      stamp.rotation.set(0, 0, 0);
      for (let i = 0; i < drops.count; i++) {
        const u = Math.max(0, Math.min(1, (age - i / drops.count * 1.328) / .672));
        const a = i * 2.39996, radius = .623 + .88 * Math.abs(sin(i * 1.714));
        const fall = u * u;
        stamp.position.set(radius * cos(a) * (1.52 - .52 * u), model.level + 4.118 * (1 - fall),
          .271 + radius * sin(a) * (1.26 - .59 * u));
        const size = .079 * Math.sqrt(sin(u * PI));
        stamp.scale.set(size, size * (1 + u * 1.76), size);
        stamp.updateMatrix();
        drops.setMatrixAt(i, stamp.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    }
  }
  setState({stage: 1});
  update(0);
  return {root, update, setState, water};
}
