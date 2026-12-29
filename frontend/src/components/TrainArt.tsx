"use client"
import { useEffect, useState } from 'react';

// Side view of the train in its livery, picked from the name printed on the ticket
// ("NDLS SHTBDI", "INDB VANDEBHARAT", "MMCT TEJAS RAJ"). Inline SVG, so it costs no request.
// Colours are sampled from photos of each rake on Wikimedia Commons.

// WAP-7 hauls the premium fast trains, WAP-4 ordinary Mail/Express, and the green WAG-9
// goods engine often pulls specials. Vande Bharat has driving cars instead of an engine.
// On the few lines without wires, the WDP-4D diesel hauls passenger trains.
type Engine = 'wap7' | 'wap4' | 'wag9' | 'wdp4d' | 'vande';

interface Livery {
  name: string;
  roof: string;
  upper: string; // body above the waist line
  lower: string; // skirt below the waist line
  stripe?: string; // thin line at the waist
  band?: string; // band behind the windows
  ends?: string; // diagonal panels at both ends of each coach
  pattern?: 'swirl' | 'damask' | 'leaf';
  patternColor?: string;
  engine: Engine;
  backdrop: string;
}

const LIVERIES: [RegExp, Livery][] = [
  [/VANDE|\bVB\b/, {
    name: 'Vande Bharat', roof: '#d4d8de', upper: '#f7f8fa', lower: '#f7f8fa', stripe: '#1f4fb4',
    engine: 'vande', backdrop: 'from-sky-100 to-blue-50',
  }],
  [/TEJAS/, {
    name: 'Tejas', roof: '#9aa1aa', upper: '#fbbf24', lower: '#f08c1c', pattern: 'swirl', patternColor: '#ea6a12',
    engine: 'wap7', backdrop: 'from-amber-100 to-orange-50',
  }],
  [/RAJ(DHANI)?\b/, {
    name: 'Rajdhani', roof: '#c3c7cd', upper: '#e2412b', lower: '#b9bdc4', stripe: '#f2f3f5',
    engine: 'wap7', backdrop: 'from-red-100 to-rose-50',
  }],
  [/SHTBDI|SHATABDI|SHTB\b/, {
    name: 'Shatabdi', roof: '#c9ccd1', upper: '#7fb0dc', lower: '#d6cfbf', stripe: '#5b8fc4',
    engine: 'wap7', backdrop: 'from-sky-100 to-slate-50',
  }],
  [/DURONTO|DRNT/, {
    name: 'Duronto', roof: '#c3c7cd', upper: '#e9d64a', lower: '#e9d64a', pattern: 'leaf', patternColor: '#4f9a3a',
    engine: 'wap7', backdrop: 'from-yellow-100 to-lime-50',
  }],
  [/GARIB|G ?RATH/, {
    name: 'Garib Rath', roof: '#c3c7cd', upper: '#14663a', lower: '#14663a', band: '#f3b51b',
    engine: 'wap7', backdrop: 'from-green-100 to-emerald-50',
  }],
  [/HUMSAFAR|HMSFR/, {
    name: 'Humsafar', roof: '#c3c7cd', upper: '#2ab3c4', lower: '#f3a91f', pattern: 'damask', patternColor: '#1b8fa6',
    engine: 'wap7', backdrop: 'from-cyan-100 to-amber-50',
  }],
];

// Mail and Express rakes in the Utkrisht livery: ochre coaches with a maroon-brown
// waist stripe and diagonal maroon panels at each end.
const EXPRESS: Livery = {
  name: 'Mail / Express', roof: '#9aa1aa', upper: '#dfc184', lower: '#dfc184', stripe: '#8f2026', ends: '#8f2026',
  engine: 'wap4', backdrop: 'from-amber-50 to-stone-100',
};

const SPECIAL = /\bSPL\b|SPECIAL|SUMMER/;

