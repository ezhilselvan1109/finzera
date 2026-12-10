import { z } from 'zod';
import { normalizeCurrencyCode } from '@core/domain/MoneyMinorUnits';
import { ValidationError } from '@core/errors/AppError';

export interface OnboardingProfileValues extends Record<string, unknown> {
  displayName: string;
  currencyCode: string;
}

export const onboardingProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .max(40, 'Display name must be 40 characters or fewer.'),
  currencyCode: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/, 'Select a valid 3-letter currency code.')
    .transform((v) => normalizeCurrencyCode(v)),
});

export function resolveOnboardingDisplayName(rawDisplayName?: string | null): string {
  const trimmed = (rawDisplayName ?? '').trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return 'Finzera Vault';
  }
  if (trimmed.length > 40) {
    throw new ValidationError('Display name must be 40 characters or fewer.');
  }
  return trimmed;
}
