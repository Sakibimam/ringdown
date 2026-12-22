
import fs from 'node:fs';
export const call = async (r, b = {}) => { const res = await fetch('http://127.0.0.1:9777/' + r, { method: 'POST', body: JSON.stringify(b) }); const j = await res.json(); if (!j.ok) throw new Error(r + ': ' + j.e); return j.r; };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const ev = (expr, frame = 'top') => call('eval', { frame, expr });
export const has = async (t) => ev('document.body.innerText.includes(' + JSON.stringify(t) + ')');
export const waitText = async (t, ms = 30000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await has(t)) return true; } catch {} await sleep(400); } throw new Error('timeout text: ' + t); };
export const shot = (n) => call('shot', { path: '/tmp/rd/' + n + '.png' });
export const sel = (n) => ev('document.activeElement&&document.activeElement.select&&document.activeElement.select()');
