import { describe, expect, it, vi } from 'vitest';
import { UpdateType } from '@powersync/web';
import { Connector, type TableApi, type UploadResult } from './connector';

type Call = { table: string; kind: string; row?: Record<string, unknown>; id?: string };

function fakeBackend(fail?: (c: Call) => UploadResult['error']) {
  const calls: Call[] = [];
  const done = (c: Call) => {
    calls.push(c);
    return Promise.resolve({ error: fail?.(c) ?? null });
  };
  const from = (table: string): TableApi => ({
    upsert: (row) => done({ table, kind: 'upsert', row }),
    update: (row) => ({ eq: (_c, id) => done({ table, kind: 'update', row, id }) }),
    delete: () => ({ eq: (_c, id) => done({ table, kind: 'delete', id }) }),
  });
  return { calls, from };
}

function fakeDb(crud: { op: UpdateType; table: string; id: string; opData?: Record<string, unknown> }[]) {
  const complete = vi.fn();
  return {
    complete,
    db: { getNextCrudTransaction: async () => (crud.length ? { crud, complete } : null) } as never,
  };
}

const client = {} as never;

describe('upload queue', () => {
  it('sends queued writes in order and only the changed fields of an edit', async () => {
    const b = fakeBackend();
    const { db, complete } = fakeDb([
      { op: UpdateType.PUT, table: 'items', id: 'a', opData: { type: 'do', title: 'call mum', status: 'open' } },
      { op: UpdateType.PATCH, table: 'items', id: 'a', opData: { status: 'done' } },
      { op: UpdateType.PATCH, table: 'items', id: 'a', opData: { deleted_at: '2026-12-01T00:00:00Z' } },
    ]);
    await new Connector(client, 'x', b.from).uploadData(db);
    expect(b.calls).toEqual([
      { table: 'items', kind: 'upsert', row: { type: 'do', title: 'call mum', status: 'open', id: 'a' } },
      { table: 'items', kind: 'update', row: { status: 'done' }, id: 'a' },
      { table: 'items', kind: 'update', row: { deleted_at: '2026-12-01T00:00:00Z' }, id: 'a' },
    ]);
    expect(complete).toHaveBeenCalledOnce();
  });

  it('keeps writes queued when the network fails, so they retry later', async () => {
    const b = fakeBackend(() => ({ message: 'Failed to fetch' }));
    const { db, complete } = fakeDb([{ op: UpdateType.PATCH, table: 'items', id: 'a', opData: { title: 'x' } }]);
    await expect(new Connector(client, 'x', b.from).uploadData(db)).rejects.toThrow('Failed to fetch');
    expect(complete).not.toHaveBeenCalled();
  });

  it('skips a write the server permanently rejects, so the queue never gets stuck', async () => {
    const b = fakeBackend((c) => (c.id === 'bad' ? { code: '23514', message: 'check violation' } : null));
    const { db, complete } = fakeDb([
      { op: UpdateType.PUT, table: 'items', id: 'bad', opData: { type: 'nope' } },
      { op: UpdateType.PUT, table: 'items', id: 'good', opData: { type: 'do' } },
    ]);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await new Connector(client, 'x', b.from).uploadData(db);
    expect(b.calls.map((c) => c.id ?? c.row?.id)).toEqual(['bad', 'good']);
    expect(complete).toHaveBeenCalledOnce();
    err.mockRestore();
  });

  it('two devices editing different fields both survive (per-field merge)', async () => {
    // Simulated server row, updated by whatever PATCHes arrive.
    const row: Record<string, unknown> = { id: 'a', title: 'call mum', due_on: '2026-12-02' };
    const from = (): TableApi => ({
      upsert: async (r) => (Object.assign(row, r), { error: null }),
      update: (r) => ({ eq: async () => (Object.assign(row, r), { error: null }) }),
      delete: () => ({ eq: async () => ({ error: null }) }),
    });
    const phone = fakeDb([{ op: UpdateType.PATCH, table: 'items', id: 'a', opData: { title: 'call mum and dad' } }]);
    const mac = fakeDb([{ op: UpdateType.PATCH, table: 'items', id: 'a', opData: { due_on: '2026-12-03' } }]);
    await new Connector(client, 'x', from).uploadData(phone.db);
    await new Connector(client, 'x', from).uploadData(mac.db);
    expect(row).toEqual({ id: 'a', title: 'call mum and dad', due_on: '2026-12-03' });
  });
});
