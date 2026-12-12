// لوحة المقدم للجوال — أزرار كبيرة تحت، شاشة مصغّرة، والجواب واضح
import * as G from './game.js?v=10';
import { connect } from './net.js?v=10';
import { morph, bindEvents, clock } from './ui.js?v=10';
import * as S from './sfx.js?v=10';

const qs = new URLSearchParams(location.search);
const code = (qs.get('r') || '').toUpperCase(), key = qs.get('k') || '';
const $app = document.getElementById('app');
const NEED_LOGIN = !/^[A-Z]{4}$/.test(code) || !key;
if (NEED_LOGIN) {
  $app.innerHTML = `<div class="pbody"><div class="logo sm"><span class="l1">سَبْلة</span><small>لوحة المقدم</small></div>
    <form class="col gap" id="hf"><p class="lead">افتح «الشاشة» على التلفزيون أو اللابتوب، وبتلقى كود الغرفة ورمز المقدم تحت الـQR</p>
    <input name="r" class="codein" maxlength="4" placeholder="كود الغرفة" autocomplete="off" autocapitalize="characters" value="${code}">
    <input name="k" maxlength="8" inputmode="numeric" placeholder="رمز المقدم" autocomplete="off" style="text-align:center;font-size:1.6rem;letter-spacing:.3em">
    <button class="btn pri big">ادخل كمقدم 🎛️</button></form></div>`;
  document.getElementById('hf').onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); const r = String(f.get('r')).toUpperCase().trim(), k = String(f.get('k')).trim(); if (/^[A-Z]{4}$/.test(r) && k) location.search = '?r=' + r + '&k=' + encodeURIComponent(k); };
}
let state = null, connected = false, toolsOpen = false;
let showTv = localStorage.getItem('sabla-host-tv') !== '0';
let hideAns = localStorage.getItem('sabla-host-hide') === '1';
document.body.classList.toggle('hideans', hideAns);

// آخر حالة محفوظة على الجوال → الصفحة تفتح على طول بدون «جاري الاتصال»
const HK = 'sabla-host-' + code;
let fresh = 0; // آخر مرة وصلت حالة من الشاشة
const net = NEED_LOGIN ? { send() {} } : connect(code, {
  status(st) { connected = st === 'SUBSCRIBED'; if (connected) net.send('sync', {}); document.getElementById('conn').className = 'conn ' + (connected ? 'on' : 'off'); },
  state(s) {
    const first = !fresh; fresh = Date.now(); clock.off = Date.now() - s.now;
    settle(s); state = s;
    try { localStorage.setItem(HK, JSON.stringify(s)); } catch (e) {}
    render(); if (first) fit();
  },
});
if (!NEED_LOGIN) {
  try { const c = JSON.parse(localStorage.getItem(HK)); if (c && c.code === code) { state = c; clock.off = 0; } } catch (e) {}
}
// أوامر الإعدادات تتطبق على الجوال فوراً (والشاشة تأكدها بعدين)
const INSTANT = new Set(['teamName', 'clockSec', 'toggleSeg', 'move', 'kick']);
// إعدادات ما تأكدت من الشاشة بعد (مثلاً الشاشة مسكّرة) — تنحفظ وتنرسل أول ما تفتح الشاشة
const PK = 'sabla-host-pending-' + code;
let pending = {};
try { pending = JSON.parse(localStorage.getItem(PK)) || {}; } catch (e) {}
const savePending = () => { try { localStorage.setItem(PK, JSON.stringify(pending)); } catch (e) {} };
const pkey = (c, a) => (c === 'teamName' ? 'teamName' + a.t : c === 'clockSec' ? 'clockSec' : null);
const done = (s, c, a) => (c === 'teamName' ? s.teams[a.t].name === (String(a.name || '').slice(0, 18) || s.teams[a.t].name) : c === 'clockSec' ? s.opts.clockSec === Math.max(15, Math.min(120, Number(a.v) || 40)) : true);
function settle(s) {
  let changed = false;
  for (const [k, m] of Object.entries(pending)) {
    if (s.phase !== 'lobby' || done(s, m.c, m.a)) { delete pending[k]; changed = true; continue; }
    G.hostCmd(s, m.c, m.a); // نعرضه مثل ما كتبه المقدم
    if (Date.now() - (m.t || 0) > 800) { m.t = Date.now(); net.send('cmd', { k: key, c: m.c, a: m.a }); changed = true; }
  }
  if (changed) savePending();
}

