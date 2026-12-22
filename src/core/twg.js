// Teamwork Graph reads (Forge docs, Preview): api.asUser().requestTeamworkGraph(query, variables).
// index.js makes the calls; this file owns the query text, reads the answers and decides who may log.
//
// Curated queries used (no registration step): atlassianTeamsBySpace(spaceAri),
// atlassianTeamMembers(teamAri) and jiraWorkItemComments(id, since). The Forge gateway
// (/graphql/twg) requires every operation name to be `[company]_[operation]` (company >= 3
// chars, operation >= 4) and has no top-level jiraWorkItem field, so the assignee and
// reporter come from the Jira REST issue and only commenters come from the graph.
// A scope the admin has not granted is not an error: rows are silently omitted,
// so an empty answer is UNKNOWN, never "not a member".

export const TEAMS_BY_SPACE_QUERY = `query ringdown_teamsBySpace($spaceAri: ID!) {
  atlassianTeamsBySpace(spaceAri: $spaceAri, first: 25) {
    edges { node { ... on AtlassianTeam { id displayName } } }
  }
}`;
export const TEAM_MEMBERS_QUERY = `query ringdown_teamMembers($teamAri: ID!) {
  atlassianTeamMembers(teamAri: $teamAri, first: 25) {
    edges { node { ... on AtlassianUser { id accountId name } } }
  }
}`;
export const PEOPLE_QUERY = `query ringdown_incidentPeople($id: ID!, $since: String!) {
  jiraWorkItemComments(id: $id, since: $since, first: 25) {
    edges { node { ... on JiraWorkItemComment { author { id name } } } }
  }
}`;
export const COMMENT_WINDOW = 'P30D';
export const MAX_TEAMS = 3;

export const projectAri = (cloudId, projectId) => `ari:cloud:jira:${cloudId}:project/${projectId}`;
export const issueAri = (cloudId, issueId) => `ari:cloud:jira:${cloudId}:issue/${issueId}`;
export const userAri = (accountId) => `ari:cloud:identity::user/${accountId}`;
const accountOf = (id) => /user\/(.+)$/.exec(id)?.[1] || id;

const DENIED = /forbidden|unauthori[sz]ed|permission|access.denied|not.(permitted|allowed)|NEEDS_AUTHENTICATION/i;

/** One graph answer -> { data } | { denied } | { failed }. */
export function classify({ status = 200, body = null, error = null }) {
  if (error) {
    return error.status === 401 || error.status === 403 || DENIED.test(`${error.name} ${error.message}`)
      ? { denied: error.message || String(error.status) } : { failed: error.message || 'request failed' };
  }
  const errors = body?.errors || [];
  const denied = errors.find((e) => DENIED.test(`${e?.message} ${JSON.stringify(e?.extensions || {})}`));
  if (status === 401 || status === 403 || denied) return { denied: denied?.message || `HTTP ${status}` };
  if (status >= 400 || (errors.length && !body?.data)) return { failed: errors[0]?.message || `HTTP ${status}` };
  return { data: body?.data || {} };
}

export const parseTeams = (data) => (data?.atlassianTeamsBySpace?.edges || [])
  .map((e) => e?.node).filter((n) => n?.id).map((n) => ({ id: n.id, name: n.displayName || n.id }));
export const parseMembers = (data) => (data?.atlassianTeamMembers?.edges || [])
  .map((e) => e?.node).filter((n) => n?.id || n?.accountId)
  .map((n) => ({ accountId: n.accountId || accountOf(n.id), name: n.name || null }));

/** People already on the incident: Jira's assignee and reporter ({ accountId, displayName }) plus the graph's recent commenters. */
export function parsePeople(data, issue = {}) {
  const out = [];
  const add = (u, role) => { if (u?.id) out.push({ accountId: accountOf(u.id), name: u.name || null, role }); };
  for (const role of ['assignee', 'reporter']) {
    const u = issue?.[role];
    if (u?.accountId) out.push({ accountId: u.accountId, name: u.displayName || null, role });
  }
  for (const e of data?.jiraWorkItemComments?.edges || []) add(e?.node?.author, 'commenter');
  return out;
}

/**
 * teams: [{ id, name, members: [{ accountId, name }] | null }] where members null = unreadable.
 * MEMBER / NOT_MEMBER only when the graph named members; anything else is UNKNOWN with the reason.
 */
export function judgeMembership({ teams, accountId, reason = null }) {
  const readable = teams.filter((t) => Array.isArray(t.members) && t.members.length);
  if (!teams.length) {
    return { status: 'UNKNOWN', teams: [], reason: reason || 'Teamwork Graph shows no team linked to this Jira project, so Ringdown cannot name who may log notices.' };
  }
  if (!readable.length) {
    return { status: 'UNKNOWN', teams, reason: reason || 'Teamwork Graph returned no team members (an admin may not have granted the read:graph:team and read:graph:user scopes).' };
  }
  const member = readable.some((t) => t.members.some((m) => m.accountId === accountId));
  return { status: member ? 'MEMBER' : 'NOT_MEMBER', teams, reason: null };
}

/** Policy: block only a graph-confirmed non-member, and only when the admin policy says enforce. */
export function loggerDecision(check, policy = {}) {
  if (policy.enforceTeam !== false && check?.status === 'NOT_MEMBER') {
    const names = check.teams.map((t) => t.name).join(', ');
    return { allowed: false, reason: `Only members of ${names} (linked to this Jira project in Teamwork Graph) may log a notice. Ask a team member to log it.` };
  }
  return { allowed: true, reason: null };
}
