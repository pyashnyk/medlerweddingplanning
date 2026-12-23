"use client";

import type { PointerEvent as ReactPointerEvent, KeyboardEvent, Ref } from "react";
import { barRect, CHAIR, ROOM_SHAPES, seatSpots, type Problem } from "@/lib/venue/geometry";
import { KINDS, seatTotal, type Item, type Plan, type RoomName, type RoomSize, type SeatGuest } from "@/lib/venue/model";

const FILL: Record<string, string> = {
  table: "#ffffff",
  chairs: "transparent",
  cocktail: "#ffffff",
  dance: "#f3e3ba",
  dj: "#e4eee7",
  bar: "#e9d2d9",
  altar: "#f3e3ba",
};
const initials = (name: string) =>
  name
    .replace(/\(.*?\)/g, "")
    .trim()
    .split(/\s+/)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .filter((_, i, all) => i === 0 || i === all.length - 1)
    .join("");

export function RoomPlan({
  plan,
  room,
  size,
  guests,
  problems = [],
  selected,
  title,
  svgRef,
  onItemDown,
  onItemKey,
}: {
  plan: Plan;
  room: RoomName;
  size: RoomSize;
  guests: Map<string, SeatGuest>;
  problems?: Problem[];
  selected?: string | null;
  title: string;
  svgRef?: Ref<SVGSVGElement>;
  onItemDown?: (e: ReactPointerEvent<SVGGElement>, item: Item, seat: number | null) => void;
  onItemKey?: (e: KeyboardEvent<SVGGElement>, item: Item) => void;
}) {
  const { w, d } = size;
  const shape = ROOM_SHAPES[room];
  const bad = new Set(problems.flatMap((p) => p.ids));
  const bar = barRect(room, size);
  const barAt = bar[0]!;
  const barSize = { w: bar[2]!.x - barAt.x, d: bar[2]!.y - barAt.y };
  const pad = 3;
  const bySeat = new Map(plan.seats.map((s) => [`${s.tableId}:${s.seat}`, s.guestId]));

  return (
    <svg
      ref={svgRef}
      viewBox={`${-pad} ${-pad} ${w + pad * 2} ${d + pad * 2 + 2.5}`}
      className="block h-auto w-full select-none"
      role="group"
      aria-label={title}
    >
      <defs>
        <pattern id={`grid-${room.replace(" ", "")}`} width={5} height={5} patternUnits="userSpaceOnUse">
          <path d="M5 0H0V5" fill="none" stroke="#e6dcc6" strokeWidth={0.06} />
        </pattern>
      </defs>
      <rect width={w} height={d} fill="#fffdf8" />
      <rect width={w} height={d} fill={`url(#grid-${room.replace(" ", "")})`} />

      <rect x={barAt.x} y={barAt.y} width={barSize.w} height={barSize.d} rx={1.5} fill="#efe6d3" stroke="#23302b" strokeWidth={0.12} />
      <text
        x={barAt.x + barSize.w / 2}
        y={barAt.y + barSize.d / 2}
        transform={`rotate(${room === "Atrium" ? -90 : 90} ${barAt.x + barSize.w / 2} ${barAt.y + barSize.d / 2})`}
        textAnchor="middle"
        dominantBaseline="middle"
        className="font-display italic"
        fontSize={1.6}
        fill="#23302b"
      >
        {room} bar
      </text>

      <path
        d={`M0 0H${w}V${d}H0Z`}
        fill="none"
        stroke="#23302b"
        strokeWidth={0.3}
      />
      {shape.unknown === "bottom" && (
        <>
          <line x1={0.3} x2={w - 0.3} y1={d} y2={d} stroke="#fffdf8" strokeWidth={0.4} />
          <line x1={0} x2={w} y1={d} y2={d} stroke="#23302b" strokeWidth={0.2} strokeDasharray="0.4 0.6" />
          <text x={w / 2} y={d + 1.5} textAnchor="middle" fontSize={1} fill="#586660">
            {size.measured
              ? "Doors on this wall weren't in your drawing."
              : "This wall is a guess. It was cut off in your drawing."}
          </text>
        </>
      )}
      {shape.gaps.map((g) => {
        const flat = g.side === "top" || g.side === "bottom";
        const len = flat ? w : d;
        const [a, b] = [g.from * len, g.to * len];
        const fixed = g.side === "top" || g.side === "left" ? 0 : g.side === "bottom" ? d : w;
        const line = flat ? { x1: a, x2: b, y1: fixed, y2: fixed } : { x1: fixed, x2: fixed, y1: a, y2: b };
        const mid = (a + b) / 2;
        const out = g.side === "top" || g.side === "left" ? -1.1 : 1.3;
        return (
          <g key={`${g.side}${g.from}`}>
            <line {...line} stroke="#faf5ea" strokeWidth={0.5} />
            <line {...line} stroke="#b8923f" strokeWidth={0.25} strokeDasharray="0.8 0.5" />
            <text
              x={flat ? mid : fixed + out}
              y={flat ? fixed + out : mid}
              transform={flat ? undefined : `rotate(90 ${fixed + out} ${mid})`}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={1}
              fill="#586660"
            >
              {g.label}
            </text>
          </g>
        );
      })}

      {plan.items.map((i) => {
        const spots = seatSpots(i);
        const filled = plan.seats.filter((s) => s.tableId === i.id).length;
        const on = selected === i.id;
        const flagged = bad.has(i.id);
        const name = i.label || KINDS[i.kind].label;
        const upright = i.rot > 90 && i.rot <= 270 ? 180 : 0;
        const font = Math.min(1.1, Math.max(0.55, (i.w / Math.max(4, name.length)) * 1.6));
        return (
          <g
            key={i.id}
            transform={`translate(${i.x} ${i.y}) rotate(${i.rot})`}
            data-item={i.id}
            role={onItemDown ? "button" : undefined}
            tabIndex={onItemDown ? 0 : undefined}
            aria-pressed={onItemDown ? on : undefined}
            aria-label={
              i.kind === "table"
                ? `${name}, ${filled} of ${i.seats} seats filled`
                : i.kind === "chairs"
                  ? `${name}, ${seatTotal(i)} chairs`
                  : name
            }
            className={onItemDown ? "cursor-grab touch-none outline-none [&:focus-visible>.shape]:stroke-[#b8923f]" : ""}
            onPointerDown={
              onItemDown &&
              ((e) => {
                const seat = (e.target as Element).closest("[data-seat]")?.getAttribute("data-seat");
                onItemDown(e, i, seat ? Number(seat) : null);
              })
            }
            onKeyDown={onItemKey && ((e) => onItemKey(e, i))}
          >
            {spots.map((p, n) => {
              if (i.kind === "chairs") {
                return (
                  <rect key={n} x={p.x - 0.7} y={p.y - 0.7} width={1.4} height={1.4} rx={0.25} fill="#fff" stroke={flagged ? "#6e1a35" : "#0e4d3a"} strokeWidth={0.08} />
                );
              }
              const guestId = bySeat.get(`${i.id}:${n + 1}`);
              const guest = guestId ? guests.get(guestId) : undefined;
              const stale = guestId && (!guest || guest.status === "Declined");
              const fill = !guestId ? "#ffffff" : stale ? "#6e1a35" : guest!.status === "Pending" ? "#dfc48a" : "#0e4d3a";
              return (
                <g key={n} data-seat={n + 1}>
                  <title>{guestId ? (guest?.name ?? "No longer on the guest list") : `Seat ${n + 1}, open`}</title>
                  <circle cx={p.x} cy={p.y} r={CHAIR / 2 - 0.05} fill={fill} stroke={guestId ? fill : "#0e4d3a"} strokeWidth={0.08} strokeDasharray={guestId ? undefined : "0.2 0.15"} />
                  {guestId && (
                    <text
                      x={p.x}
                      y={p.y}
                      transform={`rotate(${-i.rot} ${p.x} ${p.y})`}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={0.62}
                      fontWeight={600}
                      fill={guest?.status === "Pending" && !stale ? "#23302b" : "#ffffff"}
                    >
                      {guest ? initials(guest.name) : "?"}
                    </text>
                  )}
                </g>
              );
            })}
            {i.kind === "cocktail" ? (
              <ellipse className="shape" rx={i.w / 2} ry={i.d / 2} fill={FILL.cocktail} stroke={flagged ? "#6e1a35" : on ? "#b8923f" : "#0e4d3a"} strokeWidth={on || flagged ? 0.3 : 0.14} />
            ) : (
              <rect
                className="shape"
                x={-i.w / 2}
                y={-i.d / 2}
                width={i.w}
                height={i.d}
                rx={0.2}
                fill={FILL[i.kind] ?? "#efe6d3"}
                fillOpacity={i.kind === "chairs" ? 0 : 1}
                pointerEvents="all"
                stroke={flagged ? "#6e1a35" : on ? "#b8923f" : i.kind === "chairs" ? "#cfc4ab" : "#0e4d3a"}
                strokeWidth={on || flagged ? 0.3 : 0.14}
              />
            )}
            {i.kind !== "chairs" && (
              <text
                transform={`rotate(${upright})`}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={i.kind === "cocktail" ? 0.6 : font}
                fontWeight={600}
                fill="#23302b"
                pointerEvents="none"
              >
                {i.kind === "cocktail" ? (/\d+$/.exec(name)?.[0] ?? "") : i.kind === "table" && i.w >= 5 && i.seats ? `${name}  ${filled}/${i.seats}` : name}
              </text>
            )}
          </g>
        );
      })}

      <g transform={`translate(0 ${d + 3.4})`} stroke="#23302b" strokeWidth={0.12} fill="none">
        <path d="M0 -0.4V0H10V-0.4M5 0V-0.3" />
        <text x={10.6} y={0} fontSize={1} fill="#586660" stroke="none" dominantBaseline="middle">
          10 ft{size.measured ? "" : ", approximate"}
        </text>
      </g>
    </svg>
  );
}
