import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assessOutage, psapForfeiture, meter, contactFreshness, validateOutageInput } from '../src/part4/engine.js';
import { CLAUSES } from '../src/part4/clauses.js';

const MIN = 60000;
const T0 = Date.parse('2026-12-22T09:12:00Z');
const at = (min) => new Date(T0 + min * MIN).toISOString();
const psaps = new Map([
  ['p1', { id: 'p1', name: 'Harlan 911', kind: '911', contactConfirmedAt: at(-10 * 1440) }],
  ['p2', { id: 'p2', name: 'Harlan Sheriff', kind: '911', contactConfirmedAt: at(-10 * 1440) }],
  ['q1', { id: 'q1', name: 'Harlan Crisis 988', kind: '988', contactConfirmedAt: at(-10 * 1440) }],
]);
const areaOf = (serviceType, subscribers, psapIds = ['p1', 'p2', 'q1']) => new Map([['a', { id: 'a', name: 'A', serviceType, subscribers, psapIds }]]);
const base = (over = {}) => ({
  issueKey: 'INC-1', serviceType: 'voip', areaIds: ['a'], startAt: at(0), discoveredAt: at(8), endAt: null, completeLoss: true,
  facts: { affects911: 'no', affects988: 'no', specialOffices: 'no' }, ...over,
});
const run = (outage, { areas = areaOf(outage.serviceType, 18400), notifications = [], nowMin = 40 } = {}) =>
  assessOutage(outage, { areas, psaps, notifications, now: new Date(T0 + nowMin * MIN) });
const ids = (a) => a.obligations.map((o) => o.id);
const get = (a, id) => a.obligations.find((o) => o.id === id);

test('meter: the demo outage crosses 900,000 user-minutes at 10:01', () => {
  const m = meter({ subscribers: 18400, startAt: at(0), now: new Date(T0 + 33 * MIN) });
  assert.equal(m.crossesAt, '2026-12-22T10:01:00.000Z');
  assert.equal(m.userMinutes, 607200);
  assert.equal(m.crossed, false);
});

test('meter: 900,000 user-minutes crosses, 899,999 does not', () => {
  const hit = meter({ subscribers: 1, startAt: at(0), endAt: at(900000), now: new Date(T0) });
  const miss = meter({ subscribers: 1, startAt: at(0), endAt: at(899999), now: new Date(T0) });
  assert.equal(hit.userMinutes, 900000);
  assert.equal(hit.crossed, true);
  assert.equal(miss.userMinutes, 899999);
  assert.equal(miss.crossed, false);
});

test('VoIP 911 duty needs 30 minutes: 29 is clear, 30 is a 240 minute FCC notification', () => {
  const facts = { affects911: 'yes', affects988: 'no', specialOffices: 'no' };
  const short = run(base({ facts, endAt: at(29) }));
  assert.equal(short.verdict, 'none-on-recorded-facts');
  assert.deepEqual(ids(short), []);
  const ok = run(base({ facts, endAt: at(30) }));
  assert.equal(ok.verdict, 'reportable');
  const n = get(ok, 'FCC_NOTIFICATION');
  assert.equal(n.dueAt, at(8 + 240));
  assert.equal(n.clause, '47 CFR 4.9(g)(1)(i)');
  assert.equal(n.provisional, false);
});

test('VoIP user-minute limb: 900,000 with complete loss reports within 24 hours, 899,970 does not', () => {
  const noFacility = { affects911: 'no', affects988: 'no', specialOffices: 'no' };
  const ended = (subs) => run(base({ facts: noFacility, endAt: at(30) }), { areas: areaOf('voip', subs, []) });
  const hit = ended(30000);
  const n = get(hit, 'FCC_NOTIFICATION');
  assert.equal(n.clause, '47 CFR 4.9(g)(1)(ii)(A)');
  assert.equal(n.dueAt, at(8 + 24 * 60));
  assert.equal(ended(29999).verdict, 'none-on-recorded-facts');
});

