// FCC Part 4 duty engine. Pure and deterministic: same outage record, same
// directory, same clock, same answer. No Forge imports, no I/O.
//
// Rules implemented (text quoted from the eCFR snapshot in rules/): 47 CFR
// 4.9(a) cable, (f) wireline, (g) interconnected VoIP, (h) 911 special facility
// notice, (i) 988 special facility notice; thresholds from 4.5(e) and (f).
//
// Three-valued logic: a limb of a rule is met | pending | unknown | no.
// pending = would be met if the outage simply continues; unknown = a fact
// nobody has recorded. Neither pending nor unknown ever produces "not
// reportable": the duty is emitted as provisional with its clock already
// running from discovery. Only a recorded "no" (or an ended outage that fell
// short) removes a duty.
import { CLAUSES } from './clauses.js';

const MIN = 60000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export const USER_MINUTE_THRESHOLD = 900000;
export const DURATION_THRESHOLD_MIN = 30;
export const CONTACT_MAX_AGE_DAYS = 365;
export const SERVICE_TYPES = ['voip', 'cable', 'wireline'];
export const SERVICE_LABEL = { voip: 'Interconnected VoIP', cable: 'Cable', wireline: 'Wireline' };
export const FACTS = ['affects911', 'affects988', 'specialOffices'];
export const FACT_VALUES = ['yes', 'no', 'unknown'];

const and = (...s) => (s.includes('no') ? 'no' : s.includes('unknown') ? 'unknown' : s.includes('pending') ? 'pending' : 'met');
const or = (...s) => (s.includes('met') ? 'met' : s.includes('unknown') ? 'unknown' : s.includes('pending') ? 'pending' : 'no');
const fact = (v) => ({ yes: 'met', no: 'no' })[v] || 'unknown';
const iso = (ms) => new Date(ms).toISOString();

/** Live user-minute meter. endAt null = outage still running at `now`. */
export function meter({ subscribers, startAt, endAt = null, now }) {
  const start = Date.parse(startAt);
  const end = endAt ? Date.parse(endAt) : now.getTime();
  const durationMin = Math.max(0, (end - start) / MIN);
  const userMinutes = subscribers * durationMin;
  const crossesAt = subscribers > 0 ? iso(start + Math.ceil(USER_MINUTE_THRESHOLD / subscribers) * MIN) : null;
  const reportableAt = crossesAt ? iso(Math.max(Date.parse(crossesAt), start + DURATION_THRESHOLD_MIN * MIN)) : null;
  return {
    subscribers, durationMin, userMinutes: Math.floor(userMinutes), threshold: USER_MINUTE_THRESHOLD,
    crossed: userMinutes >= USER_MINUTE_THRESHOLD, crossesAt, reportableAt,
    pct: Math.min(1, userMinutes / USER_MINUTE_THRESHOLD),
  };
}

// A rule limb: parts are [{ state, why }]; why explains any part that is not met.
const limb = (spec, afterMin, parts) => ({
  ...spec, afterMin, state: and(...parts.map((p) => p.state)),
  why: parts.filter((p) => p.state !== 'met' && p.state !== 'no').map((p) => p.why),
});

function fccLimbs(outage, m, ended) {
  const f = outage.facts || {};
  const duration = {
    state: m.durationMin >= DURATION_THRESHOLD_MIN ? 'met' : ended ? 'no' : 'pending',
    why: 'the outage has not yet lasted 30 minutes',
  };
  const minutes = {
    state: m.crossed ? 'met' : ended ? 'no' : 'pending',
    why: `user-minutes have not yet reached ${USER_MINUTE_THRESHOLD.toLocaleString('en-US')}`,
  };
  const facility = {
    state: or(fact(f.affects911), fact(f.affects988)),
    why: 'whether a 911 or 988 special facility is affected is not yet known',
  };
  const offices = { state: fact(f.specialOffices), why: 'whether special offices and facilities are affected is not yet known' };
  const completeLoss = { state: outage.completeLoss ? 'met' : 'no', why: '' };
  if (outage.serviceType === 'voip') {
    return [
      limb({ id: 'voip911', ...CLAUSES.voip911 }, 240, [duration, facility]),
      limb({ id: 'voipUserMinutes', ...CLAUSES.voipUserMinutes }, 24 * 60, [duration, minutes, completeLoss]),
      limb({ id: 'voipSpecialOffices', ...CLAUSES.voipSpecialOffices }, 24 * 60, [duration, offices]),
    ];
  }
  const c = CLAUSES[outage.serviceType];
  return [
    limb({ id: 'facility', ...c.facility }, 120, [duration, facility]),
    limb({ id: 'specialOffices', ...c.specialOffices }, 120, [duration, offices]),
    limb({ id: 'userMinutes', ...c.userMinutes }, 120, [duration, minutes]),
  ];
}

