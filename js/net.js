// اتصال لحظي بين الشاشة والجوالات عبر قنوات Supabase Realtime (بث فقط، بدون قاعدة بيانات)
const SB_URL = 'https://ndivzngrcfqasrrnbqpc.supabase.co';
const SB_KEY = 'sb_publishable_MTvYpnPzklb7ZXlTWj15VA_6vOChQQ0';

let client = null;
function sb() {
  if (!client) client = window.supabase.createClient(SB_URL, SB_KEY, { realtime: { params: { eventsPerSecond: 30 } } });
  return client;
}

const EVENTS = ['state', 'cmd', 'input', 'hello', 'sync', 'buzz'];

export function connect(code, handlers) {
  const ch = sb().channel('sabla-' + code, { config: { broadcast: { self: false, ack: false } } });
  for (const ev of EVENTS) ch.on('broadcast', { event: ev }, (msg) => handlers[ev] && handlers[ev](msg.payload));
  let ready = false; const queue = [];
  ch.subscribe((status) => {
    ready = status === 'SUBSCRIBED';
    handlers.status && handlers.status(status);
    if (ready) while (queue.length) ch.send(queue.shift());
  });
  return {
    send(event, payload) {
      const m = { type: 'broadcast', event, payload };
      if (ready) ch.send(m); else { queue.push(m); if (queue.length > 50) queue.shift(); }
    },
    get ready() { return ready; },
  };
}
