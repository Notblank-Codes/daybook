/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrast, REQUIRED_PAIRS } from './contrast';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');



function theme(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  const block = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--ds-([a-z0-9-]+):\s*(#[0-9a-f]{3,6})\b/gi)) out[m[1]] = m[2];
  return out;
}

const themes = {
  paper: theme(":root[data-theme='paper']"),
  night: theme(":root[data-theme='night']"),
  nightSystem: theme(":root:not([data-theme='paper'])"),
};

describe('design tokens', () => {
  it('the system dark theme is identical to Night', () => {
    expect(themes.nightSystem).toEqual(themes.night);
  });

  for (const [name, t] of Object.entries({ paper: themes.paper, night: themes.night })) {
    for (const [fg, bg, min] of REQUIRED_PAIRS) {
      it(`${name}: ${fg} on ${bg} ≥ ${min}:1`, () => {
        expect(t[fg], `missing --ds-${fg}`).toBeTruthy();
        expect(t[bg], `missing --ds-${bg}`).toBeTruthy();
        expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(min);
      });
    }
  }
});
