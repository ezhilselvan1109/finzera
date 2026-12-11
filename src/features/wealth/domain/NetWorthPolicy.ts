import type { UtcIsoTimestamp } from '@core/domain/LocalDate';
import {
  addMinorUnits,
  convertMinorUnitsByRate,
  getCurrencyMinorUnitsDecimals,
  subtractMinorUnits,
  toMoneyMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import type { DebtRecord } from '@features/debts/domain/DebtPolicy';
import {
  resolveCurrentValuationRate,
  type FxFreshnessStatus,
  type FxRateEntry,
  type FxUnavailableReason,
} from '@features/fx/domain/FxConversionPolicy';

export type NetWorthItemKind =
  | 'BANK'
  | 'WALLET'
  | 'CASH'
  | 'LENDING_RECEIVABLE'
  | 'CREDIT_CARD_DUE'
  | 'BORROWING_LIABILITY';

export interface NetWorthLineItem {
  readonly id: string;
  readonly kind: NetWorthItemKind;
  readonly side: 'ASSET' | 'LIABILITY';
  readonly label: string;
  readonly subtitle: string;
  readonly nativeCurrencyCode: string;
  readonly nativeAmountMinor: MoneyMinorUnits;
  readonly convertedAmountMinor: MoneyMinorUnits | null;
  readonly fxAvailable: boolean;
  readonly fxFreshness?: FxFreshnessStatus;
  readonly fxReason?: FxUnavailableReason;
  readonly targetRoute: 'AccountDetails' | 'DebtDetails';
}

export interface NetWorthNativeCurrencyBucket {
  readonly currencyCode: string;
  readonly bankMinor: MoneyMinorUnits;
  readonly walletMinor: MoneyMinorUnits;
  readonly lendingMinor: MoneyMinorUnits;
  readonly cardDueMinor: MoneyMinorUnits;
  readonly borrowingMinor: MoneyMinorUnits;
  readonly totalAssetsMinor: MoneyMinorUnits;
  readonly totalLiabilitiesMinor: MoneyMinorUnits;
  readonly netWorthMinor: MoneyMinorUnits;
}

export interface NetWorthBalanceSheetSnapshot {
  readonly reportingCurrencyCode: string;
  readonly consolidatedAvailable: boolean;
  readonly consolidatedAssetsMinor: MoneyMinorUnits | null;
  readonly consolidatedLiabilitiesMinor: MoneyMinorUnits | null;
  readonly consolidatedNetWorthMinor: MoneyMinorUnits | null;
  readonly hasStaleRates: boolean;
  readonly missingFxPairs: readonly {
    readonly from: string;
    readonly to: string;
    readonly reason: FxUnavailableReason;
  }[];
  readonly nativeByCurrency: readonly NetWorthNativeCurrencyBucket[];
  readonly bankItems: readonly NetWorthLineItem[];
  readonly walletItems: readonly NetWorthLineItem[];
  readonly lendingItems: readonly NetWorthLineItem[];
  readonly cardItems: readonly NetWorthLineItem[];
  readonly borrowingItems: readonly NetWorthLineItem[];
  readonly bankTotalReportingMinor: MoneyMinorUnits | null;
  readonly walletTotalReportingMinor: MoneyMinorUnits | null;
  readonly lendingTotalReportingMinor: MoneyMinorUnits | null;
  readonly cardDueTotalReportingMinor: MoneyMinorUnits | null;
  readonly borrowingTotalReportingMinor: MoneyMinorUnits | null;
}

function convertNativeToReporting(params: {
  readonly amountMinor: MoneyMinorUnits;
  readonly currencyCode: string;
  readonly reportingCurrencyCode: string;
  readonly fxRates: readonly FxRateEntry[];
  readonly referenceNowUtc: UtcIsoTimestamp;
}):
  | { readonly available: true; readonly convertedMinor: MoneyMinorUnits; readonly freshness: FxFreshnessStatus }
  | { readonly available: false; readonly reason: FxUnavailableReason } {
  if (params.currencyCode === params.reportingCurrencyCode) {
    return {
      available: true,
      convertedMinor: params.amountMinor,
      freshness: 'MANUAL',
    };
  }
  const rateRes = resolveCurrentValuationRate({
    fromCurrencyCode: params.currencyCode,
    toCurrencyCode: params.reportingCurrencyCode,
    rates: params.fxRates,
    referenceNowUtc: params.referenceNowUtc,
  });
  if (!rateRes.available) {
    return { available: false, reason: rateRes.reason };
  }
  const convertedMinor = convertMinorUnitsByRate(
    params.amountMinor,
    getCurrencyMinorUnitsDecimals(params.currencyCode),
    getCurrencyMinorUnitsDecimals(params.reportingCurrencyCode),
    {
      numerator: rateRes.rateNumerator,
      denominator: rateRes.rateDenominator,
    }
  );
  return {
    available: true,
    convertedMinor,
    freshness: rateRes.freshness,
  };
}

/**
 * BR-FIN-018 & OD-P7-03:
 * Assets = Bank + Wallet/Cash + Open Lending Receivables.
 * Liabilities = Credit Card Outstanding + Open Borrowing Liabilities.
 * Net Worth = Assets - Liabilities.
 * Savings goals are NOT counted as separate assets (no double-counting).
 * Missing/expired FX yields explicit unavailable consolidated headline & native currency buckets.
 */
export function computeNetWorthBalanceSheet(params: {
  readonly accounts: readonly AccountRecord[];
  readonly debts: readonly DebtRecord[];
  readonly reportingCurrencyCode: string;
  readonly fxRates: readonly FxRateEntry[];
  readonly referenceNowUtc: UtcIsoTimestamp;
}): NetWorthBalanceSheetSnapshot {
  const nativeMap = new Map<
    string,
    {
      bank: MoneyMinorUnits;
      wallet: MoneyMinorUnits;
      lending: MoneyMinorUnits;
      cardDue: MoneyMinorUnits;
      borrowing: MoneyMinorUnits;
    }
  >();

  const ensureNative = (currencyCode: string) => {
    const existing = nativeMap.get(currencyCode) ?? {
      bank: toMoneyMinorUnits(0),
      wallet: toMoneyMinorUnits(0),
      lending: toMoneyMinorUnits(0),
      cardDue: toMoneyMinorUnits(0),
      borrowing: toMoneyMinorUnits(0),
    };
    nativeMap.set(currencyCode, existing);
    return existing;
  };

  let bankSum = toMoneyMinorUnits(0);
  let walletSum = toMoneyMinorUnits(0);
  let lendingSum = toMoneyMinorUnits(0);
  let cardSum = toMoneyMinorUnits(0);
  let borrowingSum = toMoneyMinorUnits(0);

  let bankFxOk = true;
  let walletFxOk = true;
  let lendingFxOk = true;
  let cardFxOk = true;
  let borrowingFxOk = true;
  let hasStaleRates = false;

  const missingPairsMap = new Map<
    string,
    { readonly from: string; readonly to: string; readonly reason: FxUnavailableReason }
  >();

  const bankItems: NetWorthLineItem[] = [];
  const walletItems: NetWorthLineItem[] = [];
  const lendingItems: NetWorthLineItem[] = [];
  const cardItems: NetWorthLineItem[] = [];
  const borrowingItems: NetWorthLineItem[] = [];

  for (const acc of params.accounts) {
    if (acc.isArchived) continue;

    if (acc.accountType === 'CREDIT_CARD') {
      const bucket = ensureNative(acc.currencyCode);
      bucket.cardDue = addMinorUnits(bucket.cardDue, acc.outstandingMinor);

      const conv = convertNativeToReporting({
        amountMinor: acc.outstandingMinor,
        currencyCode: acc.currencyCode,
        reportingCurrencyCode: params.reportingCurrencyCode,
        fxRates: params.fxRates,
        referenceNowUtc: params.referenceNowUtc,
      });
      if (conv.available) {
        cardSum = addMinorUnits(cardSum, conv.convertedMinor);
        if (conv.freshness === 'STALE') hasStaleRates = true;
      } else {
        cardFxOk = false;
        missingPairsMap.set(`${acc.currencyCode}/${params.reportingCurrencyCode}`, {
          from: acc.currencyCode,
          to: params.reportingCurrencyCode,
          reason: conv.reason,
        });
      }

      cardItems.push({
        id: acc.id,
        kind: 'CREDIT_CARD_DUE',
        side: 'LIABILITY',
        label: acc.name,
        subtitle: `Credit Card Due · ${acc.currencyCode}`,
        nativeCurrencyCode: acc.currencyCode,
        nativeAmountMinor: acc.outstandingMinor,
        convertedAmountMinor: conv.available ? conv.convertedMinor : null,
        fxAvailable: conv.available,
        fxFreshness: conv.available ? conv.freshness : undefined,
        fxReason: conv.available ? undefined : conv.reason,
        targetRoute: 'AccountDetails',
      });
      continue;
    }

    const bucket = ensureNative(acc.currencyCode);
    const isBank = acc.accountType === 'BANK';
    if (isBank) {
      bucket.bank = addMinorUnits(bucket.bank, acc.currentBalanceMinor);
    } else {
      bucket.wallet = addMinorUnits(bucket.wallet, acc.currentBalanceMinor);
    }

    const conv = convertNativeToReporting({
      amountMinor: acc.currentBalanceMinor,
      currencyCode: acc.currencyCode,
      reportingCurrencyCode: params.reportingCurrencyCode,
      fxRates: params.fxRates,
      referenceNowUtc: params.referenceNowUtc,
    });

    if (conv.available) {
      if (isBank) {
        bankSum = addMinorUnits(bankSum, conv.convertedMinor);
      } else {
        walletSum = addMinorUnits(walletSum, conv.convertedMinor);
      }
      if (conv.freshness === 'STALE') hasStaleRates = true;
    } else {
      if (isBank) bankFxOk = false;
      else walletFxOk = false;
      missingPairsMap.set(`${acc.currencyCode}/${params.reportingCurrencyCode}`, {
        from: acc.currencyCode,
        to: params.reportingCurrencyCode,
        reason: conv.reason,
      });
    }

    const lineItem: NetWorthLineItem = {
      id: acc.id,
      kind: isBank ? 'BANK' : 'WALLET',
      side: 'ASSET',
      label: acc.name,
      subtitle: `${isBank ? 'Bank Account' : 'Wallet / Cash'} · ${acc.currencyCode}`,
      nativeCurrencyCode: acc.currencyCode,
      nativeAmountMinor: acc.currentBalanceMinor,
      convertedAmountMinor: conv.available ? conv.convertedMinor : null,
      fxAvailable: conv.available,
      fxFreshness: conv.available ? conv.freshness : undefined,
      fxReason: conv.available ? undefined : conv.reason,
      targetRoute: 'AccountDetails',
    };
    if (isBank) {
      bankItems.push(lineItem);
    } else {
      walletItems.push(lineItem);
    }
  }

  for (const debt of params.debts) {
    if (debt.deletedAtUtc !== null || debt.status === 'SETTLED' || debt.remainingMinor <= 0) {
      continue;
    }

    const bucket = ensureNative(debt.currencyCode);
    const isLending = debt.direction === 'LENDING';
    if (isLending) {
      bucket.lending = addMinorUnits(bucket.lending, debt.remainingMinor);
    } else {
      bucket.borrowing = addMinorUnits(bucket.borrowing, debt.remainingMinor);
    }

    const conv = convertNativeToReporting({
      amountMinor: debt.remainingMinor,
      currencyCode: debt.currencyCode,
      reportingCurrencyCode: params.reportingCurrencyCode,
      fxRates: params.fxRates,
      referenceNowUtc: params.referenceNowUtc,
    });
    if (conv.available) {
      if (isLending) lendingSum = addMinorUnits(lendingSum, conv.convertedMinor);
      else borrowingSum = addMinorUnits(borrowingSum, conv.convertedMinor);
      if (conv.freshness === 'STALE') hasStaleRates = true;
    } else {
      if (isLending) lendingFxOk = false;
      else borrowingFxOk = false;
      missingPairsMap.set(`${debt.currencyCode}/${params.reportingCurrencyCode}`, {
        from: debt.currencyCode,
        to: params.reportingCurrencyCode,
        reason: conv.reason,
      });
    }

    const debtLine: NetWorthLineItem = {
      id: debt.id,
      kind: isLending ? 'LENDING_RECEIVABLE' : 'BORROWING_LIABILITY',
      side: isLending ? 'ASSET' : 'LIABILITY',
      label: debt.contactName,
      subtitle: `${isLending ? 'Receivable' : 'Payable'} · ${debt.currencyCode}${debt.dueDate ? ` · Due ${debt.dueDate}` : ''}`,
      nativeCurrencyCode: debt.currencyCode,
      nativeAmountMinor: debt.remainingMinor,
      convertedAmountMinor: conv.available ? conv.convertedMinor : null,
      fxAvailable: conv.available,
      fxFreshness: conv.available ? conv.freshness : undefined,
      fxReason: conv.available ? undefined : conv.reason,
      targetRoute: 'DebtDetails',
    };
    if (isLending) lendingItems.push(debtLine);
    else borrowingItems.push(debtLine);
  }

  const consolidatedAssetsOk = bankFxOk && walletFxOk && lendingFxOk;
  const consolidatedLiabilitiesOk = cardFxOk && borrowingFxOk;
  const consolidatedAvailable = consolidatedAssetsOk && consolidatedLiabilitiesOk;

  const consolidatedAssetsMinor = consolidatedAssetsOk
    ? addMinorUnits(addMinorUnits(bankSum, walletSum), lendingSum)
    : null;
  const consolidatedLiabilitiesMinor = consolidatedLiabilitiesOk
    ? addMinorUnits(cardSum, borrowingSum)
    : null;
  const consolidatedNetWorthMinor =
    consolidatedAvailable &&
    consolidatedAssetsMinor !== null &&
    consolidatedLiabilitiesMinor !== null
      ? subtractMinorUnits(consolidatedAssetsMinor, consolidatedLiabilitiesMinor)
      : null;

  const nativeByCurrency: NetWorthNativeCurrencyBucket[] = Array.from(nativeMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currencyCode, b]) => {
      const totalAssetsMinor = addMinorUnits(addMinorUnits(b.bank, b.wallet), b.lending);
      const totalLiabilitiesMinor = addMinorUnits(b.cardDue, b.borrowing);
      return {
        currencyCode,
        bankMinor: b.bank,
        walletMinor: b.wallet,
        lendingMinor: b.lending,
        cardDueMinor: b.cardDue,
        borrowingMinor: b.borrowing,
        totalAssetsMinor,
        totalLiabilitiesMinor,
        netWorthMinor: subtractMinorUnits(totalAssetsMinor, totalLiabilitiesMinor),
      };
    });

  return {
    reportingCurrencyCode: params.reportingCurrencyCode,
    consolidatedAvailable,
    consolidatedAssetsMinor,
    consolidatedLiabilitiesMinor,
    consolidatedNetWorthMinor,
    hasStaleRates,
    missingFxPairs: Array.from(missingPairsMap.values()),
    nativeByCurrency,
    bankItems,
    walletItems,
    lendingItems,
    cardItems,
    borrowingItems,
    bankTotalReportingMinor: bankFxOk ? bankSum : null,
    walletTotalReportingMinor: walletFxOk ? walletSum : null,
    lendingTotalReportingMinor: lendingFxOk ? lendingSum : null,
    cardDueTotalReportingMinor: cardFxOk ? cardSum : null,
    borrowingTotalReportingMinor: borrowingFxOk ? borrowingSum : null,
  };
}
