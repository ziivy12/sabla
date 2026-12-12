// محرك «سبلة»: الحالة + الفقرات + الواجهات (الشاشة، المقدم، الجوال)
import * as B from './banks.js?v=10';

// ───────────────── أدوات ─────────────────
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hash = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };
const rnd2 = () => (Math.random() < 0.5 ? 0 : 1);
export const twemoji = (ch) => 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/' + [...ch].map((c) => c.codePointAt(0).toString(16)).filter((h) => h !== 'fe0f').join('-') + '.svg';
export function normalize(t) {
  return String(t || '').trim().toLowerCase()
    .replace(/[ً-ْـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/^ال/, '').replace(/\s+ال/g, ' ').replace(/[^\p{L}\p{N}]+/gu, '');
}

function deal(name, list, n) {
  const K = 'sabla-used-' + name;
  let used = []; try { used = JSON.parse(localStorage.getItem(K) || '[]'); } catch (e) {}
  const key = (x) => hash(JSON.stringify(x));
  let fresh = list.filter((x) => !used.includes(key(x)));
  if (fresh.length < n) { fresh = list.slice(); used = []; }
  const out = shuffle(fresh).slice(0, n);
  try { localStorage.setItem(K, JSON.stringify(used.concat(out.map(key)))); } catch (e) {}
  return out;
}

export const TEAM_COLORS = ['#ff4f64', '#21d4a0'];

// ───────────────── الحالة ─────────────────
export function newState(code) {
  return {
    v: 1, code, hostKey: String(1000 + Math.floor(Math.random() * 9000)), phase: 'lobby', now: Date.now(),
    teams: [{ name: 'الصقور', wins: 0 }, { name: 'المها', wins: 0 }],
    players: {}, order: SEGS.map((x) => x.id), segi: -1, seg: null, timer: null, fx: [], fxn: 0,
    opts: { clockSec: 40 },
  };
}
const now = () => Date.now();
function fx(s, name) { s.fxn++; s.fx.push({ n: s.fxn, s: name }); if (s.fx.length > 8) s.fx.shift(); }
export function teamP(s, t) { return Object.entries(s.players).filter(([, p]) => p.team === t).sort((a, b) => a[1].t - b[1].t).map(([id]) => id); }
function role(s, t, k) { const l = teamP(s, t); return l.length ? l[((k % l.length) + l.length) % l.length] : 'team:' + t; }
const pname = (s, pid) => (pid && s.players[pid] ? s.players[pid].name : pid && pid.startsWith('team:') ? 'فريق ' + s.teams[+pid[5]].name : '—');
const names = (s, t, except) => teamP(s, t).filter((p) => p !== except).map((p) => pname(s, p)).join(' و ') || 'فريق ' + s.teams[t].name;
const tname = (s, t) => s.teams[t].name;

// مؤقت عام
function tStart(s, sec, tag) { s.timer = { end: now() + sec * 1000, dur: sec * 1000, left: null, tag }; }
function tStop(s) { s.timer = null; }
function tLeft(s) { const T = s.timer; if (!T) return 0; return T.left != null ? T.left : Math.max(0, T.end - now()); }
function tPause(s) { const T = s.timer; if (T && T.left == null) T.left = Math.max(0, T.end - now()); }
function tResume(s) { const T = s.timer; if (T && T.left != null) { T.end = now() + T.left; T.left = null; } }
function tAdd(s, sec) { const T = s.timer; if (!T) return; if (T.left != null) T.left += sec * 1000; else T.end += sec * 1000; T.dur += sec * 1000; }

// ───────────────── الفقرات ─────────────────
const SEGS = [];
const SEG = (def) => SEGS.push(def);
const segDef = (id) => SEGS.find((x) => x.id === id);
export const SEGMENTS = SEGS;

// ── 1) تحدي الساعة ──
SEG({
  id: 'clock', name: 'تحدي الساعة', icon: '⏱️',
  rules: ['لاعب ضد لاعب، ولكل واحد ساعته الخاصة', 'تطلع صورة: سمّها بسرعة وتنتقل الساعة لخصمك', 'تقدر تقول «باس» بس تتجمّد 3 ثواني وساعتك تمشي', 'اللي يخلص وقته أول يخسر الجولة — أفضل من 3'],
  init(s) { return { d: 0, duels: shuffle(B.CLOCK).slice(0, 3).map((c) => ({ cat: c.cat, items: shuffle(c.items), i: 0 })), first: rnd2(), clock: null, flash: null }; },
  begin(s) { this.setup(s); },
  setup(s) {
    const g = s.seg, du = g.duels[g.d];
    du.p = [role(s, 0, g.d), role(s, 1, g.d)]; du.starter = (g.first + g.d) % 2; du.winner = null;
    g.clock = null; g.flash = null; g.hold = null; g.freeze = null; g.cpaused = false; g.stage = 'ready';
  },
  step(s) { return `الجولة ${s.seg.d + 1} من 3`; },
  who(s) { const g = s.seg, du = g.duels[g.d]; if (!du.p) return ''; if (g.stage === 'ready') return `${pname(s, du.p[0])} ضد ${pname(s, du.p[1])}`; if (g.stage === 'duelEnd') return `${pname(s, du.p[du.winner])} فاز بالجولة`; return g.clock ? `دور ${pname(s, du.p[g.hold ? g.hold.next : g.clock.active])}` : ''; },
  bank(g) { const c = g.clock; if (c && c.since) { c.left[c.active] = Math.max(0, c.left[c.active] - (now() - c.since)); c.since = now(); } },
  cmd(s, c) {
    const g = s.seg, du = g.duels[g.d];
    if (c === 'go' && g.stage === 'ready') { const T = s.opts.clockSec * 1000; g.clock = { left: [T, T], active: du.starter, since: now() }; g.stage = 'play'; fx(s, 'start'); }
    else if (g.stage === 'play' && (c === 'ok' || c === 'pass')) {
      if ((g.freeze && now() < g.freeze) || g.hold || g.cpaused) return;
      const it = du.items[du.i % du.items.length];
      if (c === 'ok') { this.bank(g); g.clock.since = null; g.hold = { until: now() + 1100, next: 1 - g.clock.active }; g.flash = { a: it.a, n: s.fxn + 1, ok: 1 }; fx(s, 'correct'); }
      else { du.i++; g.flash = { a: it.a, n: s.fxn + 1, ok: 0 }; g.freeze = now() + 3000; fx(s, 'wrong'); }
    }
    else if (c === 'cpause' && g.clock && (g.clock.since || g.hold) && !g.cpaused) { this.bank(g); g.clock.since = null; g.cpaused = true; }
    else if (c === 'cresume' && g.cpaused && g.stage === 'play') { g.cpaused = false; if (!g.hold) g.clock.since = now(); }
    else if (c === 'next' && g.stage === 'duelEnd') {
      g.d++;
      if (g.d >= 3 || Math.max(...g.score) >= 2) return 'done';
      this.setup(s);
    }
  },
  tick(s) {
    const g = s.seg, c = g.clock;
    let ch = false;
    if (g.freeze && now() >= g.freeze) { g.freeze = null; ch = true; }
    if (g.hold && now() >= g.hold.until && g.stage === 'play') { const du = g.duels[g.d]; du.i++; c.active = g.hold.next; c.since = g.cpaused ? null : now(); g.hold = null; fx(s, 'whoosh'); ch = true; }
    if (g.stage !== 'play' || !c || !c.since) return ch;
    if (now() - c.since >= c.left[c.active]) {
      c.left[c.active] = 0; c.since = null;
      const du = g.duels[g.d]; du.winner = 1 - c.active; g.score[du.winner]++; g.stage = 'duelEnd'; g.freeze = null; fx(s, 'timeup'); ch = true;
    }
    return ch;
  },
  tv(s) {
    const g = s.seg, du = g.duels[g.d];
    if (g.stage === 'ready') return `<div class="center col gap enter" key="ck${g.d}">
      <div class="kicker">${esc(du.cat)}</div>
      <div class="vs"><div class="vsname t0">${esc(pname(s, du.p[0]))}<small>${esc(tname(s, 0))}</small></div><div class="vsx">ضد</div><div class="vsname t1">${esc(pname(s, du.p[1]))}<small>${esc(tname(s, 1))}</small></div></div>
      <div class="pill big t${du.starter}bg">${esc(pname(s, du.p[du.starter]))} يبدأ</div></div>`;
    const c = g.clock, it = du.items[du.i % du.items.length];
    const side = (t) => {
      const act = c.active === t && g.stage === 'play';
      const attr = act && c.since ? `data-end="${c.since + c.left[t]}"` : `data-left="${c.left[t]}"`;
      const bar = act && c.since ? `data-end="${c.since + c.left[t]}" data-dur="${s.opts.clockSec * 1000}"` : `data-left="${c.left[t]}" data-dur="${s.opts.clockSec * 1000}"`;
      const lost = du.winner != null && du.winner !== t;
      return `<div class="clockcard t${t} ${act ? 'active' : ''} ${lost ? 'lost' : ''}">
        ${act ? '<div class="turn">دوره</div>' : ''}
        <div class="who">${esc(pname(s, du.p[t]))}</div><div class="sub">${esc(tname(s, t))}</div>
        <div class="digits tmr sec" ${attr}></div><div class="meter"><i class="bar" ${bar}></i></div></div>`;
    };
    const isFlag = /flagcdn/.test(it.img || ''), isLogo = /تطبيقات|شعارات/.test(du.cat);
    const img = it.emoji ? `<img src="${twemoji(it.emoji)}" alt="">` : `<img src="${it.img}" alt="" decoding="async" class="${isFlag ? 'flag' : isLogo ? 'logo' : 'photo'}">`;
    const pre = [1, 2, 3].map((k) => du.items[(du.i + k) % du.items.length]).filter((x) => x.img).map((x) => `<img src="${x.img}" alt="" class="preload">`).join('');
    return `<div class="clockrow">
      ${side(0)}
      <div class="picframe ${g.stage === 'duelEnd' ? 'dim' : ''}">${pre}${g.freeze ? `<div class="freeze" key="fz${du.i}">❄️<b>مجمّد</b><span class="tmr nob" data-end="${g.freeze}"></span></div>` : `<div class="pic ${!isFlag && !isLogo && !it.emoji ? 'full' : ''}" key="p${du.i}">${img}</div>`}
        ${g.hold ? `<div class="okmark" key="ok${g.flash.n}">✓</div>` : ''}${g.flash && (g.hold || g.freeze) ? `<div class="flashname ${g.flash.ok ? 'ok' : 'pass'}" key="f${g.flash.n}">${esc(g.flash.a)}</div>` : ''}</div>
      ${side(1)}</div>
      ${g.stage === 'duelEnd' ? `<div class="banner t${du.winner}bg enter" key="w${g.d}">${esc(pname(s, du.p[du.winner]))} فاز بالجولة لفريق ${esc(tname(s, du.winner))}</div>` : `<div class="hint">${esc(du.cat)}</div>`}`;
  },
  host(s) {
    const g = s.seg, du = g.duels[g.d];
    if (g.stage === 'ready') return `<p>${esc(du.cat)} — ${esc(pname(s, du.p[0]))} ضد ${esc(pname(s, du.p[1]))}</p>${btn('go', 'ابدأ الساعة ▶', 'pri', 'Enter')}`;
    if (g.stage === 'play') {
      const it = du.items[du.i % du.items.length];
      return `<div class="ans">الصورة: <b>${esc(it.a)}</b></div><div class="row">${btn('ok', '✅ صح', 'ok', ' ')}${btn('pass', '⏭ باس', '', 'p')}
      ${g.cpaused ? btn('cresume', '▶ كمّل', '', '') : btn('cpause', '⏸ إيقاف', '', '')}</div><p class="note kbonly">مسافة = صح · P = باس</p>`;
    }
    return btn('next', 'التالي ⟵', 'pri', 'Enter');
  },
  phone(s, pid) {
    const g = s.seg, du = g.duels[g.d];
    if (!du.p || !du.p.includes(pid)) return null;
    const t = du.p.indexOf(pid);
    if (g.stage === 'ready') return `<div class="bigmsg">جاهز؟<small>أنت في التحدي ضد ${esc(pname(s, du.p[1 - t]))}</small></div>`;
    if (g.stage === 'play') return g.clock.active === t ? `<div class="bigmsg pulse">دورك! 🔥<small>سمّ الصورة بسرعة</small></div>` : `<div class="bigmsg">دور خصمك<small>استعد…</small></div>`;
    return null;
  },
});

// ── 2) التذكرة ──
SEG({
  id: 'ticket', name: 'التذكرة', icon: '🎫',
  rules: ['كل فريق له 3 تذاكر بالدور', 'تبدون بـ70 نقطة، وكل كشطة تفتح تلميح وتخصم 10', 'عندكم 3 محاولات ودقيقة ونص', 'الجواب الغلط ما يخصم نقاط، بس يضيّع محاولة'],
  init(s) { return { q: 0, list: deal('ticket', B.TICKET, 6), first: rnd2(), wrongN: 0 }; },
  begin(s) { this.setup(s); },
  setup(s) { const g = s.seg; g.team = (g.first + g.q) % 2; g.pts = 70; g.opened = [0, 0, 0, 0, 0, 0]; g.tries = 3; g.res = null; g.stage = 'turn'; },
  step(s) { const g = s.seg; return `تذكرة ${Math.floor(g.q / 2) + 1} من 3`; },
  who(s) { const g = s.seg; if (g.stage === 'reveal') return g.res === 'win' ? `${s.teams[g.team].name} جابوها +${g.pts}` : `${s.teams[g.team].name} ما جابوها`; return `دور ${s.teams[g.team].name}: ${names(s, g.team)}`; },
  open(s, i) { const g = s.seg; if (g.stage !== 'play' || g.opened[i]) return; g.opened[i] = 1; g.pts = Math.max(10, g.pts - 10); fx(s, 'scratch'); },
  cmd(s, c, a) {
    const g = s.seg;
    if (c === 'go' && g.stage === 'turn') { g.stage = 'play'; tStart(s, 90, 'ticket'); fx(s, 'start'); }
    else if (c === 'open') this.open(s, a.i);
    else if (c === 'ok' && g.stage === 'play') { g.score[g.team] += g.pts; g.res = 'win'; g.stage = 'reveal'; tStop(s); fx(s, 'correct'); }
    else if (c === 'bad' && g.stage === 'play') { g.tries--; g.wrongN++; fx(s, 'wrong'); if (g.tries <= 0) { g.res = 'lose'; g.stage = 'reveal'; tStop(s); } }
    else if (c === 'next' && g.stage === 'reveal') { g.q++; if (g.q >= 6) return 'done'; this.setup(s); }
  },
  input(s, pid, c, a) { if (c === 'open' && s.players[pid].team === s.seg.team) this.open(s, a.i); },
  timeout(s) { const g = s.seg; if (g.stage === 'play') { g.res = 'lose'; g.stage = 'reveal'; fx(s, 'timeup'); } },
  tv(s) {
    const g = s.seg, it = g.list[g.q], t = g.team;
    if (g.stage === 'turn') return `<div class="center col gap enter" key="tk${g.q}">
      <div class="ticketicon">🎫</div><div class="mega t${t}">دور ${esc(tname(s, t))}</div>
      <div class="sub2">تبدون بـ<b class="gold">70</b> وكل كشطة تخصم <b class="red">10</b></div></div>`;
    const cells = it.h.map((h, i) => g.opened[i] || g.stage === 'reveal'
      ? `<div class="tcell open ${g.opened[i] ? '' : 'late'}" key="o${g.q}-${i}"><span class="n">${i + 1}</span><span>${esc(h)}</span></div>`
      : `<div class="tcell"><span class="n">${i + 1}</span><span class="minus">-10</span></div>`).join('');
    const sq = (n, of, cls) => Array.from({ length: of }, (_, i) => `<i class="${i < n ? cls : ''}"></i>`).join('');
    return `<div class="ticket t${t}">
      <div class="tk-head"><b>تذكرة ${esc(tname(s, t))}</b><span>سؤال ${Math.floor(g.q / 2) + 1} من 3</span></div>
      <div class="tk-body">
        <div class="tk-stub"><small>النقاط</small><div class="digits">${g.pts}</div><div class="sq">${sq(g.pts / 10, 7, 'on')}</div>
          <small>المحاولات</small><div class="sq big">${sq(g.tries, 3, 'on')}</div></div>
        <div class="tk-main"><div class="tk-cat">${esc(it.cat)}</div><div class="tgrid">${cells}</div></div>
      </div>
      ${g.wrongN && g.stage === 'play' ? `<div class="wrongflash" key="wr${g.wrongN}"><b>غلط</b><span>${g.tries === 1 ? 'باقي محاولة وحدة' : 'باقي محاولتين'}، وما انخصم شي</span></div>` : ''}
      ${g.stage === 'reveal' ? `<div class="stamp ${g.res}" key="rv${g.q}"><small>${g.res === 'win' ? `+${g.pts} نقطة` : 'راحت عليكم'}</small>${esc(it.a)}</div>` : ''}
    </div>${g.stage === 'play' ? timerBox() : ''}`;
  },
  host(s) {
    const g = s.seg, it = g.list[g.q];
    if (g.stage === 'turn') return `<p>دور <b>${esc(tname(s, g.team))}</b></p>${spoil(it.a)}${btn('go', 'ابدأ ▶', 'pri', 'Enter')}`;
    if (g.stage === 'play') return `${spoil(it.a)}<div class="row wrap">${it.h.map((h, i) => btn('open', `🎫 ${i + 1}`, g.opened[i] ? 'off' : '', String(i + 1), { i })).join('')}</div>
      <div class="row">${btn('ok', '✅ صح', 'ok', 'y')}${btn('bad', '❌ غلط', 'bad', 'n')}</div><p class="note kbonly">الأرقام 1-6 = كشط · Y صح · N غلط</p>`;
    return btn('next', 'التالي ⟵', 'pri', 'Enter');
  },
  phone(s, pid) {
    const g = s.seg; if (s.players[pid].team !== g.team) return null;
    if (g.stage !== 'play') return `<div class="bigmsg">دوركم في التذكرة 🎫<small>تبدون بـ70 نقطة</small></div>`;
    return `<p class="lead">اختاروا تلميح تكشطونه (−10)، وخمّنوا بصوت عالي</p><div class="grid3">${g.opened.map((o, i) => `<button class="tile ${o ? 'off' : ''}" data-in="open" data-a='{"i":${i}}' ${o ? 'disabled' : ''}>${i + 1}</button>`).join('')}</div>`;
  },
});

// ── 3) الشفرة ──
SEG({
  id: 'shifra', name: 'الشفرة', icon: '🔐',
  rules: ['لاعب من كل فريق يشوف نفس الكلمة على جواله', 'يلمّح لزميله بكلمة وحدة فقط، والفريقين بالتناوب', 'زميله يخمّن بصوت عالي — أول فريق يجيبها ياخذ النقطة', '5 كلمات، وكل تلميح الهوست يقدر يرفضه'],
  init(s) { return { w: 0, words: deal('shifra', B.SHIFRA, 5), first: rnd2(), err: {} }; },
  begin(s) { this.setup(s); },
  setup(s) { const g = s.seg; g.turn = (g.first + g.w) % 2; g.hints = [[], []]; g.passes = 0; g.cluer = [role(s, 0, g.w), role(s, 1, g.w)]; g.won = null; g.err = {}; g.stage = 'intro2'; },
  step(s) { return `الكلمة ${s.seg.w + 1} من 5`; },
  who(s) { const g = s.seg, t = g.turn; if (g.stage === 'clue') return `دور ${pname(s, g.cluer[t])} يلمّح`; if (g.stage === 'guess') return `دور ${names(s, t, g.cluer[t])} يخمّن`; if (g.stage === 'won') return `${s.teams[g.won].name} جابوها`; if (g.stage === 'none') return 'ولا أحد جابها'; return `الملمّحون: ${pname(s, g.cluer[0])} و ${pname(s, g.cluer[1])}`; },
  addHint(s, text) {
    const g = s.seg, w = g.words[g.w];
    const h = String(text || '').trim().split(/\s+/)[0] || '';
    if (!h) return 'اكتب تلميح';
    const nh = normalize(h), nw = normalize(w);
    if (nh.includes(nw) || nw.includes(nh) && nh.length >= 2) return 'التلميح قريب من الكلمة نفسها!';
    g.hints[g.turn].push({ h, ok: 1 }); g.stage = 'guess'; tStart(s, 30, 'guess'); fx(s, 'pop'); return null;
  },
  pass(s) { const g = s.seg; g.turn = 1 - g.turn; g.passes = (g.passes || 0) + 1; if (g.hints[0].length + g.hints[1].length >= 12 || g.passes >= 14) { g.stage = 'none'; tStop(s); fx(s, 'timeup'); return; } g.stage = 'clue'; tStart(s, 30, 'clue'); },
  cmd(s, c, a) {
    const g = s.seg;
    if (c === 'go' && g.stage === 'intro2') { g.stage = 'clue'; tStart(s, 30, 'clue'); fx(s, 'start'); }
    else if (c === 'hint' && g.stage === 'clue') this.addHint(s, a.text);
    else if (c === 'ok' && g.stage === 'guess') { g.won = g.turn; g.score[g.turn]++; g.stage = 'won'; tStop(s); fx(s, 'correct'); }
    else if (c === 'bad' && g.stage === 'guess') { fx(s, 'wrong'); this.pass(s); }
    else if (c === 'reject' && g.stage === 'guess') { const l = g.hints[g.turn]; if (l.length) l[l.length - 1].ok = 0; fx(s, 'wrong'); this.pass(s); }
    else if (c === 'next' && (g.stage === 'won' || g.stage === 'none')) { g.w++; if (g.w >= 5) return 'done'; this.setup(s); }
  },
  input(s, pid, c, a) {
    const g = s.seg;
    if (c === 'hint' && g.stage === 'clue' && g.cluer[g.turn] === pid) { const e = this.addHint(s, a.text); g.err[pid] = e || ''; }
  },
  timeout(s) { const g = s.seg; if (g.stage === 'clue' || g.stage === 'guess') { fx(s, 'timeup'); this.pass(s); } },
  tv(s) {
    const g = s.seg, w = g.words[g.w], t = g.turn;
    const prog = `<div class="dots">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < g.w ? 'done' : i === g.w ? 'cur' : ''}"></i>`).join('')}</div>`;
    if (g.stage === 'intro2') return `<div class="center col gap enter" key="sw${g.w}"><div class="strip">الكلمة ${g.w + 1}</div>
      <div class="sub2">يلمّحون: <b class="t0">${esc(pname(s, g.cluer[0]))}</b> و <b class="t1">${esc(pname(s, g.cluer[1]))}</b> — شوفوا جوالاتكم 📱</div>${prog}</div>`;
    const col = (tt) => `<div class="hintcol t${tt}"><h4>${esc(tname(s, tt))}</h4>${g.hints[tt].length ? g.hints[tt].map((x, i) => `<span class="chip t${tt} ${x.ok ? '' : 'rej'}" key="h${g.w}-${tt}-${i}">${esc(x.h)}</span>`).join('') : '<em>ما لمّحوا للحين</em>'}</div>`;
    let top = '';
    if (g.stage === 'clue') top = `<div class="actor"><b class="t${t}">${esc(pname(s, g.cluer[t]))}</b> يكتب تلميحه بالجوال…</div>`;
    if (g.stage === 'guess') { const l = g.hints[t]; top = `<div class="actor">تلميح ${esc(pname(s, g.cluer[t]))}: <span class="hintbig t${t}" key="hb${g.w}-${l.length}">${esc(l[l.length - 1].h)}</span><small>فريق ${esc(tname(s, t))} يخمّن</small></div>`; }
    if (g.stage === 'won' || g.stage === 'none') top = `<div class="center col"><div class="actor">${g.stage === 'won' ? `<b class="t${g.won}">${esc(tname(s, g.won))}</b> جابوها!` : 'ولا أحد جابها'}</div>
      <div class="letters" key="lt${g.w}">${[...w].map((ch, i) => `<span style="--i:${i}">${esc(ch)}</span>`).join('')}</div></div>`;
    return `<div class="shifra">${top}${(g.stage === 'clue' || g.stage === 'guess') ? timerBox() : ''}<div class="hintcols">${col(0)}${col(1)}</div>${prog}</div>`;
  },
  host(s) {
    const g = s.seg, w = g.words[g.w];
    let h = spoil(w);
    if (g.stage === 'intro2') return h + btn('go', 'ابدأ ▶', 'pri', 'Enter');
    if (g.stage === 'clue') return h + `<p>بانتظار تلميح <b>${esc(pname(s, g.cluer[g.turn]))}</b></p><form class="row" data-cmdform="hint"><input name="text" placeholder="أو اكتب التلميح هنا" autocomplete="off"><button class="btn">أرسل</button></form>`;
    if (g.stage === 'guess') return h + `<div class="row">${btn('ok', '✅ جابوها', 'ok', 'y')}${btn('bad', '❌ غلط', 'bad', 'n')}${btn('reject', '🚫 رفض التلميح', '', 'r')}</div>`;
    return btn('next', 'التالي ⟵', 'pri', 'Enter');
  },
  phone(s, pid) {
    const g = s.seg, w = g.words[g.w], me = g.cluer.indexOf(pid);
    if (me < 0) return `<div class="bigmsg">خمّن بصوت عالي 🗣️<small>زميلك يلمّح لك</small></div>`;
    if (g.stage === 'won' || g.stage === 'none') return `<div class="bigmsg">${esc(w)}</div>`;
    const mine = g.stage === 'clue' && g.turn === me;
    return `<div class="secret"><small>الكلمة السرية</small><b>${esc(w)}</b></div>
      ${mine ? `<form class="col gap" data-inform="hint"><input name="text" placeholder="تلميح بكلمة وحدة" maxlength="24" autocomplete="off" autofocus><button class="btn pri big">أرسل التلميح</button>${g.err[pid] ? `<p class="err">${esc(g.err[pid])}</p>` : ''}</form>`
        : `<p class="lead">${g.turn === me ? 'زميلك يخمّن…' : 'دور الفريق الثاني'}</p>`}`;
  },
});

// ── 4) الأوسكاري ──
SEG({
  id: 'oscar', name: 'الأوسكاري', icon: '🎭',
  rules: ['دورين لكل فريق، و5 كلمات بالدور', 'واحد يمثّل والكلمة تطلع له على جواله', 'ممنوع الكلام والأصوات — تمثيل فقط', 'دقيقة وحدة، وكل كلمة يجيبها زميلك بنقطة'],
  init(s) { return { k: 0, words: deal('oscar', B.OSCAR, 20), first: rnd2() }; },
  begin(s) { this.setup(s); },
  setup(s) { const g = s.seg; g.team = (g.first + g.k) % 2; g.actor = role(s, g.team, Math.floor(g.k / 2)); g.i = 0; g.res = []; g.stage = 'turn'; },
  step(s) { return `الدور ${s.seg.k + 1} من 4`; },
  who(s) { const g = s.seg; if (g.stage === 'turnEnd') return `${pname(s, g.actor)} و ${names(s, g.team, g.actor)}: ${g.res.filter(Boolean).length} من 5`; return `دور ${pname(s, g.actor)} يمثّل · ${names(s, g.team, g.actor)} يخمّن`; },
  cur(g) { return g.words[g.k * 5 + g.i]; },
  mark(s, ok) {
    const g = s.seg; if (g.stage !== 'play') return;
    g.res.push(ok ? 1 : 0); if (ok) g.score[g.team]++; g.i++; fx(s, ok ? 'correct' : 'whoosh');
    if (g.i >= 5) { g.stage = 'turnEnd'; tStop(s); }
  },
  cmd(s, c) {
    const g = s.seg;
    if (c === 'go' && g.stage === 'turn') { g.stage = 'play'; tStart(s, 60, 'oscar'); fx(s, 'start'); }
    else if (c === 'ok') this.mark(s, 1);
    else if (c === 'pass') this.mark(s, 0);
    else if (c === 'next' && g.stage === 'turnEnd') { g.k++; if (g.k >= 4) return 'done'; this.setup(s); }
  },
  input(s, pid, c) { if (c === 'pass' && pid === s.seg.actor) this.mark(s, 0); },
  timeout(s) { const g = s.seg; if (g.stage === 'play') { g.stage = 'turnEnd'; fx(s, 'timeup'); } },
  tv(s) {
    const g = s.seg, t = g.team, guessers = teamP(s, t).filter((p) => p !== g.actor).map((p) => pname(s, p)).join(' و ') || 'فريقه';
    if (g.stage === 'turn') return `<div class="center col gap enter" key="os${g.k}"><div class="mask">🎭</div>
      <div class="mega t${t}">${esc(pname(s, g.actor))} يمثّل</div><div class="sub2">${esc(guessers)} يخمّن · 5 كلمات · دقيقة</div></div>`;
    const slots = [0, 1, 2, 3, 4].map((i) => {
      const r = g.res[i]; const word = g.words[g.k * 5 + i];
      if (r === 1) return `<div class="slot ok" key="sl${g.k}-${i}">✓<small>${esc(word)}</small></div>`;
      if (r === 0) return `<div class="slot no" key="sl${g.k}-${i}">✗<small>${g.stage === 'turnEnd' ? esc(word) : ''}</small></div>`;
      if (i === g.i && g.stage === 'play') return `<div class="slot cur">?</div>`;
      return `<div class="slot ${g.stage === 'turnEnd' ? 'no' : ''}">${g.stage === 'turnEnd' ? `<small>${esc(word)}</small>` : ''}</div>`;
    }).join('');
    return `<div class="oscar"><div class="actor inline"><b class="t${t}">${esc(pname(s, g.actor))}</b> يمثّل · <span>${esc(guessers)} يخمّن</span> <span class="nospeak">🤐 ممنوع الكلام</span></div>
      ${g.stage === 'play' ? timerBox(true) : `<div class="banner t${t}bg enter" key="oe${g.k}">${g.res.filter(Boolean).length} من 5</div>`}
      <div class="slots">${slots}</div></div>`;
  },
  host(s) {
    const g = s.seg;
    if (g.stage === 'turn') return `<p><b>${esc(pname(s, g.actor))}</b> يمثّل لفريق ${esc(tname(s, g.team))}</p>${btn('go', 'ابدأ ▶', 'pri', 'Enter')}`;
    if (g.stage === 'play') return `${spoil(this.cur(g), true)}<div class="row">${btn('ok', '✅ جابها', 'ok', 'y')}${btn('pass', '⏭ تخطي', 'bad', 'n')}</div>`;
    return btn('next', 'التالي ⟵', 'pri', 'Enter');
  },
  phone(s, pid) {
    const g = s.seg;
    if (pid !== g.actor) return s.players[pid].team === g.team && g.stage === 'play' ? `<div class="bigmsg">خمّن! 🗣️</div>` : null;
    if (g.stage === 'turn') return `<div class="bigmsg">أنت تمثّل! 🎭<small>أول ما يبدأ الوقت تطلع لك الكلمة</small></div>`;
    if (g.stage === 'play') return `<div class="secret huge"><small>مثّل</small><b>${esc(this.cur(g))}</b></div><button class="btn big" data-in="pass">تخطي ⏭</button><p class="note">🤐 ممنوع الكلام</p>`;
    return null;
  },
});

// ── 5) الجرس ──
SEG({
  id: 'bell', name: 'الجرس', icon: '🔔',
  rules: ['3 أسئلة مخفية تنكشف واحد ورا الثاني، وأجوبتها مع بعض تكوّن الجواب', 'أول فريق يضغط الجرس من الجوال يجاوب بصوت عالي', 'كل فريق عنده 3 محاولات بالجولة', '5 جولات، وكل جولة بنقطة'],
  init(s) { return { r: 0, items: deal('bell', B.BELL, 5) }; },
  begin(s) { this.setup(s); },
  setup(s) { const g = s.seg; g.rev = 1; g.lives = [3, 3]; g.buzzT = null; g.saved = null; g.won = null; g.stage = 'ready'; },
  step(s) { return `الجولة ${s.seg.r + 1} من 5`; },
  who(s) { const g = s.seg; if (g.stage === 'won') return `${s.teams[g.won].name} جابوها`; if (g.stage === 'none') return 'ولا أحد جابها'; return g.stage === 'buzzed' ? `دور ${s.teams[g.buzzT].name}: ${names(s, g.buzzT)}` : 'الكل على الجرس 🔔'; },
  buzz(s, t) {
    const g = s.seg; if (g.stage !== 'clues' || g.lives[t] <= 0) return;
    g.saved = tLeft(s); g.buzzT = t; g.attempt = 4 - g.lives[t]; g.stage = 'buzzed'; tStart(s, 10, 'answer'); fx(s, 'buzz');
  },
  cmd(s, c, a) {
    const g = s.seg;
    if (c === 'go' && g.stage === 'ready') { g.stage = 'clues'; tStart(s, 12, 'reveal'); fx(s, 'start'); }
    else if (c === 'reveal' && g.stage === 'clues' && g.rev < 3) { g.rev++; tStart(s, g.rev < 3 ? 12 : 15, 'reveal'); fx(s, 'reveal'); }
    else if (c === 'kbuzz') this.buzz(s, a.t);
    else if (c === 'ok' && g.stage === 'buzzed') { g.won = g.buzzT; g.score[g.buzzT]++; g.stage = 'won'; tStop(s); fx(s, 'correct'); }
    else if (c === 'bad' && g.stage === 'buzzed') this.miss(s);
    else if (c === 'next' && (g.stage === 'won' || g.stage === 'none')) { g.r++; if (g.r >= 5) return 'done'; this.setup(s); }
  },
  miss(s) {
    const g = s.seg; g.lives[g.buzzT]--; fx(s, 'wrong');
    if (g.lives[0] <= 0 && g.lives[1] <= 0) { g.stage = 'none'; tStop(s); return; }
    g.stage = 'clues'; tStart(s, Math.max(4, (g.saved || 0) / 1000), 'reveal');
  },
  input(s, pid, c) { if (c === 'buzz') this.buzz(s, s.players[pid].team); },
  timeout(s) {
    const g = s.seg;
    if (g.stage === 'buzzed') this.miss(s);
    else if (g.stage === 'clues') { if (g.rev < 3) { g.rev++; tStart(s, g.rev < 3 ? 12 : 15, 'reveal'); fx(s, 'reveal'); } else { g.stage = 'none'; fx(s, 'timeup'); } }
  },
  tv(s) {
    const g = s.seg, it = g.items[g.r];
    const lives = (t) => `<div class="lives t${t}"><b>${esc(tname(s, t))}</b> ${g.lives[t] > 0 ? 'الجرس مفتوح' : 'الجرس مقفل'} <span>${[0, 1, 2].map((i) => `<i class="${i < g.lives[t] ? 'on' : ''}"></i>`).join('')}</span></div>`;
    if (g.stage === 'buzzed') return `<div class="burst t${g.buzzT}" key="bz${g.r}-${g.attempt}-${g.buzzT}"><div class="bellicon">🔔</div><div class="mega">${esc(tname(s, g.buzzT))} ضغطوا!</div>
      <div class="sub2">المحاولة ${g.attempt} من 3 · قولوها بصوت عالي</div>${timerBox()}</div>`;
    const clues = [0, 1, 2].map((i) => i < g.rev || g.stage === 'won' || g.stage === 'none'
      ? `<div class="clue open" key="cl${g.r}-${i}"><span class="n">${i + 1}</span>${esc(it.c[i])}</div>`
      : `<div class="clue"><span class="n">${i + 1}</span>سؤال مخفي</div>`).join('');
    let end = '';
    if (g.stage === 'won') end = `<div class="banner t${g.won}bg enter" key="bw${g.r}">${esc(tname(s, g.won))} جابوها: ${esc(it.a)}</div>`;
    if (g.stage === 'none') end = `<div class="banner enter" key="bn${g.r}">ولا أحد جابها: ${esc(it.a)}</div>`;
    return `<div class="bell"><div class="pill cat">${esc(it.cat)}</div><div class="clues">${clues}</div>${end}
      ${g.stage === 'clues' ? `<div class="revealbar"><i class="bar" data-end="${s.timer ? s.timer.end : 0}" data-dur="${s.timer ? s.timer.dur : 1}"></i></div>` : ''}
      <div class="livesrow">${lives(0)}${lives(1)}</div></div>`;
  },
  host(s) {
    const g = s.seg, it = g.items[g.r];
    if (g.stage === 'ready') return `${spoil(it.a)}${btn('go', 'ابدأ ▶', 'pri', 'Enter')}`;
    if (g.stage === 'clues') return `${spoil(it.a)}<p class="note">${it.s ? it.s.filter((x) => x !== '—').join(' + ') : ''}</p><div class="row">${btn('reveal', '👁 اكشف التالي', '', 'v')}${btn('kbuzz', `🔔 ${esc(tname(s, 0))}`, 't0b', 'a', { t: 0 })}${btn('kbuzz', `🔔 ${esc(tname(s, 1))}`, 't1b', 'l', { t: 1 })}</div><p class="note kbonly">A / L = جرس من الكيبورد</p>`;
    if (g.stage === 'buzzed') return `${spoil(it.a)}<div class="row">${btn('ok', '✅ صح', 'ok', 'y')}${btn('bad', '❌ غلط', 'bad', 'n')}</div>`;
    return btn('next', 'التالي ⟵', 'pri', 'Enter');
  },
  phone(s, pid) {
    const g = s.seg, t = s.players[pid].team, can = g.stage === 'clues' && g.lives[t] > 0;
    return `<div class="col gap center"><button class="buzzer t${t} ${can ? '' : 'off'}" data-in="buzz" ${can ? '' : 'disabled'}><span>🔔</span>اضغط</button>
      <div class="lives t${t}">محاولاتكم <span>${[0, 1, 2].map((i) => `<i class="${i < g.lives[t] ? 'on' : ''}"></i>`).join('')}</span></div>
      ${g.stage === 'buzzed' ? `<p class="lead">${g.buzzT === t ? 'قولوها بصوت عالي!' : 'الفريق الثاني ضغط'}</p>` : ''}</div>`;
  },
});

// ── 6) التخاطر ──
SEG({
  id: 'tele', name: 'التخاطر', icon: '🧠',
  rules: ['5 جولات للفريقين مع بعض، كل واحد يكتب جوابه بالجوال', '«انت معي ولا ضدي؟» لازم تكتبون نفس الجواب', '«الاختلاف لا يفسد للود قضية» لازم أجوبة صحيحة ومختلفة', 'كل جولة ناجحة بنقطتين، والهوست يحكم'],
  init(s) {
    const same = deal('tele-s', B.TELE.filter((x) => x.m === 'same'), 3), diff = deal('tele-d', B.TELE.filter((x) => x.m === 'diff'), 2);
    return { r: 0, items: [same[0], diff[0], same[1], diff[1], same[2]] };
  },
  begin(s) { this.setup(s); },
  setup(s) { const g = s.seg; g.ans = {}; g.award = [0, 0]; g.stage = 'ready'; },
  step(s) { return `الجولة ${s.seg.r + 1} من 5`; },
  who(s) { return s.seg.stage === 'reveal' ? `${s.teams[0].name} +${s.seg.award[0]} · ${s.teams[1].name} +${s.seg.award[1]}` : 'الكل يكتب جوابه بالجوال'; },
  reveal(s) {
    const g = s.seg, it = g.items[g.r];
    for (const t of [0, 1]) {
      const v = teamP(s, t).map((p) => normalize(g.ans[p]));
      let ok = v.length >= 1 && v.every(Boolean);
      if (ok && v.length > 1) ok = it.m === 'same' ? v.every((x) => x === v[0]) : new Set(v).size === v.length;
      g.award[t] = ok ? 2 : 0; g.score[t] += g.award[t];
    }
    g.stage = 'reveal'; tStop(s); fx(s, 'reveal');
  },
  cmd(s, c, a) {
    const g = s.seg;
    if (c === 'go' && g.stage === 'ready') { g.stage = 'write'; tStart(s, 30, 'tele'); fx(s, 'start'); }
    else if (c === 'reveal' && g.stage === 'write') this.reveal(s);
    else if (c === 'award' && g.stage === 'reveal') { g.score[a.t] += a.v - g.award[a.t]; g.award[a.t] = a.v; fx(s, a.v ? 'correct' : 'wrong'); }
    else if (c === 'next' && g.stage === 'reveal') { g.r++; if (g.r >= 5) return 'done'; this.setup(s); }
  },
  input(s, pid, c, a) {
    const g = s.seg; if (c !== 'ans' || g.stage !== 'write') return;
    const first = !g.ans[pid]; g.ans[pid] = String(a.text || '').trim().slice(0, 40); if (first) fx(s, 'pop');
    const all = [...teamP(s, 0), ...teamP(s, 1)]; if (all.length && all.every((p) => g.ans[p])) this.reveal(s);
  },
  timeout(s) { if (s.seg.stage === 'write') this.reveal(s); },
  tv(s) {
    const g = s.seg, it = g.items[g.r];
    const mode = it.m === 'same' ? '<div class="mode same">انت معي ولا ضدي؟ 🤝 اكتبوا نفس الجواب</div>' : '<div class="mode diff">الاختلاف لا يفسد للود قضية ✌️ اكتبوا أجوبة مختلفة</div>';
    const col = (t) => `<div class="telecol t${t}"><h4>${esc(tname(s, t))}</h4>${teamP(s, t).map((p) => g.stage === 'reveal'
      ? `<div class="ansrow" key="ar${g.r}${p}"><small>${esc(pname(s, p))}</small><b>${esc(g.ans[p] || '—')}</b></div>`
      : `<div class="ansrow ${g.ans[p] ? 'done' : ''}"><small>${esc(pname(s, p))}</small><b>${g.ans[p] ? '✓ كتب' : '…'}</b></div>`).join('')}
      ${g.stage === 'reveal' ? `<div class="award ${g.award[t] ? 'ok' : 'no'}" key="aw${g.r}${t}${g.award[t]}">+${g.award[t]}</div>` : ''}</div>`;
    return `<div class="tele">${mode}<div class="prompt" key="pq${g.r}">${esc(it.q)}</div>${g.stage === 'write' ? timerBox() : ''}<div class="telecols">${col(0)}${col(1)}</div></div>`;
  },
  host(s) {
    const g = s.seg;
    if (g.stage === 'ready') return btn('go', 'ابدأ ▶', 'pri', 'Enter');
    if (g.stage === 'write') return btn('reveal', 'اكشف الأجوبة الحين 👁', '', 'v');
    return `<p class="note">صحّح الحكم لو لزم:</p>${[0, 1].map((t) => `<div class="row"><b>${esc(tname(s, t))}</b>${btn('award', '+2 ✅', g.award[t] ? 'ok' : '', '', { t, v: 2 })}${btn('award', '0 ❌', g.award[t] ? '' : 'bad', '', { t, v: 0 })}</div>`).join('')}${btn('next', 'التالي ⟵', 'pri', 'Enter')}`;
  },
  phone(s, pid) {
    const g = s.seg, it = g.items[g.r];
    if (g.stage === 'ready') return `<div class="bigmsg">${it.m === 'same' ? 'لازم تتطابقون 🤝' : 'لازم تختلفون ✌️'}</div>`;
    if (g.stage === 'write') return `<div class="lead2">${esc(it.q)}</div><p class="note">${it.m === 'same' ? 'اكتب نفس اللي بيكتبه زميلك' : 'اكتب جواب مختلف عن زميلك'}</p>
      <form class="col gap" data-inform="ans"><input name="text" placeholder="جوابك" maxlength="40" autocomplete="off" value="${esc(g.ans[pid] || '')}"><button class="btn pri big">${g.ans[pid] ? 'عدّل ✓' : 'أرسل'}</button></form>`;
    return `<div class="bigmsg">${esc(g.ans[pid] || '—')}<small>جوابك</small></div>`;
  },
});

// ── 7) العملات ──
SEG({
  id: 'coins', name: 'العملات', icon: '🪙',
  rules: ['سؤال واحد للفريقين مع 8 خيارات', 'كل فريق يوزّع 10 عملات بالسر من الجوال', 'العملات اللي على الجواب الصحيح = نقاطكم', '3 جولات — وزّعوها بذكاء!'],
  init(s) { return { r: 0, items: deal('coins', B.COINS, 3) }; },
  begin(s) { this.setup(s); },
  setup(s) { const g = s.seg; g.alloc = [Array(8).fill(0), Array(8).fill(0)]; g.locked = [0, 0]; g.stage = 'ready'; },
  step(s) { return `الجولة ${s.seg.r + 1} من 3`; },
  who(s) { return s.seg.stage === 'reveal' ? `${s.teams[0].name} +${s.seg.got[0]} · ${s.teams[1].name} +${s.seg.got[1]}` : 'الفريقين يوزّعون من الجوال'; },
  reveal(s) { const g = s.seg, a = g.items[g.r].a; g.got = [g.alloc[0][a], g.alloc[1][a]]; g.score[0] += g.got[0]; g.score[1] += g.got[1]; g.stage = 'reveal'; tStop(s); fx(s, 'drum'); },
  cmd(s, c) {
    const g = s.seg;
    if (c === 'go' && g.stage === 'ready') { g.stage = 'bet'; tStart(s, 60, 'coins'); fx(s, 'start'); }
    else if (c === 'reveal' && g.stage === 'bet') this.reveal(s);
    else if (c === 'next' && g.stage === 'reveal') { g.r++; if (g.r >= 3) return 'done'; this.setup(s); }
  },
  input(s, pid, c, a) {
    const g = s.seg, t = s.players[pid].team; if (g.stage !== 'bet' || g.locked[t]) return;
    if (c === 'alloc') { const al = g.alloc[t], sum = al.reduce((x, y) => x + y, 0), v = al[a.i] + a.d; if (v < 0 || (a.d > 0 && sum >= 10)) return; al[a.i] = v; }
    if (c === 'lock') { g.locked[t] = 1; fx(s, 'lock'); if (g.locked[0] && g.locked[1]) this.reveal(s); }
  },
  timeout(s) { if (s.seg.stage === 'bet') { fx(s, 'timeup'); this.reveal(s); } },
  tv(s) {
    const g = s.seg, it = g.items[g.r];
    if (g.stage === 'ready') return `<div class="center col gap enter" key="cr${g.r}"><div class="mega">الجولة ${g.r + 1} من 3</div><div class="coinrow">${'<i></i>'.repeat(10)}</div><div class="sub2">سؤال واحد للفريقين، وكل فريق يوزّع <b class="gold">10</b> عملات من جواله بالسر</div></div>`;
    const opts = it.o.map((o, i) => {
      const isA = g.stage === 'reveal' && i === it.a;
      const stack = (t) => g.stage === 'reveal' && g.alloc[t][i] ? `<span class="stack t${t}">${'<i></i>'.repeat(g.alloc[t][i])}<b>${g.alloc[t][i]}</b></span>` : '';
      return `<div class="opt ${isA ? 'right' : ''} ${g.stage === 'reveal' && !isA ? 'dim' : ''}">${stack(0)}<span class="ot">${esc(o)}</span>${stack(1)}</div>`;
    }).join('');
    const st = (t) => `<div class="lockst t${t} ${g.locked[t] ? 'on' : ''}"><b>${esc(tname(s, t))}</b> ${g.stage === 'reveal' ? `+${g.got[t]}` : g.locked[t] ? 'قفّلوا 🔒' : 'يوزّعون…'}</div>`;
    return `<div class="coins"><div class="prompt">${esc(it.q)}</div><div class="opts">${opts}</div><div class="row center">${st(0)}${g.stage === 'bet' ? timerBox(false, true) : ''}${st(1)}</div></div>`;
  },
  host(s) {
    const g = s.seg, it = g.items[g.r];
    if (g.stage === 'ready') return btn('go', 'ابدأ ▶', 'pri', 'Enter');
    if (g.stage === 'bet') return `${spoil(it.o[it.a])}<p>${g.locked.map((l, t) => `${esc(tname(s, t))}: ${l ? 'قفّلوا' : 'يوزعون'}`).join(' · ')}</p>${btn('reveal', 'اكشف الحين 👁', '', 'v')}`;
    return btn('next', 'التالي ⟵', 'pri', 'Enter');
  },
  phone(s, pid) {
    const g = s.seg, it = g.items[g.r], t = s.players[pid].team;
    if (g.stage === 'ready') return `<div class="bigmsg">جهّزوا عملاتكم 🪙</div>`;
    const al = g.alloc[t], left = 10 - al.reduce((x, y) => x + y, 0);
    if (g.stage === 'reveal') return `<div class="bigmsg">+${g.got[t]}<small>الجواب: ${esc(it.o[it.a])}</small></div>`;
    if (g.locked[t]) return `<div class="bigmsg">قفّلتوا 🔒<small>انتظروا الكشف</small></div>`;
    return `<div class="lead2">${esc(it.q)}</div><div class="coinsleft">باقي <b>${left}</b> عملات <span>${'<i></i>'.repeat(left)}</span></div>
      <div class="allocs">${it.o.map((o, i) => `<div class="alloc"><button class="mini" data-in="alloc" data-a='{"i":${i},"d":-1}'>−</button><span class="an">${esc(o)}</span><b>${al[i]}</b><button class="mini" data-in="alloc" data-a='{"i":${i},"d":1}'>+</button></div>`).join('')}</div>
      <button class="btn pri big" data-in="lock">قفّل التوزيع 🔒</button><p class="note">التوزيع مشترك بين أعضاء الفريق</p>`;
  },
});

// ── 8) الأقرب ──
SEG({
  id: 'closest', name: 'الأقرب', icon: '🎯',
  rules: ['سؤال جوابه رقم، والفريقين مع بعض', 'لاعب يحدد رقمه بالجوال ويقفّله', 'زميله يشوف رقمه ويقدر «ينقذه» بزيادة أو نقص', 'الفريق الأقرب للجواب ياخذ النقطة — 5 أسئلة'],
  init(s) { return { q: 0, items: deal('closest', B.CLOSEST, 5) }; },
  begin(s) { this.setup(s); },
  setup(s) { const g = s.seg; g.pa = [role(s, 0, g.q), role(s, 1, g.q)]; g.pb = [role(s, 0, g.q + 1), role(s, 1, g.q + 1)]; g.a = [null, null]; g.d = [null, null]; g.stage = 'ready'; },
  step(s) { return `السؤال ${s.seg.q + 1} من 5`; },
  who(s) { const g = s.seg; if (g.stage === 'reveal') return g.win === 2 ? 'تعادل — نقطة للفريقين' : g.win >= 0 ? `${s.teams[g.win].name} الأقرب +1` : 'ولا فريق جاوب'; return g.stage === 'b' ? `ينقذون: ${pname(s, g.pb[0])} و ${pname(s, g.pb[1])}` : `يحددون: ${pname(s, g.pa[0])} و ${pname(s, g.pa[1])}`; },
  final(g, t) { return g.a[t] == null ? (g.d[t] ? g.d[t] : null) : g.a[t] + (g.d[t] || 0); },
  toB(s) { const g = s.seg; g.stage = 'b'; tStart(s, 25, 'b'); fx(s, 'lock'); },
  reveal(s) {
    const g = s.seg, ans = g.items[g.q].a;
    g.f = [this.final(g, 0), this.final(g, 1)];
    g.dist = g.f.map((v) => (v == null ? Infinity : Math.abs(v - ans)));
    g.win = g.dist[0] === g.dist[1] ? (g.dist[0] === Infinity ? -1 : 2) : g.dist[0] < g.dist[1] ? 0 : 1;
    if (g.win === 2) { g.score[0]++; g.score[1]++; } else if (g.win >= 0) g.score[g.win]++;
    g.stage = 'reveal'; tStop(s); fx(s, 'drum');
  },
  cmd(s, c) {
    const g = s.seg;
    if (c === 'go' && g.stage === 'ready') { g.stage = 'a'; tStart(s, 30, 'a'); fx(s, 'start'); }
    else if (c === 'skip' && g.stage === 'a') this.toB(s);
    else if (c === 'skip' && g.stage === 'b') this.reveal(s);
    else if (c === 'next' && g.stage === 'reveal') { g.q++; if (g.q >= 5) return 'done'; this.setup(s); }
  },
  input(s, pid, c, a) {
    const g = s.seg, t = s.players[pid].team, v = Number(String(a.v ?? '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
    if (!Number.isFinite(v)) return;
    if (c === 'num' && g.stage === 'a' && g.pa[t] === pid) { g.a[t] = Math.round(v); fx(s, 'lock'); if (g.a[0] != null && g.a[1] != null) this.toB(s); }
    if (c === 'adj' && g.stage === 'b' && g.pb[t] === pid) { g.d[t] = Math.round(v); fx(s, 'lock'); if (g.d[0] != null && g.d[1] != null) this.reveal(s); }
  },
  timeout(s) { const g = s.seg; if (g.stage === 'a') this.toB(s); else if (g.stage === 'b') this.reveal(s); },
  tv(s) {
    const g = s.seg, it = g.items[g.q];
    if (g.stage === 'ready') return `<div class="center col gap enter" key="cq${g.q}"><div class="strip blue">السؤال ${g.q + 1}</div></div>`;
    if (g.stage === 'reveal') {
      const box = (t) => `<div class="numbox t${t} ${g.win === t || g.win === 2 ? 'win' : ''}"><h4>${esc(tname(s, t))}</h4>
        <div class="digits sm">${g.a[t] ?? '—'}</div><small>${esc(pname(s, g.pa[t]))}</small>
        <div class="adj ${g.d[t] > 0 ? 'up' : g.d[t] < 0 ? 'down' : ''}">${g.d[t] ? (g.d[t] > 0 ? '+' : '−') + Math.abs(g.d[t]) : '±0'}</div><small>${esc(pname(s, g.pb[t]))}</small>
        <hr><div class="digits">${g.f[t] ?? '—'}</div><small>${g.dist[t] === Infinity ? 'ما جاوبوا' : g.dist[t] === 0 ? 'بالضبط! 🎯' : `بعيد بـ ${g.dist[t]}`}</small></div>`;
      return `<div class="prompt sm">${esc(it.q)}</div><div class="closest">${box(0)}<div class="answer" key="ca${g.q}"><small>الجواب</small><div class="digits gold">${it.a}</div><small>${esc(it.u)}</small></div>${box(1)}</div>`;
    }
    const st = (t) => {
      const ph = g.stage === 'a' ? (g.a[t] == null ? `${esc(pname(s, g.pa[t]))} يحدد رقمه…` : `${esc(pname(s, g.pa[t]))} قفّل رقمه ✓`)
        : (g.d[t] == null ? `${esc(pname(s, g.pb[t]))} ينقذ رقم زميله…` : `${esc(pname(s, g.pb[t]))} قفّل ✓`);
      return `<div class="numbox t${t} wait"><h4>${esc(tname(s, t))}</h4><p>${ph}</p><div class="unit">${esc(it.u)}</div></div>`;
    };
    return `<div class="prompt">${esc(it.q)}</div>${timerBox()}<div class="closest">${st(0)}${st(1)}</div>`;
  },
  host(s) {
    const g = s.seg, it = g.items[g.q];
    if (g.stage === 'ready') return `${spoil(it.a + ' ' + it.u)}${btn('go', 'ابدأ ▶', 'pri', 'Enter')}`;
    if (g.stage === 'a' || g.stage === 'b') return `${spoil(it.a + ' ' + it.u)}${btn('skip', 'تخطّى المرحلة ⏭', '', 'v')}`;
    return btn('next', 'التالي ⟵', 'pri', 'Enter');
  },
  phone(s, pid) {
    const g = s.seg, it = g.items[g.q], t = s.players[pid].team;
    if (g.stage === 'a' && g.pa[t] === pid) return g.a[t] == null ? `<div class="lead2">${esc(it.q)}</div><form class="col gap" data-inform="num"><input name="v" type="number" inputmode="numeric" placeholder="رقمك (${esc(it.u)})" autocomplete="off"><button class="btn pri big">قفّل رقمي 🔒</button></form>` : `<div class="bigmsg">${g.a[t]}<small>قفّلت — زميلك بيشوفه</small></div>`;
    if (g.stage === 'b' && g.pb[t] === pid) {
      if (g.d[t] != null) return `<div class="bigmsg">قفّلت ✓</div>`;
      return `<div class="lead2">${esc(it.q)}</div><div class="secret"><small>رقم زميلك</small><b>${g.a[t] ?? 'ما حدد'}</b></div>
        <form class="col gap" data-inform="adj" data-sign="1"><div class="row"><button type="button" class="btn signbtn on" data-sign="1">+ زِد</button><button type="button" class="btn signbtn" data-sign="-1">− نقّص</button></div>
        <input name="v" type="number" inputmode="numeric" placeholder="${g.a[t] == null ? 'اكتب الرقم كامل' : 'كم تزيد أو تنقص؟'}" autocomplete="off"><button class="btn pri big">قفّل 🔒</button></form>
        ${g.a[t] == null ? '' : `<button class="btn" data-in="adj" data-a='{"v":0}'>خلّه مثل ما هو ✓</button>`}`;
    }
    if (g.stage === 'a' || g.stage === 'b') return `<div class="bigmsg">زميلك يفكر… 🤔</div>`;
    return null;
  },
});

// ── 9) تعرف صاحبك ──
SEG({
  id: 'friend', name: 'تعرف صاحبك؟', icon: '🫂',
  rules: ['3 أسئلة لكل فريق بالدور', 'لاعب يختار جوابه عن نفسه بالسر', 'زميله يوزّع 100% على الخيارات (كل مربع 25%)', 'النسبة اللي على الجواب الصحيح = نقاطكم'],
  init(s) { return { q: 0, items: deal('friend', B.FRIEND, 6), first: rnd2() }; },
  begin(s) { this.setup(s); },
  setup(s) { const g = s.seg; g.team = (g.first + g.q) % 2; const k = Math.floor(g.q / 2); g.chooser = role(s, g.team, k); g.dist = role(s, g.team, k + 1); g.pick = null; g.blocks = [0, 0, 0, 0, 0]; g.stage = 'ready'; },
  step(s) { return `سؤال ${Math.floor(s.seg.q / 2) + 1} من 3`; },
  who(s) { const g = s.seg; if (g.stage === 'reveal') return `${s.teams[g.team].name} +${g.pts}`; return g.stage === 'dist' ? `دور ${pname(s, g.dist)} يوزّع على اختيار ${pname(s, g.chooser)}` : `دور ${pname(s, g.chooser)} يختار بالسر`; },
  reveal(s) { const g = s.seg; g.pts = g.pick == null ? 0 : g.blocks[g.pick] * 25; g.score[g.team] += g.pts; g.stage = 'reveal'; tStop(s); fx(s, g.pts >= 50 ? 'correct' : 'reveal'); },
  cmd(s, c) {
    const g = s.seg;
    if (c === 'go' && g.stage === 'ready') { g.stage = 'pick'; tStart(s, 20, 'pick'); fx(s, 'start'); }
    else if (c === 'skip' && g.stage === 'pick') { g.stage = 'dist'; tStart(s, 30, 'dist'); }
    else if (c === 'skip' && g.stage === 'dist') this.reveal(s);
    else if (c === 'next' && g.stage === 'reveal') { g.q++; if (g.q >= 6) return 'done'; this.setup(s); }
  },
  input(s, pid, c, a) {
    const g = s.seg;
    if (c === 'pick' && g.stage === 'pick' && pid === g.chooser) { g.pick = a.i; g.stage = 'dist'; tStart(s, 30, 'dist'); fx(s, 'lock'); if (g.dist === g.chooser) this.reveal(s); }
    if (c === 'blk' && g.stage === 'dist' && pid === g.dist) { const sum = g.blocks.reduce((x, y) => x + y, 0), v = g.blocks[a.i] + a.d; if (v < 0 || v > 4 || (a.d > 0 && sum >= 4)) return; g.blocks[a.i] = v; }
    if (c === 'lockd' && g.stage === 'dist' && pid === g.dist) this.reveal(s);
  },
  timeout(s) { const g = s.seg; if (g.stage === 'pick') { g.stage = 'dist'; tStart(s, 30, 'dist'); } else if (g.stage === 'dist') this.reveal(s); },
  tv(s) {
    const g = s.seg, it = g.items[g.q], t = g.team;
    const cols = it.o.map((o, i) => {
      const show = g.stage === 'reveal';
      const cells = [3, 2, 1, 0].map((k) => `<i class="${show && g.blocks[i] > k ? 'on t' + t + 'bg' : ''} ${show && g.pick === i && g.blocks[i] > k ? 'hit' : ''}" style="--k:${k}"></i>`).join('');
      return `<div class="fcol ${show && g.pick === i ? 'picked' : ''}"><div class="cells">${cells}</div><span>${esc(o)}</span></div>`;
    }).join('');
    let side;
    if (g.stage === 'ready') side = `<div class="fside"><b class="t${t}">${esc(pname(s, g.chooser))}</b><p>يختار بالسر</p><b class="t${t}">${esc(pname(s, g.dist))}</b><p>يوزّع على اختياره</p></div>`;
    else if (g.stage === 'pick') side = `<div class="fside">${timerBox()}<b class="t${t}">${esc(pname(s, g.chooser))}</b><p>يختار بالسر…</p></div>`;
    else if (g.stage === 'dist') side = `<div class="fside">${timerBox()}<b class="t${t}">${esc(pname(s, g.dist))}</b><p>يوزّع على اختيار ${esc(pname(s, g.chooser))}</p><div class="locked">اختياره مقفول 🔒</div></div>`;
    else side = `<div class="fside"><div class="digits pct" key="fp${g.q}">${g.pts}%</div><p>تطابق</p><p class="note">${g.pts >= 75 ? 'يعرفه زين! 👌' : g.pts >= 50 ? 'نص نص… يعرفه شوي' : g.pts > 0 ? 'ما يعرفه زين 😅' : 'ما يعرفه… بس ضحكتونا 😂'}</p></div>`;
    return `<div class="friend"><div class="kicker t${t}">سؤال ${esc(tname(s, t))}</div><div class="prompt">${esc(it.q)}</div><div class="fwrap">${side}<div class="fcols">${cols}</div></div></div>`;
  },
  host(s) {
    const g = s.seg;
    if (g.stage === 'ready') return btn('go', 'ابدأ ▶', 'pri', 'Enter');
    if (g.stage === 'pick' || g.stage === 'dist') return btn('skip', 'تخطّى المرحلة ⏭', '', 'v');
    return btn('next', 'التالي ⟵', 'pri', 'Enter');
  },
  phone(s, pid) {
    const g = s.seg, it = g.items[g.q];
    if (g.stage === 'pick' && pid === g.chooser) return `<div class="lead2">${esc(it.q)}</div><p class="note">اختر جوابك الحقيقي بالسر 🤫</p><div class="col gap">${it.o.map((o, i) => `<button class="btn big" data-in="pick" data-a='{"i":${i}}'>${esc(o)}</button>`).join('')}</div>`;
    if (g.stage === 'dist' && pid === g.dist) {
      const left = 4 - g.blocks.reduce((x, y) => x + y, 0);
      return `<div class="lead2">${esc(it.q)}</div><p class="note">وزّع 100% على اللي تتوقع ${esc(pname(s, g.chooser))} اختاره — باقي <b>${left * 25}%</b></p>
        <div class="allocs">${it.o.map((o, i) => `<div class="alloc"><button class="mini" data-in="blk" data-a='{"i":${i},"d":-1}'>−</button><span class="an">${esc(o)}</span><b>${g.blocks[i] * 25}%</b><button class="mini" data-in="blk" data-a='{"i":${i},"d":1}'>+</button></div>`).join('')}</div>
        <button class="btn pri big" data-in="lockd">قفّل 🔒</button>`;
    }
    if (pid === g.chooser && g.pick != null && g.stage === 'dist') return `<div class="bigmsg">اخترت: ${esc(it.o[g.pick])}<small>نشوف إذا يعرفك 👀</small></div>`;
    return null;
  },
});

// ── 10) مثّلها (الختام) ──
SEG({
  id: 'final', name: 'مثّلها', icon: '🎬',
  rules: ['10 أرقام، ورا كل رقم أغنية أو مسلسل أو فيلم', 'الفريق يختار رقم — والرقم هو قيمة النقاط', 'واحد يمثّل بدون كلام وزميله يخمّن خلال دقيقة', 'الرقم 9 و10 «رهان»: إذا ما جبتوها تروح النقاط للخصم!'],
  init(s) { return { k: 0, tiles: deal('final', B.FINAL, 10).map((x, i) => ({ n: i + 1, c: x[0], a: x[1], used: 0 })), first: rnd2() }; },
  begin(s) { this.setup(s); },
  setup(s) { const g = s.seg; g.team = (g.first + g.k) % 2; g.actor = role(s, g.team, Math.floor(g.k / 2)); g.cur = null; g.res = null; g.stage = 'pick'; },
  step(s) { return `الكلمة ${s.seg.k + 1} من 6`; },
  who(s) { const g = s.seg; if (g.stage === 'res') return g.res === 'win' ? `${s.teams[g.team].name} +${g.cur}` : g.res === 'bet' ? `راح الرهان: ${s.teams[1 - g.team].name} +${g.cur}` : 'ولا أحد جابها'; return g.stage === 'pick' ? `دور ${pname(s, g.actor)} يختار رقم` : `دور ${pname(s, g.actor)} يمثّل · ${names(s, g.team, g.actor)} يخمّن`; },
  pickTile(s, n) { const g = s.seg, tl = g.tiles[n - 1]; if (g.stage !== 'pick' || !tl || tl.used) return; g.cur = n; g.stage = 'ready'; fx(s, 'pop'); },
  end(s, ok) {
    const g = s.seg, tl = g.tiles[g.cur - 1]; tl.used = 1; tStop(s);
    if (ok) { g.score[g.team] += g.cur; g.res = 'win'; fx(s, 'correct'); }
    else if (g.cur >= 9) { g.score[1 - g.team] += g.cur; g.res = 'bet'; fx(s, 'wrong'); }
    else { g.res = 'lose'; fx(s, 'timeup'); }
    g.stage = 'res';
  },
  cmd(s, c, a) {
    const g = s.seg;
    if (c === 'tile') this.pickTile(s, a.n);
    else if (c === 'go' && g.stage === 'ready') { g.stage = 'act'; tStart(s, 60, 'act'); fx(s, 'start'); }
    else if (c === 'ok' && g.stage === 'act') this.end(s, 1);
    else if (c === 'bad' && g.stage === 'act') this.end(s, 0);
    else if (c === 'next' && g.stage === 'res') { g.k++; if (g.k >= 6) return 'done'; this.setup(s); }
  },
  input(s, pid, c, a) { if (c === 'tile' && pid === s.seg.actor) this.pickTile(s, a.n); },
  timeout(s) { if (s.seg.stage === 'act') this.end(s, 0); },
  tv(s) {
    const g = s.seg, t = g.team;
    if (g.stage === 'pick') return `<div class="center col gap"><div class="mega t${t}">${esc(pname(s, g.actor))} يختار رقم</div><div class="sub2">${esc(tname(s, t))}</div>
      <div class="tiles">${g.tiles.slice(0, 5).reverse().concat(g.tiles.slice(5).reverse()).map((tl) => `<div class="ntile ${tl.used ? 'used' : ''} ${tl.n >= 9 ? 'bet' : ''}">${tl.n}${tl.n >= 9 ? '<small>رهان</small>' : ''}</div>`).join('')}</div></div>`;
    const tl = g.tiles[g.cur - 1];
    const head = `<div class="finalhead"><span class="ptag ${g.cur >= 9 ? 'bet' : ''}">${g.cur} نقاط${g.cur >= 9 ? ' · رهان!' : ''}</span><span class="pill">${esc(tl.c)}</span><span class="nospeak">🤐</span></div>`;
    if (g.stage === 'ready') return `<div class="center col gap enter" key="fr${g.k}">${head}<div class="mega t${t}">${esc(pname(s, g.actor))} يمثّل</div><div class="sub2">شوف جوالك 📱 وجهّز نفسك</div></div>`;
    if (g.stage === 'act') return `<div class="center col gap">${head}<div class="actor inline"><b class="t${t}">${esc(pname(s, g.actor))}</b> يمثّل · فريق ${esc(tname(s, t))} يخمّن</div>${timerBox(true)}</div>`;
    const msg = g.res === 'win' ? `<b class="t${t}">${esc(tname(s, t))}</b> جابوها! +${g.cur}` : g.res === 'bet' ? `راح الرهان! +${g.cur} لـ <b class="t${1 - t}">${esc(tname(s, 1 - t))}</b>` : 'ولا أحد جابها';
    return `<div class="center col gap enter" key="fe${g.k}">${head}<div class="actor inline">${msg}</div><div class="answercard"><small>الجواب</small>${esc(tl.a)}</div></div>`;
  },
  host(s) {
    const g = s.seg;
    if (g.stage === 'pick') return `<p>${esc(pname(s, g.actor))} يختار رقم (أو اضغط هنا):</p><div class="row wrap">${g.tiles.map((tl) => btn('tile', String(tl.n), tl.used ? 'off' : tl.n >= 9 ? 'bad' : '', '', { n: tl.n })).join('')}</div>`;
    const tl = g.tiles[g.cur - 1];
    if (g.stage === 'ready') return `${spoil(tl.a)}${btn('go', 'ابدأ الدقيقة ▶', 'pri', 'Enter')}`;
    if (g.stage === 'act') return `${spoil(tl.a, true)}<div class="row">${btn('ok', '✅ جابوها', 'ok', 'y')}${btn('bad', '❌ ما جابوها', 'bad', 'n')}</div>`;
    return btn('next', 'التالي ⟵', 'pri', 'Enter');
  },
  phone(s, pid) {
    const g = s.seg;
    if (pid !== g.actor) return null;
    if (g.stage === 'pick') return `<p class="lead">اختر رقم — الرقم = النقاط (9 و10 رهان)</p><div class="grid5">${g.tiles.map((tl) => `<button class="tile ${tl.used ? 'off' : ''} ${tl.n >= 9 ? 'bet' : ''}" data-in="tile" data-a='{"n":${tl.n}}' ${tl.used ? 'disabled' : ''}>${tl.n}</button>`).join('')}</div>`;
    const tl = g.tiles[g.cur - 1];
    if (g.stage === 'ready' || g.stage === 'act') return `<div class="secret huge"><small>${esc(tl.c)} — مثّلها</small><b>${esc(tl.a)}</b></div><p class="note">🤐 ممنوع الكلام والدندنة</p>`;
    return null;
  },
});

// ───────────────── المحرك ─────────────────
export function startGame(s) {
  s.order = s.order.filter((id) => segDef(id));
  if (!s.order.length) s.order = SEGS.map((x) => x.id);
  s.teams.forEach((t) => (t.wins = 0));
  s.phase = 'seg'; startSeg(s, 0);
}
function startSeg(s, i) {
  tStop(s); s.segi = i; const d = segDef(s.order[i]);
  s.seg = Object.assign({ id: d.id, stage: 'intro', score: [0, 0] }, d.init(s)); fx(s, 'segment');
}
function finishSeg(s) {
  tStop(s); const g = s.seg; g.stage = 'result';
  g.winner = g.score[0] === g.score[1] ? -1 : g.score[0] > g.score[1] ? 0 : 1;
  if (g.winner >= 0) s.teams[g.winner].wins++;
  fx(s, 'fanfare');
}
export function nextSeg(s) {
  if (s.segi + 1 >= s.order.length) { s.phase = 'end'; s.seg = null; tStop(s); fx(s, 'fanfare'); return; }
  startSeg(s, s.segi + 1);
}

export function hostCmd(s, c, a = {}) {
  // أوامر عامة
  if (c === 'teamName') { s.teams[a.t].name = String(a.name || '').slice(0, 18) || s.teams[a.t].name; return; }
  if (c === 'kick') { delete s.players[a.pid]; return; }
  if (c === 'move') { if (s.players[a.pid]) s.players[a.pid].team = 1 - s.players[a.pid].team; return; }
  if (c === 'toggleSeg') { s.order = s.order.includes(a.id) ? s.order.filter((x) => x !== a.id) : SEGS.map((x) => x.id).filter((x) => x === a.id || s.order.includes(x)); return; }
  if (c === 'clockSec') { s.opts.clockSec = Math.max(15, Math.min(120, Number(a.v) || 40)); return; }
  if (c === 'start') { startGame(s); return; }
  if (c === 'newGame') { s.phase = 'lobby'; s.seg = null; s.segi = -1; s.teams.forEach((t) => (t.wins = 0)); tStop(s); return; }
  // لعبة جديدة من الصفر: نفس الغرفة ورمز المقدم، لكن الفرق واللاعبين والنقاط كلها تنمسح، والجوالات ترجع تختار فريقها
  if (c === 'resetAll') {
    const ask = s.phase !== 'end' && !(s.resetAsk && now() - s.resetAsk < 6000);
    if (ask) { s.resetAsk = now(); return; }
    const keep = { code: s.code, hostKey: s.hostKey, fxn: s.fxn, fx: s.fx };
    Object.keys(s).forEach((k) => delete s[k]);
    Object.assign(s, newState(keep.code), keep, { gen: now() });
    fx(s, 'whoosh');
    return;
  }
  if (c === 'pause') { tPause(s); return; }
  if (c === 'resume') { tResume(s); return; }
  if (c === 'add10') { tAdd(s, 10); return; }
  if (c === 'score' && s.seg) { s.seg.score[a.t] += a.d; return; }
  if (c === 'skipSeg' && s.seg) { if (s.seg.stage === 'result') nextSeg(s); else finishSeg(s); return; }
  if (!s.seg) return;
  const g = s.seg, d = segDef(g.id);
  if (g.stage === 'intro' && c === 'begin') { d.begin(s); fx(s, 'whoosh'); return; }
  if (g.stage === 'result' && c === 'nextSeg') { nextSeg(s); return; }
  if (g.stage === 'intro' || g.stage === 'result') return;
  const r = d.cmd(s, c, a);
  if (r === 'done') finishSeg(s);
}

export function playerInput(s, pid, c, a = {}) {
  if (c === 'join') {
    const name = String(a.name || '').trim().slice(0, 16) || 'لاعب';
    const ex = s.players[pid];
    s.players[pid] = { name, team: a.team === 1 ? 1 : 0, t: ex ? ex.t : now() };
    if (!ex) fx(s, 'join');
    return;
  }
  if (c === 'switch' && s.players[pid] && s.phase === 'lobby') { s.players[pid].team = 1 - s.players[pid].team; return; }
  if (!s.players[pid] || !s.seg) return;
  const g = s.seg, d = segDef(g.id);
  if (g.stage === 'intro' || g.stage === 'result' || !d.input) return;
  const r = d.input(s, pid, c, a);
  if (r === 'done') finishSeg(s);
}

export function tick(s) {
  if (s.resetAsk && now() - s.resetAsk >= 6000) { delete s.resetAsk; return true; }
  if (!s.seg) return false;
  const g = s.seg, d = segDef(g.id);
  const before = JSON.stringify([g.stage, s.fxn]);
  let ch = false;
  if (d.tick && d.tick(s)) ch = true;
  if (s.timer && s.timer.left == null && now() >= s.timer.end) { s.timer = null; if (d.timeout) { const r = d.timeout(s); if (r === 'done') finishSeg(s); } }
  return ch || before !== JSON.stringify([g.stage, s.fxn]);
}

// ───────────────── أجزاء الواجهة ─────────────────
function btn(c, label, cls = '', key = '', a = null) {
  return `<button class="btn ${cls}" data-cmd="${c}" ${a ? `data-a='${JSON.stringify(a)}'` : ''} ${key ? `data-key="${key}"` : ''}>${label}</button>`;
}
function spoil(ans, big) { return `<div class="spoiler ${big ? 'big' : ''}" tabindex="0"><small>الجواب (مرّر للكشف)</small><b>${esc(ans)}</b></div>`; }
function timerBox(big, inline) {
  return `<div class="timerbox ${big ? 'big' : ''} ${inline ? 'inline' : ''}"><span class="tmr" data-timer="1"></span><i class="bar" data-timer="1"></i></div>`;
}

// ───────────────── الشاشة الرئيسية ─────────────────
export function tvView(s, joinUrl) {
  if (s.phase === 'lobby') return lobbyTV(s, joinUrl);
  if (s.phase === 'end') return endTV(s);
  const g = s.seg, d = segDef(g.id);
  let inner;
  if (g.stage === 'intro') inner = `<div class="intro enter" key="in${s.segi}"><div class="segicon">${d.icon}</div><div class="segnum">الفقرة ${s.segi + 1} من ${s.order.length}</div>
    <h1 class="segtitle">${esc(d.name)}</h1><ul class="rules">${d.rules.map((r, i) => `<li style="--i:${i}">${esc(r)}</li>`).join('')}</ul></div>`;
  else if (g.stage === 'result') inner = `<div class="result enter" key="rs${s.segi}"><div class="segnum">نهاية ${esc(d.name)}</div>
    <div class="rscore"><div class="t0"><b class="digits">${g.score[0]}</b><span>${esc(tname(s, 0))}</span></div><div class="t1"><b class="digits">${g.score[1]}</b><span>${esc(tname(s, 1))}</span></div></div>
    <div class="winbadge ${g.winner >= 0 ? 't' + g.winner + 'bg' : ''}">${g.winner >= 0 ? `${esc(tname(s, g.winner))} فازوا بالفقرة 🏆` : 'تعادل!'}</div></div>`;
  else inner = d.tv(s);
  const step = g.stage === 'intro' || g.stage === 'result' ? '' : d.step(s);
  const who = g.stage === 'intro' || g.stage === 'result' || !d.who ? '' : d.who(s);
  return `<div class="hud">
      <div class="hteam t0"><span class="hname">${esc(tname(s, 0))}</span><b class="hscore" key="s0${g.score[0]}">${g.score[0]}</b></div>
      <div class="hmid"><span class="hseg">${d.icon} ${esc(d.name)}</span><small>${esc(step)}</small>${who ? `<span class="whobar" key="wb${esc(who)}">${esc(who)}</span>` : ''}</div>
      <div class="hteam t1"><b class="hscore" key="s1${g.score[1]}">${g.score[1]}</b><span class="hname">${esc(tname(s, 1))}</span></div>
    </div>
    <main class="stage">${inner}</main>
    <footer class="foot"><div class="wins t0">${'★'.repeat(s.teams[0].wins)}<span>${s.teams[0].wins}</span></div>
      <div class="segtrack">${s.order.map((id, i) => `<i class="${i < s.segi ? 'done' : i === s.segi ? 'cur' : ''}" title="${esc(segDef(id).name)}">${segDef(id).icon}</i>`).join('')}</div>
      <div class="wins t1"><span>${s.teams[1].wins}</span>${'★'.repeat(s.teams[1].wins)}</div></footer>
    <div class="roomtag">سبلة · <b>${s.code}</b></div>`;
}

function lobbyTV(s, joinUrl) {
  const col = (t) => `<div class="lobcol t${t}"><h3>${esc(tname(s, t))}</h3>${teamP(s, t).map((p) => `<span class="pchip t${t}" key="pc${p}">${esc(pname(s, p))}</span>`).join('') || '<em>بانتظار اللاعبين…</em>'}</div>`;
  return `<div class="lobby">
    <div class="logo"><span class="l1">سَبْلة</span><small>لعبة القعدات الخليجية</small></div>
    <div class="lobmain">${col(0)}
      <div class="joinbox"><div class="qr" data-qr="${esc(joinUrl)}"></div><div class="code">${s.code}</div><small>صوّر الكود بجوالك وادخل اسمك وفريقك</small><small class="url">${esc(joinUrl.replace(/^https?:\/\//, ''))}</small>
      <div class="hostbox"><b>🎛️ للمقدم</b><div class="qr sm" data-qr="${esc(joinUrl.replace(/play\.html.*$/, 'host.html?r=' + s.code + '&k=' + s.hostKey))}"></div><small>أو افتح <span class="url">${esc(joinUrl.replace(/^https?:\/\//, '').replace(/play\.html.*$/, 'host.html'))}</span></small><small>الغرفة <b>${s.code}</b> · رمز المقدم <b>${esc(s.hostKey)}</b></small></div></div>
      ${col(1)}</div>
    <div class="lobnote">لاعبين على الأقل في كل فريق · <b class="gold">الهوست:</b> <span class="kbonly">اضغط 🎛️ أو حرف H لفتح لوحة المقدم وابدأ</span><span class="apponly">اضغط زر الرجوع ↩ في الريموت لفتح لوحة المقدم</span></div></div>`;
}

function endTV(s) {
  const w = s.teams[0].wins === s.teams[1].wins ? -1 : s.teams[0].wins > s.teams[1].wins ? 0 : 1;
  return `<div class="endscreen enter"><div class="trophy">🏆</div>${w >= 0 ? `<div class="segnum">أبطال سبلة الليلة</div><h1 class="champ t${w}">${esc(tname(s, w))}</h1>
    <div class="sub2">${teamP(s, w).map((p) => esc(pname(s, p))).join(' · ')}</div>` : '<h1 class="champ">تعادل تاريخي!</h1>'}
    <div class="rscore"><div class="t0"><b class="digits">${s.teams[0].wins}</b><span>${esc(tname(s, 0))}</span></div><div class="t1"><b class="digits">${s.teams[1].wins}</b><span>${esc(tname(s, 1))}</span></div></div></div>`;
}

// ───────────────── لوحة المقدم ─────────────────
const resetBtn = (s) => btn('resetAll', s.resetAsk ? '⚠️ متأكد؟ اضغط مرة ثانية — يمسح الفرق واللاعبين والنقاط' : '🧹 لعبة جديدة من الصفر', s.resetAsk ? 'warn' : 'reset', '');
export function hostView(s, hostUrl) {
  if (s.phase === 'lobby') {
    return `<div class="hsec"><h4>الفرق</h4>${[0, 1].map((t) => `<form class="row" data-cmdform="teamName" data-extra='{"t":${t}}'><span class="dot t${t}bg"></span><input name="name" data-autosave value="${esc(tname(s, t))}" maxlength="18" enterkeyhint="done"><span class="saved" title="ينحفظ تلقائياً">✓</span></form>
      <div class="row wrap">${teamP(s, t).map((p) => `<span class="pchip t${t}">${esc(pname(s, p))} <button class="x" data-cmd="move" data-a='{"pid":"${p}"}' title="انقل">⇄</button><button class="x" data-cmd="kick" data-a='{"pid":"${p}"}' title="احذف">✕</button></span>`).join('') || '<em>لا أحد</em>'}</div>`).join('')}</div>
      <div class="hsec"><h4>الفقرات</h4><div class="row wrap">${SEGS.map((d) => `<button class="btn ${s.order.includes(d.id) ? 'ok' : 'off'}" data-cmd="toggleSeg" data-a='{"id":"${d.id}"}'>${d.icon} ${esc(d.name)}</button>`).join('')}</div>
      <form class="row" data-cmdform="clockSec"><label>ثواني تحدي الساعة</label><input name="v" data-autosave type="number" inputmode="numeric" value="${s.opts.clockSec}" min="15" max="120" style="width:5em"><span class="saved" title="ينحفظ تلقائياً">✓</span></form></div>
      ${hostUrl ? `<div class="hsec"><h4>تحكم من جوالك</h4><div class="row"><div class="qr sm" data-qr="${esc(hostUrl)}"></div><p class="note">صوّر الكود بجوالك عشان تشوف الأجوبة وتتحكم بدون ما تبيّن على الشاشة</p></div></div>` : ''}
      <div class="row">${btn('start', '🚀 ابدأ اللعبة', 'pri big', '')}</div>
      <div class="row">${resetBtn(s)}</div>`;
  }
  if (s.phase === 'end') return `<div class="row">${btn('resetAll', '🧹 لعبة جديدة من الصفر', 'pri big', '')}</div><div class="row">${btn('newGame', '🔁 جولة ثانية بنفس الفرق', 'off', '')}</div>`;
  const g = s.seg, d = segDef(g.id);
  let main;
  if (g.stage === 'intro') main = btn('begin', `ابدأ ${esc(d.name)} ▶`, 'pri big', 'Enter');
  else if (g.stage === 'result') main = btn('nextSeg', s.segi + 1 >= s.order.length ? 'النتيجة النهائية 🏆' : 'الفقرة التالية ⟵', 'pri big', 'Enter');
  else main = d.host(s);
  return `<div class="hsec main"><div class="htitle">${d.icon} ${esc(d.name)} <small>${g.stage === 'intro' || g.stage === 'result' ? '' : esc(d.step(s))}</small></div>${main}</div>
    <div class="hsec tools"><div class="row wrap">
      ${s.timer ? (s.timer.left != null ? btn('resume', '▶ كمّل الوقت', '', '') : btn('pause', '⏸ وقّف الوقت', '', '')) + btn('add10', '+10 ثواني', '', '') : ''}
      ${[0, 1].map((t) => `<span class="scoreadj t${t}"><b>${esc(tname(s, t))}</b>${btn('score', '−', 'mini', '', { t, d: -1 })}<b>${g.score[t]}</b>${btn('score', '+', 'mini', '', { t, d: 1 })}</span>`).join('')}
      ${btn('skipSeg', g.stage === 'result' ? 'تخطي ⏭' : 'أنهِ الفقرة ⏹', 'off', '')}
      ${resetBtn(s)}
    </div></div>`;
}

// ───────────────── الجوال ─────────────────
export function phoneView(s, pid) {
  const p = s.players[pid];
  if (!p) return null; // يعرض نموذج الانضمام
  const t = p.team;
  let body = null;
  if (s.phase === 'lobby') body = `<div class="bigmsg">أهلاً ${esc(p.name)} 👋<small>أنت في فريق <b class="t${t}">${esc(tname(s, t))}</b> — انتظر الهوست يبدأ</small></div>
    <div class="row wrap center">${teamP(s, t).map((x) => `<span class="pchip t${t}">${esc(pname(s, x))}</span>`).join('')}</div>
    <button class="btn" data-in="switch">غيّر فريقي ⇄</button>`;
  else if (s.phase === 'end') {
    const w = s.teams[0].wins === s.teams[1].wins ? -1 : s.teams[0].wins > s.teams[1].wins ? 0 : 1;
    body = `<div class="bigmsg">${w === t ? 'فزتوا! 🏆🎉' : w < 0 ? 'تعادل 🤝' : 'المرة الجاية 💪'}</div>`;
  } else {
    const g = s.seg, d = segDef(g.id);
    if (g.stage === 'intro') body = `<div class="bigmsg">${d.icon} ${esc(d.name)}<small>اسمع القوانين على الشاشة</small></div>`;
    else if (g.stage === 'result') body = `<div class="bigmsg">${g.winner === t ? 'فزتوا بالفقرة! 🏆' : g.winner < 0 ? 'تعادل' : 'خسرتوها… الجاية لكم'}</div>`;
    else body = d.phone(s, pid);
    if (!body) body = `<div class="bigmsg">تابع الشاشة 👀<small>${esc(d.name)}</small></div>`;
  }
  return `<div class="phead t${t}bg"><b>${esc(p.name)}</b><span>${esc(tname(s, t))}</span>${s.seg ? `<em>${s.seg.score[t]}</em>` : ''}</div><div class="pbody">${body}</div>`;
}
