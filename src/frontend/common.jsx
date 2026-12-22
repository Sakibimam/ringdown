// Shared UI Kit (native) pieces for the issue panel and the NOC page.
// Design rules: the deadline is the loudest thing on screen; overdue is red,
// provisional is amber and says why; every duty quotes its clause; nothing
// here sends or files anything, and the copy says so where a person acts.
import React, { useEffect, useState } from 'react';
import {
  Text, Heading, Lozenge, Button, SectionMessage, Stack, Inline, Box, xcss, ProgressBar, CodeBlock, Strong, Em,
} from '@forge/react';
import { formatZoned } from '../part4/time.js';

export const card = xcss({
  borderColor: 'color.border', borderStyle: 'solid', borderWidth: 'border.width',
  borderRadius: 'border.radius', padding: 'space.200', width: '100%',
});
const tone = (bg) => xcss({
  borderColor: 'color.border', borderStyle: 'solid', borderWidth: 'border.width',
  borderRadius: 'border.radius', padding: 'space.200', width: '100%', backgroundColor: bg,
});
export const cardOverdue = tone('color.background.danger');
export const cardProvisional = tone('color.background.warning');
export const cardDone = tone('color.background.success');

// User-typed text shown on one line: bidi and control characters would reorder
// what a NOC lead reads under pressure, so they show as visible escapes.
const SPOOF = /[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00b7\u200e\u200f\u2027\u202a-\u202e\u2066-\u2069]/g;
export const safeText = (s) => String(s ?? '')
  .replace(/[\t\n\v\f\r\u2028\u2029]/g, ' ')
  .replace(SPOOF, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

/** Select and multi-select values arrive as option objects; accept plain values too. */
export const optionValue = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x.value : x);
export const optionValues = (x) => (Array.isArray(x) ? x.map(optionValue) : x == null || x === '' ? [] : [optionValue(x)]);

export const KIND = {
  PSAP_NOTICE: 'PSAP notice', PSAP_FOLLOWUP: 'PSAP follow-up', FCC_NOTIFICATION: 'FCC notification',
  FCC_INITIAL: 'FCC initial report', FCC_FINAL: 'FCC final report', CONTACT_CONFIRM: 'Contact confirmation',
};
export const dutyName = (o) => `${KIND[o.kind] || o.kind}${o.target?.type === 'psap' ? `: ${safeText(o.target.name)}` : ''}`;

/** Re-render every 15 s so countdowns move without a round trip. */
export function useNow(everyMs = 15000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), everyMs); return () => clearInterval(t); }, [everyMs]);
  return now;
}

export const minutesLeft = (dueAt, nowMs) => Math.ceil((Date.parse(dueAt) - nowMs) / 60000);

export function countdown(mins) {
  const a = Math.abs(mins);
  const span = a >= 2880 ? `${Math.floor(a / 1440)} d ${Math.floor((a % 1440) / 60)} h`
    : a >= 120 ? `${Math.floor(a / 60)} h ${a % 60} min` : `${a} min`;
  return mins < 0 ? `OVERDUE by ${span}` : mins === 0 ? 'due now' : `${span} left`;
}

export const STATUS = {
  done: { appearance: 'success', label: 'LOGGED' },
  overdue: { appearance: 'removed', label: 'OVERDUE' },
  provisional: { appearance: 'moved', label: 'PROVISIONAL' },
  pending: { appearance: 'inprogress', label: 'PENDING' },
};
export const VERDICT = {
  reportable: { appearance: 'removed', label: 'REPORTABLE' },
  provisional: { appearance: 'moved', label: 'PROVISIONAL: CLOCK RUNNING' },
  'none-on-recorded-facts': { appearance: 'default', label: 'NO DUTY ON RECORDED FACTS' },
};
export const STATE = { active: 'ACTIVE', restored: 'RESTORED, DUTIES OPEN', closed: 'CLOSED' };

