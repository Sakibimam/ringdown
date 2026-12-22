import React from 'react';
import {AbsoluteFill, Img, Sequence, interpolate, staticFile, useCurrentFrame} from 'remotion';
import fcc from './fcc.json';
import {C, FONT, MONO, W, H, clamp, fade, inOut, out, sec, Logo, Cap, Term} from './ui';

const fmt = (n: number) => '$' + Math.round(n).toLocaleString('en-US');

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

/** 0:00 to 0:09. A handset rings while a 30 minute dial runs out. */
const Rule: React.FC = () => {
  const f = useCurrentFrame();
  const t = f / 30;
  const p = Math.min(1, t / 8.4);
  const remain = Math.round(1800 * (1 - p));
  const mm = String(Math.floor(remain / 60)).padStart(2, '0');
  const ss = String(remain % 60).padStart(2, '0');
  const shake = Math.sin(f * 1.9) * 7 * (1 - Math.min(1, Math.max(0, (t - 8) / 1)));
  const col = p > 0.8 ? C.red : C.amber;
  const R = 250;
  const circ = 2 * Math.PI * R;
  return (
    <AbsoluteFill>
      <Rings cx={520} cy={470} color={C.amber} />
      <div style={{position: 'absolute', left: 320, top: 360, opacity: out(Math.min(1, f / 14))}}><Handset rot={shake} /></div>
      {[0, 1, 2].map((i) => {
        const q = ((f / 24 + i / 3) % 1);
        return <div key={i} style={{position: 'absolute', left: 440 - q * 90, top: 330 - q * 110, width: 160 + q * 180, height: 160 + q * 180, borderRadius: '50%', border: '6px solid ' + C.amber, borderBottomColor: 'transparent', borderLeftColor: 'transparent', borderRightColor: 'transparent', opacity: (1 - q) * 0.9, transform: 'rotate(0deg)'}} />;
      })}
      <div style={{position: 'absolute', left: 1020, top: 170, width: 640, height: 640}}>
        <svg width={640} height={640} viewBox="-320 -320 640 640" style={{transform: 'rotate(-90deg)'}}>
          <circle r={R} stroke="#ffffff22" strokeWidth={26} fill="none" />
          <circle r={R} stroke={col} strokeWidth={26} fill="none" strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * p} />
        </svg>
        <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'}}>
          <div style={{fontFamily: MONO, fontSize: 150, fontWeight: 700, color: '#fff', letterSpacing: -4}}>{mm}:{ss}</div>
          <div style={{fontFamily: FONT, fontSize: 34, color: C.mute, marginTop: 6}}>to tell every 911 centre</div>
        </div>
        <div style={{position: 'absolute', left: 0, right: 0, top: 690, textAlign: 'center', fontFamily: MONO, fontSize: 24, color: C.mute}}>30 minutes, shown in time-lapse</div>
      </div>
    </AbsoluteFill>
  );
};

type Fine = {key: 'att' | 'charter' | 'lumen'; name: string; amount: number; order: string; date: string; fact: string};
const FINES: Fine[] = [
  {key: 'att', name: 'AT&T', amount: 950000, order: 'FCC order DA 24-842', date: '26 Aug 2024', fact: 'Failed to deliver 911 calls, and to notify 911 centres in time.'},
  {key: 'charter', name: 'Charter', amount: 15000000, order: 'FCC order DA 24-708', date: '29 Jul 2024', fact: 'Failed to notify more than 1,000 911 centres in time.'},
  {key: 'lumen', name: 'Lumen', amount: 3800000, order: 'FCC order DA 21-1543', date: '17 Dec 2021', fact: 'Failed to deliver 911 calls, and to notify 911 centres in time.'},
];

