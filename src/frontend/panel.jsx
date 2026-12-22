// Ringdown issue panel (UI Kit native). One incident, one clock.
// Declare the outage, watch the user-minute meter and every FCC and PSAP
// deadline run from discovery, draft the notice, log what a person did, keep
// the receipts. Ringdown never calls anyone and never files with the FCC.
import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Text, Heading, Lozenge, Button, ButtonGroup, SectionMessage, Stack, Inline, Box, Strong, Em, DynamicTable, Spinner,
  Form, FormSection, FormFooter, Label, Textfield, TextArea, Select, Toggle, HelperMessage, useForm,
  Modal, ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition,
} from '@forge/react';
import { invoke, view } from '@forge/bridge';
import { formatLocal, formatZoned, plural } from '../part4/time.js';
import {
  card, safeText, optionValue, optionValues, useNow, minutesLeft, countdown, statusOf, STATUS, STATE, dutyName,
  verdictLozenge, Errors, Meter, DutyCard, CodeOut, cardOverdue, cardProvisional, cardDone, usd, EXPOSURE_CITE,
} from './common.jsx';

const FACT_OPTIONS = [{ label: 'Unknown (clock runs)', value: 'unknown' }, { label: 'Yes', value: 'yes' }, { label: 'No', value: 'no' }];
const FACTS = [
  ['affects911', '911 special facility potentially affected (47 CFR 4.5(e))'],
  ['affects988', '988 special facility potentially affected (47 CFR 4.5(f))'],
  ['specialOffices', 'Special offices and facilities potentially affected (47 CFR 4.5(a) to (d))'],
];
const factOption = (v) => FACT_OPTIONS.find((o) => o.value === v) || FACT_OPTIONS[0];
const CHANNELS = {
  psap: [{ label: 'Phone and written email', value: 'phone+email' }, { label: 'Phone only', value: 'phone' }, { label: 'Email only', value: 'email' },
    { label: 'Other method agreed in writing in advance', value: 'agreed-alternative' }],
  fcc: [{ label: 'Filed in NORS', value: 'NORS' }],
};
const MESSAGE_TYPES = [{ label: 'Choose automatically', value: 'auto' }, { label: 'Initial notification', value: 'initial' },
  { label: 'Update', value: 'update' }, { label: 'Final assessment', value: 'final' }];

const Field = ({ label, name, register, getFieldId, helper, children }) => (
  <Box>
    <Label labelFor={getFieldId(name)}>{label}</Label>
    {children}
    {helper ? <HelperMessage>{helper}</HelperMessage> : null}
  </Box>
);

function FactFields({ register, getFieldId, current }) {
  return FACTS.map(([key, label]) => (
    <Field key={key} label={label} name={key} register={register} getFieldId={getFieldId}>
      <Select {...register(key)} options={FACT_OPTIONS} defaultValue={factOption(current?.[key])} />
    </Field>
  ));
}

