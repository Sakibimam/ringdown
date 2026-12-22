import React from 'react';
import {AbsoluteFill, Sequence, interpolate, useCurrentFrame} from 'remotion';
import {Stakes} from './Stakes';
import {Cam, Cap, CapDef, C, FONT, MONO, Furniture, Logo, Mark, Shot, Term, W, H, WipeIn, clamp, out, sec} from './ui';

type MarkDef = {x: number; y: number; w: number; h: number; a: number; b: number; label?: string; lx?: number; ly?: number; color?: string};
export type ShotDef = {clip: string; a: number; b: number; rate: number; cam: Cam[]; marks?: MarkDef[]; hold?: number};
const shotSec = (s: ShotDef) => (s.b - s.a) / s.rate + (s.hold ?? 0);

type SceneDef = {id: string; shots: ShotDef[]; caps: CapDef[]; tag: string; wipe?: {cx: number; cy: number}; term?: {a: number; b: number; word: string; mean: string}};
const sceneSec = (s: SceneDef) => s.shots.reduce((n, x) => n + shotSec(x), 0);

const Footage: React.FC<{scene: SceneDef}> = ({scene}) => {
  let at = 0;
  return (
    <WipeIn cx={scene.wipe?.cx} cy={scene.wipe?.cy}>
      <AbsoluteFill style={{background: '#fff'}}>
        {scene.shots.map((s, i) => {
          const from = at;
          at += shotSec(s);
          return (
            <Sequence key={i} from={sec(from)} durationInFrames={sec(shotSec(s))} layout="none">
              <Shot src={s.clip} a={s.a} b={s.b} rate={s.rate} dur={sec(shotSec(s))} cam={s.cam}>
                {(s.marks ?? []).map((m, j) => <Mark key={j} {...m} />)}
              </Shot>
            </Sequence>
          );
        })}
        <Furniture tag={scene.tag} />
        {scene.term ? <Term {...scene.term} /> : null}
        <Cap items={scene.caps} />
      </AbsoluteFill>
    </WipeIn>
  );
};

const G = C.green;
const full: Cam = {t: 0, x: W / 2, y: H / 2, s: 1};

