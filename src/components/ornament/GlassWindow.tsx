/**
 * A stained-glass Chicago skyline for the sign-in page, seen from the lake:
 * CNA Center, Willis Tower, Aon Center, Two Prudential Plaza, Marina City,
 * the Wrigley Building and 875 North Michigan (the Hancock).
 */
const R = 220;
const C = { x: 240, y: 262 };
const SHORE = 452;
const at = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return `${(C.x + r * Math.cos(a)).toFixed(1)} ${(C.y + r * Math.sin(a)).toFixed(1)}`;
};
const LEAD = "#0a3a2c";
const GOLD = "#b8923f";
const RAYS = ["#f3e6c4", "#dfc48a", "#e4eee7", "#efe0b8", "#c9ddd0", "#e6cf9a"];
const STEP = 15;

/** A plain tower, with evenly spaced glazing lines. */
function Tower({ x, w, top, fill, v = 0, h = 0 }: { x: number; w: number; top: number; fill: string; v?: number; h?: number }) {
  return (
    <g>
      <rect x={x} y={top} width={w} height={SHORE - top} fill={fill} />
      <g strokeWidth="1.6">
        {Array.from({ length: v }, (_, i) => (
          <path key={`v${i}`} d={`M${x + ((i + 1) * w) / (v + 1)} ${top}V${SHORE}`} />
        ))}
        {Array.from({ length: h }, (_, i) => (
          <path key={`h${i}`} d={`M${x} ${top + ((i + 1) * (SHORE - top)) / (h + 1)}h${w}`} />
        ))}
      </g>
    </g>
  );
}

/** One of Marina City's round towers, with its petal balconies. */
function Corncob({ x }: { x: number }) {
  const w = 24;
  const top = 338;
  const rows = 8;
  const step = 10;
  const side = (dir: 1 | -1) => Array.from({ length: rows }, () => `q${dir * 6} ${(dir * step) / 2} 0 ${dir * step}`).join("");
  const low = top + rows * step;
  return (
    <g fill="#efe0b8">
      <rect x={x + 3} y={low} width={w - 6} height={SHORE - low} fill="#dfc48a" />
      <path d={`M${x} ${top}H${x + w}${side(1)}H${x}${side(-1)}Z`} />
      <path d={`M${x + 7} ${top}v-8h10v8`} fill="#c9ddd0" />
      <g strokeWidth="1.6">
        {Array.from({ length: rows - 1 }, (_, i) => (
          <path key={i} d={`M${x} ${top + (i + 1) * step}h${w}`} />
        ))}
      </g>
    </g>
  );
}

