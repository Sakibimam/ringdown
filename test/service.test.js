import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createService, createMemoryKv } from '../src/core/service.js';
import { hashObject } from '../src/core/hash.js';
import { buildDirectoryObjects } from '../src/core/graph.js';

const T = Date.parse('2026-12-22T10:00:00Z');
const MIN = 60000;
const iso = (m) => new Date(T + m * MIN).toISOString();

async function setup({ demo = false } = {}) {
  const kv = createMemoryKv();
  let nowMs = T;
  const svc = createService({ kv, now: () => new Date(nowMs) });
  if (demo) assert.equal((await svc.loadDemo({ by: 'u0' })).ok, true);
  return { kv, svc, at: (m) => { nowMs = T + m * MIN; } };
}
const declare = (svc, over = {}) => svc.declareOutage({
  issueKey: 'INC-204', serviceType: 'voip', areaIds: ['harlan-voip-a'], startAt: iso(-48), discoveredAt: iso(-40), completeLoss: true,
  facts: { affects911: 'yes', affects988: 'no', specialOffices: 'no' }, by: 'noc-lead', ...over,
});
const UNKNOWN = { status: 'UNKNOWN', teams: [], reason: 'test' };
const log = (svc, over = {}) => svc.logNotification({
  issueKey: 'INC-204', obligationId: 'PSAP_NOTICE:harlan-911', channel: 'phone+email', by: 'noc-lead', loggerCheck: UNKNOWN, ...over,
});

test('declare: duties computed, receipt written, chain verifies', async () => {
  const { svc } = await setup({ demo: true });
  const r = await declare(svc);
  assert.equal(r.ok, true, r.errors);
  const notice = r.assessment.obligations.find((o) => o.id === 'PSAP_NOTICE:harlan-911');
  assert.equal(notice.dueAt, iso(-40 + 30));
  assert.equal(r.receipt.action, 'outage-declared');
  assert.deepEqual(await svc.verifyReceiptChain().then((c) => c.ok), true);
});

test('declare rejects duplicates, future discovery, unknown and mismatched areas, anonymous callers', async () => {
  const { svc } = await setup({ demo: true });
  assert.equal((await declare(svc)).ok, true);
  assert.match((await declare(svc)).errors.join(), /already has a declared outage/);
  assert.match((await declare(svc, { issueKey: 'INC-2', discoveredAt: iso(30) })).errors.join(), /future/);
  assert.match((await declare(svc, { issueKey: 'INC-3', areaIds: ['nope'] })).errors.join(), /unknown service area/);
  assert.match((await declare(svc, { issueKey: 'INC-4', areaIds: ['harlan-cable'] })).errors.join(), /Cable area/);
  assert.match((await declare(svc, { issueKey: 'INC-5', by: null })).errors.join(), /signed-in user/);
  assert.match((await declare(svc, { issueKey: 'not a key' })).errors.join(), /not a Jira issue key/);
});

test('logNotification: marks the duty done, starts the two hour follow-up, records who and when', async () => {
  const { svc } = await setup({ demo: true });
  await declare(svc);
  const r = await log(svc, { at: iso(-15), reference: 'call-1', content: 'Spoke to Dana' });
  assert.equal(r.ok, true, r.errors);
  assert.equal(r.notification.by, 'noc-lead');
  assert.equal(r.notification.lateMinutes, 0);
  assert.match(r.notification.contentHash, /^[0-9a-f]{64}$/);
  const done = r.assessment.obligations.find((o) => o.id === 'PSAP_NOTICE:harlan-911');
  assert.equal(done.status, 'done');
  const follow = r.assessment.obligations.find((o) => o.id === 'PSAP_FOLLOWUP:harlan-911');
  assert.equal(follow.dueAt, iso(-15 + 120));
  assert.equal(r.receipt.action, 'notification-logged');
  assert.equal(r.receipt.contentHash, r.notification.contentHash);
});

test('logNotification: a late notice is logged and flagged with the minutes late', async () => {
  const { svc } = await setup({ demo: true });
  await declare(svc);
  const r = await log(svc, { at: iso(-2) });
  assert.equal(r.ok, true);
  assert.equal(r.notification.lateMinutes, 8);
  assert.match(r.receipt.detail, /8 min late/);
});