function fccObligations(outage, limbs, discoveredMs) {
  const live = limbs.filter((l) => l.state !== 'no');
  if (!live.length) return [];
  const first = live.reduce((a, b) => (b.afterMin < a.afterMin ? b : a));
  const firm = live.filter((l) => l.state === 'met').reduce((a, b) => (!a || b.afterMin < a.afterMin ? b : a), null);
  const provisional = first.state !== 'met';
  const why = first.why.join('; ');
  const base = (id, kind, afterMs, clause, clauseText, extra = {}) => ({
    id, kind, clause, clauseText, dueAt: iso(discoveredMs + afterMs), provisional,
    provisionalReason: provisional ? why : null, target: { type: 'fcc', label: 'FCC (NORS)' }, ...extra,
  });
  const out = [base('FCC_NOTIFICATION', 'FCC_NOTIFICATION', first.afterMin * MIN, first.clause, first.text, {
    alsoUnder: live.filter((l) => l !== first).map((l) => l.clause),
    firmDueAt: firm ? iso(discoveredMs + firm.afterMin * MIN) : null,
  })];
  if (outage.serviceType === 'voip') {
    out.push(base('FCC_FINAL', 'FCC_FINAL', 30 * DAY, CLAUSES.voipFinal.clause, CLAUSES.voipFinal.text));
  } else {
    const c = CLAUSES[outage.serviceType];
    out.push(base('FCC_INITIAL', 'FCC_INITIAL', 72 * HOUR, c.initial.clause, c.initial.text));
    out.push(base('FCC_FINAL', 'FCC_FINAL', 30 * DAY, c.final.clause, c.final.text));
  }
  return out;
}

export function contactFreshness(psap, now) {
  const at = psap.contactConfirmedAt ? Date.parse(psap.contactConfirmedAt) : null;
  if (at == null) return { stale: true, ageDays: null, dueAt: null, daysLeft: null, label: 'never confirmed' };
  const dueMs = at + CONTACT_MAX_AGE_DAYS * DAY;
  const daysLeft = Math.floor((dueMs - now.getTime()) / DAY);
  return {
    stale: now.getTime() >= dueMs, ageDays: Math.floor((now.getTime() - at) / DAY), dueAt: iso(dueMs), daysLeft,
    label: now.getTime() >= dueMs ? `confirmed ${Math.floor((now.getTime() - at) / DAY)} days ago` : `confirmed, ${daysLeft} days left`,
  };
}

const psapKindClauses = (kind) => (kind === '988' ? CLAUSES.psap988 : CLAUSES.psap911);

/**
 * outage: the stored record. areas/psaps: Map id -> record. notifications: logged by humans.
 * Returns the full duty picture; nothing here writes.
 */
/**
 * Base forfeiture for late 911 centre notices, FCC 23-81 para. 49 (a proposed formula, not a final penalty):
 * $10,000 per PSAP for the first 500, $5,000 for the next 500, $1,000 for each one after.
 */
export const EXPOSURE_CITE = 'FCC 23-81 para. 49 (proposed base forfeiture)';
export function psapForfeiture(n) {
  return 10000 * Math.min(n, 500) + 5000 * Math.min(Math.max(n - 500, 0), 500) + 1000 * Math.max(n - 1000, 0);
}