const FineCard: React.FC<{fine: Fine; dur: number}> = ({fine, dur}) => {
  const f = useCurrentFrame();
  const size = (fcc as any)[fine.key + '_size'] as number[];
  const boxes = (fcc as any)[fine.key] as {x: number; y: number; w: number; h: number}[];
  const CW = 1500;
  const sc = CW / size[0];
  const enter = out(Math.min(1, f / 14));
  const exit = interpolate(f, [dur - 8, dur], [1, 0], clamp);
  const count = interpolate(f, [sec(0.9), sec(2.0)], [0, fine.amount], {...clamp, easing: out});
  return (
    <AbsoluteFill style={{opacity: exit}}>
      <div style={{position: 'absolute', left: 210, top: 150, fontFamily: MONO, fontSize: 26, color: C.mute, opacity: enter}}>{fine.order} · {fine.date} · the order itself</div>
      <div style={{position: 'absolute', left: 210, top: 196, width: CW, height: size[1] * sc, transform: 'translateY(' + (1 - enter) * -60 + 'px)', boxShadow: '0 30px 80px rgba(0,0,0,0.55)', background: '#fff', borderRadius: 6, opacity: enter}}>
        <Img src={staticFile('fcc/' + fine.key + '.png')} style={{width: '100%', height: '100%', borderRadius: 6}} />
        {boxes.map((b, i) => {
          const k = out(Math.min(1, Math.max(0, (f - sec(0.5 + i * 0.35)) / 14)));
          return <div key={i} style={{position: 'absolute', left: b.x * sc - 4, top: (b.y + 48) * sc - 3, width: (b.w * sc + 8) * k, height: b.h * sc + 6, background: 'rgba(255,176,32,0.55)', mixBlendMode: 'multiply', borderRadius: 4}} />;
        })}
      </div>
      <div style={{position: 'absolute', left: 210, top: 196 + size[1] * sc + 40, display: 'flex', alignItems: 'baseline', gap: 40, opacity: enter}}>
        <div style={{fontFamily: FONT, fontWeight: 800, fontSize: 96, color: '#fff'}}>{fine.name}</div>
        <div style={{fontFamily: MONO, fontWeight: 700, fontSize: 100, color: C.amber, letterSpacing: -2}}>{fmt(count)}</div>
      </div>
      <div style={{position: 'absolute', left: 210, top: 196 + size[1] * sc + 170, fontFamily: FONT, fontSize: 38, color: '#E7EBF5', opacity: enter}}>{fine.fact}</div>
    </AbsoluteFill>
  );
};

/** 0:09 to 0:19. Three FCC orders, with the penalty line marked on the real page. */
const Fines: React.FC = () => {
  const f = useCurrentFrame();
  const per = sec(3.0);
  const idx = Math.min(2, Math.floor(f / per));
  const sums = [950000, 15950000, 19750000];
  const prev = idx === 0 ? 0 : sums[idx - 1];
  const tally = interpolate(f - idx * per, [sec(1.0), sec(2.1)], [prev, sums[idx]], {...clamp, easing: inOut});
  return (
    <AbsoluteFill>
      <Rings cx={1500} cy={520} color={C.red} n={3} />
      {FINES.map((fine, i) => (
        <Sequence key={i} from={i * per} durationInFrames={i === 2 ? sec(5.2) : per} layout="none"><FineCard fine={fine} dur={i === 2 ? sec(5.2) : per} /></Sequence>
      ))}
      <div style={{position: 'absolute', right: 90, bottom: 180, textAlign: 'right', fontFamily: FONT, color: C.mute, fontSize: 24, letterSpacing: 4, fontWeight: 700}}>PENALTIES ON THE RECORD</div>
      <div style={{position: 'absolute', right: 90, bottom: 110, textAlign: 'right', fontFamily: MONO, fontWeight: 700, fontSize: 64, color: '#fff'}}>{fmt(tally)}</div>
    </AbsoluteFill>
  );
};

const FadeIn: React.FC<{children: React.ReactNode}> = ({children}) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{opacity: interpolate(f, [0, 12], [0, 1], clamp)}}>{children}</AbsoluteFill>;
};

/** The stakes scene: 0:00 to 0:19 */
export const Stakes: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{background: C.ink, backgroundImage: 'radial-gradient(circle at 20% 15%, ' + C.ink2 + ' 0%, ' + C.ink + ' 60%)'}}>
      <Sequence from={0} durationInFrames={sec(9.4)} layout="none">
        <AbsoluteFill style={{opacity: 1 - interpolate(f, [sec(8.8), sec(9.3)], [0, 1], clamp)}}><Rule /></AbsoluteFill>
      </Sequence>
      <Sequence from={sec(9)} layout="none"><FadeIn><Fines /></FadeIn></Sequence>
      <Term a={5.6} b={9.0} word="PSAP" mean="the 911 call centre" />
      <Cap items={[
        {a: 0.5, b: 5.4, text: 'A network fails. 911 centres must hear it in 30 minutes.'},
        {a: 5.8, b: 8.8, text: 'The rule calls each one a PSAP.'},
        {a: 9.4, b: 18.6, text: 'Miss the clock, and the FCC fines you.'},
      ]} />
    </AbsoluteFill>
  );
};
