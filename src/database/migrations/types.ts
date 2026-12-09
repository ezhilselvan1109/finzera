import type { SQLiteConnection } from '@database/types';

export interface DatabaseMigration {
  readonly version: number;
  readonly name: string;
  readonly checksumSha256: string;
  up(conn: SQLiteConnection): Promise<void>;
}