function DeclareForm({ data, tz, onDone }) {
  const { handleSubmit, register, getFieldId } = useForm();
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const typeOf = { voip: 'VoIP', cable: 'Cable', wireline: 'Wireline' };
  const options = data.areas.map((a) => ({ label: `${a.name} (${typeOf[a.serviceType]}, ${a.subscribers.toLocaleString('en-US')} subscribers)`, value: a.id }));
  const submit = handleSubmit(async (f) => {
    setErrors([]);
    const areaIds = optionValues(f.areaIds);
    const first = data.areas.find((a) => a.id === areaIds[0]);
    setBusy(true);
    try {
      const r = await invoke('declareOutage', {
        issueKey: data.issueKey, serviceType: first?.serviceType || '', areaIds, startText: f.startText || '-25m', discoveredText: f.discoveredText || 'now',
        completeLoss: f.completeLoss === true, facts: { affects911: optionValue(f.affects911) || 'unknown', affects988: optionValue(f.affects988) || 'unknown', specialOffices: optionValue(f.specialOffices) || 'unknown' },
        impact: f.impact || '', cause: f.cause || '', etaText: f.etaText || '', tz,
      });
      if (!r.ok) setErrors(r.errors || ['declare failed']); else onDone();
    } catch (e) { setErrors([e.message || 'declare failed']); }
    setBusy(false);
  });
  if (!data.areas.length) {
    return (
      <SectionMessage appearance="info" title="No service areas yet">
        <Text>Open Ringdown NOC from the apps menu, then Demo to load the labelled demo NOC, or Directory to import your own service areas and PSAPs.</Text>
      </SectionMessage>
    );
  }
  return (
    <Form onSubmit={submit}>
      <FormSection>
        <Errors errors={errors} />
        <Text>
          Declare the outage on <Strong>{data.issueKey}</Strong>. The FCC and PSAP clocks start at the discovery time, not at the start time.
          Times are read in {tz}: now, -25m (before discovery), 09:12 or 2026-12-22 09:12.
        </Text>
        <Field label="Affected service areas" name="areaIds" register={register} getFieldId={getFieldId} helper="Pick areas of one service type. Subscribers are summed for the user-minute meter.">
          <Select {...register('areaIds')} options={options} isMulti />
        </Field>
        <Field label="Outage started" name="startText" register={register} getFieldId={getFieldId} helper="How long before discovery it began, for example -25m, or a clock time">
          <Textfield {...register('startText')} defaultValue="-25m" />
        </Field>
        <Field label="Discovered" name="discoveredText" register={register} getFieldId={getFieldId} helper="The legal anchor for every deadline. It cannot be edited after you declare.">
          <Textfield {...register('discoveredText')} defaultValue="now" />
        </Field>
        <Field label="Complete loss of service" name="completeLoss" register={register} getFieldId={getFieldId} helper="Interconnected VoIP reports the 900,000 user-minute limb only with complete loss (47 CFR 4.9(g)(1)(ii)(A))">
          <Toggle {...register('completeLoss')} />
        </Field>
        <FactFields register={register} getFieldId={getFieldId} current={null} />
        <Field label="Expected effect on the 911 or 988 facility" name="impact" register={register} getFieldId={getFieldId} helper="For the notice: for example dropped calls or missing location data. Leave blank if not known.">
          <Textfield {...register('impact')} />
        </Field>
        <Field label="Best-known cause" name="cause" register={register} getFieldId={getFieldId}>
          <Textfield {...register('cause')} />
        </Field>
        <Field label="Expected restoration" name="etaText" register={register} getFieldId={getFieldId} helper="Optional, for example 11:30">
          <Textfield {...register('etaText')} />
        </Field>
      </FormSection>
      <FormFooter>
        <Button appearance="danger" type="submit" isDisabled={busy}>{busy ? 'Starting the clocks' : 'Declare outage and start the clocks'}</Button>
      </FormFooter>
    </Form>
  );
}

function FactsForm({ data, tz, onDone }) {
  const { handleSubmit, register, getFieldId } = useForm();
  const [errors, setErrors] = useState([]);
  const o = data.outage;
  const submit = handleSubmit(async (f) => {
    setErrors([]);
    try {
      const r = await invoke('updateOutage', {
        issueKey: data.issueKey, facts: { affects911: optionValue(f.affects911) || o.facts.affects911, affects988: optionValue(f.affects988) || o.facts.affects988, specialOffices: optionValue(f.specialOffices) || o.facts.specialOffices },
        completeLoss: f.completeLoss === true, impact: f.impact ?? o.impact, cause: f.cause ?? o.cause, etaText: f.etaText ?? '', startText: '', tz,
      });
      if (!r.ok) setErrors(r.errors || ['update failed']); else onDone();
    } catch (e) { setErrors([e.message || 'update failed']); }
  });
  return (
    <Form onSubmit={submit}>
      <FormSection>
        <Errors errors={errors} />
        <FactFields register={register} getFieldId={getFieldId} current={o.facts} />
        <Field label="Complete loss of service" name="completeLoss" register={register} getFieldId={getFieldId}>
          <Toggle {...register('completeLoss')} defaultChecked={o.completeLoss} />
        </Field>
        <Field label="Expected effect on the facility" name="impact" register={register} getFieldId={getFieldId}>
          <Textfield {...register('impact')} defaultValue={o.impact || ''} />
        </Field>
        <Field label="Best-known cause" name="cause" register={register} getFieldId={getFieldId}>
          <Textfield {...register('cause')} defaultValue={o.cause || ''} />
        </Field>
        <Field label="Expected restoration" name="etaText" register={register} getFieldId={getFieldId} helper="Clock time or date and time; blank clears it">
          <Textfield {...register('etaText')} defaultValue={o.eta ? formatLocal(o.eta, tz) : ''} />
        </Field>
      </FormSection>
      <FormFooter><Button type="submit">Save facts and recompute duties</Button></FormFooter>
    </Form>
  );
}

