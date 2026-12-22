// Shared fake Forge SDK boundary for tests that drive the REAL src/index.js.
// @forge/kvs is backed by createMemoryKv(), @forge/api answers Jira REST like a
// site, @forge/teamwork-graph records setObjects and the Teamwork Graph read
// answers are scripted per operation. service.js, the Part 4 engine and
// @forge/resolver run unmodified.
// Needs: node --test --experimental-test-module-mocks (see package.json).
import { mock } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryKv } from '../src/core/service.js';

export const mem = createMemoryKv();
const kvs = {
  get: (k) => mem.get(k),
  // keyPolicy FAIL_IF_EXISTS is check-and-set with no await in between,
  // so it is atomic like the real KVS create-if-absent.
  set(k, v, o) {
    if (o?.keyPolicy === 'FAIL_IF_EXISTS' && mem._map.has(k)) return Promise.reject(new Error(`key ${k} already exists`));
    return mem.set(k, v);
  },
  delete: (k) => mem.delete(k),
  query() {
    let prefix = '', lim = 10, from = 0;
    const q = {
      where(field, cond) { assert.equal(field, 'key'); prefix = cond.beginsWith; return q; },
      limit(n) { lim = n; return q; },
      cursor(c) { from = Number(c); return q; },
      async getMany() {
        const all = (await mem.queryPrefix(prefix)).sort((a, b) => a.key.localeCompare(b.key));
        const next = from + lim;
        return { results: all.slice(from, next), nextCursor: next < all.length ? String(next) : undefined };
      },
    };
    return q;
  },
};
const WhereConditions = { beginsWith: (beginsWith) => ({ beginsWith }) };

// Fake Jira site. issues: key -> REST issue; comments/labels record the clock's
// writes; hidden: keys that exist but the caller may not see; failComment makes
// the comment endpoint answer 500.
export const site = { issues: new Map(), calls: [], comments: new Map(), labels: new Map(), hidden: new Set(), users: new Map(), failComment: false, baseUrl: 'https://demo.atlassian.net' };
export const addIssue = (key, { summary = 'Outage', projectId = '10001' } = {}) => site.issues.set(key, {
  key, id: String(site.issues.size + 20000), fields: { summary, project: { id: projectId, key: key.split('-')[0] }, status: { name: 'In Progress' } },
});
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
async function requestJira(r, opts = {}) {
  const url = r.value, method = opts.method || 'GET';
  site.calls.push({ method, url });
  if (url === '/rest/api/3/serverInfo') return json(200, { baseUrl: site.baseUrl });
  if (url === '/rest/api/3/search/jql') {
    const keys = [...JSON.parse(opts.body).jql.matchAll(/"([A-Z][A-Z0-9_]*-\d+)"/g)].map((m) => m[1]);
    return json(200, { issues: keys.filter((k) => site.issues.has(k) && !site.hidden.has(k)).map((k) => site.issues.get(k)) });
  }
  const user = /^\/rest\/api\/3\/user\?accountId=(.+)$/.exec(url)?.[1];
  if (user) return site.users.has(decodeURIComponent(user)) ? json(200, { displayName: site.users.get(decodeURIComponent(user)) }) : json(404, {});
  const comment = /^\/rest\/api\/3\/issue\/([A-Z0-9_]+-\d+)\/comment$/.exec(url)?.[1];
  if (comment && method === 'POST') {
    if (!site.issues.has(comment)) return json(404, {});
    if (site.failComment) return json(500, {});
    if (!site.comments.has(comment)) site.comments.set(comment, []);
    const body = JSON.parse(opts.body).body;
    site.comments.get(comment).push(body.content.map((p) => p.content.map((t) => t.text).join('')).join('\n'));
    return json(201, { id: '1' });
  }
  const issue = /^\/rest\/api\/3\/issue\/([A-Z0-9_]+-\d+)(\?|$)/.exec(url)?.[1];
  if (issue && method === 'GET') return site.issues.has(issue) && !site.hidden.has(issue) ? json(200, site.issues.get(issue)) : json(404, {});
  if (issue && method === 'PUT') {
    for (const l of JSON.parse(opts.body).update?.labels || []) {
      if (!site.labels.has(issue)) site.labels.set(issue, new Set());
      site.labels.get(issue).add(l.add);
    }
    return new Response(null, { status: 204 });
  }
  return json(404, {});
}
const route = (s, ...v) => ({ value: s.reduce((a, p, i) => a + p + (i < v.length ? encodeURIComponent(v[i]) : ''), '') });

// Teamwork Graph read: twg.answers[operationName](variables) returns a body or a Response, or throws
// like the Forge proxy does. Unscripted operations answer 200 with no rows, which is what the real
// API returns when no scope has been granted.
export const twgCalls = [];
export const twg = { answers: {} };
async function requestTeamworkGraph(query, variables, operationName) {
  twgCalls.push({ query, variables, operationName });
  const scripted = twg.answers[operationName];
  if (!scripted) return json(200, { data: {} });
  const out = await scripted(variables);
  return out instanceof Response ? out : json(200, { data: out });
}
const api = { asUser: () => ({ requestJira, requestTeamworkGraph }), asApp: () => ({ requestJira }) };
export const graphCalls = [];
const graph = {
  async setObjects(req) {
    graphCalls.push(req);
    return { success: true, results: { accepted: req.objects.map((o) => ({ entityType: 'atlassian:document', entityId: { id: o.id } })), rejected: [] } };
  },
};

mock.module('@forge/kvs', { namedExports: { kvs, WhereConditions } });
const getAppContext = () => ({ appAri: 'ari:cloud:ecosystem::app/app-1', environmentAri: 'ari:cloud:ecosystem::environment/app-1/env-1' });
mock.module('@forge/api', { defaultExport: api, namedExports: { route, getAppContext } });
mock.module('@forge/teamwork-graph', { namedExports: { graph } });
export const index = await import('../src/index.js');

// Invoke a UI resolver as accountId (null = no principal, i.e. anonymous).
export const callAs = (accountId, functionKey, payload, extension = {}) => index.resolver(
  { call: { functionKey, payload }, context: { extension, cloudId: 'site-1' } },
  accountId ? { principal: { accountId } } : {},
);

export const resetAll = () => {
  mem._map.clear(); site.issues.clear(); site.calls.length = 0; site.comments.clear(); site.labels.clear(); site.hidden.clear(); site.users.clear(); site.failComment = false;
  twgCalls.length = 0; twg.answers = {}; graphCalls.length = 0;
};
