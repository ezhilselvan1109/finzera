# Finzera — `PHASE-05` Pre-Implementation Readiness Audit

> **Document ID:** `DOC-EXE-010`  
> **Stage:** `PHASE-05` Pre-Implementation Readiness Audit (Stage B)  
> **Target Phase:** `PHASE-05` — Extended Ledger Operations (`FEAT-03-04`, `FEAT-03-06`, `FEAT-05-03`)  
> **Baseline Commit:** `6d732cd` (`dev == origin/dev`)  
> **Date:** 2026-12-10  
> **Readiness Verdict:** **`READY WITH OPEN DECISIONS`** *(Upstream dependencies & schema satisfied; `PHASE-05` coding blocked pending explicit Product Owner authorization and contract sign-off in [PHASE_05_IMPLEMENTATION_CONTRACTS.md](./PHASE_05_IMPLEMENTATION_CONTRACTS.md))*

---

## 1. Executive Summary

All upstream dependencies required for `PHASE-05` (`PHASE-00` through `PHASE-04`, including `MIG-001` v1, `MIG-002` v2, core transactions, FX engine, categories, accounts, credit cards, and shared form/sheet primitives) are **COMPLETE** and verified. Crucially, inspection of `0001_initial_v1_schema.ts` confirms that the tables and columns needed for `FEAT-03-04` (`is_split`, `transaction_splits`), `FEAT-03-06` (`'REFUND'`, `parent_transaction_id`), and `FEAT-05-03` (`'ADJUSTMENT'`, `signed_delta_minor`) are **already provisioned in `MIG-001`**, meaning **no `MIG-003` database migration is needed** for baseline `PHASE-05`.

However, code inspection uncovered **5 concrete implementation gaps** and **4 policy questions** (split header category, split-parent refund allocation, refund destination/lifecycle, and `ADJUSTMENT`/TypeTab display semantics) that must be locked via Product Owner approval before writing code.

---

## 2. `PHASE-05` Scope Verification

Cross-checked [FEATURE_CATALOG.md](../05-feature-catalog/FEATURE_CATALOG.md), [IMPLEMENTATION_PHASES.md](../03-implementation-planning/IMPLEMENTATION_PHASES.md), [IMPLEMENTATION_TASK_BREAKDOWN.md](../03-implementation-planning/IMPLEMENTATION_TASK_BREAKDOWN.md), and [FEATURE_TRACEABILITY_MATRIX.md](../06-project-governance/FEATURE_TRACEABILITY_MATRIX.md):

| Feature ID | Task ID | Feature Name | Priority / Module | Status |
|---|---|---|---|---|
| `FEAT-03-04` | `TSK-0304-01` | Split Expense (`Split across categories`, `SplitExpenseEditor`) | `P1` · `03 Transactions` | `BLOCKED` *(Awaiting `PHASE-05` auth & Contract Sign-Off)* |
| `FEAT-03-06` | `TSK-0306-01` | Partial & Full Expense Refunds (`RecordRefundSheet`) | `P1` · `03 Transactions` | `BLOCKED` *(Awaiting `PHASE-05` auth & Contract Sign-Off)* |
| `FEAT-05-03` | `TSK-0503-01` | Account Balance Adjustment (`BalanceAdjustmentSheet`) | `P1` · `05 Accounts` | `BLOCKED` *(Awaiting `PHASE-05` auth & Contract Sign-Off)* |

---

## 3. Requirements, Rules, Screens & Tests Traceability

