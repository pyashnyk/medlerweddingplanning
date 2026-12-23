"use server";

import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/access";
import {
  BUDGET_ID,
  BUDGET_TAB,
  LINE_COLUMNS,
  PAYMENT_TAB,
  PAYMENT_TYPES,
  STATUSES,
  type LineField,
  type PaymentType,
  type Status,
} from "@/lib/budget/model";
import { addPayment, type NewPayment } from "@/lib/budget/payments";
import { applyBudgetSetup, type BudgetChoices } from "@/lib/budget/setup";
import { isIsoDay, isoToSerial, today } from "@/lib/dates";
import { addGuest, type NewGuest } from "@/lib/guests/add";
import {
  FIELD_COLUMNS,
  GUEST_TAB,
  HOUSEHOLD_ID,
  HOUSEHOLD_TAB,
  MEALS_KEY,
  parseMeals,
  RSVPS,
  SETTINGS_TAB,
  type Field,
} from "@/lib/guests/model";
import { applySetup } from "@/lib/guests/setup";
import { saveEdits, rowsWithId, type Edit, type SaveResult } from "@/lib/sheet/safe-save";
import { getGateway, resetSample } from "@/lib/store";

export type GuestEdit = { id: string; field: Field; from: string; to: string };

const invalid = (message: string): SaveResult => ({ ok: false, reason: "blocked", message });
const isText = (v: unknown, max = 500): v is string => typeof v === "string" && v.length <= max;

async function attempt(work: () => Promise<SaveResult>): Promise<SaveResult> {
  try {
    const result = await work();
    revalidatePath("/", "layout");
    return result;
  } catch (error) {
    console.error("Save failed", error instanceof Error ? error.message : "");
    return invalid("The save didn't finish, and it may or may not have reached the sheet. Reload to check.");
  }
}

export async function saveGuests(edits: GuestEdit[]): Promise<SaveResult> {
  const viewer = await requireViewer();
  if (!Array.isArray(edits) || edits.length === 0 || edits.length > 50) return invalid("Nothing to save.");
  for (const e of edits) {
    if (!isText(e?.id, 40) || !isText(e.from, 5000) || !isText(e.to) || !Object.hasOwn(FIELD_COLUMNS, e.field)) {
      return invalid("That change isn't valid.");
    }
    if (e.field === "rsvp" && !(RSVPS as readonly string[]).includes(e.to)) return invalid("Unknown RSVP.");
  }
  return attempt(async () => {
    const gateway = await getGateway();
    const targets = [...new Set(edits.filter((e) => e.field === "householdId" && e.to).map((e) => e.to))];
    if (targets.length) {
      const tab = (await gateway.read([HOUSEHOLD_TAB])).get(HOUSEHOLD_TAB);
      if (!tab || targets.some((id) => rowsWithId(tab, HOUSEHOLD_ID, id).length !== 1)) {
        return invalid("That household is no longer in the sheet. Reload and try again.");
      }
    }
    return saveEdits(
      gateway,
      edits.map((e) => ({
        tab: GUEST_TAB,
        idColumn: "Guest ID",
        id: e.id,
        column: FIELD_COLUMNS[e.field],
        from: e.from,
        to: e.to,
      })),
      viewer.name,
    );
  });
}

export async function saveMeals(from: string, meals: string[]): Promise<SaveResult> {
  const viewer = await requireViewer();
  if (!isText(from, 5000) || !Array.isArray(meals) || meals.length > 20 || !meals.every((m) => isText(m, 60))) {
    return invalid("That list isn't valid.");
  }
  const list = parseMeals(meals.map((m) => m.replaceAll("|", "/")).join("|"));
  if (!list.length) return invalid("Keep at least one meal choice.");
  return attempt(async () =>
    saveEdits(
      await getGateway(),
      [{ tab: SETTINGS_TAB, idColumn: "Setting", id: MEALS_KEY, column: "Value", from, to: list.join(" | ") }],
      viewer.name,
    ),
  );
}

export async function createGuest(guest: NewGuest): Promise<SaveResult> {
  const viewer = await requireViewer();
  if (
    !isText(guest?.name, 120) ||
    !isText(guest.category, 80) ||
    !["Bride", "Groom"].includes(guest.side) ||
    typeof guest.under21 !== "boolean" ||
    !isText(guest.household, 40)
  ) {
    return invalid("Check the new guest's details.");
  }
  return attempt(async () => addGuest(await getGateway(), guest, viewer.name));
}

export async function runSetup(
  choices: Record<number, number | null>,
  fingerprint: string,
): Promise<SaveResult> {
  const viewer = await requireViewer();
  if (typeof choices !== "object" || choices === null || !isText(fingerprint, 64)) return invalid("Reload and try again.");
  return attempt(async () => applySetup(await getGateway(), choices, fingerprint, viewer.name));
}

export async function resetSampleData(kind: "ready" | "raw"): Promise<void> {
  await requireViewer();
  await resetSample(kind === "raw" ? "raw" : "ready");
  revalidatePath("/", "layout");
}

