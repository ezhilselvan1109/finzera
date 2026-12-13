import { migration0001InitialV1Schema } from './0001_initial_v1_schema';
import { migration0002FxMultiCurrency } from './0002_fx_multi_currency';
import { migration0003Phase08BackupImport } from './0003_phase08_backup_import';
import type { DatabaseMigration } from './types';

export const DATABASE_MIGRATIONS: readonly DatabaseMigration[] = [
  migration0001InitialV1Schema,
  migration0002FxMultiCurrency,
  migration0003Phase08BackupImport,
];

export {
  migration0001InitialV1Schema,
  migration0002FxMultiCurrency,
  migration0003Phase08BackupImport,
};
export type { DatabaseMigration } from './types';
