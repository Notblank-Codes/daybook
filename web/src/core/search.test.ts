import { describe, expect, it } from 'vitest';
import { highlight, likeEscape, searchQuery, searchWords, snippet } from './search';

describe('search', () => {
  it('splits words and ignores blanks', () => {
    expect(searchWords('  Rice   BAGS ')).toEqual(['rice', 'bags']);
    expect(searchWords('   ')).toEqual([]);
    expect(searchQuery('  ', 'all')).toBeNull();
  });
  it('matches % and _ literally', () => {
    expect(likeEscape('50%')).toBe('%50\\%%');
    expect(likeEscape('a_b')).toBe('%a\\_b%');
  });
  it('filters by type', () => {
    const all = searchQuery('rice', 'all')!;
    expect(all.sql).toContain('FROM items');
    expect(all.sql).toContain('FROM plans');
    expect(all.sql).toContain('FROM journal_entries');
    const buy = searchQuery('rice', 'buy')!;
    expect(buy.sql).not.toContain('FROM plans');
    expect(buy.sql).not.toContain('journal_entries');
    expect(buy.params[0]).toBe('buy');
    const j = searchQuery('rice', 'journal')!;
    expect(j.sql).not.toContain('FROM items');
    const plan = searchQuery('rice', 'plan')!;
    expect(plan.params[0]).toBe('plan_step');
    expect(plan.sql).toContain('FROM plans');
  });
  it('needs every word (one param per word per column)', () => {
    const q = searchQuery('rice bag', 'journal')!;
    expect(q.params).toEqual(['%rice%', '%bag%']);
    expect(q.sql.match(/LIKE/g)!.length).toBe(2);
  });
  it('highlights matches, case-insensitively', () => {
    expect(highlight('Buy Rice and rice', 'rice')).toEqual([
      { text: 'Buy ', hit: false },
      { text: 'Rice', hit: true },
      { text: ' and ', hit: false },
      { text: 'rice', hit: true },
    ]);
    expect(highlight('a (b)', '(b)')).toEqual([
      { text: 'a ', hit: false },
      { text: '(b)', hit: true },
    ]);
  });
  it('snips long text around the match', () => {
    const long = 'x'.repeat(200) + ' the market was busy ' + 'y'.repeat(200);
    const s = snippet(long, 'market', 60);
    expect(s).toContain('market');
    expect(s.startsWith('…')).toBe(true);
    expect(s.endsWith('…')).toBe(true);
    expect(snippet('short', 'x')).toBe('short');
  });
});