export const SCENES: SceneDef[] = [
  {
    id: 'declare', tag: 'LIVE JIRA SITE: INC-3', wipe: {cx: 960, cy: 540},
    shots: [
      {clip: 's1-declare', a: 1.0, b: 6.0, rate: 1.7, cam: [{t: 0, x: 640, y: 380, s: 1}, {t: 1.0, x: 560, y: 430, s: 1.35}], marks: [{x: 52, y: 420, w: 1120, h: 56, a: 1.2, b: 2.9, label: 'Pick the failed service area', ly: -66}]},
      {clip: 's1-declare', a: 6.0, b: 15.0, rate: 2.5, cam: [{t: 0, x: 600, y: 470, s: 1.3}, {t: 3.6, x: 600, y: 540, s: 1.3}], marks: [{x: 52, y: 548, w: 1120, h: 56, a: 0.1, b: 1.6, label: 'Began 60 minutes ago', ly: -66}, {x: 52, y: 668, w: 1120, h: 56, a: 1.7, b: 3.5, label: 'Found now: the clock starts here', ly: -66}]},
      {clip: 's1-declare', a: 15.0, b: 26.0, rate: 2.5, cam: [{t: 0, x: 600, y: 520, s: 1.25}]},
      {clip: 's1-declare', a: 26.0, b: 29.8, rate: 1, cam: [{t: 0, x: 900, y: 560, s: 1}]},
    ],
    caps: [
      {a: 0.3, b: 5.0, text: 'The duty lead\u2019s third outage today: Calder Bend softswitch A is down.'},
      {a: 5.3, b: 9.6, text: 'The duty lead declares it on the ticket.'},
      {a: 9.9, b: 14.2, text: 'Ringdown starts the clock at discovery.'},
    ],
  },
  {
    id: 'clock', tag: 'LIVE JIRA SITE: INC-3',
    shots: [
      {clip: 's2-clocks', a: 0.2, b: 4.8, rate: 1, cam: [{t: 0, x: 960, y: 540, s: 1}, {t: 1.0, x: 615, y: 340, s: 1.4}], marks: [{x: 55, y: 248, w: 1120, h: 182, a: 0.9, b: 4.3, label: '30 min left. Due 08:10.', ly: -66}]},
      {clip: 's2-clocks', a: 6.5, b: 15.4, rate: 1.3, cam: [{t: 0, x: 615, y: 540, s: 1.4}], marks: [{x: 55, y: 455, w: 1120, h: 233, a: 0.4, b: 6.4, label: 'Reportable at 08:14', ly: -66}]},
      {clip: 's2-clocks', a: 15.5, b: 25.6, rate: 1.4, cam: [{t: 0, x: 615, y: 540, s: 1.0}], hold: 0.8},
    ],
    term: {a: 5.4, b: 11.4, word: 'User-minutes', mean: 'customers cut off × minutes'},
    caps: [
      {a: 0.3, b: 4.6, text: '30 minutes for each of three centres. Due 08:10.'},
      {a: 11.8, b: 18.4, text: 'Every card quotes the FCC rule it comes from.'},
    ],
  },
  {
    id: 'notice', tag: 'LIVE JIRA SITE: INC-3',
    shots: [
      {clip: 's3-notice', a: 3.2, b: 12.0, rate: 1.3, cam: [{t: 0, x: 960, y: 540, s: 1}, {t: 1.4, x: 960, y: 330, s: 1.35}], marks: [{x: 396, y: 247, w: 1128, h: 148, a: 1.6, b: 6.4, label: 'Ringdown never invents a field', ly: -66}]},
      {clip: 's3-notice', a: 14.5, b: 31.5, rate: 3.2, cam: [{t: 0, x: 640, y: 540, s: 1.15}]},
      {clip: 's3b-log', a: 4.6, b: 13.0, rate: 1.3, cam: [{t: 0, x: 960, y: 540, s: 1}, {t: 1.2, x: 960, y: 330, s: 1.35}], marks: [{x: 396, y: 247, w: 1128, h: 76, a: 1.8, b: 6.2, label: 'Every field filled from the record', ly: -66, color: G}]},
      {clip: 's3c-log', a: 1.1, b: 19.4, rate: 2.4, cam: [{t: 0, x: 960, y: 540, s: 1}], marks: [{x: 55, y: 220, w: 1120, h: 258, a: 5.2, b: 7.6, label: 'LOGGED 07:49, before the deadline', ly: -66, color: G}]},
      {clip: 's4-receipt', a: 8.5, b: 17.3, rate: 1.5, cam: [{t: 0, x: 615, y: 360, s: 1.3}], marks: [{x: 55, y: 246, w: 1120, h: 126, a: 0.5, b: 3.6, label: 'Receipt #30, chained to #29 and #28', ly: -70}]},
    ],
    caps: [
      {a: 0.3, b: 6.9, text: 'Ringdown drafts the notice. Gaps print as MISSING.', top: true},
      {a: 7.2, b: 12.4, text: 'The lead fills the gaps from what is known.'},
      {a: 12.6, b: 18.4, text: 'Every field is filled, from the record.', top: true},
      {a: 18.7, b: 23.2, text: 'The lead phones the centre, then logs it: who, when, how.'},
      {a: 23.5, b: 31.9, text: 'The card turns green. The log becomes a chained receipt.'},
    ],
  },
  {
    id: 'trigger', tag: 'LIVE JIRA SITE: INC-3', wipe: {cx: 960, cy: 700},
    shots: [
      {clip: 's7-trigger', a: 1.0, b: 9.85, rate: 0.9, hold: 4.4, cam: [{t: 0, x: 960, y: 540, s: 1}, {t: 4.5, x: 700, y: 780, s: 1.3}, {t: 9.5, x: 1100, y: 640, s: 1.2}], marks: [
        {x: 75, y: 722, w: 1100, h: 222, a: 5.2, b: 9.5, label: 'Ringdown posts on the ticket itself', ly: -70},
        {x: 1506, y: 476, w: 138, h: 32, a: 9.6, b: 14.0, label: 'Label: ringdown-due', lx: -480, ly: -6},
      ]},
    ],
    caps: [
      {a: 0.3, b: 6.5, text: 'Two centres still wait. Ten minutes out, Ringdown posts on the ticket.'},
      {a: 7.0, b: 13.6, text: 'It labels the ticket ringdown-due, too.'},
    ],
  },
  {
    id: 'rovo', tag: 'LIVE JIRA SITE: INC-3', wipe: {cx: 1600, cy: 42},
    shots: [
      {clip: 's6-rovo', a: 2.6, b: 5.0, rate: 1, cam: [{t: 0, x: 1500, y: 360, s: 1.0}, {t: 0.8, x: 1560, y: 330, s: 1.5}]},
      {clip: 's6-rovo', a: 5.2, b: 10.2, rate: 1.6, cam: [{t: 0, x: 1560, y: 760, s: 1.45}]},
      {clip: 's6-rovo', a: 10.2, b: 17.8, rate: 1.5, cam: [{t: 0, x: 1560, y: 760, s: 1.45}]},
      {clip: 's6-rovo', a: 17.8, b: 24.6, rate: 1, cam: [{t: 0, x: 1480, y: 232, s: 2.2}], marks: [{x: 1305, y: 192, w: 575, h: 285, a: 1.2, b: 6.5}]},
    ],
    caps: [
      {a: 0.3, b: 5.3, text: 'Or just ask. Rovo, with the Ringdown agent.'},
      {a: 5.6, b: 10.8, text: 'Is this outage reportable, and what is due when?'},
      {a: 11.0, b: 17.0, text: 'The agent reads the live duties, then answers.', top: true},
    ],
  },
  {
    id: 'close', tag: 'LIVE JIRA SITE: INC-1, INC-2, INC-3', wipe: {cx: 960, cy: 1000},
    shots: [
      {clip: 's5b-board', a: 0.3, b: 5.9, rate: 1, hold: 3.2, cam: [{t: 0, x: 960, y: 540, s: 1}], marks: [
        {x: 60, y: 267, w: 1342, h: 534, a: 5.4, b: 8.6, label: 'INC-2 and INC-1, from earlier: already late', lx: 480, ly: 70, color: C.red},
        {x: 60, y: 826, w: 1342, h: 254, a: 6.2, b: 8.6, label: 'INC-3: next deadline in 2 min', lx: 480, ly: 52},
      ]},
      {clip: 's8-verify', a: 1.0, b: 13.3, rate: 1.5, cam: [{t: 0, x: 615, y: 540, s: 1.1}], marks: [{x: 54, y: 425, w: 1122, h: 138, a: 5.6, b: 8.2, label: 'One click: every receipt checks out', ly: -70, color: G}]},
    ],
    caps: [
      {a: 0.3, b: 8.4, text: 'Every live outage ranks by its next deadline. Late ones go red.', top: true},
      {a: 8.9, b: 16.8, text: 'One click verifies the whole receipt chain.', top: true},
    ],
  },
];

