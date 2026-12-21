// Screen-space weather shares the world's clock. Projected wall edges follow the camera.
function clipOutBuildings(ctx, width, height, zone, project) {
  const school = zone === 'school';
  const top = school ? 3.17 : 2.76;
  const left = school ? .93 : .73;
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.moveTo(...project(-9.08, top, -5.09));
  ctx.lineTo(...project(9.08, top, -5.09));
  ctx.lineTo(...project(9.08, -.26, -5.09));
  ctx.lineTo(...project(9.08, -.26, 5.08));
  ctx.lineTo(...project(-9.08, -.26, 5.08));
  ctx.lineTo(...project(-9.08, left, 5.08));
  ctx.lineTo(...project(-9.08, left, -.1));
  ctx.lineTo(...project(-9.08, 1.92, -.1));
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
  let width = 0, height = 0, mode = '';
  let nextStrike = 0, struckAt = 0, bolt = null;

  function pause() {
    nextStrike = 0;
    bolt = null;
  }

  function draw(now, weather, zone, project) {
    const { hot, night, storm, rain: amount } = weather;
    const visible = amount > 0 || storm || (hot && !night);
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
      mode = '';
      bolt = null;
    }
    if (!width || !height) return;
    if (!storm) pause();
    if (!storm && !(amount > 0)) {
      if (mode === 'sun') return;
      ctx.clearRect(0, 0, width, height);
      sunlight(ctx, width, height);
      mode = 'sun';
      return;
    }

    mode = 'rain';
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
    if (bolt && (motion.matches || now - struckAt >= 460)) bolt = null;
    const light = bolt ? (1 - (now - struckAt) / 460) ** 2 : 0;
    if (light) {
      ctx.fillStyle = 'rgba(209,226,255,' + light * .19 + ')';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.save();
    if (inside) clipOutBuildings(ctx, width, height, zone, project);
    if (amount > 0) rain(ctx, width, height, drops, amount, motion.matches ? 0 : now / 1000);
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
