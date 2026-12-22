import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { index, callAs, site, addIssue, twg, twgCalls, graphCalls, mem, resetAll } from './fake-forge.js';

const asNoc = (fn, payload, extension) => callAs('noc-lead', fn, payload, extension);
const FACTS = { affects911: 'yes', affects988: 'no', specialOffices: 'no' };
const declarePayload = (over = {}) => ({
  issueKey: 'INC-204', serviceType: 'voip', areaIds: ['harlan-voip-a'], startText: '-25m', discoveredText: '-10m', completeLoss: true, facts: FACTS, tz: 'America/New_York', ...over,
});
async function ready() {
  addIssue('INC-204', { summary: 'Softswitch A down' });
  addIssue('INC-310', { summary: 'Calder Bend cable trunk' });
  const demo = await asNoc('loadDemo', {});
  assert.equal(demo.ok, true, JSON.stringify(demo));
}
beforeEach(resetAll);

test('declare through the resolver: start 25 minutes before discovery, clocks from discovery, receipts', async () => {
  await ready();
  const r = await asNoc('declareOutage', declarePayload());
  assert.equal(r.ok, true, JSON.stringify(r));
  const gap = Date.parse(r.outage.discoveredAt) - Date.parse(r.outage.startAt);
  assert.equal(gap, 25 * 60000);
  const notice = r.assessment.obligations.find((o) => o.id === 'PSAP_NOTICE:harlan-911');
  assert.equal(Date.parse(notice.dueAt) - Date.parse(r.outage.discoveredAt), 30 * 60000);
  assert.equal(r.assessment.meter.subscribers, 18400);
  const panel = await asNoc('getPanel', {}, { issue: { key: 'INC-204', id: '20000' } });
  assert.equal(panel.outage.issueKey, 'INC-204');
  assert.equal(panel.receipts.at(-1).action, 'outage-declared');
  assert.equal(panel.assessment.obligations.length, r.assessment.obligations.length);
});

test('access: anonymous callers are refused; an incident the user cannot see is refused', async () => {
  await ready();
  const anon = await callAs(null, 'declareOutage', declarePayload());
  assert.equal(anon.ok, false);
  assert.match(anon.errors.join(), /Sign in/);
  site.hidden.add('INC-204');
  assert.match((await asNoc('declareOutage', declarePayload())).errors.join(), /does not exist or you cannot see it/);
  assert.match((await asNoc('getPanel', { issueKey: 'INC-204' })).error, /cannot see it/);
  assert.match((await asNoc('declareOutage', declarePayload({ issueKey: 'INC-999' }))).errors.join(), /does not exist/);
  site.hidden.delete('INC-204');
  assert.match((await asNoc('declareOutage', declarePayload({ startText: '9am' }))).errors.join(), /could not read time/);
});

test('logNotification through the resolver reads Teamwork Graph team membership as the viewer', async () => {
  await ready();
  await asNoc('declareOutage', declarePayload());
  twg.answers.ringdown_teamsBySpace = () => ({ atlassianTeamsBySpace: { edges: [{ node: { id: 'ari:cloud:identity::team/noc', displayName: 'NOC' } }] } });
  twg.answers.ringdown_teamMembers = () => ({ atlassianTeamMembers: { edges: [{ node: { id: 'ari:cloud:identity::user/dana', accountId: 'dana', name: 'Dana' } }] } });
  const blocked = await asNoc('logNotification', { issueKey: 'INC-204', obligationId: 'PSAP_NOTICE:harlan-911', channel: 'phone+email', useDraft: true });
  assert.equal(blocked.ok, false);
  assert.match(blocked.errors.join(), /Only members of NOC/);
  assert.ok(twgCalls.some((c) => c.variables.spaceAri === 'ari:cloud:jira:site-1:project/10001'), 'queries the project ARI');
  assert.ok(twgCalls.some((c) => c.variables.teamAri === 'ari:cloud:identity::team/noc'));
  const ok = await callAs('dana', 'logNotification', { issueKey: 'INC-204', obligationId: 'PSAP_NOTICE:harlan-911', channel: 'phone+email', useDraft: true, atText: '-2m' });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(ok.notification.loggerCheck, 'MEMBER');
  assert.equal(ok.notification.contentSource, 'draft');
  assert.equal(ok.notification.by, 'dana');
});

