import React from 'react';
import {AbsoluteFill, Easing, Freeze, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame} from 'remotion';

export const FPS = 30;
export const W = 1920;
export const H = 1080;
export const C = {ink: '#0B1020', ink2: '#151D38', paper: '#F4F1EA', amber: '#FFB020', red: '#F04A4F', green: '#3DBA5B', blue: '#2F6BFF', mute: '#9AA6BF'};
export const FONT = '"Avenir Next","Helvetica Neue",Helvetica,Arial,sans-serif';
export const MONO = 'Menlo,"SF Mono",Consolas,monospace';
export const out = Easing.bezier(0.22, 1, 0.36, 1);
export const inOut = Easing.bezier(0.65, 0, 0.35, 1);
export const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
export const sec = (s: number) => Math.round(s * FPS);
export const fade = (f: number, a: number, b: number, i = 8, o = 8) => interpolate(f, [a, a + i, b - o, b], [0, 1, 1, 0], clamp);

export type Cam = {t: number; x: number; y: number; s: number};
const camAt = (cam: Cam[], t: number) => {
  let a = cam[0];
  let b = cam[0];
  for (let i = 0; i < cam.length; i++) {
    if (t >= cam[i].t) { a = cam[i]; b = cam[Math.min(i + 1, cam.length - 1)]; }
  }
  const k = a === b || b.t === a.t ? 0 : inOut(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))));
  const s = a.s + (b.s - a.s) * k;
  const x = a.x + (b.x - a.x) * k;
  const y = a.y + (b.y - a.y) * k;
  return {s, x: Math.min(Math.max(x, W / (2 * s)), W - W / (2 * s)), y: Math.min(Math.max(y, H / (2 * s)), H - H / (2 * s))};
};

/** A recorded clip window played at a rate, frozen on its last frame if the shot outlasts it. Children are drawn in source pixels and ride the camera. */
export const Shot: React.FC<{src: string; a: number; b: number; rate: number; dur: number; cam: Cam[]; children?: React.ReactNode}> = ({src, a, b, rate, dur, cam, children}) => {
  const f = useCurrentFrame();
  const c = camAt(cam, f / FPS);
  const vf = Math.max(1, Math.floor(((b - a) / rate) * FPS));
  const vid = (
    <OffthreadVideo src={staticFile('clips/' + src + '.mp4')} startFrom={sec(a)} playbackRate={rate} muted style={{width: W, height: H}} />
  );
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#fff'}}>
      <div style={{position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: '0 0', transform: 'translate(' + (W / 2 - c.x * c.s) + 'px,' + (H / 2 - c.y * c.s) + 'px) scale(' + c.s + ')'}}>
        <Sequence durationInFrames={vf} layout="none">{vid}</Sequence>
        {dur > vf ? <Sequence from={vf} layout="none"><Freeze frame={vf - 1}>{vid}</Freeze></Sequence> : null}
        {children}
      </div>
    </AbsoluteFill>
  );
};

/** Highlight box pinned to a source-pixel rectangle, with an optional label pill. Times are seconds within the shot. */
export const Mark: React.FC<{x: number; y: number; w: number; h: number; a: number; b: number; label?: string; lx?: number; ly?: number; color?: string; fs?: number}> = ({x, y, w, h, a, b, label, lx = 0, ly = -64, color = C.amber, fs = 30}) => {
  const f = useCurrentFrame();
  const o = fade(f, sec(a), sec(b), 8, 8);
  const k = out(Math.min(1, Math.max(0, (f - sec(a)) / 12)));
  if (o <= 0) return null;
  return (
    <div style={{position: 'absolute', left: x, top: y, width: w, height: h, opacity: o}}>
      <div style={{position: 'absolute', inset: -6, border: '5px solid ' + color, borderRadius: 14, boxShadow: '0 0 0 6px ' + color + '33, 0 0 38px ' + color + '88', transform: 'scale(' + (1.05 - 0.05 * k) + ')'}} />
      {label ? (
        <div style={{position: 'absolute', left: lx, top: ly, whiteSpace: 'nowrap', background: C.ink, color: '#fff', fontFamily: FONT, fontWeight: 700, fontSize: fs, padding: '8px 18px', borderRadius: 10, borderLeft: '8px solid ' + color, transform: 'translateY(' + (1 - k) * 10 + 'px)'}}>{label}</div>
      ) : null}
    </div>
  );
};

