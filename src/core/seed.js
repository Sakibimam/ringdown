// Labelled demo data: an invented provider footprint in two invented
// counties, 555 telephone numbers, one PSAP contact confirmed 14 months ago,
// and two closed outages with complete notification logs and receipts.
// "Load demo NOC" writes it; "Purge demo" removes it. Nothing here is real.
const DAY = 86400000;
const MIN = 60000;
const iso = (ms) => new Date(ms).toISOString();

const PSAPS = [
  ['harlan-911', 'Harlan Ridge County 911 Center', 'Harlan Ridge County', '911', 'Dana Whitfield', '937-555-0142', 'dispatch@harlanridge911.example', 62],
  ['harlan-sheriff', 'Harlan Ridge Sheriff Dispatch (secondary PSAP)', 'Harlan Ridge County', '911', 'Marcus Odell', '937-555-0143', 'sheriff-dispatch@harlanridge911.example', 120],
  ['harlan-ems', 'Harlan Ridge EMS Communications', 'Harlan Ridge County', '911', 'Priya Raman', '937-555-0144', 'ems-comms@harlanridge911.example', 33],
  ['calder-911', 'Calder Bend 911 Emergency Communications', 'Calder Bend County', '911', 'Lena Brandt', '937-555-0161', 'comms@calderbend911.example', 90],
  ['calder-fire', 'Calder Bend Fire and Rescue Dispatch', 'Calder Bend County', '911', 'Tomas Reyes', '937-555-0162', 'fire-dispatch@calderbend911.example', 425],
  ['tricounty-backup', 'Tri-County Regional Backup PSAP', 'Calder Bend County', '911', 'Hollis Park', '937-555-0170', 'backup@tricounty911.example', 200],
  ['harlan-988', 'Harlan Ridge Crisis Line 988 Center', 'Harlan Ridge County', '988', 'Noor Haddad', '937-555-0181', 'lifeline@harlanridge-crisis.example', 150],
  ['calder-988', 'Calder Bend 988 Crisis Center', 'Calder Bend County', '988', 'Ivor Lindqvist', '937-555-0182', 'lifeline@calderbend-crisis.example', 45],
];
const AREAS = [
  ['harlan-voip-a', 'Harlan Ridge VoIP softswitch A', 'voip', 18400, ['harlan-911', 'harlan-sheriff', 'harlan-ems', 'harlan-988']],
  ['harlan-voip-b', 'Harlan Ridge VoIP softswitch B', 'voip', 11200, ['harlan-911', 'harlan-sheriff', 'harlan-988']],
  ['calder-voip-a', 'Calder Bend VoIP softswitch A', 'voip', 9600, ['calder-911', 'calder-fire', 'calder-988']],
  ['calder-cable-east', 'Calder Bend cable headend East', 'cable', 42000, ['calder-911', 'calder-fire', 'tricounty-backup']],
  ['harlan-cable', 'Harlan Ridge cable headend', 'cable', 36500, ['harlan-911', 'harlan-sheriff', 'harlan-ems']],
  ['calder-wireline', 'Calder Bend wireline central office', 'wireline', 14700, ['calder-911', 'calder-fire', 'calder-988']],
];

export const DEMO_PROVIDER = {
  name: 'Harlan Ridge Telecom (demo provider)', contactName: 'NOC Duty Lead', phone: '937-555-0100',
  email: 'noc-duty@harlanridge-telecom.example', timezone: 'America/New_York', isDemo: true,
};

export function demoDirectory(nowMs) {
  const stamp = { isDemo: true, version: 1, createdAt: iso(nowMs), updatedAt: iso(nowMs) };
  return {
    psaps: PSAPS.map(([id, name, county, kind, contactName, phone, email, ageDays]) => ({
      id, name, county, state: 'OH', kind, contactName, phone, email, contactConfirmedAt: iso(nowMs - ageDays * DAY), ...stamp,
    })),
    areas: AREAS.map(([id, name, serviceType, subscribers, psapIds]) => ({ id, name, serviceType, subscribers, psapIds, jiraLabel: '', ...stamp })),
  };
}

