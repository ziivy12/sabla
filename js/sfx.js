// مؤثرات «سبلة» — ملفات صوتية حقيقية من مكتبة Epidemic Sound (assets/sfx)
let ctx = null, master = null, muted = localStorage.getItem('sabla-mute') === '1';
const buffers = {}, loading = {};
const BASE = new URL('../assets/sfx/', import.meta.url).href;
const FILES = ['correct', 'wrong', 'buzz', 'tick', 'urgent', 'timeup', 'reveal', 'whoosh', 'coin', 'pop', 'lock', 'scratch', 'drum', 'fanfare', 'applause', 'start', 'join', 'segment', 'points'];
// اسم الحدث → [ملف، مستوى الصوت، سرعة التشغيل]
const MAP = {
  tick: [['tick', 0.55, 1]], tock: [['tick', 0.5, 0.86]], urgent: [['urgent', 0.9, 1]],
  correct: [['correct', 1, 1]], wrong: [['wrong', 0.9, 1]], buzz: [['buzz', 1, 1]],
  reveal: [['reveal', 0.8, 1]], coin: [['coin', 0.8, 1]], whoosh: [['whoosh', 0.7, 1]], pop: [['pop', 0.9, 1]],
  lock: [['lock', 0.9, 1]], scratch: [['scratch', 0.9, 1]], start: [['start', 0.9, 1]], timeup: [['timeup', 1, 1]],
  join: [['join', 0.8, 1]], drum: [['drum', 0.9, 1]], segment: [['segment', 0.9, 1], ['whoosh', 0.5, 1]],
  fanfare: [['fanfare', 0.95, 1], ['applause', 0.6, 1]], points: [['points', 0.8, 1]],
};

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    ctx = new C(); master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    FILES.forEach(load);
  }
  return ctx;
}
const tries = {};
function load(name) {
  if (buffers[name] || loading[name]) return;
  loading[name] = fetch(BASE + name + '.mp3', { cache: 'force-cache' }).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then((ab) => new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej)))
    .then((b) => { buffers[name] = b; })
    .catch(() => { delete loading[name]; tries[name] = (tries[name] || 0) + 1; if (tries[name] < 6) setTimeout(() => load(name), 800 * tries[name]); });
}
export function unlock() {
  try {
    const c = ac(); if (!c) return;
    if (c.state !== 'running') c.resume();
    // iOS: تشغيل صوت صامت قصير داخل الضغطة نفسها يفك القفل
    const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0);
  } catch (e) {}
}
export function isLocked() { const c = ac(); return !c || c.state !== 'running'; }
export function isMuted() { return muted; }
export function toggleMute() { muted = !muted; localStorage.setItem('sabla-mute', muted ? '1' : '0'); return muted; }

export function play(name) {
  if (window.__sfxlog) window.__sfxlog.push(name);
  if (muted) return;
  const c = ac(); if (!c || c.state !== 'running') return;
  for (const [f, vol, rate] of MAP[name] || []) {
    const b = buffers[f]; if (!b) { load(f); continue; }
    const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
    const g = c.createGain(); g.gain.value = vol; s.connect(g); g.connect(master); s.start();
  }
}
// تحميل مبكر
try { ac(); } catch (e) {}
export function stats() { return { state: ctx && ctx.state, loaded: Object.keys(buffers).sort(), muted }; }
window.__sablaSfx = { stats, isLocked, unlock };