test('Teamwork Graph silent (scope not granted): logging still works and the receipt says unverified', async () => {
  await ready();
  await asNoc('declareOutage', declarePayload());
  const ok = await asNoc('logNotification', { issueKey: 'INC-204', obligationId: 'PSAP_NOTICE:harlan-911', channel: 'phone+email' });
  assert.equal(ok.ok, true);
  assert.equal(ok.notification.loggerCheck, 'UNKNOWN');
  const denied = async () => new Response(JSON.stringify({ errors: [{ message: 'forbidden: scope not granted' }] }), { status: 403 });
  twg.answers.ringdown_teamsBySpace = denied;
  const panel = await asNoc('getPanel', {}, { issue: { key: 'INC-204', id: '20000' } });
  assert.equal(panel.loggerCheck.status, 'UNKNOWN');
  assert.match(panel.loggerCheck.reason, /refused the read/);
});

test('panel shows who is already on the incident from jiraWorkItemComments', async () => {
  await ready();
  await asNoc('declareOutage', declarePayload());
  site.issues.get('INC-204').fields.assignee = { accountId: 'dana', displayName: 'Dana' };
  twg.answers.ringdown_incidentPeople = () => ({
    jiraWorkItemComments: { edges: [{ node: { author: { id: 'ari:cloud:identity::user/lee', name: 'Lee' } } }] },
  });
  const panel = await asNoc('getPanel', {}, { issue: { key: 'INC-204', id: '20000' } });
  assert.deepEqual(panel.people.people.map((p) => `${p.name}:${p.role}`), ['Dana:assignee', 'Lee:commenter']);
  assert.match(twgCalls.find((c) => c.operationName === 'ringdown_incidentPeople').variables.id, /issue\/20000$/);
});

test('NOC board: live outages sorted by soonest duty, hidden incidents never listed, demo history included', async () => {
  await ready();
  await asNoc('declareOutage', declarePayload());
  await asNoc('declareOutage', declarePayload({ issueKey: 'INC-310', serviceType: 'cable', areaIds: ['calder-cable-east'], startText: '-50m', discoveredText: '-5m' }));
  let noc = await asNoc('getNoc', {});
  assert.deepEqual(noc.live.map((v) => v.outage.issueKey), ['INC-204', 'INC-310']);
  assert.equal(noc.live[0].assessment.nextDuty.dueAt <= noc.live[1].assessment.nextDuty.dueAt, true);
  assert.equal(noc.closed.length, 2);
  assert.equal(noc.demoLoaded, true);
  site.hidden.add('INC-204');
  noc = await asNoc('getNoc', {});
  assert.deepEqual(noc.live.map((v) => v.outage.issueKey), ['INC-310']);
});

test('clock trigger: comments and labels the incident once per duty and tier, retries when Jira is down', async () => {
  await ready();
  await asNoc('declareOutage', declarePayload({ discoveredText: '-25m', startText: '-30m' }));
  site.failComment = true;
  const down = await index.clock();
  assert.equal(down.failed.length, 1);
  assert.equal(site.comments.size, 0);
  site.failComment = false;
  const first = await index.clock();
  assert.equal(first.posted.length, 1);
  const body = site.comments.get('INC-204')[0];
  assert.match(body, /PSAP notice for Harlan Ridge County 911 Center due in \d+ min \(47 CFR 4\.9\(h\)\)/);
  assert.match(body, /Ringdown clock/);
  assert.ok(site.labels.get('INC-204').has('ringdown-due'));
  const second = await index.clock();
  assert.equal(second.posted.length, 0);
  assert.equal(site.comments.get('INC-204').length, 1);
});

