export const AudioEngine = (() => {
  let context, master, thunderBuffer, storm;
  let level = 1;

  function setLevel(value) {
    if (!Number.isFinite(value)) return;
    level = Math.max(0, Math.min(1, value));
    if (!master || context.state === "closed") return;
    const now = context.currentTime;
    const gain = master.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(level, now + 0.02);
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
        thunderBuffer = storm = null;
      }
      if (context.state === "suspended" || context.state === "interrupted") await context.resume();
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

  return {
    prepare,
    unlock: prepare,
    setLevel,
    thunder,
    chime: () => play(523.25),
    bonk: () => play(118, 53, 0.13, "triangle"),
    pop: () => play(345, 740, 0.1),
    waterDrop: () => play(660, 355, 0.065),
  };
})();
