// CSV import for the PSAP directory and the provider's service areas.
// Pure: validates every row, reports every problem with its line number, and
// saves nothing; the service writes only when a file has zero errors.
export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  const s = String(text || '').replace(/\r\n/g, '\n');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows.filter((r) => r.some((c) => c.trim() !== ''));
  if (!header) return [];
  const keys = header.map((h) => h.trim());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}

const ID = /^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const clean = (v, max) => String(v ?? '').trim().slice(0, max);
const digits = (s) => s.replace(/\D/g, '');

export const PSAP_HEADER = 'id,name,county,state,kind,contactName,phone,email,contactConfirmedAt';
export const AREA_HEADER = 'id,name,serviceType,subscribers,psapIds,jiraLabel';
const REQUIRED = { psaps: ['id', 'name', 'kind'], areas: ['id', 'name', 'serviceType', 'subscribers'] };

function psapRow(row, now) {
  const errors = [];
  const v = {
    id: clean(row.id, 40), name: clean(row.name, 120), county: clean(row.county, 80), state: clean(row.state, 2).toUpperCase(),
    kind: clean(row.kind, 3), contactName: clean(row.contactName, 80), phone: clean(row.phone, 40), email: clean(row.email, 120).toLowerCase(),
    contactConfirmedAt: null,
  };
  if (!ID.test(v.id)) errors.push('id must be 2 to 40 lowercase letters, digits or hyphens');
  if (!v.name) errors.push('name is required');
  if (!['911', '988'].includes(v.kind)) errors.push('kind must be 911 or 988');
  if (v.state && !/^[A-Z]{2}$/.test(v.state)) errors.push('state must be a two-letter code');
  if (v.phone && digits(v.phone).length < 10) errors.push('phone needs at least 10 digits');
  if (v.email && !EMAIL.test(v.email)) errors.push('email is not valid');
  const raw = clean(row.contactConfirmedAt, 40);
  if (raw) {
    const t = Date.parse(raw);
    if (Number.isNaN(t)) errors.push('contactConfirmedAt is not a valid date');
    else if (t > now.getTime() + 60000) errors.push('contactConfirmedAt is in the future');
    else v.contactConfirmedAt = new Date(t).toISOString();
  }
  return { value: v, errors };
}

function areaRow(row, known) {
  const errors = [];
  const subscribers = Number(String(row.subscribers ?? '').replace(/[,\s]/g, ''));
  const v = {
    id: clean(row.id, 40), name: clean(row.name, 120), serviceType: clean(row.serviceType, 12).toLowerCase(), subscribers,
    psapIds: [...new Set(String(row.psapIds ?? '').split(/[;\s]+/).map((s) => s.trim()).filter(Boolean))],
    jiraLabel: clean(row.jiraLabel, 60),
  };
  if (!ID.test(v.id)) errors.push('id must be 2 to 40 lowercase letters, digits or hyphens');
  if (!v.name) errors.push('name is required');
  if (!['voip', 'cable', 'wireline'].includes(v.serviceType)) errors.push('serviceType must be voip, cable or wireline');
  if (!Number.isInteger(subscribers) || subscribers < 1 || subscribers > 50000000) errors.push('subscribers must be a whole number from 1 to 50,000,000');
  for (const p of v.psapIds) if (!known.has(p)) errors.push(`psapIds names ${p}, which is not in the PSAP directory`);
  return { value: v, errors };
}

/** type: 'psaps' | 'areas'. known: Set of PSAP ids already in the directory (areas only). */
export function parseDirectory(type, text, { now = new Date(), known = new Set() } = {}) {
  const body = String(text || '').trim();
  if (!body) return { rows: [], errors: ['the import is empty: paste a CSV with a header row'] };
  const records = parseCsv(body);
  const header = Object.keys(records[0] || {});
  const missing = REQUIRED[type].filter((c) => !header.includes(c));
  if (!records.length || missing.length) {
    return { rows: [], errors: [missing.length ? `header is missing: ${missing.join(', ')} (expected ${type === 'psaps' ? PSAP_HEADER : AREA_HEADER})` : 'no data rows below the header'] };
  }
  const seen = new Set();
  const rows = records.map((rec, i) => {
    const line = i + 2;
    const { value, errors } = type === 'psaps' ? psapRow(rec, now) : areaRow(rec, known);
    if (value.id && seen.has(value.id)) errors.push(`duplicate id ${value.id} in this file`);
    seen.add(value.id);
    return { line, value, errors };
  });
  return { rows, errors: rows.flatMap((r) => r.errors.map((e) => `line ${r.line}: ${e}`)) };
}
