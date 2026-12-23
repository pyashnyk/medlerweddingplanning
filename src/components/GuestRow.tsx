"use client";

import { useRef, useState } from "react";
import { readRsvp, RSVPS, type Field, type Guest, type Household, type Rsvp } from "@/lib/guests/model";
import type { RowConflict } from "./GuestList";

const CHOSEN: Record<Rsvp, string> = {
  Pending: "has-checked:bg-gold-light has-checked:text-ink",
  Attending: "has-checked:bg-emerald has-checked:text-white",
  Declined: "has-checked:bg-burgundy has-checked:text-white",
};
const LABEL: Record<Field, string> = {
  rsvp: "RSVP",
  meal: "meal",
  dietary: "dietary needs",
  householdId: "household",
};

export function GuestRow({
  guest,
  meals,
  households,
  conflicts,
  onSave,
  onKeepTheirs,
}: {
  guest: Guest;
  meals: string[];
  households: Household[];
  conflicts: RowConflict[];
  onSave: (field: Field, from: string, to: string) => void;
  onKeepTheirs: (field: Field) => void;
}) {
  const [moving, setMoving] = useState(false);
  const rsvp = readRsvp(guest.rsvp) ?? "Pending";
  const attending = rsvp === "Attending";
  const show = (field: Field, value: string) =>
    field === "householdId"
      ? (households.find((h) => h.id === value)?.name ?? "No household")
      : value || "blank";

  return (
    <li className="p-4">
      <div className="grid items-center gap-3 lg:grid-cols-[minmax(0,1.3fr)_17rem_10rem_minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <p className="break-words font-semibold">{guest.name}</p>
          <p className="text-sm text-ink-soft">
            {[guest.category, guest.under21 && "Under 21"].filter(Boolean).join(", ")}
          </p>
        </div>
        <fieldset className="flex rounded border border-[#cfc4ab]">
          <legend className="sr-only">RSVP for {guest.name}</legend>
          {RSVPS.map((r) => (
            <label
              key={r}
              className={`flex min-h-10 flex-1 items-center justify-center px-2 text-sm has-checked:font-semibold has-focus-visible:outline-2 has-focus-visible:outline-gold ${CHOSEN[r]}`}
            >
              <input
                type="radio"
                className="sr-only"
                name={`rsvp-${guest.id}`}
                checked={rsvp === r}
                onChange={() => onSave("rsvp", guest.rsvp, r)}
              />
              {r}
            </label>
          ))}
        </fieldset>
        <select
          className="field"
          aria-label={`Meal for ${guest.name}`}
          disabled={!attending}
          value={guest.meal}
          onChange={(e) => onSave("meal", guest.meal, e.target.value)}
        >
          <option value="">{attending ? "Choose a meal" : "No meal"}</option>
          {guest.meal && !meals.includes(guest.meal) && <option value={guest.meal}>{guest.meal} (not on list)</option>}
          {meals.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <DietaryInput guest={guest} onSave={(from, to) => onSave("dietary", from, to)} />
        <button
          className="min-h-10 justify-self-start text-sm text-emerald underline underline-offset-4"
          aria-expanded={moving}
          aria-label={`Move ${guest.name} to another household`}
          onClick={() => setMoving(!moving)}
        >
          Move
        </button>
      </div>
      {moving && (
        <label className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          Household
          <select
            className="field sm:max-w-md"
            value={households.some((h) => h.id === guest.householdId) ? guest.householdId : ""}
            onChange={(e) => {
              setMoving(false);
              onSave("householdId", guest.householdId, e.target.value);
            }}
          >
            <option value="">No household</option>
            {households.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {conflicts.map((c) => (
        <div key={c.field} role="alert" className="mt-3 bg-burgundy-wash p-3 text-sm">
          <p>
            The {LABEL[c.field]} for {guest.name} is now <strong>{show(c.field, c.theirs)}</strong> in the sheet. You
            chose <strong>{show(c.field, c.yours)}</strong>, which wasn&apos;t saved.
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            <button className="btn btn-quiet" onClick={() => onKeepTheirs(c.field)}>
              Keep the sheet&apos;s
            </button>
            <button className="btn btn-primary" onClick={() => onSave(c.field, c.theirs, c.yours)}>
              Replace with mine
            </button>
          </div>
        </div>
      ))}
    </li>
  );
}

function DietaryInput({ guest, onSave }: { guest: Guest; onSave: (from: string, to: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  // What was on screen when typing began, so a refresh midway can't hide a newer change.
  const from = useRef("");
  return (
    <input
      className="field"
      placeholder="Dietary needs"
      aria-label={`Dietary needs for ${guest.name}`}
      maxLength={500}
      value={typed ?? guest.dietary}
      onChange={(e) => {
        if (typed === null) from.current = guest.dietary;
        setTyped(e.target.value);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setTyped(null);
      }}
      onBlur={() => {
        if (typed !== null && typed.trim() !== from.current) onSave(from.current, typed.trim());
        setTyped(null);
      }}
    />
  );
}