export const getLivery = (trainName: string): Livery => {
  const name = trainName.toUpperCase();
  const livery = LIVERIES.find(([pattern]) => pattern.test(name))?.[1];
  if (livery) return livery;
  return SPECIAL.test(name) ? { ...EXPRESS, name: 'Special', engine: 'wag9' } : EXPRESS;
};

const WINDOWS = [10, 28, 46, 64, 82];
const WINDOW_GLASS = '#1e293b';

const Patterns = ({ livery }: { livery: Livery }) => (
  <defs>
    <clipPath id="coach-body"><rect x="0" y="18" width="100" height="40" rx="5" /></clipPath>
    {livery.pattern === 'swirl' && (
      <pattern id="livery-pattern" width="24" height="16" patternUnits="userSpaceOnUse">
        <path d="M0 12c6-8 12-8 18 0s12 8 18 0" stroke={livery.patternColor} strokeWidth="1.4" fill="none" opacity="0.55" />
      </pattern>
    )}
    {livery.pattern === 'damask' && (
      <pattern id="livery-pattern" width="10" height="10" patternUnits="userSpaceOnUse">
        <path d="M5 1l3 4-3 4-3-4z" fill={livery.patternColor} opacity="0.55" />
      </pattern>
    )}
    {livery.pattern === 'leaf' && (
      <pattern id="livery-pattern" width="12" height="10" patternUnits="userSpaceOnUse">
        <ellipse cx="6" cy="5" rx="5" ry="2.2" transform="rotate(-30 6 5)" fill={livery.patternColor} opacity="0.7" />
      </pattern>
    )}
  </defs>
);

const Wheels = ({ xs, r = 4 }: { xs: number[]; r?: number }) => (
  <>{xs.map((cx) => <circle key={cx} cx={cx} cy="61" r={r} fill="#334155" />)}</>
);

const Coach = ({ x, livery }: { x: number; livery: Livery }) => (
  <g transform={`translate(${x} 0)`}>
    <g clipPath="url(#coach-body)">
      <rect x="0" y="18" width="100" height="40" fill={livery.upper} />
      <rect x="0" y="44" width="100" height="14" fill={livery.lower} />
      {livery.pattern && <rect x="0" y="24" width="100" height="20" fill="url(#livery-pattern)" />}
      {livery.band && <rect x="0" y="27" width="100" height="13" fill={livery.band} />}
      {livery.stripe && <rect x="0" y="43" width="100" height="2.5" fill={livery.stripe} />}
      {livery.ends && <path d="M0 20 9 58H0zM100 20 91 58h9z" fill={livery.ends} />}
      <rect x="0" y="18" width="100" height="6" fill={livery.roof} />
    </g>
    <rect x="0" y="18" width="100" height="40" rx="5" fill="none" stroke="#0f172a" strokeOpacity="0.15" />
    {WINDOWS.map((wx) => <rect key={wx} x={wx} y="29" width="12" height="9" rx="2" fill={WINDOW_GLASS} opacity="0.85" />)}
    <Wheels xs={[16, 28, 72, 84]} />
  </g>
);

// Single-arm pantograph: insulators and base on the roof, a folded arm, and a flat
// collector head with turned-down horns.
const Pantograph = ({ x }: { x: number }) => (
  <g transform={`translate(${x} 0)`} fill="none" stroke="#334155" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 18v-2M16 18v-2" stroke="#94a3b8" strokeWidth="2" />
    <path d="M0 15.5h18" strokeWidth="1.2" />
    <path d="M4 15.5L15 9.5 8 4" strokeWidth="1.1" />
    <path d="M2 4h12M2 4l-1.5 1.5M14 4l1.5 1.5" strokeWidth="1.3" />
  </g>
);

