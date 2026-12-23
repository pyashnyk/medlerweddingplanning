/** A whiplash vine in the header, on wide screens where it stays clear of the links. */
export function HeaderVine() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 420 120"
      preserveAspectRatio="xMaxYMid meet"
      className="pointer-events-none absolute inset-y-1 right-[max(7rem,calc(50%-29rem))] hidden h-[calc(100%-0.5rem)] w-64 opacity-70 lg:block"
      fill="none"
      strokeLinecap="round"
    >
      <g stroke="#dfc48a">
        <path strokeWidth="2.2" d="M20 124C80 60 150 118 214 74s88-66 150-34c30 16 24 48-2 46-16-2-16-20-2-22" />
        <path strokeWidth="1.5" d="M118 92c10-34 40-52 66-44 18 6 14 26-2 24M246 52c4-24 20-40 42-46M300 34c18 22 20 50 2 88" />
      </g>
      <g fill="#1f7257">
        <path d="M150 90c14-20 38-22 54-12-14 16-38 20-54 12zM262 38c-18-6-26-22-22-38 16 4 26 20 22 38zM312 66c16-10 34-6 42 6-16 8-32 6-42-6z" />
      </g>
      <g fill="#a33a58">
        <path d="M288 8c-10-4-14-14-10-24 8 4 12 14 10 24zM288 8c0-10 8-18 18-18-1 10-8 17-18 18zM182 72c-8-2-12-9-10-16 7 1 11 8 10 16zM182 72c2-8 9-12 16-10-2 7-8 11-16 10z" />
      </g>
    </svg>
  );
}
