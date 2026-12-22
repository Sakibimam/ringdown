// Ringdown NOC (Jira global page, UI Kit native): every live outage ranked by
// the soonest duty, the PSAP directory, history with evidence export, the
// receipt chain, provider settings, and the labelled demo NOC.
import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Text, Heading, Lozenge, Button, ButtonGroup, SectionMessage, Stack, Inline, Box, Strong, Em, Link, DynamicTable, Spinner,
  Tabs, Tab, TabList, TabPanel,
  Form, FormSection, FormFooter, Label, Textfield, TextArea, Select, Toggle, HelperMessage, useForm,
  Modal, ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition,
} from '@forge/react';
import { invoke, view } from '@forge/bridge';
import { formatZoned, plural } from '../part4/time.js';
import {
  card, safeText, optionValue, useNow, minutesLeft, countdown, statusOf, STATE, STATUS, dutyName,
  verdictLozenge, Errors, CodeOut, cardOverdue, cardProvisional, cardDone, usd, EXPOSURE_CITE,
} from './common.jsx';

const Col = ({ children }) => <Stack space="space.200">{children}</Stack>;
const TYPE = { voip: 'VoIP', cable: 'Cable', wireline: 'Wireline' };
const PSAP_HEADER = 'id,name,county,state,kind,contactName,phone,email,contactConfirmedAt';
const AREA_HEADER = 'id,name,serviceType,subscribers,psapIds,jiraLabel';
const IMPORT_TYPES = [{ label: 'PSAPs (911 and 988 special facilities)', value: 'psaps' }, { label: 'Service areas and footprints', value: 'areas' }];
const head = (cols) => ({ cells: cols.map((c, i) => ({ key: `h${i}`, content: c })) });

function LiveCard({ v, tz, nowMs }) {
  const a = v.assessment;
  const next = a.nextDuty;
  const left = next ? minutesLeft(next.dueAt, nowMs) : null;
  const box = !next ? cardDone : left < 0 ? cardOverdue : next.provisional ? cardProvisional : card;
  const overdue = a.obligations.filter((o) => o.kind !== 'CONTACT_CONFIRM' && statusOf(o, nowMs) === 'overdue').length;
  return (
    <Box xcss={box}>
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center" spread="space-between">
          <Heading size="small"><Link href={`/browse/${v.outage.issueKey}`}>{v.outage.issueKey}</Link>: {TYPE[v.outage.serviceType]}{v.outage.isDemo ? ' (DEMO)' : ''}</Heading>
          <Inline space="space.100">{verdictLozenge(a.verdict)}<Lozenge isBold>{STATE[a.state]}</Lozenge></Inline>
        </Inline>
        {next ? (
          <>
            <Heading size="large">{countdown(left)}</Heading>
            <Text><Strong>{dutyName(next)}</Strong> due {formatZoned(next.dueAt, tz)}. {next.clause}.{next.provisional ? ' Provisional: clock runs from discovery.' : ''}</Text>
          </>
        ) : <Text>No open duty.</Text>}
        <Text>
          {a.meter.userMinutes.toLocaleString('en-US')} of {a.meter.threshold.toLocaleString('en-US')} user-minutes
          ({a.meter.subscribers.toLocaleString('en-US')} subscribers){overdue ? `, ${overdue} ${overdue === 1 ? 'duty' : 'duties'} overdue` : ''}. Discovered {formatZoned(a.discoveredAt, tz)}.
        </Text>
        {a.exposure.latePsaps ? (
          <Text><Strong>{usd(a.exposure.usd)} base forfeiture exposure</Strong> for {plural(a.exposure.latePsaps, 'late 911 centre notice')}, {EXPOSURE_CITE}.</Text>
        ) : null}
      </Stack>
    </Box>
  );
}

