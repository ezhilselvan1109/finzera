# Data Model — Finzera

> **Document ID:** `DOC-ARC-004`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Minor-Unit Monetary Type System

Adapted directly from RUVILO's `MoneyPaise.ts` and generalized for Finzera:

```typescript
export type MoneyMinorUnits = number & { readonly __brand: 'MoneyMinorUnits' };
```

- **Representation:** Integer count of smallest currency unit (`10^minor_units`). Example for `INR` (`minor_units = 2`): `₹1,250.50` -> `125050`. Zero-decimal currencies (`JPY`, `minor_units = 0`): `¥1,250` -> `1250`.
- **Arithmetic Rules:**
  - Addition/Subtraction: strict `Number.isSafeInteger` checks throwing `ValidationError` on overflow/float.
  - Multiplication/Division/Percentages (splits, budgets, insights, annualization): `BigInt` half-up rounding (`roundHalfUpBigInt`) guaranteeing zero IEEE-754 drift.
- **Historical Currency Handling (`ASM-003`, `OD-011`):**
  - Every `transactions` row snapshots `currency_code` (and `accounts` stores `currency_code` + `currency_minor_units`) at creation time.
  - Changing the app's display currency in Settings never silently divides or mutates historical stored integer amounts (`amount_minor`); historical transactions render with their recorded `currency_code`.

---

## 2. Core Domain Entities & Invariants

| Entity | Key Domain Attributes | State Machine / Lifecycle | Core Invariants |
|---|---|---|---|
| **Account** | `id`, `name`, `accountType` (`BANK`\|`WALLET`\|`CREDIT_CARD`), `currencyCode`, `openingBalanceMinor`, `currentBalanceMinor`, `outstandingMinor`, `creditLimitMinor`, `statementDay`, `dueDay`, `isArchived` | `ACTIVE <-> ARCHIVED` | `BANK`/`WALLET` maintain `outstandingMinor === 0`; `CREDIT_CARD` maintains `creditLimitMinor > 0` and `availableCredit = MAX(0, creditLimitMinor - outstandingMinor)`. |
| **Transaction** | `id`, `txType`, `amountMinor`, `signedDeltaMinor`, `accountId`, `toAccountId`, `categoryId`, `subcategoryId`, `parentTransactionId`, `isSplit`, `txDate`, `txTime`, `deletedAtUtc` | `ACTIVE -> SOFT_DELETED` | `amountMinor > 0`; `TRANSFER` requires `toAccountId !== accountId`; `REFUND` requires `SUM(siblingRefunds) <= parent.amountMinor`. |
| **TransactionSplit** | `id`, `transactionId`, `categoryId`, `subcategoryId`, `amountMinor` | Owned by parent Transaction | Parent `isSplit === 1` iff `splits.length >= 2` and `SUM(splits.amountMinor) === parent.amountMinor`. |
| **Category** | `id`, `parentId`, `name`, `txType` (`EXPENSE`\|`INCOME`), `iconName`, `colorHex`, `isArchived` | `ACTIVE <-> ARCHIVED` | Max hierarchy depth = 2 (Category -> Subcategory); child `txType === parent.txType`. |
| **Tag** | `id`, `name`, `colorHex` | `ACTIVE -> DELETED` | Case-insensitive unique name; deleting unlinks `transaction_tags` without touching transactions. |
| **ScheduledTransaction** | `id`, `title`, `txType`, `amountMinor`, `frequency`, `intervalCount`, `startDate`, `endDate`, `nextDueDate`, `executionMode`, `status` | `ACTIVE <-> PAUSED -> COMPLETED` | `endDate >= startDate`; `AUTO_POST` uses unique `(scheduled_transaction_id, occurrence_date)` idempotency key. |
| **Budget** | `id`, `name`, `limitMinor`, `periodType`, `startDate`, `endDate`, `categoryIds[]`, `alertThresholds` | `ACTIVE <-> INACTIVE` | `limitMinor > 0`; spent calculated dynamically from non-deleted `EXPENSE`/`transaction_splits` minus `REFUND`. |
| **Debt & Repayment** | `id`, `contactId`, `direction` (`LENDING`\|`BORROWING`), `principalMinor`, `remainingMinor`, `status`, `dueDate` | `OPEN -> PARTIALLY_REPAID -> SETTLED` (reversible on repayment delete) | `0 <= remainingMinor <= principalMinor`; `remainingMinor === principalMinor - SUM(activeRepayments)`. |
| **SavingsGoal** | `id`, `name`, `targetMinor`, `savedMinor`, `targetDate`, `linkedAccountId`, `status` | `ACTIVE -> COMPLETED -> ARCHIVED` | `targetMinor > 0`; `savedMinor >= 0`; withdrawal `<= savedMinor`. |
| **Subscription** | `id`, `serviceName`, `amountMinor`, `billingCycle`, `nextBillingDate`, `status` | `ACTIVE <-> PAUSED -> CANCELLED` | `monthlyEquivalent = roundHalfUpBigInt` (`YEARLY / 12`, `WEEKLY * 52 / 12`). |

---

## 3. Debt State Machine Diagram

```mermaid
stateDiagram-v2
    [*] --> OPEN : Create Debt (remaining = principal)
    OPEN --> PARTIALLY_REPAID : Repayment (0 < amount < remaining)
    OPEN --> SETTLED : Repayment (amount == remaining)
    PARTIALLY_REPAID --> PARTIALLY_REPAID : Partial Repayment (amount < remaining)
    PARTIALLY_REPAID --> SETTLED : Final Repayment (amount == remaining)
    SETTLED --> PARTIALLY_REPAID : Delete/Reduce Repayment (0 < remaining < principal)
    PARTIALLY_REPAID --> OPEN : Delete All Repayments (remaining == principal)
```


## 4. Approved Multi-Currency V1 Domain Requirements (OD-011)

Multi-currency support is included in v1. The domain model must distinguish:

1. **Account currency:** The currency in which an account's ledger balance and credit-card outstanding are maintained.
2. **Transaction original currency:** The currency and integer minor-unit amount entered for the transaction. Historical values are immutable snapshots and must never be reinterpreted when the reporting currency changes.
3. **Reporting currency:** The user-selected currency used for consolidated Home, Analysis, and Net Worth totals.
4. **FX conversion snapshot:** Whenever a value is converted for a financial posting or historical reporting snapshot, preserve the applied rate and effective timestamp/source metadata. The precise schema, rate provider, manual override policy, cross-currency transfer behavior, fee treatment, and rounding strategy remain OD-016 for Step 03.
5. **No mixed-currency addition:** Values denominated in different currencies must never be summed directly. Convert them to a common reporting currency using a defined FX snapshot first.
6. **Home Net Cash/Card Balance:** Sum converted bank and wallet balances, then subtract converted credit-card outstanding, all in the selected reporting currency. Show source-currency balances and conversion details separately.

The existing `currencyCode` fields are necessary but not sufficient to complete multi-currency accounting. Step 03 must resolve OD-016 and update the schema before implementation.