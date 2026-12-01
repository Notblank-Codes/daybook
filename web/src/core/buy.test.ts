import { describe, expect, it } from 'vitest';
import { groupRows, joinQuantity, lineTotal, readNaira, splitQuantity, storeTotals } from './buy';

describe('buy maths', () => {
  it('splits quantity text', () => {
    expect(splitQuantity('2 bags')).toEqual({ qty: 2, unit: 'bags' });
    expect(splitQuantity('3')).toEqual({ qty: 3, unit: '' });
    expect(splitQuantity('1.5 kg')).toEqual({ qty: 1.5, unit: 'kg' });
    expect(splitQuantity('x2')).toEqual({ qty: null, unit: 'x2' });
    expect(splitQuantity(null)).toEqual({ qty: null, unit: '' });
  });
  it('joins quantity', () => {
    expect(joinQuantity(2, 'bags')).toBe('2 bags');
    expect(joinQuantity(2, '')).toBe('2');
    expect(joinQuantity(null, '')).toBeNull();
  });
  it('line total respects price basis', () => {
    expect(lineTotal(4_500_000, '2 bags', 'total')).toBe(4_500_000);
    expect(lineTotal(4_500_000, '2 bags', null)).toBe(4_500_000);
    expect(lineTotal(4_500_000, '2 bags', 'unit')).toBe(9_000_000);
    expect(lineTotal(50_000, null, 'unit')).toBe(50_000);
    expect(lineTotal(null, '2', 'unit')).toBe(0);
  });
  it('reads naira', () => {
    expect(readNaira('45k')).toBe(4_500_000);
    expect(readNaira('₦45,000')).toBe(4_500_000);
    expect(readNaira('1.2m')).toBe(120_000_000);
    expect(readNaira('')).toBeNull();
    expect(readNaira('abc')).toBeUndefined();
  });
});

describe('store mode', () => {
  it('adds spent, left and counts unpriced lines', () => {
    const open = [
      { price_minor: 100_00, quantity: '2', price_basis: 'unit' },
      { price_minor: null, quantity: '1' },
      { price_minor: 50_00, quantity: '3', price_basis: 'total' },
    ];
    const cart = [{ price_minor: 45_000_00, quantity: '2 bags', price_basis: null }];
    expect(storeTotals(open, cart)).toEqual({ spent: 45_000_00, left: 250_00, unpriced: 1 });
    expect(storeTotals([], [])).toEqual({ spent: 0, left: 0, unpriced: 0 });
  });
  it('groups by category, A to Z, Other last, case-insensitive', () => {
    const g = groupRows([
      { id: 1, list_group: 'Market' },
      { id: 2, list_group: null },
      { id: 3, list_group: 'Chemist' },
      { id: 4, list_group: 'market' },
      { id: 5, list_group: ' ' },
    ]);
    expect(g.map((x) => x.group)).toEqual(['Chemist', 'Market', 'Other']);
    expect(g[1].rows.map((r) => r.id)).toEqual([1, 4]);
    expect(g[2].rows.map((r) => r.id)).toEqual([2, 5]);
  });
});
