// Ringdown Forge backend. Handlers referenced by manifest.yml (index.<fn>).
// All domain logic lives in src/part4 and src/core/service.js (unit-tested
// offline); this file only adapts Forge surfaces: UI resolvers, Rovo
// action and MCP handlers, the 5-minute clock, Jira REST, Teamwork Graph
// reads, and the graph:connector.
//
// Invariants:
// - Duties are computed (src/part4/engine.js). No LLM decides a deadline.
// - Ringdown contacts no one and files nothing with the FCC. logNotification
//   records a notice a person already made.
// - No external egress: Jira REST + Forge KVS + Teamwork Graph only.
// - The one Jira write made without a click is the clock's comment and
//   ringdown-due label; it announces a deterministic deadline and changes
//   nothing else.
import ResolverModule from '@forge/resolver';
import api, { route, getAppContext } from '@forge/api';
import { kvs, WhereConditions } from '@forge/kvs';
import { graph } from '@forge/teamwork-graph';
import { createService, obligationLabel } from './core/service.js';
import { adf, jqlForKeys, validIssueKeys } from './core/jira.js';
import { batches } from './core/graph.js';
import { formatZoned, humanize, parseWhen, validZone } from './part4/time.js';
import {
  COMMENT_WINDOW, MAX_TEAMS, PEOPLE_QUERY, TEAMS_BY_SPACE_QUERY, TEAM_MEMBERS_QUERY,
  classify, issueAri, judgeMembership, parseMembers, parsePeople, parseTeams, projectAri,
} from './core/twg.js';

// --- KVS adapter -----------------------------------------------------------
// getMany() returns 10 by default, max 100 per page, with nextCursor. Page
// through the cursor so records past the first 10 are never silently dropped.
const kv = {
  async get(key) { return kvs.get(key); },
  async set(key, value) { return kvs.set(key, value); },
  async delete(key) { return kvs.delete(key); },
  // Atomic create-if-absent (@forge/kvs keyPolicy FAIL_IF_EXISTS). The
  // conflict error code is not pinned offline, so a throw counts as "taken"
  // only when the key is then readable; anything else is a real failure.
  async claim(key, value) {
    try {
      await kvs.set(key, value, { keyPolicy: 'FAIL_IF_EXISTS' });
      return true;
    } catch (e) {
      if ((await kvs.get(key)) !== undefined) return false;
      throw e;
    }
  },
  async queryPrefix(prefix) {
    const out = [];
    let cursor;
    do {
      let query = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
      if (cursor) query = query.cursor(cursor);
      const { results, nextCursor } = await query.getMany();
      for (const r of results) out.push({ key: r.key, value: r.value });
      cursor = nextCursor;
    } while (cursor);
    return out;
  },
};

const service = createService({ kv });
export const DUE_LABEL = 'ringdown-due';
const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

