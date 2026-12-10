import { parseUtcIsoTimestamp, type UtcIsoTimestamp } from '@core/domain/LocalDate';
import { addMinorUnits, toMoneyMinorUnits, type MoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { DomainRuleError, ValidationError } from '@core/errors/AppError';

export interface ContactRecord {
  readonly id: string;
  readonly name: string;
  readonly phone: string | null;
  readonly email: string | null;
  readonly notes: string | null;
  readonly isArchived: boolean;
  readonly createdAtUtc: UtcIsoTimestamp;
  readonly updatedAtUtc: UtcIsoTimestamp;
}

export interface SaveContactInput {
  readonly name: string;
  readonly phone?: string | null;
  readonly email?: string | null;
  readonly notes?: string | null;
}

export interface NormalizedSaveContactInput {
  readonly name: string;
  readonly phone: string | null;
  readonly email: string | null;
  readonly notes: string | null;
}

export interface ContactCurrencyPosition {
  readonly currencyCode: string;
  readonly openLentMinor: MoneyMinorUnits;
  readonly openBorrowedMinor: MoneyMinorUnits;
}

export interface ContactListSummary {
  readonly contact: ContactRecord;
  readonly activeDebtCount: number;
  readonly totalDebtCount: number;
  readonly currencyPositions: readonly ContactCurrencyPosition[];
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateContactInput(input: SaveContactInput): NormalizedSaveContactInput {
  const name = input.name.trim();
  if (name.length === 0 || name.length > 80) {
    throw new ValidationError('Contact name must be between 1 and 80 characters.');
  }

  const rawPhone = input.phone ? input.phone.trim() : '';
  if (rawPhone.length > 30) {
    throw new ValidationError('Phone number must be 30 characters or fewer.');
  }

  const rawEmail = input.email ? input.email.trim() : '';
  if (rawEmail.length > 100) {
    throw new ValidationError('Email must be 100 characters or fewer.');
  }
  if (rawEmail.length > 0 && !SIMPLE_EMAIL_RE.test(rawEmail)) {
    throw new ValidationError('Enter a valid email address or leave email blank.');
  }

  const rawNotes = input.notes ? input.notes.trim() : '';
  if (rawNotes.length > 500) {
    throw new ValidationError('Notes must be 500 characters or fewer.');
  }

  return {
    name,
    phone: rawPhone.length > 0 ? rawPhone : null,
    email: rawEmail.length > 0 ? rawEmail : null,
    notes: rawNotes.length > 0 ? rawNotes : null,
  };
}

export function assertContactDeletable(linkedDebtCount: number, contactName: string): void {
  if (linkedDebtCount > 0) {
    throw new DomainRuleError(
      `Contact "${contactName}" has ${linkedDebtCount} linked debt record${linkedDebtCount > 1 ? 's' : ''} and cannot be deleted. Archive the contact instead.`
    );
  }
}

export function aggregateContactCurrencyPositions(
  debts: readonly {
    readonly direction: 'LENDING' | 'BORROWING';
    readonly currencyCode: string;
    readonly remainingMinor: MoneyMinorUnits;
    readonly status: 'OPEN' | 'PARTIALLY_REPAID' | 'SETTLED';
  }[]
): ContactCurrencyPosition[] {
  const byCurrency = new Map<
    string,
    { lent: MoneyMinorUnits; borrowed: MoneyMinorUnits }
  >();

  for (const debt of debts) {
    if (debt.status === 'SETTLED' || debt.remainingMinor <= 0) {
      continue;
    }
    const existing = byCurrency.get(debt.currencyCode) ?? {
      lent: toMoneyMinorUnits(0),
      borrowed: toMoneyMinorUnits(0),
    };
    if (debt.direction === 'LENDING') {
      existing.lent = addMinorUnits(existing.lent, debt.remainingMinor);
    } else {
      existing.borrowed = addMinorUnits(existing.borrowed, debt.remainingMinor);
    }
    byCurrency.set(debt.currencyCode, existing);
  }

  return Array.from(byCurrency.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currencyCode, pos]) => ({
      currencyCode,
      openLentMinor: pos.lent,
      openBorrowedMinor: pos.borrowed,
    }));
}

export function mapRawContactRecord(row: {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  is_archived: number;
  created_at_utc: string;
  updated_at_utc: string;
}): ContactRecord {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    notes: row.notes,
    isArchived: row.is_archived === 1,
    createdAtUtc: parseUtcIsoTimestamp(row.created_at_utc),
    updatedAtUtc: parseUtcIsoTimestamp(row.updated_at_utc),
  };
}