function ImportForm({ onDone }) {
  const { handleSubmit, register, getFieldId } = useForm();
  const [result, setResult] = useState(null);
  const send = (dryRun) => handleSubmit(async (f) => {
    let r;
    try { r = await invoke('importDirectory', { type: optionValue(f.type) || 'psaps', text: f.text || '', dryRun }); }
    catch (e) { r = { ok: false, dryRun, errors: [e.message || 'import failed'] }; }
    setResult(r);
    if (!dryRun && r.ok) onDone(r);
  });
  return (
    <Form onSubmit={send(false)}>
      <FormSection>
        <Text>Paste CSV with a header row. PSAP header: {PSAP_HEADER}. Service area header: {AREA_HEADER} (psapIds separated by semicolons; import PSAPs first). A file with any bad row saves nothing.</Text>
        <Label labelFor={getFieldId('type')}>What you are importing</Label>
        <Select {...register('type')} options={IMPORT_TYPES} defaultValue={IMPORT_TYPES[0]} />
        <Label labelFor={getFieldId('text')}>CSV</Label>
        <TextArea {...register('text')} />
        {result ? (
          <SectionMessage appearance={result.ok ? 'success' : 'error'} title={result.ok ? (result.dryRun ? 'Dry run: every row is valid' : 'Imported') : 'Fix these rows'}>
            <Stack space="space.050">
              <Text>{plural(result.valid ?? 0, 'valid row')}{result.saved?.length ? `, ${result.saved.length} saved` : ''}.</Text>
              {(result.errors || []).slice(0, 12).map((e, i) => <Text key={i}>{safeText(e)}</Text>)}
            </Stack>
          </SectionMessage>
        ) : null}
      </FormSection>
      <FormFooter>
        <ButtonGroup>
          <Button onClick={() => send(true)()}>Validate only (dry run)</Button>
          <Button appearance="primary" type="submit">Import</Button>
        </ButtonGroup>
      </FormFooter>
    </Form>
  );
}

function SettingsForm({ config, onDone }) {
  const { handleSubmit, register, getFieldId } = useForm();
  const [errors, setErrors] = useState([]);
  const p = config.provider;
  const submit = handleSubmit(async (f) => {
    setErrors([]);
    try {
      const r = await invoke('saveConfig', {
        provider: { name: f.name ?? p.name, contactName: f.contactName ?? p.contactName, phone: f.phone ?? p.phone, email: f.email ?? p.email, timezone: f.timezone || p.timezone },
        policy: { enforceTeam: f.enforceTeam !== false },
      });
      if (!r.ok) setErrors(r.errors || ['not saved']); else onDone();
    } catch (e) { setErrors([e.message || 'not saved']); }
  });
  const field = (name, label, helper) => (
    <Box>
      <Label labelFor={getFieldId(name)}>{label}</Label>
      <Textfield {...register(name)} defaultValue={p[name] || ''} />
      {helper ? <HelperMessage>{helper}</HelperMessage> : null}
    </Box>
  );
  return (
    <Form onSubmit={submit}>
      <FormSection>
        <Errors errors={errors} />
        <Text>These fill 47 CFR 4.9(h)(2)(ii) and (iii) in every drafted notice: who the facility calls back, and which provider is reporting.</Text>
        {field('name', 'Provider name')}
        {field('contactName', 'Notifier contact name')}
        {field('phone', 'Notifier telephone')}
        {field('email', 'Notifier email')}
        {field('timezone', 'Time zone for notices (IANA, for example America/New_York)', 'Notices state the outage start time with this zone')}
        <Box>
          <Label labelFor={getFieldId('enforceTeam')}>Only Teamwork Graph team members may log notices</Label>
          <Toggle {...register('enforceTeam')} defaultChecked={config.policy.enforceTeam} />
          <HelperMessage>Applies when Teamwork Graph names a team linked to the incident's Jira project and you are not on it. When the graph is silent, anyone may log and the receipt says unverified.</HelperMessage>
        </Box>
      </FormSection>
      <FormFooter><Button appearance="primary" type="submit">Save settings</Button></FormFooter>
    </Form>
  );
}