test('VoIP user-minute limb needs complete loss; cable does not', () => {
  const noFacility = { affects911: 'no', affects988: 'no', specialOffices: 'no' };
  const voip = run(base({ facts: noFacility, endAt: at(60), completeLoss: false }), { areas: areaOf('voip', 1000000, []) });
  assert.equal(voip.verdict, 'none-on-recorded-facts');
  const cable = run(base({ serviceType: 'cable', facts: noFacility, endAt: at(60), completeLoss: false }), { areas: areaOf('cable', 1000000, []) });
  assert.equal(cable.verdict, 'reportable');
});

test('VoIP and cable differ: 240 vs 120 minutes, no initial report for VoIP', () => {
  const facts = { affects911: 'yes', affects988: 'no', specialOffices: 'no' };
  const voip = run(base({ facts, endAt: at(45) }));
  const cable = run(base({ serviceType: 'cable', facts, endAt: at(45) }), { areas: areaOf('cable', 18400) });
  assert.equal(get(voip, 'FCC_NOTIFICATION').dueAt, at(8 + 240));
  assert.equal(get(cable, 'FCC_NOTIFICATION').dueAt, at(8 + 120));
  assert.equal(get(cable, 'FCC_NOTIFICATION').clause, '47 CFR 4.9(a)(4)');
  assert.equal(get(voip, 'FCC_INITIAL'), undefined);
  assert.equal(get(cable, 'FCC_INITIAL').dueAt, at(8 + 72 * 60));
  assert.equal(get(voip, 'FCC_FINAL').dueAt, at(8 + 30 * 1440));
  assert.equal(get(cable, 'FCC_FINAL').dueAt, at(8 + 30 * 1440));
});

test('wireline uses 4.9(f) clauses with the 120 minute clock', () => {
  const w = run(base({ serviceType: 'wireline', facts: { affects911: 'yes', affects988: 'no', specialOffices: 'no' }, endAt: at(45) }), { areas: areaOf('wireline', 5000) });
  const n = get(w, 'FCC_NOTIFICATION');
  assert.equal(n.clause, '47 CFR 4.9(f)(4)');
  assert.equal(n.dueAt, at(8 + 120));
  assert.equal(get(w, 'FCC_INITIAL').clause, '47 CFR 4.9(f)');
});

test('unknown facts never yield clear: provisional duties with the clock running from discovery', () => {
  const unknown = { affects911: 'unknown', affects988: 'unknown', specialOffices: 'unknown' };
  const a = run(base({ facts: unknown, endAt: at(90) }));
  assert.equal(a.verdict, 'provisional');
  assert.notEqual(a.verdict, 'none-on-recorded-facts');
  const n = get(a, 'FCC_NOTIFICATION');
  assert.equal(n.provisional, true);
  assert.equal(n.dueAt, at(8 + 240));
  assert.match(n.provisionalReason, /not yet known/);
  assert.equal(get(a, 'PSAP_NOTICE:p1').provisional, true);
  assert.equal(get(a, 'PSAP_NOTICE:p1').dueAt, at(8 + 30));
});

test('a recorded no removes the duty; the same outage with unknown does not', () => {
  const no = run(base({ facts: { affects911: 'no', affects988: 'no', specialOffices: 'no' }, endAt: at(90) }), { areas: areaOf('voip', 100) });
  assert.equal(no.verdict, 'none-on-recorded-facts');
  const unk = run(base({ facts: { affects911: 'unknown', affects988: 'no', specialOffices: 'no' }, endAt: at(90) }), { areas: areaOf('voip', 100) });
  assert.equal(unk.verdict, 'provisional');
});

test('an ongoing outage younger than 30 minutes stays provisional, not clear', () => {
  const a = run(base({ facts: { affects911: 'yes', affects988: 'no', specialOffices: 'no' } }), { nowMin: 20 });
  assert.equal(a.verdict, 'provisional');
  assert.match(get(a, 'FCC_NOTIFICATION').provisionalReason, /30 minutes/);
});