const ACT_SKIP = new Set(['toggleSeg', 'award', 'open', 'tile', 'kick', 'move', 'score']);
function arrange(html) {
  const t = document.createElement('template'); t.innerHTML = html;
  const acts = [...t.content.querySelectorAll('.btn.pri, .btn.ok, .btn.bad')].filter((b) => !ACT_SKIP.has(b.dataset.cmd) && !b.closest('.hsec.tools'));
  const bar = document.createElement('div'); bar.className = 'actionbar n' + Math.min(acts.length, 3);
  acts.forEach((b) => { b.classList.remove('big'); bar.appendChild(b); });
  t.content.querySelectorAll('.row').forEach((r) => { if (!r.children.length) r.remove(); });
  const tools = t.content.querySelector('.hsec.tools');
  if (tools) { const d = document.createElement('details'); d.className = 'toolsbox'; d.id = 'toolsbox'; if (toolsOpen) d.open = true; d.innerHTML = '<summary>⚙️ الوقت والنقاط والتخطي</summary>'; tools.replaceWith(d); d.appendChild(tools); }
  return t.innerHTML + (acts.length ? bar.outerHTML : '');
}

function render() {
  if (!state) return;
  clock.timer = state.timer;
  if (state.hostKey !== key) { morph($app, '<div class="pbody"><div class="bigmsg">رمز المقدم غلط<small>تأكد من الرمز اللي تحت الـQR على الشاشة</small></div><a class="btn pri big" href="host.html?r=' + code + '">جرّب مرة ثانية</a></div>'); return; }
  const g = state.seg, sc = (t) => (g ? g.score[t] : state.teams[t].wins);
  const seg = g ? G.SEGMENTS.find((x) => x.id === g.id) : null;
  const top = `<div class="hosttop">
      <div class="hs t0"><b>${sc(0)}</b><span>${G.esc(state.teams[0].name)}</span></div>
      <div class="hm">${state.timer ? '<span class="tmr" data-timer="1"></span>' : `<span class="hseg">${seg ? seg.icon + ' ' + G.esc(seg.name) : state.phase === 'lobby' ? 'التجهيز' : 'النهاية'}</span>`}
        <small>${g && g.stage !== 'intro' && g.stage !== 'result' ? G.esc(seg.step ? seg.step(state) : '') : 'الغرفة ' + state.code}</small></div>
      <div class="hs t1"><b>${sc(1)}</b><span>${G.esc(state.teams[1].name)}</span></div>
    </div>
    <div class="hbar"><button class="chipbtn ${showTv ? 'on' : ''}" data-ui="tv">📺 الشاشة</button><button class="chipbtn ${hideAns ? 'on' : ''}" data-ui="ans">${hideAns ? '🙈 الأجوبة مخفية' : '👁 الأجوبة ظاهرة'}</button></div>`;
  const mini = showTv ? `<div class="minitv"><div class="tv mtv">${G.tvView(state, location.href.replace(/host\.html.*$/, 'play.html?r=' + state.code))}</div></div>` : '';
  morph($app, top + mini + `<div class="hostmain">${arrange(G.hostView(state, null))}</div>`);
  fit();
}
function fit() { const m = $app.querySelector('.minitv'); if (m) m.style.setProperty('--k', (m.clientWidth / 1430).toFixed(4)); }
addEventListener('resize', fit);
$app.addEventListener('toggle', (e) => { if (e.target.id === 'toolsbox') toolsOpen = e.target.open; }, true);

$app.addEventListener('click', (e) => {
  const u = e.target.closest('[data-ui]'); if (!u) return;
  if (u.dataset.ui === 'tv') { showTv = !showTv; localStorage.setItem('sabla-host-tv', showTv ? '1' : '0'); }
  if (u.dataset.ui === 'ans') { hideAns = !hideAns; localStorage.setItem('sabla-host-hide', hideAns ? '1' : '0'); document.body.classList.toggle('hideans', hideAns); }
  render();
});
bindEvents($app, { cmd: (c, a) => {
  if (navigator.vibrate) navigator.vibrate(25);
  net.send('cmd', { k: key, c, a });
  if (c === 'resetAll') { pending = {}; savePending(); }
  const pk = pkey(c, a); if (pk) { pending[pk] = { c, a, t: Date.now() }; savePending(); }
  if (state && INSTANT.has(c)) { try { G.hostCmd(state, c, a); localStorage.setItem(HK, JSON.stringify(state)); render(); } catch (e) {} }
} });
// لو ما وصلت حالة جديدة نطلبها مرة ثانية بسرعة
setInterval(() => { if (connected && (!fresh || Date.now() - fresh > 6000)) net.send('sync', {}); }, 1000);
if (state) { render(); fit(); }
