"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { saveGuests, type GuestEdit } from "@/app/actions";
import { readRsvp, RSVPS, totals, type Field, type Guest, type GuestData, type Rsvp } from "@/lib/guests/model";
import { AddGuest } from "./AddGuest";
import { GuestRow } from "./GuestRow";
import { MealChoices } from "./MealChoices";
import { TotalsPanel } from "./TotalsPanel";

export type RowConflict = { field: Field; theirs: string; yours: string };
const COLUMN_FIELD: Record<string, Field> = {
  RSVP: "rsvp",
  Meal: "meal",
  "Dietary Needs": "dietary",
  "Household ID": "householdId",
};
const noSubscription = () => () => {};
const status = (g: Guest): Rsvp => readRsvp(g.rsvp) ?? "Pending";

export function GuestList({ data }: { data: GuestData }) {
  const router = useRouter();
  const [saving, start] = useTransition();
  // False until the page's scripts are running. A tap before then would look
  // selected without being saved, so the controls stay disabled.
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  const [drafts, setDrafts] = useState<Record<string, Partial<Record<Field, string>>>>({});
  const [conflicts, setConflicts] = useState<Record<string, RowConflict[]>>({});
  const [notice, setNotice] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"All" | Rsvp>("All");
  const [panel, setPanel] = useState<"add" | "meals" | null>(null);

  // Coming back to the tab picks up edits made in the sheet meanwhile.
  useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);

  const guests = useMemo(() => data.guests.map((g) => ({ ...g, ...drafts[g.id] })), [data.guests, drafts]);
  const sum = totals(guests, data.meals);

  const save = (edits: GuestEdit[]) => {
    const ids = [...new Set(edits.map((e) => e.id))];
    setNotice(null);
    setConflicts((c) => Object.fromEntries(Object.entries(c).filter(([id]) => !ids.includes(id))));
    setDrafts((d) => {
      const next = { ...d };
      for (const e of edits) next[e.id] = { ...next[e.id], [e.field]: e.to };
      return next;
    });
    start(async () => {
      let result: Awaited<ReturnType<typeof saveGuests>>;
      try {
        result = await saveGuests(edits);
      } catch {
        result = { ok: false, reason: "blocked", message: "You seem to be offline. That change wasn't confirmed." };
      }
      start(() => {
        setDrafts((d) => {
          const next = { ...d };
          for (const e of edits) {
            const row = { ...next[e.id] };
            if (row[e.field] === e.to) delete row[e.field];
            next[e.id] = row;
          }
          return next;
        });
        if (result.ok) {
          setNotice(result.warning ? { tone: "bad", text: result.warning } : { tone: "ok", text: "Saved" });
        } else {
          if (result.reason === "blocked") {
            setNotice({ tone: "bad", text: result.message });
          } else {
            // Shown in the guest's own row, next to the choice to make.
            const byGuest: Record<string, RowConflict[]> = {};
            for (const c of result.conflicts) {
              (byGuest[c.id] ??= []).push({ field: COLUMN_FIELD[c.column]!, theirs: c.theirs, yours: c.yours });
            }
            setConflicts((old) => ({ ...old, ...byGuest }));
          }
          router.refresh();
        }
      });
    });
  };

  const q = query.trim().toLowerCase();
  const names = new Map(data.households.map((h) => [h.id, h.name]));
  const shown = guests.filter(
    (g) =>
      conflicts[g.id]?.length ||
      ((filter === "All" || status(g) === filter) &&
      (!q || g.name.toLowerCase().includes(q) || (names.get(g.householdId) ?? "").toLowerCase().includes(q))),
  );
  const groups = [
    ...data.households.map((h) => ({ ...h, members: shown.filter((g) => g.householdId.trim() === h.id) })),
    { id: "", name: "No household yet", members: shown.filter((g) => !names.has(g.householdId.trim())) },
  ].filter((g) => g.members.length);

  return (
    <fieldset disabled={!ready} className="min-w-0">
      <h1 className="sr-only">Guests</h1>
      <TotalsPanel sum={sum} />

      {data.issues.length > 0 && (
        <details className="mt-6 border-l-4 border-burgundy bg-white p-4">
          <summary className="cursor-pointer font-semibold text-burgundy">
            {data.issues.length} {data.issues.length === 1 ? "row needs" : "rows need"} attention in the sheet
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {data.issues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
          <a href="/setup" className="btn btn-quiet mt-3">
            Open setup
          </a>
        </details>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <input
          type="search"
          className="field sm:max-w-64"
          placeholder="Find a guest or household"
          aria-label="Find a guest or household"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          className="field w-auto"
          aria-label="Show"
          value={filter}
          onChange={(e) => setFilter(e.target.value as "All" | Rsvp)}
        >
          <option value="All">All replies</option>
          {RSVPS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <div className="flex gap-3 sm:ml-auto">
          <button
            className="btn btn-quiet"
            aria-expanded={panel === "meals"}
            onClick={() => setPanel(panel === "meals" ? null : "meals")}
          >
            Meal choices
          </button>
          <button
            className="btn btn-primary"
            aria-expanded={panel === "add"}
            onClick={() => setPanel(panel === "add" ? null : "add")}
          >
            Add guest
          </button>
        </div>
      </div>

      {panel === "add" && <AddGuest households={data.households} onDone={() => setPanel(null)} />}
      {panel === "meals" && (
        <MealChoices key={data.mealsRaw} meals={data.meals} raw={data.mealsRaw} onDone={() => setPanel(null)} />
      )}

      {groups.length === 0 && <p className="mt-10 text-ink-soft">No guests match. Clear the search or filter.</p>}
      {groups.map((group) => {
        const pending = group.members.filter((g) => status(g) === "Pending");
        return (
          <section key={group.id || "none"} className="mt-8" aria-label={group.name}>
            <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 border-b border-gold">
              <h2 className="font-display text-xl font-semibold text-emerald">{group.name}</h2>
              {group.id && pending.length > 1 && (
                <button
                  className="min-h-10 text-sm font-semibold text-emerald underline underline-offset-4"
                  onClick={() =>
                    save(pending.map((g) => ({ id: g.id, field: "rsvp", from: g.rsvp, to: "Attending" })))
                  }
                >
                  Mark {pending.length} pending as attending
                </button>
              )}
            </div>
            <ul className="divide-y divide-cream-deep bg-white">
              {group.members.map((g) => (
                <GuestRow
                  key={g.id}
                  guest={g}
                  meals={data.meals}
                  households={data.households}
                  conflicts={conflicts[g.id] ?? []}
                  onSave={(field, from, to) => save([{ id: g.id, field, from, to }])}
                  onKeepTheirs={(field) =>
                    setConflicts((c) => ({ ...c, [g.id]: (c[g.id] ?? []).filter((x) => x.field !== field) }))
                  }
                />
              ))}
            </ul>
          </section>
        );
      })}

      <div
        role="status"
        className={`fixed inset-x-4 bottom-4 mx-auto w-fit max-w-lg rounded px-4 py-3 text-sm shadow-lg ${
          !saving && !notice ? "hidden" : !saving && notice?.tone === "bad" ? "bg-burgundy text-white" : "bg-emerald-deep text-white"
        }`}
      >
        <span>{saving ? "Saving…" : notice?.text}</span>
        {!saving && notice && (
          <button className="ml-4 font-semibold underline underline-offset-4" onClick={() => setNotice(null)}>
            Close
          </button>
        )}
      </div>
    </fieldset>
  );
}