test('PSAP notice is due 30 minutes after discovery for each served 911 PSAP, 988 centres only on a 988 fact', () => {
  const a = run(base({ facts: { affects911: 'yes', affects988: 'no', specialOffices: 'no' } }));
  assert.deepEqual(ids(a).filter((i) => i.startsWith('PSAP_NOTICE')), ['PSAP_NOTICE:p1', 'PSAP_NOTICE:p2']);
  assert.equal(get(a, 'PSAP_NOTICE:p1').dueAt, at(38));
  assert.equal(get(a, 'PSAP_NOTICE:p1').clause, '47 CFR 4.9(h)(4)');
  const b = run(base({ facts: { affects911: 'no', affects988: 'yes', specialOffices: 'no' } }));
  assert.deepEqual(ids(b).filter((i) => i.startsWith('PSAP_NOTICE')), ['PSAP_NOTICE:q1']);
  assert.equal(get(b, 'PSAP_NOTICE:q1').clause, '47 CFR 4.9(i)(4)');
});

test('follow-up is due two hours after the logged initial notice, and lateness is recorded', () => {
  const facts = { affects911: 'yes', affects988: 'no', specialOffices: 'no' };
  const notifications = [{ obligationId: 'PSAP_NOTICE:p1', at: at(45), channel: 'phone+email' }];
  const a = run(base({ facts }), { notifications, nowMin: 60 });
  const notice = get(a, 'PSAP_NOTICE:p1');
  assert.equal(notice.status, 'done');
  assert.equal(notice.lateMinutes, 7);
  const follow = get(a, 'PSAP_FOLLOWUP:p1');
  assert.equal(follow.dueAt, at(45 + 120));
  assert.equal(follow.clause, '47 CFR 4.9(h)(5)');
  assert.equal(get(a, 'PSAP_FOLLOWUP:p2'), undefined);
});

test('status turns overdue the minute after the due time', () => {
  const facts = { affects911: 'yes', affects988: 'no', specialOffices: 'no' };
  assert.equal(get(run(base({ facts }), { nowMin: 38 }), 'PSAP_NOTICE:p1').status, 'pending');
  assert.equal(get(run(base({ facts }), { nowMin: 39 }), 'PSAP_NOTICE:p1').status, 'overdue');
});

test('PSAP contact older than 365 days is flagged under 4.9(h)(1); 364 days is not', () => {
  const now = new Date(T0);
  const age = (days) => contactFreshness({ contactConfirmedAt: new Date(T0 - days * 86400000).toISOString() }, now);
  assert.equal(age(364).stale, false);
  assert.equal(age(365).stale, true);
  assert.equal(contactFreshness({ contactConfirmedAt: null }, now).stale, true);
  const stale = new Map([['p1', { ...psaps.get('p1'), contactConfirmedAt: new Date(T0 - 425 * 86400000).toISOString() }]]);
  const a = assessOutage(base({ facts: { affects911: 'yes', affects988: 'no', specialOffices: 'no' } }), {
    areas: areaOf('voip', 18400, ['p1']), psaps: stale, now });
  const c = a.obligations.find((o) => o.id === 'CONTACT_CONFIRM:p1');
  assert.equal(c.status, 'overdue');
  assert.equal(c.clause, '47 CFR 4.9(h)(1)');
});

test('closed outage: every duty done means state closed; one open duty means restored', () => {
  const facts = { affects911: 'yes', affects988: 'no', specialOffices: 'no' };
  const nowMin = 400;
  const done = [
    ['PSAP_NOTICE:p1', 30], ['PSAP_NOTICE:p2', 31], ['FCC_NOTIFICATION', 100], ['FCC_FINAL', 200], ['PSAP_FOLLOWUP:p1', 120], ['PSAP_FOLLOWUP:p2', 120],
  ].map(([obligationId, m]) => ({ obligationId, at: at(m) }));
  assert.equal(run(base({ facts, endAt: at(60) }), { notifications: done, nowMin }).state, 'closed');
  assert.equal(run(base({ facts, endAt: at(60) }), { notifications: done.slice(0, 5), nowMin }).state, 'restored');
  assert.equal(run(base({ facts }), { nowMin: 10 }).state, 'active');
});

test('assessment is deterministic', () => {
  const o = base({ facts: { affects911: 'yes', affects988: 'unknown', specialOffices: 'no' } });
  assert.deepEqual(run(o), run(o));
});