const OVER = 16;
const END = 5.0;

const EndCard: React.FC = () => {
  const f = useCurrentFrame();
  const k = (d: number) => out(Math.min(1, Math.max(0, (f - d) / 18)));
  return (
    <AbsoluteFill style={{background: C.ink, backgroundImage: 'radial-gradient(circle at 50% 40%, ' + C.ink2 + ' 0%, ' + C.ink + ' 70%)', alignItems: 'center', justifyContent: 'center'}}>
      {[0, 1, 2, 3].map((i) => {
        const p = ((f / 70 + i / 4) % 1);
        const r = 100 + p * 800;
        return <div key={i} style={{position: 'absolute', left: 960 - r, top: 400 - r, width: 2 * r, height: 2 * r, borderRadius: '50%', border: '3px solid ' + C.amber, opacity: (1 - p) * 0.3}} />;
      })}
      <div style={{display: 'flex', alignItems: 'center', gap: 30, transform: 'translateY(' + (1 - k(0)) * 30 + 'px)', opacity: k(0), marginTop: -120}}>
        <Logo size={150} />
        <div style={{fontFamily: FONT, fontWeight: 800, fontSize: 168, color: '#fff', letterSpacing: -2}}>Ringdown</div>
      </div>
      <div style={{position: 'absolute', top: 625, left: 0, right: 0, textAlign: 'center', fontFamily: FONT, fontWeight: 700, fontSize: 52, lineHeight: 1.3, color: '#fff', opacity: k(14), transform: 'translateY(' + (1 - k(14)) * 20 + 'px)'}}>
        Starts the 30-minute clock when you find the outage,<br />and keeps proof of every notice.
      </div>
      <div style={{position: 'absolute', top: 830, left: 0, right: 0, textAlign: 'center', fontFamily: MONO, fontSize: 28, color: C.mute, opacity: k(30)}}>
        Atlassian Forge app for Jira · Rovo agent · Teamwork Graph · MCP
      </div>
      <div style={{position: 'absolute', top: 890, left: 0, right: 0, textAlign: 'center', fontFamily: MONO, fontSize: 28, color: C.amber, opacity: k(36)}}>github.com/kamalbuilds/ringdown</div>
    </AbsoluteFill>
  );
};
export const SCENE_START = 19.0;
const sceneEnds = (): number[] => {
  const out: number[] = [];
  let t = SCENE_START;
  for (const s of SCENES) { t += sceneSec(s); out.push(t); }
  return out;
};

export const TOTAL = sceneEnds().at(-1)! + END;

export const Film: React.FC = () => {
  let t = SCENE_START;
  return (
    <AbsoluteFill style={{background: C.ink, fontFamily: FONT}}>
      <Sequence from={0} durationInFrames={sec(SCENE_START) + OVER} layout="none"><Stakes /></Sequence>
      {SCENES.map((s, i) => {
        const from = t;
        t += sceneSec(s);
        return (
          <Sequence key={s.id} from={sec(from)} durationInFrames={sec(sceneSec(s)) + OVER} layout="none">
            <Footage scene={s} />
          </Sequence>
        );
      })}
      <Sequence from={sec(sceneEnds().at(-1)!)} durationInFrames={sec(END)} layout="none"><WipeIn cx={960} cy={400}><EndCard /></WipeIn></Sequence>
    </AbsoluteFill>
  );
};
