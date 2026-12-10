import { migration0001InitialV1Schema } from './0001_initial_v1_schema';
import { migration0002FxMultiCurrency } from './0002_fx_multi_currency';
import type { DatabaseMigration } from './types';

export const DATABASE_MIGRATIONS: readonly DatabaseMigration[] = [
  migration0001InitialV1Schema,
  migration0002FxMultiCurrency,
];

export { migration0001InitialV1Schema, migration0002FxMultiCurrency };
export type { DatabaseMigration } from './types';