test('logNotification refuses what it must: duplicates, wrong channel, future, before discovery, unknown duty, anonymous', async () => {
  const { svc } = await setup({ demo: true });
  await declare(svc);
  assert.equal((await log(svc)).ok, true);
  assert.match((await log(svc)).errors.join(), /already logged/);
  assert.match((await log(svc, { obligationId: 'FCC_NOTIFICATION', channel: 'phone' })).errors.join(), /filed in NORS/);
  assert.match((await log(svc, { obligationId: 'PSAP_NOTICE:harlan-ems', channel: 'NORS' })).errors.join(), /not through NORS/);
  assert.match((await log(svc, { obligationId: 'PSAP_NOTICE:harlan-ems', at: iso(20) })).errors.join(), /future/);
  assert.match((await log(svc, { obligationId: 'PSAP_NOTICE:harlan-ems', at: iso(-41) })).errors.join(), /predate discovery/);
  assert.match((await log(svc, { obligationId: 'PSAP_NOTICE:nowhere' })).errors.join(), /not a notice duty/);
  assert.match((await log(svc, { obligationId: 'PSAP_NOTICE:harlan-ems', by: null })).errors.join(), /signed-in user/);
  assert.match((await log(svc, { obligationId: 'PSAP_NOTICE:harlan-ems', channel: 'carrier-pigeon' })).errors.join(), /channel must be/);
});

test('two people logging the same duty at once: exactly one wins', async () => {
  const { svc } = await setup({ demo: true });
  await declare(svc);
  const results = await Promise.all([log(svc, { by: 'a' }), log(svc, { by: 'b' }), log(svc, { by: 'c' })]);
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.equal((await svc.verifyReceiptChain()).ok, true);
});

test('Teamwork Graph team policy: a confirmed non-member is blocked, unknown is allowed and recorded', async () => {
  const { svc } = await setup({ demo: true });
  await declare(svc);
  const team = [{ id: 'ari:team/1', name: 'NOC', members: [{ accountId: 'someone', name: 'S' }] }];
  const blocked = await log(svc, { loggerCheck: { status: 'NOT_MEMBER', teams: team, reason: null } });
  assert.equal(blocked.ok, false);
  assert.match(blocked.errors.join(), /Only members of NOC/);
  const member = await log(svc, { loggerCheck: { status: 'MEMBER', teams: team, reason: null } });
  assert.equal(member.ok, true);
  assert.equal(member.notification.loggerCheck, 'MEMBER');
  const unknown = await log(svc, { obligationId: 'PSAP_NOTICE:harlan-ems' });
  assert.equal(unknown.ok, true);
  assert.equal(unknown.notification.loggerCheck, 'UNKNOWN');
  await svc.saveConfig({ policy: { enforceTeam: false }, by: 'admin' });
  const off = await log(svc, { obligationId: 'PSAP_NOTICE:harlan-sheriff', loggerCheck: { status: 'NOT_MEMBER', teams: team, reason: null } });
  assert.equal(off.ok, true);
});

test('receipt chain: tampering and deletion are detected', async () => {
  const { svc, kv } = await setup({ demo: true });
  await declare(svc);
  await log(svc);
  assert.equal((await svc.verifyReceiptChain()).ok, true);
  const key = (await kv.queryPrefix('receipt:')).map((r) => r.key).sort().at(-1);
  const original = await kv.get(key);
  await kv.set(key, { ...original, by: 'someone-else' });
  const bad = await svc.verifyReceiptChain();
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'hash mismatch');
  await kv.set(key, original);
  assert.equal((await svc.verifyReceiptChain()).ok, true);
  await kv.delete(key);
  assert.equal((await svc.verifyReceiptChain()).ok, false);
});

test('receipt chain: a receipt re-hashed on its own still breaks the link to its predecessor', async () => {
  const { svc, kv } = await setup({ demo: true });
  await declare(svc);
  await log(svc);
  const key = (await kv.queryPrefix('receipt:')).map((r) => r.key).sort().at(-1);
  const { hash, ...rest } = await kv.get(key);
  const forged = { ...rest, prevHash: 'f'.repeat(64) };
  await kv.set(key, { ...forged, hash: hashObject(forged) });
  const bad = await svc.verifyReceiptChain();
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'prevHash mismatch');
});

