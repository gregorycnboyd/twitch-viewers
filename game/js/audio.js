// Procedural sound effects via WebAudio. No audio assets required.

let ctx = null;
let master = null;
let volume = 0.6;

function ensureCtx() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = volume;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setVolume(v) {
  volume = v;
  if (master) master.gain.value = v;
  try { localStorage.setItem('scrapfall-vol', String(v)); } catch { /* ignore */ }
}

export function getVolume() {
  try {
    const v = localStorage.getItem('scrapfall-vol');
    if (v !== null) volume = parseFloat(v);
  } catch { /* ignore */ }
  return volume;
}

function noiseBuffer(seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function playNoise({ dur = 0.1, gain = 0.5, freq = 1200, q = 1, decay = true, type = 'lowpass' }) {
  if (!ensureCtx()) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(dur);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = gain;
  if (decay) g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  src.connect(filter).connect(g).connect(master);
  src.start();
}

function playTone({ freq = 440, endFreq = null, dur = 0.15, gain = 0.3, type = 'sine', attack = 0.005 }) {
  if (!ensureCtx()) return;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), ctx.currentTime + dur);
  const g = ctx.createGain();
  g.gain.value = 0.0001;
  g.gain.linearRampToValueAtTime(gain, ctx.currentTime + attack);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  osc.connect(g).connect(master);
  osc.start();
  osc.stop(ctx.currentTime + dur + 0.05);
}

export const sfx = {
  unlock() { ensureCtx(); },

  shoot(weaponId) {
    switch (weaponId) {
      case 'shotgun':
        playNoise({ dur: 0.22, gain: 0.8, freq: 700 });
        playTone({ freq: 110, endFreq: 40, dur: 0.18, gain: 0.5, type: 'triangle' });
        break;
      case 'rifle':
        playNoise({ dur: 0.14, gain: 0.65, freq: 1400 });
        playTone({ freq: 180, endFreq: 60, dur: 0.12, gain: 0.4, type: 'square' });
        break;
      case 'smg':
        playNoise({ dur: 0.07, gain: 0.4, freq: 1800 });
        break;
      default:
        playNoise({ dur: 0.1, gain: 0.5, freq: 1500 });
        playTone({ freq: 220, endFreq: 80, dur: 0.08, gain: 0.25, type: 'square' });
    }
  },

  dryFire() { playTone({ freq: 900, dur: 0.05, gain: 0.15, type: 'square' }); },
  reload() {
    playTone({ freq: 500, dur: 0.06, gain: 0.2, type: 'square' });
    setTimeout(() => playTone({ freq: 700, dur: 0.06, gain: 0.2, type: 'square' }), 140);
  },
  hit() { playTone({ freq: 1700, endFreq: 1200, dur: 0.05, gain: 0.18, type: 'sine' }); },
  kill() { playTone({ freq: 600, endFreq: 1400, dur: 0.18, gain: 0.3, type: 'sine' }); },
  hurt() {
    playNoise({ dur: 0.15, gain: 0.5, freq: 400 });
    playTone({ freq: 140, endFreq: 70, dur: 0.2, gain: 0.4, type: 'triangle' });
  },
  explosion() {
    playNoise({ dur: 0.7, gain: 1.0, freq: 350 });
    playTone({ freq: 70, endFreq: 28, dur: 0.6, gain: 0.8, type: 'sine' });
  },
  throwNade() { playNoise({ dur: 0.1, gain: 0.2, freq: 900, type: 'highpass' }); },
  pickup() { playTone({ freq: 880, endFreq: 1320, dur: 0.1, gain: 0.22, type: 'sine' }); },
  openContainer() {
    playTone({ freq: 240, endFreq: 180, dur: 0.12, gain: 0.25, type: 'triangle' });
    setTimeout(() => playTone({ freq: 520, dur: 0.08, gain: 0.15, type: 'sine' }), 100);
  },
  heal() { playTone({ freq: 520, endFreq: 780, dur: 0.3, gain: 0.25, type: 'sine' }); },
  craft() {
    playTone({ freq: 300, dur: 0.08, gain: 0.25, type: 'square' });
    setTimeout(() => playTone({ freq: 600, endFreq: 900, dur: 0.15, gain: 0.25, type: 'sine' }), 90);
  },
  click() { playTone({ freq: 700, dur: 0.04, gain: 0.12, type: 'square' }); },
  alert() { playTone({ freq: 1200, endFreq: 700, dur: 0.25, gain: 0.2, type: 'sawtooth' }); },
  extractTick() { playTone({ freq: 980, dur: 0.07, gain: 0.2, type: 'sine' }); },
  extractDone() {
    playTone({ freq: 523, dur: 0.15, gain: 0.3, type: 'sine' });
    setTimeout(() => playTone({ freq: 659, dur: 0.15, gain: 0.3, type: 'sine' }), 150);
    setTimeout(() => playTone({ freq: 784, dur: 0.3, gain: 0.3, type: 'sine' }), 300);
  },
  death() {
    playNoise({ dur: 1.2, gain: 0.6, freq: 250 });
    playTone({ freq: 220, endFreq: 50, dur: 1.2, gain: 0.5, type: 'sawtooth' });
  },
  enemyShoot() { playTone({ freq: 1000, endFreq: 400, dur: 0.12, gain: 0.2, type: 'sawtooth' }); },
  swarm() {
    playTone({ freq: 400, endFreq: 800, dur: 0.4, gain: 0.3, type: 'sawtooth' });
    setTimeout(() => playTone({ freq: 400, endFreq: 800, dur: 0.4, gain: 0.3, type: 'sawtooth' }), 450);
  },
};
