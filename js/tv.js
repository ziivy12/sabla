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
  if (window.sablaAfterRender) window.sablaAfterRender();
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
const toggleDock = (v) => { dock.classList.toggle('open', v === undefined ? !dock.classList.contains('open') : v); };
document.getElementById('docktoggle').onclick = () => { S.unlock(); toggleDock(); };
document.getElementById('fs').onclick = () => { S.unlock(); document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); };
const $mute = document.getElementById('mute');
const paintMute = () => ($mute.textContent = S.isMuted() ? '🔇' : '🔊');
$mute.onclick = () => { S.toggleMute(); paintMute(); }; paintMute();

// تطبيق التلفاز (Android TV): ريموت بالأسهم + OK + رجوع
const IN_APP = /SablaTV/.test(navigator.userAgent);
if (IN_APP) document.body.classList.add('inapp');
// طبقة تفعيل الصوت (المتصفح يمنع الصوت قبل أول ضغطة)
const $snd = document.createElement('div'); $snd.className = 'soundgate';
$snd.innerHTML = '<div><span>🔊</span><b>اضغط لتشغيل الصوت</b><small>' + (IN_APP ? 'زر OK في الريموت' : 'المس الشاشة أو اضغط أي زر') + '</small></div>';
document.body.appendChild($snd);
// أي ضغطة (لمس، ماوس، ريموت) تفعّل الصوت وتشيل الطبقة — في الجوال iOS يحتاج touchend/click
const gate = () => { S.unlock(); $snd.remove(); };
setTimeout(() => { if (!S.isLocked()) $snd.remove(); else if ($snd.isConnected) $snd.classList.add('show'); }, 900);
['click', 'touchend', 'pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, gate, true));
const focusables = () => [...document.querySelectorAll(dock.classList.contains('open') ? '#dock button, #dock input, .tvctl button' : '.tvctl button')].filter((x) => x.offsetParent && !x.disabled);
function focusMain() {
  if (!dock.classList.contains('open')) return;
  const a = document.activeElement;
  if (a && a !== document.body && dock.contains(a)) return;
  const b = dock.querySelector('.btn.pri') || dock.querySelector('.btn.ok') || dock.querySelector('button.btn'); if (b) { b.focus(); b.scrollIntoView({ block: 'nearest' }); }
}
function spatial(dir) {
  const els = focusables(); if (!els.length) return;
  const cur = document.activeElement;
  if (!els.includes(cur)) { els[0].focus(); return; }
  const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let best = null, bd = Infinity;
  for (const el of els) {
    if (el === cur) continue;
    const q = el.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2, dx = x - cx, dy = y - cy;
    const ok = dir === 'ArrowLeft' ? dx < -4 : dir === 'ArrowRight' ? dx > 4 : dir === 'ArrowUp' ? dy < -4 : dy > 4;
    if (!ok) continue;
    const main = dir === 'ArrowLeft' || dir === 'ArrowRight' ? Math.abs(dx) : Math.abs(dy), side = dir === 'ArrowLeft' || dir === 'ArrowRight' ? Math.abs(dy) : Math.abs(dx);
    const d = main + side * 2.5; if (d < bd) { bd = d; best = el; }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); }
}
window.sablaBack = () => { S.unlock(); toggleDock(); if (dock.classList.contains('open')) { document.activeElement && document.activeElement.blur(); focusMain(); } else if (document.activeElement) document.activeElement.blur(); };
window.sablaAfterRender = () => { if (IN_APP) focusMain(); };
// بعد نقرة الماوس نشيل التركيز عشان اختصارات الكيبورد ما تتلخبط
dock.addEventListener('pointerup', () => setTimeout(() => { const a = document.activeElement; if (a && a.tagName === 'BUTTON') a.blur(); }, 0));

document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea, select')) { if (e.key === 'Escape' || (IN_APP && /^Arrow(Up|Down)$/.test(e.key))) { e.target.blur(); if (IN_APP) spatial(e.key); } return; }
  const fb = e.target.closest && e.target.closest('button');
  if (fb && (e.key === 'Enter' || e.key === ' ')) return; // زر مركّز عليه: نخلي الضغط الطبيعي
  if (/^Arrow/.test(e.key)) { e.preventDefault(); spatial(e.key); return; }
  if (e.key === 'Escape' || e.key === 'GoBack' || e.key === 'BrowserBack') { e.preventDefault(); window.sablaBack(); return; }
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
