import React from 'react';
import {AbsoluteFill, Img, Sequence, interpolate, staticFile, useCurrentFrame} from 'remotion';
import fcc from './fcc.json';
import {C, FONT, MONO, clamp, inOut, out, sec, Term} from './ui';

const fmt = (n: number) => '$' + Math.round(n).toLocaleString('en-US');
const BG = {background: C.ink, backgroundImage: 'radial-gradient(circle at 20% 15%, ' + C.ink2 + ' 0%, ' + C.ink + ' 60%)'};

/** Concentric rings that keep ringing behind the whole scene. */
const Rings: React.FC<{cx: number; cy: number; color: string; n?: number}> = ({cx, cy, color, n = 4}) => {
  const f = useCurrentFrame();
  return (
    <>
      {Array.from({length: n}).map((_, i) => {
        const p = ((f / 60 + i / n) % 1);
        const r = 80 + p * 900;
        return <div key={i} style={{position: 'absolute', left: cx - r, top: cy - r, width: 2 * r, height: 2 * r, borderRadius: '50%', border: '3px solid ' + color, opacity: (1 - p) * 0.28}} />;
      })}
    </>
  );
};

const Handset: React.FC<{rot: number}> = ({rot}) => (
  <svg width={420} height={300} viewBox="0 0 420 300" style={{transform: 'rotate(' + rot + 'deg)'}}>
    <path d="M40 110 Q210 -10 380 110 L350 165 Q210 85 70 165 Z" fill="#E9ECF5" />
    <rect x="22" y="112" width="96" height="92" rx="34" transform="rotate(-28 70 158)" fill="#F4F1EA" />
    <rect x="302" y="112" width="96" height="92" rx="34" transform="rotate(28 350 158)" fill="#F4F1EA" />
    <path d="M70 165 Q210 85 350 165" stroke="#0B1020" strokeOpacity="0.15" strokeWidth="6" fill="none" />
  </svg>
);

const RingingHandset: React.FC<{x: number; y: number; stop?: number}> = ({x, y, stop = 1e9}) => {
  const f = useCurrentFrame();
  const shake = Math.sin(f * 1.9) * 7 * (f < stop ? 1 : 0);
  return (
    <>
      <Rings cx={x + 200} cy={y + 110} color={C.amber} />
      <div style={{position: 'absolute', left: x, top: y, opacity: out(Math.min(1, f / 14))}}><Handset rot={shake} /></div>
      {[0, 1, 2].map((i) => {
        const q = ((f / 24 + i / 3) % 1);
        return <div key={i} style={{position: 'absolute', left: x + 120 - q * 90, top: y - 30 - q * 110, width: 160 + q * 180, height: 160 + q * 180, borderRadius: '50%', border: '6px solid ' + C.amber, borderBottomColor: 'transparent', borderLeftColor: 'transparent', borderRightColor: 'transparent', opacity: (1 - q) * 0.9}} />;
      })}
    </>
  );
};

/** Opening: the AT&T outage in two numbers, over the FCC order itself. d = scene seconds. */
export const Hook: React.FC<{d: number}> = ({d}) => {
  const f = useCurrentFrame();
  const t = f / 30;
  const calls = Math.round(interpolate(t, [0.2, d * 0.42], [0, 400], {...clamp, easing: out}));
  const k8 = out(Math.min(1, Math.max(0, (t - d * 0.52) / 0.5)));
  const size = (fcc as any).att_size as number[];
  const box = (fcc as any).att[1] as {x: number; y: number; w: number; h: number};
  const CW = 1300;
  const sc = CW / size[0];
  const hl = out(Math.min(1, Math.max(0, (t - d * 0.6) / 0.6)));
  return (
    <AbsoluteFill style={BG}>
      <RingingHandset x={120} y={130} stop={sec(d * 0.5)} />
      <div style={{position: 'absolute', left: 650, top: 70, width: 560}}>
        <div style={{fontFamily: MONO, fontWeight: 700, fontSize: 210, lineHeight: 1, color: C.amber, letterSpacing: -6}}>{calls}</div>
        <div style={{fontFamily: FONT, fontWeight: 700, fontSize: 44, color: '#fff', marginTop: 4}}>calls to 911 failed</div>
      </div>
      <div style={{position: 'absolute', left: 1280, top: 70, width: 560, opacity: k8, transform: 'translateY(' + (1 - k8) * 24 + 'px)'}}>
        <div style={{fontFamily: MONO, fontWeight: 700, fontSize: 210, lineHeight: 1, color: C.red, letterSpacing: -6}}>8</div>
        <div style={{fontFamily: FONT, fontWeight: 700, fontSize: 44, color: '#fff', marginTop: 4}}>911 centers never told</div>
      </div>
      <div style={{position: 'absolute', left: 310, top: 500, fontFamily: MONO, fontSize: 26, color: C.mute}}>AT&amp;T, outage of 22 Aug 2023 · FCC order DA 24-842 · paragraph 1</div>
      <div style={{position: 'absolute', left: 310, top: 548, width: CW, height: size[1] * sc, background: '#fff', borderRadius: 6, boxShadow: '0 30px 80px rgba(0,0,0,0.55)', opacity: out(Math.min(1, f / 14))}}>
        <Img src={staticFile('fcc/att.png')} style={{width: '100%', height: '100%', borderRadius: 6}} />
        <div style={{position: 'absolute', left: box.x * sc - 4, top: (box.y + 48) * sc - 3, width: (box.w * sc + 8) * hl, height: box.h * sc + 6, background: 'rgba(255,176,32,0.55)', mixBlendMode: 'multiply', borderRadius: 4}} />
      </div>
    </AbsoluteFill>
  );
};

