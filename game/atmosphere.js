import { scorching, snowing } from './weather.js?v=pocket-3d-5';

// Screen-space weather shares the world's clock. Projected wall edges follow the camera.
function clipOutBuildings(ctx, width, height, zone, project) {
  const school = zone === 'school';
  const top = school ? 3.17 : 2.76;
  // Portrait looks down the X axis, so the far wall is now the tall west wall.
  const left = school ? .93 : height > width ? 1.55 : .73;
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.moveTo(...project(-9.08, top, -5.09));
  ctx.lineTo(...project(9.08, top, -5.09));
  ctx.lineTo(...project(9.08, -.26, -5.09));
  ctx.lineTo(...project(9.08, -.26, 5.08));
  ctx.lineTo(...project(-9.08, -.26, 5.08));
  ctx.lineTo(...project(-9.08, left, 5.08));
  ctx.lineTo(...project(-9.08, left, -.1));
  ctx.lineTo(...project(-9.08, height > width ? top : 1.92, -.1));
  ctx.closePath();
  ctx.clip('evenodd');
}

function sunlight(ctx, width, height) {
  const reach = Math.min(width * .96, height * 1.47);
  const x = -.075 * reach, y = -.1 * reach;
  const fade = ctx.createRadialGradient(x, y, 0, x, y, reach);
  fade.addColorStop(0, '#ff5022bc');
  fade.addColorStop(.23, '#ff913c6b');
  fade.addColorStop(.55, '#ffda5332');
  fade.addColorStop(1, '#ffef7000');
  if (ctx.createConicGradient) {
    const beams = ctx.createConicGradient(0, x, y);
    beams.addColorStop(0, '#ffea9300');
    for (const [angle, spread, opacity] of [
      [.043, .012, .26], [.067, .006, .17], [.101, .022, .42], [.131, .007, .26],
      [.154, .013, .35], [.189, .019, .28], [.216, .006, .18],
    ]) {
      beams.addColorStop(angle - spread, '#ffea9300');
      beams.addColorStop(angle, 'rgba(255,246,160,' + opacity + ')');
      beams.addColorStop(angle + spread, '#ffea9300');
    }
    ctx.fillStyle = beams;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'destination-over';
  }
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'source-over';
}

// World-space patches of warm pavement, track or lawn. Projecting their feet
// keeps the rising air attached to the ground as the player pans or zooms.
const yard = [[-9.42, 2.85], [-9.38, -1.55], [9.44, -3.1], [9.45, .24], [9.41, 2.32],
  [-6.1, -5.69], [1.2, -5.84], [5.67, -5.85], [-4.15, 6.22], [.03, 5.93], [4.4, 6.42]];
const heatPatches = {
  park: [[-7.6, .7], [-3.82, 3.4], [-2.35, -3.5], [.43, 3.89], [3.1, -3.13], [5.5, 3], [7.55, -.47]],
  town: [[-7.25, 2.39], [-4.53, 4.36], [-2.06, 1.5], [1.46, 3.84], [3.7, 1.68], [6.21, 3.36], [8.2, 1.46]],
  garden: [[-7.6, -.61], [-3.8, 3.19], [-2.39, -1.95], [1.64, 3.25], [3.95, -.76], [6.78, 3.44]],
};

