// أدوات واجهة مشتركة: رسم بدون وميض، المؤقتات، QR، الأحداث، الكونفيتي
import * as S from './sfx.js?v=10';

export const clock = { off: 0, timer: null, tv: false };
const seenKeys = new WeakMap();

export function morph(el, html) {
  const prev = seenKeys.get(el) || new Set();
  // الزر المركّز عليه ما يتحدث في idiomorph — نشيل التركيز ونرجعه بعد الرسم (للريموت)
  const hadAnim = new Set([...el.querySelectorAll('[key].anim')].map((n) => n.getAttribute('key')));
  const act = document.activeElement; let sig = null;
  if (act && act.tagName === 'BUTTON' && el.contains(act)) { sig = [act.dataset.cmd, act.dataset.in, act.dataset.a]; act.blur(); }
  window.Idiomorph.morph(el, html, { morphStyle: 'innerHTML', ignoreActiveValue: true });
  if (sig && clock.tv) { const b = [...el.querySelectorAll('button')].find((x) => x.dataset.cmd === sig[0] && x.dataset.in === sig[1] && x.dataset.a === sig[2]); if (b) b.focus({ preventScroll: true }); }
  const next = new Set();
  el.querySelectorAll('[key]').forEach((n) => {
    const k = n.getAttribute('key'); next.add(k);
    if (!prev.has(k)) { n.classList.remove('anim'); void n.offsetWidth; n.classList.add('anim'); }
    else if (hadAnim.has(k)) n.classList.add('anim'); // نخلي الحركة على حالتها (ما ترجع تظهر بعد ما اختفت)
  });
  seenKeys.set(el, next);
  drawQRs(el);
  updateTimers();
}

function drawQRs(root) {
  root.querySelectorAll('[data-qr]').forEach((n) => {
    const url = n.getAttribute('data-qr');
    if (n.dataset.done === url) return;
    const q = window.qrcode(0, 'M'); q.addData(url); q.make();
    n.innerHTML = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    n.dataset.done = url;
  });
}

