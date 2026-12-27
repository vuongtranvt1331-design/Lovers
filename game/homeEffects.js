import * as T from 'three';

const panel = new T.PlaneGeometry(1, 1);
const bulb = new T.SphereGeometry(1, 10, 6);
const ids = ['ppa', 'tbv'];
const owner = (side) => (side < 0 ? 'ppa' : 'tbv');

function dynamic(parent, node, x, y, z) {
  node.userData.dynamic = true;
  node.castShadow = false;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

// Small procedural panels keep text and animated pixels readable at dollhouse scale.
// The cutaway also repeats the screen image on the back facing the game's camera.
function monitor(parent, x, y, z, w, h, tilt, depth) {
  const pixels = new Uint8Array(80 * 44 * 4);
  const map = new T.DataTexture(pixels, 80, 44);
  map.colorSpace = T.SRGBColorSpace;
  function rect(x, y, w, h, c) {
    const endX = Math.min(80, Math.round(x + w)),
      endY = Math.min(44, Math.round(y + h));
    for (let row = Math.max(0, Math.round(y)); row < endY; row++) {
      for (let i = Math.max(0, Math.round(x)); i < endX; i++) {
        const offset = ((43 - row) * 80 + i) * 4;
        pixels[offset] = c >> 16;
        pixels[offset + 1] = c >> 8;
        pixels[offset + 2] = c;
        pixels[offset + 3] = 255;
      }
    }
  }
  const material = new T.MeshBasicMaterial({ map });
  const screens = [-1, 1].map((sign) => {
    const screen = dynamic(
      parent,
      new T.Mesh(panel, material),
      x,
      y - sign * depth * Math.sin(tilt),
      z + sign * depth * Math.cos(tilt)
    );
    screen.rotation.set(tilt, sign === 1 ? 0 : Math.PI, 0);
    screen.scale.set(w, h, 1);
    return screen;
  });
  let mode = null,
    frame = -1;
  return (activity, t) => {
    const current = Math.floor(t * 8);
    if (mode === activity && (!mode || current === frame)) return;
    mode = activity;
    frame = current;
    for (const screen of screens) screen.visible = Boolean(mode);
    if (!mode) return;
    if (mode === 'football') {
      for (let i = 0; i < 8; i++) rect(i * 10, 0, 10, 44, i % 2 ? 0x45c773 : 0x2aab66);
      rect(39, 0, 2, 44, 0xdfffe7);
      rect(0, 12, 6, 20, 0xf4f5ed);
      rect(74, 12, 6, 20, 0xf4f5ed);
      for (let i = 0; i < 6; i++) {
        const dx = 10 + (i % 3) * 22 + 7 * Math.sin(t * 2 + i);
        const dy = 8 + Math.floor(i / 3) * 23 + 4 * Math.cos(i + t * 1.5);
        rect(dx, dy, 5, 7, 0xff453c);
        rect(76 - dx, dy - 3, 5, 7, 0x2152ab);
      }
      rect(36 + 28 * Math.sin(t * 1.6), 19 + 8 * Math.cos(2 * t), 6, 6, 0xfffdf5);
    } else if (mode === 'play') {
      rect(0, 0, 80, 44, 0x70bcff);
      rect(0, 36, 80, 8, 0x83d947);
      rect(0, 39, 80, 5, 0xad6947);
      for (let i = 0; i < 3; i++) rect(90 - ((i * 34 + t * 8) % 110), 5 + (i % 2) * 7, 13, 4, 0xeaffff);
      const y = 26 - Math.max(0, Math.sin(t * 3)) * 14;
      rect(17, y, 9, 10, 0xf94348);
      rect(19, y + 3, 7, 4, 0xffddb2);
      for (let i = 0; i < 3; i++) rect(78 - ((16 * t + i * 12) % 88), 16, 5, 7, 0xffd538);
    } else {
      rect(0, 0, 80, 44, 0x224574);
      rect(0, 0, 80, 7, 0x54d4fa);
      rect(0, 7, 24, 37, 0xcdefff);
      for (let i = 0; i < 4; i++) {
        rect(4, 11 + i * 8, 10 + i * 2, 4, 0x4197f0);
        const w = i === 3 ? current % 25 : 33 - i * 5;
        rect(30 + (i % 2) * 8, 12 + 7 * i, w, 4, [0xffc374, 0xf1f9ff, 0x8cebc7, 0xffb6ca][i]);
      }
    }
    map.needsUpdate = true;
  };
}

function radialTexture() {
  const data = new Uint8Array(64 * 64 * 4).fill(255);
  for (let i = 0; i < 4096; i++)
    data[i * 4 + 3] =
      255 * Math.pow(Math.max(0, 1 - Math.hypot((i % 64) - 31.5, Math.floor(i / 64) - 31.5) / 32), 2);
  const texture = new T.DataTexture(data, 64, 64);
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function homeEffects(root, layout) {
  const effects = [];
  const map = radialTexture();
  const shade = new T.MeshBasicMaterial({ map, color:0x46211a, transparent:true, depthWrite:false, opacity:.55 });
  // Soft contact shadows on textiles stay attached to the furniture on phone rotation.
  function contact(x,z,width,depth,live = false,y=.049) {
    const shadow = new T.Mesh(panel,shade);
    shadow.rotation.x = -Math.PI/2;
    shadow.position.set(x,y,z);
    shadow.scale.set(width,depth,1);
    shadow.userData.dynamic = live;
    root.add(shadow);
  }
  const lamps = {};
  for (const id of ids) lamps[id] = dynamic(root, new T.PointLight(0xffe495, 0, 2.1, 1.4), 0, 0, 0);

  function glow(parent, x, y, z, color, size, opacity = 0.65, floor = false) {
    const spec = { map, color, opacity, transparent: true, blending: T.AdditiveBlending, depthWrite: false };
    const node = floor
      ? new T.Mesh(panel, new T.MeshBasicMaterial(spec))
      : new T.Sprite(new T.SpriteMaterial(spec));
    node.scale.set(size, size, 1);
    if (floor) node.rotation.x = -Math.PI / 2;
    return dynamic(parent, node, x, y, z);
  }

  function workstation(desk, hood, sticker, side) {
    const id = owner(side);
    const light = lamps[id];
    const screen = monitor(desk, 0, 1.128, 1.084, 0.934, 0.492, 0.122, 0.072);
    sticker.traverse((item) => {
      item.userData.dynamic = true;
      item.castShadow = false;
    });
    const bulbGlow = glow(hood, 0, 0.04, 0.14, 0xffe284, 1.12, 0.84);
    const pool = glow(desk, 0.618 * side, 0.844, 0.529, 0xffcf62, 1.58, 0.79, true);
    const bloom = glow(desk, 0, 1.256, 1.08, 0x62cbff, 1.71, 0.43);
    const led = dynamic(hood, new T.Mesh(bulb, new T.MeshBasicMaterial({ color: 0xfffdc3 })), 0, -0.11, 0);
    led.scale.set(0.165, 0.051, 0.165);
    const center = desk.localToWorld(new T.Vector3(0, 1.264, 0.777));
    effects.push((t, players) => {
      const on = players[id]?.spot === 'desk';
      screen(on ? 'work' : '', t);
      sticker.visible = !on;
      bulbGlow.visible = pool.visible = bloom.visible = led.visible = on;
      if (!on) return;
      layout.point('desk', light.position.copy(center));
      light.color.setHex(0x75d8ff);
      light.intensity = 1.01 + 0.09 * Math.sin(t * 4);
      bloom.material.opacity = 0.42 + 0.07 * Math.sin(t * 4);
    });
  }

  function television(tv) {
    const back = tv.children.find((item) => item.position.z < -0.08);
    if (back) tv.remove(back);
    const update = monitor(tv, 0, 0.683, 0, 1.62, 0.904, 0, 0.084);
    const glowTV = glow(tv, 0, 0.78, -0.22, 0x86dfff, 3, 0.44);
    const pool = glow(root, -0.54, 0.049, 3.724, 0x77dbff, 2.79, 0.54, true);
    effects.push((t, players) => {
      const activity = ids.some((id) => players[id]?.action === 'football')
        ? 'football'
        : ids.some((id) => players[id]?.action === 'play')
          ? 'play'
          : '';
      update(activity, t);
      glowTV.visible = pool.visible = !!activity;
      if (!activity) return;
      const color = activity === 'football' ? 0x78ffa9 : 0x83dbff;
      pool.material.color.setHex(color);
      glowTV.material.color.setHex(color);
      glowTV.material.opacity = 0.33 + 0.07 * Math.sin(t * 5);
      for (const id of ids) {
        if (players[id]?.spot !== 'sofa') continue;
        layout.point('sofa', lamps[id].position.set(id === 'ppa' ? -1.14 : 0.06, 1.6, 2.29));
        lamps[id].color.setHex(color);
        lamps[id].intensity = 1.63 + 0.17 * Math.cos(t * 4);
      }
    });
  }

  function reading() {
    const pageGlow = glow(root, -8.303, 1.88, 1.281, 0xffd479, 2.93, 0.88);
    const nightGlow = glow(root, -8.135, 1.46, -3.87, 0xffb65f, 1.74, 0.62);
    layout.point('books', pageGlow.position);
    layout.point('bed', nightGlow.position);
    effects.push((t, players) => {
      pageGlow.visible = nightGlow.visible = false;
      for (const id of ids) {
        const light = lamps[id];
        if (players[id]?.spot === 'books') {
          pageGlow.visible = true;
          layout.point('books', light.position.set(id === 'ppa' ? -7.18 : -5.21, 1.57, 2.944));
          light.color.setHex(0xffd78a);
          light.intensity = 1.27;
        } else if (players[id]?.spot === 'bed') {
          nightGlow.visible = true;
          layout.point('bed', light.position.set(id === 'ppa' ? -7.45 : -5.98, 1.8, -3.39));
          light.color.setHex(0xffb773);
          light.intensity = 0.64;
        }
      }
    });
  }

  function pot(soup, side) {
    const id = owner(side);
    soup.traverse((item) => {
      item.userData.dynamic = true;
      item.castShadow = false;
    });
    const heat = glow(soup, 0, -0.146, 0, 0xff8a26, 1.19, 0.95, true);
    const foam = new T.MeshBasicMaterial({ color: 0xfff8ed, transparent: true, depthWrite: false, opacity: 0.7 });
    const puffs = Array.from({ length: 5 }, () => dynamic(root, new T.Mesh(bulb, foam), 0, 0, 0));
    effects.push((t, players) => {
      const on = players[id]?.action === 'cook';
      heat.visible = on;
      for (const puff of puffs) puff.visible = on;
      if (!on) return;
      soup.rotation.y = t * 4.7;
      const light = lamps[id];
      layout.point('kitchen', light.position.copy(soup.position));
      light.position.y += 0.29;
      light.color.setHex(0xff9433);
      light.intensity = 0.53 + 0.05 * Math.sin(t * 7);
      puffs.forEach((puff, i) => {
        const age = (t * 0.91 + i * 0.2 + side * 0.075 + 1) % 1;
        puff.position.set(
          soup.position.x + 0.13 * Math.sin(age * 7 + i),
          1.043 + 0.69 * age,
          soup.position.z + 0.109 * Math.cos(age * 7 + i)
        );
        puff.scale.setScalar(0.085 * Math.sin(age * Math.PI));
      });
    });
  }

  function fan(item) {
    const hub = new T.Group();
    hub.position.y = 0.68;
    item.add(hub);
    for (const blade of item.children.slice(3, 6)) {
      blade.position.y -= 0.68;
      dynamic(hub, blade, blade.position.x, blade.position.y, blade.position.z);
    }
    effects.push((t, players) => {
      if (ids.some((id) => players[id]?.spot === 'desk')) hub.rotation.z = t * 11;
    });
  }
  function curtain(piece, side) {
    piece.userData.dynamic = true;
    piece.castShadow = false;
    const depth = piece.position.z;
    effects.push(t => {
      const breeze = Math.sin(t*1.05 + side*.31);
      piece.rotation.z = side * (.084 + .014*breeze);
      piece.position.z = depth + .016*breeze;
    });
  }

  function clock(shelf) {
    const face = new T.Group();
    face.name = 'shelfClock';
    face.position.set(.056,1.587,.056);
    face.rotation.x = -.48;
    shelf.add(face);
    const shape = (geometry,color,z) => {
      const node = new T.Mesh(geometry,new T.MeshLambertMaterial({color}));
      node.position.z = z;
      face.add(node);
      return node;
    };
    shape(new T.CylinderGeometry(.253,.253,.12,24),0xb57444,0).rotation.x=Math.PI/2;
    shape(new T.CircleGeometry(.212,24),0xfff4ce,.063);
    const hand = (width, length, color, z) => {
      const node = shape(new T.BoxGeometry(width,length,.01).translate(0,length/2,0),color,z);
      node.userData.dynamic = true;
      return node;
    };
    const minute = hand(.019,.175,0xa34532,.081);
    const hour = hand(.028,.118,0x442c20,.096);
    let last = -1;
    effects.push(() => {
      const now = Math.floor(Date.now()/60000);
      if (last === now) return;
      last = now;
      const hanoi = now + 7 * 60;
      minute.rotation.z = -(hanoi % 60)*Math.PI/30;
      hour.rotation.z = -(hanoi % 720)*Math.PI/360;
    });
  }

  function coffee(cup, side) {
    cup.traverse((item) => {
      item.userData.dynamic = true;
      item.castShadow = false;
    });
    effects.push((t, players) => {
      cup.visible = players[owner(side)]?.id !== 'home_idle';
    });
  }
  function steam(cup) {
    // Keep steam behind the cup's own visibility gate.
    const wisp = new T.Mesh(
      new T.TubeGeometry(new T.CatmullRomCurve3([
        new T.Vector3(0,0,0), new T.Vector3(-.054,.12,0),
        new T.Vector3(.029,.25,0), new T.Vector3(-.027,.4,0)
      ]),12,.016,5),
      new T.MeshBasicMaterial({color:0xfff4dc,transparent:true,depthWrite:false})
    );
    dynamic(cup,wisp,0,.356,0);
    effects.push(t => {
      if (!cup.visible) return;
      const age = (t*.64)%1;
      wisp.position.y = .345+.14*age;
      wisp.rotation.y = .8*Math.sin(t*1.2);
      wisp.material.opacity = .75*Math.sin(Math.PI*age);
    });
  }

  function shower(fixture, seats) {
    // Local coordinates here rotate with the bathroom. All the water, including
    // the second stream, uses a single draw call and stays behind the faces.
    const head = new T.Vector3(.124, 2.142, .06825).multiply(fixture.scale).add(fixture.position);
    const count = 28;
    const spray = dynamic(root, new T.InstancedMesh(new T.SphereGeometry(1, 6, 4),
      new T.MeshBasicMaterial({ color: 0xa9f1ff, transparent: true, opacity: .85, depthWrite: false }),
      count * seats.length), 0, 0, 0);
    const drop = new T.Object3D();
    spray.name = 'showerSpray';
    spray.visible = false;
    spray.frustumCulled = false;
    spray.instanceMatrix.setUsage(T.DynamicDrawUsage);
    effects.push((t, players) => {
      const bathers = Number(players.ppa?.action === 'shower') + Number(players.tbv?.action === 'shower');
      spray.visible = bathers > 0;
      if (!bathers) return;
      spray.count = count * bathers;
      for (let i = 0; i < spray.count; i++) {
        const [x, z] = seats[Math.floor(i / count)];
        const age = (t * 1.57 + i * .618034) % 1;
        const reach = Math.min(1, age * 2.7);
        const side = Math.cos(i * 2.328);
        const distance = x - head.x + .53 * side;
        const depth = z - .16 - head.z + .147 * Math.sin(i * 2.328);
        drop.position.set(
          head.x + .079 * side + reach * distance,
          head.y - age * age * (head.y - .04),
          head.z + depth * reach
        );
        const streak = age < .34;
        drop.rotation.set(streak ? -1.22 : 0, streak ? Math.atan2(distance, depth) : 0, 0, 'YXZ');
        const size = i % 4 ? .022 : .032;
        drop.scale.set(size, streak ? .087 : .061, size);
        drop.updateMatrix();
        spray.setMatrixAt(i, drop.matrix);
      }
      spray.instanceMatrix.needsUpdate = true;
    });
  }

  function washer(machine) {
    const indicator = glow(machine, -.115, 1.045, .457, 0x52ffad, .36);
    const drum = glow(machine, 0, .553, .496, 0x68daff, .54);
    // One coloured disc turns behind the existing glass highlight and rim.
    const cloth = new T.CircleGeometry(.255, 24);
    const colors = [];
    const shades = [0x23587d, 0x598dcd, 0xbceef8, 0x387291, 0xef9a98].map(c => new T.Color(c));
    for (let i = 0; i < cloth.attributes.position.count; i++) {
      const {r,g,b} = shades[i ? 1 + (Math.floor((i - 1) / 6) % 4) : 0];
      colors.push(r,g,b);
    }
    cloth.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    const laundry = dynamic(machine, new T.Mesh(cloth, new T.MeshBasicMaterial({vertexColors:true})), 0, .553, .486);
    laundry.name = 'washerDrum';
    // Keep the housing, plant and drum together when the static room is batched.
    machine.traverse(node => { node.userData.dynamic = true; });
    const rest = machine.position.x;
    laundry.visible = indicator.visible = drum.visible = false;
    effects.push((t, players) => {
      const on = ids.some((id) => players[id]?.action === 'laundry');
      if (!on && !laundry.visible) return;
      laundry.visible = indicator.visible = drum.visible = on;
      if (!on) {
        machine.position.x = rest;
        machine.rotation.z = 0;
        laundry.rotation.z = 0;
        drum.position.set(0, .553, .496);
        indicator.material.opacity = .65;
        return;
      }
      machine.position.x = rest + .011 * Math.sin(24 * t);
      machine.rotation.z = .008 * Math.cos(24 * t);
      laundry.rotation.z = 4 * t;
      indicator.material.opacity = .75 + .24 * Math.sin(3 * t);
      drum.position.x = .085 * Math.cos(4 * t);
      drum.position.y = .553 + .085 * Math.sin(4 * t);
    });
  }

  function basin(vanity) {
    const mirror = glow(vanity, 0, 1.738, -.21, 0xb3f4ff, 2.4, 0.68);
    const soap = new T.MeshStandardMaterial({
      color: 0xa6efff,
      emissive: 0x4488a7,
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
      roughness: 0.13
    });
    const bubbles = Array.from({ length: 6 }, () => dynamic(vanity, new T.Mesh(bulb, soap), 0, 0, 0));
    effects.push((t, players) => {
      const on = ids.some((id) => players[id]?.action === 'wash');
      mirror.visible = on;
      bubbles.forEach((bubble, i) => {
        bubble.visible = on;
        if (!on) return;
        const age = (0.52 * t + i / 6) % 1;
        bubble.position.set(
          0.48 * Math.sin(i * 11 + age * 2),
          1.063 + age,
          0.18 + 0.19 * Math.cos(age * 3 + i)
        );
        bubble.scale.setScalar(0.076 * Math.sin(Math.PI * age));
      });
    });
  }
  function update(t, players = {}) {
    for (const id of ids) lamps[id].intensity = 0;
    for (const effect of effects) effect(t, players);
  }
  return { pot, reading, workstation, television, fan, coffee, washer, shower, basin, update, clock, curtain, contact, steam };
}
