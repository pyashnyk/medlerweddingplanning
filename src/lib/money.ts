const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const money = (n: number) => usd.format(n);

/** Rounds to whole cents, so sums don't drift. */
export const cents = (n: number) => Math.round(n * 100) / 100;

/** "$1,200.50" to 1200.5. Null when it isn't an amount. */
export function parseMoney(raw: string): number | null {
  const clean = raw.trim().replace(/^\$/, "").replace(/,/g, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Number(clean);
}
