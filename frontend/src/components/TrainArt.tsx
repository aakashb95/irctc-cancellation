"use client"
import { useState } from 'react';

// Side view of the train in its livery, picked from the name printed on the ticket
// ("NDLS SHTBDI", "INDB VANDEBHARAT", "MMCT TEJAS RAJ"). Inline SVG, so it costs no request.
// Colours are sampled from photos of each rake on Wikimedia Commons.

// WAP-7 hauls the premium fast trains, WAP-4 ordinary Mail/Express, and the green WAG-9
// goods engine often pulls specials. Vande Bharat has driving cars instead of an engine.
type Engine = 'wap7' | 'wap4' | 'wag9' | 'vande';

interface Livery {
  name: string;
  roof: string;
  upper: string; // body above the waist line
  lower: string; // skirt below the waist line
  stripe?: string; // thin line at the waist
  band?: string; // band behind the windows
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

// Mail and Express rakes: ochre yellow coaches with a blue waist band.
const EXPRESS: Livery = {
  name: 'Mail / Express', roof: '#9aa1aa', upper: '#e0a526', lower: '#e0a526', stripe: '#1e4d99', band: '#1e4d99',
  engine: 'wap4', backdrop: 'from-amber-50 to-sky-50',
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
      <rect x="0" y="18" width="100" height="6" fill={livery.roof} />
    </g>
    <rect x="0" y="18" width="100" height="40" rx="5" fill="none" stroke="#0f172a" strokeOpacity="0.15" />
    {WINDOWS.map((wx) => <rect key={wx} x={wx} y="29" width="12" height="9" rx="2" fill={WINDOW_GLASS} opacity="0.85" />)}
    <Wheels xs={[16, 28, 72, 84]} />
  </g>
);

const Pantograph = ({ x }: { x: number }) => (
  <path d={`M${x} 16l9-8h11M${x + 9} 8l8 8`} stroke="#334155" strokeWidth="1.5" fill="none" />
);

// Colours and shapes from photos of each class on Wikimedia Commons.
const EngineArt = ({ engine, livery, x = 268 }: { engine: Engine; livery: Livery; x?: number }) => {
  switch (engine) {
    case 'vande': // streamlined driving car
      return (
        <g transform={`translate(${x} 0)`}>
          <path d="M0 18h52c18 0 34 14 38 32l2 8H0z" fill={livery.upper} stroke="#0f172a" strokeOpacity="0.15" />
          <path d="M0 18h52c6 0 12 2 17 5H0z" fill={livery.roof} />
          <path d="M58 24c12 3 22 12 26 24H60z" fill={WINDOW_GLASS} opacity="0.9" />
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
      <p className="h-5 px-5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">{livery.name}</p>
      <svg viewBox="0 0 360 72" className="mt-1 block h-auto w-full" role="img" aria-label={`${livery.name} train`}>
        {TRACK}
        <g className="animate-train-in"><Train livery={livery} /></g>
      </svg>
    </div>
  );
};

// Homepage: one short railway scene after another, picked at random. All inline SVG
// with CSS transforms, so it downloads nothing and stays light on phones.
const LIVERY_NAMES = ['HWH RAJDHANI', 'NDLS VANDEBHARAT', 'MMCT TEJAS', 'NDLS SHTBDI', 'SDAH DURONTO', 'PUNJAB MAIL', 'GARIB RATH', 'HUMSAFAR'];
// Trains that need a run-around or bankers are hauled by an engine, so no Vande Bharat there.
const HAULED = LIVERY_NAMES.filter((name) => getLivery(name).engine !== 'vande');

type Scene = 'parade' | 'bankers' | 'terminus' | 'reversal';
const SCENES: Scene[] = ['parade', 'bankers', 'terminus', 'reversal'];

const pick = <T,>(items: T[], not?: T) => {
  const options = items.filter((item) => item !== not);
  return options[Math.floor(Math.random() * options.length)];
};

const CAPTIONS: Record<Exclude<Scene, 'parade'>, string> = {
  bankers: 'Banker engines push trains up the ghat after Karjat',
  terminus: 'Stopping short of the buffers at a terminus',
  reversal: 'At a reversal, the engine runs around to the other end',
};

const Rail = ({ y, x1 = -60, x2 = 420, faint }: { y: number; x1?: number; x2?: number; faint?: boolean }) => (
  <line x1={x1} y1={y} x2={x2} y2={y} stroke="#94a3b8" strokeWidth="2" opacity={faint ? 0.5 : 1} />
);

// Buffer stop at the end of the line: a post with two buffers facing the train.
const BufferStop = ({ x }: { x: number }) => (
  <g transform={`translate(${x} 0)`}>
    <rect x="8" y="40" width="6" height="27" fill="#475569" />
    <rect x="4" y="44" width="14" height="5" fill="#dc2626" />
    <rect x="4" y="49" width="14" height="3" fill="#f8fafc" />
    <rect x="0" y="45" width="8" height="2.5" rx="1" fill="#334155" />
    <rect x="0" y="54" width="8" height="2.5" rx="1" fill="#334155" />
    <rect x="-2" y="44" width="2" height="4.5" rx="0.5" fill="#64748b" />
    <rect x="-2" y="53" width="2" height="4.5" rx="0.5" fill="#64748b" />
  </g>
);

const SceneArt = ({ scene, livery, onDone }: { scene: Scene; livery: Livery; onDone: () => void }) => {
  // Only the element that runs the whole scene reports its end.
  const done = (e: React.AnimationEvent) => { if (e.target === e.currentTarget) onDone(); };
  const coaches = (xs: number[]) => xs.map((x) => <Coach key={x} x={x} livery={livery} />);

  switch (scene) {
    case 'parade':
      return (
        <svg viewBox="0 0 360 96" className="block h-auto w-full" aria-hidden="true">
          <g transform="translate(0 24)">
            <Patterns livery={livery} />
            <Rail y={67} />
            <g className="scene-parade" onAnimationEnd={done}>
              {coaches([-44, 60, 164])}
              <EngineArt engine={livery.engine} livery={livery} />
            </g>
          </g>
        </svg>
      );
    case 'bankers':
      // Mumbai to Pune climbs the Bhor ghat; green WAG-9 bankers push from the back.
      return (
        <svg viewBox="0 0 360 96" className="block h-auto w-full" aria-hidden="true">
          <g transform="translate(0 30) rotate(-4 180 67)">
            <Patterns livery={livery} />
            <Rail y={67} />
            <g className="scene-bankers" onAnimationEnd={done}>
              <EngineArt engine="wag9" livery={livery} x={-228} />
              <EngineArt engine="wag9" livery={livery} x={-136} />
              {coaches([-44, 60, 164])}
              <EngineArt engine={livery.engine} livery={livery} />
            </g>
          </g>
        </svg>
      );
    case 'terminus':
      return (
        <svg viewBox="0 0 360 96" className="block h-auto w-full" aria-hidden="true">
          <g transform="translate(0 24)">
            <Patterns livery={livery} />
            <Rail y={67} x2={352} />
            <BufferStop x={334} />
            <g className="scene-terminus" onAnimationEnd={done}>
              {coaches([-44, 60, 164])}
              <EngineArt engine={livery.engine} livery={livery} />
            </g>
          </g>
        </svg>
      );
    case 'reversal':
      // Wider view so the engine has room to run round its two coaches on the loop line.
      return (
        <svg viewBox="-60 0 480 128" className="block h-auto w-full" aria-hidden="true">
          <Patterns livery={livery} />
          <g transform="translate(0 19)">
            <Rail y={67} faint />
            <g className="scene-reversal-engine">
              <EngineArt engine={livery.engine} livery={livery} />
            </g>
          </g>
          <line x1="296" y1="118" x2="370" y2="86" stroke="#94a3b8" strokeWidth="2" opacity="0.5" />
          <line x1="-40" y1="86" x2="34" y2="118" stroke="#94a3b8" strokeWidth="2" opacity="0.5" />
          <g transform="translate(0 51)">
            <Rail y={67} />
            <g className="scene-reversal-coaches" onAnimationEnd={done}>{coaches([60, 164])}</g>
          </g>
        </svg>
      );
  }
};

export const TrainParade = () => {
  // The first scene is fixed so the server and browser render the same page.
  const [show, setShow] = useState({ scene: 'parade' as Scene, name: LIVERY_NAMES[0], run: 0 });
  const next = () => setShow(({ scene, name, run }) => {
    const nextScene = pick(SCENES, scene);
    return { scene: nextScene, name: pick(nextScene === 'parade' ? LIVERY_NAMES : HAULED, name), run: run + 1 };
  });
  const livery = getLivery(show.name);
  return (
    <figure>
      <SceneArt key={show.run} scene={show.scene} livery={livery} onDone={next} />
      <figcaption className="mt-2 h-4 text-center text-xs text-stone-400">
        {show.scene === 'parade' ? livery.name : CAPTIONS[show.scene]}
      </figcaption>
    </figure>
  );
};