export type CapDef = {a: number; b: number; text: string; top?: boolean};
/** Burned-in caption, one line at a time. Times are seconds within the scene. */
export const Cap: React.FC<{items: CapDef[]}> = ({items}) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 46, pointerEvents: 'none'}}>
      {items.map((c, i) => {
        const o = fade(f, sec(c.a), sec(c.b), 8, 8);
        if (o <= 0) return null;
        return (
          <div key={i} style={{position: 'absolute', ...(c.top ? {top: 40} : {bottom: 46}), maxWidth: 1560, textAlign: 'center', opacity: o, transform: 'translateY(' + (1 - out(Math.min(1, (f - sec(c.a)) / 10))) * 14 + 'px)', background: 'rgba(11,16,32,0.9)', color: '#fff', fontFamily: FONT, fontWeight: 700, fontSize: 44, lineHeight: 1.18, padding: '16px 34px', borderRadius: 16, boxShadow: '0 10px 40px rgba(0,0,0,0.35)'}}>{c.text}</div>
        );
      })}
    </AbsoluteFill>
  );
};

/** Term chip, top centre: defines a word on first use. */
export const Term: React.FC<{a: number; b: number; word: string; mean: string}> = ({a, b, word, mean}) => {
  const f = useCurrentFrame();
  const o = fade(f, sec(a), sec(b), 10, 10);
  if (o <= 0) return null;
  return (
    <div style={{position: 'absolute', top: 40, left: 0, right: 0, display: 'flex', justifyContent: 'center', opacity: o, transform: 'translateY(' + (1 - o) * -16 + 'px)'}}>
      <div style={{fontFamily: FONT, fontSize: 38, color: '#fff', background: C.ink, border: '3px solid ' + C.amber, borderRadius: 999, padding: '12px 30px'}}>
        <b style={{color: C.amber}}>{word}</b> = {mean}
      </div>
    </div>
  );
};

export const Logo: React.FC<{size?: number}> = ({size = 44}) => (
  <svg width={size} height={size} viewBox="0 0 48 48">
    <circle cx="24" cy="24" r="6" fill={C.amber} />
    <path d="M10 24a14 14 0 0 1 14-14" stroke={C.amber} strokeWidth="4" fill="none" strokeLinecap="round" />
    <path d="M38 24a14 14 0 0 1-14 14" stroke={C.amber} strokeWidth="4" fill="none" strokeLinecap="round" />
    <path d="M3 24A21 21 0 0 1 24 3" stroke={C.amber} strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.55" />
    <path d="M45 24A21 21 0 0 1 24 45" stroke={C.amber} strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.55" />
  </svg>
);

/** Corner furniture over footage: brand and the live-site label. */
export const Furniture: React.FC<{tag: string}> = ({tag}) => (
  <>
    <div style={{position: 'absolute', left: 26, top: 18, display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(11,16,32,0.9)', borderRadius: 12, padding: '6px 16px 6px 10px'}}>
      <Logo size={34} />
      <span style={{fontFamily: FONT, fontWeight: 800, color: '#fff', fontSize: 28, letterSpacing: 0.5}}>Ringdown</span>
    </div>
    <div style={{position: 'absolute', right: 26, bottom: 22, fontFamily: MONO, fontSize: 20, color: '#fff', background: 'rgba(11,16,32,0.8)', padding: '6px 14px', borderRadius: 8}}>{tag}</div>
  </>
);

/** Ring wipe: the scene opens as a circle growing from (cx, cy), with the ring drawn on its edge. */
export const WipeIn: React.FC<{cx?: number; cy?: number; frames?: number; children: React.ReactNode}> = ({cx = W / 2, cy = H / 2, frames = 16, children}) => {
  const f = useCurrentFrame();
  const k = out(Math.min(1, f / frames));
  const r = k * 2300;
  return (
    <AbsoluteFill style={{clipPath: f >= frames ? undefined : 'circle(' + r + 'px at ' + cx + 'px ' + cy + 'px)'}}>
      {children}
      {f < frames ? <div style={{position: 'absolute', left: cx - r, top: cy - r, width: 2 * r, height: 2 * r, borderRadius: '50%', border: '10px solid ' + C.amber, opacity: 1 - k, boxSizing: 'border-box', pointerEvents: 'none'}} /> : null}
    </AbsoluteFill>
  );
};
