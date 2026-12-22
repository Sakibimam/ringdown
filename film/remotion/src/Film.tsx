import React from 'react';
import {AbsoluteFill, Img, Sequence, interpolate, staticFile, useCurrentFrame} from 'remotion';
import tl from './timeline.json';
import {FinesScene, Hook, RuleScene} from './Stakes';
import {Cam, Cap, CapDef, C, FONT, MONO, Furniture, Logo, Mark, Shot, Term, W, H, WipeIn, clamp, out, sec} from './ui';

export const LEAD = 0.4;
const PRE = 0.12;
const TAIL = 3.6;
const OVER = 16;
const LN = tl.lines as {id: string; start: number; end: number}[];
const ls = (n: number) => LEAD + LN[n - 1].start;
const le = (n: number) => LEAD + LN[n - 1].end;

type MarkF = {x: number; y: number; w: number; h: number; a: number; b: number; label?: string; lx?: number; ly?: number; color?: string; fs?: number};
type CamF = {t: number; x: number; y: number; s: number};
type ShotF = {clip?: string; a?: number; b?: number; share: number; cam?: CamF[]; marks?: MarkF[]; node?: React.FC<{d: number}>};
type CapF = {l: number; a: number; b: number; text: string; top?: boolean};
type SceneF = {id: string; from: number; to: number; kind?: 'clips' | 'hook' | 'rule' | 'fines' | 'end'; shots?: ShotF[]; caps: CapF[]; tag?: string; wipe?: {cx: number; cy: number}; term?: {a: number; b: number; word: string; mean: string}};

const sStart = (s: SceneF) => (s.from === 1 ? 0 : ls(s.from) - PRE);
const sEnd = (s: SceneF) => (s.to === LN.length ? le(s.to) + TAIL : ls(s.to + 1) - PRE);

const McpTerm: React.FC<{d: number}> = ({d}) => {
  const f = useCurrentFrame();
  const rows: [string, string?][] = [
    ['CONNECTED  OAuth consent granted on the Jira site'],
    ['TOOLS      assess-outage, list-due-obligations'],
    ['CALL       list-due-obligations {"withinMinutes": 120}'],
    ['{'],
    ['  "asOf": "2026-12-22T09:34:50Z",'],
    ['  "count": 13,', 'a'],
    ['  "exposure": {'],
    ['    "latePsaps": 6,', 'a'],
    ['    "baseForfeitureUsd": 60000', 'a'],
    ['  },'],
    ['  "items": ['],
    ['    { "issueKey": "INC-2",'],
    ['      "duty": "PSAP notice for Calder Bend 911 Emergency Communications",'],
    ['      "clause": "47 CFR 4.9(h)(4)",'],
    ['      "status": "overdue", "exposureUsd": 10000 },'],
    ['    ... 12 more open duties'],
  ];
  const n = interpolate(f, [sec(d * 0.08), sec(d * 0.78)], [0, rows.length], clamp);
  const enter = out(Math.min(1, f / 12));
  return (
    <AbsoluteFill style={{background: C.ink, backgroundImage: 'radial-gradient(circle at 50% 30%, ' + C.ink2 + ' 0%, ' + C.ink + ' 75%)', opacity: enter}}>
      <div style={{position: 'absolute', left: 130, top: 150, width: 1660, fontFamily: FONT, fontWeight: 700, fontSize: 38, color: C.mute}}>An MCP client calls Ringdown on the live site. Recorded run, 22 Dec 2026, 09:34 UTC.</div>
      <div style={{position: 'absolute', left: 130, top: 230, width: 1660, height: 720, background: '#0A0F1E', border: '2px solid #2A3560', borderRadius: 18, padding: '34px 44px', fontFamily: MONO, fontSize: 33, lineHeight: 1.42, color: '#DDE4F5', whiteSpace: 'pre', overflow: 'hidden'}}>
        {rows.map((r, i) => {
          const o = Math.min(1, Math.max(0, n - i));
          const hot = r[1] === 'a';
          return <div key={i} style={{opacity: o, color: hot ? C.amber : i < 3 ? '#9FE3B2' : '#DDE4F5', fontWeight: hot ? 700 : 400}}>{r[0]}</div>;
        })}
      </div>
    </AbsoluteFill>
  );
};

