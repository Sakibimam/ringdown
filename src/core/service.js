// Ringdown service: directory, outages, human-logged notifications, receipts.
// Everything decidable offline lives here or in src/part4; src/index.js only
// adapts Forge surfaces (resolvers, Rovo actions, trigger, connector).
//
// Invariants:
// - Duties are computed (src/part4/engine.js), never stored: a stored duty
//   could go stale; the record, the directory and the clock are the inputs.
// - Ringdown never contacts anyone and never files NORS. logNotification
//   records a notice a person already made, with who, when, how, and a hash
//   of the text they sent.
// - Every write appends to one SHA-256 hash-chained receipt log.
import { assessOutage, contactFreshness, validateOutageInput, FACTS, FACT_VALUES } from '../part4/engine.js';
import { draftNotice } from '../part4/notice.js';
import { validZone, plural } from '../part4/time.js';
import { hashObject, sha256 } from './hash.js';
import { parseDirectory } from './directory.js';
import { buildDirectoryObjects } from './graph.js';
import { loggerDecision } from './twg.js';
import { validIssueKeys } from './jira.js';
import { DEMO_PROVIDER, demoDirectory, replayHistory } from './seed.js';

export function createMemoryKv() {
  const map = new Map();
  return {
    async get(key) { return map.has(key) ? structuredClone(map.get(key)) : undefined; },
    async set(key, value) { map.set(key, structuredClone(value)); },
    async delete(key) { map.delete(key); },
    async claim(key, value) {
      if (map.has(key)) return false;
      map.set(key, structuredClone(value));
      return true;
    },
    async queryPrefix(prefix) {
      return [...map.entries()].filter(([k]) => k.startsWith(prefix))
        .map(([key, value]) => ({ key, value: structuredClone(value) }));
    },
    _map: map,
  };
}

const GENESIS = 'ringdown-genesis';
const MIN = 60000;
const CHANNELS = ['phone', 'email', 'phone+email', 'agreed-alternative', 'NORS'];
const ALERT_KINDS = new Set(['PSAP_NOTICE', 'PSAP_FOLLOWUP', 'FCC_NOTIFICATION', 'FCC_INITIAL', 'FCC_FINAL']);
const ALERT_WINDOW_MIN = 10;
const KIND_LABEL = {
  PSAP_NOTICE: 'PSAP notice', PSAP_FOLLOWUP: 'PSAP follow-up', FCC_NOTIFICATION: 'FCC notification',
  FCC_INITIAL: 'FCC initial report', FCC_FINAL: 'FCC final report', CONTACT_CONFIRM: 'Contact confirmation',
};
export const DEFAULT_CONFIG = { provider: { name: '', contactName: '', phone: '', email: '', timezone: '' }, policy: { enforceTeam: true } };

const fail = (...errors) => ({ ok: false, errors: errors.flat() });
const clean = (v, max) => String(v ?? '').trim().slice(0, max);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
let fallbackSeq = 0;

export const obligationLabel = (o) => `${KIND_LABEL[o.kind] || o.kind}${o.target?.type === 'psap' ? ` for ${o.target.name}` : ''}`;

