import * as T from 'three';
import { buildHome, cleanState } from './home.js';
import { actorSeat } from './layout.js';
import { buildWork, buildTown } from './places.js';
import { buildPark, routeAt, parkSpotAt } from './park.js';
import { createCharacter } from './characters.js';
import { garden } from './garden.js';
import { createLighting } from './lighting.js';
import { createSnow } from './snow.js';
import { snowing } from './weather.js';
import { buildCamp } from './campsite.js';
import { createBonsai } from './bonsai.js';
import { createVisitors } from './visitors.js';

const builders = { home: buildHome, park: buildPark, school: buildWork, town: buildTown, garden: buildCamp };
const ids = ['ppa', 'tbv'];
const clamp = T.MathUtils.clamp;

// Combine stationary geometry in world coordinates. Each moving prop keeps its own transform.
function batch(root) {
  root.updateMatrixWorld(true);
  const groups = [[], []];
  root.traverseVisible((mesh) => {
    if (!mesh.isMesh || mesh.userData.dynamic || mesh.material.transparent || mesh.material.map) return;
    groups[Number(mesh.castShadow)].push(mesh);
  });
  for (const meshes of groups) {
    if (!meshes.length) continue;
    let count = 0,
      indices = 0;
    for (const { geometry: g } of meshes) {
      count += g.attributes.position.count;
      indices += g.index?.count ?? g.attributes.position.count;
    }
    const position = new Float32Array(count * 3),
      normal = new Float32Array(count * 3);
    const color = new Float32Array(count * 3),
      index = count < 65536 ? new Uint16Array(indices) : new Uint32Array(indices);
    const p = new T.Vector3(),
      mat = new T.Matrix3();
    let offset = 0,
      cursor = 0;
    for (const mesh of meshes) {
      const { attributes: a, index: ix } = mesh.geometry;
      const c = mesh.material.color;
      mat.getNormalMatrix(mesh.matrixWorld);
      for (let i = 0; i < a.position.count; i++) {
        const k = (offset + i) * 3;
        p.fromBufferAttribute(a.position, i).applyMatrix4(mesh.matrixWorld).toArray(position, k);
        const depth = clamp(0.82 + p.y * 0.35, 0.78, 1);
        p.fromBufferAttribute(a.normal, i).applyNormalMatrix(mat).toArray(normal, k);
        const tint = p.y > 0.95 ? 1 : depth;
        color[k] = c.r * tint;
        color[k + 1] = c.g * tint;
        color[k + 2] = c.b * tint;
      }
      const n = ix?.count ?? a.position.count;
      for (let i = 0; i < n; i++) index[cursor++] = offset + (ix ? ix.array[i] : i);
      offset += a.position.count;
      mesh.removeFromParent();
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(position, 3));
    geo.setAttribute('color', new T.BufferAttribute(color, 3));
    geo.setAttribute('normal', new T.BufferAttribute(normal, 3));
    geo.setIndex(new T.BufferAttribute(index, 1));
    geo.computeBoundingSphere();
    const packed = new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true }));
    packed.castShadow = meshes[0].castShadow;
    packed.receiveShadow = true;
    root.add(packed);
  }
  return root;
}

