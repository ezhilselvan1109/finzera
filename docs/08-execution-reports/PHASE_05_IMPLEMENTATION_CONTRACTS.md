# Finzera — `PHASE-05` Implementation Contracts & Pre-Coding Decisions

> **Document ID:** `DOC-EXE-011`  
> **Phase:** `PHASE-05` — Extended Ledger Operations (`FEAT-03-04`, `FEAT-03-06`, `FEAT-05-03`)  
> **Baseline:** `dev` @ `6d732cd` · `MIG-001` (`v1`) + `MIG-002` (`v2`) · Owner Decisions `OD-001`–`OD-016` Approved  
> **Status:** **`CLOSED — OWNER APPROVED (2026-12-10)`** *(All four `OD-P5-01..04` decisions Option A and `PHASE-05` execution approved; implemented in `PHASE-05`.)*  
> **Date:** 2026-12-10

---

## 1. Non-Negotiable Architecture & Domain Baseline

All `PHASE-05` work MUST obey previously ratified contracts and decisions:

1. **Database Architecture (`OD-006`):** Hand-written typed repositories + serialized `TransactionManager` (`BEGIN IMMEDIATE` / `ROLLBACK`), zero ORM, zero SQL in UI screens, **zero `MIG-003` needed** (all schema primitives exist in `MIG-001`/`MIG-002`).
2. **Forms (`OD-007`):** Controlled React state + `useControlledForm` + Zod 4 schemas; inline validation errors; **no React Hook Form**.
3. **Monetary Arithmetic (`BR-FIN-011`):** Exclusively `MoneyMinorUnits` / `BigInt` with deterministic `roundHalfUpBigInt`; zero IEEE-754 floating-point math.
4. **Multi-Currency Policy (`OD-016`, `BR-FIN-019`):** Preserve original currency and minor-unit amounts; immutable historical FX snapshots; never aggregate unlike currencies without valid conversion.
5. **Local-First UI Rules:** Zero `LoadingSkeleton` on local reads; zero routine `ToastBanner`; use `StateBanner`, `ConfirmationModal`, and optional `UndoSnackbar`.

---

## 2. Contract Group A — `FEAT-03-04` (Split Expense)

### Standard Contract Specification

- **Eligibility:** Split mode (`is_split = 1`) applies exclusively to `EXPENSE` transactions (never `INCOME`, `TRANSFER`, `REFUND`, or `ADJUSTMENT`). Switching transaction type away from `EXPENSE` on `SCR-010` clears/disables split state cleanly with warning if edits were started.
- **Line-Item Constraints (`BR-FIN-014`, `FR-TRN-004`):**
  - `splits.length >= 2`
  - Every split row: active `categoryId` (`EXPENSE` type — or preserved historical category on Edit per `BR-FIN-010`), optional matching child `subcategoryId`, strictly positive `amountMinor > 0`, optional trimmed `note` (`<= 200` chars).
  - Exact Sum Invariant: `SUM(splits[i].amountMinor) === parent.amountMinor` (verified via `BigInt` sum in domain validator before DB write). Remaining / overallocated minor-unit diff displays live inside `SplitExpenseEditor` and blocks Save whenever `diff !== 0`.