// Colours and shapes from photos of each class on Wikimedia Commons.
const EngineArt = ({ engine, livery, x = 268 }: { engine: Engine; livery: Livery; x?: number }) => {
  switch (engine) {
    case 'vande': // streamlined driving car
      return (
        <g transform={`translate(${x} 0)`}>
          <path d="M0 18h52c18 0 34 14 38 32l2 8H0z" fill={livery.upper} stroke="#0f172a" strokeOpacity="0.15" />
          <path d="M0 18h52c6 0 12 2 17 5H0z" fill={livery.roof} />
          {/* The windscreen ends above the blue waist stripe, as on the real nose. */}
          <path d="M58 24c10 2.5 17.5 8 21.5 16H60z" fill={WINDOW_GLASS} opacity="0.9" />
          <path d="M0 43h86l1 2.5H0z" fill={livery.stripe} />
          {[8, 26].map((wx) => <rect key={wx} x={wx} y="29" width="12" height="9" rx="2" fill={WINDOW_GLASS} opacity="0.85" />)}
          <Wheels xs={[16, 28, 64, 76]} />
        </g>
      );
    case 'wap7': // off-white body, single red band, dark skirt, sloped cab nose, Co-Co
      return (
        <g transform={`translate(${x} 0)`}>
          <Pantograph x={20} />
          <path d="M0 18h70l10 5 6 11v18H0z" fill="#edebe3" stroke="#0f172a" strokeOpacity="0.2" />
          <path d="M0 18h70l4 2H0z" fill="#7d8284" />
          <path d="M71 21l9 3 5 10H71z" fill={WINDOW_GLASS} opacity="0.9" />
          <rect x="0" y="37" width="86" height="5" fill="#d34a2a" />
          <rect x="8" y="24" width="7" height="9" rx="1" fill="#94a3b8" />
          <rect x="0" y="49" width="88" height="9" fill="#3a3d3f" />
          <Wheels xs={[10, 20, 30, 56, 66, 76]} r={3.6} />
        </g>
      );
    case 'wap4': // crimson body, yellow band, black skirt, sloped cab front, Co-Co
      return (
        <g transform={`translate(${x} 0)`}>
          <Pantograph x={16} />
          <path d="M0 18h72l8 4 5 12v18H0z" fill="#c8102e" stroke="#0f172a" strokeOpacity="0.2" />
          <path d="M0 18h72l4 2H0z" fill="#b8bcc0" />
          <path d="M73 22l7 3 4 10H73z" fill={WINDOW_GLASS} opacity="0.9" />
          <rect x="0" y="39" width="85" height="4" fill="#f2b705" />
          {[10, 24, 38, 52].map((gx) => <rect key={gx} x={gx} y="25" width="9" height="6" rx="1" fill="#6b0a1a" opacity="0.6" />)}
          <rect x="0" y="49" width="87" height="9" fill="#2a2b2e" />
          <Wheels xs={[10, 20, 30, 54, 64, 74]} r={3.6} />
        </g>
      );
    case 'wdp4d': // diesel: white cabs at both ends, steel-blue hood, orange band, Co-Co
      return (
        <g transform={`translate(${x} 0)`}>
          <rect x="34" y="18.5" width="6" height="3.5" rx="1" fill="#3a3d3f" />
          <path d="M10 22h56v27H10z" fill="#5b7c9b" />
          {[16, 25, 46, 55].map((gx) => <rect key={gx} x={gx} y="25" width="7" height="8" rx="1" fill="#46637e" />)}
          <path d="M0 20h10v29H0z" fill="#e6e4dd" />
          <rect x="2" y="24" width="5" height="6" rx="1" fill={WINDOW_GLASS} opacity="0.85" />
          <path d="M66 17h13l6 6 3 9v17H66z" fill="#e6e4dd" />
          <path d="M79 19l5 5 2 7H78z" fill={WINDOW_GLASS} opacity="0.9" />
          <rect x="68" y="21" width="7" height="7" rx="1" fill={WINDOW_GLASS} opacity="0.85" />
          <rect x="0" y="36" width="88" height="3.5" fill="#e0602c" />
          <rect x="0" y="39.5" width="88" height="1.2" fill="#f8fafc" />
          <rect x="0" y="49" width="88" height="9" fill="#2f3236" />
          <Wheels xs={[10, 20, 30, 58, 68, 78]} r={3.6} />
        </g>
      );
    case 'wag9': // green goods engine with yellow band, grey roof, sloped nose, Co-Co
      return (
        <g transform={`translate(${x} 0)`}>
          <Pantograph x={22} />
          <path d="M0 18h70l10 5 6 11v18H0z" fill="#2f8a52" stroke="#0f172a" strokeOpacity="0.2" />
          <path d="M0 18h70l4 2H0z" fill="#b9c2c3" />
          <path d="M71 21l9 3 5 10H71z" fill={WINDOW_GLASS} opacity="0.9" />
          <rect x="0" y="38" width="86" height="4" fill="#edcb1a" />
          {[10, 26, 42].map((gx) => <rect key={gx} x={gx} y="25" width="10" height="7" rx="1" fill="#1d5c35" opacity="0.8" />)}
          <rect x="0" y="49" width="88" height="9" fill="#3a3d3f" />
          <Wheels xs={[10, 20, 30, 56, 66, 76]} r={3.6} />
        </g>
      );
  }
};

