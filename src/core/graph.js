// Teamwork Graph connector ingest: the PSAP directory and service-area
// footprints become atlassian:document objects, so Rovo and search answer
// "which PSAPs does softswitch A serve and who is the contact".
//
// The manifest declares replicatesPermissions: false, so every object carries
// the ATLASSIAN_WORKSPACE principal and is visible workspace-wide. Only
// directory data crosses into the graph: PSAP name, county, designated
// contact, service-area name and subscriber count. Outage records, notices,
// receipts and provider settings never leave Forge KVS.
// Object shape per developer.atlassian.com setObjects / Document object type:
// url, createdAt and lastUpdatedAt are required, category is upper case
// (checked against the @forge/teamwork-graph 5.5.0 types). baseUrl is the
// app's own deep link, https://<site>/jira/apps/<appId>/<envId>, so a search
// hit opens the Ringdown NOC.
import { contactFreshness } from '../part4/engine.js';

const SERVICE = { voip: 'Interconnected VoIP', cable: 'Cable', wireline: 'Wireline' };

const common = (id, record, name, lines, baseUrl, extra = {}) => ({
  schemaVersion: '1.0',
  id,
  updateSequenceNumber: Math.max(1, record.version || 1),
  displayName: name,
  url: `${baseUrl}?ringdown=${id}`,
  createdAt: record.createdAt,
  lastUpdatedAt: record.updatedAt || record.createdAt,
  permissions: [{ accessControls: [{ principals: [{ type: 'ATLASSIAN_WORKSPACE' }] }] }],
  ...extra,
  'atlassian:document': {
    type: { category: 'DOCUMENT' },
    content: { mimeType: 'text/plain', text: lines.join('\n') },
    labels: ['ringdown', 'fcc-part-4'],
  },
});

export function psapObject(psap, areas, baseUrl, now) {
  const serves = areas.filter((a) => (a.psapIds || []).includes(psap.id)).map((a) => a.name);
  const fresh = contactFreshness(psap, now);
  return common(`ringdown-psap-${psap.id}`, psap, `${psap.name} (${psap.kind} PSAP)`, [
    `Ringdown PSAP directory entry${psap.isDemo ? ' (demo data, invented)' : ''}.`,
    `PSAP: ${psap.name}, ${psap.kind} special facility${psap.county ? `, ${psap.county}` : ''}${psap.state ? `, ${psap.state}` : ''}.`,
    `Designated outage contact: ${psap.contactName || 'none recorded'}${psap.phone ? `, ${psap.phone}` : ''}${psap.email ? `, ${psap.email}` : ''}.`,
    `Contact ${fresh.label} (47 CFR 4.9(h)(1) asks for annual confirmation).`,
    serves.length ? `Served by provider service areas: ${serves.join('; ')}.` : 'No provider service area is linked to this PSAP.',
  ], baseUrl);
}

export function areaObject(area, psaps, baseUrl) {
  const served = (area.psapIds || []).map((id) => psaps.get(id)).filter(Boolean);
  return common(`ringdown-area-${area.id}`, area, area.name, [
    `Ringdown service area${area.isDemo ? ' (demo data, invented)' : ''}.`,
    `Service area: ${area.name}. Service type: ${SERVICE[area.serviceType] || area.serviceType}. Subscribers: ${area.subscribers.toLocaleString('en-US')}.`,
    served.length
      ? `PSAPs served: ${served.map((p) => `${p.name} (${p.kind}, contact ${p.contactName || 'none recorded'}${p.phone ? ` ${p.phone}` : ''})`).join('; ')}.`
      : 'No PSAP is linked to this service area.',
  ], baseUrl);
}

export function buildDirectoryObjects({ areas, psaps, baseUrl, now }) {
  const psapMap = new Map(psaps.map((p) => [p.id, p]));
  return [...psaps.map((p) => psapObject(p, areas, baseUrl, now)), ...areas.map((a) => areaObject(a, psapMap, baseUrl))];
}

/** Chunk into setObjects batches (documented max 100 objects/request). */
export function batches(objects, size = 100) {
  const out = [];
  for (let i = 0; i < objects.length; i += size) out.push(objects.slice(i, i + size));
  return out;
}