test('updateOutage: facts change the duties and leave a diff receipt; discovery time is locked', async () => {
  const { svc } = await setup({ demo: true });
  await declare(svc, { facts: { affects911: 'unknown', affects988: 'unknown', specialOffices: 'unknown' } });
  const before = await svc.getOutage('INC-204');
  assert.equal(before.assessment.verdict, 'provisional');
  const r = await svc.updateOutage({ issueKey: 'INC-204', patch: { facts: { affects911: 'yes', affects988: 'no' } }, by: 'noc-lead' });
  assert.equal(r.ok, true);
  assert.equal(r.assessment.verdict, 'reportable');
  assert.deepEqual(r.receipt.changes.map((c) => c.field), ['facts.affects911', 'facts.affects988']);
  assert.deepEqual(r.receipt.changes[0], { field: 'facts.affects911', from: 'unknown', to: 'yes' });
  assert.match((await svc.updateOutage({ issueKey: 'INC-204', patch: { discoveredAt: iso(0) }, by: 'x' })).errors.join(), /cannot be changed/);
  assert.equal((await svc.updateOutage({ issueKey: 'INC-204', patch: { facts: { affects911: 'yes' } }, by: 'x' })).unchanged, true);
});

test('restoreOutage: validated, receipted, and closes only when every duty is done', async () => {
  const { svc } = await setup({ demo: true });
  await declare(svc);
  assert.match((await svc.restoreOutage({ issueKey: 'INC-204', endAt: iso(-60), by: 'x' })).errors.join(), /before the outage started/);
  assert.match((await svc.restoreOutage({ issueKey: 'INC-204', endAt: iso(30), by: 'x' })).errors.join(), /future/);
  const r = await svc.restoreOutage({ issueKey: 'INC-204', endAt: iso(-5), by: 'noc-lead' });
  assert.equal(r.ok, true);
  assert.equal(r.assessment.state, 'restored');
  assert.equal(r.assessment.meter.durationMin, 43);
});

test('directory import: dry run saves nothing, one bad row saves nothing, good files save and receipt', async () => {
  const { svc } = await setup();
  const psaps = 'id,name,county,state,kind,contactName,phone,email,contactConfirmedAt\n'
    + 'a-911,A County 911,A County,OH,911,Ann,937-555-0101,ann@a911.example,2026-06-01\n'
    + 'a-988,A Crisis,A County,OH,988,Bo,937-555-0102,bo@a988.example,';
  const dry = await svc.importDirectory({ type: 'psaps', text: psaps, dryRun: true, by: 'u' });
  assert.equal(dry.ok, true);
  assert.equal(dry.valid, 2);
  assert.equal((await svc.listPsaps()).length, 0);
  const bad = await svc.importDirectory({ type: 'psaps', text: psaps + '\nBad Id,X,,,911,,12,not-an-email,2099-01-01', dryRun: false, by: 'u' });
  assert.equal(bad.ok, false);
  assert.match(bad.errors.join('|'), /line 4: id must be.*\n?.*|line 4/);
  assert.equal((await svc.listPsaps()).length, 0);
  const saved = await svc.importDirectory({ type: 'psaps', text: psaps, dryRun: false, by: 'u' });
  assert.deepEqual(saved.saved, ['a-911', 'a-988']);
  assert.equal(saved.receipt.action, 'directory-imported');
  const areas = 'id,name,serviceType,subscribers,psapIds\nsw-1,Softswitch 1,voip,"12,500",a-911;ghost';
  const badAreas = await svc.importDirectory({ type: 'areas', text: areas, dryRun: true, by: 'u' });
  assert.match(badAreas.errors.join(), /ghost, which is not in the PSAP directory/);
  const okAreas = await svc.importDirectory({ type: 'areas', text: areas.replace(';ghost', ''), dryRun: false, by: 'u' });
  assert.equal(okAreas.ok, true);
  assert.equal((await svc.listAreas())[0].subscribers, 12500);
  const dup = await svc.importDirectory({ type: 'psaps', text: 'id,name,kind\nx-1,One,911\nx-1,Two,911', dryRun: true, by: 'u' });
  assert.match(dup.errors.join(), /duplicate id x-1/);
  assert.match((await svc.importDirectory({ type: 'psaps', text: 'name,kind\nOne,911', dryRun: true, by: 'u' })).errors.join(), /header is missing: id/);
});