const Train = ({ livery }: { livery: Livery }) => (
  <>
    <Patterns livery={livery} />
    <Coach x={-44} livery={livery} />
    <Coach x={60} livery={livery} />
    <Coach x={164} livery={livery} />
    <EngineArt engine={livery.engine} livery={livery} />
  </>
);

const TRACK = <line x1="0" y1="67" x2="360" y2="67" stroke="#94a3b8" strokeWidth="2" />;

export const TrainArt = ({ trainName }: { trainName: string }) => {
  const livery = getLivery(trainName);
  return (
    <div className={`overflow-hidden bg-gradient-to-r pt-3 ${livery.backdrop}`}>
      <p translate="no" className="h-5 px-5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">{livery.name}</p>
      <svg viewBox="0 0 360 72" className="mt-1 block h-auto w-full" role="img" aria-label={`${livery.name} train`}>
        {TRACK}
        <g className="animate-train-in"><Train livery={livery} /></g>
      </svg>
    </div>
  );
};

// Homepage: one short train, fully in view, that eases in once and stays put. Each visit
// picks a real pairing: a Rajdhani behind a WAP-7, or a Mail/Express behind a WAP-4 or,
// off the wires, a WDP-4D diesel.
const HOME_TRAINS: [string, Engine][] = [['HWH RAJDHANI', 'wap7'], ['PUNJAB MAIL', 'wap4'], ['PUNJAB MAIL', 'wdp4d']];

export const HomeTrain = () => {
  // The server renders the first pairing; the browser picks one before the train fades in.
  const [[name, engine], setTrain] = useState(HOME_TRAINS[0]);
  useEffect(() => setTrain(HOME_TRAINS[Math.floor(Math.random() * HOME_TRAINS.length)]), []);
  const livery = getLivery(name);
  return (
    <svg viewBox="0 0 360 72" className="mx-auto block h-auto w-full max-w-sm" aria-hidden="true">
      <defs>
        <linearGradient id="home-rail">
          <stop offset="0" stopColor="#94a3b8" stopOpacity="0" />
          <stop offset="0.2" stopColor="#94a3b8" />
          <stop offset="0.8" stopColor="#94a3b8" />
          <stop offset="1" stopColor="#94a3b8" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="0" y="66" width="360" height="2" fill="url(#home-rail)" />
      <Patterns livery={livery} />
      <g transform="translate(-28 0)">
        <g className="animate-train-in">
          <Coach x={60} livery={livery} />
          <Coach x={164} livery={livery} />
          <EngineArt engine={engine} livery={livery} />
        </g>
      </g>
    </svg>
  );
};
