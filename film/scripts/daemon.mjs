// Long-lived CDP driver for ONE owned tab. HTTP on 127.0.0.1:9777. Records screencast frames + a timeline.
import http from 'node:http';
import fs from 'node:fs';
import { open, sleep } from './cdp.mjs';
const t = await open();
const kids = new Map(); // sessionId -> url
t.on((d) => {
  if (d.method === 'Target.attachedToTarget') { kids.set(d.params.sessionId, d.params.targetInfo.url); t.raw('Runtime.enable', {}, d.params.sessionId).catch(() => {}); }
  if (d.method === 'Target.detachedFromTarget') kids.delete(d.params.sessionId);
});
await t.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
await t.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1.5, mobile: false });
await t.raw('Target.activateTarget', { targetId: t.tid });
const CUR = `(()=>{if(window.__cur)return;const d=document.createElement('div');d.id='__cur';d.style.cssText='position:fixed;left:0;top:0;width:28px;height:28px;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px)';d.innerHTML='<svg width="28" height="28" viewBox="0 0 28 28"><path d="M3 2 L3 21 L8 16.5 L11.5 24 L15 22.5 L11.5 15 L18 15 Z" fill="#111" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>';document.documentElement.appendChild(d);window.__cur=(x,y)=>{d.style.transform='translate('+x+'px,'+y+'px)'};window.__ripple=(x,y)=>{const r=document.createElement('div');r.style.cssText='position:fixed;left:'+(x-18)+'px;top:'+(y-18)+'px;width:36px;height:36px;border-radius:50%;border:3px solid #2563eb;z-index:2147483646;pointer-events:none;transition:all .45s ease-out;opacity:.9';document.documentElement.appendChild(r);requestAnimationFrame(()=>{r.style.transform='scale(1.8)';r.style.opacity='0'});setTimeout(()=>r.remove(),600)}})()`;
await t.send('Page.addScriptToEvaluateOnNewDocument', { source: CUR });
let pos = { x: 640, y: 360 };
t.on((d) => { if (d.method === 'Page.screencastFrame') { t.send('Page.screencastFrameAck', { sessionId: d.params.sessionId }).catch(() => {}); if (rec) { const i = rec.n++; fs.writeFileSync(rec.dir + '/f' + String(i).padStart(6, '0') + '.jpg', Buffer.from(d.params.data, 'base64')); rec.frames.push({ i, t: d.params.metadata.timestamp }); } } });
let rec = null; let tl = []; let t0 = 0;
const now = () => Date.now() - t0;
async function evalIn(frame, expr) {
  let sid; if (frame === 'app') { for (const s of kids.keys()) { const h = await t.raw('Runtime.evaluate', { expression: 'location.href', returnByValue: true }, s).catch(() => null); if (h && String(h.result && h.result.value).includes('0489ba53')) sid = s; } if (!sid) throw new Error('app frame not attached'); }
  const r = sid ? await t.raw('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, sid) : await t.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300));
  return r.result.value;
}
async function cur(x, y) { await t.send('Runtime.evaluate', { expression: 'window.__cur&&window.__cur(' + x + ',' + y + ')' }).catch(() => {}); }
async function move(x, y, ms = 380) {
  const n = Math.max(2, Math.round(ms / 16)); const sx = pos.x, sy = pos.y;
  for (let i = 1; i <= n; i++) { const k = i / n, e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; const px = sx + (x - sx) * e, py = sy + (y - sy) * e;
    await t.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py }); await cur(px, py); await sleep(16); }
  pos = { x, y };
}
async function click(x, y) {
  await move(x, y); await sleep(120);
  await t.send('Runtime.evaluate', { expression: 'window.__ripple&&window.__ripple(' + x + ',' + y + ')' }).catch(() => {});
  await t.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await sleep(70);
  await t.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}
