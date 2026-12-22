// Draft of the notice a person phones and emails to a 911 or 988 special
// facility. Every 47 CFR 4.9(h)(2) / 4.9(i)(2) material-information field is
// filled from the outage record; a field the record cannot fill is marked
// MISSING, never invented. Ringdown sends nothing: a person reads, calls, and
// then logs what they did.
import { SERVICE_LABEL } from './engine.js';
import { formatLocal, zoneLabel } from './time.js';
import { sha256 } from '../core/hash.js';

export const MESSAGE_TYPES = { initial: 'INITIAL NOTIFICATION', update: 'UPDATE TO INITIAL NOTIFICATION', final: 'FINAL ASSESSMENT OF THE OUTAGE' };

const FIELDS = [
  ['i', 'Outage identifier'], ['ii', 'Notifier contact (name, telephone, email)'], ['iii', 'Provider experiencing the outage'],
  ['iv', 'Date and time the incident began (with time zone)'], ['v', 'Communications services affected'],
  ['vi', 'Geographic area affected'], ['vii', 'Expected effect on the special facility'],
  ['viii', 'Expected date and time of restoration (with time zone)'], ['ix', 'Best-known cause'], ['x', 'Message type'],
];

export function defaultMessageType({ outage, notifications, psap }) {
  if (!notifications.some((n) => n.obligationId === `PSAP_NOTICE:${psap.id}`)) return 'initial';
  return outage.endAt ? 'final' : 'update';
}

export function draftNotice({ outage, psap, areas, psaps, provider = {}, notifications = [], messageType }) {
  const tz = provider.timezone || 'UTC';
  const type = MESSAGE_TYPES[messageType] ? messageType : defaultMessageType({ outage, notifications, psap });
  const kind = psap.kind;
  const para = kind === '988' ? '47 CFR 4.9(i)(2)' : '47 CFR 4.9(h)(2)';
  const rows = outage.areaIds.map((id) => areas.get(id)).filter(Boolean);
  const counties = [...new Set(rows.flatMap((a) => a.psapIds || []).map((id) => psaps.get(id)).filter(Boolean)
    .map((p) => (p.county ? `${p.county}, ${p.state}` : null)).filter(Boolean))];
  const contact = [provider.contactName, provider.phone, provider.email];
  const restored = outage.endAt ? `Restored ${formatLocal(outage.endAt, tz)} ${zoneLabel(outage.endAt, tz)}` : null;
  const values = {
    i: outage.issueKey,
    ii: contact.every(Boolean) ? contact.join(', ') : null,
    iii: provider.name || null,
    iv: `${formatLocal(outage.startAt, tz)} ${zoneLabel(outage.startAt, tz)}`,
    v: SERVICE_LABEL[outage.serviceType],
    vi: rows.length ? `${rows.map((a) => a.name).join('; ')}${counties.length ? ` (${counties.join('; ')})` : ''}` : null,
    vii: outage.impact || null,
    viii: restored || (outage.eta ? `${formatLocal(outage.eta, tz)} ${zoneLabel(outage.eta, tz)}` : null),
    ix: outage.cause || null,
    x: MESSAGE_TYPES[type],
  };
  const missingWhat = { ii: contact.map((v, i) => (v ? null : ['name', 'telephone', 'email'][i])).filter(Boolean).join(', ') };
  const fields = FIELDS.map(([id, label]) => ({
    id: `(${id})`, label, value: values[id], status: values[id] ? 'filled' : 'missing',
    note: !values[id] && missingWhat[id] ? `missing: ${missingWhat[id]}` : null,
  }));
  const missing = fields.filter((f) => f.status === 'missing');
  const lines = [
    `${kind} SPECIAL FACILITY OUTAGE NOTIFICATION - ${MESSAGE_TYPES[type]}`,
    `Notice under ${kind === '988' ? '47 CFR 4.9(i)' : '47 CFR 4.9(h)'}; material information per ${para}.`,
    `To: ${psap.name}${psap.contactName ? ` (designated contact ${psap.contactName}${psap.phone ? `, ${psap.phone}` : ''}${psap.email ? `, ${psap.email}` : ''})` : ''}`,
    '',
    ...fields.map((f) => `${f.id} ${f.label}: ${f.value || `[MISSING ${f.id}: ${f.note || f.label.toLowerCase()}]`}`),
    '',
    'Means of notification, 47 CFR 4.9(h)(3): by telephone and in writing by electronic means.',
    'Drafted by Ringdown from the outage record. A person reviews, makes the call and sends the email, then logs the notice in Ringdown.',
  ];
  const text = lines.join('\n');
  return {
    psapId: psap.id, psapName: psap.name, kind, messageType: type, clause: para, fields, missing: missing.map((f) => f.id),
    complete: missing.length === 0, text, contentHash: sha256(text),
  };
}
