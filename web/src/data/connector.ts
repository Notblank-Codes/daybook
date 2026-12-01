// Bridges the local database and the server.
// - fetchCredentials: hands PowerSync the signed-in user's token.
// - uploadData: sends queued local writes to Supabase, one transaction at a time.
//   PowerSync retries automatically (with backoff) whenever this throws, so a flaky
//   connection never loses a write; it just waits in the queue.
import { UpdateType, type AbstractPowerSyncDatabase, type PowerSyncBackendConnector } from '@powersync/web';
import type { SupabaseClient } from '@supabase/supabase-js';

/** Postgres errors that will never succeed on retry (bad data, permission). */
const FATAL = [/^22...$/, /^23...$/, /^42501$/];

export interface UploadResult {
  error: { code?: string; message: string } | null;
}

/** The minimum we need from Supabase, so tests can pass a fake. */
export interface TableApi {
  upsert(row: Record<string, unknown>): PromiseLike<UploadResult>;
  update(row: Record<string, unknown>): { eq(col: string, v: string): PromiseLike<UploadResult> };
  delete(): { eq(col: string, v: string): PromiseLike<UploadResult> };
}

export class Connector implements PowerSyncBackendConnector {
  private client: SupabaseClient;
  private endpoint: string;
  private from: (table: string) => TableApi;

  constructor(client: SupabaseClient, endpoint: string, from?: (table: string) => TableApi) {
    this.client = client;
    this.endpoint = endpoint;
    this.from = from ?? ((t) => client.from(t) as unknown as TableApi);
  }

  async fetchCredentials() {
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    if (!data.session) return null;
    return { endpoint: this.endpoint, token: data.session.access_token };
  }

  async uploadData(db: AbstractPowerSyncDatabase): Promise<void> {
    const tx = await db.getNextCrudTransaction();
    if (!tx) return;
    for (const op of tx.crud) {
      const table = this.from(op.table);
      let res: UploadResult;
      if (op.op === UpdateType.PUT) {
        res = await table.upsert({ ...op.opData, id: op.id });
      } else if (op.op === UpdateType.PATCH) {
        // Only the changed columns are sent, so edits to different fields on
        // different devices both survive (per-field last write wins).
        res = await table.update(op.opData ?? {}).eq('id', op.id);
      } else {
        res = await table.delete().eq('id', op.id);
      }
      if (res.error) {
        const code = res.error.code ?? '';
        if (FATAL.some((re) => re.test(code))) {
          // Retrying can't fix this; skip it so the queue keeps moving, but keep a record.
          console.error('[daybook] dropped an upload that the server rejected', op.table, op.id, res.error);
          continue;
        }
        throw new Error(res.error.message); // temporary: PowerSync retries later
      }
    }
    await tx.complete();
  }
}
