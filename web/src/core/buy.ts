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
