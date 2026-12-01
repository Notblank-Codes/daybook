import { describe, expect, it, vi } from 'vitest';
import { migrate } from './migrations';

function deps(start: number) {
  const log: string[] = [];
  let v = start;
  return {
    log,
    d: {
      getVersion: () => v,
      setVersion: (n: number) => { v = n; log.push(`set ${n}`); },
      backup: vi.fn(async (l: string) => { log.push(`backup ${l}`); }),
      steps: { 2: async () => { log.push('step 2'); }, 3: async () => { log.push('step 3'); } },
    },
  };
}

describe('migrations', () => {
  it('backs up before migrating, then runs each step in order', async () => {
    const { d, log } = deps(1);
    expect(await migrate(d, 3)).toBe(3);
    expect(log).toEqual(['backup before-v3', 'step 2', 'set 2', 'step 3', 'set 3']);
  });
  it('does nothing when already current', async () => {
    const { d, log } = deps(3);
    await migrate(d, 3);
    expect(log).toEqual([]);
  });
  it('migrates nothing if the backup fails', async () => {
    const { d, log } = deps(1);
    d.backup = vi.fn(async () => { throw new Error('disk full'); });
    await expect(migrate(d, 2)).rejects.toThrow('disk full');
    expect(log).toEqual([]);
  });
});