function LogForm({ data, duty, tz, onDone }) {
  const { handleSubmit, register, getFieldId } = useForm();
  const [errors, setErrors] = useState([]);
  const psap = duty.target?.type === 'psap';
  const submit = handleSubmit(async (f) => {
    setErrors([]);
    try {
      const r = await invoke('logNotification', {
        issueKey: data.issueKey, obligationId: duty.id, channel: optionValue(f.channel) || (psap ? 'phone+email' : 'NORS'),
        atText: f.atText || 'now', reference: f.reference || '', content: f.content || '', useDraft: psap && f.useDraft === true, tz,
      });
      if (!r.ok) setErrors(r.errors || ['log failed']); else onDone(r);
    } catch (e) { setErrors([e.message || 'log failed']); }
  });
  return (
    <Form onSubmit={submit}>
      <FormSection>
        <Errors errors={errors} />
        <SectionMessage appearance="warning" title="Record, do not send">
          <Text>Ringdown contacts no one and files nothing. Log this only after you made the notice yourself. The receipt records your account, the time you give, the channel and a hash of the text.</Text>
        </SectionMessage>
        <Field label="How it was made" name="channel" register={register} getFieldId={getFieldId}>
          <Select {...register('channel')} options={psap ? CHANNELS.psap : CHANNELS.fcc} defaultValue={psap ? CHANNELS.psap[0] : CHANNELS.fcc[0]} />
        </Field>
        <Field label="When it was made" name="atText" register={register} getFieldId={getFieldId} helper={`Read in ${tz}: now, -10m, or a clock time`}>
          <Textfield {...register('atText')} defaultValue="now" />
        </Field>
        <Field label={psap ? 'Call reference (optional)' : 'NORS reference (optional)'} name="reference" register={register} getFieldId={getFieldId}>
          <Textfield {...register('reference')} />
        </Field>
        {psap ? (
          <Field label="Hash the drafted text as the notice content" name="useDraft" register={register} getFieldId={getFieldId} helper="Off: paste the text you sent below, or leave blank to record no content hash.">
            <Toggle {...register('useDraft')} defaultChecked />
          </Field>
        ) : null}
        <Field label="Text you sent (optional)" name="content" register={register} getFieldId={getFieldId}>
          <TextArea {...register('content')} />
        </Field>
      </FormSection>
      <FormFooter><Button appearance="primary" type="submit">Log the notice I made</Button></FormFooter>
    </Form>
  );
}