export const statusOf = (o, nowMs) => (o.status === 'done' ? 'done'
  : minutesLeft(o.dueAt, nowMs) < 0 ? 'overdue' : o.provisional ? 'provisional' : 'pending');

export function verdictLozenge(verdict) {
  const v = VERDICT[verdict] || { appearance: 'default', label: String(verdict).toUpperCase() };
  return <Lozenge appearance={v.appearance} isBold>{v.label}</Lozenge>;
}

export function Errors({ errors, onClose }) {
  if (!errors?.length) return null;
  return (
    <SectionMessage appearance="error" title="Not saved">
      <Stack space="space.100">
        {errors.map((e, i) => <Text key={i}>{safeText(e)}</Text>)}
        {onClose ? <Button appearance="subtle" onClick={onClose}>Dismiss</Button> : null}
      </Stack>
    </SectionMessage>
  );
}

/** The live user-minute meter: the number a NOC lead is racing. */
export function Meter({ meter, tz }) {
  const crossesLabel = meter.reportableAt ? formatZoned(meter.reportableAt, tz) : 'n/a';
  return (
    <Box xcss={card}>
      <Stack space="space.100">
        <Heading size="small">User-minute meter</Heading>
        <Text>
          <Strong>{meter.userMinutes.toLocaleString('en-US')}</Strong> of {meter.threshold.toLocaleString('en-US')} user-minutes
          {meter.crossed ? ' (threshold crossed)' : `, reportable at ${crossesLabel}`}
        </Text>
        <ProgressBar value={meter.pct} appearance={meter.crossed ? 'success' : 'default'} />
        <Text>
          {meter.subscribers.toLocaleString('en-US')} subscribers affected, {Math.round(meter.durationMin)} minutes elapsed.
          Crossing time is when 900,000 user-minutes and 30 minutes are both reached, if the outage continues.
        </Text>
      </Stack>
    </Box>
  );
}

export const usd = (n) => `$${n.toLocaleString('en-US')}`;
export const EXPOSURE_CITE = 'FCC 23-81 para. 49, the FCC\'s proposed base-forfeiture scale';

/** One duty: name, due time, countdown, status, quoted clause. */
export function DutyCard({ o, tz, nowMs, actions }) {
  const status = statusOf(o, nowMs);
  const s = STATUS[status];
  const box = status === 'overdue' ? cardOverdue : status === 'provisional' ? cardProvisional : status === 'done' ? cardDone : card;
  const left = minutesLeft(o.dueAt, nowMs);
  return (
    <Box xcss={box}>
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center" spread="space-between">
          <Heading size="small">{dutyName(o)}</Heading>
          <Lozenge appearance={s.appearance} isBold>{s.label}</Lozenge>
        </Inline>
        {status === 'done' ? (
          <Text>
            Logged {formatZoned(o.doneAt, tz)}{o.lateMinutes ? `, ${o.lateMinutes} min after the deadline` : ', before the deadline'}.
          </Text>
        ) : (
          <Text>
            Due <Strong>{formatZoned(o.dueAt, tz)}</Strong>: <Strong>{countdown(left)}</Strong>
          </Text>
        )}
        {o.exposureUsd ? (
          <Text><Strong>{usd(o.exposureUsd)} base forfeiture exposure</Strong> for this late 911 centre notice, {EXPOSURE_CITE}.</Text>
        ) : null}
        {o.provisional && status !== 'done' ? (
          <Text>Provisional: {safeText(o.provisionalReason || 'a fact is not yet known')}. The clock already runs from discovery.</Text>
        ) : null}
        {o.alsoUnder?.length ? <Text>Also owed under {o.alsoUnder.join(', ')}.</Text> : null}
        <Text><Em>{o.clause}: "{safeText(o.clauseText)}"</Em></Text>
        {actions}
      </Stack>
    </Box>
  );
}

export function CodeOut({ text }) {
  return <CodeBlock text={text} showLineNumbers={false} />;
}