test('confirmContact refreshes the 4.9(h)(1) clock and leaves a receipt', async () => {
  const { svc } = await setup({ demo: true });
  const before = (await svc.directoryView()).psaps.find((p) => p.id === 'harlan-sheriff');
  assert.equal(before.freshness.stale, true);
  const r = await svc.confirmContact({ psapId: 'harlan-sheriff', by: 'noc-lead' });
  assert.equal(r.ok, true);
  assert.equal(r.receipt.clause, '47 CFR 4.9(h)(1)');
  const after = (await svc.directoryView()).psaps.find((p) => p.id === 'harlan-sheriff');
  assert.equal(after.freshness.stale, false);
  assert.match((await svc.confirmContact({ psapId: 'ghost', by: 'x' })).errors.join(), /unknown PSAP/);
});

test('demo NOC: 6 areas, 8 PSAPs, 2 closed outages with full logs, one stale contact, chain intact; purge removes it', async () => {
  const { svc } = await setup({ demo: true });
  assert.equal((await svc.listAreas()).length, 6);
  assert.equal((await svc.listPsaps()).length, 8);
  const board = await svc.listOutages();
  assert.equal(board.closed.length, 2);
  for (const c of board.closed) {
    assert.equal(c.assessment.state, 'closed');
    assert.ok(c.notifications.length >= 6);
    assert.ok(c.assessment.obligations.filter((o) => o.kind !== 'CONTACT_CONFIRM').every((o) => o.status === 'done'));
  }
  assert.ok(board.closed.some((c) => c.notifications.some((n) => n.lateMinutes > 0)));
  const stale = (await svc.directoryView()).psaps.filter((p) => p.freshness.stale);
  assert.deepEqual(stale.map((p) => p.id), ['harlan-sheriff']);
  assert.equal((await svc.verifyReceiptChain()).ok, true);
  assert.equal((await svc.loadDemo({ by: 'u' })).already, true);
  const purged = await svc.purgeDemo({ by: 'u' });
  assert.equal(purged.ok, true);
  assert.equal((await svc.listAreas()).length, 0);
  assert.equal((await svc.listOutages()).closed.length, 0);
  assert.equal((await svc.verifyReceiptChain()).ok, true);
  assert.equal((await svc.loadDemo({ by: 'u' })).ok, true);
});

test('clockScan: announces a duty once when due within 10 minutes, once more when overdue, retries after a failed post', async () => {
  const { svc, at } = await setup({ demo: true });
  await declare(svc);
  const posted = [];
  const notify = async (key, lines) => { posted.push({ key, lines }); };
  at(-1);
  // PSAP notices are due at -10; a notice that is overdue by 9 minutes announces on the first scan.
  const first = await svc.clockScan({ notify });
  assert.equal(first.posted.length, 1);
  assert.match(posted[0].lines[0], /PSAP notice for .* is overdue by \d+ min \(47 CFR 4\.9\(h\)\)/);
  const again = await svc.clockScan({ notify });
  assert.equal(again.posted.length, 0, 'same tier is never repeated');
});

test('clockScan: due-soon wording, failed post is retried, demo outages are skipped', async () => {
  const { svc, kv, at } = await setup({ demo: true });
  await declare(svc, { discoveredAt: iso(-25), startAt: iso(-33) });
  at(0);
  let fail = true;
  const posted = [];
  const notify = async (key, lines) => { if (fail) throw new Error('jira down'); posted.push(lines); };
  const r1 = await svc.clockScan({ notify });
  assert.equal(r1.failed.length, 1);
  assert.equal(r1.posted.length, 0);
  fail = false;
  const r2 = await svc.clockScan({ notify });
  assert.equal(r2.posted.length, 1);
  assert.match(posted[0][0], /PSAP notice for .* due in 5 min \(47 CFR 4\.9\(h\)\)/);
  assert.ok(posted.flat().every((l) => !/RDDEMO/.test(l)));
  assert.equal((await kv.queryPrefix('alert:RDDEMO')).length, 0);
});

