import { spriteURL } from "./catalog.js?v=pocket-ios-6";

export const CanvasRenderer = (() => {
  const LOGICAL_SIZE = 80;
  const FALLBACK_SIZE = 160;
  const CACHE_LIMIT = 16;
  const sheets = new Map();
  const fallbackURL = new URL("../assets/sprites/fallback.png", import.meta.url).href;
  let fallbackPending;

  function context(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return ctx;
  }

  function fallbackRow(role, key) {
    // The atlas stores three actor rows, then five healthy and five wilted bonsai rows.
    if (role === 'ppa') return 0;
    if (role !== 'plant') return key === 'tbv_out_running' ? 2 : 1;
    const plant = /^bonsai_0([1-9])_(healthy|dry)$/.exec(key);
    const stage = plant ? Math.ceil(Number(plant[1]) / 2) : 1;
    return (plant?.[2] === 'dry' ? 8 : 3) + stage - 1;
  }

  function fittedSurface(canvas, width, height) {
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    return context(canvas);
  }

  function loadSheet(url) {
    const cached = sheets.get(url);
    if (cached) {
      sheets.delete(url);
      sheets.set(url, cached);
      return cached;
    }
    const pending = new Promise(resolve => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = url;
    }).catch(() => null);
    sheets.set(url, pending);
    if (sheets.size > CACHE_LIMIT) sheets.delete(sheets.keys().next().value);
    pending.then(sheet => {
      if (!sheet && sheets.get(url) === pending) sheets.delete(url);
    });
    return pending;
  }

  function create(canvas, role, { transparent = false } = {}) {
    let fallback = null;
    let key = role === 'plant' ? 'bonsai_01_healthy' : '';
    let sprite = null;
    let offset = 0;
    let latestTick = 0;
    let requestId = 0;
    let lastFrame = -1;
    let disposed = false;

    function frameCount() {
      if (sprite) return sprite.columns * sprite.rows;
      if (transparent) return 1;
      if (role !== 'plant') return 6;
      return key.endsWith('_dry') ? 1 : 5;
    }

    function draw(tick) {
      if (disposed) return;
      latestTick = tick;
      const elapsed = Math.max(0, tick - offset);
      const index = elapsed % frameCount();
      if (index === lastFrame) return;
      lastFrame = index;
      if (sprite) {
        const { sheet, columns, width, height } = sprite;
        const ctx = fittedSurface(canvas, width, height);
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(sheet, (index % columns) * width, Math.floor(index / columns) * height,
          width, height, 0, 0, width, height);
      } else if (fallback) {
        const ctx = fittedSurface(canvas, FALLBACK_SIZE, FALLBACK_SIZE);
        const size = LOGICAL_SIZE;
        ctx.drawImage(fallback, index * size, fallbackRow(role, key) * size, size, size,
          0, 0, FALLBACK_SIZE, FALLBACK_SIZE);
      }
    }

    function restart(tick) {
      offset = tick;
      lastFrame = -1;
    }

    async function load(nextKey, columns, rows, url = spriteURL(nextKey)) {
      if (disposed || !Number.isInteger(columns) || !Number.isInteger(rows) || columns < 1 || rows < 1) {
        return false;
      }
      const id = ++requestId;
      key = nextKey;
      sprite = null;
      restart(latestTick);
      if (!url) return false;

      const pending = loadSheet(url);
      const sheet = await pending;
      if (!sheet || id !== requestId || disposed) return false;
      const width = sheet.naturalWidth / columns;
      const height = sheet.naturalHeight / rows;
      if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
        if (sheets.get(url) === pending) sheets.delete(url);
        return false;
      }
      sprite = { sheet, columns, rows, width, height };
      lastFrame = -1;
      return true;
    }

    function dispose() {
      disposed = true;
      requestId++;
      sprite = null;
      if (transparent) context(canvas).clearRect(0, 0, canvas.width, canvas.height);
    }

    if (!transparent) {
      fallbackPending ??= loadSheet(fallbackURL).then(sheet => {
        if (!sheet) fallbackPending = null;
        return sheet;
      });
      void fallbackPending.then(sheet => {
        if (!sheet || disposed) return;
        fallback = sheet;
        if (sprite) return;
        lastFrame = -1;
        draw(latestTick);
      });
    }

    return {
      load, draw, restart, dispose,
      get animated() { return !disposed && frameCount() > 1; },
    };
  }

  return { create };
})();

export const AnimationManager = (() => {
  const interval = 1000 / 3;
  let active = false;
  let epoch = 0;
  let renderedTick = -1;
  let request = null;
  let render;

  const frameAt = now => Math.floor(Math.max(0, now - epoch) / interval);

  function schedule() {
    if (active && request === null) request = requestAnimationFrame(advance);
  }

  function advance(now) {
    request = null;
    if (!active) return;
    const next = frameAt(now);
    try {
      if (next !== renderedTick) {
        renderedTick = next;
        render(next);
      }
    } finally {
      schedule();
    }
  }

  function setActive(enabled) {
    if (active === enabled || !render) return;
    active = enabled;
    if (active) {
      schedule();
    } else if (request !== null) {
      cancelAnimationFrame(request);
      request = null;
    }
  }

  function redraw() {
    if (!active) return;
    renderedTick = frameAt(performance.now());
    render(renderedTick);
  }

  return {
    start(drawCallback, enabled = true) {
      if (render) return;
      render = drawCallback;
      epoch = performance.now();
      setActive(enabled);
      redraw();
    },
    setActive,
    redraw,
    get tick() {
      return render ? frameAt(performance.now()) : 0;
    },
  };
})();
