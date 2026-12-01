import { describe, expect, it } from 'vitest';
import { parseCapture, parseBuy, parsePrice, reparseAs, formatNaira } from './parse';
import { toLocalDate, addDays, friendlyDate, daysBetween } from './dates';

// Monday 30 Nov 2026, 11:00 local time
const NOW = new Date(2026, 10, 30, 11, 0, 0);
const TODAY = toLocalDate(NOW);

describe('kind detection', () => {
  it.each([
    ['b rice 2 bags', 'buy'],
    ['buy rice', 'buy'],
    ['B: milk', 'buy'],
    ['j today was long but good', 'journal'],
    ['journal: quiet day', 'journal'],
    ['p trip to Abuja in March', 'plan'],
    ['plan birthday party', 'plan'],
    ['call mum', 'do'],
    ['d buy a gift for Tolu', 'do'],
    ['book flights', 'do'],
    ['bake bread', 'do'],
    ['pay rent', 'do'],
    ['jog 5km', 'do'],
  ])('%s -> %s', (input, kind) => {
    expect(parseCapture(input, NOW).kind).toBe(kind);
  });
});

describe('Do items with dates', () => {
  it('call mum tomorrow 9am', () => {
    const p = parseCapture('call mum tomorrow 9am', NOW);
    expect(p).toMatchObject({ kind: 'do', title: 'call mum', dueOn: addDays(TODAY, 1) });
    const r = new Date(p.remindAt!);
    expect(r.getHours()).toBe(9);
    expect(toLocalDate(r)).toBe(addDays(TODAY, 1));
  });

  it('date only gives no reminder', () => {
    const p = parseCapture('submit report on friday', NOW);
    expect(p.title).toBe('submit report');
    expect(p.dueOn).toBe('2026-12-04');
    expect(p.remindAt).toBeUndefined();
  });

  it('no date leaves the item undated', () => {
    const p = parseCapture('fix the bike', NOW);
    expect(p).toEqual({ kind: 'do', title: 'fix the bike', dueOn: undefined, remindAt: undefined });
  });

  it('ignores bare numbers', () => {
    expect(parseCapture('read chapter 5', NOW).dueOn).toBeUndefined();
  });

  it('today at 3pm', () => {
    const p = parseCapture('pick up parcel today at 3pm', NOW);
    expect(p.title).toBe('pick up parcel');
    expect(p.dueOn).toBe(TODAY);
    expect(new Date(p.remindAt!).getHours()).toBe(15);
  });

  it('dates are forward-looking', () => {
    const p = parseCapture('renew passport monday', NOW);
    expect(daysBetween(TODAY, p.dueOn!)).toBeGreaterThanOrEqual(0);
  });
});

describe('Plans', () => {
  it('trip to Abuja in March', () => {
    const p = parseCapture('p trip to Abuja in March', NOW);
    expect(p.kind).toBe('plan');
    expect(p.title).toBe('trip to Abuja');
    expect(p.dueOn?.startsWith('2027-03')).toBe(true);
    expect(p.remindAt).toBeUndefined();
  });
});

describe('Buy parsing', () => {
  it.each([
    ['rice 2 bags', { title: 'rice', quantity: '2 bags' }],
    ['2 bags of rice', { title: 'rice', quantity: '2 bags' }],
    ['eggs x2', { title: 'eggs', quantity: '2' }],
    ['3 tins tomato paste', { title: 'tomato paste', quantity: '3 tins' }],
    ['detergent', { title: 'detergent' }],
  ])('%s', (input, expected) => {
    expect(parseBuy(input)).toMatchObject(expected);
  });

  it.each([
    ['eggs ₦2,500', 250000],
    ['eggs n2500', 250000],
    ['bread @1200', 120000],
    ['gas ₦15k', 1500000],
    ['ngn 800 water', 80000],
  ])('price in %s', (input, minor) => {
    expect(parsePrice(input).priceMinor).toBe(minor);
  });

  it('price and quantity together', () => {
    expect(parseCapture('b rice 2 bags ₦45,000', NOW)).toMatchObject({
      kind: 'buy',
      title: 'rice',
      quantity: '2 bags',
      priceMinor: 4500000,
    });
  });

  it('does not treat a lone number in a name as a price', () => {
    expect(parseBuy('7up').priceMinor).toBeUndefined();
    // bare "15k" on a Buy line is a price
    expect(parseBuy('tomatoes 15k')).toMatchObject({ title: 'tomatoes', priceMinor: 1_500_000 });
    expect(parseBuy('rice 2 bags 45k')).toMatchObject({ title: 'rice', quantity: '2 bags', priceMinor: 4_500_000 });
    expect(parseBuy('gas 2.5k')).toMatchObject({ title: 'gas', priceMinor: 250_000 });
    expect(parseBuy('k-pop album').priceMinor).toBeUndefined();
    expect(parseBuy('3kg beans')).toMatchObject({ quantity: '3kg', title: 'beans' });
  });
});

describe('Journal', () => {
  it('keeps text verbatim, including date words', () => {
    const p = parseCapture('j tomorrow I start the new job', NOW);
    expect(p).toMatchObject({ kind: 'journal', title: 'tomorrow I start the new job' });
  });
  it('reads a trailing mood emoji', () => {
    expect(parseCapture('j good day 😄', NOW)).toMatchObject({ title: 'good day', mood: 5 });
  });
});

describe('changing type after capture', () => {
  it('Do -> Buy keeps the words', () => {
    expect(reparseAs('milk 2 tins', 'buy', NOW)).toMatchObject({ kind: 'buy', title: 'milk', quantity: '2 tins' });
  });
  it('Buy -> Do strips the old prefix', () => {
    expect(reparseAs('b call plumber', 'do', NOW)).toMatchObject({ kind: 'do', title: 'call plumber' });
  });
});

describe('helpers', () => {
  it('formats naira', () => {
    expect(formatNaira(250000)).toBe('₦2,500');
  });
  it('friendly dates', () => {
    expect(friendlyDate(TODAY, NOW)).toBe('Today');
    expect(friendlyDate(addDays(TODAY, 1), NOW)).toBe('Tomorrow');
    expect(friendlyDate(addDays(TODAY, -1), NOW)).toBe('Yesterday');
  });
});
