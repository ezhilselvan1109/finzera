import { z } from 'zod';
import { ValidationError } from '@core/errors/AppError';
import { HEX_COLOR_RE } from '@features/categories/domain/CategoryPolicy';

export interface TagRecord {
  readonly id: string;
  readonly name: string;
  readonly colorHex: string | null;
  readonly usageCount: number;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface TagFormValues extends Record<string, unknown> {
  name: string;
  colorHex: string;
}

export const TAG_COLOR_SWATCHES = [
  '#6D28D9',
  '#2563EB',
  '#0F766E',
  '#059669',
  '#D97706',
  '#DC2626',
  '#DB2777',
  '#475569',
] as const;

export function normalizeTagName(raw: string): string {
  const withoutHashes = raw.trim().replace(/^#+/, '').trim().replace(/\s+/g, ' ');
  if (withoutHashes.length < 1 || withoutHashes.length > 32) {
    throw new ValidationError('Tag name must be between 1 and 32 characters.');
  }
  return withoutHashes;
}

export const tagFormSchema = z.object({
  name: z
    .string()
    .transform((v) => v.trim().replace(/^#+/, '').trim().replace(/\s+/g, ' '))
    .refine((v) => v.length >= 1, 'Tag name is required.')
    .refine((v) => v.length <= 32, 'Tag name must be 32 characters or fewer.'),
  colorHex: z
    .string()
    .trim()
    .refine((v) => v === '' || HEX_COLOR_RE.test(v), 'Select a valid 6-digit hex color.'),
});