export function createService({ kv, now = () => new Date(), idGen, receiptTags = {} } = {}) {
  if (!kv) throw new Error('createService requires a kv store');
  const nextId = idGen || ((prefix) => `${prefix}_${now().getTime().toString(36)}${(++fallbackSeq).toString(36)}`);
  const rows = async (prefix) => (await kv.queryPrefix(prefix)).map((r) => r.value);
  const mapOf = async (prefix) => new Map((await rows(prefix)).map((r) => [r.id, r]));
  const areaMap = () => mapOf('area:');
  const psapMap = () => mapOf('psap:');
  const notificationsOf = async (issueKey) => (await rows(`notif:${issueKey}:`))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.id.localeCompare(b.id));

  // The receipt key is claimed create-if-absent, so a concurrent append or a
  // stale meta:receipts (its write failed) moves on to the next seq instead of
  // overwriting a receipt. meta is only the starting hint.
  async function appendReceipt(fields) {
    let { seq, lastHash } = (await kv.get('meta:receipts')) || { seq: 0, lastHash: GENESIS };
    for (;;) {
      const receipt = { seq: seq + 1, prevHash: lastHash, at: now().toISOString(), ...receiptTags, ...fields };
      receipt.hash = hashObject(receipt);
      const key = `receipt:${String(receipt.seq).padStart(8, '0')}`;
      if (await kv.claim(key, receipt)) {
        await kv.set('meta:receipts', { seq: receipt.seq, lastHash: receipt.hash });
        return receipt;
      }
      ({ seq, hash: lastHash } = await kv.get(key));
    }
  }

  async function getConfig() {
    const saved = (await kv.get('config:main')) || {};
    return { provider: { ...DEFAULT_CONFIG.provider, ...saved.provider }, policy: { ...DEFAULT_CONFIG.policy, ...saved.policy } };
  }

  async function view(outage, ctx) {
    const notifications = await notificationsOf(outage.issueKey);
    const at = now();
    return { outage, notifications, assessment: assessOutage(outage, { areas: ctx.areas, psaps: ctx.psaps, notifications, now: at }) };
  }
  const context = async () => ({ areas: await areaMap(), psaps: await psapMap() });

  const normFacts = (facts = {}) => Object.fromEntries(FACTS.map((k) => [k, FACT_VALUES.includes(facts[k]) ? facts[k] : 'unknown']));
  const isoOrNull = (v) => { if (!v) return null; const t = Date.parse(v); return Number.isNaN(t) ? undefined : new Date(t).toISOString(); };

  const service = {
    now,
    getConfig,
    context,

    // --- directory ----------------------------------------------------------
    async listAreas() { return (await rows('area:')).sort((a, b) => a.name.localeCompare(b.name)); },
    async listPsaps() { return (await rows('psap:')).sort((a, b) => a.name.localeCompare(b.name)); },

    async directoryView() {
      const [areas, psaps] = await Promise.all([service.listAreas(), service.listPsaps()]);
      const at = now();
      return {
        areas,
        psaps: psaps.map((p) => ({ ...p, freshness: contactFreshness(p, at), servedBy: areas.filter((a) => (a.psapIds || []).includes(p.id)).map((a) => a.name) })),
      };
    },

    /** type: 'psaps' | 'areas'. All-or-nothing: one bad row saves nothing. */
    async importDirectory({ type, text, dryRun = true, by }) {
      if (!['psaps', 'areas'].includes(type)) return fail('type must be psaps or areas');
      if (!dryRun && !by) return fail('a signed-in user is required to import');
      const known = new Set((await psapMap()).keys());
      const parsed = parseDirectory(type, text, { now: now(), known });
      const result = { ok: parsed.errors.length === 0, dryRun, type, valid: parsed.rows.filter((r) => !r.errors.length).length, errors: parsed.errors, saved: [] };
      if (!result.ok || dryRun) return result;
      const stamp = now().toISOString();
      for (const { value } of parsed.rows) {
        const prefix = type === 'psaps' ? 'psap' : 'area';
        const old = await kv.get(`${prefix}:${value.id}`);
        await kv.set(`${prefix}:${value.id}`, { ...value, isDemo: false, version: (old?.version || 0) + 1, createdAt: old?.createdAt || stamp, updatedAt: stamp });
        result.saved.push(value.id);
      }
      result.receipt = await appendReceipt({ action: 'directory-imported', by, detail: `Imported ${result.saved.length} ${type}`, type, ids: result.saved, contentHash: sha256(text) });
      return result;
    },

    async confirmContact({ psapId, by }) {
      if (!by) return fail('a signed-in user is required');
      const psap = await kv.get(`psap:${psapId}`);
      if (!psap) return fail(`unknown PSAP ${psapId}`);
      const stamp = now().toISOString();
      const next = { ...psap, contactConfirmedAt: stamp, version: (psap.version || 1) + 1, updatedAt: stamp };
      await kv.set(`psap:${psapId}`, next);
      const receipt = await appendReceipt({
        action: 'contact-confirmed', by, psapId, previous: psap.contactConfirmedAt || null,
        detail: `Confirmed contact for ${psap.name} (${psap.contactName || 'no name'}, ${psap.phone || 'no phone'})`, clause: psap.kind === '988' ? '47 CFR 4.9(i)(1)' : '47 CFR 4.9(h)(1)',
      });
      return { ok: true, psap: next, receipt };
    },

    // --- provider settings --------------------------------------------------
    async saveConfig({ provider = {}, policy = {}, by }) {
      if (!by) return fail('a signed-in user is required');
      const prev = await getConfig();
      const next = {
        provider: {
          name: clean(provider.name ?? prev.provider.name, 120), contactName: clean(provider.contactName ?? prev.provider.contactName, 80),
          phone: clean(provider.phone ?? prev.provider.phone, 40), email: clean(provider.email ?? prev.provider.email, 120),
          timezone: clean(provider.timezone ?? prev.provider.timezone, 60),
        },
        policy: { enforceTeam: (policy.enforceTeam ?? prev.policy.enforceTeam) !== false },
      };
      const errors = [];
      if (next.provider.phone && next.provider.phone.replace(/\D/g, '').length < 10) errors.push('provider phone needs at least 10 digits');
      if (next.provider.email && !EMAIL.test(next.provider.email)) errors.push('provider email is not valid');
      if (next.provider.timezone && !validZone(next.provider.timezone)) errors.push(`unknown time zone ${next.provider.timezone}`);
      if (errors.length) return fail(errors);
      await kv.set('config:main', next);
      const changed = [...Object.keys(next.provider).filter((k) => next.provider[k] !== prev.provider[k]).map((k) => `provider.${k}`),
        ...(next.policy.enforceTeam !== prev.policy.enforceTeam ? ['policy.enforceTeam'] : [])];
      const receipt = changed.length ? await appendReceipt({ action: 'config-updated', by, detail: `Updated ${changed.join(', ')}`, changed }) : null;
      return { ok: true, config: next, receipt };
    },

    // --- outages ------------------------------------------------------------
    /** opts.demo is internal: only the seed passes it; no resolver forwards it. */
    async declareOutage(input, opts = {}) {
      const key = validIssueKeys([input.issueKey])[0];
      if (!key) return fail('issueKey is not a Jira issue key');
      if (!input.by) return fail('a signed-in user is required to declare an outage');
      const areas = await areaMap();
      const { errors, areaIds } = validateOutageInput(input, { areas, now: now() });
      const eta = isoOrNull(input.eta);
      if (eta === undefined) errors.push('expected restoration time is not a valid time');
      if (errors.length) return fail(errors);
      const at = now().toISOString();
      const outage = {
        issueKey: key, serviceType: input.serviceType, areaIds,
        startAt: new Date(input.startAt).toISOString(), discoveredAt: new Date(input.discoveredAt).toISOString(), endAt: null,
        completeLoss: input.completeLoss === true, facts: normFacts(input.facts),
        impact: clean(input.impact, 500), cause: clean(input.cause, 300), eta,
        declaredBy: input.by, declaredAt: at, isDemo: opts.demo === true, version: 1,
      };
      if (!(await kv.claim(`outage:${key}`, outage))) return fail(`${key} already has a declared outage: update it instead`);
      const ctx = { areas, psaps: await psapMap() };
      const v = await view(outage, ctx);
      const receipt = await appendReceipt({
        action: 'outage-declared', issueKey: key, by: input.by, outageHash: hashObject(outage),
        detail: `Declared ${outage.serviceType} outage on ${plural(areaIds.length, 'area')}, started ${outage.startAt}, discovered ${outage.discoveredAt}`,
        discoveredAt: outage.discoveredAt, startAt: outage.startAt, verdict: v.assessment.verdict,
        dutyIds: v.assessment.obligations.filter((o) => o.kind !== 'CONTACT_CONFIRM').map((o) => o.id),
      });
      return { ok: true, ...v, receipt };
    },

    /** discoveredAt is the legal clock anchor and cannot be edited. */
    async updateOutage({ issueKey, patch = {}, by }) {
      if (!by) return fail('a signed-in user is required');
      const old = await kv.get(`outage:${issueKey}`);
      if (!old) return fail(`no outage declared on ${issueKey}`);
      if ('discoveredAt' in patch || 'serviceType' in patch) return fail('discovery time and service type cannot be changed after declaring; they anchor the FCC clocks');
      const areas = await areaMap();
      const merged = { ...old, ...patch, facts: { ...old.facts, ...(patch.facts || {}) } };
      const { errors, areaIds } = validateOutageInput(merged, { areas, now: now() });
      const eta = 'eta' in patch ? isoOrNull(patch.eta) : old.eta;
      if (eta === undefined) errors.push('expected restoration time is not a valid time');
      if (merged.endAt && Date.parse(merged.endAt) < Date.parse(merged.startAt)) errors.push('start time cannot be after restoration');
      if (errors.length) return fail(errors);
      const next = {
        ...old, areaIds, startAt: new Date(merged.startAt).toISOString(), completeLoss: merged.completeLoss === true, facts: normFacts(merged.facts),
        impact: clean(merged.impact, 500), cause: clean(merged.cause, 300), eta, version: old.version + 1,
      };
      const changes = [];
      const diff = (field, from, to) => { if (JSON.stringify(from) !== JSON.stringify(to)) changes.push({ field, from, to }); };
      diff('areaIds', old.areaIds, next.areaIds); diff('startAt', old.startAt, next.startAt); diff('completeLoss', old.completeLoss, next.completeLoss);
      for (const k of FACTS) diff(`facts.${k}`, old.facts[k], next.facts[k]);
      diff('impact', old.impact, next.impact); diff('cause', old.cause, next.cause); diff('eta', old.eta, next.eta);
      const ctx = await context();
      if (!changes.length) return { ok: true, unchanged: true, ...(await view(old, ctx)) };
      await kv.set(`outage:${issueKey}`, next);
      const v = await view(next, ctx);
      const receipt = await appendReceipt({
        action: 'outage-updated', issueKey, by, changes, outageHash: hashObject(next), verdict: v.assessment.verdict,
        detail: `Changed ${changes.map((c) => c.field).join(', ')}`,
      });
      return { ok: true, ...v, receipt };
    },

    async restoreOutage({ issueKey, endAt, by }) {
      if (!by) return fail('a signed-in user is required');
      const old = await kv.get(`outage:${issueKey}`);
      if (!old) return fail(`no outage declared on ${issueKey}`);
      const end = Date.parse(endAt);
      if (Number.isNaN(end)) return fail('restoration time is not a valid time');
      if (end < Date.parse(old.startAt)) return fail('restoration cannot be before the outage started');
      if (end > now().getTime() + MIN) return fail('restoration time is in the future');
      const next = { ...old, endAt: new Date(end).toISOString(), version: old.version + 1 };
      await kv.set(`outage:${issueKey}`, next);
      const v = await view(next, await context());
      const receipt = await appendReceipt({
        action: 'outage-restored', issueKey, by, endAt: next.endAt, outageHash: hashObject(next),
        detail: `Service restored ${next.endAt}; ${Math.round(v.assessment.meter.durationMin)} minutes, ${v.assessment.meter.userMinutes.toLocaleString('en-US')} user-minutes`,
      });
      return { ok: true, ...v, receipt };
    },

    async getOutage(issueKey) {
      const outage = await kv.get(`outage:${issueKey}`);
      return outage ? view(outage, await context()) : null;
    },

    /** Live board order: soonest open duty first, overdue duties first of all; closed outages after. */
    async listOutages({ visibleKeys = null } = {}) {
      const ctx = await context();
      const all = await rows('outage:');
      const picked = all.filter((o) => o.isDemo || !visibleKeys || visibleKeys.has(o.issueKey));
      const views = await Promise.all(picked.map((o) => view(o, ctx)));
      const due = (v) => (v.assessment.nextDuty ? Date.parse(v.assessment.nextDuty.dueAt) : Infinity);
      const live = views.filter((v) => v.assessment.state !== 'closed').sort((a, b) => due(a) - due(b) || a.outage.issueKey.localeCompare(b.outage.issueKey));
      const closed = views.filter((v) => v.assessment.state === 'closed').sort((a, b) => Date.parse(b.outage.endAt) - Date.parse(a.outage.endAt));
      return { live, closed };
    },

    async draftFor({ issueKey, psapId, messageType }) {
      const v = await service.getOutage(issueKey);
      if (!v) return fail(`no outage declared on ${issueKey}`);
      const target = v.assessment.obligations.find((o) => o.target?.id === psapId && o.kind === 'PSAP_NOTICE');
      if (!target) return fail('that PSAP is not a notice target for this outage on the recorded facts');
      const ctx = await context();
      const draft = draftNotice({
        outage: v.outage, psap: ctx.psaps.get(psapId), areas: ctx.areas, psaps: ctx.psaps,
        provider: (await getConfig()).provider, notifications: v.notifications, messageType,
      });
      return { ok: true, draft };
    },

    /**
     * Record a notice a person already made. loggerCheck is the Teamwork Graph
     * team verdict from index.js; policy decides whether it can block.
     */
    async logNotification({ issueKey, obligationId, channel, at, reference, content, useDraft = false, by, loggerCheck = null }) {
      if (!by) return fail('a signed-in user is required: Ringdown records who made each notice');
      const v = await service.getOutage(issueKey);
      if (!v) return fail(`no outage declared on ${issueKey}`);
      const ob = v.assessment.obligations.find((o) => o.id === obligationId);
      if (!ob || ob.kind === 'CONTACT_CONFIRM') return fail(`${obligationId} is not a notice duty on this outage`);
      if (ob.status === 'done') return fail(`${obligationLabel(ob)} was already logged at ${ob.doneAt}`);
      if (!CHANNELS.includes(channel)) return fail(`channel must be one of ${CHANNELS.join(', ')}`);
      if (ob.target.type === 'fcc' && channel !== 'NORS') return fail('FCC duties are filed in NORS: choose NORS and record the NORS reference');
      if (ob.target.type === 'psap' && channel === 'NORS') return fail('a PSAP is told by telephone and in writing, not through NORS');
      const config = await getConfig();
      const decision = loggerDecision(loggerCheck, config.policy);
      if (!decision.allowed) return fail(decision.reason);
      const madeAt = at ? Date.parse(at) : now().getTime();
      if (Number.isNaN(madeAt)) return fail('notice time is not a valid time');
      if (madeAt > now().getTime() + MIN) return fail('notice time is in the future: log a notice only after it was made');
      if (madeAt < Date.parse(v.outage.discoveredAt)) return fail('a notice cannot predate discovery of the outage');
      let text = clean(content, 8000);
      let contentSource = text ? 'pasted' : 'none';
      if (useDraft && ob.target.type === 'psap') {
        const ctx = await context();
        text = draftNotice({
          outage: v.outage, psap: ctx.psaps.get(ob.target.id), areas: ctx.areas, psaps: ctx.psaps, provider: config.provider,
          notifications: v.notifications, messageType: ob.kind === 'PSAP_FOLLOWUP' ? (v.outage.endAt ? 'final' : 'update') : undefined,
        }).text;
        contentSource = 'draft';
      }
      // One notice per duty, claimed atomically so two people cannot both log it.
      if (!(await kv.claim(`notified:${issueKey}:${obligationId}`, { by, at: new Date(madeAt).toISOString() }))) {
        return fail(`${obligationLabel(ob)} was just logged by someone else`);
      }
      const dueMs = Date.parse(ob.dueAt);
      const notification = {
        id: nextId('ntf'), issueKey, obligationId, kind: ob.kind, target: ob.target, channel, at: new Date(madeAt).toISOString(), by,
        reference: clean(reference, 120) || null, contentHash: text ? sha256(text) : null, contentSource,
        clause: ob.clause, dueAt: ob.dueAt, lateMinutes: madeAt > dueMs ? Math.ceil((madeAt - dueMs) / MIN) : 0,
        provisionalWhenLogged: ob.provisional, loggerCheck: loggerCheck?.status || 'UNCHECKED', isDemo: v.outage.isDemo === true,
        meansNote: ob.target.type === 'psap' && channel !== 'phone+email' && channel !== 'agreed-alternative'
          ? '47 CFR 4.9(h)(3): notice must be by telephone and in writing by electronic means unless another method was agreed in writing in advance' : null,
      };
      try {
        await kv.set(`notif:${issueKey}:${notification.id}`, notification);
      } catch (e) {
        await kv.delete(`notified:${issueKey}:${obligationId}`);
        throw e;
      }
      const receipt = await appendReceipt({
        action: 'notification-logged', issueKey, by, obligationId, notificationId: notification.id, target: ob.target, channel,
        madeAt: notification.at, dueAt: ob.dueAt, lateMinutes: notification.lateMinutes, contentHash: notification.contentHash,
        contentSource, reference: notification.reference, clause: ob.clause, loggerCheck: notification.loggerCheck,
        detail: `${obligationLabel(ob)} logged as made by ${channel}${notification.lateMinutes ? `, ${notification.lateMinutes} min late` : ', on time'}`,
      });
      return { ok: true, notification, receipt, ...(await service.getOutage(issueKey)) };
    },

    // --- receipts and evidence ----------------------------------------------
    async listReceipts({ issueKey = null, issueKeys = null } = {}) {
      const all = (await rows('receipt:')).sort((a, b) => a.seq - b.seq);
      return all.filter((r) => (issueKey ? r.issueKey === issueKey : true)
        && (!issueKeys || !r.issueKey || issueKeys.has(r.issueKey)));
    },

    async verifyReceiptChain() {
      const all = (await rows('receipt:')).sort((a, b) => a.seq - b.seq);
      let prevHash = GENESIS, seq = 0;
      for (const r of all) {
        const { hash, ...unsigned } = r;
        if (r.seq !== seq + 1) return { ok: false, atSeq: r.seq, reason: 'seq gap' };
        if (r.prevHash !== prevHash) return { ok: false, atSeq: r.seq, reason: 'prevHash mismatch' };
        if (hashObject(unsigned) !== hash) return { ok: false, atSeq: r.seq, reason: 'hash mismatch' };
        prevHash = hash; seq = r.seq;
      }
      // The head may lag after a failed meta write (appendReceipt heals it),
      // but it never points past the last receipt unless one was removed.
      const head = await kv.get('meta:receipts');
      if (head && (head.seq > seq || (head.seq === seq && head.lastHash !== prevHash))) {
        return { ok: false, atSeq: head.seq, reason: 'receipts missing after head' };
      }
      return { ok: true, receipts: all.length, headHash: prevHash };
    },

    /** Everything an enforcement inquiry asks for, with the chain verdict attached. */
    async exportEvidence(issueKey) {
      const v = await service.getOutage(issueKey);
      if (!v) return fail(`no outage declared on ${issueKey}`);
      const receipts = await service.listReceipts({ issueKey });
      const chain = await service.verifyReceiptChain();
      const a = v.assessment;
      const json = {
        product: 'Ringdown', generatedAt: now().toISOString(), rulesSnapshot: 'eCFR 47 CFR 4.9 and 4.5, version dated 2026-12-17',
        outage: v.outage, meter: a.meter, verdict: a.verdict,
        obligations: a.obligations.map((o) => ({
          id: o.id, kind: o.kind, clause: o.clause, clauseText: o.clauseText, target: o.target?.name || o.target?.label, dueAt: o.dueAt,
          status: o.status, provisional: o.provisional, doneAt: o.doneAt, lateMinutes: o.lateMinutes,
        })),
        notifications: v.notifications, receipts, chain,
      };
      const cell = (x) => `"${String(x ?? '').replace(/"/g, '""')}"`;
      const header = ['issueKey', 'obligationId', 'kind', 'clause', 'target', 'dueAt', 'status', 'madeAt', 'lateMinutes', 'channel', 'by', 'reference', 'contentHash'];
      const byOb = new Map(v.notifications.map((n) => [n.obligationId, n]));
      const csv = [header.join(','), ...a.obligations.filter((o) => o.kind !== 'CONTACT_CONFIRM').map((o) => {
        const n = byOb.get(o.id);
        return [issueKey, o.id, o.kind, o.clause, o.target?.name || o.target?.label, o.dueAt, o.status, n?.at, n?.lateMinutes ?? '', n?.channel, n?.by, n?.reference, n?.contentHash].map(cell).join(',');
      })].join('\n');
      return { ok: true, json, csv };
    },

    // --- clock --------------------------------------------------------------
    /**
     * Every 5 minutes: any duty due within 10 minutes (or overdue) is announced
     * once per tier on its Jira incident. notify(issueKey, lines) posts the comment
     * and label; a failed post leaves the duty unmarked so the next run retries.
     */
    async clockScan({ notify }) {
      const ctx = await context();
      const at = now();
      const posted = [];
      const failed = [];
      for (const outage of (await rows('outage:')).filter((o) => !o.isDemo)) {
        const v = await view(outage, ctx);
        const fresh = [];
        for (const o of v.assessment.obligations) {
          if (o.status === 'done' || !ALERT_KINDS.has(o.kind) || o.minutesLeft > ALERT_WINDOW_MIN) continue;
          const tier = o.minutesLeft <= 0 ? 'overdue' : 'due-soon';
          const marker = `alert:${outage.issueKey}:${o.id}:${tier}`;
          if (await kv.get(marker) === undefined) fresh.push({ o, tier, marker });
        }
        if (!fresh.length) continue;
        const lines = fresh.map(({ o, tier }) => {
          const when = tier === 'overdue' ? `is overdue by ${-o.minutesLeft} min` : `due in ${o.minutesLeft} min`;
          return `${obligationLabel(o)} ${when} (${o.clause.replace(/^(47 CFR 4\.9\([a-z]\)).*/, '$1')})${o.provisional ? ` [provisional: ${o.provisionalReason}]` : ''}`;
        });
        try {
          await notify(outage.issueKey, [...lines, 'Ringdown clock. Log the notice in the Ringdown panel to stop these alerts.']);
        } catch (e) {
          failed.push({ issueKey: outage.issueKey, error: e.message });
          continue;
        }
        for (const f of fresh) await kv.set(f.marker, { at: at.toISOString() });
        await appendReceipt({ action: 'clock-alert', issueKey: outage.issueKey, by: 'ringdown-clock', dutyIds: fresh.map((f) => f.o.id), detail: lines.join(' | ') });
        posted.push({ issueKey: outage.issueKey, duties: fresh.map((f) => f.o.id) });
      }
      return { scannedAt: at.toISOString(), posted, failed };
    },

    // --- Teamwork Graph connector -------------------------------------------
    async prepareConnectorIngest({ baseUrl }) {
      const [areas, psaps] = await Promise.all([service.listAreas(), service.listPsaps()]);
      return { objects: buildDirectoryObjects({ areas, psaps, baseUrl, now: now() }) };
    },
    async connectorStatus() { return (await kv.get('conn:status')) || { connectionId: null, ingested: 0, rejected: [], ingestedAt: null }; },
    async saveConnectorStatus(status) { await kv.set('conn:status', status); },

    // --- demo data ----------------------------------------------------------
    async demoLoaded() { return (await kv.get('meta:demo')) !== undefined; },

    async loadDemo({ by }) {
      if (!by) return fail('a signed-in user is required');
      if (await service.demoLoaded()) return { ok: true, already: true };
      const nowMs = now().getTime();
      const dir = demoDirectory(nowMs);
      for (const p of dir.psaps) await kv.set(`psap:${p.id}`, p);
      for (const a of dir.areas) await kv.set(`area:${a.id}`, a);
      let providerSet = false;
      const cfg = await kv.get('config:main');
      if (!cfg?.provider?.name) {
        await kv.set('config:main', { provider: { ...DEMO_PROVIDER }, policy: { enforceTeam: true } });
        providerSet = true;
      }
      await kv.set('meta:demo', { loadedAt: now().toISOString(), by, providerSet });
      const make = (clock) => createService({ kv, now: clock, idGen, receiptTags: { demo: true } });
      const failures = await replayHistory({ make, nowMs, by });
      const receipt = await appendReceipt({
        action: 'demo-loaded', by, detail: `Loaded demo NOC: ${dir.areas.length} service areas, ${dir.psaps.length} PSAPs, 2 closed outages`, failures: failures.length,
      });
      return { ok: failures.length === 0, errors: failures, receipt, areas: dir.areas.length, psaps: dir.psaps.length };
    },

    async purgeDemo({ by }) {
      if (!by) return fail('a signed-in user is required');
      const meta = await kv.get('meta:demo');
      if (!meta) return { ok: true, removed: 0 };
      let removed = 0;
      const drop = async (prefix, test) => {
        for (const { key, value } of await kv.queryPrefix(prefix)) { if (test(value)) { await kv.delete(key); removed++; } }
      };
      const demoKeys = new Set((await rows('outage:')).filter((o) => o.isDemo).map((o) => o.issueKey));
      await drop('area:', (v) => v.isDemo);
      await drop('psap:', (v) => v.isDemo);
      await drop('outage:', (v) => v.isDemo);
      await drop('notif:', (v) => v.isDemo);
      for (const k of demoKeys) {
        for (const { key } of await kv.queryPrefix(`notified:${k}:`)) { await kv.delete(key); removed++; }
      }
      const cfg = await kv.get('config:main');
      if (cfg?.provider?.isDemo || (meta.providerSet && cfg?.provider?.name === DEMO_PROVIDER.name)) await kv.delete('config:main');
      await kv.delete('meta:demo');
      const receipt = await appendReceipt({ action: 'demo-purged', by, detail: `Removed ${removed} demo records; the receipts that recorded them stay in the chain` });
      return { ok: true, removed, receipt };
    },
  };
  return service;
}
