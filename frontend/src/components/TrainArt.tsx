// Side view of the train in its livery, picked from the name printed on the ticket
// ("NDLS SHTBDI", "INDB VANDEBHARAT", "MMCT TEJAS RAJ"). Inline SVG, so it costs no request.
// Colours are sampled from photos of each rake on Wikimedia Commons.

interface Livery {
  name: string;
  roof: string;
  upper: string; // body above the waist line
  lower: string; // skirt below the waist line
  stripe?: string; // thin line at the waist
  band?: string; // band behind the windows
  pattern?: 'swirl' | 'damask' | 'leaf';
  patternColor?: string;
  loco: { body: string; stripe: string };
  semiHighSpeed?: boolean;
  backdrop: string;
}

const LIVERIES: [RegExp, Livery][] = [
  [/VANDE|\bVB\b/, {
    name: 'Vande Bharat', roof: '#d4d8de', upper: '#f7f8fa', lower: '#f7f8fa', stripe: '#1f4fb4',
    loco: { body: '#f7f8fa', stripe: '#1f4fb4' }, semiHighSpeed: true, backdrop: 'from-sky-100 to-blue-50',
  }],
  [/TEJAS/, {
    name: 'Tejas', roof: '#9aa1aa', upper: '#fbbf24', lower: '#f08c1c', pattern: 'swirl', patternColor: '#ea6a12',
    loco: { body: '#e2412b', stripe: '#f8fafc' }, backdrop: 'from-amber-100 to-orange-50',
  }],
  [/RAJ(DHANI)?\b/, {
    name: 'Rajdhani', roof: '#c3c7cd', upper: '#e2412b', lower: '#b9bdc4', stripe: '#f2f3f5',
    loco: { body: '#e2412b', stripe: '#f8fafc' }, backdrop: 'from-red-100 to-rose-50',
  }],
  [/SHTBDI|SHATABDI|SHTB\b/, {
    name: 'Shatabdi', roof: '#c9ccd1', upper: '#7fb0dc', lower: '#d6cfbf', stripe: '#5b8fc4',
    loco: { body: '#e2412b', stripe: '#f8fafc' }, backdrop: 'from-sky-100 to-slate-50',
  }],
  [/DURONTO|DRNT/, {
    name: 'Duronto', roof: '#c3c7cd', upper: '#e9d64a', lower: '#e9d64a', pattern: 'leaf', patternColor: '#4f9a3a',
    loco: { body: '#e2412b', stripe: '#f8fafc' }, backdrop: 'from-yellow-100 to-lime-50',
  }],
  [/GARIB|G ?RATH/, {
    name: 'Garib Rath', roof: '#c3c7cd', upper: '#14663a', lower: '#14663a', band: '#f3b51b',
    loco: { body: '#e2412b', stripe: '#f8fafc' }, backdrop: 'from-green-100 to-emerald-50',
  }],
  [/HUMSAFAR|HMSFR/, {
    name: 'Humsafar', roof: '#c3c7cd', upper: '#2ab3c4', lower: '#f3a91f', pattern: 'damask', patternColor: '#1b8fa6',
    loco: { body: '#e2412b', stripe: '#f8fafc' }, backdrop: 'from-cyan-100 to-amber-50',
  }],
];

// Mail and Express rakes: ochre yellow coaches with a blue waist band.
const EXPRESS: Livery = {
  name: 'Mail / Express', roof: '#9aa1aa', upper: '#e0a526', lower: '#e0a526', stripe: '#1e4d99', band: '#1e4d99',
  loco: { body: '#1e4d99', stripe: '#f3c14b' }, backdrop: 'from-amber-50 to-sky-50',
};

export const getLivery = (trainName: string): Livery =>
  LIVERIES.find(([pattern]) => pattern.test(trainName.toUpperCase()))?.[1] ?? EXPRESS;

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

export const TrainArt = ({ trainName }: { trainName: string }) => {
  const livery = getLivery(trainName);
  const { loco } = livery;
  return (
    <div className={`overflow-hidden bg-gradient-to-r pt-3 ${livery.backdrop}`}>
      <p className="h-5 px-5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">{livery.name}</p>
      <svg viewBox="0 0 360 72" className="animate-train-in mt-1 block h-auto w-full" role="img" aria-label={`${livery.name} train`}>
        <Patterns livery={livery} />
        <line x1="0" y1="67" x2="360" y2="67" stroke="#94a3b8" strokeWidth="2" />
        <Coach x={-44} livery={livery} />
        <Coach x={60} livery={livery} />
        <Coach x={164} livery={livery} />
        {livery.semiHighSpeed ? (
          // Streamlined driving car
          <g transform="translate(268 0)">
            <path d="M0 18h52c18 0 34 14 38 32l2 8H0z" fill={loco.body} stroke="#0f172a" strokeOpacity="0.15" />
            <path d="M0 18h52c6 0 12 2 17 5H0z" fill={livery.roof} />
            <path d="M58 24c12 3 22 12 26 24H60z" fill={WINDOW_GLASS} opacity="0.9" />
            <path d="M0 43h86l1 2.5H0z" fill={loco.stripe} />
            {[8, 26].map((wx) => <rect key={wx} x={wx} y="29" width="12" height="9" rx="2" fill={WINDOW_GLASS} opacity="0.85" />)}
            <Wheels xs={[16, 28, 64, 76]} />
          </g>
        ) : (
          // WAP-7 style electric locomotive with pantograph
          <g transform="translate(268 0)">
            <path d="M44 16l10-8h10M54 8l8 8" stroke="#334155" strokeWidth="1.5" fill="none" />
            <path d="M0 18h76c4 0 8 4 9 8l3 32H0z" fill={loco.body} stroke="#0f172a" strokeOpacity="0.15" />
            <path d="M72 24h8l3 14H72z" fill={WINDOW_GLASS} opacity="0.9" />
            <rect x="0" y="42" width="88" height="4" fill={loco.stripe} />
            <rect x="10" y="27" width="40" height="7" rx="1.5" fill="#0f172a" opacity="0.25" />
            <Wheels xs={[14, 28, 60, 74]} r={4.5} />
          </g>
        )}
      </svg>
    </div>
  );
};