| Feature | PRD / FRD | Functional Req | UI Spec / Screens | UI Entries / Components | Business Rules | Acceptance Criteria | Test Cases |
|---|---|---|---|---|---|---|---|
| `FEAT-03-04` | `PR-006` | `FR-TRN-004` | `SCR-010`, `SCR-011` *(+ read compat `SCR-007/008/014`)* | `UI-018` · `SplitExpenseEditor`, `AmountInput`, `CategorySelectorSheet`, `AppSwitch` | `BR-FIN-014`, `BR-FIN-009`, `BR-FIN-010`, `BR-FIN-011`, `BR-FIN-019` | `AC-TRN-004` | `TC-TRN-004`, `TC-FIN-004` |
| `FEAT-03-06` | `PR-006`, `PR-008` | `FR-TRN-006` | `SCR-011` (`RecordRefundSheet`), `SCR-008` | `UI-016` · `BottomSheetModal`, `AmountInput`, `AccountSelectorField`, `StateBanner` | `BR-FIN-013`, `BR-FIN-009`, `BR-FIN-010`, `BR-FIN-019 §6` (`OD-016`) | `AC-TRN-006` | `TC-TRN-006`, `TC-FIN-006` |
| `FEAT-05-03` | `PR-007` | `FR-ACC-003` | `SCR-016` (`BalanceAdjustmentSheet`), `SCR-011` | `UI-038` · `BottomSheetModal`, `AmountInput`, `AppInput`, `KeyValueRow`, `AppButton` | `BR-FIN-012`, `BR-FIN-009`, `BR-FIN-011` | `AC-ACC-003` | `TC-ACC-003`, `TC-FIN-009` |

All owner technical decisions `OD-001`–`OD-016` are `CLOSED — OWNER APPROVED` (`OD-006` Typed Repos + `TransactionManager`, `OD-007` Controlled State + Zod 4, `OD-016` Option B + Contracts `1`–`4`).

---

## 4. Existing Schema & `MIG-003` Assessment (`MIG-001` v1 + `MIG-002` v2)

Inspected [0001_initial_v1_schema.ts](../../src/database/migrations/0001_initial_v1_schema.ts) (`lines 125–202`) and [0002_fx_multi_currency.ts](../../src/database/migrations/0002_fx_multi_currency.ts) (`lines 1–113`):

### 4.1 Already Provisioned in `MIG-001` / `MIG-002`

1. **`transactions.tx_type` CHECK:** Already allows `'REFUND'` and `'ADJUSTMENT'` (`0001_initial_v1_schema.ts:127-137`).
2. **Signed Delta & Split/Parent Columns on `transactions`:**
   - `amount_minor INTEGER NOT NULL CHECK (amount_minor > 0)` (`:139`)
   - `signed_delta_minor INTEGER NULL` (`:140`) — accepts positive or negative integer delta for `ADJUSTMENT` while `amount_minor = ABS(signed_delta_minor) > 0`
   - `category_id TEXT NULL REFERENCES categories(id) ON DELETE RESTRICT` (`:144`)
   - `parent_transaction_id TEXT NULL REFERENCES transactions(id) ON DELETE RESTRICT` (`:146`) + partial index `idx_tx_parent` (`:183-185`)
   - `is_split INTEGER NOT NULL DEFAULT 0 CHECK (is_split IN (0, 1))` (`:151`)
3. **`transaction_splits` Table (`0001_initial_v1_schema.ts:187-201`):**
   - Columns: `id TEXT PRIMARY KEY`, `transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE`, `category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT`, `subcategory_id TEXT NULL REFERENCES categories(id) ON DELETE RESTRICT`, `amount_minor INTEGER NOT NULL CHECK (amount_minor > 0)`, `note TEXT NULL`, `created_at_utc TEXT NOT NULL`
   - Indexes: `idx_splits_tx(transaction_id)` and `idx_splits_cat(category_id)`
4. **`MIG-002` FX Snapshot Columns on `transactions`:** `applied_fx_numerator`, `applied_fx_denominator`, `fx_rate_scale`, `fx_effective_date`, `fx_retrieved_utc`, `fx_source`, `fx_provider_name`, `reporting_currency_at_post`, `converted_reporting_minor`.

### 4.2 `MIG-003` Necessity Conclusion