function shadow() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(53,25,25,.42)');
  grad.addColorStop(0.47, 'rgba(53,25,25,.26)');
  grad.addColorStop(1, 'rgba(53,25,25,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const mat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false });
  const mesh = new T.Mesh(new T.PlaneGeometry(1.64, 1.21), mat);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

// Store the scenery and its depth together so furniture still occludes the actors.
// A camera change invalidates the view. At rest only articulated models need to redraw.
function sceneryCache(renderer, world, camera) {
  if (!renderer.capabilities.isWebGL2) return null;
  const size = new T.Vector2();
  const target = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1),
    samples: Math.min(4, renderer.capabilities.maxSamples),
    colorSpace: T.SRGBColorSpace
  });
  const plane = new T.PlaneGeometry(2, 2);
  const screenVertex = `varying vec2 coord;
      void main() {
        coord=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`;
  // Bake a half-size soft occlusion map only when the room cache changes.
  // Opposed depth samples cancel the slope of a flat floor or wall.
  const shade = new T.WebGLRenderTarget(1,1, {depthBuffer:false});
  const contact = new T.Mesh(plane, new T.ShaderMaterial({
    uniforms:{depth:{value:target.depthTexture}, stepUV:{value:new T.Vector2()}},
    vertexShader:screenVertex,
    fragmentShader:`varying vec2 coord;
      uniform sampler2D depth;
      uniform vec2 stepUV;
      float samplePair(vec2 offset, float d) {
        float a=(d-texture2D(depth,coord+stepUV*offset).r)*95.;
        float b=(d-texture2D(depth,coord-stepUV*offset).r)*95.;
        float closeA=1.-smoothstep(.3,1.4,abs(a));
        float closeB=1.-smoothstep(.3,1.4,abs(b));
        return clamp((a*closeA+b*closeB-.024)*4.,0.,1.);
      }
      void main(){
        float d=texture2D(depth,coord).r;
        float ao=samplePair(vec2(1.,0.),d)+samplePair(vec2(0.,1.),d)
          +samplePair(vec2(.54,.54),d)+samplePair(vec2(-.54,.54),d)
          +samplePair(vec2(.42,.11),d)+samplePair(vec2(.11,-.42),d);
        gl_FragColor=vec4(vec3(ao/6.),1.);
      }`,
    depthWrite:false,depthTest:false
  }));
  contact.frustumCulled=false;
  const backdrop = new T.Mesh(
    plane,
    new T.ShaderMaterial({
      uniforms: { scenery: { value: target.texture }, depth: { value: target.depthTexture }, shade:{value:shade.texture} },
      vertexShader: screenVertex,
      fragmentShader: `uniform sampler2D scenery;
      uniform sampler2D depth;
      uniform sampler2D shade;
      varying vec2 coord;
      void main() {
        gl_FragDepth=texture2D(depth,coord).r;
        gl_FragColor=texture2D(scenery,coord);
        gl_FragColor.rgb*=1.-texture2D(shade,coord).r*vec3(.39,.49,.54);
        #include <colorspace_fragment>
      }`,
      depthFunc: T.AlwaysDepth
    })
  );
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -1;
  backdrop.layers.set(1);
  world.add(backdrop);
  return function cacheView() {
    renderer.getDrawingBufferSize(size);
    target.setSize(size.x, size.y);
    camera.layers.set(0);
    renderer.setRenderTarget(target);
    renderer.render(world, camera);
    shade.setSize(Math.ceil(size.x/2),Math.ceil(size.y/2));
    contact.material.uniforms.stepUV.value.set(.32/(camera.right-camera.left),.32/(camera.top-camera.bottom));
    renderer.setRenderTarget(shade);
    renderer.render(contact,camera);
    renderer.setRenderTarget(null);
    camera.layers.set(1);
  };
}

// A constant-speed loop with straight lanes and rounded ends.
function lap(t, half, radius, speed) {
  const bend = Math.PI * radius;
  const stretch = 2 * half + bend;
  const d = (t * speed + half) % (stretch * 2);
  const along = d % stretch;
  const turn = clamp((along - 2 * half) / radius, 0, Math.PI);
  const side = d < stretch ? 1 : -1;
  return {
    x: side * (Math.min(along, 2 * half) - half + radius * Math.sin(turn)),
    z: side * radius * Math.cos(turn),
    yaw: (side === 1 ? Math.PI / 2 : -Math.PI / 2) + turn
  };
}

