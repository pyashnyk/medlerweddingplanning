/** Vendor first, with its category underneath. Without a real vendor, the category leads. */
export function heading(category: string, vendors: string[]): { title: string; sub: string | null } {
  const named = vendors.filter((v) => !/^(tbd|tba|none|n\/a|\?+)$/i.test(v.trim()));
  return named.length ? { title: named.join(", "), sub: category } : { title: category, sub: null };
}