export function GlassWindow({ className }: { className?: string }) {
  // The Hancock tapers, so its braces are measured along its sloping sides.
  const hancock = { l: 374, r: 444, tl: 389, tr: 429, top: 190 };
  const edge = (y: number) => {
    const t = (y - hancock.top) / (SHORE - hancock.top);
    return [hancock.tl + (hancock.l - hancock.tl) * t, hancock.tr + (hancock.r - hancock.tr) * t] as const;
  };
  const braces = Array.from({ length: 6 }, (_, i) => hancock.top + 8 + (i * (SHORE - hancock.top - 8)) / 5);

  return (
    <svg aria-hidden viewBox="0 0 480 780" preserveAspectRatio="xMidYMin slice" className={className}>
      <defs>
        <clipPath id="arch">
          <path d={`M20 780V${C.y}A${R} ${R} 0 0 1 460 ${C.y}V780Z`} />
        </clipPath>
      </defs>
      <rect width="480" height="780" fill={LEAD} />
      <g clipPath="url(#arch)" strokeLinejoin="round" stroke={LEAD}>
        <g strokeWidth="3">
          {Array.from({ length: 360 / STEP }, (_, i) => (
            <path
              key={i}
              d={`M${at(i * STEP, 112)}L${at(i * STEP, 460)}L${at((i + 1) * STEP, 460)}L${at((i + 1) * STEP, 112)}Z`}
              fill={RAYS[i % RAYS.length]}
            />
          ))}
        </g>
        <circle cx={C.x} cy={C.y} r="150" fill="none" stroke={GOLD} strokeWidth="9" />
        <circle cx={C.x} cy={C.y} r="156" fill="none" strokeWidth="3" />
        <circle cx={C.x} cy={C.y} r="144" fill="none" strokeWidth="3" />
        <circle cx={C.x} cy={C.y} r="114" fill="#faf5ea" strokeWidth="4" />

        <g strokeWidth="3.5">
          {/* The city behind */}
          <Tower x={14} w={34} top={352} fill="#5d9a6f" v={2} />
          <Tower x={172} w={26} top={318} fill="#5d9a6f" v={1} h={5} />
          <Tower x={272} w={26} top={296} fill="#2c7a5f" v={2} />
          <Tower x={334} w={30} top={302} fill="#5d9a6f" h={7} />
          <Tower x={438} w={30} top={338} fill="#2c7a5f" v={1} />

          {/* CNA Center, the red one */}
          <Tower x={50} w={34} top={286} fill="#8c2445" v={3} h={6} />

          {/* Willis Tower */}
          <path d="M112 166V92M138 166V92" stroke={LEAD} strokeWidth="6" />
          <path d="M112 160V96M138 160V96" stroke="#faf5ea" strokeWidth="2.4" strokeDasharray="9 7" />
          <Tower x={86} w={78} top={306} fill="#0e4d3a" v={5} />
          <Tower x={86} w={52} top={250} fill="#0e4d3a" v={3} />
          <Tower x={99} w={52} top={222} fill="#17614a" v={3} />
          <Tower x={99} w={52} top={166} fill="#17614a" v={3} />
          <g fill={GOLD} strokeWidth="2">
            <path d="M99 180h52v7H99zM99 226h52v7H99zM86 310h78v7H86zM86 372h78v7H86z" />
          </g>

          {/* Aon Center */}
          <Tower x={200} w={36} top={204} fill="#f3e6c4" v={5} />

          {/* Two Prudential Plaza */}
          <path d="M255 212V168" strokeWidth="5" />
          <path d={`M238 ${SHORE}V262l17-50 17 50v${SHORE - 262}Z`} fill="#a5355a" />
          <path d="M238 284l17-44 17 44M238 306l17-44 17 44M255 262V452" fill="none" strokeWidth="2" />

          <Corncob x={284} />
          <Corncob x={312} />

          {/* Wrigley Building and its clock */}
          <path d={`M341 ${SHORE}V372h5v-22l9-22 9 22v22h5v${SHORE - 372}Z`} fill="#faf5ea" />
          <path d="M355 328v-14" strokeWidth="4" />
          <circle cx="355" cy="366" r="7" fill="#dfc48a" strokeWidth="2.5" />
          <path d="M355 366v-4.5M355 366h3" strokeWidth="1.6" />
          <path d="M341 388h28M341 404h28M341 420h28M341 436h28" strokeWidth="1.6" />

          {/* 875 North Michigan */}
          <path d={`M400 ${hancock.top}V134M418 ${hancock.top}V134`} strokeWidth="6" />
          <path d={`M400 ${hancock.top - 6}V138M418 ${hancock.top - 6}V138`} stroke="#faf5ea" strokeWidth="2.4" strokeDasharray="9 7" />
          <path d={`M${hancock.l} ${SHORE}L${hancock.tl} ${hancock.top}H${hancock.tr}L${hancock.r} ${SHORE}Z`} fill="#561227" />
          <g stroke="#dfc48a" strokeWidth="2.6" fill="none">
            {braces.slice(0, -1).map((y, i) => {
              const [l, r] = edge(y);
              const [bl, br] = edge(braces[i + 1]!);
              return <path key={y} d={`M${l} ${y}L${br} ${braces[i + 1]}M${r} ${y}L${bl} ${braces[i + 1]}M${l} ${y}H${r}`} />;
            })}
          </g>
          <path d={`M${hancock.l} ${SHORE}L${hancock.tl} ${hancock.top}H${hancock.tr}L${hancock.r} ${SHORE}`} fill="none" />

          {/* Trees along the lakefront */}
          <path
            d={`M0 ${SHORE + 4}v-14q12-16 26-4 12-16 28-2 14-14 28 0 14-14 30 0 12-12 26 0 14-14 28 0 12-14 28 0 14-14 28 0 12-12 26 0 14-14 30 0 12-14 26 0 14-14 28 0 12-12 26 0 14-14 28 0 12-14 26 0 14-12 28 0 12-14 34 2v18Z`}
            fill="#2c7a5f"
          />
        </g>

        {/* Lake Michigan */}
        <g strokeWidth="4">
          <rect y={SHORE} width="480" height="340" fill="#c9ddd0" />
          <path d="M0 500c70-34 120 14 190-6 60-18 96-34 150-14 60 22 90 8 140-8v320H0Z" fill="#8fbfa6" />
          <path d="M0 566c60 26 120-38 200-34 70 4 90 44 160 34 50-8 80-30 120-26v260H0Z" fill="#4f9478" />
          <path d="M0 634c80-40 140 22 220 6 80-18 120-46 260 4v150H0Z" fill="#2c7a5f" />
          <path d="M0 706c70 24 130-30 220-20 90 12 130 26 260-18v130H0Z" fill="#17614a" />
        </g>
        {/* Whiplash crests */}
        <g fill="none" strokeLinecap="round" stroke={LEAD} strokeWidth="9">
          <path d="M-6 548c60 8 92-34 148-30 40 4 48 40 20 44-18 2-22-18-8-20" />
          <path d="M486 606c-60 4-96-40-156-30-42 8-46 46-16 48 18 0 20-20 6-20" />
          <path d="M-6 690c70 4 110-44 176-34 44 8 46 48 14 50-20 0-22-20-8-22" />
          <path d="M486 742c-66 6-104-36-166-26-40 8-42 42-14 44" />
        </g>
        <g fill="none" strokeLinecap="round" stroke="#faf5ea" strokeWidth="4">
          <path d="M-6 548c60 8 92-34 148-30 40 4 48 40 20 44-18 2-22-18-8-20" />
          <path d="M486 606c-60 4-96-40-156-30-42 8-46 46-16 48 18 0 20-20 6-20" />
          <path d="M-6 690c70 4 110-44 176-34 44 8 46 48 14 50-20 0-22-20-8-22" />
          <path d="M486 742c-66 6-104-36-166-26-40 8-42 42-14 44" />
        </g>
        {/* Sunlight on the water */}
        <path
          d="M196 474h88M216 487h48M226 520h52M206 534h34M232 590h40M214 603h30"
          stroke="#dfc48a"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      </g>
      <path d={`M20 790V${C.y}A${R} ${R} 0 0 1 460 ${C.y}V790`} fill="none" stroke={GOLD} strokeWidth="6" />
      <g fill="none" stroke="#dfc48a" strokeWidth="2.5" strokeLinecap="round">
        <path d="M14 150C10 80 44 22 112 16c26-2 30 26 10 28-14 0-14-16-2-18M14 200c-4-30 0-50 12-70" />
        <path d="M466 150C470 80 436 22 368 16c-26-2-30 26-10 28 14 0 14-16 2-18M466 200c4-30 0-50-12-70" />
      </g>
    </svg>
  );
}
