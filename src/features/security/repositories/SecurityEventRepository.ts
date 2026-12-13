import { BaseRepository } from '@database/repositories/BaseRepository';
import type { SQLiteConnection } from '@database/types';

export type SecurityEventType =
  | 'PIN_ENABLED'
  | 'PIN_CHANGED'
  | 'PIN_DISABLED'
  | 'BIOMETRIC_ENABLED'
  | 'BIOMETRIC_DISABLED'
  | 'UNLOCK_FAILED'
  | 'LOCKOUT_TRIGGERED'
  | 'LOCAL_WIPE_RESET'
  | 'BACKUP_KEY_UPDATED'
  | 'BACKUP_CREATED'
  | 'BACKUP_FAILED'
  | 'AUTO_BACKUP_SKIPPED'
  | 'RESTORE_STARTED'
  | 'RESTORE_COMPLETED'
  | 'RESTORE_ROLLED_BACK'
  | 'RESTORE_FAILED'
  | 'DATA_EXPORTED'
  | 'DATA_IMPORTED'
  | 'GOOGLE_DRIVE_CONNECTED'
  | 'GOOGLE_DRIVE_DISCONNECTED';

export interface SecurityEventRecord {
  readonly id: string;
  readonly eventType: SecurityEventType | string;
  readonly detail: string | null;
  readonly occurredAtUtc: string;
}

const MAX_SECURITY_EVENTS_RETAINED = 500;

export class SecurityEventRepository extends BaseRepository {
  async appendEvent(
    id: string,
    eventType: SecurityEventType,
    detail: string | null = null,
    connOverride?: SQLiteConnection
  ): Promise<void> {
    const occurredAt = this.utcNow();
    const runWrite = async (conn: SQLiteConnection) => {
      await conn.runAsync(
        `INSERT INTO security_events (id, event_type, detail, occurred_at_utc)
         VALUES (?, ?, ?, ?);`,
        [id, eventType, detail, occurredAt]
      );
      await conn.runAsync(
        `DELETE FROM security_events
         WHERE id NOT IN (
           SELECT id FROM security_events
           ORDER BY occurred_at_utc DESC, rowid DESC
           LIMIT ?
         );`,
        [MAX_SECURITY_EVENTS_RETAINED]
      );
    };

    if (connOverride) {
      await runWrite(connOverride);
    } else {
      await this.txManager.runInTransaction(runWrite);
    }
  }

  async listRecent(limit = 50): Promise<SecurityEventRecord[]> {
    const rows = await this.db.getAllAsync<{
      id: string;
      event_type: string;
      detail: string | null;
      occurred_at_utc: string;
    }>(
      `SELECT id, event_type, detail, occurred_at_utc
       FROM security_events
       ORDER BY occurred_at_utc DESC, rowid DESC
       LIMIT ?;`,
      [limit]
    );
    return rows.map((r) => ({
      id: r.id,
      eventType: r.event_type,
      detail: r.detail,
      occurredAtUtc: r.occurred_at_utc,
    }));
  }
}