test('validateOutageInput rejects mixed service types, future discovery, bad facts', () => {
  const areas = areaOf('cable', 100);
  const now = new Date(T0);
  const ok = { serviceType: 'cable', areaIds: ['a'], startAt: at(-30), discoveredAt: at(-5) };
  assert.deepEqual(validateOutageInput(ok, { areas, now }).errors, []);
  assert.match(validateOutageInput({ ...ok, serviceType: 'voip' }, { areas, now }).errors.join(), /Cable area/);
  assert.match(validateOutageInput({ ...ok, discoveredAt: at(30) }, { areas, now }).errors.join(), /future/);
  assert.match(validateOutageInput({ ...ok, discoveredAt: at(-60) }, { areas, now }).errors.join(), /before the outage started/);
  assert.match(validateOutageInput({ ...ok, facts: { affects911: 'maybe' } }, { areas, now }).errors.join(), /yes, no or unknown/);
  assert.match(validateOutageInput({ ...ok, areaIds: [] }, { areas, now }).errors.join(), /at least one/);
});

const ecfr = readFileSync(new URL('../rules/ecfr-4.9-2026-12-17.md', import.meta.url), 'utf8');

test('every quoted clause text is verbatim in the saved eCFR snapshot', () => {
  const texts = [];
  (function walk(o) { for (const [k, v] of Object.entries(o)) { if (v && typeof v === 'object') walk(v); else if (k === 'text' || k === 'head') texts.push(v); } })(CLAUSES);
  assert.ok(texts.length >= 20);
  for (const t of texts) assert.ok(ecfr.includes(t), `not in snapshot: ${t.slice(0, 80)}`);
});

test('every obligation the engine emits quotes text found in the snapshot', () => {
  const facts = { affects911: 'yes', affects988: 'yes', specialOffices: 'yes' };
  const notifications = [{ obligationId: 'PSAP_NOTICE:p1', at: at(20) }];
  let seen = 0;
  for (const serviceType of ['voip', 'cable', 'wireline']) {
    const a = run(base({ serviceType, facts, endAt: at(60) }), { areas: areaOf(serviceType, 1000000), notifications });
    for (const o of a.obligations) { seen++; assert.ok(ecfr.includes(o.clauseText), `${serviceType} ${o.id}: ${o.clauseText.slice(0, 60)}`); assert.match(o.clause, /^47 CFR 4\.9\(/); }
  }
  assert.ok(seen >= 20);
});

test('FCC 23-81 para. 49 forfeiture scale: $10,000 first 500, $5,000 next 500, $1,000 after', () => {
  assert.equal(psapForfeiture(0), 0);
  assert.equal(psapForfeiture(3), 30000);
  assert.equal(psapForfeiture(500), 5000000);
  assert.equal(psapForfeiture(501), 5005000);
  assert.equal(psapForfeiture(1000), 7500000);
  assert.equal(psapForfeiture(1001), 7501000);
});

test('exposure counts late 911 PSAP notices (overdue or logged late), never 988 or on-time ones', () => {
  const facts = { affects911: 'yes', affects988: 'yes', specialOffices: 'no' };
  const early = run(base({ facts }), { nowMin: 20 });
  assert.deepEqual([early.exposure.latePsaps, early.exposure.usd], [0, 0]);
  const both = run(base({ facts }), { nowMin: 60 });
  assert.equal(both.exposure.latePsaps, 2);
  assert.equal(both.exposure.usd, 20000);
  assert.match(both.exposure.cite, /FCC 23-81 para\. 49/);
  assert.equal(get(both, 'PSAP_NOTICE:p1').exposureUsd, 10000);
  assert.equal(get(both, 'PSAP_NOTICE:q1').exposureUsd, undefined);
  const lateLog = [{ obligationId: 'PSAP_NOTICE:p1', at: at(50) }];
  const one = run(base({ facts }), { nowMin: 60, notifications: lateLog });
  assert.equal(one.exposure.latePsaps, 2);
  const onTime = run(base({ facts }), { nowMin: 60, notifications: [{ obligationId: 'PSAP_NOTICE:p1', at: at(30) }] });
  assert.equal(onTime.exposure.latePsaps, 1);
});