// find element by visible text; returns absolute viewport centre
const FIND = (text, sel, nth, off, within) => `(()=>{const T=${JSON.stringify(text)},S=${JSON.stringify(sel||'button,a,[role=button],[role=tab],label,input,textarea,[role=option],[role=combobox],summary,span,div,h1,h2,h3,p,li')},N=${nth||0};const vis=e=>{const r=e.getBoundingClientRect();return r.width>2&&r.height>2&&(${off?'true':'r.bottom>0&&r.top<innerHeight'})};const R=${within?`document.querySelector(${JSON.stringify(within)})||document`:'document'};let m=[...R.querySelectorAll(S)].filter(e=>vis(e)&&((e.innerText||e.value||e.getAttribute('aria-label')||e.placeholder||'').trim()===T));if(!m.length)m=[...R.querySelectorAll(S)].filter(e=>vis(e)&&((e.innerText||e.value||e.getAttribute('aria-label')||e.placeholder||'').trim().includes(T)));m.sort((a,b)=>(a.innerText||'').length-(b.innerText||'').length);const e=m[N];if(!e)return null;const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height,l:r.left,t:r.top}})()`;
async function find(frame, text, sel, nth, off, within) {
  const r = await evalIn(frame, FIND(text, sel, nth, off, within)); if (!r) return null;
  if (frame === 'app') { const o = await evalIn('top', `(()=>{const f=[...document.querySelectorAll('iframe')].find(i=>i.src.includes('0489ba53'));if(!f)return null;const r=f.getBoundingClientRect();return {x:r.left,y:r.top}})()`); if (!o) return null; r.x += o.x; r.y += o.y; r.l += o.x; r.t += o.y; }
  return r;
}
async function wheel(x, y, dy, steps = 12) { await move(x, y, 200); for (let i = 0; i < steps; i++) { await t.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: dy / steps }); await sleep(30); } }
async function type(text, ms = 45) { for (const ch of text) { await t.send('Input.insertText', { text: ch }); await sleep(ms + Math.random() * 25); } }
async function key(k) { const m = { Enter: 13, Tab: 9, Backspace: 8, Escape: 27 }[k]; await t.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, windowsVirtualKeyCode: m, code: k }); await t.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, windowsVirtualKeyCode: m, code: k }); }
async function recStart(dir) {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); rec = { dir, n: 0, frames: [] }; t0 = Date.now(); tl = [];
  await t.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
}
async function recStop() { await t.send('Page.stopScreencast'); const r = rec; rec = null; fs.writeFileSync(r.dir + '/frames.json', JSON.stringify({ frames: r.frames, timeline: tl })); return { n: r.n, dur: r.frames.length ? r.frames.at(-1).t - r.frames[0].t : 0 }; }
const routes = {
  async shot({ path, clip }) { const r = await t.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) }); fs.writeFileSync(path, Buffer.from(r.data, 'base64')); return path; },
  async nav({ url, wait = 6000 }) { await t.raw('Target.activateTarget', { targetId: t.tid }); await t.send('Page.navigate', { url }); await sleep(wait); pos = { x: pos.x, y: pos.y }; await cur(pos.x, pos.y); return url; },
  async eval({ frame = 'top', expr }) { return evalIn(frame, expr); },
  async find({ frame = 'top', text, sel, nth, off, within }) { return find(frame, text, sel, nth, off, within); },
  async click({ x, y }) { await click(x, y); return pos; },
  async clicktext({ frame = 'top', text, sel, nth, dx = 0, dy = 0, within }) { const r = await find(frame, text, sel, nth, false, within); if (!r) throw new Error('not found: ' + text); await click(r.x + dx, r.y + dy); return r; },
  async hover({ x, y, ms }) { await move(x, y, ms); return pos; },
  async hovertext({ frame = 'app', text, sel, nth }) { const r = await find(frame, text, sel, nth); if (!r) throw new Error('not found: ' + text); await move(r.x, r.y); return r; },
  async type({ text, ms }) { await type(text, ms); return 'ok'; },
  async key({ k }) { await key(k); return 'ok'; },
  async wheel({ x = 640, y = 400, dy, steps }) { await wheel(x, y, dy, steps); return 'ok'; },
  async scrollto({ text, sel, nth, top = 120, steps = 20 }) { const r = await find('top', text, sel || '*', nth, true); if (!r) throw new Error('scrollto not found: ' + text); const dy = r.t - top; if (Math.abs(dy) > 2) await wheel(600, 420, dy, Math.max(6, Math.min(steps, Math.round(Math.abs(dy) / 40)))); await sleep(700); return { dy, t: r.t }; },
  async field({ label }) { const r = await evalIn('top', `(()=>{const T=${JSON.stringify(label)};const i=[...document.querySelectorAll('input,textarea')].find(e=>e.labels&&e.labels[0]&&e.labels[0].innerText.trim().startsWith(T));if(!i)return null;const r=i.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`); if (!r) throw new Error('field not found: ' + label); await click(r.x, r.y); return r; },
  async frames() { return [...kids.values()].map((u) => u.slice(0, 90)); },
  async front() { await t.raw('Target.activateTarget', { targetId: t.tid }); return 'ok'; },
  async recstart({ dir }) { await recStart(dir); return 'rec'; },
  async recstop() { return recStop(); },
  async mark({ name }) { tl.push({ name, ms: now(), t: rec && rec.frames.length ? rec.frames.at(-1).t : null }); return tl.length; },
  async sleep({ ms }) { await sleep(ms); return 'ok'; },
  async quit() { setTimeout(() => process.exit(0), 100); return 'bye'; },
};
http.createServer(async (rq, rs) => {
  let b = ''; for await (const c of rq) b += c;
  try { const r = await routes[rq.url.slice(1)](b ? JSON.parse(b) : {}); rs.end(JSON.stringify({ ok: true, r })); }
  catch (e) { rs.statusCode = 500; rs.end(JSON.stringify({ ok: false, e: String(e.message || e) })); }
}).listen(9777, '127.0.0.1', () => console.log('daemon up', t.tid));