function heatWisps(ctx, width, height, zone, project, time) {
  const patches = heatPatches[zone] ?? yard;
  const [gx, gy] = project(0, 0, 0), [ux, uy] = project(0, 1, 0);
  const unit = Math.min(90, Math.max(36, Math.hypot(ux - gx, uy - gy) * 1.22));
  ctx.lineCap = 'round';
  for (let i = 0; i < patches.length; i++) {
    const [x, z] = patches[i];
    const [cx, cy] = project(x, 0, z);
    if (cx < -unit || cx > width + unit || cy < 0 || cy > height + 2 * unit) continue;
    for (let j = 0; j < 2; j++) {
      const phase = (time / (3.2 + .37 * (i % 4)) + i * .618 + j * .41) % 1;
      const wave = Math.sin(time * 1.75 + i * 2.4 + j * .56);
      const h = unit * (1 - .23 * j) * (.68 + .47 * phase);
      const base = cy - phase * unit * .75;
      const start = cx + unit * ((j - .5) * .23 + phase * wave * .095);
      const bow = unit * (.15 + .061 * Math.cos(time * 1.6 + i));
      const mid = start + wave * h * .078;
      const mist = ctx.createLinearGradient(0, base, 0, base - h);
      mist.addColorStop(0, '#fff6d700');
      mist.addColorStop(.36, '#fff9dd');
      mist.addColorStop(.63, '#fffce7ca');
      mist.addColorStop(1, '#fffce700');
      ctx.strokeStyle = mist;
      ctx.beginPath();
      ctx.moveTo(start, base);
      ctx.bezierCurveTo(start + bow, base - h * .24, mid - bow, base - h * .31, mid, base - h * .54);
      ctx.bezierCurveTo(mid + bow, base - h * .77, start - bow, base - h * .85, start + wave * h * .16, base - h);
      ctx.globalAlpha = Math.sin(Math.PI * phase) * (.19 - .04 * j);
      ctx.lineWidth = Math.max(1.45, h * .046);
      ctx.stroke();
      ctx.globalAlpha *= .28;
      ctx.lineWidth *= 2.75;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function rain(ctx, width, height, drops, amount, time) {
  const strength = Math.min(1, Math.sqrt(amount / 12));
  const count = Math.min(840, Math.ceil((55 + strength * 392) * Math.max(.31, width * height / 1e6)));
  while (drops.length < count) {
    drops.push({x: Math.random(), y: Math.random(), speed: .8 + .4 * Math.random()});
  }
  const gust = .23 + .06 * Math.cos(time * 1.12);
  const scale = Math.max(.74, Math.min(1.25, height / 710));
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#a6e2ff';
  for (let layer = 0; layer < 3; layer++) {
    const length = scale * (7 + layer * 4 + strength * 7);
    const travel = (290 + layer * 124 + strength * 210) * scale * time;
    const span = width + length;
    ctx.lineWidth = (.86 + layer * .32) * scale;
    ctx.globalAlpha = .36 + layer * .15 + strength * .1;
    ctx.beginPath();
    for (let i = layer; i < count; i += 3) {
      const drop = drops[i];
      const distance = travel * drop.speed;
      const drift = .23 * distance + 18 * Math.sin(time * 1.12);
      const x = width + length - (drop.x * span + drift) % span;
      const y = (drop.y * height + distance) % (height + length * 1.3) - length;
      const size = length * drop.speed;
      ctx.moveTo(x, y);
      ctx.lineTo(x - size * gust, y + size);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

const layerEnds = [.5, .85, 1];
function snowfall(ctx, width, height, flakes, time, wind) {
  const count = Math.min(420, Math.max(48, Math.round(width * height / 4600)));
  while (flakes.length < count) {
    flakes.push({ x: Math.random(), y: Math.random(), phase: Math.random() * Math.PI * 2,
      speed: .74 + .52 * Math.random() });
  }
  const scale = Math.min(1.3, Math.max(.82, Math.sqrt(width * height / 720000)));
  const breeze = 6 + Math.min(22, Math.max(0, Number.isFinite(wind) ? wind : 4)) * .7;
  const drift = (breeze * time + 14 * Math.sin(.57 * time)) * scale;
  const span = width + 16;
  // Distant powder, midground flakes and a few larger, softly edged foreground flakes.
  // Batch each depth into one path instead of applying a blur filter per particle.
  let i = 0;
  for (let layer = 0; layer < layerEnds.length; layer++) {
    const size = (.99 + .85 * layer) * scale;
    const fall = (24 + layer * 18) * scale * time;
    const sway = (7 + layer * 5) * scale;
    ctx.beginPath();
    const end = Math.floor(count * layerEnds[layer]);
    for (; i < end; i++) {
      const f = flakes[i];
      const x = (f.x * span + drift * f.speed + sway * Math.sin(time * f.speed + f.phase) + span) % span - 8;
      const y = (f.y * (height + 16) + fall * f.speed) % (height + 16) - 8;
      const r = size * f.speed;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, 2 * Math.PI);
    }
    ctx.globalAlpha = .56 + .19 * layer;
    ctx.strokeStyle = '#aedaff73';
    ctx.lineWidth = size * 1.48;
    ctx.stroke();
    ctx.fillStyle = '#fbfeff';
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function lightning(width, height, indoor) {
  const path = new Path2D();
  const side = Math.random() < .5 ? -1 : 1;
  const start = width * (.5 + side * (indoor ? .459 : .08 + Math.random() * .29));
  const length = height * (.38 + Math.random() * .26);
  function bolt(x, y, dx, dy, steps, branches) {
    path.moveTo(x, y);
    for (let i = 1; i <= steps; i++) {
      const px = x + i / steps * dx + dy * (Math.random() - .5) * .087;
      const py = y + (i - Math.random() * .74) / steps * dy;
      path.lineTo(px, py);
      if (branches && (i === 4 || i === 9)) {
        bolt(px, py, (i === 4 ? .19 : -.14) * dy, .21 * dy, 6, false);
        path.moveTo(px, py);
      }
    }
  }
  bolt(start, -3, -side * (indoor ? .035 : .17) * length, length, 17, true);
  return path;
}

export function createAtmosphere(canvas, onThunder) {
  const ctx = canvas.getContext('2d');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const drops = [];
  const flakes = [];
  let width = 0, height = 0, mode = '', sunLayer;
  let nextStrike = 0, struckAt = 0, bolt = null;

  function pause() {
    nextStrike = 0;
    bolt = null;
  }

  function draw(now, weather, zone, project) {
    const { hot, night, rain: amount } = weather;
    const snow = snowing(weather);
    const heat = scorching(weather);
    const storm = !snow && weather.storm;
    const sun = hot && !night && !storm && !snow && !(amount > 0);
    if (!sun || !heat) sunLayer = null;
    const visible = heat || snow || amount > 0 || storm || sun;
    if (!visible) {
      if (mode) {
        pause();
        ctx.clearRect(0, 0, width, height);
        mode = '';
      }
      return;
    }

    if (width !== canvas.clientWidth || height !== canvas.clientHeight) {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;
      const ratio = Math.min(devicePixelRatio, 1.5, Math.sqrt(2e6 / (width * height)));
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      ctx.imageSmoothingEnabled = false;
      sunLayer = null;
      mode = '';
      bolt = null;
    }
    if (!width || !height) return;
    if (!storm) pause();
    if (sun && !heat) {
      if (mode === 'sun') return;
      ctx.clearRect(0, 0, width, height);
      sunlight(ctx, width, height);
      mode = 'sun';
      return;
    }

    mode = snow ? 'snow' : heat ? 'heat' : 'rain';
    const inside = zone === 'home' || zone === 'school';
    if (storm) {
      if (!nextStrike) nextStrike = now + 16000 + Math.random() * 8000;
      if (now >= nextStrike) {
        nextStrike = now + 16000 + Math.random() * 8000;
        struckAt = now;
        bolt = motion.matches ? null : lightning(width, height, inside);
        onThunder();
      }
    }
    ctx.clearRect(0, 0, width, height);
    if (sun) {
      // Sunbeams are stationary. Reuse a single CSS-resolution layer while the wisps move.
      if (!sunLayer) {
        sunLayer = document.createElement('canvas');
        sunLayer.width = width;
        sunLayer.height = height;
        const backdrop = sunLayer.getContext('2d');
        backdrop.imageSmoothingEnabled = false;
        sunlight(backdrop, width, height);
      }
      ctx.drawImage(sunLayer, 0, 0);
    }
    if (bolt && (motion.matches || now - struckAt >= 460)) bolt = null;
    const light = bolt ? (1 - (now - struckAt) / 460) ** 2 : 0;
    if (light) {
      ctx.fillStyle = 'rgba(209,226,255,' + light * .19 + ')';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.save();
    if (inside) clipOutBuildings(ctx, width, height, zone, project);
    const time = motion.matches ? 0 : now / 1000;
    if (heat) heatWisps(ctx, width, height, zone, project, time);
    if (snow) snowfall(ctx, width, height, flakes, time, weather.wind);
    else if (amount > 0) rain(ctx, width, height, drops, amount, time);
    if (light) {
      ctx.lineJoin = 'round';
      ctx.globalAlpha = light;
      for (const [size, color] of [[15, '#8eafff25'], [6, '#badbff65'], [2, '#f5ffff']]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = size;
        ctx.stroke(bolt);
      }
    }
    ctx.restore();
  }

  return { draw, pause };
}