const App = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [receipts, setReceipts] = useState(null);
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const nowMs = useNow();

  const load = useCallback(async () => {
    try {
      const c = await view.getContext();
      setData(await invoke('getNoc', { tz: c?.timezone || 'UTC' }));
      setError(null);
    } catch (e) { setError(e.message || 'Could not load the Ringdown NOC'); }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  const act = async (call, text) => {
    setBusy(true);
    try {
      const r = await call();
      if (r?.ok === false || r?.success === false) setNotice({ appearance: 'error', text: (r.errors || [r.message || 'failed']).join('; ') });
      else { setNotice({ appearance: 'success', text: typeof text === 'function' ? text(r) : text }); await load(); }
      return r;
    } catch (e) { setNotice({ appearance: 'error', text: e.message || 'failed' }); }
    finally { setBusy(false); }
    return null;
  };

  if (error) return (<Stack space="space.100"><SectionMessage appearance="error"><Text>{safeText(error)}</Text></SectionMessage><Button onClick={load}>Retry</Button></Stack>);
  if (!data) return <Spinner label="Loading Ringdown NOC" />;

  const tz = data.tz;
  const overdueTotal = data.live.reduce((n, v) => n + v.assessment.obligations.filter((o) => o.kind !== 'CONTACT_CONFIRM' && statusOf(o, nowMs) === 'overdue').length, 0);
  const staleContacts = data.psaps.filter((p) => p.freshness.stale);
  const loadReceipts = async () => setReceipts(await invoke('listReceipts', { issueKey: '', limit: 100, tz }));
  const psapName = new Map(data.psaps.map((p) => [p.id, p.name]));

  return (
    <Stack space="space.200">
      <Text>The clock starts when you find the outage. Every FCC Part 4 and PSAP duty below runs from discovery and quotes its clause. Ringdown calls no one and files nothing; people do, and Ringdown keeps the proof.</Text>
      {notice ? (
        <SectionMessage appearance={notice.appearance}><Stack space="space.100"><Text>{safeText(notice.text)}</Text><Button appearance="subtle" onClick={() => setNotice(null)}>Dismiss</Button></Stack></SectionMessage>
      ) : null}
      {data.searchError ? <SectionMessage appearance="warning"><Text>{safeText(data.searchError)}: outages on incidents you can see may be missing.</Text></SectionMessage> : null}

      <Tabs id="noc">
        <TabList>
          <Tab>{`Live ${data.live.length}${overdueTotal ? ` · ${overdueTotal} overdue` : ''}`}</Tab>
          <Tab>Directory</Tab>
          <Tab>{`History (${data.closed.length})`}</Tab>
          <Tab>Receipts</Tab>
          <Tab>Settings</Tab>
          <Tab>Demo</Tab>
        </TabList>

        <TabPanel>
          <Col>
            {data.exposure.latePsaps ? (
              <SectionMessage appearance="error" title={`${usd(data.exposure.usd)} base forfeiture exposure across live outages`}>
                <Text>{plural(data.exposure.latePsaps, 'late 911 centre notice')}, priced by {EXPOSURE_CITE}. A proposed scale in a Notice of Apparent Liability, not an assessed penalty. Times are shown in {tz}.</Text>
              </SectionMessage>
            ) : <Text>All times are shown in {tz}.</Text>}
            {staleContacts.length ? (
              <SectionMessage appearance="warning" title={`${plural(staleContacts.length, 'PSAP contact')} older than a year (47 CFR 4.9(h)(1))`}>
                <Text>{staleContacts.map((p) => safeText(p.name)).join('; ')}. Confirm them in the Directory tab before an outage needs them.</Text>
              </SectionMessage>
            ) : null}
            {data.live.length === 0 ? (
              <SectionMessage appearance="info" title="No live outage">
                <Text>Open a Jira work item for the incident and declare the outage in its Ringdown panel, or load the demo NOC in the Demo tab.</Text>
              </SectionMessage>
            ) : data.live.map((v) => <LiveCard key={v.outage.issueKey} v={v} tz={tz} nowMs={nowMs} />)}
          </Col>
        </TabPanel>

        <TabPanel>
          <Col>
            <Heading size="small">PSAPs and 988 centres</Heading>
            <DynamicTable
              head={head(['PSAP', 'Kind', 'Designated contact', 'Telephone', 'Email', 'Confirmation (4.9(h)(1))', ''])}
              rows={data.psaps.map((p) => ({
                key: p.id,
                cells: [
                  { key: 'n', content: safeText(p.name) + (p.isDemo ? ' (DEMO)' : '') }, { key: 'k', content: p.kind },
                  { key: 'c', content: safeText(p.contactName || 'none') }, { key: 'p', content: safeText(p.phone || '') }, { key: 'e', content: safeText(p.email || '') },
                  { key: 'f', content: <Lozenge appearance={p.freshness.stale ? 'removed' : 'success'} isBold={p.freshness.stale}>{p.freshness.stale ? 'STALE' : 'CURRENT'}: {p.freshness.label}</Lozenge> },
                  { key: 'a', content: <Button isDisabled={busy} onClick={() => act(() => invoke('confirmContact', { psapId: p.id }), `Confirmed ${p.name}.`)}>Confirm contact</Button> },
                ],
              }))}
            />
            <Heading size="small">Service areas</Heading>
            <DynamicTable
              head={head(['Service area', 'Type', 'Subscribers', 'PSAPs served'])}
              rows={data.areas.map((a) => ({
                key: a.id,
                cells: [
                  { key: 'n', content: safeText(a.name) + (a.isDemo ? ' (DEMO)' : '') }, { key: 't', content: TYPE[a.serviceType] },
                  { key: 's', content: a.subscribers.toLocaleString('en-US') },
                  { key: 'p', content: safeText((a.psapIds || []).map((id) => psapName.get(id) || id).join('; ')) },
                ],
              }))}
            />
            <Heading size="small">Import</Heading>
            <ImportForm onDone={(r) => { setNotice({ appearance: 'success', text: `Imported ${plural(r.saved.length, 'record')}. Sync to Teamwork Graph to publish them.` }); load(); }} />
            <Heading size="small">Teamwork Graph</Heading>
            <Text>
              Directory records are written to Teamwork Graph so Rovo and search answer "which PSAPs does softswitch A serve and who is the contact". Only directory data is written; outages and receipts stay in Ringdown.
              {data.connector?.ingestedAt ? ` Last sync ${formatZoned(data.connector.ingestedAt, tz)}: ${data.connector.ingested} objects.` : ' Connect the Ringdown PSAP Directory in Atlassian Administration, then sync.'}
            </Text>
            <Button isDisabled={busy} onClick={() => act(() => invoke('syncDirectory', {}), (r) => r.message)}>Sync directory to Teamwork Graph</Button>
          </Col>
        </TabPanel>

        <TabPanel>
          <Col>
            {data.closed.length === 0 ? <Text>No closed outage yet. An outage closes when service is restored and every duty is logged.</Text> : (
              <DynamicTable
                head={head(['Incident', 'Type', 'Discovered', 'Restored', 'User-minutes', 'Notices logged', 'Late', ''])}
                rows={data.closed.map((v) => ({
                  key: v.outage.issueKey,
                  cells: [
                    { key: 'k', content: v.outage.issueKey + (v.outage.isDemo ? ' (DEMO)' : '') }, { key: 't', content: TYPE[v.outage.serviceType] },
                    { key: 'd', content: formatZoned(v.outage.discoveredAt, tz) }, { key: 'r', content: formatZoned(v.outage.endAt, tz) },
                    { key: 'u', content: v.assessment.meter.userMinutes.toLocaleString('en-US') },
                    { key: 'n', content: String(v.notifications.length) },
                    { key: 'l', content: String(v.notifications.filter((n) => n.lateMinutes > 0).length) },
                    { key: 'x', content: <Button onClick={async () => { const r = await invoke('exportEvidence', { issueKey: v.outage.issueKey }); if (r.ok) setModal(r); else setNotice({ appearance: 'error', text: r.errors.join('; ') }); }}>Evidence export</Button> },
                  ],
                }))}
              />
            )}
          </Col>
        </TabPanel>

        <TabPanel>
          <Col>
            <ButtonGroup>
              <Button onClick={loadReceipts}>Load receipts</Button>
              <Button onClick={async () => { const r = await invoke('verifyChain', {}); setNotice({ appearance: r.ok ? 'success' : 'error', text: r.ok ? `Chain verified: ${r.receipts} receipts, head ${r.headHash.slice(0, 16)}.` : `Chain BROKEN at receipt ${r.atSeq}: ${r.reason}` }); }}>Verify chain</Button>
            </ButtonGroup>
            {receipts ? (
              <DynamicTable
                head={head(['#', 'Time', 'Incident', 'Action', 'By', 'Detail', 'Hash'])}
                rows={receipts.receipts.slice().reverse().map((r) => ({
                  key: String(r.seq),
                  cells: [
                    { key: 'q', content: String(r.seq) }, { key: 't', content: formatZoned(r.at, tz) }, { key: 'i', content: r.issueKey || '' },
                    { key: 'a', content: r.action }, { key: 'b', content: safeText(r.by || '') }, { key: 'd', content: safeText(r.detail || '') }, { key: 'h', content: r.hash.slice(0, 12) },
                  ],
                }))}
              />
            ) : <Text>Each receipt carries the hash of the one before it. A changed, removed or reordered receipt breaks the chain at that number.</Text>}
          </Col>
        </TabPanel>

        <TabPanel>
          <Col><SettingsForm config={data.config} onDone={() => { setNotice({ appearance: 'success', text: 'Settings saved and receipted.' }); load(); }} /></Col>
        </TabPanel>

        <TabPanel>
          <Col>
            <Text>The demo NOC is invented and labelled DEMO everywhere: 6 service areas in two made-up counties, 8 PSAPs with 555 numbers (one contact confirmed 14 months ago), and 2 closed outages with full notification logs and receipts.</Text>
            <ButtonGroup>
              <Button appearance="primary" isDisabled={busy || data.demoLoaded} onClick={() => act(() => invoke('loadDemo', {}), 'Demo NOC loaded.')}>Load demo NOC</Button>
              <Button appearance="danger" isDisabled={busy || !data.demoLoaded} onClick={() => act(() => invoke('purgeDemo', {}), (r) => `Removed ${r.removed} demo records. The receipts that recorded them stay in the chain.`)}>Purge demo</Button>
            </ButtonGroup>
            <Text>{data.demoLoaded ? 'Demo data is loaded.' : 'Demo data is not loaded.'}</Text>
          </Col>
        </TabPanel>
      </Tabs>

      <ModalTransition>
        {modal ? (
          <Modal onClose={() => setModal(null)} width="large">
            <ModalHeader><ModalTitle>Evidence for {modal.json.outage.issueKey}</ModalTitle></ModalHeader>
            <ModalBody>
              <Stack space="space.100">
                <Text>Chain {modal.json.chain.ok ? 'verified' : `BROKEN at receipt ${modal.json.chain.atSeq}`}. CSV for the duty table, JSON for the full record.</Text>
                <CodeOut text={modal.csv} />
                <CodeOut text={JSON.stringify(modal.json, null, 2)} />
              </Stack>
            </ModalBody>
            <ModalFooter><Button onClick={() => setModal(null)}>Close</Button></ModalFooter>
          </Modal>
        ) : null}
      </ModalTransition>
    </Stack>
  );
};

ForgeReconciler.render(<App />);