/** The 30 minute rule as a draining dial. d = scene seconds. */
export const RuleScene: React.FC<{d: number}> = ({d}) => {
  const f = useCurrentFrame();
  const t = f / 30;
  const p = Math.min(1, t / (d * 0.85));
  const remain = Math.round(1800 * (1 - p));
  const mm = String(Math.floor(remain / 60)).padStart(2, '0');
  const ss = String(remain % 60).padStart(2, '0');
  const shake = Math.sin(f * 1.9) * 7 * (1 - Math.min(1, Math.max(0, (t - d * 0.85) / 0.6)));
  const col = p > 0.8 ? C.red : C.amber;
  const R = 250;
  const circ = 2 * Math.PI * R;
  const enter = out(Math.min(1, f / 16));
  return (
    <AbsoluteFill style={BG}>
      <RingingHandset x={200} y={560} stop={sec(d * 0.85)} />
      <div style={{position: 'absolute', left: 150, top: 150, width: 800, opacity: enter, transform: 'translateY(' + (1 - enter) * 24 + 'px)'}}>
        <div style={{fontFamily: MONO, fontSize: 34, color: C.amber, fontWeight: 700}}>47 CFR 4.9(h)(4)</div>
        <div style={{fontFamily: FONT, fontWeight: 700, fontSize: 56, lineHeight: 1.18, color: '#fff', marginTop: 14}}>Tell each affected 911 center within 30 minutes of discovering the outage.</div>
      </div>
      <div style={{position: 'absolute', left: 1020, top: 170, width: 640, height: 640}}>
        <svg width={640} height={640} viewBox="-320 -320 640 640" style={{transform: 'rotate(-90deg)'}}>
          <circle r={R} stroke="#ffffff22" strokeWidth={26} fill="none" />
          <circle r={R} stroke={col} strokeWidth={26} fill="none" strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * p} />
        </svg>
        <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', transform: 'translateX(' + shake * 0 + 'px)'}}>
          <div style={{fontFamily: MONO, fontSize: 150, fontWeight: 700, color: '#fff', letterSpacing: -4}}>{mm}:{ss}</div>
          <div style={{fontFamily: FONT, fontSize: 34, color: C.mute, marginTop: 6}}>to tell every 911 center</div>
        </div>
        <div style={{position: 'absolute', left: 0, right: 0, top: 690, textAlign: 'center', fontFamily: MONO, fontSize: 24, color: C.mute}}>30 minutes, shown in time-lapse</div>
      </div>
      <Term a={d * 0.3} b={d} word="PSAP" mean="Public Safety Answering Point, a 911 center" />
    </AbsoluteFill>
  );
};

type Fine = {key: 'att' | 'charter' | 'lumen'; name: string; nameFs: number; amount: number; order: string; fact: string};
const FINES: Fine[] = [
  {key: 'att', name: 'AT&T', nameFs: 96, amount: 950000, order: 'FCC order DA 24-842 · 26 Aug 2024 · the order itself', fact: 'Failed to deliver 911 calls, and to notify 911 centers in time.'},
  {key: 'charter', name: 'Charter', nameFs: 96, amount: 15000000, order: 'FCC order DA 24-708 · 29 Jul 2024 · the order itself', fact: 'Failed to notify more than 1,000 911 centers in time.'},
  {key: 'lumen', name: 'CenturyLink (now Lumen)', nameFs: 64, amount: 3800000, order: 'FCC order DA 21-1543 · 2021 settlement · the order itself', fact: 'Failed to deliver 911 calls, and to notify 911 centers in time.'},
];

