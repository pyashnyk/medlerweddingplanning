"use client";

import { useState } from "react";
import { chairBlock } from "@/lib/venue/geometry";
import { KINDS, SEATINGS, type Item, type Plan, type SeatGuest, type Seating } from "@/lib/venue/model";

function NumberField({
  label,
  value,
  min,
  max,
  step,
  onSave,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onSave: (n: number) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const finish = () => {
    const n = Number(typed);
    if (typed?.trim() && Number.isFinite(n)) {
      const clean = Math.min(max, Math.max(min, step === 1 ? Math.round(n) : n));
      if (clean !== value) onSave(clean);
    }
    setTyped(null);
  };
  return (
    <label className="text-sm font-semibold">
      {label}
      <input
        type="number"
        className="field mt-1 font-normal"
        min={min}
        max={max}
        step={step}
        value={typed ?? value}
        onChange={(e) => setTyped(e.target.value)}
        onBlur={finish}
        onKeyDown={(e) => e.key === "Enter" && finish()}
      />
    </label>
  );
}

export function Inspector({
  item,
  plan,
  guests,
  onChange,
  onRemove,
  onDuplicate,
  onUnseat,
  onClose,
}: {
  item: Item;
  plan: Plan;
  guests: Map<string, SeatGuest>;
  onChange: (i: Item) => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onUnseat: (guestId: string) => void;
  onClose: () => void;
}) {
  const [label, setLabel] = useState(item.label);
  const seated = plan.seats.filter((s) => s.tableId === item.id).sort((a, b) => a.seat - b.seat);
  const chairs = item.kind === "chairs";
  const block = (seats: number, rows: number) => onChange({ ...item, seats, rows, ...chairBlock(seats, rows) });

  return (
    <section className="rounded-xl border border-gold bg-white p-4" aria-label={`${item.label || KINDS[item.kind].label} details`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold text-emerald">{KINDS[item.kind].label}</h2>
        <button className="min-h-10 text-sm text-emerald underline underline-offset-4" onClick={onClose}>
          Done
        </button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <label className="col-span-2 text-sm font-semibold">
          Name
          <input
            className="field mt-1 font-normal"
            maxLength={60}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            onBlur={() => label.trim() !== item.label && onChange({ ...item, label: label.trim() })}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
        </label>
        {chairs ? (
          <>
            <NumberField label="Chairs per row" value={item.seats} min={1} max={40} step={1} onSave={(n) => block(n, item.rows)} />
            <NumberField label="Rows" value={item.rows} min={1} max={60} step={1} onSave={(n) => block(item.seats, n)} />
          </>
        ) : (
          <>
            <NumberField label="Length (ft)" value={item.w} min={0.5} max={200} step={0.5} onSave={(w) => onChange({ ...item, w })} />
            <NumberField label="Width (ft)" value={item.d} min={0.5} max={200} step={0.5} onSave={(d) => onChange({ ...item, d })} />
          </>
        )}
        {item.kind === "table" && (
          <>
            <NumberField label="Seats" value={item.seats} min={0} max={40} step={1} onSave={(seats) => onChange({ ...item, seats })} />
            <label className="text-sm font-semibold">
              Chairs on
              <select className="field mt-1 font-normal" value={item.seating} onChange={(e) => onChange({ ...item, seating: e.target.value as Seating })}>
                {SEATINGS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </>
        )}
        <NumberField label="Turned (degrees)" value={item.rot} min={0} max={359} step={1} onSave={(rot) => onChange({ ...item, rot })} />
        <button className="btn btn-quiet self-end" onClick={() => onChange({ ...item, rot: (item.rot + 90) % 360 })}>
          Turn 90°
        </button>
      </div>
      {item.kind === "table" && (
        <>
          <h3 className="mt-4 font-semibold">
            {seated.length} seated, {item.seats - seated.length} open
          </h3>
          <ul className="divide-y divide-cream-deep">
            {seated.map((s) => (
              <li key={s.guestId} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 break-words">
                  <span className="mr-2 tabular-nums text-ink-soft">{s.seat}</span>
                  {guests.get(s.guestId)?.name ?? "No longer on the guest list"}
                </span>
                <button
                  className="min-h-10 text-burgundy underline underline-offset-4"
                  aria-label={`Unseat ${guests.get(s.guestId)?.name ?? "guest"}`}
                  onClick={() => onUnseat(s.guestId)}
                >
                  Unseat
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <button className="btn btn-quiet" onClick={onDuplicate}>
          Duplicate
        </button>
        <button className="btn border-burgundy bg-white text-burgundy" onClick={onRemove}>
          Remove
        </button>
      </div>
    </section>
  );
}