**`MIG-003` is NOT REQUIRED for baseline `PHASE-05`.** Every table, foreign key, index, and column needed for `FEAT-03-04`, `FEAT-03-06`, and `FEAT-05-03` already exists in `MIG-001` (`v1`) and `MIG-002` (`v2`). `BalanceAdjustmentSheet` `reasonNote` persists cleanly in `transactions.notes` (with `title = 'Balance Adjustment'` or user-entered label). `MIG-003` remains reserved solely for conditional pre-release search/composite index tuning per [DATABASE_MIGRATION_PLAN.md](../04-technical-architecture/DATABASE_MIGRATION_PLAN.md).

---

## 5. Existing Codebase Audit & Verified Gaps

### 5.1 What Already Supports `PHASE-05`

- [transactionRowMapper.ts](../../src/features/transactions/repositories/transactionRowMapper.ts): Already maps `signedDeltaMinor`, `parentTransactionId`, `isSplit`, and all `fxSnapshot` fields onto `TransactionRecord`.
- [TransactionRepository.ts](../../src/features/transactions/repositories/TransactionRepository.ts): Already exposes `countActiveRefundsForParent(parentTxId, conn)` (`lines 54–65`).
- [TransactionQueryRepository.ts](../../src/features/transactions/repositories/TransactionQueryRepository.ts): Already includes `EXISTS (SELECT 1 FROM transaction_splits ts ...)` in category filter SQL (`lines 144–148`), already subtracts `REFUND` from expense in `cashflowByCurrency` (`lines 268–269, 291, 327`), and already restricts KPI SQL to `('EXPENSE', 'INCOME', 'REFUND')` (`lines 260, 285, 332`).
- [HomeDashboardUseCase.ts](../../src/features/home/use-cases/HomeDashboardUseCase.ts): Already skips `ADJUSTMENT` (`line 264`) and subtracts `REFUND` from consolidated `totalExpMinor` (`lines 282–284`).
- [CategoryRepository.ts](../../src/features/categories/repositories/CategoryRepository.ts): Already counts `transaction_splits` (`line 95`) before deleting unused categories.
- [TransactionReversalPolicy.ts](../../src/features/transactions/domain/TransactionReversalPolicy.ts): Already guards parent expenses with `activeRefundCount > 0` (`lines 50–54`).

### 5.2 Critical Implementation Gaps & Defects Discovered

1. **`TransactionsListScreen.tsx` Cashflow Strip Bug (`lines 220–232`):**
   - Currently treats `row.txType === 'REFUND'` inside `if (row.txType === 'INCOME' || row.txType === 'REFUND')` (inflating `consolidatedIncomeMinor`!) and treats `row.txType === 'ADJUSTMENT'` inside `else if (row.txType === 'EXPENSE' || row.txType === 'ADJUSTMENT')` (inflating `consolidatedExpenseMinor`!).
   - Directly violates **`BR-FIN-012`** (adjustments excluded from Income/Expense) and **`BR-FIN-013`** (refunds reduce net Expense without counting as Income) — and disagrees with `HomeDashboardUseCase.ts` and `TransactionQueryRepository.ts`. **Must be fixed in `PHASE-05`.**
2. **Row Sign / Kind Formatting Across 5 Presentation Screens:**
   - `HomeScreen.tsx:585`, `TransactionsListScreen.tsx:535`, `CustomDateViewScreen.tsx:227`, `AccountDetailsScreen.tsx:401`, and `TransactionDetailsScreen.tsx:166` all evaluate `REFUND` as `'INCOME'` / `+` and fall through `'ADJUSTMENT'` to `'EXPENSE'` / `-` regardless of `signedDeltaMinor` sign! A positive bank adjustment (`+₹200`) would wrongly show `-₹200` unless updated to use a shared `TransactionPolicy` sign/kind helper respecting `signedDeltaMinor`.