const FineCard: React.FC<{fine: Fine; dur: number}> = ({fine, dur}) => {
  const f = useCurrentFrame();
  const size = (fcc as any)[fine.key + '_size'] as number[];
  const boxes = (fcc as any)[fine.key] as {x: number; y: number; w: number; h: number}[];
  const CW = 1500;
  const sc = CW / size[0];
  const enter = out(Math.min(1, f / 10));
  const exit = interpolate(f, [dur - 6, dur], [1, 0], clamp);
  const count = interpolate(f, [sec(0.25), sec(1.0)], [0, fine.amount], {...clamp, easing: out});
  return (
    <AbsoluteFill style={{opacity: exit}}>
      <div style={{position: 'absolute', left: 210, top: 130, fontFamily: MONO, fontSize: 26, color: C.mute, opacity: enter}}>{fine.order}</div>
      <div style={{position: 'absolute', left: 210, top: 176, width: CW, height: size[1] * sc, transform: 'translateY(' + (1 - enter) * -60 + 'px)', boxShadow: '0 30px 80px rgba(0,0,0,0.55)', background: '#fff', borderRadius: 6, opacity: enter}}>
        <Img src={staticFile('fcc/' + fine.key + '.png')} style={{width: '100%', height: '100%', borderRadius: 6}} />
        {boxes.map((b, i) => {
          const k = out(Math.min(1, Math.max(0, (f - sec(0.2 + i * 0.25)) / 10)));
          return <div key={i} style={{position: 'absolute', left: b.x * sc - 4, top: (b.y + 48) * sc - 3, width: (b.w * sc + 8) * k, height: b.h * sc + 6, background: 'rgba(255,176,32,0.55)', mixBlendMode: 'multiply', borderRadius: 4}} />;
        })}
      </div>
      <div style={{position: 'absolute', left: 210, top: 176 + size[1] * sc + 36, display: 'flex', alignItems: 'baseline', gap: 40, opacity: enter}}>
        <div style={{fontFamily: FONT, fontWeight: 800, fontSize: fine.nameFs, color: '#fff'}}>{fine.name}</div>
        <div style={{fontFamily: MONO, fontWeight: 700, fontSize: 100, color: C.amber, letterSpacing: -2}}>{fmt(count)}</div>
      </div>
      <div style={{position: 'absolute', left: 210, top: 176 + size[1] * sc + 160, fontFamily: FONT, fontSize: 36, color: '#E7EBF5', opacity: enter}}>{fine.fact}</div>
    </AbsoluteFill>
  );
};

/** Three FCC orders, penalty line marked on the real page, with a running total. d4 = seconds of the fines line, d = scene seconds. */
export const FinesScene: React.FC<{d: number; d4: number}> = ({d, d4}) => {
  const f = useCurrentFrame();
  const starts = [0, d4 * 0.38, d4 * 0.57];
  const idx = starts.reduce((n, s, i) => (f >= sec(s) ? i : n), 0);
  const sums = [950000, 15950000, 19750000];
  const prev = idx === 0 ? 0 : sums[idx - 1];
  const tally = interpolate(f - sec(starts[idx]), [sec(0.4), sec(1.1)], [prev, sums[idx]], {...clamp, easing: inOut});
  return (
    <AbsoluteFill style={BG}>
      <Rings cx={1500} cy={520} color={C.red} n={3} />
      {FINES.map((fine, i) => {
        const end = i === 2 ? d : starts[i + 1];
        return <Sequence key={i} from={sec(starts[i])} durationInFrames={sec(end - starts[i])} layout="none"><FineCard fine={fine} dur={sec(end - starts[i])} /></Sequence>;
      })}
      <div style={{position: 'absolute', right: 90, bottom: 250, textAlign: 'right', fontFamily: FONT, color: C.mute, fontSize: 24, letterSpacing: 4, fontWeight: 700}}>PENALTIES ON THE RECORD</div>
      <div style={{position: 'absolute', right: 90, bottom: 170, textAlign: 'right', fontFamily: MONO, fontWeight: 700, fontSize: 64, color: '#fff'}}>{fmt(tally)}</div>
    </AbsoluteFill>
  );
};