const isAmount = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 10_000_000 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const isDayOrNull = (v: unknown): v is string | null => v === null || isIsoDay(v);
const dayInput = (v: string | null) => (v ? ({ num: isoToSerial(v), format: "date" } as const) : "");

export type LineEdit = { field: LineField; from: string; to: number | string | null };

export async function saveLine(id: string, edits: LineEdit[]): Promise<SaveResult> {
  const viewer = await requireViewer();
  if (!isText(id, 40) || !Array.isArray(edits) || !edits.length || edits.length > 4) return invalid("Nothing to save.");
  const out: Edit[] = [];
  for (const e of edits) {
    if (!isText(e?.from, 5000) || !Object.hasOwn(LINE_COLUMNS, e.field)) return invalid("That change isn't valid.");
    const date = e.field === "finalDue";
    if (date ? !isDayOrNull(e.to) : e.to !== null && !isAmount(e.to)) return invalid("Check the amounts and dates.");
    out.push({
      tab: BUDGET_TAB,
      idColumn: BUDGET_ID,
      id,
      column: LINE_COLUMNS[e.field],
      from: e.from,
      to: date ? dayInput(e.to as string | null) : ((e.to as number | null) ?? ""),
      numeric: true,
    });
  }
  return attempt(async () => saveEdits(await getGateway(), out, viewer.name));
}

export async function saveDueDates(edits: { id: string; from: string; to: string | null }[]): Promise<SaveResult> {
  const viewer = await requireViewer();
  if (!Array.isArray(edits) || !edits.length || edits.length > 100) return invalid("Nothing to save.");
  if (!edits.every((e) => isText(e?.id, 40) && isText(e.from, 5000) && isDayOrNull(e.to))) {
    return invalid("Check the dates.");
  }
  return attempt(async () =>
    saveEdits(
      await getGateway(),
      edits.map((e) => ({
        tab: BUDGET_TAB,
        idColumn: BUDGET_ID,
        id: e.id,
        column: LINE_COLUMNS.finalDue,
        from: e.from,
        to: dayInput(e.to),
        numeric: true,
      })),
      viewer.name,
    ),
  );
}

export type PaymentEdit =
  | { field: "type"; from: string; to: PaymentType }
  | { field: "status"; from: string; to: Status }
  | { field: "notes"; from: string; to: string }
  | { field: "amount"; from: string; to: number }
  | { field: "due" | "paidOn"; from: string; to: string | null };
const PAYMENT_COLUMNS = {
  type: "Type",
  status: "Status",
  notes: "Notes",
  amount: "Amount",
  due: "Due Date",
  paidOn: "Paid Date",
};

export async function savePayment(id: string, edits: PaymentEdit[]): Promise<SaveResult> {
  const viewer = await requireViewer();
  if (!isText(id, 40) || !Array.isArray(edits) || !edits.length || edits.length > 6) return invalid("Nothing to save.");
  const out: Edit[] = [];
  for (const e of edits) {
    if (!isText(e?.from, 5000) || !Object.hasOwn(PAYMENT_COLUMNS, e.field)) return invalid("That change isn't valid.");
    const ok =
      e.field === "amount"
        ? isAmount(e.to) && e.to > 0
        : e.field === "due" || e.field === "paidOn"
          ? isDayOrNull(e.to)
          : e.field === "type"
            ? (PAYMENT_TYPES as readonly string[]).includes(e.to)
            : e.field === "status"
              ? (STATUSES as readonly string[]).includes(e.to)
              : isText(e.to);
    if (!ok) return invalid("Check the payment's amount and dates.");
    const isDate = e.field === "due" || e.field === "paidOn";
    out.push({
      tab: PAYMENT_TAB,
      idColumn: "Payment ID",
      id,
      column: PAYMENT_COLUMNS[e.field],
      from: e.from,
      to: isDate ? dayInput(e.to as string | null) : (e.to as string | number),
      numeric: isDate || e.field === "amount",
    });
  }
  return attempt(async () => saveEdits(await getGateway(), out, viewer.name));
}

export async function createPayment(p: NewPayment): Promise<SaveResult> {
  const viewer = await requireViewer();
  if (
    !isText(p?.lineId, 40) ||
    !PAYMENT_TYPES.includes(p.type) ||
    !isAmount(p.amount) ||
    p.amount === 0 ||
    !["Due", "Paid"].includes(p.status) ||
    !isDayOrNull(p.due) ||
    !isDayOrNull(p.paidOn) ||
    !isText(p.notes) ||
    (p.expectFinalBill !== undefined && !isAmount(p.expectFinalBill))
  ) {
    return invalid("Check the payment's amount and dates.");
  }
  return attempt(async () => addPayment(await getGateway(), p, today(), viewer.name));
}

export async function runBudgetSetup(choices: BudgetChoices, fingerprint: string): Promise<SaveResult> {
  const viewer = await requireViewer();
  if (!choices || typeof choices.paid !== "object" || typeof choices.links !== "object" || !isText(fingerprint, 64)) {
    return invalid("Reload and try again.");
  }
  return attempt(async () => applyBudgetSetup(await getGateway(), choices, fingerprint, viewer.name));
}
