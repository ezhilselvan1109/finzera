import { nowUtcIso } from '@core/domain/LocalDate';
import { BaseRepository } from '@database/repositories/BaseRepository';
import type { SQLiteConnection } from '@database/types';
import { generateUuidV4 } from '@shared/utils/uuid';
import {
  sanitizeTargetRoute,
  validateCreateNotificationInput,
  type CreateNotificationInput,
  type NotificationCategory,
  type NotificationRecord,
} from '../domain/NotificationPolicy';

interface NotificationSqlRow {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  dedup_key: string | null;
  target_route: string | null;
  target_params_json: string | null;
  is_read: number;
  triggered_at_utc: string;
}

function mapNotificationRow(row: NotificationSqlRow): NotificationRecord {
  return {
    id: row.id,
    category: row.category,
    title: row.title,
    body: row.body,
    dedupKey: row.dedup_key,
    targetRoute: sanitizeTargetRoute(row.target_route),
    targetParamsJson: row.target_params_json,
    isRead: row.is_read === 1,
    triggeredAtUtc: row.triggered_at_utc,
  };
}

export class NotificationRepository extends BaseRepository {
  /**
   * Inserts a notification row using `INSERT OR IGNORE` on `dedup_key` so
   * duplicate budget/schedule/due alerts never create spam rows.
   */
  async insertDeduplicated(
    input: CreateNotificationInput,
    conn?: SQLiteConnection,
    triggeredAtUtc: string = nowUtcIso()
  ): Promise<NotificationRecord | null> {
    const valid = validateCreateNotificationInput(input);
    const runner = conn ?? this.db;

    if (valid.dedupKey) {
      const existing = await runner.getFirstAsync<NotificationSqlRow>(
        `SELECT id, category, title, body, dedup_key, target_route, target_params_json, is_read, triggered_at_utc
         FROM notifications
         WHERE dedup_key = ?;`,
        [valid.dedupKey]
      );
      if (existing) {
        return null;
      }
    }

    const id = `ntf_${generateUuidV4()}`;
    await runner.runAsync(
      `INSERT OR IGNORE INTO notifications (
         id, category, title, body, dedup_key, target_route, target_params_json, is_read, triggered_at_utc
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?);`,
      [
        id,
        valid.category,
        valid.title,
        valid.body,
        valid.dedupKey ?? null,
        valid.targetRoute ?? null,
        valid.targetParamsJson ?? null,
        triggeredAtUtc,
      ]
    );

    const inserted = await runner.getFirstAsync<NotificationSqlRow>(
      `SELECT id, category, title, body, dedup_key, target_route, target_params_json, is_read, triggered_at_utc
       FROM notifications
       WHERE id = ?;`,
      [id]
    );
    return inserted ? mapNotificationRow(inserted) : null;
  }

  async listAll(conn?: SQLiteConnection): Promise<NotificationRecord[]> {
    const runner = conn ?? this.db;
    const rows = await runner.getAllAsync<NotificationSqlRow>(
      `SELECT id, category, title, body, dedup_key, target_route, target_params_json, is_read, triggered_at_utc
       FROM notifications
       ORDER BY triggered_at_utc DESC, id DESC;`
    );
    return rows.map(mapNotificationRow);
  }

  async getUnreadCount(conn?: SQLiteConnection): Promise<number> {
    const runner = conn ?? this.db;
    const row = await runner.getFirstAsync<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM notifications WHERE is_read = 0;`
    );
    return row?.cnt ?? 0;
  }

  async markRead(notificationId: string, isRead = true, conn?: SQLiteConnection): Promise<void> {
    const runner = conn ?? this.db;
    await runner.runAsync(`UPDATE notifications SET is_read = ? WHERE id = ?;`, [
      isRead ? 1 : 0,
      notificationId,
    ]);
  }

  async markAllRead(conn?: SQLiteConnection): Promise<void> {
    const runner = conn ?? this.db;
    await runner.runAsync(`UPDATE notifications SET is_read = 1 WHERE is_read = 0;`);
  }

  async deleteRead(conn?: SQLiteConnection): Promise<NotificationRecord[]> {
    const runner = conn ?? this.db;
    const removed = await runner.getAllAsync<NotificationSqlRow>(
      `SELECT id, category, title, body, dedup_key, target_route, target_params_json, is_read, triggered_at_utc
       FROM notifications
       WHERE is_read = 1;`
    );
    await runner.runAsync(`DELETE FROM notifications WHERE is_read = 1;`);
    return removed.map(mapNotificationRow);
  }

  async restoreNotifications(records: readonly NotificationRecord[], conn?: SQLiteConnection): Promise<void> {
    const runner = conn ?? this.db;
    for (const r of records) {
      await runner.runAsync(
        `INSERT OR IGNORE INTO notifications (
           id, category, title, body, dedup_key, target_route, target_params_json, is_read, triggered_at_utc
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          r.id,
          r.category,
          r.title,
          r.body,
          r.dedupKey,
          r.targetRoute,
          r.targetParamsJson,
          r.isRead ? 1 : 0,
          r.triggeredAtUtc,
        ]
      );
    }
  }

  async deleteById(notificationId: string, conn?: SQLiteConnection): Promise<void> {
    const runner = conn ?? this.db;
    await runner.runAsync(`DELETE FROM notifications WHERE id = ?;`, [notificationId]);
  }
}
