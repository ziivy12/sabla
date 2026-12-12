// لوحة المقدم للجوال — أزرار كبيرة تحت، شاشة مصغّرة، والجواب واضح
import * as G from './game.js';
import { connect } from './net.js';
import { morph, bindEvents, clock } from './ui.js';
import * as S from './sfx.js';

const qs = new URLSearchParams(location.search);
const code = (qs.get('r') || '').toUpperCase(), key = qs.get('k') || '';
const $app = document.getElementById('app');
let state = null, connected = false, toolsOpen = false;
let showTv = localStorage.getItem('sabla-host-tv') !== '0';
let hideAns = localStorage.getItem('sabla-host-hide') === '1';
document.body.classList.toggle('hideans', hideAns);

const net = connect(code, {
  status(st) { connected = st === 'SUBSCRIBED'; if (connected) net.send('sync', {}); document.getElementById('conn').className = 'conn ' + (connected ? 'on' : 'off'); },
  state(s) { const first = !state; state = s; clock.off = Date.now() - s.now; render(); if (first) fit(); },
});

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
  if (state.hostKey !== key) { morph($app, '<div class="pbody"><div class="bigmsg">الرابط قديم<small>صوّر كود التحكم من جديد من الشاشة</small></div></div>'); return; }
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
bindEvents($app, { cmd: (c, a) => { if (navigator.vibrate) navigator.vibrate(25); net.send('cmd', { k: key, c, a }); } });
setInterval(() => { if (connected && !state) net.send('sync', {}); }, 2000);
