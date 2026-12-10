import { z } from 'zod';
import {
  addMinorUnits,
  getCurrencyMinorUnitsDecimals,
  normalizeCurrencyCode,
  parseMajorAmountToMinorUnits,
  roundHalfUpBigInt,
  subtractMinorUnits,
  toMoneyMinorUnits,
  toNonNegativeMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { ValidationError } from '@core/errors/AppError';
import { HEX_COLOR_RE } from '@features/categories/domain/CategoryPolicy';

export type AccountType = 'BANK' | 'WALLET' | 'CREDIT_CARD';

export interface AccountRecord {
  readonly id: string;
  readonly name: string;
  readonly accountType: AccountType;
  readonly currencyCode: string;
  readonly currencyMinorUnits: number;
  readonly openingBalanceMinor: MoneyMinorUnits;
  readonly currentBalanceMinor: MoneyMinorUnits;
  readonly outstandingMinor: MoneyMinorUnits;
  readonly creditLimitMinor: MoneyMinorUnits | null;
  readonly statementDay: number | null;
  readonly dueDay: number | null;
  readonly institutionName: string | null;
  readonly last4Digits: string | null;
  readonly iconName: string;
  readonly colorHex: string;
  readonly isArchived: boolean;
  readonly archivedAtUtc: string | null;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface CurrencyBalanceSubtotal {
  readonly currencyCode: string;
  readonly bankAndWalletMinor: MoneyMinorUnits;
  readonly creditCardOutstandingMinor: MoneyMinorUnits;
  readonly netCashCardMinor: MoneyMinorUnits;
}

export interface AccountsOverviewSummary {
  readonly byCurrency: ReadonlyArray<CurrencyBalanceSubtotal>;
  readonly hasMultipleCurrencies: boolean;
  readonly singleCurrencySubtotal: CurrencyBalanceSubtotal | null;
  readonly activeCount: number;
  readonly archivedCount: number;
}

export interface PayNowTransferPrefill {
  readonly initialType: 'TRANSFER';
  readonly presetToAccountId: string;
  readonly presetAmountMinor: MoneyMinorUnits;
  readonly currencyCode: string;
}

export interface AccountFormValues extends Record<string, unknown> {
  accountType: AccountType;
  name: string;
  currencyCode: string;
  openingAmountInput: string;
  creditLimitInput: string;
  statementDayInput: string;
  dueDayInput: string;
  institutionName: string;
  last4Digits: string;
  iconName: string;
  colorHex: string;
}

export const ACCOUNT_ICON_OPTIONS: Record<AccountType, readonly string[]> = {
  BANK: ['bank', 'building', 'briefcase', 'wallet'],
  WALLET: ['wallet', 'gift', 'globe', 'layers'],
  CREDIT_CARD: ['card', 'shield', 'zap', 'briefcase'],
};

export const ACCOUNT_COLOR_SWATCHES = [
  '#1D4ED8',
  '#047857',
  '#6D28D9',
  '#4338CA',
  '#0F766E',
  '#D97706',
  '#DC2626',
  '#334155',
] as const;

const DAY_RE = /^\d{1,2}$/;
const LAST4_RE = /^\d{4}$/;

export function normalizeAccountName(rawName: string): string {
  const trimmed = rawName.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 1 || trimmed.length > 50) {
    throw new ValidationError('Account name must be between 1 and 50 characters.');
  }
  return trimmed;
}

export function normalizeLast4Digits(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!LAST4_RE.test(trimmed)) {
    throw new ValidationError('Last 4 digits must be exactly 4 numeric digits.');
  }
  return trimmed;
}

export function parseCycleDay(raw: string | null | undefined, label: string): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!DAY_RE.test(trimmed)) {
    throw new ValidationError(`${label} must be a day between 1 and 31.`);
  }
  const day = Number(trimmed);
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    throw new ValidationError(`${label} must be between 1 and 31.`);
  }
  return day;
}

