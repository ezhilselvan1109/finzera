import { migration0001InitialV1Schema } from './0001_initial_v1_schema';
import type { DatabaseMigration } from './types';

export const DATABASE_MIGRATIONS: readonly DatabaseMigration[] = [
  migration0001InitialV1Schema,
];

export { migration0001InitialV1Schema };
export type { DatabaseMigration } from './types';