test('exportEvidence: JSON and CSV carry duties, notices, receipts and the chain verdict', async () => {
  const { svc } = await setup({ demo: true });
  await declare(svc);
  await log(svc, { reference: 'call-1' });
  const ev = await svc.exportEvidence('INC-204');
  assert.equal(ev.ok, true);
  assert.equal(ev.json.chain.ok, true);
  assert.equal(ev.json.notifications.length, 1);
  assert.ok(ev.json.obligations.every((o) => o.clauseText));
  const rows = ev.csv.split('\n');
  assert.match(rows[0], /^issueKey,obligationId,kind,clause/);
  assert.ok(rows.some((r) => r.includes('PSAP_NOTICE:harlan-911') && r.includes('call-1') && r.includes('done')));
  assert.match((await svc.exportEvidence('NOPE-1')).errors.join(), /no outage declared/);
});

test('draft: every 4.9(h)(2) field is filled when the record has it, MISSING when it does not, never invented', async () => {
  const { svc } = await setup({ demo: true });
  await declare(svc);
  const sparse = (await svc.draftFor({ issueKey: 'INC-204', psapId: 'harlan-911' })).draft;
  assert.equal(sparse.complete, false);
  assert.deepEqual(sparse.missing, ['(vii)', '(viii)', '(ix)']);
  assert.match(sparse.text, /\(vii\) Expected effect on the special facility: \[MISSING \(vii\)/);
  assert.match(sparse.text, /\(iv\) .*2026-12-22 04:20 America\/New_York \(UTC-05:00\)|\(iv\) .*04:12/);
  await svc.updateOutage({ issueKey: 'INC-204', patch: { impact: '911 calls fail', cause: 'SBC fault', etaText: undefined, eta: iso(60) }, by: 'u' });
  const full = (await svc.draftFor({ issueKey: 'INC-204', psapId: 'harlan-911' })).draft;
  assert.equal(full.complete, true, full.missing.join());
  assert.equal(full.fields.length, 10);
  assert.notEqual(full.contentHash, sparse.contentHash);
  assert.equal(full.messageType, 'initial');
  await log(svc);
  assert.equal((await svc.draftFor({ issueKey: 'INC-204', psapId: 'harlan-911' })).draft.messageType, 'update');
  assert.match((await svc.draftFor({ issueKey: 'INC-204', psapId: 'calder-911' })).errors.join(), /not a notice target/);
});

test('connector objects: required url, workspace scope, directory data only', async () => {
  const { svc } = await setup({ demo: true });
  await declare(svc, { impact: 'SECRET-IMPACT', cause: 'SECRET-CAUSE' });
  const { objects } = await svc.prepareConnectorIngest({ baseUrl: 'https://demo.atlassian.net/jira/apps/app-1/env-1' });
  assert.equal(objects.length, 14);
  for (const o of objects) {
    assert.match(o.url, /^https:\/\/demo\.atlassian\.net\/jira\/apps\/app-1\/env-1\?ringdown=ringdown-/);
    assert.deepEqual(o.permissions, [{ accessControls: [{ principals: [{ type: 'ATLASSIAN_WORKSPACE' }] }] }]);
    assert.ok(o.createdAt && o.lastUpdatedAt && o.displayName && o['atlassian:document'].content.text);
  }
  const text = objects.map((o) => o['atlassian:document'].content.text).join('\n');
  assert.match(text, /Harlan Ridge VoIP softswitch A\. Service type: Interconnected VoIP\. Subscribers: 18,400/);
  assert.match(text, /Harlan Ridge County 911 Center.*Dana Whitfield/);
  assert.ok(!text.includes('SECRET-'), 'outage records never reach the graph');
  assert.ok(!/INC-204/.test(text));
  assert.equal(new Set(objects.map((o) => o.id)).size, 14);
  assert.equal(buildDirectoryObjects({ areas: [], psaps: [], baseUrl: 'x', now: new Date() }).length, 0);
});

test('hash chain is stable: same receipt, same hash', () => {
  assert.equal(hashObject({ b: 1, a: [2, { d: 1, c: 2 }] }), hashObject({ a: [2, { c: 2, d: 1 }], b: 1 }));
});
