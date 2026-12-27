import * as T from 'three';
import { makeProp } from './props.js';

// Light sources are in world space. Keep their halos separate from the baked furniture.
const rooms = {
  home: [
    [-6.5, 2.46, -2.86],
    [-1.35, 2.72, -2.8],
    [3.27, 2.79, -2.25],
    [7.49, 2.51, -2.51],
    [-6.62, 2.39, 2.17],
    [-0.18, 2.55, 1.94],
    [5.83, 2.69, 2.63]
  ],
  school: [
    [-5.31, 2.68, -2.85],
    [0.28, 2.73, -2.44],
    [5.6, 2.75, -2.58],
    [-5.25, 2.69, 2.5],
    [0.17, 2.73, 2.55],
    [5.71, 2.83, 2.65]
  ],
  town: [
    [-6.01, 2.57, -2.2],
    [-0.06, 2.6, -2.26],
    [5.88, 2.57, -2.29]
  ],
  garden: [
    [0, 3.1, 1.18],
    [-4.8, 2.67, -1.4],
    [4.8, 2.65, -1.4]
  ],
  park: [
    [-8.07, 2.24, 3.21],
    [8.06, 2.24, -2.78],
    [-4.51, 2.67, -0.56],
    [5.64, 2.65, -0.29]
  ]
};
const posts = {
  garden: [
    [-7.88, 3.74],
    [7.88, 3.74]
  ],
  town: [
    [-7.9, 0.77],
    [-4.06, 0.77],
    [4.98, 0.77],
    [8.59, 0.77]
  ],
  park: [
    [-5.92, 1.77],
    [1.99, 1.77]
  ]
};

function gradient(beam = false) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const fade = beam ? ctx.createLinearGradient(0, 0, 0, 128) : ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [stop, alpha] of [
    [0, 1],
    [0.17, 0.63],
    [0.45, 0.2],
    [0.76, 0.052],
    [1, 0]
  ])
    fade.addColorStop(stop, 'rgba(255,255,255,' + alpha + ')');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(canvas);
}

