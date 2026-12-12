// جوال اللاعب
import * as G from './game.js?v=10';
import { connect } from './net.js?v=10';
import { morph, bindEvents, clock } from './ui.js?v=10';

const qs = new URLSearchParams(location.search);
const $app = document.getElementById('app');
let code = (qs.get('r') || '').toUpperCase();
let pid = qs.get('pid') || localStorage.getItem('sabla-pid');
if (!pid) { pid = Math.random().toString(36).slice(2, 10); localStorage.setItem('sabla-pid', pid); }
// gen يتغير مع «لعبة جديدة من الصفر» → اللاعب يرجع يختار فريقه
const JK = () => 'sabla-join-' + code + '-' + (state && state.gen ? state.gen + '-' : '') + pid;
let state = null, net = null, connected = false, lastJoin = 0;

function codeForm() {
  $app.innerHTML = `<div class="pbody"><div class="logo sm"><span class="l1">سَبْلة</span></div>
    <form class="col gap" id="cf"><label class="lead">اكتب كود الغرفة اللي على الشاشة</label>
    <input name="c" maxlength="4" class="codein" placeholder="ABCD" autocomplete="off" autocapitalize="characters"><button class="btn pri big">دخول</button></form></div>`;
  document.getElementById('cf').onsubmit = (e) => { e.preventDefault(); const c = new FormData(e.target).get('c').toUpperCase().trim(); if (/^[A-Z]{4}$/.test(c)) { location.search = '?r=' + c; } };
}

function joinForm() {
  const saved = JSON.parse(localStorage.getItem(JK()) || 'null') || {};
  const nm = saved.name || localStorage.getItem('sabla-name') || '';
  const teams = state ? state.teams : [{ name: 'الفريق الأول' }, { name: 'الفريق الثاني' }];
  const html = `<div class="pbody"><div class="logo sm"><span class="l1">سَبْلة</span><small>الغرفة ${code}</small></div>
    <form class="col gap" id="jf"><input name="name" maxlength="16" placeholder="اسمك" value="${G.esc(nm)}" autocomplete="off" required>
    <p class="lead">اختر فريقك</p>
    <div class="teampick"><button class="teambtn t0bg" name="team" value="0">${G.esc(teams[0].name)}</button><button class="teambtn t1bg" name="team" value="1">${G.esc(teams[1].name)}</button></div></form>
    ${connected ? '' : '<p class="note">جاري الاتصال…</p>'}</div>`;
  if ($app.dataset.mode !== 'join') { $app.innerHTML = html; $app.dataset.mode = 'join'; }
  paintTeams();
  const f = document.getElementById('jf');
  f.onsubmit = (e) => {
    e.preventDefault();
    const name = f.name.value.trim(); if (!name) { f.name.focus(); return; }
    const team = Number(e.submitter ? e.submitter.value : 0);
    localStorage.setItem('sabla-name', name);
    localStorage.setItem(JK(), JSON.stringify({ name, team }));
    send('join', { name, team });
    $app.innerHTML = '<div class="pbody"><div class="bigmsg">لحظة… ⏳</div></div>'; $app.dataset.mode = 'wait';
  };
}

// أسماء الفرق يكتبها المقدم — نحدّث أزرار الاختيار بدون ما نمسح اسم اللاعب
function paintTeams() {
  const bs = $app.querySelectorAll('.teambtn'); if (!bs.length) return;
  bs.forEach((b, t) => { b.disabled = !state; b.textContent = state ? state.teams[t].name : '…'; });
  const n = $app.querySelector('#jf .lead'); if (n) n.textContent = state ? 'اختر فريقك' : 'لحظة نجيب أسماء الفرق…';
}

function send(c, a) { if (net) net.send('input', { pid, c, a }); }

function render() {
  if (!state) { if ($app.dataset.mode !== 'join') joinForm(); return; }
  clock.timer = state.timer;
  const me = state.players[pid];
  if (!me) {
    const saved = JSON.parse(localStorage.getItem(JK()) || 'null');
    if (saved && Date.now() - lastJoin > 2500) { lastJoin = Date.now(); send('join', saved); }
    if (!saved) { joinForm(); paintTeams(); return; }
    if ($app.dataset.mode !== 'wait') { $app.innerHTML = '<div class="pbody"><div class="bigmsg">لحظة… ⏳</div></div>'; $app.dataset.mode = 'wait'; }
    return;
  }
  if ($app.dataset.mode !== 'game') { $app.innerHTML = ''; $app.dataset.mode = 'game'; }
  morph($app, G.phoneView(state, pid));
  document.body.className = 'phonepage team' + me.team;
}

if (!/^[A-Z]{4}$/.test(code)) codeForm();
else {
  joinForm();
  net = connect(code, {
    status(st) { connected = st === 'SUBSCRIBED'; if (connected) net.send('sync', {}); document.getElementById('conn').className = 'conn ' + (connected ? 'on' : 'off'); },
    state(s) { state = s; clock.off = Date.now() - s.now; render(); },
  });
  bindEvents($app, { input: (c, a) => send(c, a) });
  // لو ما وصلت حالة، اطلبها كل شوي
  setInterval(() => { if (connected && !state) net.send('sync', {}); }, 2000);
}
