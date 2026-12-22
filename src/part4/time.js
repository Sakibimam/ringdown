// Time helpers: parse what a NOC lead types ("now", "-25m", "09:12",
// "2026-12-22 09:12") in the viewer's IANA time zone, and format back.
// Pure JS on Intl; no dependencies.
const MIN = 60000;

function parts(ms, tz) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  return Object.fromEntries(f.formatToParts(new Date(ms)).filter((p) => p.type !== 'literal').map((p) => [p.type, Number(p.value)]));
}

// Wall-clock minus UTC at this instant, in ms.
function offsetMs(ms, tz) {
  const p = parts(ms, tz);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}

export function validZone(tz) {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}

/** Wall-clock fields in tz -> UTC ms. Re-checks the offset once to land on the right side of a DST change. */
export function zonedToMs(y, mo, d, h, mi, tz) {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let t = guess - offsetMs(guess, tz);
  t = guess - offsetMs(t, tz);
  return t;
}

export function formatLocal(iso, tz = 'UTC') {
  if (!iso) return '';
  const p = parts(Date.parse(iso), tz);
  const two = (n) => String(n).padStart(2, '0');
  return `${p.year}-${two(p.month)}-${two(p.day)} ${two(p.hour)}:${two(p.minute)}`;
}

/** "2026-12-22 09:12 EST": display form, the zone always named. */
export function formatZoned(iso, tz = 'UTC') {
  if (!iso) return '';
  const name = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' }).formatToParts(new Date(iso)).find((p) => p.type === 'timeZoneName')?.value;
  return `${formatLocal(iso, tz)} ${name}`;
}

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const ISO_INSTANT = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z/g;
/** Receipts are hash-chained text and cannot be rewritten, so old ones are cleaned on display: instants in the site zone, "area(s)" as a real plural. */
export function humanize(text, tz = 'UTC') {
  return String(text ?? '')
    .replace(ISO_INSTANT, (m) => formatZoned(m, tz))
    .replace(/\b(\d+) (\w+?)\((s|es|ies)\)/g, (_, n, w, end) => (n === '1' ? `1 ${w}` : `${n} ${end === 'ies' ? `${w.slice(0, -1)}ies` : `${w}${end}`}`));
}

/** "America/New_York (UTC-05:00)": the zone notation 4.9(h)(2)(iv) asks for. */
export function zoneLabel(iso, tz = 'UTC') {
  const off = offsetMs(Date.parse(iso), tz) / MIN;
  const sign = off < 0 ? '-' : '+';
  const a = Math.abs(off);
  return `${tz} (UTC${sign}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')})`;
}

const REL = /^-\s*(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?$/i;

/**
 * Returns { iso } or { error }. Forms: "" or "now"; "-25m", "-1h30m" (before relativeTo,
 * default now); "HH:MM" (today in tz, or yesterday when that would be in the future);
 * "YYYY-MM-DD HH:MM"; an ISO instant with Z or an offset.
 */
export function parseWhen(text, { tz = 'UTC', now = new Date(), relativeTo = null } = {}) {
  const s = String(text ?? '').trim();
  if (s === '' || /^now$/i.test(s)) return { iso: now.toISOString() };
  const rel = REL.exec(s);
  if (rel && (rel[1] || rel[2])) {
    const base = relativeTo ? Date.parse(relativeTo) : now.getTime();
    return { iso: new Date(base - ((Number(rel[1] || 0) * 60) + Number(rel[2] || 0)) * MIN).toISOString() };
  }
  if (!validZone(tz)) return { error: `unknown time zone ${tz}` };
  let m = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (m) {
    const [h, mi] = [Number(m[1]), Number(m[2])];
    if (h > 23 || mi > 59) return { error: `not a time of day: ${s}` };
    const p = parts(now.getTime(), tz);
    let t = zonedToMs(p.year, p.month, p.day, h, mi, tz);
    if (t > now.getTime() + 5 * MIN) t = zonedToMs(p.year, p.month, p.day - 1, h, mi, tz);
    return { iso: new Date(t).toISOString() };
  }
  m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})$/.exec(s);
  if (m) {
    const [y, mo, d, h, mi] = m.slice(1).map(Number);
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return { error: `not a date and time: ${s}` };
    return { iso: new Date(zonedToMs(y, mo, d, h, mi, tz)).toISOString() };
  }
  if (/^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/.test(s) && !Number.isNaN(Date.parse(s))) {
    return { iso: new Date(s).toISOString() };
  }
  return { error: `could not read time "${s.slice(0, 40)}": use now, -25m, 09:12 or 2026-12-22 09:12` };
}