export function computeAvailableCreditMinor(
  creditLimitMinor: MoneyMinorUnits | number | null,
  outstandingMinor: MoneyMinorUnits | number
): MoneyMinorUnits {
  if (creditLimitMinor === null) {
    return toMoneyMinorUnits(0);
  }
  const limit = toNonNegativeMinorUnits(creditLimitMinor);
  const outstanding = toMoneyMinorUnits(outstandingMinor);
  const diff = limit - outstanding;
  return toMoneyMinorUnits(diff > 0 ? diff : 0);
}

export function computeCreditUtilizationPercent(
  creditLimitMinor: MoneyMinorUnits | number | null,
  outstandingMinor: MoneyMinorUnits | number
): number {
  if (creditLimitMinor === null || creditLimitMinor <= 0) {
    return 0;
  }
  const limit = toNonNegativeMinorUnits(creditLimitMinor);
  const outstanding = toMoneyMinorUnits(outstandingMinor);
  if (outstanding <= 0) {
    return 0;
  }
  return roundHalfUpBigInt(BigInt(outstanding) * 100n, BigInt(limit));
}

export function isCreditCardOverLimit(
  creditLimitMinor: MoneyMinorUnits | number | null,
  outstandingMinor: MoneyMinorUnits | number
): boolean {
  if (creditLimitMinor === null) return false;
  return toMoneyMinorUnits(outstandingMinor) > toMoneyMinorUnits(creditLimitMinor);
}

export function buildPayNowTransferPrefill(card: AccountRecord): PayNowTransferPrefill {
  if (card.accountType !== 'CREDIT_CARD') {
    throw new ValidationError('Pay Now is only available for credit card accounts.');
  }
  const due = card.outstandingMinor > 0 ? card.outstandingMinor : 0;
  return {
    initialType: 'TRANSFER',
    presetToAccountId: card.id,
    presetAmountMinor: toNonNegativeMinorUnits(due),
    currencyCode: card.currencyCode,
  };
}

export function getAccountPrimaryDisplayMinor(account: AccountRecord): MoneyMinorUnits {
  return account.accountType === 'CREDIT_CARD'
    ? account.outstandingMinor
    : account.currentBalanceMinor;
}

export function computeAccountsOverviewSummary(
  accounts: readonly AccountRecord[]
): AccountsOverviewSummary {
  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const archivedCount = accounts.length - activeAccounts.length;
  const map = new Map<
    string,
    { bankAndWalletMinor: MoneyMinorUnits; creditCardOutstandingMinor: MoneyMinorUnits }
  >();

  for (const account of activeAccounts) {
    const code = normalizeCurrencyCode(account.currencyCode);
    const current = map.get(code) ?? {
      bankAndWalletMinor: toMoneyMinorUnits(0),
      creditCardOutstandingMinor: toMoneyMinorUnits(0),
    };
    if (account.accountType === 'CREDIT_CARD') {
      current.creditCardOutstandingMinor = addMinorUnits(
        current.creditCardOutstandingMinor,
        account.outstandingMinor
      );
    } else {
      current.bankAndWalletMinor = addMinorUnits(
        current.bankAndWalletMinor,
        account.currentBalanceMinor
      );
    }
    map.set(code, current);
  }

  const byCurrency: CurrencyBalanceSubtotal[] = Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currencyCode, totals]) => ({
      currencyCode,
      bankAndWalletMinor: totals.bankAndWalletMinor,
      creditCardOutstandingMinor: totals.creditCardOutstandingMinor,
      // OD-012: Net Cash/Card Balance = Bank + Wallet - Credit Card Outstanding (per currency here; FX added in PHASE-04)
      netCashCardMinor: subtractMinorUnits(
        totals.bankAndWalletMinor,
        totals.creditCardOutstandingMinor
      ),
    }));

  const hasMultipleCurrencies = byCurrency.length > 1;
  return {
    byCurrency,
    hasMultipleCurrencies,
    singleCurrencySubtotal: byCurrency.length === 1 ? byCurrency[0] : null,
    activeCount: activeAccounts.length,
    archivedCount,
  };
}