3. **Persistence & Split Loading Missing in `TransactionRepository`:**
   - `insertTransactionInConnection` (`lines 84`) hardcodes `signed_delta_minor = NULL`, `parent_transaction_id = NULL`, `is_split = 0`; `PersistTransactionRowInput` restricts `txType` to `UserEditableTxType` (`EXPENSE | INCOME | TRANSFER`).
   - No `TransactionSplitRepository` or split-loader exists yet to attach `splits[]` on `getById` / `queryLedger`, nor any method to query sibling refunds (`listRefundsForParent`) or compute `refundableRemainingMinor`.
4. **Reversal & Restore Guards Currently Block All Three `PHASE-05` Types:**
   - `TransactionReversalPolicy.assertTransactionMutable` (`lines 45–49`), `computeReverseAccountDeltas` (`line 165`), and `TransactionUseCases.restoreSoftDeletedTransaction` (`lines 208–214`) reject `'REFUND'`, `'ADJUSTMENT'`, and `tx.isSplit`. All three must be updated cleanly according to ratified contracts.
5. **UI Controls & Modals Missing (`SCR-010`, `SCR-011`, `SCR-016`):**
   - `SCR-010` (`AddEditTransactionScreen.tsx`) lacks the `Split across categories` toggle and `SplitExpenseEditor` component.
   - `SCR-011` (`TransactionDetailsScreen.tsx`) lacks Split Breakdown display, Parent/Child Refund linkage display, Overflow Menu / `Record Refund` CTA, and `RecordRefundSheet`.
   - `SCR-016` (`AccountDetailsScreen.tsx`) lacks `Balance Adjustment` button and `BalanceAdjustmentSheet` (`UI-038`).

---

## 6. Risk Assessment

| Risk ID | Risk Description | Impact | Mitigation |
|---|---|---|---|
| `RSK-P5-01` | `TransactionsListScreen` KPI discrepancy (`REFUND` added to Income; `ADJUSTMENT` added to Expense) | Financial reporting corruption under `BR-FIN-012/013` | Extract pure Cashflow helper aligned with `TransactionQueryRepository` & `HomeDashboardUseCase`; cover via `TC-FIN-006` & `TC-FIN-009`. |
| `RSK-P5-02` | Ambiguous `REFUND` behavior when parent is a Split Expense (`is_split = 1`) | Misaligned category totals / future `PHASE-06` budget bars | Resolve via Owner Decision `OD-P5-02` in `PHASE_05_IMPLEMENTATION_CONTRACTS.md` before coding. |
| `RSK-P5-03` | Wrong `ADJUSTMENT` sign on Credit Card (`targetOutstanding - currentOutstanding` vs Bank `targetBalance - currentBalance`) | Inverted Credit Card liability & Net Worth (`BR-FIN-012/018`) | Lock explicit Card/Bank signed delta formula in Contract `C1` with dual test vectors. |
| `RSK-P5-04` | Floating-point drift when entering split shares or percentage splits | Violates `SUM(splits) === parent.amountMinor` (`BR-FIN-014`) | Use strict minor-unit `BigInt` sums (`MoneyMinorUnits`), integer balance delta checks, and live diff feedback. |
| `RSK-P5-05` | Multi-currency refund overwriting historical FX rate | Net refund leaves ghost balance discrepancy in reporting currency (`OD-016` / `BR-FIN-019 §6`) | Copy parent transaction's immutable FX snapshot onto child `REFUND` and proportionally scale `converted_reporting_minor`. |

---

## 7. Next Action Gate

1. Product Owner reviews and ratifies [`PHASE_05_IMPLEMENTATION_CONTRACTS.md`](./PHASE_05_IMPLEMENTATION_CONTRACTS.md) (Contracts `A`, `B`, `C`, `D` + Open Decisions `OD-P5-01`–`OD-P5-04`).
2. Only after explicit `PHASE-05` authorization + contract approvals may `TSK-0304-01`, `TSK-0306-01`, and `TSK-0503-01` begin.