const App = () => {
  const [ctx, setCtx] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState(null);
  const nowMs = useNow();

  const load = useCallback(async () => {
    try {
      const c = await view.getContext();
      const issue = c?.extension?.issue;
      const tz = c?.timezone || 'UTC';
      setCtx({ issueKey: issue?.key, issueId: issue?.id, tz });
      setData(await invoke('getPanel', { issueKey: issue?.key, issueId: issue?.id, tz }));
      setError(null);
    } catch (e) { setError(e.message || 'Could not load Ringdown for this issue'); }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  if (error) {
    return (<Stack space="space.100"><SectionMessage appearance="error"><Text>{safeText(error)}</Text></SectionMessage><Button onClick={load}>Retry</Button></Stack>);
  }
  if (!data || !ctx) return <Spinner label="Loading Ringdown" />;
  if (data.error) return <SectionMessage appearance="warning"><Text>{safeText(data.error)}</Text></SectionMessage>;
  const tz = data.tz;

  const close = () => setModal(null);
  const done = (text) => { close(); setNotice({ appearance: 'success', text }); load(); };
  const run = async (call, text) => {
    try {
      const r = await call();
      if (r?.ok === false) setNotice({ appearance: 'error', text: (r.errors || ['failed']).join('; ') });
      else { setNotice({ appearance: 'success', text: typeof text === 'function' ? text(r) : text }); await load(); }
    } catch (e) { setNotice({ appearance: 'error', text: e.message || 'failed' }); }
  };

  if (!data.outage) {
    return (
      <Stack space="space.200">
        <Heading size="medium">Ringdown</Heading>
        <Text>No outage is declared on {data.issueKey}. A person declares it; Ringdown does not infer outages.</Text>
        <DeclareForm data={data} tz={tz} onDone={load} />
      </Stack>
    );
  }

  const a = data.assessment;
  const psaps = new Map((data.psaps || []).map((p) => [p.id, p]));
  const duties = a.obligations.filter((o) => o.kind !== 'CONTACT_CONFIRM');
  const open = duties.filter((o) => o.status !== 'done');
  const next = open.slice().sort((x, y) => Date.parse(x.dueAt) - Date.parse(y.dueAt))[0];
  const nextLeft = next ? minutesLeft(next.dueAt, nowMs) : null;
  const hero = !next ? cardDone : nextLeft < 0 ? cardOverdue : next.provisional ? cardProvisional : card;
  const notices = a.obligations.filter((o) => o.kind === 'PSAP_NOTICE');
  const check = data.loggerCheck;
  const myTeam = check?.status === 'MEMBER' ? 'You are a member of a team linked to this project: you may log notices.'
    : check?.status === 'NOT_MEMBER' ? 'You are not on a team linked to this project in Teamwork Graph. Ask a team member to log notices.' : null;

  const actionsFor = (o) => {
    if (o.status === 'done') return null;
    return (
      <ButtonGroup>
        {o.kind === 'PSAP_NOTICE' ? <Button onClick={() => setModal({ type: 'draft', duty: o })}>Draft notice</Button> : null}
        <Button appearance="primary" onClick={() => setModal({ type: 'log', duty: o })}>Log the notice I made</Button>
      </ButtonGroup>
    );
  };

  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center" spread="space-between">
        <Heading size="medium">Ringdown: {safeText(data.summary)}</Heading>
        <Inline space="space.100">{verdictLozenge(a.verdict)}<Lozenge isBold>{STATE[a.state]}</Lozenge></Inline>
      </Inline>
      {notice ? (
        <SectionMessage appearance={notice.appearance}><Stack space="space.100"><Text>{safeText(notice.text)}</Text><Button appearance="subtle" onClick={() => setNotice(null)}>Dismiss</Button></Stack></SectionMessage>
      ) : null}

      <Box xcss={hero}>
        <Stack space="space.050">
          {next ? (
            <>
              <Heading size="large">{countdown(nextLeft)}</Heading>
              <Text><Strong>{dutyName(next)}</Strong> due {formatZoned(next.dueAt, tz)} ({next.clause}).{next.provisional ? ' Provisional: the clock runs from discovery.' : ''}</Text>
            </>
          ) : (<Heading size="medium">Every duty on the recorded facts is logged</Heading>)}
          <Text>
            Discovered {formatZoned(a.discoveredAt, tz)}, started {formatZoned(a.startAt, tz)}
            {a.endAt ? `, restored ${formatZoned(a.endAt, tz)}` : ', still running'}. All times in {tz}.
          </Text>
          {a.exposure.latePsaps ? (
            <Text><Strong>{usd(a.exposure.usd)} base forfeiture exposure</Strong> for {plural(a.exposure.latePsaps, 'late 911 centre notice')}, {EXPOSURE_CITE}.</Text>
          ) : null}
        </Stack>
      </Box>

      <Meter meter={a.meter} tz={tz} />
      {a.warnings.map((w, i) => <SectionMessage key={i} appearance="warning"><Text>{safeText(w)}</Text></SectionMessage>)}
      {a.notModelled.map((w, i) => <SectionMessage key={i} appearance="info"><Text>{safeText(w)}</Text></SectionMessage>)}

      <Heading size="small">Duties, soonest first</Heading>
      <Stack space="space.100">
        {a.obligations.filter((o) => o.kind !== 'CONTACT_CONFIRM').map((o) => (
          <DutyCard key={o.id} o={o} tz={tz} nowMs={nowMs} actions={actionsFor(o)} />
        ))}
      </Stack>

      <Heading size="small">PSAP checklist</Heading>
      {notices.length === 0 ? <Text>No PSAP is a notice target on the recorded facts.</Text> : (
        <DynamicTable
          head={{ cells: ['PSAP', 'Designated contact', 'Contact freshness (4.9(h)(1))', 'Notice', ''].map((c, i) => ({ key: `h${i}`, content: c })) }}
          rows={notices.map((o) => {
            const p = psaps.get(o.target.id);
            const stale = p?.freshness?.stale;
            const s = STATUS[statusOf(o, nowMs)];
            return {
              key: o.id,
              cells: [
                { key: 'n', content: safeText(o.target.name) },
                { key: 'c', content: p ? safeText(`${p.contactName || 'no name'} ${p.phone || ''}`) : 'not in directory' },
                { key: 'f', content: <Lozenge appearance={stale ? 'removed' : 'success'} isBold={stale}>{stale ? 'STALE' : 'CURRENT'}: {safeText(p?.freshness?.label || '')}</Lozenge> },
                { key: 's', content: <Lozenge appearance={s.appearance}>{s.label}</Lozenge> },
                { key: 'a', content: p && stale ? <Button onClick={() => run(() => invoke('confirmContact', { psapId: p.id }), 'Contact confirmed and receipted.')}>Confirm contact</Button> : '' },
              ],
            };
          })}
        />
      )}

      <Heading size="small">Facts and details</Heading>
      <FactsForm data={data} tz={tz} onDone={() => { setNotice({ appearance: 'success', text: 'Facts saved. Duties recomputed.' }); load(); }} />
      {!a.endAt ? (
        <ButtonGroup>
          <Button onClick={() => run(() => invoke('restoreOutage', { issueKey: data.issueKey, endText: 'now', tz }), 'Service marked restored now. Open duties stay open until logged.')}>Mark service restored now</Button>
        </ButtonGroup>
      ) : null}

      <Heading size="small">Who may log</Heading>
      <Stack space="space.050">
        {check?.teams?.length ? check.teams.map((t) => (
          <Text key={t.id}>Team {safeText(t.name)}: {t.members ? t.members.map((m) => safeText(m.name || m.accountId)).join(', ') : 'members not readable'}</Text>
        )) : <Text>{safeText(check?.reason || 'Teamwork Graph has not answered.')}</Text>}
        {myTeam ? <Text><Em>{myTeam}</Em></Text> : null}
        {data.people?.people?.length ? (
          <Text>On this incident (Teamwork Graph): {data.people.people.map((p) => `${safeText(p.name || p.accountId)} (${p.role})`).join(', ')}</Text>
        ) : <Text>{safeText(data.people?.reason || '')}</Text>}
      </Stack>

      <Heading size="small">Receipts</Heading>
      <DynamicTable
        head={{ cells: ['#', 'Time', 'Action', 'By', 'Detail', 'Hash'].map((c, i) => ({ key: `r${i}`, content: c })) }}
        rows={data.receipts.slice().reverse().map((r) => ({
          key: String(r.seq),
          cells: [
            { key: 'q', content: String(r.seq) }, { key: 't', content: formatZoned(r.at, tz) }, { key: 'a', content: r.action },
            { key: 'b', content: safeText(r.by || '') }, { key: 'd', content: safeText(r.detail || '') }, { key: 'h', content: r.hash.slice(0, 12) },
          ],
        }))}
      />
      <ButtonGroup>
        <Button onClick={() => run(() => invoke('verifyChain', {}), (r) => `Receipt chain verified: ${r.receipts} receipts, head ${r.headHash.slice(0, 16)}.`)}>Verify receipt chain</Button>
        <Button onClick={async () => { const r = await invoke('exportEvidence', { issueKey: data.issueKey }); setModal(r.ok ? { type: 'evidence', ev: r } : null); if (!r.ok) setNotice({ appearance: 'error', text: r.errors.join('; ') }); }}>Export evidence</Button>
      </ButtonGroup>

      <ModalTransition>
        {modal?.type === 'log' ? (
          <Modal onClose={close}>
            <ModalHeader><ModalTitle>{dutyName(modal.duty)}</ModalTitle></ModalHeader>
            <ModalBody><LogForm data={data} duty={modal.duty} tz={tz} onDone={(r) => done(`Logged. Receipt ${r.receipt.seq} (${r.receipt.hash.slice(0, 12)}).`)} /></ModalBody>
            <ModalFooter><Button onClick={close}>Cancel</Button></ModalFooter>
          </Modal>
        ) : null}
        {modal?.type === 'draft' ? <DraftModal data={data} duty={modal.duty} onClose={close} onLog={() => setModal({ type: 'log', duty: modal.duty })} /> : null}
        {modal?.type === 'evidence' ? (
          <Modal onClose={close} width="large">
            <ModalHeader><ModalTitle>Evidence for {data.issueKey}</ModalTitle></ModalHeader>
            <ModalBody>
              <Stack space="space.100">
                <Text>Chain {modal.ev.json.chain.ok ? 'verified' : `BROKEN at receipt ${modal.ev.json.chain.atSeq}`}. CSV for the duty table, JSON for the full record.</Text>
                <CodeOut text={modal.ev.csv} />
                <CodeOut text={JSON.stringify(modal.ev.json, null, 2)} />
              </Stack>
            </ModalBody>
            <ModalFooter><Button onClick={close}>Close</Button></ModalFooter>
          </Modal>
        ) : null}
      </ModalTransition>
    </Stack>
  );
};

function DraftModal({ data, duty, onClose, onLog }) {
  const [type, setType] = useState('auto');
  const [draft, setDraft] = useState(null);
  const [errors, setErrors] = useState([]);
  useEffect(() => {
    let live = true;
    invoke('draftNotice', { issueKey: data.issueKey, psapId: duty.target.id, messageType: type })
      .then((r) => { if (!live) return; if (r.ok) { setDraft(r.draft); setErrors([]); } else setErrors(r.errors || ['draft failed']); })
      .catch((e) => live && setErrors([e.message || 'draft failed']));
    return () => { live = false; };
  }, [type, data.issueKey, duty.target.id]);
  return (
    <Modal onClose={onClose} width="large">
      <ModalHeader><ModalTitle>Draft: {safeText(duty.target.name)}</ModalTitle></ModalHeader>
      <ModalBody>
        <Stack space="space.100">
          <Errors errors={errors} />
          <Inline space="space.100">
            {MESSAGE_TYPES.map((m) => <Button key={m.value} appearance={m.value === type ? 'primary' : 'default'} onClick={() => setType(m.value)}>{m.label}</Button>)}
          </Inline>
          {draft ? (
            <>
              {draft.missing.length ? (
                <SectionMessage appearance="warning" title={`${plural(draft.missing.length, 'field')} marked MISSING`}>
                  <Text>The outage record does not hold {draft.missing.join(', ')}. Fill them in the Facts and details form, or add them by hand before you phone. Ringdown never invents a field.</Text>
                </SectionMessage>
              ) : <SectionMessage appearance="success"><Text>Every 47 CFR 4.9(h)(2) material-information field is filled from the record.</Text></SectionMessage>}
              <CodeOut text={draft.text} />
              <Text>Content hash {draft.contentHash.slice(0, 16)}. A person reads it, telephones the facility and sends it in writing; Ringdown sends nothing.</Text>
            </>
          ) : <Spinner label="Drafting" />}
        </Stack>
      </ModalBody>
      <ModalFooter><Button onClick={onClose}>Close</Button><Button appearance="primary" onClick={onLog}>I made this notice: log it</Button></ModalFooter>
    </Modal>
  );
}

ForgeReconciler.render(<App />);
