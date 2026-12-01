// Buy list maths. Prices are stored in kobo (minor units). A price is either per unit or for
// the whole line; old rows (price_basis NULL) are treated as the line total, as they were shown.
export type PriceBasis = 'unit' | 'total';

/** "2 bags" -> { qty: 2, unit: 'bags' }; "3" -> { qty: 3 }; "half bag" -> { qty: null, unit: 'half bag' }. */
export function splitQuantity(q: string | null | undefined): { qty: number | null; unit: string } {
  const s = (q ?? '').trim();
  const m = s.match(/^(\d+(?:[.,]\d+)?)\s*(?:x|×)?\s*(.*)$/i);
  if (!m) return { qty: null, unit: s };
  return { qty: parseFloat(m[1].replace(',', '.')), unit: m[2].trim() };
}

export function joinQuantity(qty: number | null, unit: string): string | null {
  const u = unit.trim();
  if (qty == null || isNaN(qty)) return u || null;
  return u ? `${qty} ${u}` : String(qty);
}

/** What this line costs in total, in kobo. */
export function lineTotal(priceMinor: number | null | undefined, quantity: string | null | undefined, basis: string | null | undefined): number {
  if (priceMinor == null) return 0;
  if (basis !== 'unit') return priceMinor;
  const { qty } = splitQuantity(quantity);
  return Math.round(priceMinor * (qty ?? 1));
}

/** "45k", "₦45,000", "4.5k", "1.2m" -> kobo. Empty -> null. Unreadable -> undefined. */
export function readNaira(text: string): number | null | undefined {
  const s = text.trim().toLowerCase().replace(/[₦,\s]|ngn/g, '');
  if (!s) return null;
  const m = s.match(/^(\d+(?:\.\d+)?)([km])?$/);
  if (!m) return undefined;
  const mult = m[2] === 'k' ? 1_000 : m[2] === 'm' ? 1_000_000 : 1;
  return Math.round(parseFloat(m[1]) * mult * 100);
}

type Priced = { price_minor?: number | null; quantity?: string | null; price_basis?: string | null };

/** Store mode totals: what's in the cart (spent), what's still on the list (left), and lines with no price. */
export function storeTotals(open: Priced[], cart: Priced[]): { spent: number; left: number; unpriced: number } {
  const sum = (rows: Priced[]) => rows.reduce((s, r) => s + lineTotal(r.price_minor, r.quantity, r.price_basis), 0);
  return { spent: sum(cart), left: sum(open), unpriced: open.filter((r) => r.price_minor == null).length };
}

export const NO_GROUP = 'Other';

/** Rows grouped by category or store, in A–Z order with "Other" last; order inside a group is kept. */
export function groupRows<T extends { list_group?: string | null }>(rows: T[]): { group: string; rows: T[] }[] {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const g = r.list_group?.trim() || NO_GROUP;
    const key = [...map.keys()].find((k) => k.toLowerCase() === g.toLowerCase()) ?? g;
    map.set(key, [...(map.get(key) ?? []), r]);
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a === NO_GROUP ? 1 : b === NO_GROUP ? -1 : a.localeCompare(b)))
    .map(([group, rows]) => ({ group, rows }));
}