const AdminStill: React.FC<{d: number}> = ({d}) => {
  const f = useCurrentFrame();
  const k = out(Math.min(1, f / sec(d * 0.8)));
  const s = 1 + 0.7 * k;
  const m = out(Math.min(1, Math.max(0, (f - 8) / 12)));
  return (
    <AbsoluteFill style={{background: '#fff', overflow: 'hidden'}}>
      <div style={{position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: '760px 930px', transform: 'scale(' + s + ')'}}>
        <Img src={staticFile('ev/15-admin.png')} style={{position: 'absolute', left: 83, top: 0, width: 1754, height: 1080}} />
        <div style={{position: 'absolute', left: 500, top: 876, width: 430, height: 56, opacity: m}}>
          <div style={{position: 'absolute', inset: -6, border: '5px solid ' + C.amber, borderRadius: 14, boxShadow: '0 0 0 6px ' + C.amber + '33, 0 0 38px ' + C.amber + '88'}} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

const P = (y: number, s = 1.8): CamF[] => [{t: 0, x: 951, y, s}];

export const SCENES: SceneF[] = [
  {id: 'hook', from: 1, to: 1, kind: 'hook', caps: [
    {l: 1, a: 0.0, b: 0.5, text: 'About 400 calls to 911 failed.'},
    {l: 1, a: 0.52, b: 1.0, text: 'Eight 911 centers were not told in time.'},
  ]},
  {id: 'rule', from: 2, to: 2, kind: 'rule', caps: [{l: 2, a: 0, b: 1, text: 'The FCC gives providers 30 minutes to tell each 911 center.'}]},
  {id: 'user', from: 3, to: 3, tag: 'LIVE JIRA SITE · NOC BOARD', wipe: {cx: 960, cy: 540}, shots: [
    {clip: 'rd-a7', a: 6.2, b: 13.4, share: 1, cam: [{t: 0, x: 1200, y: 620, s: 1.3}]},
  ], caps: [
    {l: 3, a: 0, b: 0.55, text: 'Built for the shift lead in a provider\u2019s NOC.'},
    {l: 3, a: 0.57, b: 1, text: 'NOC = network operations center. This is their clock.'},
  ]},
  {id: 'fines', from: 4, to: 5, kind: 'fines', caps: [
    {l: 5, a: 0, b: 1, text: 'Late 911-center notices appear in each of these enforcement cases.'},
  ]},
  {id: 'declare', from: 6, to: 6, tag: 'LIVE JIRA SITE · KAN-2', wipe: {cx: 1100, cy: 330}, shots: [
    {clip: 'rd-a3', a: 13.0, b: 17.0, share: 0.55, cam: P(430, 1.7), marks: [{x: 540, y: 255, w: 822, h: 60, a: 0, b: 0.5, label: 'Pick the failed service area', ly: -66}]},
    {clip: 'rd-a3', a: 19.4, b: 21.8, share: 0.45, cam: P(760, 1.8), marks: [{x: 970, y: 806, w: 395, h: 58, a: 0.05, b: 0.6, label: 'One click starts every clock', lx: -180, ly: -70}]},
  ], caps: [
    {l: 6, a: 0, b: 1, text: 'The shift lead declares the outage on the Jira ticket. The clocks start.'},
  ]},
  {id: 'duties', from: 7, to: 7, tag: 'LIVE JIRA SITE · KAN-2', shots: [
    {clip: 'rd-a3', a: 25.0, b: 27.5, share: 0.35, cam: P(580), marks: [{x: 565, y: 612, w: 765, h: 120, a: 0.2, b: 1, label: 'The clause it quotes', ly: -66}]},
    {clip: 'rd-a4', a: 10.5, b: 12.4, share: 0.65, cam: P(520, 1.6)},
  ], caps: [
    {l: 7, a: 0, b: 0.45, text: 'Every duty: each affected center, the FCC notice, the follow-ups.'},
    {l: 7, a: 0.47, b: 1, text: 'Each with its legal clause and its deadline.'},
  ]},
  {id: 'draft', from: 8, to: 8, tag: 'LIVE JIRA SITE · KAN-2', shots: [
    {clip: 'rd-a4', a: 13.8, b: 19.5, share: 1, cam: [{t: 0, x: 960, y: 515, s: 1.25}], marks: [{x: 396, y: 244, w: 1128, h: 152, a: 0, b: 0.45, label: 'Unknown fields stay MISSING', ly: 150}]},
  ], caps: [
    {l: 8, a: 0, b: 0.5, text: 'For each center it drafts the notice.'},
    {l: 8, a: 0.52, b: 1, text: 'What it cannot know stays MISSING. Never invented.'},
  ]},
  {id: 'log', from: 9, to: 9, tag: 'LIVE JIRA SITE · KAN-2', shots: [
    {clip: 'rd-a4', a: 22.2, b: 24.2, share: 0.4, cam: [{t: 0, x: 960, y: 540, s: 1.2}], marks: [{x: 546, y: 256, w: 828, h: 180, a: 0.05, b: 0.95, label: 'Calls no one. Sends nothing.', ly: 195, color: C.amber}]},
    {clip: 'rd-a4', a: 30.6, b: 33.6, share: 0.6, cam: [{t: 0, x: 951, y: 430, s: 1.8}], marks: [{x: 540, y: 265, w: 824, h: 320, a: 0.2, b: 1, label: 'Logged, before the deadline', ly: -66, color: C.green}]},
  ], caps: [
    {l: 9, a: 0, b: 0.4, text: 'Ringdown calls no one. Sends nothing.'},
    {l: 9, a: 0.42, b: 1, text: 'The shift lead makes the call, then logs it: who, when, how.'},
  ]},
  {id: 'receipt', from: 10, to: 10, tag: 'LIVE JIRA SITE · NOC RECEIPTS', shots: [
    {clip: 'rd-a8', a: 6.0, b: 13.6, share: 1, cam: [{t: 0, x: 1200, y: 520, s: 1.35}], marks: [
      {x: 540, y: 465, w: 1320, h: 100, a: 0.04, b: 0.38, label: 'Each log is a receipt, chained to the one before', ly: -64},
      {x: 540, y: 285, w: 1320, h: 135, a: 0.75, b: 1, label: 'The whole chain verifies', ly: 150, color: C.green},
    ]},
  ], caps: [
    {l: 10, a: 0, b: 0.55, text: 'Every log becomes a tamper-evident receipt, chained to the last.'},
    {l: 10, a: 0.57, b: 1, text: 'The whole chain verifies.'},
  ]},
  {id: 'overdue', from: 11, to: 11, tag: 'LIVE JIRA SITE · KAN-1', wipe: {cx: 960, cy: 800}, shots: [
    {clip: 'rd-a6', a: 2.2, b: 6.0, share: 0.3, cam: P(740, 1.7), marks: [{x: 540, y: 605, w: 822, h: 330, a: 0.15, b: 1, color: C.red}]},
    {clip: 'rd-a6', a: 16.0, b: 19.5, share: 0.36, cam: [{t: 0, x: 951, y: 480, s: 1.6}], marks: [{x: 566, y: 408, w: 750, h: 75, a: 0.15, b: 1, label: '$10,000 per late 911 center', ly: -64}]},
    {clip: 'rd-a6', a: 22.0, b: 25.5, share: 0.34, cam: [{t: 0, x: 1000, y: 640, s: 1.6}], marks: [{x: 600, y: 770, w: 700, h: 80, a: 0.1, b: 0.8, label: 'Ringdown comments on the ticket', ly: -64}]},
  ], caps: [
    {l: 11, a: 0, b: 0.3, text: 'Miss a deadline and the ticket turns red.'},
    {l: 11, a: 0.32, b: 0.64, text: '$10,000 base forfeiture exposure per late center.'},
    {l: 11, a: 0.66, b: 1, text: 'Ringdown comments on the ticket and labels it.'},
  ]},
  {id: 'board', from: 12, to: 12, tag: 'LIVE JIRA SITE · NOC BOARD', shots: [
    {clip: 'rd-a7', a: 1.0, b: 4.4, share: 1, cam: [{t: 0, x: 1200, y: 440, s: 1.3}], marks: [{x: 540, y: 340, w: 1320, h: 135, a: 0.15, b: 1, label: 'Exposure, totalled across live outages', ly: 165}]},
  ], caps: [{l: 12, a: 0, b: 1, text: 'The operations board ranks every live outage by its next deadline.'}]},
  {id: 'rovo', from: 13, to: 13, tag: 'LIVE JIRA SITE · ROVO', wipe: {cx: 1700, cy: 40}, shots: [
    {clip: 'rd-b10', a: 26.0, b: 30.0, share: 0.28, cam: [{t: 0, x: 1590, y: 430, s: 2.0}]},
    {clip: 'rd-b10', a: 43.0, b: 48.0, share: 0.24, cam: [{t: 0, x: 1590, y: 430, s: 2.0}]},
    {clip: 'rd-b10', a: 53.0, b: 62.0, share: 0.48, cam: [{t: 0, x: 1590, y: 380, s: 2.0}], marks: [{x: 1296, y: 180, w: 574, h: 80, a: 0.1, b: 0.6, label: '13 open duties, each with its clause', lx: -300, ly: -64}]},
  ], caps: [
    {l: 13, a: 0, b: 0.5, text: 'Ringdown also lives in Rovo. Ask which 911 notices are due.'},
    {l: 13, a: 0.52, b: 1, text: 'The agent lists each, with its clause.'},
  ]},
  {id: 'graph', from: 14, to: 14, tag: 'LIVE JIRA SITE · TEAMWORK GRAPH', wipe: {cx: 300, cy: 400}, shots: [
    {clip: 'rd-b11', a: 0.3, b: 4.5, share: 0.3, cam: [{t: 0, x: 1250, y: 450, s: 1.35}], marks: [{x: 1386, y: 432, w: 394, h: 44, a: 0.2, b: 1, label: 'Directory objects in Teamwork Graph', lx: -380, ly: 56}]},
    {clip: 'rd-b11', a: 44.0, b: 48.5, share: 0.25, cam: [{t: 0, x: 1590, y: 330, s: 1.9}]},
    {clip: 'rd-b12', a: 1.5, b: 6.5, share: 0.45, cam: [{t: 0, x: 1590, y: 500, s: 1.5}]},
  ], caps: [
    {l: 14, a: 0, b: 0.4, text: 'Teamwork Graph connects the 911 center directory.'},
    {l: 14, a: 0.42, b: 0.7, text: 'Ask which centers a phone switch serves.'},
    {l: 14, a: 0.72, b: 1, text: 'Rovo answers from those objects, with a contact for each.'},
  ]},
  {id: 'mcp', from: 15, to: 15, tag: 'LIVE JIRA SITE · MCP', shots: [
    {clip: 'rd-c1', a: 0.3, b: 3.9, share: 0.22, cam: [{t: 0, x: 760, y: 400, s: 1.35}], marks: [{x: 735, y: 165, w: 520, h: 75, a: 0.2, b: 1, label: 'An MCP client asks for access to Ringdown', ly: 100}]},
    {share: 0.2, node: AdminStill},
    {share: 0.58, node: McpTerm},
  ], term: {a: 0, b: 0.4, word: 'MCP', mean: 'the open standard for agents to call tools'}, caps: [
    {l: 15, a: 0, b: 0.4, text: 'Any agent that speaks MCP can call Ringdown too.'},
    {l: 15, a: 0.42, b: 1, text: 'list-due-obligations returns every open duty, with the exposure.'},
  ]},
  {id: 'gate', from: 16, to: 16, tag: 'LIVE JIRA SITE · TEAMWORK GRAPH', wipe: {cx: 960, cy: 540}, shots: [
    {clip: 'rd-b13', a: 0.8, b: 4.6, share: 0.38, cam: [{t: 0, x: 900, y: 700, s: 1.3}], marks: [{x: 600, y: 810, w: 590, h: 130, a: 0.25, b: 1, label: 'The linked team: its members only', ly: -66}]},
    {clip: 'rd-b15', a: 9.0, b: 15.6, share: 0.62, cam: [{t: 0, x: 960, y: 430, s: 1.6}], marks: [{x: 546, y: 222, w: 828, h: 150, a: 0.15, b: 1, color: C.red}]},
  ], caps: [
    {l: 16, a: 0, b: 0.5, text: 'Only members of the team linked to the Jira project can log a notice.'},
    {l: 16, a: 0.52, b: 1, text: 'Anyone else is refused.'},
  ]},
  {id: 'end', from: 17, to: 17, kind: 'end', caps: []},
];

const Footage: React.FC<{scene: SceneF; D: number; t0: number}> = ({scene, D, t0}) => {
  const shots = scene.shots ?? [];
  const tot = shots.reduce((n, s) => n + s.share, 0);
  let at = 0;
  const caps: CapDef[] = scene.caps.map((c) => ({a: ls(c.l) + c.a * (le(c.l) - ls(c.l)) - t0, b: ls(c.l) + c.b * (le(c.l) - ls(c.l)) - t0 + 0.12, text: c.text, top: c.top}));
  return (
    <WipeIn cx={scene.wipe?.cx} cy={scene.wipe?.cy}>
      <AbsoluteFill style={{background: '#fff'}}>
        {shots.map((s, i) => {
          const dur = (D * s.share) / tot;
          const from = at;
          at += dur;
          const Node = s.node;
          return (
            <Sequence key={i} from={sec(from)} durationInFrames={sec(dur) + (i === shots.length - 1 ? 0 : 0)} layout="none">
              {Node ? <Node d={dur} /> : (
                <Shot src={s.clip!} a={s.a!} b={s.b!} rate={Math.max(1, (s.b! - s.a!) / dur)} dur={sec(dur)} cam={(s.cam ?? P(540, 1)).map((c) => ({...c, t: c.t * dur}))}>
                  {(s.marks ?? []).map((m, j) => <Mark key={j} {...m} a={m.a * dur} b={m.b * dur} />)}
                </Shot>
              )}
            </Sequence>
          );
        })}
        <Furniture tag={scene.tag ?? ''} />
        {scene.term ? <Term {...scene.term} a={scene.term.a * D} b={scene.term.b * D} /> : null}
        <Cap items={caps} />
      </AbsoluteFill>
    </WipeIn>
  );
};

const EndCard: React.FC<{d: number}> = ({d}) => {
  const f = useCurrentFrame();
  const k = (s: number) => out(Math.min(1, Math.max(0, (f - sec(s)) / 18)));
  const Chip: React.FC<{t: string}> = ({t}) => <div style={{fontFamily: FONT, fontWeight: 600, fontSize: 30, color: '#fff', background: C.ink2, border: '2px solid #2A3560', borderRadius: 999, padding: '10px 26px'}}>{t}</div>;
  return (
    <AbsoluteFill style={{background: C.ink, backgroundImage: 'radial-gradient(circle at 50% 40%, ' + C.ink2 + ' 0%, ' + C.ink + ' 70%)', alignItems: 'center', justifyContent: 'center'}}>
      {[0, 1, 2, 3].map((i) => {
        const p = ((f / 70 + i / 4) % 1);
        const r = 100 + p * 800;
        return <div key={i} style={{position: 'absolute', left: 960 - r, top: 380 - r, width: 2 * r, height: 2 * r, borderRadius: '50%', border: '3px solid ' + C.amber, opacity: (1 - p) * 0.3}} />;
      })}
      <div style={{position: 'absolute', top: 130, left: 0, right: 0, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 30, transform: 'translateY(' + (1 - k(0)) * 30 + 'px)', opacity: k(0)}}>
        <Logo size={150} />
        <div style={{fontFamily: FONT, fontWeight: 800, fontSize: 168, color: '#fff', letterSpacing: -2}}>Ringdown</div>
      </div>
      <div style={{position: 'absolute', top: 400, left: 0, right: 0, textAlign: 'center', fontFamily: FONT, fontWeight: 700, fontSize: 56, lineHeight: 1.28, color: '#fff', opacity: k(0.5), transform: 'translateY(' + (1 - k(0.5)) * 20 + 'px)'}}>
        Thirty minutes to tell 911.<br />Ringdown starts the clock when you find the outage.
      </div>
      <div style={{position: 'absolute', top: 640, left: 0, right: 0, textAlign: 'center', fontFamily: FONT, fontWeight: 700, fontSize: 38, color: C.amber, opacity: k(1.2)}}>Apps for Specialized Industries · telecom and public safety</div>
      <div style={{position: 'absolute', top: 715, left: 0, right: 0, textAlign: 'center', fontFamily: FONT, fontWeight: 800, fontSize: 46, color: '#fff', opacity: k(1.7)}}>Runs on Atlassian Forge</div>
      <div style={{position: 'absolute', top: 800, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 16, flexWrap: 'wrap', padding: '0 120px', opacity: k(2.1)}}>
        {['Jira issue panel', 'NOC global page', 'Rovo agent', 'Teamwork Graph', 'MCP', 'Scheduled trigger'].map((t) => <Chip key={t} t={t} />)}
      </div>
      <div style={{position: 'absolute', top: 930, left: 0, right: 0, textAlign: 'center', fontFamily: MONO, fontSize: 30, color: C.mute, opacity: k(2.5)}}>github.com/kamalbuilds/ringdown</div>
    </AbsoluteFill>
  );
};

export const TOTAL = sEnd(SCENES[SCENES.length - 1]);

export const Film: React.FC = () => (
  <AbsoluteFill style={{background: C.ink, fontFamily: FONT}}>
    {SCENES.map((s) => {
      const t0 = sStart(s);
      const D = sEnd(s) - t0;
      const caps: CapDef[] = s.caps.map((c) => ({a: ls(c.l) + c.a * (le(c.l) - ls(c.l)) - t0, b: ls(c.l) + c.b * (le(c.l) - ls(c.l)) - t0 + 0.12, text: c.text, top: c.top}));
      return (
        <Sequence key={s.id} from={sec(t0)} durationInFrames={sec(D) + OVER} layout="none">
          {s.kind === 'hook' ? <><Hook d={D} /><Cap items={caps} /></>
            : s.kind === 'rule' ? <><RuleScene d={D} /><Cap items={caps} /></>
            : s.kind === 'fines' ? <><FinesScene d={D} d4={le(4) - ls(4)} /><Cap items={caps} /></>
            : s.kind === 'end' ? <WipeIn cx={960} cy={400}><EndCard d={D} /></WipeIn>
            : <Footage scene={s} D={D} t0={t0} />}
        </Sequence>
      );
    })}
  </AbsoluteFill>
);
