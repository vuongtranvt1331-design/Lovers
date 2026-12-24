export const AudioEngine = (() => {
  let context, master, thunderBuffer, storm;
  let cicadaBuffer, chorus, cicadasWanted = false, unlocked = false;
  let gardenTrack = null, gardenWanted = false;
  let level = 1;

  function syncGardenMusic() {
    if (typeof Audio === "undefined") return;
    const audible = gardenWanted && level > 0 && !globalThis.document?.hidden;
    if (!audible) {
      if (gardenTrack && !gardenTrack.paused) gardenTrack.pause();
      return;
    }
    if (!gardenTrack) {
      gardenTrack = new Audio("./assets/audio/garden-loop.mp3");
      gardenTrack.loop = true;
      gardenTrack.preload = "none";
    }
    gardenTrack.volume = Math.max(0, Math.min(1, level * 0.45));
    if (gardenTrack.paused) {
      gardenTrack.play().catch(() => {});
    }
  }

  function setLevel(value) {
    if (!Number.isFinite(value)) return;
    level = Math.max(0, Math.min(1, value));
    syncGardenMusic();
    if (!master || context.state === "closed") return;
    const now = context.currentTime;
    const gain = master.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(level, now + 0.02);
    syncCicadas();
  }

  async function prepare() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    try {
      if (!context || context.state === "closed") {
        context = new AudioContext();
        master = context.createGain();
        master.gain.value = level;
        master.connect(context.destination);
        thunderBuffer = storm = cicadaBuffer = chorus = null;
        context.onstatechange = syncCicadas;
      }
      if (context.state === "suspended" || context.state === "interrupted") await context.resume();
      syncCicadas();
      return context.state === "running" ? context : null;
    } catch {
      return null;
    }
  }

  async function play(start, end = start, gain = 0.075, type = "sine") {
    if (!level) return;
    const audio = await prepare();
    if (!audio || !level) return;
    try {
      const now = audio.currentTime;
      const tone = audio.createOscillator();
      const envelope = audio.createGain();
      tone.type = type;
      tone.frequency.setValueAtTime(start, now);
      if (end !== start) tone.frequency.exponentialRampToValueAtTime(end, now + 0.12);
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(gain, now + 0.018);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      tone.connect(envelope);
      envelope.connect(master);
      tone.onended = () => {
        tone.disconnect();
        envelope.disconnect();
      };
      tone.start(now);
      tone.stop(now + 0.15);
    } catch {
      // Animation and haptics still respond when audio is unavailable.
    }
  }

  function buildThunder(audio) {
    // The brightest component rolls off at 2.4 kHz. A small mono buffer
    // keeps first playback inexpensive even on high sample-rate devices.
    const rate = 16000;
    const buffer = audio.createBuffer(1, Math.ceil(rate * 2.78), rate);
    const samples = buffer.getChannelData(0);
    const coefficient = hz => 1 - Math.exp(-2 * Math.PI * hz / rate);
    const bass = coefficient(105);
    const subsonic = coefficient(34);
    const distant = coefficient(215);
    const near = coefficient(2400);
    let brown = 0, low = 0, tail = 0, crack = 0, peak = 0;
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate;
      const noise = 2 * Math.random() - 1;
      // A leaky integrator produces brown noise. Remove the subsonic drift,
      // then roll off the highs further for the distant part of the rumble.
      brown += bass * (noise - brown);
      low += subsonic * (brown - low);
      tail += distant * (brown - low - tail);
      crack += near * (noise - crack);
      const attack = Math.min(1, t / .013);
      const fade = Math.min(1, (samples.length - i - 1) / (rate * .4));
      const echo = .56 * Math.exp(-5.5 * Math.abs(t - .37)) + .35 * Math.exp(-3.1 * Math.abs(t - 1.13));
      const rumble = .85 * Math.exp(-1.56 * t) + echo;
      samples[i] = attack * fade * (tail * rumble + .12 * crack * Math.exp(-18 * t));
      peak = Math.max(peak, Math.abs(samples[i]));
    }
    const scale = .16 / Math.max(peak, .001);
    for (let i = 0; i < samples.length; i++) samples[i] *= scale;
    return buffer;
  }

  function thunder() {
    if (!level || context?.state !== "running" || storm) return;
    try {
      thunderBuffer ||= buildThunder(context);
      const source = context.createBufferSource();
      source.buffer = thunderBuffer;
      source.playbackRate.value = .95 + Math.random() * .1;
      source.connect(master);
      source.onended = () => {
        source.disconnect();
        if (storm === source) storm = null;
      };
      source.start();
      storm = source;
    } catch {
      // The weather animation can continue if the browser loses audio.
    }
  }

  // Render the calls once. Each tiny, irregular click excites a damped resonance;
  // overlapping voices and quiet gaps need only one looping source at runtime.
  function buildCicadas(audio) {
    const rate = 12000;
    const buffer = audio.createBuffer(1, rate * 17, rate);
    const samples = buffer.getChannelData(0);
    const tau = 2 * Math.PI;
    function call(start, duration, pitch, clicks, strength) {
      let last = 0, older = 0, i = 0;
      const count = Math.round(duration * rate);
      const offset = Math.round(start * rate);
      while (i < count) {
        const t = i / rate;
        const swell = Math.sin(tau * clicks / 75 * t + .69 * Math.sin(tau * .49 * t));
        const fade = Math.min(1, t / .58, (duration - t) / .77);
        const gain = strength * fade * fade * (.76 + .24 * swell);
        const hz = pitch + 52 * swell + 67 * (Math.random() - .5);
        const damping = .972;
        const resonance = 2 * damping * Math.cos(tau * hz / rate);
        const spacing = rate / clicks * (.89 + .22 * Math.random() - .06 * swell);
        const end = Math.min(count, i + Math.round(spacing));
        let click = (.52 + .35 * Math.random()) * (Math.random() < .25 ? -1 : 1);
        for (; i < end; i++) {
          const wave = click + .14 * (Math.random() - .5) + resonance * last - damping * damping * older;
          click = 0;
          older = last;
          last = wave;
          samples[offset + i] += gain * wave;
        }
      }
    }
    call(0, 4.44, 2810, 122, .021);
    call(.83, 3.22, 3310, 159, .011);
    call(5.81, 3.16, 2620, 113, .018);
    call(7.68, 2.93, 3190, 141, .014);
    call(12.46, 3.87, 2860, 128, .021);
    call(13.21, 2.76, 3340, 156, .01);
    return buffer;
  }

  function syncCicadas() {
    const running = context?.state === "running";
    const audible = unlocked && cicadasWanted && level && running && !globalThis.document?.hidden;
    if (Boolean(audible) === Boolean(chorus)) return;
    try {
      if (chorus) {
        const { source, fade } = chorus;
        chorus = null;
        const now = context.currentTime;
        if (running) fade.gain.setTargetAtTime(0, now, .034);
        else source.onended();
        source.stop(now + (running ? .18 : 0));
        return;
      }
      cicadaBuffer ||= buildCicadas(context);
      const source = context.createBufferSource();
      const fade = context.createGain();
      source.buffer = cicadaBuffer;
      source.loop = true;
      source.playbackRate.value = .96 + .08 * Math.random();
      source.connect(fade);
      fade.connect(master);
      source.onended = () => {
        source.disconnect();
        fade.disconnect();
        source.onended = null;
      };
      source.start();
      chorus = { source, fade };
    } catch {
      // An interrupted audio device must never interfere with the game.
    }
  }

  function setCicadas(enabled) {
    if (cicadasWanted === Boolean(enabled)) return;
    cicadasWanted = Boolean(enabled);
    if (cicadasWanted) globalThis.document?.addEventListener("visibilitychange", syncCicadas);
    else globalThis.document?.removeEventListener("visibilitychange", syncCicadas);
    syncCicadas();
  }

  function setGardenMusic(enabled) {
    const next = Boolean(enabled);
    if (gardenWanted !== next) {
      gardenWanted = next;
      if (gardenWanted) globalThis.document?.addEventListener("visibilitychange", syncGardenMusic);
      else globalThis.document?.removeEventListener("visibilitychange", syncGardenMusic);
    }
    syncGardenMusic();
  }

  return {
    prepare,
    unlock() {
      unlocked = true;
      syncGardenMusic();
      return prepare();
    },
    setCicadas,
    setGardenMusic,
    setLevel,
    thunder,
    chime: () => play(523.25),
    bonk: () => play(118, 53, 0.13, "triangle"),
    pop: () => play(345, 740, 0.1),
    waterDrop: () => play(660, 355, 0.065),
  };
})();
