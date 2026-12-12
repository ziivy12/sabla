// مؤثرات صوتية مولّدة بالكامل عبر WebAudio — أصوات أصلية خاصة بسبلة
let ctx = null, master = null, muted = localStorage.getItem('sabla-mute') === '1';

function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.55;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function unlock() { try { ac(); } catch (e) {} }
export function isMuted() { return muted; }
export function toggleMute() { muted = !muted; localStorage.setItem('sabla-mute', muted ? '1' : '0'); return muted; }

function tone(freq, t0, dur, { type = 'sine', vol = 0.3, slide = 0, attack = 0.005, release = null } = {}) {
  const c = ac(), o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + (release ?? dur));
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + (release ?? dur) + 0.05);
}
function noise(t0, dur, { vol = 0.25, from = 800, to = 4000, q = 1, type = 'bandpass' } = {}) {
  const c = ac(), len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(); s.buffer = buf;
  const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, t0); f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const g = c.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t0); s.stop(t0 + dur);
}

const N = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI → Hz

const SOUNDS = {
  tick(t) { tone(1800, t, 0.03, { type: 'square', vol: 0.06 }); },
  tock(t) { tone(1200, t, 0.03, { type: 'square', vol: 0.06 }); },
  urgent(t) { tone(N(84), t, 0.08, { type: 'square', vol: 0.12 }); tone(N(84), t + 0.12, 0.08, { type: 'square', vol: 0.12 }); },
  correct(t) { [72, 76, 79, 84].forEach((n, i) => tone(N(n), t + i * 0.07, 0.25, { type: 'triangle', vol: 0.28 })); tone(N(96), t + 0.28, 0.4, { type: 'sine', vol: 0.12 }); },
  wrong(t) { tone(160, t, 0.45, { type: 'sawtooth', vol: 0.22, slide: 0.6 }); tone(110, t + 0.02, 0.45, { type: 'square', vol: 0.12, slide: 0.6 }); },
  buzz(t) { tone(N(57), t, 0.5, { type: 'square', vol: 0.25 }); tone(N(64), t, 0.5, { type: 'square', vol: 0.18 }); noise(t, 0.12, { vol: 0.2, from: 3000, to: 800 }); },
  reveal(t) { [67, 71, 74, 79, 83, 86].forEach((n, i) => tone(N(n), t + i * 0.045, 0.3, { type: 'sine', vol: 0.18 })); },
  coin(t) { tone(N(88), t, 0.08, { type: 'square', vol: 0.1 }); tone(N(95), t + 0.07, 0.25, { type: 'square', vol: 0.1 }); },
  whoosh(t) { noise(t, 0.45, { vol: 0.28, from: 400, to: 6000, q: 0.7 }); },
  pop(t) { tone(N(79), t, 0.09, { type: 'sine', vol: 0.25, slide: 1.6 }); },
  lock(t) { tone(220, t, 0.12, { type: 'square', vol: 0.18, slide: 0.5 }); noise(t, 0.06, { vol: 0.2, from: 2000, to: 500 }); },
  scratch(t) { noise(t, 0.35, { vol: 0.25, from: 2500, to: 900, q: 2 }); tone(N(76), t + 0.3, 0.15, { type: 'triangle', vol: 0.15 }); },
  start(t) { [60, 64, 67, 72].forEach((n, i) => tone(N(n), t + i * 0.09, 0.3, { type: 'sawtooth', vol: 0.12 })); tone(N(84), t + 0.4, 0.6, { type: 'triangle', vol: 0.2 }); },
  timeup(t) { tone(N(72), t, 0.18, { type: 'square', vol: 0.18 }); tone(N(67), t + 0.2, 0.18, { type: 'square', vol: 0.18 }); tone(N(60), t + 0.4, 0.5, { type: 'square', vol: 0.18 }); },
  join(t) { tone(N(81), t, 0.1, { type: 'sine', vol: 0.2 }); tone(N(88), t + 0.08, 0.18, { type: 'sine', vol: 0.2 }); },
  drum(t) { for (let i = 0; i < 18; i++) noise(t + i * 0.06, 0.05, { vol: 0.12 + i * 0.012, from: 200, to: 120, type: 'lowpass' }); },
  fanfare(t) {
    const seq = [[67, 0], [72, 0.15], [76, 0.3], [79, 0.45], [76, 0.65], [79, 0.8], [84, 1.0]];
    seq.forEach(([n, d]) => { tone(N(n), t + d, 0.35, { type: 'sawtooth', vol: 0.12 }); tone(N(n - 12), t + d, 0.35, { type: 'triangle', vol: 0.12 }); });
    [72, 76, 79, 84].forEach(n => tone(N(n), t + 1.0, 1.2, { type: 'triangle', vol: 0.1 }));
  },
  segment(t) { noise(t, 0.6, { vol: 0.2, from: 300, to: 5000, q: 0.5 }); [55, 62, 67, 74].forEach((n, i) => tone(N(n), t + 0.25 + i * 0.06, 0.5, { type: 'sawtooth', vol: 0.09 })); },
};

export function play(name) {
  if (muted || !SOUNDS[name]) return;
  try { const c = ac(); SOUNDS[name](c.currentTime + 0.01); } catch (e) {}
}