- **Balance Impact (`BR-FIN-014`):** Parent payment `account_id` is debited/charged **once** by `parent.amountMinor` (Bank/Wallet `current_balance_minor -= amountMinor`, Credit Card `outstanding_minor += amountMinor`). Split rows never touch `accounts`.
- **Atomic Persistence:** Creating or editing a Split Expense inserts/updates parent `transactions` (`is_split = 1`) and atomically replaces child rows in `transaction_splits` inside one `TransactionManager.runInTransaction` block.
- **Edit, Soft-Delete, Undo & Duplicate (`BR-FIN-009`, `FR-TRN-005`):**
  - Enable `Edit` (modifying splits, toggling split ON <-> OFF, changing amount/account), `Soft-Delete` (reversing parent account balance; retaining `transaction_splits` attached to soft-deleted parent for `UndoSnackbar` recovery), `Undo`, and `Duplicate` (cloning split rows into new draft with today's date/time).
  - Blocked from `Edit`/`Delete` if parent has `activeRefundCount > 0` (`BR-FIN-013`).
- **UI Presentation:**
  - `SCR-010`: `Split across categories` `AppSwitch` toggles between standard single `CategorySelectorSheet` and `SplitExpenseEditor` (auto-populates 2 initial empty rows when toggled ON; `+ Add Split` / remove row controls above minimum 2 rows).
  - `SCR-011`: Displays `"Split across N categories"` pill + `Split Breakdown` `ListCard` listing each category/subcategory, note, and minor-unit amount summing to parent.

### Open Decision `OD-P5-01` — Parent Row `category_id` Storage When `is_split = 1`

| Option | Behavior | Pros | Cons |
|---|---|---|---|
| **Option A *(Recommended)*** | Set `transactions.category_id = NULL` and `subcategory_id = NULL` whenever `is_split = 1`; store all categories solely in `transaction_splits`. | Zero double-counting ambiguity in category reports/filters (`TransactionQueryRepository` already checks `transaction_splits`); clean toggle back to un-split. | Requires `"Split (N)"` display fallback in row/header renderers when `isSplit && !categoryName` (`FR-TRN-004` explicitly permits `NULL`). |
| **Option B** | Mirror the largest (or first) split's `category_id` on `transactions.category_id` as a "primary" category. | Parent row always has a non-null `category_id`. | High risk of double-counting or stale parent `category_id` mismatch if queries don't guard `is_split = 0` everywhere. |

**Recommendation:** **Approve Option A.**

---

## 3. Contract Group B — `FEAT-03-06` (Partial & Full Expense Refunds)

### Standard Contract Specification

- **Eligible Parent:** Refund can only be initiated on an active (`deleted_at_utc IS NULL`), non-refund/non-transfer/non-adjustment/non-debt `EXPENSE` transaction (`tx_type = 'EXPENSE'`) whose `refundableRemainingMinor = parent.amountMinor - SUM(active child REFUND.amountMinor) > 0`.
- **Numeric Validation (`BR-FIN-013`, `TC-FIN-006`):**
  - `0 < refundAmountMinor <= refundableRemainingMinor` (rejects zero, negative, or over-refund inline showing exact remaining refundable balance).
  - Refund currency MUST equal `parent.currencyCode` (v1 integer remaining invariant check).
- **Balance Impact (`BR-FIN-012`, `BR-FIN-013`):**
  - `tx_type = 'REFUND'`, `parent_transaction_id = parent.id`.
  - If destination `refundAccount.accountType === 'CREDIT_CARD'`: `outstanding_minor -= refundAmountMinor` (Note: if card refund causes `outstanding_minor < 0`, e.g., refund after bill already paid, allow negative `outstanding_minor` credit balance on card cleanly OR inspect existing `AccountPolicy` — current `MIG-001` `accounts.outstanding_minor` has no `>= 0` CHECK constraint so card credit statement balances work accurately without losing money).
  - If destination `refundAccount.accountType` is `'BANK'` or `'WALLET'`: `current_balance_minor += refundAmountMinor`.
- **Cashflow & Reporting (`BR-FIN-013`):**
  - **NEVER** counts as gross `INCOME`.
  - Subtracts from period Expense (`Net Expense = SUM(EXPENSE) - SUM(REFUND)`) and net category spend (`EXPENSE + splits - REFUND`) across `TransactionQueryRepository`, `HomeDashboardUseCase`, AND **`TransactionsListScreen` (fixing existing `lines 220–232` defect)**.
- **Historical FX Snapshot Inheritance (`OD-016` / `BR-FIN-019 §6`):**
  - Child `REFUND` inherits the parent `EXPENSE`'s immutable FX snapshot (`appliedFxNumerator`, `appliedFxDenominator`, `fxRateScale`, `fxEffectiveDate`, `fxRetrievedUtc`, `fxSource`, `fxProviderName`, `reportingCurrencyAtPost`), computing `convertedReportingMinor` proportionally using parent's exact rational FX ratio (`roundHalfUpBigInt`), ensuring a 100% full refund nets `convertedReportingMinor` to `0` regardless of newer FX rate changes.
- **UI Flow (`SCR-011` + `RecordRefundSheet`):**
  - On eligible `EXPENSE` `SCR-011`: expose `Record Refund` action (disabled/hidden when `refundableRemainingMinor === 0` or deleted) + show `Refunds` card listing linked refund entries (each clickable to its own `SCR-011`) and total refunded vs remaining refundable balance.
  - On `REFUND` `SCR-011`: display `"Linked to Parent Expense"` navigation row back to parent `SCR-011`.

### Open Decision `OD-P5-02` — Split-Parent Refund Allocation (`is_split = 1`)

*Note: Even though `transaction_splits` has category rows, refunds occur against a parent `EXPENSE`. What happens if the user records a refund against a Split Expense?*

| Option | Behavior | Pros | Cons |
|---|---|---|---|
| **Option A *(Recommended)*** | Allow refunding a Split Expense: if `parent.isSplit === true`, require the user in `RecordRefundSheet` to either select **one category from the parent's split rows** (validating `refund <= split_category_remaining` or parent remaining) **OR** choose `"Full Receipt Refund"` (only when refunding 100% of remaining expense, setting `category_id = NULL` with analytics/budgets crediting each split proportionally in `PHASE-06/07`). | Accurate per-category budgets (`FEAT-06-01`) with **zero schema changes** (`transactions.category_id` already exists). | Slightly richer sheet UI when parent `isSplit = 1`. |
| **Option B** | Always set `category_id = NULL` when refunding a `is_split = 1` parent, crediting total net Expense globally and allocating pro-rata across parent's splits in `PHASE-06/07` via `roundHalfUpBigInt`. | Simpler sheet UI (`0` extra category picker). | Partial refunds (e.g., returning 1 grocery item out of a Grocery+Electronics split) reduce Electronics budget artificially. |
| **Option C** | Block partial refunds on `is_split = 1` expenses in v1 (allow full 100% refund only). | Zero pro-rata rounding complexity. | Restricts legitimate partial returns on multi-category store receipts. |

**Recommendation:** **Approve Option A** (for non-split parent, auto-copy parent `category_id` / `subcategory_id`; for split parent, pick affected split category or `"Full Receipt"` when `amount === remaining`).

### Open Decision `OD-P5-03` — Refund Destination Account Flexibility & Child Refund Mutability

1. **Refund Destination Account:**
   - **Option A *(Recommended)*:** Pre-select parent expense's `accountId` (if still active) while allowing selection of **any active Bank/Wallet/Card account in the same `currencyCode`** (covers e.g. returning an item paid by Card and receiving store/UPI refund to Bank, or vice-versa; rejects cross-currency destination in v1).
   - **Option B:** Strictly lock destination account to `parent.accountId` only (blocked if original account archived).
   - **Recommendation:** **Approve Option A.**
2. **Refund Edit / Soft-Delete + Parent Lock:**
   - **Option A *(Recommended)*:** Keep existing `TransactionReversalPolicy` guard blocking `Edit`/`Delete` on parent Expense while `activeRefundCount > 0` (`BR-FIN-009`), allow **Soft-Delete (+ Undo)** on individual `REFUND` transactions (atomically restoring bank/card balance and restoring refundable headroom on parent), and disable direct `Edit`/`Duplicate` on `REFUND` (`"Delete refund and re-record if amount/date needs correction"`).
   - **Option B:** Also allow full `Edit` on `REFUND` rows (validating remaining headroom) and/or cascade-delete child refunds on parent delete.
   - **Recommendation:** **Approve Option A.**

---

## 4. Contract Group C — `FEAT-05-03` (Account Balance Adjustment)

### Standard Contract Specification (`BR-FIN-012`, `FR-ACC-003`, `TC-ACC-003`, `TC-FIN-009`)

- **Trigger (`SCR-016`):** Active (non-archived) Bank, Wallet, or Credit Card on `AccountDetailsScreen` exposes `Adjust Balance` (or `Adjust Outstanding` for Credit Card) action opening `BalanceAdjustmentSheet` (`UI-038`).
- **Balance Math & Sign Convention:**
  - **Bank / Wallet:** User enters `targetBalanceMinor` (`>= 0` default non-negative balance for Wallet, or valid safe integer supporting bank overdraft per `FR-ACC-003`).
    - `signedDeltaMinor = targetBalanceMinor - account.currentBalanceMinor`
    - `currentBalanceDeltaMinor = signedDeltaMinor` (`outstandingDeltaMinor = 0`)
    - Verified invariant: `oldBalance + signedDeltaMinor === targetBalanceMinor`; `openingBalanceMinor` NEVER modified (`TC-FIN-009`).
  - **Credit Card:** User enters `targetOutstandingMinor` (`>= 0`).
    - `signedDeltaMinor = targetOutstandingMinor - account.outstandingMinor`
    - `outstandingDeltaMinor = signedDeltaMinor` (`currentBalanceDeltaMinor = 0`)
    - Positive `signedDeltaMinor` increases card `outstanding_minor` (e.g., unlogged interest/fee discrepancy); negative `signedDeltaMinor` decreases card `outstanding_minor`.
    - Verified invariant: `oldOutstanding + signedDeltaMinor === targetOutstandingMinor`; `openingBalanceMinor` NEVER modified.
- **Zero-Delta Rejection (`FR-ACC-003`):** If `signedDeltaMinor === 0`, block submit with inline error: `"Target balance already matches current balance."`
- **Persistence:**
  - `tx_type = 'ADJUSTMENT'`
  - `amount_minor = ABS(signedDeltaMinor)` (`> 0`, satisfies SQLite `CHECK (amount_minor > 0)`)
  - `signed_delta_minor = signedDeltaMinor` (non-zero signed integer)
  - `currency_code = account.currencyCode`
  - `category_id = NULL`, `subcategory_id = NULL`
  - `title = 'Balance Adjustment'` (or formatted label `"Balance Adjustment"`)
  - `notes = trimmedOptionalReason` (`<= 500` chars)
  - Atomic FX snapshot persisted via `buildImmutableTransactionFxSnapshot` (so detail sheet can display reporting equivalent cleanly, even though adjustments stay excluded from Expense/Income KPIs).
- **Reporting & Cashflow Exclusion (`BR-FIN-012`):**
  - Excluded from `Income`, `Expense`, `Net Savings`, Category charts, and Budget spending across `HomeDashboardUseCase`, `TransactionQueryRepository`, AND **`TransactionsListScreen` (fixing existing `line 226` defect)**.
- **Ledger Display Fix:**
  - Update shared `TransactionPolicy` display helper (used by `HomeScreen`, `TransactionsListScreen`, `CustomDateViewScreen`, `AccountDetailsScreen`, `TransactionDetailsScreen`) so `ADJUSTMENT`:
    - Displays exact `+` / `-` sign derived from `signedDeltaMinor` (`BANK`/`WALLET`: `+` if `delta > 0`, `-` if `delta < 0`; `CREDIT_CARD`: `Adj +` / `Adj -` matching outstanding increase/decrease) rather than defaulting to Expense `-`.
    - Neutral status pill (`ADJUSTMENT`) and distinct adjustment icon instead of red expense arrow.
- **Mutability (`BR-FIN-009`):**
  - Allow **Soft-Delete (+ Undo)** on `ADJUSTMENT` rows (atomically reversing `signedDeltaMinor` back off `current_balance_minor` or `outstanding_minor`), and disable direct `Edit` / `Duplicate` (`"Delete adjustment and record a new reconciliation if needed"`).

---

## 5. Contract Group D — Ledger `TypeTab` & Schema Confirmation

### Open Decision `OD-P5-04` — Transactions `TypeTab` Visibility for `REFUND` and `ADJUSTMENT`

Currently `TransactionsListScreen` (`SCR-008`) has 4 tabs (`All | Expense | Income | Transfer`) where SQL checks `t.tx_type = ?` for non-`ALL` tabs (`TransactionQueryRepository.ts:121-124`).

| Option | Behavior | Pros | Cons |
|---|---|---|---|
| **Option A *(Recommended)*** | Keep `All` tab showing **all** active ledger rows (`EXPENSE`, `INCOME`, `TRANSFER`, `REFUND`, `ADJUSTMENT`); keep `Income` (`INCOME`) and `Transfer` (`TRANSFER`) strict; make **`Expense` tab include `'EXPENSE'` and `'REFUND'`** (with clear `Refund` badge & `+` sign) because `REFUND` offsets `Expense` spend in the filtered Expense KPI strip. | Period `Expense` tab total (`EXPENSE - REFUND`) matches the visible rows in that tab 100%; users don't get confused why `Expense` KPI is lower than the rows shown. | `Expense` tab displays both red `-` expense rows and green `+` `Refund` offset rows. |
| **Option B** | Keep `Expense` strictly `t.tx_type = 'EXPENSE'` and surface `REFUND` / `ADJUSTMENT` only under `All`, `AccountDetails`, and parent `SCR-011`. | Simpler strict 1-type filter semantics. | Filtered `Expense` tab KPI sum (`EXPENSE - REFUND`) either diverges from visible rows or hides net refund offsets. |

**Recommendation:** **Approve Option A** *(also confirm `FilterTransactionsSheet` optional `REFUND` / `ADJUSTMENT` chip or keep 3 user types while letting `All` show everything)*.

### Migration Decision (`MIG-003`)

- **Confirmed:** **NO `MIG-003` database migration is required.** Current production target schema stays `v2` (`MIG-001` + `MIG-002`).

---

## 6. Owner Sign-Off Checklist (Gate to Authorize `PHASE-05`)

To unblock `PHASE-05` (`TSK-0304-01`, `TSK-0306-01`, `TSK-0503-01`), Product Owner approval is requested on:

- [x] **`OD-P5-01`:** Parent `transactions.category_id = NULL` when `is_split = 1` *(**OWNER APPROVED Option A — 2026-12-10**)*
- [x] **`OD-P5-02`:** Refund on Split Expense picks split category or `"Full Receipt Refund"` (`category_id = NULL`) *(**OWNER APPROVED Option A — 2026-12-10**)*
- [x] **`OD-P5-03`:** Refund destination allows any active same-currency account; Refund allows Soft-Delete + Undo while locking parent Expense until refunds are deleted *(**OWNER APPROVED Option A — 2026-12-10**)*
- [x] **`OD-P5-04`:** Ledger `Expense` tab includes `REFUND` offset rows alongside `EXPENSE` (`All` includes `REFUND` & `ADJUSTMENT`) *(**OWNER APPROVED Option A — 2026-12-10**)*
- [x] **Schema Confirmation:** Proceed on existing `MIG-001`/`MIG-002` (`v2`) with **no `MIG-003`** needed.
- [x] **Execution Authorization:** Explicitly authorized and implemented (`TSK-0304-01`, `TSK-0306-01`, `TSK-0503-01` COMPLETE).
