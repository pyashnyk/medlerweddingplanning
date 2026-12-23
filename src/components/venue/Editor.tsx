"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent } from "react";
import { saveAsNew, savePlan } from "@/app/venue-actions";
import { findProblems, findSpot, makeItem, nextTableNumber } from "@/lib/venue/geometry";
import {
  assign,
  dropLostSeats,
  KINDS,
  stats,
  type Item,
  type Kind,
  type Layout,
  type Plan,
  type RoomSize,
  type SeatGuest,
} from "@/lib/venue/model";
import { useReady } from "../useReady";
import { Inspector } from "./Inspector";
import { RoomPlan } from "./RoomPlan";
import { SeatingPanel } from "./SeatingPanel";

const SNAP = 0.5;
const snap = (n: number) => Math.round(n / SNAP) * SNAP;
const LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const newItemId = () =>
  `I-${Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => LETTERS[b % LETTERS.length]).join("")}`;

type Conflict = { savedBy: string; savedAt: string; version: string };

export function Editor({ layout, size, guests }: { layout: Layout; size: RoomSize; guests: SeatGuest[] }) {
  const router = useRouter();
  const ready = useReady();
  const [plan, setPlan] = useState(layout.plan);
  const [past, setPast] = useState<Plan[]>([]);
  const [future, setFuture] = useState<Plan[]>([]);
  const [saved, setSaved] = useState(layout.plan);
  const [version, setVersion] = useState(layout.version);
  const [selected, setSelected] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [copyName, setCopyName] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [saving, start] = useTransition();
  const svg = useRef<SVGSVGElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ item: Item; seat: number | null; dx: number; dy: number; x0: number; y0: number; moved: boolean; before: Plan } | null>(null);

  const dirty = plan !== saved;
  const byId = useMemo(() => new Map(guests.map((g) => [g.id, g])), [guests]);
  const problems = useMemo(() => findProblems(plan.items, layout.room, size), [plan.items, layout.room, size]);
  const sum = useMemo(() => stats(plan, guests), [plan, guests]);
  const current = plan.items.find((i) => i.id === selected) ?? null;

  const commit = useCallback(
    (next: Plan, before: Plan = plan) => {
      setPast((p) => [...p.slice(-99), before]);
      setFuture([]);
      setPlan(next);
      setNotice(null);
    },
    [plan],
  );
  const undo = () => {
    const prev = past.at(-1);
    if (!prev) return;
    setPast(past.slice(0, -1));
    setFuture([plan, ...future]);
    setPlan(prev);
  };
  const redo = () => {
    const next = future[0];
    if (!next) return;
    setFuture(future.slice(1));
    setPast([...past, plan]);
    setPlan(next);
  };

  // On a phone the whole room would be too small to touch, so start zoomed in.
  useEffect(() => {
    const width = box.current?.clientWidth ?? 0;
    if (width) setZoom(Math.min(4, Math.max(1, Math.round((9 * (size.w + 6) * 4) / width) / 4)));
  }, [size.w]);

  // Stops the page scrolling under a finger that's dragging a table.
  useEffect(() => {
    const el = box.current;
    const hold = (e: TouchEvent) => drag.current && e.cancelable && e.preventDefault();
    el?.addEventListener("touchmove", hold, { passive: false });
    return () => el?.removeEventListener("touchmove", hold);
  }, []);

  // Leaving with unsaved work asks first.
  useEffect(() => {
    if (!dirty) return;
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    const click = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.("a[href]");
      if (link && !window.confirm("Leave without saving this layout?")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);

  const toFeet = (e: { clientX: number; clientY: number }) => {
    const m = svg.current!.getScreenCTM()!.inverse();
    return { x: e.clientX * m.a + e.clientY * m.c + m.e, y: e.clientX * m.b + e.clientY * m.d + m.f };
  };

  const place = (table: Item, seat?: number) => {
    const { plan: next, left } = assign(plan, table, picked, seat);
    commit(next);
    setPicked(left);
    if (left.length) setNotice({ tone: "bad", text: `${table.label} is full. ${left.length} still to seat.` });
  };

  const onItemDown = (e: PointerEvent<SVGGElement>, item: Item, seat: number | null) => {
    if (!ready || e.button !== 0) return;
    const p = toFeet(e);
    drag.current = { item, seat, dx: item.x - p.x, dy: item.y - p.y, x0: p.x, y0: p.y, moved: false, before: plan };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    const s = drag.current;
    if (!s) return;
    const p = toFeet(e);
    if (!s.moved && Math.hypot(p.x - s.x0, p.y - s.y0) < 0.4) return;
    s.moved = true;
    const x = Math.min(size.w, Math.max(0, snap(p.x + s.dx)));
    const y = Math.min(size.d, Math.max(0, snap(p.y + s.dy)));
    setPlan((now) => ({ ...now, items: now.items.map((i) => (i.id === s.item.id ? { ...i, x, y } : i)) }));
  };
  const onUp = (e: PointerEvent) => {
    const s = drag.current;
    drag.current = null;
    if (!s) return;
    if (e.type === "pointercancel") return setPlan(s.before);
    setSelected(s.item.id);
    if (s.moved) {
      setPast((p) => [...p.slice(-99), s.before]);
      setFuture([]);
      return;
    }
    if (s.item.kind !== "table") return;
    if (picked.length) return place(s.item, s.seat ?? undefined);
    const there = plan.seats.find((x) => x.tableId === s.item.id && x.seat === s.seat);
    if (there && byId.has(there.guestId)) setPicked([there.guestId]);
  };

  const change = (item: Item) =>
    commit(dropLostSeats({ ...plan, items: plan.items.map((i) => (i.id === item.id ? item : i)) }));
  const remove = (id: string) => {
    commit(dropLostSeats({ ...plan, items: plan.items.filter((i) => i.id !== id) }));
    setSelected(null);
  };
  const add = (kind: Kind, from?: Item) => {
    const label =
      kind === "table"
        ? `Table ${nextTableNumber(plan.items)}`
        : kind === "cocktail"
          ? `Cocktail ${1 + plan.items.filter((i) => i.kind === "cocktail").length}`
          : (from?.label ?? KINDS[kind].label);
    const item = from ? { ...from, id: newItemId(), label } : makeItem(newItemId(), kind, label, 0, 0);
    const spot = findSpot(item, plan.items, layout.room, size, 1);
    commit({ ...plan, items: [...plan.items, { ...item, ...(spot ?? { x: size.w / 2, y: size.d / 2 }) }] });
    setSelected(item.id);
    if (!spot) setNotice({ tone: "bad", text: "There's no clear space left, so it's in the middle of the room." });
  };

  const onItemKey = (e: KeyboardEvent<SVGGElement>, item: Item) => {
    const step = e.shiftKey ? 2 : SNAP;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (move) {
      e.preventDefault();
      change({ ...item, x: Math.min(size.w, Math.max(0, item.x + move[0]!)), y: Math.min(size.d, Math.max(0, item.y + move[1]!)) });
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setSelected(item.id);
      if (item.kind === "table" && picked.length) place(item);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remove(item.id);
    } else if (e.key.toLowerCase() === "r") change({ ...item, rot: (item.rot + 15) % 360 });
  };

  const offline = { ok: false, reason: "blocked", message: "You seem to be offline. Your layout is still here, so try again." } as const;
  const save = (base = version) =>
    start(async () => {
      const sent = plan;
      const r = await savePlan(layout.id, base, sent).catch(() => offline);
      if (r.ok) {
        setSaved(sent);
        setVersion(r.version);
        setConflict(null);
        setNotice(r.warning ? { tone: "bad", text: r.warning } : { tone: "ok", text: "Layout saved" });
      } else if (r.reason === "conflict") {
        setNotice(null);
        setConflict(r);
      } else setNotice({ tone: "bad", text: r.message });
    });
  const copy = (name: string) =>
    start(async () => {
      const r = await saveAsNew(name, layout.room, plan).catch(() => offline);
      if (r.ok) {
        setSaved(plan);
        router.push(`/venue/${r.id}`);
      } else setNotice({ tone: "bad", text: r.reason === "blocked" ? r.message : "Try again." });
    });

  return (
    <fieldset disabled={!ready} className="min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/venue" className="text-sm font-semibold text-emerald underline underline-offset-4">
            All layouts
          </Link>
          <h1 className="font-display text-4xl font-semibold text-emerald">{layout.name}</h1>
          <p className="text-sm text-ink-soft">
            {layout.room}, {size.w} × {size.d} ft
            {!size.measured && <strong className="text-burgundy"> Approximate: not to scale</strong>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-quiet" onClick={undo} disabled={!past.length}>
            Undo
          </button>
          <button className="btn btn-quiet" onClick={redo} disabled={!future.length}>
            Redo
          </button>
          <button className="btn btn-quiet" onClick={() => setCopyName(copyName === null ? `${layout.name} B` : null)}>
            Save as new
          </button>
          <button className="btn btn-primary" onClick={() => save()} disabled={!dirty || saving}>
            {saving ? "Saving…" : dirty ? "Save layout" : "Saved"}
          </button>
        </div>
      </div>

      {copyName !== null && (
        <form
          className="mt-4 flex flex-wrap items-end gap-3 rounded-xl border border-gold/60 bg-white p-4"
          onSubmit={(e) => {
            e.preventDefault();
            copy(copyName);
          }}
        >
          <label className="text-sm font-semibold">
            Name for the new layout
            <input className="field mt-1 font-normal" required maxLength={50} value={copyName} onChange={(e) => setCopyName(e.target.value)} />
          </label>
          <button className="btn btn-primary" disabled={saving}>
            Create
          </button>
          <p className="basis-full text-sm text-ink-soft">
            It gets its own tab. &quot;{layout.name}&quot; stays as it was last saved.
          </p>
        </form>
      )}

      {conflict && (
        <div role="alert" className="mt-4 border-l-4 border-burgundy bg-burgundy-wash p-4">
          <p className="font-semibold text-burgundy">This layout changed after you opened it. Nothing was saved.</p>
          <p className="mt-1 text-sm">
            Last saved on the site by {conflict.savedBy || "someone"}
            {conflict.savedAt && `, ${new Date(conflict.savedAt).toLocaleString()}`}. It may also have been edited in the
            sheet.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button className="btn btn-primary" onClick={() => setCopyName(`${layout.name} B`)}>
              Save mine as new
            </button>
            <button
              className="btn btn-quiet"
              onClick={() => {
                setSaved(plan);
                window.setTimeout(() => window.location.reload());
              }}
            >
              Load the newer one
            </button>
            <button className="btn btn-quiet" onClick={() => save(conflict.version)}>
              Replace it with mine
            </button>
          </div>
        </div>
      )}

      {layout.issues.length > 0 && (
        <div role="alert" className="mt-4 border-l-4 border-burgundy bg-white p-4 text-sm">
          <p className="font-semibold text-burgundy">Part of this tab can&apos;t be read, so you can&apos;t save over it.</p>
          <ul className="mt-1 list-disc pl-5">
            {layout.issues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <button className="btn btn-primary" onClick={() => add("table")}>
              Add table
            </button>
            <select
              className="field w-auto"
              aria-label="Add another item"
              value=""
              onChange={(e) => e.target.value && add(e.target.value as Kind)}
            >
              <option value="">Add something else</option>
              {Object.entries(KINDS)
                .filter(([k]) => k !== "table")
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
            </select>
            <div className="ml-auto flex items-center gap-1">
              <button className="btn btn-quiet px-3" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(Math.max(1, zoom - 0.5))}>
                −
              </button>
              <button className="btn btn-quiet px-3" aria-label="Zoom in" disabled={zoom >= 4} onClick={() => setZoom(Math.min(4, zoom + 0.5))}>
                +
              </button>
            </div>
          </div>
          {picked.length > 0 && (
            <p className="mb-3 flex flex-wrap items-center gap-3 bg-emerald px-4 py-2 text-sm text-white" role="status">
              Choose a table or seat for {picked.length === 1 ? byId.get(picked[0]!)?.name : `${picked.length} guests`}.
              <button className="min-h-10 font-semibold underline underline-offset-4" onClick={() => setPicked([])}>
                Cancel
              </button>
            </p>
          )}
          <div
            ref={box}
            className="max-h-[75vh] overflow-auto border border-gold/60 bg-cream"
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <div style={{ width: `${zoom * 100}%` }}>
              <RoomPlan
                plan={plan}
                room={layout.room}
                size={size}
                guests={byId}
                problems={problems}
                selected={selected}
                title={`${layout.name} floor plan`}
                svgRef={svg}
                onItemDown={onItemDown}
                onItemKey={onItemKey}
              />
            </div>
          </div>
          <p className="mt-2 text-sm text-ink-soft">
            Drag to move. Everything snaps to half a foot, and each grid square is 5 ft.
          </p>
          {problems.length > 0 && (
            <div className="mt-4 border-l-4 border-burgundy bg-white p-4">
              <h2 className="font-semibold text-burgundy">
                {problems.length} {problems.length === 1 ? "thing" : "things"} to check
              </h2>
              <ul className="mt-1 max-h-48 list-disc overflow-auto pl-5 text-sm">
                {problems.map((p) => (
                  <li key={p.text + p.ids.join()}>{p.text}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="space-y-6">
          {current && (
            <Inspector
              key={current.id}
              item={current}
              plan={plan}
              guests={byId}
              onChange={change}
              onRemove={() => remove(current.id)}
              onDuplicate={() => add(current.kind, current)}
              onUnseat={(id) => commit({ ...plan, seats: plan.seats.filter((s) => s.guestId !== id) })}
              onClose={() => setSelected(null)}
            />
          )}
          <SeatingPanel
            sum={sum}
            plan={plan}
            guests={guests}
            picked={picked}
            onPick={setPicked}
            onUnseat={(ids) => commit({ ...plan, seats: plan.seats.filter((s) => !ids.includes(s.guestId)) })}
          />
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className={`fixed inset-x-4 bottom-4 mx-auto w-fit max-w-lg rounded px-4 py-3 text-sm text-white shadow-lg ${notice.tone === "bad" ? "bg-burgundy" : "bg-emerald-deep"}`}
        >
          <span>{notice.text}</span>
          <button className="ml-4 font-semibold underline underline-offset-4" onClick={() => setNotice(null)}>
            Close
          </button>
        </div>
      )}
    </fieldset>
  );
}
