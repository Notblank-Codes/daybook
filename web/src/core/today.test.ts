import { describe, expect, it } from 'vitest';
import { isTodayEmpty, showCaptureHint } from './today';

const zero = { focus: 0, due: 0, waiting: 0, anytime: 0, upcoming: 0, someday: 0, done: 0 };
describe('Today rules', () => {
  it('is empty only when every section is empty', () => {
    expect(isTodayEmpty(zero)).toBe(true);
    expect(isTodayEmpty({ ...zero, upcoming: 1 })).toBe(false);
    expect(isTodayEmpty({ ...zero, someday: 2 })).toBe(false);
  });
  it('stops showing the syntax hint after 10 captures', () => {
    expect(showCaptureHint(0)).toBe(true);
    expect(showCaptureHint(9)).toBe(true);
    expect(showCaptureHint(10)).toBe(false);
  });
});