export function createLighting(world, sun, sky, fill, batch) {
  const zones = new Map();
  const bulb = new T.BoxGeometry(0.4, 0.539, 0.401);
  const core = new T.MeshBasicMaterial({ color: 0xfff6c8 });
  const cone = new T.CylinderGeometry(0.135, 1, 1, 24, 1, true);
  const plane = new T.PlaneGeometry(1, 1);
  const glow = {
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    color: 0xffb658,
    map: gradient()
  };
  const halo = new T.SpriteMaterial({ ...glow, opacity: 0.79 });
  const ray = new T.MeshBasicMaterial({ ...glow, map: gradient(true), opacity: 0.27 });
  const pool = new T.MeshBasicMaterial({ ...glow, opacity: 0.53 });
  let active,
    night = false,
    signature = '';

  function build(zone) {
    const root = new T.Group(),
      fixtures = new T.Group(),
      lights = new T.Group();
    function point(x, y, z, power = 11.5) {
      const light = new T.PointLight(0xffbd7b, power * 0.72, 5.4, 1.58);
      light.position.set(x, y, z);
      light.layers.enable(1); // illuminate both the background cache and live characters
      lights.add(light);
    }
    function gleam(x, y, z, size) {
      const lamp = new T.Sprite(halo);
      lamp.scale.setScalar(size);
      lamp.position.set(x + 0.04, y + 0.23, z + 0.28);
      lights.add(lamp);
    }
    function beam(x, y, z, floor = 0) {
      gleam(x, y, z, 2.83);
      const shade = new T.Mesh(cone, ray),
        foot = new T.Mesh(plane, pool);
      const height = y - floor;
      shade.scale.set(1.76, height, 1.76);
      shade.position.set(x, y - height / 2, z);
      foot.rotation.x = -Math.PI / 2;
      foot.scale.setScalar(4.35);
      foot.position.set(x, floor + 0.048, z);
      lights.add(shade, foot);
    }
    function post(x, z, s = 0.75, floor = 0, existing = false) {
      if (!existing) {
        const model = makeProp('lampPost');
        model.position.set(x, floor, z);
        model.scale.setScalar(s);
        fixtures.add(model);
      }
      const y = floor + 3.341 * s;
      const glass = new T.Mesh(bulb, core);
      glass.scale.setScalar(s);
      glass.position.set(x, y, z);
      lights.add(glass);
      beam(x, y, z, floor);
    }
    post(10.16, 1.25, 0.88, -0.2, true);
    post(-10.32, -2.87, 0.91, -0.2, true);
    post(-3.44, 6.05, 0.73, -0.2);
    post(4.92, 6.05, 0.73, -0.2);
    for (const [x, z] of posts[zone] ?? []) {
      post(x, z);
      point(x, 2.4, z + 0.23, 8);
    }
    for (const [x, y, z] of rooms[zone]) point(x, y, z);
    if (zone === 'home') {
      for (const [x, y, z] of [
        [-8.135, 1.422, -3.96],
        [1.682, 1.573, 0.451],
        [-8.303, 1.81, 1.027]
      ])
        beam(x, y, z);
    } else if (zone === 'park') {
      beam(-8.54, 2.26, 3.44);
      beam(8.54, 2.26, -3.44);
      const glass = new T.CylinderGeometry(0.204, 0.204, 0.42, 18);
      for (const side of [-1, 1]) {
        const light = new T.Mesh(glass, core);
        light.position.set(8.54 * side, 2.26, -3.44 * side);
        lights.add(light);
      }
    } else if (zone === 'town') {
      for (const x of [-2.364, 2.072, 4.141, 7.578]) gleam(x, x > 3 ? 2.28 : 2.43, -3.26, 2.54);
    }
    root.add(batch(fixtures), lights);
    return { root, lights };
  }
  function prepare(zone) {
    if (!zones.has(zone)) zones.set(zone, build(zone));
    return zones.get(zone);
  }
  function open(zone) {
    const next = prepare(zone);
    if (active === next) return;
    if (active) world.remove(active.root);
    active = next;
    active.lights.visible = night;
    world.add(active.root);
  }
  function rest(both) {
    if (!active || active.resting === (night && both)) return false;
    active.resting = night && both;
    for (const lamp of active.lights.children) {
      if (lamp.isPointLight) {
        lamp.userData.power ??= lamp.intensity;
        lamp.intensity = lamp.userData.power * (active.resting ? lamp.position.x < -5 && lamp.position.z < 0 ? .47 : .09 : 1);
      } else if (Math.abs(lamp.position.x) < 9 && lamp.position.z < 5) {
        lamp.visible = !active.resting || lamp.position.z < 0;
      }
    }
    return true;
  }
  function setWeather({ night: dark = false, cloud = 0, rain = 0, storm = false, hot = false, local = '' } = {}) {
    const hour = Number(local.slice(11,13)) || 0;
    const overcast = T.MathUtils.clamp(Math.max(cloud / 100, rain / 4, storm ? 1 : 0), 0, 1);
    const next = [dark, hour, overcast, hot, storm].join('/');
    if (signature === next) return false;
    signature = next;
    night = dark;
    if (active) active.lights.visible = night;
    const strength = storm ? 0.78 : 1;
    sun.color.set(night ? 0xa4bbff : hot ? 0xffdc9f : 0xffebcb);
    sun.intensity = strength * (night ? 0.49 - 0.23 * overcast : 2.14 - 1.46 * overcast);
    sky.color.set(night ? 0x889eff : 0xfffbf9);
    sky.groundColor.set(night ? 0x6d6196 : 0xffe0e2);
    if (!night) sky.color.lerp(new T.Color(0xc0d6ff), overcast);
    sky.intensity = strength * (night ? 0.73 : 1.82 + 0.14 * overcast);
    fill.color.set(night ? 0x7dbeff : 0xc8e7ff);
    fill.intensity = night ? 0.4 : 0.57;
    if (!night) {
      const morning = hour < 8, evening = hour >= 15;
      const warm = (morning ? .54 : evening ? hour >= 17 ? .85 : .4 : .1) * (1 - overcast);
      sun.color.lerp(new T.Color(morning ? 0xffaa93 : 0xff984a), warm);
      sky.color.lerp(new T.Color(0xffe4df), warm);
      sky.groundColor.set(0xffe7ca);
      sun.position.set(hour < 12 ? -8 : 8, 15 - warm * 7, 5);
    } else {
      sun.position.set(-8, 14, 5);
      if (hour === 17 || hour === 18) sky.color.set(0xb9a4ef);
      if (hour >= 23 || hour < 5) fill.intensity = .3;
    }
    return true;
  }
  return { prepare, open, setWeather, rest };
}