export function createWorld(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const camera = new T.OrthographicCamera(-10, 10, 6, -6, 0.1, 95);
  const world = new T.Scene();
  const sun = new T.DirectionalLight(0xffebcb, 2.14);
  sun.position.set(-8, 14, 5);
  sun.castShadow = true;
  const phone = matchMedia('(pointer: coarse)').matches;
  const quality = phone ? 1024 : 2048;
  sun.shadow.mapSize.set(quality, quality);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 13, bottom: -13, near: 0.2, far: 44 });
  sun.shadow.normalBias = 0.019;
  sun.shadow.bias = -0.00021;
  sun.shadow.camera.updateProjectionMatrix();
  const sky = new T.HemisphereLight(0xfffbf9, 0xffe0e2, 1.82);
  const fill = new T.DirectionalLight(0xc8e7ff, 0.57);
  fill.position.set(6, 5, -6);
  world.add(sun, sky, fill);
  const actors = {};
  const faces = {};
  // Produce HUD portraits with the same rig and colors as the playable models.
  renderer.setSize(144, 144, false);
  const closeup = new T.OrthographicCamera(-0.63, 0.63, 0.63, -0.63, 0.01, 15);
  closeup.position.set(0, 1.72, 4);
  closeup.lookAt(0, 1.33, 0);
  for (const id of ids) {
    const actor = createCharacter(id.toUpperCase());
    actor.root.traverse((part) => {
      part.castShadow = false;
    });
    actor.pose('idle', 0, false);
    world.add(actor.root);
    renderer.render(world, closeup);
    faces[id] = canvas.toDataURL();
    actor.root.visible = false;
    actor.blob = shadow();
    actor.seatShade = shadow();
    actor.seatShade.visible = false;
    actor.blob.visible = false;
    world.add(actor.blob,actor.seatShade);
    actors[id] = actor;
  }
  world.add(batch(garden()));
  const lighting = createLighting(world, sun, sky, fill, batch);
  const cacheView = sceneryCache(renderer, world, camera);
  const visitors = createVisitors(world, shadow, Boolean(cacheView));
  if (cacheView) {
    for (const light of [sun, sky, fill]) light.layers.enable(1);
    for (const actor of Object.values(actors)) {
      actor.root.traverse((m) => m.layers.set(1));
      actor.blob.layers.set(1);
      actor.seatShade.layers.set(1);
    }
  }

  const zones = new Map();
  let decor = {};
  let furniture = {}, editInsets = null;
  // A batched room owns its GPU buffers. Evict just the floor plans whose
  // furniture changed, including a second orientation built on rotation.
  function setFurniture(next) {
    const resources = new Set();
    for (const [key, built] of zones) {
      if (!built.furnitureSpots?.some(({id}) => furniture[id] !== next[id])) continue;
      zones.delete(key);
      built.root.removeFromParent();
      built.root.traverse(node => {
        if (!node.isMesh) return;
        resources.add(node.geometry);
        resources.add(node.material);
      });
    }
    furniture = next;
    for (const item of resources) item.dispose?.();
  }
  const messages = { ppa: 0, tbv: 0 };
  let petUntil = 0;
  function setDecor(next) {
    decor = next;
    for (const key of ['home', 'home-portrait']) zones.get(key)?.setDecor?.(next);
    viewChanged = true;
  }
  const snow = createSnow();
  world.add(snow.mesh);
  if (cacheView) snow.mesh.layers.set(1);
  let snowEnabled = false;
  let weather = {},
    treeState = { stage: 1, wilted: false, watered: false };
  function syncTree() {
    if (!area?.tree) return;
    area.setStage?.(treeState.stage);
    area.setNight(Boolean(weather.night));
    area.tree.setState({ ...treeState, night: Boolean(weather.night), wind: weather.wind ?? 5 });
  }
  let viewChanged = true;
  let following = null;
  let autoLocated = false;
  let area,
    place,
    zoom = 1,
    frameWidth,
    height,
    width,
    focusX = 0,
    focusZ = 0;
  let drivingSince = null;
  // Stationary scenery only needs a new lighting pass when a person starts or stops using a prop.
  let previousPpa, previousTbv;
  const center = new T.Vector3(),
    ray = new T.Raycaster(),
    floor = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const projected = new T.Vector3(),
    pointer = new T.Vector2();
  function aim() {
    viewChanged = true;
    const vertical = height > width;
    // The portrait floor plan faces +X. A small roll keeps the long walls nearly
    // parallel to the display while the viewer can still see the sides of props.
    if (vertical) {
      const requiredWidth = place === 'town' ? 14.2 : place === 'home' ? 11.42 : place === 'park' ? 13.2 : 12.3;
      frameWidth = Math.max(requiredWidth, 21.7 * width / height);
    } else if (place === 'home' && width > 1024) {
      frameWidth = Math.max(20.1, (10.55 * width) / height);
    } else frameWidth = Math.max(21.9, (11.1 * width) / height);
    // Centre the cutaway between the two editing toolbars, even on 320px phones.
    if (editInsets) {
      const roomHeight = vertical ? 18.4 : 11.6;
      const available = Math.max(height * .36, height - editInsets.top - editInsets.bottom);
      frameWidth = Math.max(frameWidth, vertical ? 12.45 : 20.8, roomHeight * width / available);
    }
    const w = frameWidth / zoom;
    const h = (w * height) / width;
    const offset = editInsets ? (editInsets.top - editInsets.bottom) * w / (2 * width) : 0;
    Object.assign(camera, { left: -w / 2, right: w / 2, top: h / 2 + offset, bottom: -h / 2 + offset });
    center.set(focusX, 0.99, focusZ);
    let roll = 0;
    if (vertical && place !== 'garden') {
      const proximity = T.MathUtils.smoothstep(zoom, 1, 1.35);
      const azimuth = place === 'home' ? 1.42 + .105 * proximity : 1.42 - .15 * proximity;
      roll = .11 * (1 - proximity);
      camera.position.set(focusX + 18 * Math.sin(azimuth), (place === 'home' ? 21 : 23.7) - 6 * proximity, focusZ + 18 * Math.cos(azimuth));
    } else camera.position.set(focusX + 2.55, 16.7, focusZ + 19);
    camera.lookAt(center);
    if (roll) camera.rotateZ(roll);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  function resize() {
    const wasPortrait = height > width;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const portrait = height > width;
    if (following) zoom = portrait ? 1.35 : 2.15;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt((phone ? 1500000 : 2400000) / (width * height))));
    renderer.setSize(width, height, false);
    if (place && wasPortrait !== portrait && place !== 'garden') {
      // Keep deliberate camera choices on rotation, but always open a fresh
      // portrait overview after the automatic landscape close-up.
      return open(place, true);
    }
    aim();
    return area?.spots;
  }
  function reset() {
    following = null;
    zoom = 1;
    focusX = focusZ = 0;
    aim();
  }
  function project(x, y, z) {
    projected.set(x, y, z).project(camera);
    return [((projected.x + 1) * width) / 2, ((1 - projected.y) * height) / 2];
  }
  function groundAt(x, y) {
    pointer.set((2 * x) / width - 1, 1 - (2 * y) / height);
    ray.setFromCamera(pointer, camera);
    return ray.ray.intersectPlane(floor, new T.Vector3());
  }
  function move(dx, dz) {
    following = null;
    focusX = clamp(focusX + dx, -8.8, 8.8);
    focusZ = clamp(focusZ + dz, -4.9, 4.9);
    aim();
  }
  function pan(x, y, nx, ny) {
    const a = groundAt(x, y),
      b = groundAt(nx, ny);
    move(a.x - b.x, a.z - b.z);
  }
  function scale(factor, x = width / 2, y = height / 2) {
    const anchor = groundAt(x, y);
    zoom = clamp(zoom * factor, 0.83, 3.6);
    aim();
    const after = groundAt(x, y);
    move(anchor.x - after.x, anchor.z - after.z);
  }
  const zoneKey = zone => height > width && zone !== 'garden' ? zone + '-portrait' : zone;
  // Preparation never changes the current scene, camera, animation, or room data.
  function prepare(zone) {
    const key = zoneKey(zone);
    if (!zones.has(key)) {
      const portrait = key !== zone;
      const built = zone === 'home' ? buildHome(portrait, decor, furniture)
        : zone === 'school' ? buildWork(portrait, furniture) : builders[zone](portrait);
      if (built.scooter) {
        const bike = built.scooter;
        bike.removeFromParent();
        const pos = bike.position.clone(),
          yaw = bike.rotation.y;
        bike.position.set(0, 0, 0);
        bike.rotation.y = 0;
        batch(bike);
        bike.position.copy(pos);
        bike.rotation.y = yaw;
        bike.traverse((m) => {
          m.castShadow = false;
          m.userData.dynamic = true;
        });
        built.parked = { pos, yaw };
        built.shadow = shadow();
        built.shadow.userData.dynamic = true;
        built.shadow.scale.set(1.83, 0.98, 1);
      }
      batch(built.root);
      if (zone === 'garden') {
        built.tree = createBonsai();
        built.root.add(built.tree.root);
        built.spots = [];
      }
      if (built.scooter) built.root.add(built.scooter, built.shadow);
      if (cacheView)
        built.root.traverse((m) => {
          if (m.isLight) m.layers.enable(1);
          else if (m.userData.dynamic) m.layers.set(1);
        });
      lighting.prepare(zone);
      zones.set(key, built);
    }
    return zones.get(key);
  }
  function open(zone, reflow = false) {
    const next = prepare(zone);
    if (area) world.remove(area.root);
    area = next;
    place = zone;
    visitors.open(zone);
    snow.update(place, snowEnabled);
    if (!reflow) drivingSince = null;
    world.add(area.root);
    lighting.open(zone);
    syncTree();
    if (reflow && following && !autoLocated) aim();
    else reset();
    renderer.shadowMap.needsUpdate = true;
    return area.spots;
  }
  function select(x, y) {
    const ground = groundAt(x, y);
    if (place === 'garden') {
      if (ground.x > -7.8 && ground.x < -3.5 && ground.z > 0.5 && ground.z < 3.6) return { id: 'trophy' };
      return Math.abs(ground.x) < 3.5 && ground.z < 2.5 && ground.z > -7 ? { id: 'tree' } : null;
    }
    if (Math.abs(ground.x) > 9.2 || ground.z > 5.17 || ground.z < -7.5) return null;
    if (place === 'park') {
      const id = parkSpotAt(ground.x, ground.z, height > width);
      return area.spots.find((s) => s.id === id);
    }
    if (place === 'town' && ground.z > 0.6) return area.spots.find((s) => s.id === 'car');
    if (place === 'home') {
      const id = ground.z < -.47
        ? (ground.x < -3.35 ? 'bed' : ground.x < .65 ? 'bath' : 'kitchen')
        : (ground.x < -3.43 ? 'books' : ground.x < 2.67 ? 'sofa' : 'desk');
      return area.spots.find((s) => s.id === id);
    }
    const distance = (spot) => Math.hypot(spot.at[0] - ground.x, spot.at[2] - ground.z - 0.66);
    return area.spots.reduce((a, b) => (distance(a) < distance(b) ? a : b));
  }
  function frame(t, players) {
    if (previousPpa !== players.ppa.id || previousTbv !== players.tbv.id) {
      previousPpa = players.ppa.id;
      previousTbv = players.tbv.id;
      viewChanged = true;
    }
    area.update?.(t, players, weather);
    const asleep = place === 'home' && players.ppa.action === 'sleep' && players.tbv.action === 'sleep';
    const cuddle = place === 'home' && players.ppa.action === 'cofi' && players.tbv.action === 'cofi';
    const now = performance.now();
    const joined = Math.max(players.ppa.entered, players.tbv.entered);
    const lean = cuddle && joined > 0 ? T.MathUtils.smoothstep(now - joined, 0, 950) : 1;
    if (lighting.rest(asleep)) viewChanged = true;
    area.tree?.update(t);
    if (area.scooter) {
      const driving = ids.some((id) => players[id].spot === 'car');
      if (driving) {
        drivingSince ??= t;
        const road = lap(t - drivingSince, 5.67, 0.83, 2.45);
        area.scooter.position.set(road.x, 0.009 * Math.cos(t * 11), 3.03 + road.z);
        area.scooter.rotation.y = road.yaw;
      } else {
        drivingSince = null;
        area.scooter.position.copy(area.parked.pos);
        area.scooter.rotation.y = area.parked.yaw;
      }
      area.shadow.position.copy(area.scooter.position);
      area.shadow.position.y = 0.082;
    }
    for (const [i, id] of ids.entries()) {
      const actor = actors[id],
        state = players[id];
      const spot = area.spots.find((s) => s.id === state.spot);
      actor.root.visible = !!spot;
      actor.blob.visible = false;
      actor.seatShade.visible = false;
      if (!spot) continue;
      const sibling = players[ids[1 - i]];
      const together = state.spot === sibling.spot;
      let [x, z, yaw] = actorSeat(spot, state.action, together ? sibling.action : null, i, lean);
      let y = 0,
        action = state.action,
        kiss = 0;
      if (together && !cuddle && spot.seats.length >= 2) {
        const [ox, oz] = actorSeat(spot, sibling.action, state.action, 1 - i);
        if (
          spot.id === 'sofa' &&
          (action === 'relax' || action === 'phone') &&
          (sibling.action === 'relax' || sibling.action === 'phone')
        ) {
          const kPhase = ((t % 12) + 12) % 12;
          if (kPhase >= 9.2 && kPhase <= 11.6) {
            const u = (kPhase - 9.2) / 2.4;
            kiss = Math.sin(Math.PI * u) ** 2;
          }
        }
        const pull =
          spot.id === 'sofa' ? (action === 'relax' && sibling.action === 'relax' ? .093 + .058*kiss : .04 + .1*kiss)
          : spot.id === 'bench' ? 0.06
          : 0;
        if (pull) {
          x += (ox - x) * pull;
          z += (oz - z) * pull;
        }
      }
      if (spot.id === 'track') {
        const racing = action === 'run' && together && sibling.action === 'run';
        const speed = action === 'run' ? 2.48 : 1.18;
        const surge = racing ? 0.55 * Math.sin(t * 0.65 + i * 2.1) + 0.32 * Math.cos(t * 1.13 + i * 3.7) : 0;
        const runner = routeAt(t * speed + (i - 0.5) * 1.05 + surge, i);
        x = runner.x;
        z = runner.z;
        yaw = runner.yaw;
        y = 0.032;
      }
      if (spot.id === 'car' && area.scooter) {
        const passenger = together && id === 'ppa';
        action = passenger ? 'hugRide' : 'scooter';
        const bike = area.scooter;
        yaw = bike.rotation.y;
        const back = spot.seats[0],
          front = spot.seats[1];
        const spacing = passenger ? Math.hypot(front[0] - back[0], front[1] - back[1]) : 0;
        x = bike.position.x - spacing * Math.sin(yaw);
        z = bike.position.z - spacing * Math.cos(yaw);
        y = bike.position.y;
      }
      if (spot.id === 'gym') y = 0.063;
      if (state.action === 'cook' && spot.seats.length >= 2) {
        if (together && sibling.action === 'cook' && id === 'tbv' && spot.sinkSeat) {
          [x, z, yaw] = spot.sinkSeat;
          action = 'dishwash';
        } else {
          const [s0x, s0z, boardYaw] = spot.seats[0], [s1x, s1z] = spot.seats[1];
          const boardX = (s0x + s1x) / 2, boardZ = (s0z + s1z) / 2;
          const cycle = ((t + i * 8) % 16 + 16) % 16;
          if (cycle < 6) {
            x = boardX;
            z = boardZ;
            yaw = boardYaw;
            action = 'chop';
          } else if (cycle < 8) {
            const u = (cycle - 6) / 2;
            const sx = x, sz = z;
            x = boardX + (sx - boardX) * u;
            z = boardZ + (sz - boardZ) * u;
            yaw = Math.atan2(sx - boardX, sz - boardZ);
            action = 'cookWalk';
          } else if (cycle >= 14) {
            const u = (cycle - 14) / 2;
            const sx = x, sz = z;
            x = sx + (boardX - sx) * u;
            z = sz + (boardZ - sz) * u;
            yaw = Math.atan2(boardX - sx, boardZ - sz);
            action = 'cookWalk';
          }
        }
      }
      if (state.action === 'clean') {
        const c = cleanState(height > width, t, i);
        x = c.x;
        z = c.z;
        yaw = c.yaw;
        const useVac = i === 1 || (Math.floor(t / 15) % 2 === 1);
        action = c.sweeping ? (useVac ? 'cleanVacSweep' : 'cleanSweep') : (useVac ? 'cleanVacWalk' : 'cleanWalk');
      }
      const arrival = clamp((performance.now() - state.entered) / 460, 0, 1);
      const pop = spot.id === 'car' || action === 'sleep' || cuddle ? 0 : Math.sin(Math.PI * arrival);
      const seated = spot.id === 'sofa' && action !== 'football';
      actor.root.position.set(x, y + 0.19 * pop - (seated ? .06 : 0), z);
      actor.root.rotation.y = yaw;
      const scale = seated ? 1.2 : spot.id === 'car' || action === 'sleep' ? 1
        : ['bath','desk','dining','workshop','kitchen'].includes(spot.id) ? 1.08 : 1.14;
      actor.root.scale.setScalar((1 + 0.07 * pop) * scale);
      const cat = area.cofi;
      actor.cuddling = cuddle;
      actor.pose(cuddle ? 'cuddle' : action, cuddle ? t : t + i * (together ? 0.38 : 1.73), together, yaw, height > width, kiss, {
        lean,
        sofa: spot.id === 'sofa',
        cold: weather.temp != null && weather.temp < 15 && (place === 'park' || place === 'town'),
        greeting: sibling.zone === place && sibling.entered > 0 ? clamp(1 - (now - sibling.entered) / 2200, 0, 1) : 0,
        message: clamp((messages[id] - now) / 2400, 0, 1),
        pet: cat?.visible && Math.hypot(cat.position.x - x, cat.position.z - z) < 1.45
          ? Math.max(.4, clamp((petUntil - now) / 1800, 0, 1)) : 0
      });
      actor.blob.visible = action !== 'sleep' && spot.id !== 'car';
      actor.blob.position.set(x, y + 0.057, z + 0.04);
      if (seated) {
        actor.seatShade.visible = true;
        actor.seatShade.position.set(x,.513,z-.035);
        actor.seatShade.rotation.z = -yaw;
        actor.blob.position.set(x+.63*Math.sin(yaw),.06,z+.63*Math.cos(yaw));
      }
      if (id === following && (Math.abs(x - focusX) > 0.025 || Math.abs(z - focusZ) > 0.025)) {
        focusX = x;
        focusZ = z;
        aim();
      }
    }
    visitors.frame(t, height > width);
    if (viewChanged) {
      cacheView?.();
      viewChanged = false;
    }
    renderer.render(world, camera);
  }
  function actorHit(id) {
    const actor = actors[id].root;
    if (!actor.visible) return null;
    // Their hips overlap on the sofa. Follow the visible faces for taps and chat.
    if (actors[id].cuddling) {
      const p = actors[id].face.matrixWorld.elements;
      return [...project(p[12],p[13],p[14]), .86 * width * zoom / frameWidth];
    }
    const { x, y, z } = actor.position;
    return [...project(x, y + 1.06, z), width * zoom / frameWidth];
  }
  function cofiPoint() {
    if (!area?.cofi) return null;
    if (!area.cofi.visible) {
      for (const id of ids) {
        const { root, lapCat } = actors[id];
        if (!root.visible || !lapCat.visible) continue;
        const point = lapCat.matrixWorld.elements;
        return [...project(point[12], point[13]+.1, point[14]), .68 * width * zoom / frameWidth];
      }
      return null;
    }
    const { x, y, z } = area.cofi.position;
    const seated = area.cofi.userData.routine === 'jealous';
    return [...project(x, y + (seated ? .64 : .37), z), width * zoom / frameWidth];
  }
  function locate(id, automatic = false) {
    following = id;
    autoLocated = automatic;
    // The portrait follow view shows about 60% more width than the original close-up.
    zoom = height > width ? 1.35 : 2.15;
    aim();
  }
  resize();
  function setWeather(value, effects = true) {
    weather = value;
    snowEnabled = effects && snowing(weather);
    snow.update(place, snowEnabled);
    const light = snowEnabled
      ? { ...weather, hot: false, rain: 0, storm: false, cloud: Math.max(75, weather.cloud ?? 0) }
      : weather;
    if (lighting.setWeather(light)) {
      viewChanged = true;
      renderer.shadowMap.needsUpdate = true;
    }
    syncTree();
  }
  function setTree(state) {
    treeState = state;
    syncTree();
  }
  function water() {
    area?.tree?.water();
  }
  return {
    open,
    prepare,
    isPrepared: zone => zones.has(zoneKey(zone)),
    get atOverview() { return !following && zoom === 1 && !focusX && !focusZ; },
    setDecor,
    setFurniture,
    furnitureSpots: () => area?.furnitureSpots || [],
    cameraState: () => ({zoom,focusX,focusZ,following,autoLocated,portrait:height>width}),
    editCamera(insets, saved) {
      editInsets = insets;
      if (saved && saved.portrait === (height>width)) {
        ({zoom,focusX,focusZ,following,autoLocated} = saved);
        aim();
      } else reset();
    },
    received(id) {
      messages[id] = performance.now() + 2400;
      area?.cofi?.userData.deliver?.(id);
    },
    pet() {
      area?.cofi?.userData.pet?.();
      petUntil = performance.now() + 1800;
    },
    frame,
    get zoomed() { return zoom > 1.05; },
    project,
    actorHit,
    tvPoint: () => area.tvPoint,
    cofiPoint,
    faces,
    resize,
    pan,
    scale,
    reset,
    select,
    locate,
    setWeather,
    setTree,
    water
  };
}
