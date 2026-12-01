import { describe, expect, it } from 'vitest';
import { isSwipe, swipeAction, swipeOffset } from './swipe';

describe('row swipe', () => {
  it('tells a swipe from a scroll or a tap', () => {
    expect(isSwipe(4, 0)).toBe(false);
    expect(isSwipe(20, 3)).toBe(true);
    expect(isSwipe(-20, 3)).toBe(true);
    expect(isSwipe(20, 18)).toBe(false);
  });
  it('commits past 35% of the row or 140px', () => {
    expect(swipeAction(100, 358)).toBe(null);
    expect(swipeAction(126, 358)).toBe('right');
    expect(swipeAction(-126, 358)).toBe('left');
    expect(swipeAction(140, 900)).toBe('right');
    expect(swipeAction(139, 900)).toBe(null);
  });
  it('rubber-bands past the arm point', () => {
    expect(swipeOffset(50, 358)).toBe(50);
    expect(swipeOffset(-50, 358)).toBe(-50);
    expect(swipeOffset(225.3, 358)).toBeCloseTo(125.3 + 100 * 0.3);
  });
});
