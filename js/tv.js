// الشاشة الرئيسية — هي صاحبة الحالة (المرجع)، والجوالات ترسل لها
import * as G from './game.js';
import * as S from './sfx.js';
import { connect } from './net.js';
import { morph, bindEvents, clock, confetti, baseUrl } from './ui.js';

clock.tv = true;
const qs = new URLSearchParams(location.search);
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
let code = (qs.get('r') || '').toUpperCase();
if (!/^[A-Z]{4}$/.test(code)) {
  code = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
  history.replaceState(null, '', '?r=' + code);
}
const SK = 'sabla-tv-' + code;
let state;
window.__sabla = () => state;
try { state = JSON.parse(localStorage.getItem(SK)); } catch (e) {}
if (!state || state.code !== code) state = G.newState(code);

const joinUrl = baseUrl() + 'play.html?r=' + code;
const hostUrl = () => baseUrl() + 'host.html?r=' + code + '&k=' + state.hostKey;

const $stage = document.getElementById('tv');
const $dock = document.getElementById('dockbody');
const $conn = document.getElementById('conn');

let lastFx = state.fxn;
function render() {
  clock.timer = state.timer;
  morph($stage, G.tvView(state, joinUrl));
  morph($dock, G.hostView(state, hostUrl()));
  for (const f of state.fx) if (f.n > lastFx) { S.play(f.s); if (f.s === 'fanfare') confetti(); }
  lastFx = state.fxn;
  document.body.classList.toggle('inlobby', state.phase === 'lobby');
}

let sendT = null;
function broadcast() {
  if (sendT) return;
  sendT = setTimeout(() => { sendT = null; state.now = Date.now(); net.send('state', state); }, 25);
}
function commit() {
  try { localStorage.setItem(SK, JSON.stringify(state)); } catch (e) {}
  render(); broadcast();
}

const net = connect(code, {
  status(st) { $conn.className = 'conn ' + (st === 'SUBSCRIBED' ? 'on' : 'off'); $conn.title = st; if (st === 'SUBSCRIBED') broadcast(); },
  sync() { broadcast(); },
  input(m) { if (!m || !m.pid) return; G.playerInput(state, m.pid, m.c, m.a || {}); commit(); },
  cmd(m) { if (!m || m.k !== state.hostKey) return; G.hostCmd(state, m.c, m.a || {}); commit(); },
});

bindEvents(document.getElementById('dock'), { cmd: (c, a) => { G.hostCmd(state, c, a); commit(); } });
bindEvents($stage, { cmd: (c, a) => { G.hostCmd(state, c, a); commit(); } });

setInterval(() => { if (G.tick(state)) commit(); }, 100);
setInterval(broadcast, 2500);

// لوحة المقدم + اختصارات الكيبورد
const dock = document.getElementById('dock');
const toggleDock = (v) => { dock.classList.toggle('open', v ?? !dock.classList.contains('open')); };
document.getElementById('docktoggle').onclick = () => { S.unlock(); toggleDock(); };
document.getElementById('fs').onclick = () => { S.unlock(); document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); };
const $mute = document.getElementById('mute');
const paintMute = () => ($mute.textContent = S.isMuted() ? '🔇' : '🔊');
$mute.onclick = () => { S.toggleMute(); paintMute(); }; paintMute();

document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea, select')) return;
  if (e.target.closest('button')) e.target.closest('button').blur();
  S.unlock();
  const k = e.key.toLowerCase();
  if (k === 'h') return toggleDock();
  if (k === 'f') return document.getElementById('fs').click();
  if (k === 'm') return $mute.click();
  const want = e.key === ' ' ? ' ' : e.key === 'Enter' ? 'Enter' : k;
  const b = [...dock.querySelectorAll('[data-key]')].find((x) => x.dataset.key.toLowerCase() === want.toLowerCase());
  if (b) { e.preventDefault(); b.click(); }
});
document.addEventListener('pointerdown', () => S.unlock(), { once: true });

render();
