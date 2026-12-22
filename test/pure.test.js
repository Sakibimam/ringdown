import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseWhen, formatLocal, formatZoned, humanize, plural, zoneLabel, zonedToMs } from '../src/part4/time.js';
import { PEOPLE_QUERY, TEAMS_BY_SPACE_QUERY, TEAM_MEMBERS_QUERY, classify, judgeMembership, loggerDecision, parseTeams, parseMembers, parsePeople, projectAri, userAri } from '../src/core/twg.js';
import { parseDirectory } from '../src/core/directory.js';

const NOW = new Date('2026-12-22T14:25:00Z'); // 09:25 in New York (UTC-5)

test('parseWhen: now, relative to discovery, wall clock in the viewer zone, full date', () => {
  assert.equal(parseWhen('', { tz: 'America/New_York', now: NOW }).iso, NOW.toISOString());
  assert.equal(parseWhen('now', { now: NOW }).iso, NOW.toISOString());
  assert.equal(parseWhen('-25m', { now: NOW, relativeTo: '2026-12-22T14:20:00Z' }).iso, '2026-12-22T13:55:00.000Z');
  assert.equal(parseWhen('-1h30m', { now: NOW }).iso, '2026-12-22T12:55:00.000Z');
  assert.equal(parseWhen('09:12', { tz: 'America/New_York', now: NOW }).iso, '2026-12-22T14:12:00.000Z');
  assert.equal(parseWhen('2026-12-22 09:12', { tz: 'America/New_York', now: NOW }).iso, '2026-12-22T14:12:00.000Z');
  assert.equal(parseWhen('2026-12-22T09:12:00-05:00', { now: NOW }).iso, '2026-12-22T14:12:00.000Z');
});

test('parseWhen: a time of day later than now means yesterday; garbage is an error, never a guess', () => {
  assert.equal(parseWhen('23:50', { tz: 'America/New_York', now: NOW }).iso, new Date(zonedToMs(2026, 12, 21, 23, 50, 'America/New_York')).toISOString());
  for (const bad of ['9am', '25:00', '2026-13-40 10:00', 'yesterday', '-', '-5x']) assert.ok(parseWhen(bad, { now: NOW }).error, bad);
  assert.match(parseWhen('09:12', { tz: 'Nowhere/Land', now: NOW }).error, /unknown time zone/);
});

test('time zones across daylight saving are correct', () => {
  assert.equal(new Date(zonedToMs(2026, 7, 1, 12, 0, 'America/New_York')).toISOString(), '2026-07-01T16:00:00.000Z');
  assert.equal(new Date(zonedToMs(2026, 12, 1, 12, 0, 'America/New_York')).toISOString(), '2026-12-01T17:00:00.000Z');
  assert.equal(formatLocal('2026-07-01T16:00:00Z', 'America/New_York'), '2026-07-01 12:00');
  assert.equal(zoneLabel('2026-07-01T16:00:00Z', 'America/New_York'), 'America/New_York (UTC-04:00)');
  assert.equal(zoneLabel('2026-12-22T14:20:00Z', 'Asia/Kolkata'), 'Asia/Kolkata (UTC+05:30)');
});

test('classify: 200 with rows, denied by status, by GraphQL error, by thrown error, plain failure', () => {
  assert.deepEqual(classify({ body: { data: { x: 1 } } }), { data: { x: 1 } });
  assert.ok(classify({ status: 403 }).denied);
  assert.ok(classify({ body: { errors: [{ message: 'Access denied for scope' }] } }).denied);
  assert.ok(classify({ error: Object.assign(new Error('forbidden'), { status: 403 }) }).denied);
  assert.ok(classify({ status: 500, body: { errors: [{ message: 'boom' }] } }).failed);
});