export function assessOutage(outage, { areas, psaps, notifications = [], now }) {
  const ended = Boolean(outage.endAt);
  const discoveredMs = Date.parse(outage.discoveredAt);
  const rows = outage.areaIds.map((id) => areas.get(id)).filter(Boolean);
  const subscribers = rows.reduce((n, a) => n + a.subscribers, 0);
  const m = meter({ subscribers, startAt: outage.startAt, endAt: outage.endAt, now });
  const f = outage.facts || {};
  const warnings = [];
  if (rows.length < outage.areaIds.length) warnings.push('Some affected areas are no longer in the directory.');

  const durationState = m.durationMin >= DURATION_THRESHOLD_MIN ? 'met' : ended ? 'no' : 'pending';
  const durationWhy = 'the outage has not yet lasted 30 minutes';
  const limbs = fccLimbs(outage, m, ended);
  let drafts = fccObligations(outage, limbs, discoveredMs);

  // 911 / 988 special facility notices, one per served PSAP.
  const served = [...new Set(rows.flatMap((a) => a.psapIds || []))].map((id) => psaps.get(id)).filter(Boolean);
  const byId = new Map(notifications.map((n) => [n.obligationId, n]));
  for (const kind of ['911', '988']) {
    const known = fact(kind === '911' ? f.affects911 : f.affects988);
    const state = and(known, durationState);
    if (state === 'no') continue;
    const c = psapKindClauses(kind);
    const why = [known === 'unknown' ? `whether a ${kind} special facility is affected is not yet known` : null,
      durationState === 'pending' ? durationWhy : null].filter(Boolean).join('; ');
    const targets = served.filter((p) => p.kind === kind);
    if (!targets.length) warnings.push(`No ${kind} PSAP is linked to the affected areas. Link PSAPs in the Directory so the ${kind} notice clock has a target.`);
    for (const p of targets) {
      const base = { target: { type: 'psap', id: p.id, name: p.name, kind }, provisional: state !== 'met', provisionalReason: state !== 'met' ? why : null };
      drafts.push({ id: `PSAP_NOTICE:${p.id}`, kind: 'PSAP_NOTICE', clause: c.notice.clause, clauseText: c.notice.text,
        dueAt: iso(discoveredMs + 30 * MIN), ...base });
      const initial = byId.get(`PSAP_NOTICE:${p.id}`);
      if (initial) {
        drafts.push({ id: `PSAP_FOLLOWUP:${p.id}`, kind: 'PSAP_FOLLOWUP', clause: c.followup.clause, clauseText: c.followup.text,
          dueAt: iso(Date.parse(initial.at) + 2 * HOUR), ...base });
      }
      const fresh = contactFreshness(p, now);
      if (fresh.stale) {
        drafts.push({ id: `CONTACT_CONFIRM:${p.id}`, kind: 'CONTACT_CONFIRM', clause: c.contact.clause, clauseText: c.contact.text,
          dueAt: fresh.dueAt || outage.discoveredAt, provisional: false, provisionalReason: null,
          target: base.target, detail: fresh.label });
      }
    }
  }

  const obligations = drafts.map((o) => {
    const done = o.kind === 'CONTACT_CONFIRM' ? null : byId.get(o.id) || null;
    const dueMs = Date.parse(o.dueAt);
    const overdue = !done && now.getTime() > dueMs;
    return {
      ...o,
      status: done ? 'done' : overdue ? 'overdue' : o.provisional ? 'provisional' : 'pending',
      minutesLeft: Math.ceil((dueMs - now.getTime()) / MIN),
      doneAt: done?.at || null,
      lateMinutes: done && Date.parse(done.at) > dueMs ? Math.ceil((Date.parse(done.at) - dueMs) / MIN) : 0,
    };
  }).sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt) || a.id.localeCompare(b.id));

  // Late = still unnotified past due, or logged after due. 911 PSAPs only: para. 49 prices PSAPs, not 988 centres.
  const late = obligations.filter((o) => o.kind === 'PSAP_NOTICE' && o.target.kind === '911' && (o.status === 'overdue' || o.lateMinutes > 0));
  late.forEach((o, i) => { o.exposureUsd = psapForfeiture(i + 1) - psapForfeiture(i); });
  const exposure = { latePsaps: late.length, usd: psapForfeiture(late.length), cite: EXPOSURE_CITE };

  const duties = obligations.filter((o) => o.kind !== 'CONTACT_CONFIRM' && o.kind !== 'PSAP_FOLLOWUP');
  const verdict = !duties.length ? 'none-on-recorded-facts' : duties.some((o) => !o.provisional) ? 'reportable' : 'provisional';
  const open = obligations.filter((o) => o.kind !== 'CONTACT_CONFIRM' && o.status !== 'done');
  return {
    issueKey: outage.issueKey, serviceType: outage.serviceType, startAt: outage.startAt, discoveredAt: outage.discoveredAt,
    endAt: outage.endAt || null, meter: m, verdict, obligations, nextDuty: open[0] || null,
    state: !ended ? 'active' : open.length ? 'restored' : 'closed',
    overdue: obligations.filter((o) => o.status === 'overdue' && o.kind !== 'CONTACT_CONFIRM').length,
    exposure, warnings,
    // Criteria the record does not carry, so a verdict of none-on-recorded-facts never reads as a clearance.
    notModelled: outage.serviceType === 'voip' ? [] : ['OC3-minute criterion (47 CFR 4.9(a)(2) and (f)(2)) is not part of this record: confirm separately.'],
  };
}

/** Facts the engine needs, validated once for declare and update. */
export function validateOutageInput(input, { areas, now }) {
  const errors = [];
  if (!SERVICE_TYPES.includes(input.serviceType)) errors.push(`serviceType must be one of ${SERVICE_TYPES.join(', ')}`);
  const areaIds = [...new Set(input.areaIds || [])];
  if (!areaIds.length) errors.push('choose at least one affected service area');
  for (const id of areaIds) {
    const a = areas.get(id);
    if (!a) errors.push(`unknown service area ${id}`);
    else if (a.serviceType !== input.serviceType) errors.push(`area "${a.name}" is a ${SERVICE_LABEL[a.serviceType]} area, not ${SERVICE_LABEL[input.serviceType] || input.serviceType}`);
  }
  const start = Date.parse(input.startAt);
  const disc = Date.parse(input.discoveredAt);
  if (Number.isNaN(start)) errors.push('start time is not a valid time');
  if (Number.isNaN(disc)) errors.push('discovery time is not a valid time');
  if (!Number.isNaN(start) && !Number.isNaN(disc)) {
    if (disc < start) errors.push('discovery cannot be before the outage started');
    if (disc > now.getTime() + MIN) errors.push('discovery time is in the future');
  }
  for (const k of FACTS) {
    if (input.facts?.[k] !== undefined && !FACT_VALUES.includes(input.facts[k])) errors.push(`${k} must be yes, no or unknown`);
  }
  return { errors, areaIds };
}
