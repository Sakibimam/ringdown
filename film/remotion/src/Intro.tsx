import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import tl from './introtl.json';
import {Cap, CapDef, C, FONT, MONO, Logo, clamp, out, inOut} from './ui';

const LEAD = 0.3;
const LN = tl.lines as {start: number; end: number}[];
const S = (n: number) => LEAD + LN[n - 1].start;
const E = (n: number) => LEAD + LN[n - 1].end;
const D = (n: number) => E(n) - S(n);
export const INTRO_TOTAL = E(6) + 0.7;

const rnd = (i: number) => (((Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1) + 1) % 1;
const RED = [23, 61, 98, 140, 177, 212, 256, 301];
const COLS = 21;
const ROWS = 15;
const PITCH = 12.4;

const Y = 470;
const X = {person: 210, ticket: 580, gap: 960, sheet: 1360, centers: 1715};

const Person: React.FC<{lit: number}> = ({lit}) => (
  <g>
    <rect x={-120} y={62} width={240} height={14} rx={4} fill="#2A3560" />
    <rect x={-100} y={76} width={12} height={70} fill="#2A3560" />
    <rect x={88} y={76} width={12} height={70} fill="#2A3560" />
    <rect x={34} y={-34} width={96} height={68} rx={8} fill={C.ink2} stroke={C.mute} strokeWidth={3} />
    <rect x={42} y={-26} width={80} height={52} rx={4} fill={lit > 0.5 ? C.red : '#1B2547'} opacity={lit > 0.5 ? 0.85 : 1} />
    <text x={82} y={6} textAnchor="middle" fontFamily={MONO} fontWeight={700} fontSize={17} fill="#fff" opacity={lit > 0.5 ? 1 : 0}>OUTAGE</text>
    <rect x={76} y={34} width={12} height={28} fill={C.mute} />
    <path d="M-78 62 Q-78 -8 -30 -8 Q18 -8 18 62 Z" fill={C.blue} />
    <circle cx={-30} cy={-44} r={28} fill={C.paper} />
    <path d="M-60 -48 Q-30 -88 0 -48" stroke={C.amber} strokeWidth={6} fill="none" strokeLinecap="round" />
    <rect x={-66} y={-52} width={12} height={20} rx={5} fill={C.amber} />
    <path d="M-60 -34 Q-60 -14 -42 -10" stroke={C.amber} strokeWidth={4} fill="none" strokeLinecap="round" />
  </g>
);

const Tower: React.FC<{k: number}> = ({k}) => (
  <g>
    <path d="M-34 160 L0 -110 L34 160 M-22 90 L22 90 M-14 20 L14 20 M-26 120 L14 20 M26 120 L-14 20" stroke={C.paper} strokeWidth={6} fill="none" strokeLinejoin="round" />
    <circle cx={0} cy={-120} r={12} fill={k > 0.5 ? C.red : C.amber} />
    {[0, 1, 2].map((i) => (
      <path key={i} d={'M' + (40 + i * 40) + ' ' + (-120 - 18 - i * 22) + ' A' + (50 + i * 40) + ' ' + (50 + i * 40) + ' 0 0 1 ' + (40 + i * 40) + ' ' + (-120 + 18 + i * 22)} stroke={k > 0.5 ? '#3A4468' : C.amber} strokeWidth={7} fill="none" strokeLinecap="round" opacity={k > 0.5 ? 0.6 : 1} transform={'translate(' + (-0) + ' 0)'} />
    ))}
    {[0, 1, 2].map((i) => (
      <path key={'l' + i} d={'M' + (-40 - i * 40) + ' ' + (-120 - 18 - i * 22) + ' A' + (50 + i * 40) + ' ' + (50 + i * 40) + ' 0 0 0 ' + (-40 - i * 40) + ' ' + (-120 + 18 + i * 22)} stroke={k > 0.5 ? '#3A4468' : C.amber} strokeWidth={7} fill="none" strokeLinecap="round" opacity={k > 0.5 ? 0.6 : 1} />
    ))}
  </g>
);

const Ticket: React.FC<{bad: number; slot: string}> = ({bad, slot}) => {
  const bc = bad > 0 ? C.red : 'none';
  return (
    <g>
      {bad > 0 ? <rect x={-146} y={-166} width={292} height={332} rx={22} fill="none" stroke={C.red} strokeWidth={8} opacity={bad} /> : null}
      <rect x={-135} y={-155} width={270} height={310} rx={16} fill={C.paper} />
      <rect x={-135} y={-155} width={270} height={74} rx={16} fill={C.blue} />
      <rect x={-135} y={-110} width={270} height={29} fill={C.blue} />
      <text x={-112} y={-122} fontFamily={MONO} fontWeight={700} fontSize={30} fill="#fff">INC-2</text>
      <text x={-112} y={-94} fontFamily={FONT} fontWeight={700} fontSize={23} fill="#DCE6FF">Voice service down</text>
      <circle cx={-135} cy={-30} r={17} fill={C.ink} />
      <circle cx={135} cy={-30} r={17} fill={C.ink} />
      <line x1={-110} y1={-30} x2={110} y2={-30} stroke="#B9B2A0" strokeWidth={3} strokeDasharray="8 8" />
      {[0, 1, 2].map((i) => <rect key={i} x={-108} y={-4 + i * 28} width={216 - i * 50} height={12} rx={6} fill="#CFC8B6" />)}
      <rect x={-96} y={86} width={192} height={52} rx={14} fill="none" stroke={bad > 0 ? C.red : '#9A927F'} strokeWidth={4} strokeDasharray="10 8" />
      <text x={0} y={121} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={27} fill={bad > 0 ? C.red : '#7A7363'}>{slot}</text>
    </g>
  );
};

const Sheet: React.FC = () => (
  <g>
    <g transform="translate(-72 -22) rotate(-7)">
      <rect x={-92} y={-132} width={184} height={250} rx={10} fill={C.paper} stroke="#B9B2A0" strokeWidth={3} />
      <text x={-76} y={-96} fontFamily={MONO} fontWeight={700} fontSize={20} fill={C.ink}>47 CFR 4.9</text>
      {[0, 1, 2, 3].map((i) => <rect key={i} x={-76} y={-22 + i * 24} width={152 - (i % 2) * 40} height={9} rx={4} fill="#CFC8B6" />)}
      <rect x={-80} y={-80} width={160} height={40} rx={8} fill={C.amber} />
      <text x={0} y={-51} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={25} fill={C.ink}>within 30 min</text>
      {[0, 1].map((i) => <rect key={i} x={-76} y={92 + i * 18} width={140 - i * 50} height={8} rx={4} fill="#CFC8B6" />)}
    </g>
    <g transform="translate(40 40)">
      <rect x={-130} y={-80} width={260} height={190} rx={8} fill="#fff" stroke="#8FA59A" strokeWidth={3} />
      <rect x={-130} y={-80} width={260} height={36} rx={8} fill="#2E7D4F" />
      <rect x={-130} y={-56} width={260} height={12} fill="#2E7D4F" />
      <text x={-116} y={-54} fontFamily={FONT} fontWeight={800} fontSize={20} fill="#fff">911 center contacts</text>
      {[0, 1, 2, 3, 4].map((r) => <line key={'h' + r} x1={-130} y1={-44 + (r + 1) * 31} x2={130} y2={-44 + (r + 1) * 31} stroke="#C9D6CF" strokeWidth={2} />)}
      {[0, 1].map((c) => <line key={'v' + c} x1={-43 + c * 87} y1={-44} x2={-43 + c * 87} y2={110} stroke="#C9D6CF" strokeWidth={2} />)}
      {[0, 1, 2, 3, 4].map((r) => <rect key={r} x={-120} y={-34 + r * 31} width={64 + (r % 3) * 10} height={9} rx={4} fill="#B7C4BD" />)}
    </g>
  </g>
);

const Clock: React.FC<{r: number; prog: number; color: string; remain: number; label: string}> = ({r, prog, color, remain, label}) => {
  const a = prog * Math.PI * 2 - Math.PI / 2;
  const hx = Math.cos(a) * r * 0.78;
  const hy = Math.sin(a) * r * 0.78;
  const sx = Math.cos(-Math.PI / 2) * r * 0.86;
  const sy = Math.sin(-Math.PI / 2) * r * 0.86;
  const ex = Math.cos(a) * r * 0.86;
  const ey = Math.sin(a) * r * 0.86;
  const sector = prog > 0.002 ? 'M0 0 L' + sx + ' ' + sy + ' A' + r * 0.86 + ' ' + r * 0.86 + ' 0 ' + (prog > 0.5 ? 1 : 0) + ' 1 ' + ex + ' ' + ey + ' Z' : '';
  const secs = Math.max(0, Math.round(remain * 1800));
  const mm = Math.floor(secs / 60);
  const ss = secs % 60;
  return (
    <g>
      <circle r={r} fill={C.paper} stroke={color} strokeWidth={9} />
      {sector ? <path d={sector} fill={color} opacity={0.3} /> : null}
      {Array.from({length: 12}).map((_, i) => {
        const t = (i / 12) * Math.PI * 2;
        return <line key={i} x1={Math.cos(t) * r * 0.9} y1={Math.sin(t) * r * 0.9} x2={Math.cos(t) * r * 0.98} y2={Math.sin(t) * r * 0.98} stroke={C.ink} strokeWidth={4} />;
      })}
      <line x1={0} y1={0} x2={hx} y2={hy} stroke={C.ink} strokeWidth={7} strokeLinecap="round" />
      <circle r={9} fill={C.ink} />
      <text x={r + 28} y={-6} fontFamily={MONO} fontWeight={700} fontSize={52} fill={color}>{(mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss}</text>
      <text x={r + 28} y={34} fontFamily={FONT} fontWeight={700} fontSize={26} fill={C.mute}>{label}</text>
    </g>
  );
};

const Arrow: React.FC<{x1: number; x2: number; y?: number; p: number; color: string; dashed?: boolean}> = ({x1, x2, y = Y, p, color, dashed}) => {
  if (p <= 0) return null;
  const xe = x1 + (x2 - x1) * p;
  return (
    <g opacity={Math.min(1, p * 3)}>
      <line x1={x1} y1={y} x2={xe} y2={y} stroke={color} strokeWidth={8} strokeLinecap="round" strokeDasharray={dashed ? '4 16' : undefined} />
      {p > 0.92 ? <path d={'M' + (x2 + 4) + ' ' + y + ' l-22 -15 l0 30 Z'} fill={color} /> : null}
    </g>
  );
};

const Label: React.FC<{x: number; y?: number; a: string; b: string; o: number; color?: string}> = ({x, y = 690, a, b, o, color = '#fff'}) => (
  <g opacity={o}>
    <text x={x} y={y} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={34} fill={color}>{a}</text>
    <text x={x} y={y + 38} textAnchor="middle" fontFamily={FONT} fontWeight={600} fontSize={25} fill={C.mute}>{b}</text>
  </g>
);

const Chip: React.FC<{x: number; w: number; icon: React.ReactNode; text: string; o: number}> = ({x, w, icon, text, o}) => (
  <g opacity={o} transform={'translate(' + x + ' 0)'}>
    <rect x={0} y={802} width={w} height={96} rx={20} fill={C.ink2} stroke={C.green} strokeWidth={4} />
    <g transform="translate(52 850)">{icon}</g>
    <text x={104} y={862} fontFamily={FONT} fontWeight={800} fontSize={36} fill="#fff">{text}</text>
  </g>
);

export const Intro: React.FC = () => {
  const f = useCurrentFrame();
  const T = f / 30;
  const rp = (a: number, b: number, e: (x: number) => number = out) => e(Math.min(1, Math.max(0, (T - a) / (b - a))));
  const at = (n: number, fr: number) => S(n) + fr * D(n);

  // timeline anchors
  const tHookOut = S(2) - 0.35;
  const tClock = at(2, 0.22);
  const tCenters = at(2, 0.5);
  const tTicket = at(2, 0.78);
  const tSheet = at(2, 0.93);
  const tBreak = S(3);
  const tClockEnd = at(3, 0.3);
  const tRedDots = at(3, 0.36);
  const tCost = at(3, 0.62);
  const tWith = S(4);
  const tRingdown = tWith + 0.15;
  const tArrows = tWith + 0.9;
  const tAmber = at(4, 0.62);
  const tGreen = S(5) + 0.4;
  const tChips = S(5);
  const tJira = S(6) - 0.1;

  const hook = 1 - rp(tHookOut, tHookOut + 0.35, inOut);
  const diag = rp(tHookOut + 0.1, tHookOut + 0.6);
  const withMode = T >= tWith;
  const jiraK = rp(tJira, tJira + 0.5);

  // person: hook pose to diagram pose
  const pk = rp(S(2) - 0.5, S(2) + 0.4, inOut);
  const px = interpolate(pk, [0, 1], [480, X.person]);
  const py = interpolate(pk, [0, 1], [610, Y + 40]);
  const ps = interpolate(pk, [0, 1], [1.7, 1]);

  // clock progress
  const cp = withMode ? 0 : interpolate(T, [tClock, tClockEnd], [0, 1], clamp);
  const cpWith = interpolate(T, [tWith + 0.4, E(5)], [0, 0.6], {...clamp, easing: inOut});
  const clockProg = withMode ? cpWith : cp;
  const clockOver = !withMode && cp >= 1;
  const clockColor = withMode ? C.green : clockOver ? C.red : C.amber;

  const showBreak = rp(tBreak, tBreak + 0.35) * (withMode ? 0 : 1);
  const bad = withMode ? 0 : showBreak;
  const pulse = 0.75 + 0.25 * Math.sin(T * 9);
  const sheetDim = withMode ? 0.4 : 1;

  const mmss = (r: number) => { const q = Math.max(0, Math.round(r * 1800)); return String(Math.floor(q / 60)).padStart(2, '0') + ':' + String(q % 60).padStart(2, '0'); };
  const dotColor = (i: number) => {
    const isRed = RED.indexOf(i) >= 0;
    if (isRed) {
      if (withMode) {
        if (T >= tGreen + rnd(i) * 1.0) return C.green;
        if (T >= tAmber) return C.amber;
        return C.red;
      }
      return T >= tRedDots ? C.red : '#56608A';
    }
    return T >= tClock + 0.2 + rnd(i) * (tClockEnd - tClock - 0.6) ? C.green : '#56608A';
  };

  const caps: CapDef[] = [
    {a: S(1), b: S(1) + 0.5 * D(1), text: 'A phone network fails at night.'},
    {a: S(1) + 0.5 * D(1), b: E(1) + 0.3, text: '911 calls stop going through.'},
    {a: S(2), b: at(2, 0.5), text: 'The law: warn every 911 center within 30 minutes.'},
    {a: at(2, 0.5), b: E(2) + 0.3, text: 'Today that rests on a ticket and a spreadsheet.'},
    {a: S(3), b: at(3, 0.3), text: 'Nothing on the ticket starts a clock.'},
    {a: at(3, 0.3), b: E(3) + 0.3, text: '2023: 8 centers missed. One carrier paid $950,000.'},
    {a: S(4), b: at(4, 0.5), text: 'Ringdown starts the clock on the ticket.'},
    {a: at(4, 0.5), b: E(4) + 0.3, text: 'Every center gets its own deadline and a drafted notice.'},
    {a: S(5), b: E(5) + 0.3, text: 'Every center: a deadline, a drafted notice, a receipt.'},
    {a: S(6), b: E(6) + 0.5, text: 'Here it is, running live in Jira.'},
  ];

  const tagText = withMode ? 'WITH RINGDOWN' : 'TODAY';
  const tagColor = withMode ? C.green : C.red;

  return (
    <AbsoluteFill style={{background: C.ink, backgroundImage: 'radial-gradient(circle at 20% 15%, ' + C.ink2 + ' 0%, ' + C.ink + ' 60%)', fontFamily: FONT}}>
      <svg width={1920} height={1080} style={{position: 'absolute', left: 0, top: 0}}>
        {/* hook: night, tower down, failed calls */}
        <g opacity={hook}>
          {Array.from({length: 40}).map((_, i) => <circle key={i} cx={rnd(i + 5) * 1920} cy={rnd(i + 99) * 520} r={1.5 + rnd(i) * 2.2} fill="#fff" opacity={0.25 + rnd(i + 3) * 0.5} />)}
          <circle cx={1680} cy={150} r={46} fill={C.paper} />
          <circle cx={1702} cy={136} r={42} fill={C.ink} />
          <g transform="translate(1350 560) scale(1.6)"><Tower k={rp(0.5, 1.6)} /></g>
          {[0, 1, 2].map((i) => {
            const q = rp(1.2 + i * 0.9, 2.8 + i * 0.9);
            return (
              <g key={i} opacity={q * (1 - rp(S(2) - 1.0, S(2) - 0.4))} transform={'translate(' + (1100 - q * 380 + i * 30) + ' ' + (420 + i * 90) + ')'}>
                <rect x={-96} y={-34} width={192} height={68} rx={34} fill={C.ink2} stroke={C.red} strokeWidth={5} />
                <text x={-56} y={13} fontFamily={MONO} fontWeight={800} fontSize={40} fill="#fff">911</text>
                <path d="M30 -16 l30 32 M60 -16 l-30 32" stroke={C.red} strokeWidth={7} strokeLinecap="round" />
              </g>
            );
          })}
        </g>
        <g transform={'translate(' + px + ' ' + py + ') scale(' + ps + ')'}>
          <Person lit={rp(0.7, 1.1)} />
        </g>
        {hook > 0.01 ? (
          <g opacity={hook * rp(0.4, 1.0)}>
            <text x={480} y={325} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={44} fill="#fff">Shift lead</text>
            <text x={480} y={369} textAnchor="middle" fontFamily={FONT} fontWeight={600} fontSize={30} fill={C.mute}>at a phone company</text>
          </g>
        ) : null}

        {/* diagram */}
        <g opacity={diag}>
          {/* tag */}
          <g opacity={1}>
            <rect x={60} y={50} width={withMode ? 400 : 190} height={62} rx={14} fill={tagColor} />
            <text x={withMode ? 260 : 155} y={94} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={36} fill={C.ink} letterSpacing={2}>{tagText}</text>
          </g>
          {withMode ? <text x={60} y={156} fontFamily={FONT} fontWeight={700} fontSize={30} fill={C.mute} opacity={rp(tWith + 0.3, tWith + 0.8)}>The 911 notice clock, built into the ticket.</text> : null}

          {/* clock */}
          <g transform={'translate(' + (X.gap - 150) + ' 240)'} opacity={rp(tClock, tClock + 0.4) * (1 - 0)}>
            <Clock r={84} prog={clockProg} color={clockColor} remain={1 - clockProg} label={withMode ? 'starts on the ticket' : '30 minutes from discovery'} />
          </g>

          {/* person label */}
          <Label x={X.person} a="Shift lead" b="finds the outage" o={pk} />

          {/* ticket */}
          <g transform={'translate(' + X.ticket + ' ' + Y + ') scale(' + (0.4 + 0.6 * rp(tTicket, tTicket + 0.5)) + ')'} opacity={rp(tTicket, tTicket + 0.3)}>
            <Ticket bad={bad} slot={bad > 0 ? 'NO CLOCK' : withMode ? mmss(1 - clockProg) : 'no clock?'} />
          </g>
          <Label x={X.ticket} a="The ticket" b="in the tracker the team uses" o={rp(tTicket + 0.2, tTicket + 0.6)} color={bad > 0 ? C.red : '#fff'} />

          {/* sheet + rule page */}
          <g transform={'translate(' + X.sheet + ' ' + Y + ') scale(' + (0.4 + 0.6 * rp(tSheet, tSheet + 0.5)) + ')'} opacity={rp(tSheet, tSheet + 0.3) * sheetDim}>
            <Sheet />
          </g>
          <Label x={X.sheet} a="Rules + contacts" b={withMode ? 'now read by Ringdown' : 'kept somewhere else'} o={rp(tSheet + 0.2, tSheet + 0.6) * sheetDim} />

          {/* centers */}
          <g opacity={rp(tCenters, tCenters + 0.5)}>
            {Array.from({length: COLS * ROWS}).map((_, i) => {
              const c = i % COLS;
              const r = Math.floor(i / COLS);
              const col = dotColor(i);
              const hot = col === C.red && !withMode;
              return <circle key={i} cx={X.centers - ((COLS - 1) * PITCH) / 2 + c * PITCH} cy={Y - ((ROWS - 1) * PITCH) / 2 + r * PITCH} r={hot ? 5.6 * (0.85 + 0.3 * Math.sin(T * 8 + i)) : 4.8} fill={col} />;
            })}
          </g>
          <Label x={X.centers} a="315 911 centers" b={T >= tRedDots && !withMode ? '8 never told in time' : withMode && T >= tGreen ? 'all have a receipt' : 'each must be told'} o={rp(tCenters + 0.2, tCenters + 0.6)} color={T >= tRedDots && !withMode ? C.red : '#fff'} />

          {/* arrows today */}
          <Arrow x1={X.person + 100} x2={X.ticket - 160} p={rp(tTicket, tTicket + 0.6)} color={C.paper} />
          {!withMode ? (
            <g>
              <Arrow x1={X.ticket + 160} x2={X.sheet - 200} p={rp(tSheet, tSheet + 0.7)} color={bad > 0 ? C.red : C.mute} dashed />
              {showBreak > 0 ? (
                <g transform={'translate(' + X.gap + ' ' + Y + ') scale(' + (0.6 + 0.4 * showBreak) + ')'} opacity={showBreak}>
                  <circle r={46} fill={C.red} opacity={0.25 * pulse} transform="scale(1.5)" />
                  <circle r={46} fill={C.red} />
                  <path d="M-18 -18 L18 18 M18 -18 L-18 18" stroke="#fff" strokeWidth={10} strokeLinecap="round" />
                  <text y={92} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={32} fill={C.red}>Nobody starts the clock</text>
                </g>
              ) : null}
              <Arrow x1={X.sheet + 160} x2={X.centers - 150} p={rp(tCenters + 0.3, tCenters + 0.9)} color={C.paper} />
            </g>
          ) : null}

          {/* ringdown inserted */}
          {withMode ? (
            <g>
              <g transform={'translate(' + X.gap + ' ' + (Y - (1 - rp(tRingdown, tRingdown + 0.7)) * 380) + ')'} opacity={rp(tRingdown, tRingdown + 0.3)}>
                <rect x={-175} y={-152} width={350} height={317} rx={26} fill={C.ink2} stroke={C.amber} strokeWidth={6} />
                <rect x={-175} y={-152} width={350} height={317} rx={26} fill="none" stroke={C.amber} strokeWidth={2} opacity={0.5 * pulse} transform="scale(1.04)" />
                <g transform="translate(-150 -136)"><Logo size={58} /></g>
                <text x={-80} y={-92} fontFamily={FONT} fontWeight={800} fontSize={42} fill="#fff">Ringdown</text>
                {['Center A', 'Center B', 'Center C'].map((n, i) => {
                  const secs = Math.max(0, Math.round((1 - clockProg) * 1800));
                  const mm = Math.floor(secs / 60);
                  const ss = secs % 60;
                  return (
                    <g key={n} opacity={rp(tRingdown + 0.5 + i * 0.25, tRingdown + 0.9 + i * 0.25)}>
                      <rect x={-150} y={-52 + i * 64} width={300} height={52} rx={12} fill="#0A0F1E" stroke="#2A3560" strokeWidth={2} />
                      <text x={-132} y={-18 + i * 64} fontFamily={FONT} fontWeight={700} fontSize={26} fill="#fff">{n}</text>
                      <text x={132} y={-18 + i * 64} textAnchor="end" fontFamily={MONO} fontWeight={700} fontSize={26} fill={C.amber}>{'due ' + (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss}</text>
                    </g>
                  );
                })}
                <text x={0} y={152} textAnchor="middle" fontFamily={FONT} fontWeight={700} fontSize={24} fill={C.amber}>drafts each notice</text>
              </g>
              <Arrow x1={X.ticket + 160} x2={X.gap - 180} p={rp(tArrows, tArrows + 0.5)} color={C.green} />
              {(() => {
                const p = rp(tArrows + 0.7, tArrows + 1.5);
                const d = 'M1142 410 Q1450 -30 1715 330';
                return p > 0 ? (
                  <g opacity={Math.min(1, p * 2)}>
                    <path d={d} fill="none" stroke={C.green} strokeWidth={8} strokeLinecap="round" pathLength={1} strokeDasharray={p >= 1 ? '0.03 0.025' : '1'} strokeDashoffset={p >= 1 ? -T * 0.25 : 1 - p} />
                    {p > 0.95 ? <path d="M1720 340 l-30 -4 l16 -28 Z" fill={C.green} /> : null}
                  </g>
                ) : null;
              })()}
            </g>
          ) : null}

          {/* cost today */}
          {!withMode ? (
            <g opacity={rp(tCost, tCost + 0.5)} transform={'translate(0 ' + (1 - rp(tCost, tCost + 0.5)) * 30 + ')'}>
              <rect x={470} y={792} width={980} height={118} rx={22} fill="#2A0E18" stroke={C.red} strokeWidth={5} />
              <text x={960} y={846} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={46} fill="#fff">8 of 315 centers not told in time</text>
              <text x={960} y={890} textAnchor="middle" fontFamily={FONT} fontWeight={700} fontSize={32} fill={C.red}>$950,000 penalty, FCC order DA 24-842</text>
            </g>
          ) : null}

          {/* outcome chips */}
          {withMode ? (
            <g>
              <Chip x={260} w={440} o={rp(tChips, tChips + 0.4)} text="a deadline" icon={<g><circle r={20} fill="none" stroke={C.amber} strokeWidth={5} /><path d="M0 -12 V0 L9 6" stroke={C.amber} strokeWidth={5} fill="none" strokeLinecap="round" /></g>} />
              <Chip x={740} w={500} o={rp(tChips + 0.6, tChips + 1.0)} text="a drafted notice" icon={<g><rect x={-15} y={-20} width={30} height={40} rx={4} fill={C.paper} /><rect x={-9} y={-12} width={18} height={4} fill={C.ink} /><rect x={-9} y={-4} width={18} height={4} fill={C.ink} /><rect x={-9} y={4} width={11} height={4} fill={C.ink} /></g>} />
              <Chip x={1280} w={400} o={rp(tChips + 1.2, tChips + 1.6)} text="a receipt" icon={<g><path d="M-15 -20 H15 V20 L10 15 L5 20 L0 15 L-5 20 L-10 15 L-15 20 Z" fill={C.paper} /><rect x={-9} y={-11} width={18} height={4} fill={C.ink} /><rect x={-9} y={-3} width={18} height={4} fill={C.ink} /><path d="M-6 8 l5 5 l9 -9" stroke={C.green} strokeWidth={4} fill="none" strokeLinecap="round" /></g>} />
            </g>
          ) : null}
        </g>

        {/* handoff */}
        {jiraK > 0 ? (
          <g opacity={jiraK}>
            <rect x={0} y={0} width={1920} height={1080} fill={C.ink} opacity={0.93} />
            <text x={960} y={470} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={190} fill="#fff" letterSpacing={-3}>Jira</text>
            <text x={960} y={560} textAnchor="middle" fontFamily={FONT} fontWeight={700} fontSize={56} fill={C.amber}>the tracker the team works in</text>
            <text x={960} y={650} textAnchor="middle" fontFamily={FONT} fontWeight={600} fontSize={40} fill={C.mute}>Ringdown runs inside it. Live site, recorded 22 Dec 2026.</text>
          </g>
        ) : null}
      </svg>
      <Cap items={caps} />
    </AbsoluteFill>
  );
};