const fmt = (ms) => { const t = Math.ceil(Math.max(0, ms) / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
let lastSec = null;
export function updateTimers() {
  const nowTv = Date.now() - clock.off;
  const T = clock.timer;
  const leftG = T ? (T.left != null ? T.left : T.end - nowTv) : 0;
  document.querySelectorAll('.tmr').forEach((n) => {
    let left;
    if (n.dataset.timer) left = leftG;
    else if (n.dataset.end) left = Number(n.dataset.end) - nowTv;
    else left = Number(n.dataset.left || 0);
    const tx = fmt(left); if (n.textContent !== tx) n.textContent = tx;
    n.classList.toggle('low', left <= 10000 && left > 0);
    n.classList.toggle('zero', left <= 0);
  });
  document.querySelectorAll('.bar').forEach((n) => {
    let left, dur;
    if (n.dataset.timer) { left = leftG; dur = T ? T.dur : 1; }
    else { left = n.dataset.end ? Number(n.dataset.end) - nowTv : Number(n.dataset.left || 0); dur = Number(n.dataset.dur || 1); }
    n.style.setProperty('--p', Math.max(0, Math.min(1, left / dur)).toFixed(4));
    n.classList.toggle('low', left <= 10000);
  });
  // صوت العد التنازلي على الشاشة فقط
  if (clock.tv) {
    let ms = null;
    if (T && T.left == null) ms = T.end - nowTv;
    const act = document.querySelector('.clockcard.active .tmr[data-end]');
    if (act) ms = Number(act.dataset.end) - nowTv;
    if (ms != null && ms > 0 && ms <= 10000) {
      const sec = Math.ceil(ms / 1000);
      if (sec !== lastSec) { lastSec = sec; S.play(sec <= 3 ? 'urgent' : sec % 2 ? 'tick' : 'tock'); }
    } else lastSec = null;
  }
}
(function loop() { updateTimers(); requestAnimationFrame(loop); })();

export function bindEvents(root, { cmd, input }) {
  root.addEventListener('click', (e) => {
    S.unlock();
    const sb = e.target.closest('.signbtn');
    if (sb) { const f = sb.closest('form'); f.dataset.sign = sb.dataset.sign; f.querySelectorAll('.signbtn').forEach((b) => b.classList.toggle('on', b === sb)); return; }
    const c = e.target.closest('[data-cmd]');
    if (c && cmd) { e.preventDefault(); cmd(c.dataset.cmd, c.dataset.a ? JSON.parse(c.dataset.a) : {}); return; }
    const i = e.target.closest('[data-in]');
    if (i && input && !i.disabled) { e.preventDefault(); if (navigator.vibrate) navigator.vibrate(i.dataset.in === 'buzz' ? 80 : 20); input(i.dataset.in, i.dataset.a ? JSON.parse(i.dataset.a) : {}); }
  });
  // حفظ تلقائي: أي تعديل في خانة data-autosave يرسل على طول (بدون زر حفظ)
  const sendForm = (f) => {
    if (!f || !f.dataset.cmdform || !cmd) return;
    const data = Object.fromEntries(new FormData(f).entries());
    if (Object.values(data).some((v) => String(v).trim() === '')) return;
    const key = JSON.stringify(data); if (f.dataset.last === key) return; f.dataset.last = key;
    cmd(f.dataset.cmdform, Object.assign({}, f.dataset.extra ? JSON.parse(f.dataset.extra) : {}, data));
    const ok = f.querySelector('.saved'); if (ok) { ok.classList.remove('flash'); void ok.offsetWidth; ok.classList.add('flash'); }
  };
  const timers = new WeakMap();
  root.addEventListener('input', (e) => {
    const inp = e.target; if (!inp.matches || !inp.matches('[data-autosave]')) return;
    const f = inp.form; clearTimeout(timers.get(f));
    timers.set(f, setTimeout(() => sendForm(f), 300));
  });
  root.addEventListener('change', (e) => { const inp = e.target; if (inp.matches && inp.matches('[data-autosave]')) { clearTimeout(timers.get(inp.form)); sendForm(inp.form); } });
  root.addEventListener('focusout', (e) => { const inp = e.target; if (inp.matches && inp.matches('[data-autosave]')) { clearTimeout(timers.get(inp.form)); sendForm(inp.form); } });
  root.addEventListener('submit', (e) => {
    const f = e.target; e.preventDefault();
    const data = Object.fromEntries(new FormData(f).entries());
    if (f.querySelector('[data-autosave]')) { sendForm(f); const a = document.activeElement; if (a && f.contains(a)) a.blur(); return; }
    if (f.dataset.cmdform && cmd) { cmd(f.dataset.cmdform, Object.assign({}, f.dataset.extra ? JSON.parse(f.dataset.extra) : {}, data)); f.querySelectorAll('input[name="text"]').forEach((x) => (x.value = '')); }
    else if (f.dataset.inform && input) {
      if (f.dataset.sign && data.v !== undefined && data.v !== '') data.v = Number(data.v) * Number(f.dataset.sign);
      if (data.v === '') return;
      input(f.dataset.inform, data);
      if (f.dataset.inform === 'hint') f.querySelectorAll('input').forEach((x) => (x.value = ''));
    }
  });
}

// كونفيتي احتفالي
export function confetti(ms = 3500) {
  const cv = document.createElement('canvas'); cv.className = 'confetti'; document.body.appendChild(cv);
  const c = cv.getContext('2d'); const W = (cv.width = innerWidth), H = (cv.height = innerHeight);
  const cols = ['#ffc94d', '#ff4f64', '#21d4a0', '#ffffff', '#8b7bff'];
  const ps = Array.from({ length: 220 }, () => ({ x: Math.random() * W, y: -20 - Math.random() * H * 0.5, vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 4, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3, w: 6 + Math.random() * 8, h: 8 + Math.random() * 10, col: cols[Math.floor(Math.random() * cols.length)] }));
  const t0 = performance.now();
  (function fr(t) {
    c.clearRect(0, 0, W, H);
    for (const p of ps) { p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.r += p.vr; c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.fillStyle = p.col; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); c.restore(); }
    if (t - t0 < ms) requestAnimationFrame(fr); else cv.remove();
  })(t0);
}

export function baseUrl() { return location.href.replace(/[^/]*(\?.*)?(#.*)?$/, ''); }