test('Rovo actions: assess, draft, log asks for confirmation first, list-due', async () => {
  await ready();
  assert.match((await index.assessOutageAction({ issueKey: 'INC-204' }, {})).error, /No user context/);
  const ctx = { accountId: 'noc-lead', cloudId: 'site-1' };
  const none = await index.assessOutageAction({ issueKey: 'INC-204' }, ctx);
  assert.equal(none.declared, false);
  await asNoc('declareOutage', declarePayload());
  const a = await index.assessOutageAction({ issueKey: 'INC-204' }, ctx);
  assert.equal(a.declared, true);
  assert.equal(a.verdict, 'reportable');
  assert.ok(a.duties.every((d) => d.clause.startsWith('47 CFR 4.9') && d.clauseText));
  assert.deepEqual(a.staleContacts.map((d) => d.id), ['CONTACT_CONFIRM:harlan-sheriff']);
  assert.equal(a.staleContacts[0].clause, '47 CFR 4.9(h)(1)');

  const amb = await index.draftPsapNotice({ issueKey: 'INC-204', psap: 'harlan' }, ctx);
  assert.match(amb.error, /matches several PSAPs/);
  const draft = await index.draftPsapNotice({ issueKey: 'INC-204', psap: 'Harlan Ridge County 911' }, ctx);
  assert.equal(draft.psap, 'Harlan Ridge County 911 Center');
  assert.deepEqual(draft.missingFields.map((f) => f.split(' ')[0]), ['(vii)', '(viii)', '(ix)']);
  assert.match(draft.text, /\[MISSING \(vii\)/);

  const ask = await index.logNotificationAction({ issueKey: 'INC-204', obligationId: 'PSAP_NOTICE:harlan-911', channel: 'phone+email' }, ctx);
  assert.equal(ask.needsConfirmation, true);
  assert.match(ask.prompt, /already make this notice yourself/);
  assert.equal((await index.assessOutageAction({ issueKey: 'INC-204' }, ctx)).duties.find((d) => d.id === 'PSAP_NOTICE:harlan-911').status !== 'done', true);
  const logged = await index.logNotificationAction({ issueKey: 'INC-204', obligationId: 'PSAP_NOTICE:harlan-911', channel: 'phone+email', confirmedByPerson: true, madeAt: '-3m' }, ctx);
  assert.equal(logged.logged, true, JSON.stringify(logged));
  assert.match(logged.receiptHash, /^[0-9a-f]{64}$/);
  const stillAsk = await index.logNotificationAction({ issueKey: 'INC-204', obligationId: 'PSAP_NOTICE:harlan-911', channel: 'phone+email', confirmedByPerson: true }, ctx);
  assert.match(stillAsk.error, /already logged/);
  assert.match((await index.logNotificationAction({ issueKey: 'INC-204', obligationId: 'PSAP_NOTICE:harlan-ems', channel: 'phone+email', confirmedByPerson: true }, {})).error, /No user context/);

  const due = await index.listDueObligations({ withinMinutes: 600 }, ctx);
  assert.ok(due.count >= 3);
  assert.ok(due.items.every((i) => i.issueKey === 'INC-204' && i.status !== 'done'));
  assert.ok(!due.items.some((i) => i.id === 'PSAP_NOTICE:harlan-911'));
  assert.ok(due.items.every((i) => !('lateMinutes' in i) || i.lateMinutes === undefined), 'an open duty has no lateMinutes, only a logged one does');
  site.hidden.add('INC-204');
  assert.equal((await index.listDueObligations({ withinMinutes: 600 }, ctx)).count, 0);
});

test('connector: onConnectionChange pushes the directory with required fields; syncDirectory re-pushes after an import', async () => {
  await ready();
  const r = await index.onConnectionChange({ action: 'CREATED', connectionId: 'conn-1' });
  assert.equal(r.success, true, JSON.stringify(r));
  assert.equal(r.ingested, 14);
  assert.equal(graphCalls[0].connectionId, 'conn-1');
  assert.ok(graphCalls[0].objects.every((o) => o.url.startsWith('https://demo.atlassian.net/jira/apps/app-1/env-1?ringdown=ringdown-') && o['atlassian:document'].type.category === 'DOCUMENT' && o.schemaVersion && o.createdAt));
  const csv = 'id,name,county,state,kind,contactName,phone,email,contactConfirmedAt\nnew-911,New 911,New County,OH,911,Pat,937-555-0190,pat@new911.example,';
  assert.equal((await asNoc('importDirectory', { type: 'psaps', text: csv, dryRun: false })).ok, true);
  const sync = await asNoc('syncDirectory', {});
  assert.equal(sync.ingested, 15);
  assert.ok(graphCalls.at(-1).objects.some((o) => o.id === 'ringdown-psap-new-911'));
  assert.equal((await index.onConnectionChange({ action: 'DELETED', connectionId: 'conn-1' })).success, true);
  assert.equal((await asNoc('syncDirectory', {})).success, false);
  assert.equal((await index.validateConnection()).success, true);
});

test('evidence export and receipts through the resolver; chain verifies', async () => {
  await ready();
  await asNoc('declareOutage', declarePayload());
  await asNoc('logNotification', { issueKey: 'INC-204', obligationId: 'PSAP_NOTICE:harlan-911', channel: 'phone+email', reference: 'call-7' });
  const ev = await asNoc('exportEvidence', { issueKey: 'INC-204' });
  assert.equal(ev.ok, true);
  assert.equal(ev.json.chain.ok, true);
  const rec = await asNoc('listReceipts', { issueKey: 'INC-204' });
  assert.deepEqual(rec.receipts.map((r) => r.action), ['outage-declared', 'notification-logged']);
  assert.equal((await asNoc('verifyChain', {})).ok, true);
});

test('provider settings feed the draft notice; bad values are refused', async () => {
  await ready();
  assert.match((await asNoc('saveConfig', { provider: { email: 'nope' } })).errors.join(), /email is not valid/);
  assert.match((await asNoc('saveConfig', { provider: { timezone: 'Mars/Base' } })).errors.join(), /unknown time zone/);
  const saved = await asNoc('saveConfig', { provider: { name: 'Acme Voice', contactName: 'Pat Lee', phone: '614-555-0100', email: 'noc@acme.example', timezone: 'America/Chicago' } });
  assert.equal(saved.ok, true);
  await asNoc('declareOutage', declarePayload());
  const d = await asNoc('draftNotice', { issueKey: 'INC-204', psapId: 'harlan-911' });
  assert.match(d.draft.text, /Acme Voice/);
  assert.match(d.draft.text, /America\/Chicago \(UTC-06:00\)/);
});

test('the exact payloads the UI sends are accepted: declare, update, log, restore, draft', async () => {
  await ready();
  const declared = await asNoc('declareOutage', {
    issueKey: 'INC-204', serviceType: 'voip', areaIds: ['harlan-voip-a'], startText: '-45m', discoveredText: 'now', completeLoss: false,
    facts: { affects911: 'unknown', affects988: 'no', specialOffices: 'unknown' }, impact: '', cause: '', etaText: '', tz: 'America/New_York',
  });
  assert.equal(declared.ok, true, JSON.stringify(declared));
  assert.equal(declared.outage.eta, null);
  assert.equal(declared.assessment.verdict, 'provisional');
  const updated = await asNoc('updateOutage', {
    issueKey: 'INC-204', facts: { affects911: 'yes', affects988: 'no', specialOffices: 'no' }, completeLoss: true, impact: 'dropped 911 calls', cause: 'SBC fault', etaText: '', startText: '', tz: 'America/New_York',
  });
  assert.equal(updated.ok, true, JSON.stringify(updated));
  assert.equal(updated.assessment.verdict, 'reportable');
  const draft = await asNoc('draftNotice', { issueKey: 'INC-204', psapId: 'harlan-911', messageType: 'auto' });
  assert.equal(draft.ok, true);
  assert.equal(draft.draft.messageType, 'initial');
  const logged = await asNoc('logNotification', { issueKey: 'INC-204', obligationId: 'PSAP_NOTICE:harlan-911', channel: 'phone+email', atText: 'now', reference: '', content: '', useDraft: true, tz: 'America/New_York' });
  assert.equal(logged.ok, true, JSON.stringify(logged));
  const restored = await asNoc('restoreOutage', { issueKey: 'INC-204', endText: 'now', tz: 'America/New_York' });
  assert.equal(restored.ok, true, JSON.stringify(restored));
  assert.equal(restored.assessment.state, 'restored');
  const noc = await asNoc('getNoc', { tz: 'America/New_York' });
  assert.equal(noc.live[0].outage.issueKey, 'INC-204');
  const imp = await asNoc('importDirectory', { type: 'psaps', text: 'id,name,kind\nzz-911,Zed 911,911', dryRun: true });
  assert.equal(imp.ok, true);
  assert.equal((await asNoc('listReceipts', { issueKey: '', limit: 100 })).chain.ok, true);
});

test('manifest handlers all resolve to exports of index.js', () => {
  const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
  const handlers = [...manifest.matchAll(/handler:\s*index\.(\w+)/g)].map((m) => m[1]);
  assert.ok(handlers.length >= 8);
  for (const h of handlers) assert.equal(typeof index[h], 'function', `index.${h}`);
});

test('every KVS key a flow writes is a legal Forge key', async () => {
  await ready();
  await asNoc('declareOutage', declarePayload());
  await index.clock();
  for (const key of mem._map.keys()) assert.match(key, /^[a-zA-Z0-9:._#-]{1,500}$/, key);
});

test('one zone everywhere: site zone beats the viewer zone, receipts show names and local times with real plurals', async () => {
  await ready();
  await asNoc('saveConfig', { provider: { timezone: 'America/New_York' } });
  site.users.set('noc-lead', 'Dana Okafor');
  const r = await asNoc('declareOutage', declarePayload({ tz: 'Asia/Calcutta', discoveredText: '2026-12-21 09:12', startText: '-25m' }));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.outage.discoveredAt, '2026-12-21T14:12:00.000Z', '09:12 read in New York, not Kolkata');
  const panel = await asNoc('getPanel', { tz: 'Asia/Calcutta' }, { issue: { key: 'INC-204', id: '20000' } });
  assert.equal(panel.tz, 'America/New_York');
  const declared = panel.receipts.find((x) => x.action === 'outage-declared');
  assert.equal(declared.by, 'Dana Okafor');
  assert.match(declared.detail, /on 1 area, started 2026-12-21 08:47 EST, discovered 2026-12-21 09:12 EST/);
  assert.doesNotMatch(declared.detail, /\dT\d\d:\d\d|area\(s\)/);
});

test('exposure reaches the Rovo answer and the MCP list: overdue 911 notices priced under FCC 23-81 para. 49, local times', async () => {
  await ready();
  await asNoc('saveConfig', { provider: { timezone: 'America/New_York' } });
  const r = await asNoc('declareOutage', declarePayload({ discoveredText: '-45m', startText: '-10m' }));
  assert.equal(r.ok, true, JSON.stringify(r));
  const a = await index.assessOutageAction({ issueKey: 'INC-204' }, { accountId: 'noc-lead' });
  assert.equal(a.exposure.baseForfeitureUsd, 10000 * a.exposure.latePsaps);
  assert.ok(a.exposure.latePsaps >= 1);
  assert.match(a.exposure.text, /^\$[\d,]+ base forfeiture exposure for \d+ late 911 centre notices?, FCC 23-81 para\. 49/);
  assert.equal(a.timeZone, 'America/New_York');
  assert.match(a.duties.find((d) => d.status === 'overdue').dueLocal, /^\d{4}-\d\d-\d\d \d\d:\d\d E[SD]T$/);
  const due = await index.listDueObligations({ withinMinutes: 60 }, { accountId: 'noc-lead' });
  assert.equal(due.exposure.baseForfeitureUsd, a.exposure.baseForfeitureUsd);
  const noc = await asNoc('getNoc', {});
  assert.equal(noc.exposure.usd, a.exposure.baseForfeitureUsd);
});