// --- Jira REST -------------------------------------------------------------
/** The incident as the viewer sees it: Jira's own permissions decide. */
async function readIssue(issueKey) {
  const response = await api.asUser().requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,project,status,assignee,reporter`, { headers: { Accept: 'application/json' } });
  if (response.status === 404 || response.status === 403) return { error: `${issueKey} does not exist or you cannot see it.` };
  if (!response.ok) return { error: `Jira could not read ${issueKey} (HTTP ${response.status}).` };
  const issue = await response.json();
  return { issue: { key: issue.key, summary: issue.fields?.summary || '', projectId: issue.fields?.project?.id || null,
    projectKey: issue.fields?.project?.key || null, status: issue.fields?.status?.name || null,
    assignee: issue.fields?.assignee || null, reporter: issue.fields?.reporter || null } };
}

/** Which of these incident keys the viewer may see: one JQL search per 100 keys, as the viewer. */
async function visibleIssueKeys(keys) {
  const seen = new Set();
  for (let i = 0; i < keys.length; i += 100) {
    const jql = jqlForKeys(keys.slice(i, i + 100));
    if (!jql) continue;
    const response = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ jql, fields: ['summary'], maxResults: 100 }),
    });
    if (!response.ok) return { error: `Jira search failed: HTTP ${response.status}`, keys: new Set() };
    for (const issue of (await response.json()).issues || []) seen.add(issue.key);
  }
  return { keys: seen };
}

async function notifyClock(issueKey, lines) {
  const comment = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ body: adf(lines.join('\n')) }),
  });
  if (!comment.ok) throw new Error(`comment HTTP ${comment.status}`);
  // The label is for filters and automation; a failure must not repeat the comment.
  await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ update: { labels: [{ add: DUE_LABEL }] } }),
  }).catch(() => null);
}

// --- Teamwork Graph reads (viewer context) -----------------------------------
async function graphCall(query, variables, operationName) {
  try {
    const response = await api.asUser().requestTeamworkGraph(query, variables, operationName);
    return classify({ status: response.status, body: await response.json().catch(() => null) });
  } catch (error) {
    return classify({ error });
  }
}

/** Teams the graph links to the incident's Jira project, and whether the viewer is on one. */
async function loggerCheck({ cloudId, issue, accountId }) {
  if (!issue?.projectId || !cloudId) return judgeMembership({ teams: [], accountId, reason: 'Teamwork Graph was not queried (no project context).' });
  const answer = await graphCall(TEAMS_BY_SPACE_QUERY, { spaceAri: projectAri(cloudId, issue.projectId) }, 'ringdown_teamsBySpace');
  if (!answer.data) {
    return judgeMembership({ teams: [], accountId,
      reason: answer.denied ? `Teamwork Graph refused the read (${answer.denied}). Ask a site admin to grant the read:graph scopes to Ringdown.` : `Teamwork Graph unavailable (${answer.failed}).` });
  }
  const teams = await Promise.all(parseTeams(answer.data).slice(0, MAX_TEAMS).map(async (t) => {
    const m = await graphCall(TEAM_MEMBERS_QUERY, { teamAri: t.id }, 'ringdown_teamMembers');
    return { ...t, members: m.data ? parseMembers(m.data) : null };
  }));
  return judgeMembership({ teams, accountId });
}

/** Assignee, reporter and recent commenters of the incident, from the graph. */
async function incidentPeople({ cloudId, issueId, issue }) {
  if (!issueId || !cloudId) return { status: 'UNKNOWN', people: [], reason: 'No incident context.' };
  const answer = await graphCall(PEOPLE_QUERY, { id: issueAri(cloudId, issueId), since: COMMENT_WINDOW }, 'ringdown_incidentPeople');
  if (!answer.data) return { status: 'UNKNOWN', people: [], reason: answer.denied || answer.failed };
  const people = parsePeople(answer.data, issue);
  return people.length ? { status: 'OK', people } : { status: 'UNKNOWN', people: [], reason: 'The graph returned no people for this incident (rows are omitted until an admin grants the read:graph scopes).' };
}

// --- Viewer and payload helpers ---------------------------------------------
const accountIdOf = (context) => context?.accountId
  || (typeof context?.principal === 'string' ? context.principal : context?.principal?.accountId) || null;
const issueKeyOf = (payload, context) => validIssueKeys([payload?.issueKey || context?.extension?.issue?.key || ''])[0] || null;
const NO_USER = { ok: false, errors: ['Sign in to Jira: Ringdown records who made each notice.'] };

// One zone everywhere: the provider's own (the site the outage is at). The viewer's browser zone is only
// the fallback for a site that has not set one, so a NOC lead in Pune and one in Dayton read the same clock.
async function zoneFor(payload) {
  const site = (await service.getConfig()).provider.timezone;
  if (site && validZone(site)) return site;
  return payload?.tz && validZone(payload.tz) ? payload.tz : 'UTC';
}

// Receipts store accountIds. People read names: look each id up once per invocation set (cached for the life of the container).
const SYSTEM_NAMES = { 'ringdown-clock': 'Ringdown clock' };
const nameCache = new Map();
async function nameOf(id) {
  if (SYSTEM_NAMES[id]) return SYSTEM_NAMES[id];
  if (!nameCache.has(id)) {
    let name = null;
    try {
      const r = await api.asUser().requestJira(route`/rest/api/3/user?accountId=${id}`, { headers: { Accept: 'application/json' } });
      if (r.ok) name = (await r.json()).displayName || null;
    } catch { /* a failed lookup shows the fallback below and is retried next time */ }
    if (name) nameCache.set(id, name);
    return name || 'A Jira user';
  }
  return nameCache.get(id);
}
/** Receipt copies for display: names for ids, instants in the site zone. The stored, hash-chained text is untouched. */
async function receiptViews(receipts, tz) {
  const ids = [...new Set(receipts.map((r) => r.by).filter(Boolean))];
  const names = new Map(await Promise.all(ids.map(async (id) => [id, await nameOf(id)])));
  return receipts.map((r) => ({ ...r, by: r.by ? names.get(r.by) : r.by, detail: humanize(r.detail, tz) }));
}

function whens(payload, tz, at) {
  const errors = [];
  const pick = (text, opts) => { const r = parseWhen(text, { tz, now: at, ...opts }); if (r.error) errors.push(r.error); return r.iso || null; };
  return { errors, pick };
}

// --- UI resolvers ----------------------------------------------------------
const Resolver = ResolverModule.default ?? ResolverModule;
const resolver = new Resolver();

resolver.define('getPanel', async ({ payload, context }) => {
  const issueKey = issueKeyOf(payload, context);
  if (!issueKey) return { error: 'Open Ringdown from a Jira work item.' };
  const read = await readIssue(issueKey);
  if (read.error) return { error: read.error };
  const accountId = accountIdOf(context);
  const [v, dir, config] = await Promise.all([service.getOutage(issueKey), service.directoryView(), service.getConfig()]);
  const tz = await zoneFor(payload);
  const out = {
    issueKey, summary: read.issue.summary, viewer: accountId, tz, config, areas: dir.areas,
    now: service.now().toISOString(), outage: null, assessment: null, notifications: [], receipts: [],
  };
  if (!v) return out;
  const [check, people, receipts] = await Promise.all([
    loggerCheck({ cloudId: context?.cloudId, issue: read.issue, accountId }),
    incidentPeople({ cloudId: context?.cloudId, issueId: payload?.issueId || context?.extension?.issue?.id, issue: read.issue }),
    service.listReceipts({ issueKey }),
  ]);
  return { ...out, ...v, loggerCheck: check, people, receipts: await receiptViews(receipts.slice(-40), tz), psaps: dir.psaps };
});

resolver.define('declareOutage', async ({ payload, context }) => {
  const by = accountIdOf(context);
  if (!by) return NO_USER;
  const issueKey = issueKeyOf(payload, context);
  if (!issueKey) return { ok: false, errors: ['an issue key is required'] };
  const read = await readIssue(issueKey);
  if (read.error) return { ok: false, errors: [read.error] };
  const tz = await zoneFor(payload);
  const at = service.now();
  const w = whens(payload, tz, at);
  const discoveredAt = w.pick(payload?.discoveredText);
  const startAt = w.pick(payload?.startText, { relativeTo: discoveredAt });
  if (w.errors.length) return { ok: false, errors: w.errors };
  return service.declareOutage({
    issueKey, serviceType: payload?.serviceType, areaIds: payload?.areaIds, startAt, discoveredAt, completeLoss: payload?.completeLoss === true,
    facts: payload?.facts, impact: payload?.impact, cause: payload?.cause, eta: payload?.etaText ? w.pick(payload.etaText) : null, by,
  });
});

resolver.define('updateOutage', async ({ payload, context }) => {
  const by = accountIdOf(context);
  if (!by) return NO_USER;
  const issueKey = issueKeyOf(payload, context);
  const read = issueKey ? await readIssue(issueKey) : { error: 'an issue key is required' };
  if (read.error) return { ok: false, errors: [read.error] };
  const current = await service.getOutage(issueKey);
  if (!current) return { ok: false, errors: [`no outage declared on ${issueKey}`] };
  const tz = await zoneFor(payload);
  const w = whens(payload, tz, service.now());
  const { areaIds, completeLoss, facts, impact, cause, startText, etaText } = payload || {};
  const patch = {};
  for (const [k, v] of Object.entries({ areaIds, completeLoss, facts, impact, cause })) if (v !== undefined) patch[k] = v;
  if (startText) patch.startAt = w.pick(startText, { relativeTo: current.outage.discoveredAt });
  if (etaText !== undefined) patch.eta = etaText ? w.pick(etaText) : null;
  if (w.errors.length) return { ok: false, errors: w.errors };
  return service.updateOutage({ issueKey, patch, by });
});

resolver.define('restoreOutage', async ({ payload, context }) => {
  const by = accountIdOf(context);
  if (!by) return NO_USER;
  const issueKey = issueKeyOf(payload, context);
  const read = issueKey ? await readIssue(issueKey) : { error: 'an issue key is required' };
  if (read.error) return { ok: false, errors: [read.error] };
  const w = whens(payload, await zoneFor(payload), service.now());
  const endAt = w.pick(payload?.endText);
  if (w.errors.length) return { ok: false, errors: w.errors };
  return service.restoreOutage({ issueKey, endAt, by });
});

resolver.define('draftNotice', async ({ payload, context }) => {
  const issueKey = issueKeyOf(payload, context);
  const read = issueKey ? await readIssue(issueKey) : { error: 'an issue key is required' };
  if (read.error) return { ok: false, errors: [read.error] };
  return service.draftFor({ issueKey, psapId: payload?.psapId, messageType: payload?.messageType });
});

async function logAs({ args, context, tz }) {
  const by = accountIdOf(context);
  if (!by) return NO_USER;
  const issueKey = issueKeyOf(args, context);
  const read = issueKey ? await readIssue(issueKey) : { error: 'an issue key is required' };
  if (read.error) return { ok: false, errors: [read.error] };
  const w = whens(args, tz, service.now());
  const at = args.atText ? w.pick(args.atText) : null;
  if (w.errors.length) return { ok: false, errors: w.errors };
  const check = await loggerCheck({ cloudId: context?.cloudId, issue: read.issue, accountId: by });
  return service.logNotification({
    issueKey, obligationId: args.obligationId, channel: args.channel, at, reference: args.reference, content: args.content,
    useDraft: args.useDraft === true, by, loggerCheck: check,
  });
}
resolver.define('logNotification', async ({ payload, context }) => logAs({ args: payload || {}, context, tz: await zoneFor(payload) }));

resolver.define('confirmContact', async ({ payload, context }) => {
  const by = accountIdOf(context);
  return by ? service.confirmContact({ psapId: payload?.psapId, by }) : NO_USER;
});

resolver.define('getNoc', async ({ payload, context }) => {
  const accountId = accountIdOf(context);
  const candidates = (await kv.queryPrefix('outage:')).map((r) => r.value).filter((o) => !o.isDemo).map((o) => o.issueKey);
  const visible = candidates.length ? await visibleIssueKeys(candidates) : { keys: new Set() };
  const [board, dir, config, demo, status] = await Promise.all([
    service.listOutages({ visibleKeys: visible.keys }), service.directoryView(), service.getConfig(), service.demoLoaded(), service.connectorStatus(),
  ]);
  const exposure = board.live.reduce((t, v) => ({ latePsaps: t.latePsaps + v.assessment.exposure.latePsaps, usd: t.usd + v.assessment.exposure.usd }), { latePsaps: 0, usd: 0 });
  return {
    viewer: accountId, tz: await zoneFor(payload), exposure, now: service.now().toISOString(), live: board.live, closed: board.closed.slice(0, 50),
    areas: dir.areas, psaps: dir.psaps, config, demoLoaded: demo, connector: status, searchError: visible.error || null,
  };
});

resolver.define('importDirectory', async ({ payload, context }) => service.importDirectory({
  type: payload?.type, text: payload?.text, dryRun: payload?.dryRun !== false, by: accountIdOf(context),
}));
resolver.define('saveConfig', async ({ payload, context }) => {
  const by = accountIdOf(context);
  return by ? service.saveConfig({ provider: payload?.provider, policy: payload?.policy, by }) : NO_USER;
});
resolver.define('listReceipts', async ({ payload }) => {
  const all = await service.listReceipts({ issueKey: payload?.issueKey || null });
  return { receipts: await receiptViews(all.slice(-(Number(payload?.limit) || 100)), await zoneFor(payload)), chain: await service.verifyReceiptChain() };
});
resolver.define('verifyChain', async () => service.verifyReceiptChain());
resolver.define('exportEvidence', async ({ payload, context }) => {
  const issueKey = issueKeyOf(payload, context);
  const demo = issueKey && (await service.getOutage(issueKey))?.outage.isDemo;
  if (issueKey && !demo) { const read = await readIssue(issueKey); if (read.error) return { ok: false, errors: [read.error] }; }
  return issueKey ? service.exportEvidence(issueKey) : { ok: false, errors: ['an issue key is required'] };
});
resolver.define('loadDemo', async ({ context }) => {
  const by = accountIdOf(context);
  return by ? service.loadDemo({ by }) : NO_USER;
});
resolver.define('purgeDemo', async ({ context }) => {
  const by = accountIdOf(context);
  return by ? service.purgeDemo({ by }) : NO_USER;
});
resolver.define('syncDirectory', async () => ingestDirectory((await service.connectorStatus()).connectionId));

export const handler = resolver.getDefinitions();
// manifest.yml resolverFn points at index.resolver.
export { handler as resolver };

// --- Rovo action / MCP handlers (same handlers, two surfaces) ----------------
// Handlers receive (payload, context); the invoking user's accountId comes from
// the context, never from LLM-supplied inputs, and Jira's own permissions decide
// which incidents the user may see. Live-site check of the context shape is owed.
async function actionViewer(args, context) {
  return accountIdOf({ ...context, accountId: context?.accountId || args?.context?.accountId || null });
}

const usd = (n) => `$${n.toLocaleString('en-US')}`;
const exposureView = (e) => ({
  latePsaps: e.latePsaps, baseForfeitureUsd: e.usd,
  text: e.latePsaps ? `${usd(e.usd)} base forfeiture exposure for ${e.latePsaps} late 911 centre notice${e.latePsaps === 1 ? '' : 's'}, ${e.cite}` : `No late 911 centre notices, so no exposure under ${e.cite}`,
  basis: 'FCC 23-81 para. 49 prices each late PSAP notice at $10,000 for the first 500, $5,000 for the next 500, $1,000 after. It is the FCC proposed formula in a Notice of Apparent Liability, an estimate and not an assessed penalty.',
});
const dutyView = (o, tz) => ({
  id: o.id, duty: obligationLabel(o), dueAt: o.dueAt, dueLocal: formatZoned(o.dueAt, tz), exposureUsd: o.exposureUsd ?? null, minutesLeft: o.minutesLeft, status: o.status, provisional: o.provisional,
  provisionalReason: o.provisionalReason, clause: o.clause, clauseText: o.clauseText, doneAt: o.doneAt, doneLocal: o.doneAt ? formatZoned(o.doneAt, tz) : null, lateMinutes: o.doneAt ? o.lateMinutes : undefined,
});

export async function assessOutageAction(args = {}, context) {
  if (!(await actionViewer(args, context))) return { error: 'No user context: Ringdown answers only for a signed-in Jira user.' };
  const issueKey = issueKeyOf(args);
  if (!issueKey) return { error: 'issueKey is required, for example INC-204.' };
  const read = await readIssue(issueKey);
  if (read.error) return { error: read.error };
  const v = await service.getOutage(issueKey);
  if (!v) return { issueKey, declared: false, note: `No outage is declared on ${issueKey}. A person declares it in the Ringdown panel; Ringdown does not infer outages.` };
  const a = v.assessment;
  const tz = await zoneFor({});
  return {
    issueKey, declared: true, verdict: a.verdict, state: a.state, discoveredAt: a.discoveredAt, discoveredLocal: formatZoned(a.discoveredAt, tz), timeZone: tz,
    exposure: exposureView(a.exposure),
    meter: { subscribers: a.meter.subscribers, durationMin: Math.round(a.meter.durationMin), userMinutes: a.meter.userMinutes, threshold: a.meter.threshold, reportableAt: a.meter.reportableAt },
    duties: a.obligations.filter((o) => o.kind !== 'CONTACT_CONFIRM').map((o) => dutyView(o, tz)),
    staleContacts: a.obligations.filter((o) => o.kind === 'CONTACT_CONFIRM').map((o) => dutyView(o, tz)),
    warnings: a.warnings, notModelled: a.notModelled,
    note: 'Deterministic duties computed from the recorded facts under 47 CFR 4.9. provisional means a fact is unknown or the outage is still short of a threshold; the clock already runs from discovery. Ringdown calls no one and files nothing.',
  };
}

export async function draftPsapNotice(args = {}, context) {
  if (!(await actionViewer(args, context))) return { error: 'No user context: Ringdown answers only for a signed-in Jira user.' };
  const issueKey = issueKeyOf(args);
  if (!issueKey) return { error: 'issueKey is required, for example INC-204.' };
  const read = await readIssue(issueKey);
  if (read.error) return { error: read.error };
  const v = await service.getOutage(issueKey);
  if (!v) return { error: `No outage is declared on ${issueKey}.` };
  const want = String(args.psap || '').trim().toLowerCase();
  const targets = v.assessment.obligations.filter((o) => o.kind === 'PSAP_NOTICE');
  const hits = targets.filter((o) => o.target.id === want || (want && o.target.name.toLowerCase().includes(want)));
  if (!hits.length) return { error: `No notice target matches "${args.psap || ''}". Targets: ${targets.map((o) => `${o.target.name} (${o.target.id})`).join('; ') || 'none on the recorded facts'}.` };
  if (hits.length > 1) return { error: `"${args.psap}" matches several PSAPs: ${hits.map((o) => `${o.target.name} (${o.target.id})`).join('; ')}. Ask which one.` };
  const r = await service.draftFor({ issueKey, psapId: hits[0].target.id, messageType: args.messageType });
  if (!r.ok) return { error: r.errors.join('; ') };
  return {
    psap: r.draft.psapName, messageType: r.draft.messageType, complete: r.draft.complete, missingFields: r.draft.fields.filter((f) => f.status === 'missing').map((f) => `${f.id} ${f.label}`),
    text: r.draft.text, contentHash: r.draft.contentHash,
    note: 'Draft only. A person reviews it, telephones the facility and sends it in writing, then logs the notice. Fields shown as MISSING are not in the outage record: do not invent them.',
  };
}

export async function logNotificationAction(args = {}, context) {
  const by = await actionViewer(args, context);
  if (!by) return { error: 'No user context: Ringdown records who made each notice, so it needs a signed-in Jira user.' };
  const issueKey = issueKeyOf(args);
  if (!issueKey) return { error: 'issueKey is required, for example INC-204.' };
  const v = issueKey ? await service.getOutage(issueKey) : null;
  const ob = v?.assessment.obligations.find((o) => o.id === args.obligationId);
  if (args.confirmedByPerson !== true) {
    return {
      needsConfirmation: true, issueKey, obligationId: args.obligationId, duty: ob ? obligationLabel(ob) : null, dueAt: ob?.dueAt || null,
      prompt: 'Ask the person: did you already make this notice yourself (telephone and written for a PSAP, NORS for the FCC)? Ringdown records only a notice a human already made. If yes, call this action again with confirmedByPerson=true, the channel, and the time it was made.',
    };
  }
  const r = await logAs({ args: { ...args, atText: args.madeAt }, context: { ...context, accountId: by }, tz: await zoneFor({}) });
  if (!r.ok) return { error: r.errors.join('; ') };
  return {
    logged: true, duty: obligationLabel(ob), madeAt: r.notification.at, madeLocal: formatZoned(r.notification.at, await zoneFor({})), lateMinutes: r.notification.lateMinutes, receiptSeq: r.receipt.seq, receiptHash: r.receipt.hash,
    nextVerdict: r.assessment.nextDuty ? `Next open duty: ${obligationLabel(r.assessment.nextDuty)} due ${formatZoned(r.assessment.nextDuty.dueAt, await zoneFor({}))}` : 'No open duties on this outage.',
  };
}

export async function listDueObligations(args = {}, context) {
  if (!(await actionViewer(args, context))) return { error: 'No user context: Ringdown answers only for a signed-in Jira user.' };
  const within = Number.isFinite(Number(args.withinMinutes)) && Number(args.withinMinutes) > 0 ? Number(args.withinMinutes) : 120;
  const keys = (await kv.queryPrefix('outage:')).map((r) => r.value).filter((o) => !o.isDemo).map((o) => o.issueKey);
  const visible = keys.length ? await visibleIssueKeys(keys) : { keys: new Set() };
  if (visible.error) return { error: visible.error };
  const board = await service.listOutages({ visibleKeys: visible.keys });
  const tz = await zoneFor({});
  const exposure = exposureView(board.live.reduce((t, x) => ({ latePsaps: t.latePsaps + x.assessment.exposure.latePsaps, usd: t.usd + x.assessment.exposure.usd, cite: x.assessment.exposure.cite }), { latePsaps: 0, usd: 0, cite: 'FCC 23-81 para. 49 (proposed base forfeiture)' }));
  const items = board.live.flatMap((x) => x.assessment.obligations
    .filter((o) => o.kind !== 'CONTACT_CONFIRM' && o.status !== 'done' && o.minutesLeft <= within)
    .map((o) => ({ issueKey: x.outage.issueKey, ...dutyView(o, tz) })))
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt)).slice(0, 50);
  return { asOf: service.now().toISOString(), timeZone: tz, withinMinutes: within, exposure, count: items.length, items, note: 'Open duties across outages you can see, overdue first. Deterministic, computed at read time.' };
}

// --- scheduledTrigger ---------------------------------------------------------
// Every five minutes, asApp + KVS only. Comments and labels the incident once per
// duty and tier when a deadline is within ten minutes or past.
export async function clock() {
  return service.clockScan({ notify: notifyClock });
}

// --- graph:connector handlers ----------------------------------------------
export async function validateConnection() {
  // The connector pushes only the PSAP directory and service areas held in
  // Forge KVS; there is nothing external to authenticate against.
  return { success: true, message: 'Connection accepted. Ringdown writes its PSAP directory and service areas to Teamwork Graph; no external system is contacted.' };
}

async function siteBaseUrl() {
  const response = await api.asApp().requestJira(route`/rest/api/3/serverInfo`, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`Jira serverInfo HTTP ${response.status}`);
  const { baseUrl } = await response.json();
  if (!baseUrl) throw new Error('Jira serverInfo returned no baseUrl');
  return baseUrl.replace(/\/$/, '');
}

// https://<site>/jira/apps/<appId>/<envId>: the Ringdown NOC page of this installation.
async function appDeepLink() {
  const { appAri, environmentAri } = getAppContext();
  const appId = /app\/([^/]+)$/.exec(appAri)?.[1];
  const envId = /environment\/[^/]+\/([^/]+)$/.exec(environmentAri)?.[1];
  if (!appId || !envId) throw new Error('Forge app context has no app or environment id');
  return `${await siteBaseUrl()}/jira/apps/${appId}/${envId}`;
}

async function ingestDirectory(connectionId) {
  if (!connectionId) return { success: false, message: 'Connect the Ringdown directory in Atlassian Administration first (Apps, Connected apps, Teamwork Graph connectors).' };
  let ingested = 0;
  const rejected = [];
  try {
    const { objects } = await service.prepareConnectorIngest({ baseUrl: await appDeepLink() });
    for (const batch of batches(objects)) {
      const response = await graph.setObjects({ objects: batch, connectionId });
      if (!response?.success) { rejected.push({ error: response?.error || 'setObjects returned success=false' }); continue; }
      ingested += response.results?.accepted?.length ?? batch.length;
      for (const r of response.results?.rejected || []) rejected.push(r);
    }
  } catch (e) {
    return { success: false, message: `Teamwork Graph ingest failed: ${e.message}` };
  }
  await service.saveConnectorStatus({ connectionId, ingested, rejected, ingestedAt: service.now().toISOString() });
  return { success: rejected.length === 0, ingested, rejected, message: `${ingested} directory objects ingested, ${rejected.length} rejected.` };
}

export async function onConnectionChange(request = {}) {
  const { action, connectionId } = request.body || request;
  if (action === 'DELETED') {
    // Atlassian deletes ingested graph data automatically; clean local state.
    await kv.delete('conn:status');
    return { success: true, action, message: 'Local connector state cleared; graph data removal is handled by Atlassian.' };
  }
  return { action, ...(await ingestDirectory(connectionId)) };
}