test('Teamwork Graph operations are named [company]_[operation] and never query jiraWorkItem', () => {
  for (const q of [TEAMS_BY_SPACE_QUERY, TEAM_MEMBERS_QUERY, PEOPLE_QUERY]) {
    assert.match(/^query (\w+)/.exec(q)[1], /^[a-z]{3,}_[A-Za-z]{4,}$/);
    assert.ok(!/\bjiraWorkItem\(/.test(q));
  }
});

test('Teamwork Graph parsing', () => {
  assert.deepEqual(parseTeams({ atlassianTeamsBySpace: { edges: [{ node: { id: 'ari:t1', displayName: 'NOC' } }, { node: {} }] } }), [{ id: 'ari:t1', name: 'NOC' }]);
  assert.deepEqual(parseMembers({ atlassianTeamMembers: { edges: [{ node: { id: 'ari:cloud:identity::user/abc', name: 'Ann' } }, { node: { accountId: 'x1' } }] } }),
    [{ accountId: 'abc', name: 'Ann' }, { accountId: 'x1', name: null }]);
  assert.deepEqual(parsePeople({
    jiraWorkItemComments: { edges: [{ node: { author: { id: 'ari:cloud:identity::user/b', name: 'B' } } }] } }).map((p) => p.role), ['commenter']);
  assert.deepEqual(parsePeople({}, { assignee: { accountId: 'a', displayName: 'A' }, reporter: null }).map((p) => p.role), ['assignee']);
  assert.equal(projectAri('c1', '10001'), 'ari:cloud:jira:c1:project/10001');
  assert.equal(userAri('abc'), 'ari:cloud:identity::user/abc');
});

test('team membership: only a graph-confirmed non-member is NOT_MEMBER; silence is UNKNOWN', () => {
  const t = [{ id: 't', name: 'NOC', members: [{ accountId: 'a' }] }];
  assert.equal(judgeMembership({ teams: t, accountId: 'a' }).status, 'MEMBER');
  assert.equal(judgeMembership({ teams: t, accountId: 'z' }).status, 'NOT_MEMBER');
  assert.equal(judgeMembership({ teams: [], accountId: 'z' }).status, 'UNKNOWN');
  assert.equal(judgeMembership({ teams: [{ id: 't', name: 'NOC', members: null }], accountId: 'z' }).status, 'UNKNOWN');
  assert.equal(judgeMembership({ teams: [{ id: 't', name: 'NOC', members: [] }], accountId: 'z' }).status, 'UNKNOWN');
  assert.equal(loggerDecision({ status: 'NOT_MEMBER', teams: t }, { enforceTeam: true }).allowed, false);
  assert.equal(loggerDecision({ status: 'NOT_MEMBER', teams: t }, { enforceTeam: false }).allowed, true);
  assert.equal(loggerDecision({ status: 'UNKNOWN', teams: [] }, { enforceTeam: true }).allowed, true);
  assert.equal(loggerDecision(null, {}).allowed, true);
});

test('directory CSV: quoted commas, subscriber separators, unknown references, bad phone and email, future date', () => {
  const ok = parseDirectory('areas', 'id,name,serviceType,subscribers,psapIds\nsw-1,"Switch, east",VoIP,"18,400",p1;p2', { known: new Set(['p1', 'p2']) });
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.rows[0].value, { id: 'sw-1', name: 'Switch, east', serviceType: 'voip', subscribers: 18400, psapIds: ['p1', 'p2'], jiraLabel: '' });
  const bad = parseDirectory('psaps', 'id,name,kind,phone,email,contactConfirmedAt\nab,X,911,123,nope,2999-01-01', { now: NOW });
  assert.equal(bad.errors.length, 3);
  assert.ok(parseDirectory('psaps', '', {}).errors.length);
  assert.ok(parseDirectory('areas', 'id,name,serviceType,subscribers\nx1,A,voip,0', {}).errors.some((e) => /whole number/.test(e)));
});

test('humanize cleans old receipts for display: instants in the site zone, "area(s)" as a real plural; plural() agrees', () => {
  const old = 'Declared voip outage on 1 area(s), started 2026-12-22T14:25:00.000Z, discovered 2026-12-22T14:50:00Z';
  assert.equal(humanize(old, 'America/New_York'), 'Declared voip outage on 1 area, started 2026-12-22 09:25 EST, discovered 2026-12-22 09:50 EST');
  assert.equal(humanize('3 duty(ies) and 2 field(s)', 'UTC'), '3 duties and 2 fields');
  assert.equal(humanize('1 duty(ies), 1 box(es)', 'UTC'), '1 duty, 1 box');
  assert.equal(formatZoned('2026-07-01T16:00:00Z', 'America/New_York'), '2026-07-01 12:00 EDT');
  assert.deepEqual([plural(1, 'late notice'), plural(2, 'late notice'), plural(0, 'row')], ['1 late notice', '2 late notices', '0 rows']);
});
