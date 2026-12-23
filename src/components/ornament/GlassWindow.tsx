/** A stained-glass window with three poppies, for the sign-in page. */
const R = 220;
const C = { x: 240, y: 262 };
const at = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return `${(C.x + r * Math.cos(a)).toFixed(1)} ${(C.y + r * Math.sin(a)).toFixed(1)}`;
};
const LEAD = "#0a3a2c";
const RAYS = ["#f3e6c4", "#dfc48a", "#e4eee7", "#efe0b8", "#c9ddd0", "#e6cf9a"];
const STEP = 15;

function Poppy({ x, y, s, turn = 0 }: { x: number; y: number; s: number; turn?: number }) {
  const petal = "M0 4C-30-8-46-44-26-70c10-12 18-6 26-14 8 8 16 2 26 14C46-44 30-8 0 4Z";
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${s})`} stroke={LEAD} strokeWidth={3.5 / s} strokeLinejoin="round">
      {[36, 108, 180, 252, 324].map((a) => (
        <path key={a} d={petal} transform={`rotate(${a})`} fill="#561227" />
      ))}
      {[0, 72, 144, 216, 288].map((a) => (
        <path key={a} d={petal} transform={`rotate(${a}) scale(.82)`} fill={a % 144 ? "#8c2445" : "#a5355a"} />
      ))}
      <circle r="17" fill="#b8923f" />
      <circle r="7" fill="#0e4d3a" strokeWidth={2 / s} />
    </g>
  );
}

export function GlassWindow({ className }: { className?: string }) {
  const stems = [
    "M240 262C196 380 300 470 236 600S196 720 214 780",
    "M128 420C100 500 190 540 176 640s-30 90-14 140",
    "M356 396c44 84-70 130-60 226s34 92 22 158",
  ];
  const leaves = [
    "M252 470c40-34 92-30 122 4-40 26-90 28-122-4Z",
    "M222 560c-44-10-84 14-98 52 44 8 82-12 98-52Z",
    "M300 640c22-38 66-50 106-34-22 38-66 52-106 34Z",
    "M150 520c-34-18-74-8-96 20 34 18 72 12 96-20Z",
  ];
  return (
    <svg aria-hidden viewBox="0 0 480 780" preserveAspectRatio="xMidYMin slice" className={className}>
      <defs>
        <clipPath id="arch">
          <path d={`M20 780V${C.y}A${R} ${R} 0 0 1 460 ${C.y}V780Z`} />
        </clipPath>
      </defs>
      <rect width="480" height="780" fill={LEAD} />
      <g clipPath="url(#arch)" strokeLinejoin="round">
        <rect width="480" height="780" fill="#c9ddd0" />
        <g stroke={LEAD} strokeWidth="3">
          {Array.from({ length: 360 / STEP }, (_, i) => (
            <path key={i} d={`M${at(i * STEP, 118)}L${at(i * STEP, 420)}L${at((i + 1) * STEP, 420)}L${at((i + 1) * STEP, 118)}Z`} fill={RAYS[i % RAYS.length]} />
          ))}
        </g>
        <circle cx={C.x} cy={C.y} r="150" fill="none" stroke="#b8923f" strokeWidth="9" />
        <circle cx={C.x} cy={C.y} r="156" fill="none" stroke={LEAD} strokeWidth="3" />
        <circle cx={C.x} cy={C.y} r="144" fill="none" stroke={LEAD} strokeWidth="3" />
        <circle cx={C.x} cy={C.y} r="118" fill="#faf5ea" stroke={LEAD} strokeWidth="4" />
        <g stroke={LEAD} strokeWidth="4">
          <path d="M0 560c80-46 150 24 240-10s170-50 240-6v250H0Z" fill="#2c7a5f" />
          <path d="M0 636c90-40 160 26 250-4s160-34 230 0v160H0Z" fill="#17614a" />
          <path d="M0 712c80-30 170 22 250-2s160-26 230 4v80H0Z" fill="#0e4d3a" />
        </g>
        <g fill="none" strokeLinecap="round">
          {stems.map((d) => (
            <path key={d} d={d} stroke={LEAD} strokeWidth="15" />
          ))}
          {stems.map((d) => (
            <path key={d} d={d} stroke="#5d9a6f" strokeWidth="8" />
          ))}
        </g>
        <g fill="#5d9a6f" stroke={LEAD} strokeWidth="4">
          {leaves.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
        <Poppy x={128} y={420} s={0.72} turn={-18} />
        <Poppy x={356} y={396} s={0.62} turn={20} />
        <Poppy x={C.x} y={C.y} s={1.08} />
      </g>
      <path d={`M20 790V${C.y}A${R} ${R} 0 0 1 460 ${C.y}V790`} fill="none" stroke="#b8923f" strokeWidth="6" />
      <g fill="none" stroke="#dfc48a" strokeWidth="2.5" strokeLinecap="round">
        <path d="M14 150C10 80 44 22 112 16c26-2 30 26 10 28-14 0-14-16-2-18M14 200c-4-30 0-50 12-70" />
        <path d="M466 150C470 80 436 22 368 16c-26-2-30 26-10 28 14 0 14-16 2-18M466 200c4-30 0-50-12-70" />
      </g>
    </svg>
  );
}