// Two finished outages, replayed through the real service on a stepping clock
// so their notices and receipts are the genuine article, dated in the past.
const HISTORY = [
  {
    issueKey: 'RDDEMO-101', serviceType: 'voip', areaIds: ['harlan-voip-b'], daysAgo: 40, discoverAfter: 8, endAfter: 95, completeLoss: true,
    facts: { affects911: 'yes', affects988: 'no', specialOffices: 'no' },
    impact: 'Callers on softswitch B could not complete 911 calls until traffic was rerouted to softswitch A.',
    cause: 'Session border controller fault after a certificate renewal.',
    steps: [
      [19, 'PSAP_NOTICE:harlan-911', 'phone+email', 'DEMO-CALL-1'], [26, 'PSAP_NOTICE:harlan-sheriff', 'phone+email', 'DEMO-CALL-2'],
      [101, 'PSAP_FOLLOWUP:harlan-911', 'phone+email', 'DEMO-CALL-3'], [110, 'PSAP_FOLLOWUP:harlan-sheriff', 'phone+email', 'DEMO-CALL-4'],
      [185, 'FCC_NOTIFICATION', 'NORS', 'DEMO-NORS-0001'], [27 * 1440 + 8, 'FCC_FINAL', 'NORS', 'DEMO-NORS-0001-F'],
    ],
  },
  {
    issueKey: 'RDDEMO-102', serviceType: 'cable', areaIds: ['calder-cable-east'], daysAgo: 70, discoverAfter: 12, endAfter: 41, completeLoss: false,
    facts: { affects911: 'yes', affects988: 'no', specialOffices: 'no' },
    impact: 'Cable voice customers east of the river had no dial tone; 911 calls dropped.',
    cause: 'Fibre cut on the east headend trunk.',
    steps: [
      [20, 'PSAP_NOTICE:calder-911', 'phone+email', 'DEMO-CALL-5'], [45, 'PSAP_NOTICE:calder-fire', 'phone+email', 'DEMO-CALL-6'],
      [30, 'PSAP_NOTICE:tricounty-backup', 'phone+email', 'DEMO-CALL-7'],
      [140, 'PSAP_FOLLOWUP:calder-911', 'phone+email', 'DEMO-CALL-8'], [160, 'PSAP_FOLLOWUP:calder-fire', 'phone+email', 'DEMO-CALL-9'],
      [150, 'PSAP_FOLLOWUP:tricounty-backup', 'phone+email', 'DEMO-CALL-10'],
      [100, 'FCC_NOTIFICATION', 'NORS', 'DEMO-NORS-0002'], [60 * 60 + 12, 'FCC_INITIAL', 'NORS', 'DEMO-NORS-0002-I'],
      [28 * 1440 + 12, 'FCC_FINAL', 'NORS', 'DEMO-NORS-0002-F'],
    ],
  },
];

/** make(clockFn) returns a service on the same store whose time is clockFn(). */
export async function replayHistory({ make, nowMs, by }) {
  let cursor = nowMs;
  const svc = make(() => new Date(cursor));
  const failures = [];
  for (const h of HISTORY) {
    const start = nowMs - h.daysAgo * DAY;
    const discoveredAt = iso(start + h.discoverAfter * MIN);
    cursor = start + h.discoverAfter * MIN;
    const declared = await svc.declareOutage({
      issueKey: h.issueKey, serviceType: h.serviceType, areaIds: h.areaIds, startAt: iso(start), discoveredAt,
      completeLoss: h.completeLoss, facts: h.facts, impact: h.impact, cause: h.cause, by,
    }, { demo: true });
    if (!declared.ok) { failures.push(...declared.errors); continue; }
    // One timeline, replayed in time order so receipt timestamps rise with the chain.
    const timeline = [
      { at: start + h.endAfter * MIN, restore: true },
      ...h.steps.map(([after, obligationId, channel, reference]) => ({ at: start + (h.discoverAfter + after) * MIN, obligationId, channel, reference })),
    ].sort((a, b) => a.at - b.at);
    for (const ev of timeline) {
      cursor = ev.at;
      const done = ev.restore
        ? await svc.restoreOutage({ issueKey: h.issueKey, endAt: iso(ev.at), by })
        : await svc.logNotification({
          issueKey: h.issueKey, obligationId: ev.obligationId, channel: ev.channel, at: iso(ev.at), reference: ev.reference,
          useDraft: ev.obligationId.startsWith('PSAP_'), by, loggerCheck: { status: 'UNKNOWN', teams: [], reason: 'demo history' },
        });
      if (!done.ok) failures.push(`${h.issueKey} ${ev.obligationId || 'restore'}: ${done.errors.join('; ')}`);
    }
  }
  return failures;
}
