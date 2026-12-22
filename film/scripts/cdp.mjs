// Minimal CDP client for one owned tab in the deepsurge profile (port 9396). Never touches other tabs.
import fs from 'node:fs';
const PORT = process.env.CDP_PORT || 9396;
const PIN = '/tmp/ringdown-film-tab.txt';
export async function open() {
  const v = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
  const ws = new WebSocket(v.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pend = new Map(); const handlers = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { const { res, rej } = pend.get(d.id); pend.delete(d.id); d.error ? rej(new Error(d.error.message)) : res(d.result); }
    else if (d.method) handlers.forEach((h) => h(d));
  };
  const raw = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; const to = setTimeout(() => { pend.delete(i); rej(new Error('cdp timeout ' + method)); }, 20000); pend.set(i, { res: (v) => { clearTimeout(to); res(v); }, rej: (e) => { clearTimeout(to); rej(e); } }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
  let tid = fs.existsSync(PIN) ? fs.readFileSync(PIN, 'utf8').trim() : null;
  const targets = (await raw('Target.getTargets')).targetInfos;
  if (!tid || !targets.find((t) => t.targetId === tid)) {
    tid = (await raw('Target.createTarget', { url: 'about:blank' })).targetId;
    fs.writeFileSync(PIN, tid);
  }
  const { sessionId } = await raw('Target.attachToTarget', { targetId: tid, flatten: true });
  const send = (m, p) => raw(m, p, sessionId);
  const on = (h) => handlers.push((d) => d.sessionId === sessionId && h(d));
  await send('Page.enable'); await send('Runtime.enable');
  return { send, on, tid, raw, close: () => ws.close() };
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