export function formatMinorUnitsPlainInput(
  amountMinor: MoneyMinorUnits | number,
  decimals: number
): string {
  const safe = toMoneyMinorUnits(amountMinor);
  const absBig = safe < 0 ? -BigInt(safe) : BigInt(safe);
  const div = 10n ** BigInt(decimals);
  const whole = (absBig / div).toString();
  if (decimals === 0) {
    return safe < 0 ? `-${whole}` : whole;
  }
  const frac = (absBig % div).toString().padStart(decimals, '0');
  const trimmedFrac = frac.replace(/0+$/, '');
  const base = trimmedFrac.length > 0 ? `${whole}.${trimmedFrac}` : whole;
  return safe < 0 ? `-${base}` : base;
}

export const accountFormSchema = z
  .object({
    accountType: z.enum(['BANK', 'WALLET', 'CREDIT_CARD']),
    name: z
      .string()
      .trim()
      .min(1, 'Account name is required.')
      .max(50, 'Account name must be 50 characters or fewer.'),
    currencyCode: z.string().trim().regex(/^[A-Za-z]{3}$/, 'Select a valid 3-letter currency.'),
    openingAmountInput: z.string().trim(),
    creditLimitInput: z.string().trim(),
    statementDayInput: z.string().trim(),
    dueDayInput: z.string().trim(),
    institutionName: z
      .string()
      .trim()
      .max(60, 'Institution name must be 60 characters or fewer.'),
    last4Digits: z.string().trim(),
    iconName: z.string().trim().min(1, 'Select an icon.'),
    colorHex: z.string().trim().regex(HEX_COLOR_RE, 'Color must be a 6-digit hex code.'),
  })
  .superRefine((data, ctx) => {
    let decimals = 2;
    try {
      decimals = getCurrencyMinorUnitsDecimals(data.currencyCode);
    } catch {
      ctx.addIssue({
        code: 'custom',
        path: ['currencyCode'],
        message: 'Invalid ISO-4217 currency code.',
      });
      return;
    }

    const openingText = data.openingAmountInput === '' ? '0' : data.openingAmountInput;
    try {
      parseMajorAmountToMinorUnits(openingText, decimals, false);
    } catch (err) {
      ctx.addIssue({
        code: 'custom',
        path: ['openingAmountInput'],
        message:
          err instanceof Error ? err.message : 'Enter a valid non-negative opening amount.',
      });
    }

    if (data.last4Digits) {
      if (!LAST4_RE.test(data.last4Digits)) {
        ctx.addIssue({
          code: 'custom',
          path: ['last4Digits'],
          message: 'Last 4 digits must be exactly 4 numeric digits.',
        });
      }
    }

    if (data.accountType === 'CREDIT_CARD') {
      try {
        const limitMinor = parseMajorAmountToMinorUnits(data.creditLimitInput, decimals, false);
        if (limitMinor <= 0) {
          ctx.addIssue({
            code: 'custom',
            path: ['creditLimitInput'],
            message: 'Credit limit must be greater than zero.',
          });
        }
      } catch {
        ctx.addIssue({
          code: 'custom',
          path: ['creditLimitInput'],
          message: 'Enter a valid positive credit limit.',
        });
      }

      if (data.statementDayInput) {
        try {
          parseCycleDay(data.statementDayInput, 'Statement day');
        } catch (err) {
          ctx.addIssue({
            code: 'custom',
            path: ['statementDayInput'],
            message: err instanceof Error ? err.message : 'Enter a day between 1 and 31.',
          });
        }
      }

      if (data.dueDayInput) {
        try {
          parseCycleDay(data.dueDayInput, 'Due day');
        } catch (err) {
          ctx.addIssue({
            code: 'custom',
            path: ['dueDayInput'],
            message: err instanceof Error ? err.message : 'Enter a day between 1 and 31.',
          });
        }
      }
    }
  });
