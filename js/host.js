// لوحة المقدم من الجوال (ريموت)
import * as G from './game.js';
import { connect } from './net.js';
import { morph, bindEvents, clock } from './ui.js';

const qs = new URLSearchParams(location.search);
const code = (qs.get('r') || '').toUpperCase(), key = qs.get('k') || '';
const $app = document.getElementById('app');
let state = null, connected = false;

const net = connect(code, {
  status(st) { connected = st === 'SUBSCRIBED'; if (connected) net.send('sync', {}); document.getElementById('conn').className = 'conn ' + (connected ? 'on' : 'off'); },
  state(s) { state = s; clock.off = Date.now() - s.now; render(); },
});
function render() {
  if (!state) return;
  clock.timer = state.timer;
  const g = state.seg;
  const top = `<div class="hosttop"><span class="t0">${G.esc(state.teams[0].name)} <b>${g ? g.score[0] : state.teams[0].wins}</b></span>
    <span class="tmr" data-timer="1"></span><span class="t1"><b>${g ? g.score[1] : state.teams[1].wins}</b> ${G.esc(state.teams[1].name)}</span></div>`;
  if (state.hostKey !== key) { morph($app, '<div class="pbody"><div class="bigmsg">الرابط قديم<small>صوّر كود التحكم من جديد من الشاشة</small></div></div>'); return; }
  morph($app, top + `<div class="dockbody">${G.hostView(state, null)}</div>`);
}
bindEvents($app, { cmd: (c, a) => net.send('cmd', { k: key, c, a }) });
setInterval(() => { if (connected && !state) net.send('sync', {}); }, 2000);
