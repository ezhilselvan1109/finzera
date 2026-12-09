# Financial Validation Tests — Finzera

> **Document ID:** `DOC-TST-003`  
> **Purpose:** Exact numerical invariants & edge-case test vectors verifying `BR-FIN-001..018` and `NFR-REL-001..002`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Integer Minor-Unit & Accounting Test Vectors

| Test ID | Rule(s) Tested | Input Scenario (Minor Units = Paise, `1 INR = 100`) | Expected Exact Assertions |
|---|---|---|---|
| `TC-FIN-001` | `BR-FIN-011`, `NFR-REL-001` | Parse `"2450.50"`, `"0.01"`, `"99999999.99"`, `"12.345"` (for 2-decimal INR); compute `roundHalfUpBigInt(245050n * 22n, 100n)`. | `"2450.50" -> 245050`; `"0.01" -> 1`; `"12.345" -> ValidationError`; `roundHalfUpBigInt(5391100n, 100n) === 53911`; zero float usage. |
| `TC-FIN-002` | `BR-FIN-001` | `SBI Bank = 8500000`, `Cash = 1000000`. Transfer `200000` (`SBI -> Cash`). | `SBI = 8300000`, `Cash = 1200000`, `PeriodIncome = 0`, `PeriodExpense = 0`, `BudgetSpent = 0`. |
| `TC-FIN-003` | `BR-FIN-002`, `BR-FIN-003` | `HDFC Card` (`limit = 10000000`, `opening_outstanding = 0`). Expense `1000000` on Card; then Transfer `600000` from `SBI Bank (5000000) -> HDFC Card`. | After Expense: `Card.outstanding = 1000000`, `PeriodExpense = 1000000`. After Repayment: `SBI = 4400000`, `Card.outstanding = 400000`, `Card.available = 9600000`, **`PeriodExpense` remains `1000000`** (NOT `1600000`). |
| `TC-FIN-004` | `BR-FIN-014` | `SBI Bank = 500000`. Split Expense `200000` (`Groceries = 140000`, `Household = 60000`). Attempt invalid split (`140000 + 50000 = 190000`). | Valid save: `SBI = 300000`, `GroceriesBudget = 140000`, `HouseholdBudget = 60000`, `TotalExpense = 200000`. Invalid split: throws `ValidationError`, `SBI` stays `500000`. |
| `TC-FIN-005` | `BR-FIN-009` | Create Expense `245000` on `SBI Bank (1000000)` -> Edit to `300000` on `Cash Wallet (500000)` -> Delete edited Expense. | After Create: `SBI=755000`. After Edit: `SBI=1000000`, `Cash=200000`. After Delete: `SBI=1000000`, `Cash=500000`, `TotalExpense=0`. |
| `TC-FIN-006` | `BR-FIN-013` | `Shopping` Expense `500000` on `HDFC Card` (`outstanding=0 -> 500000`). Partial Refund `150000` to `HDFC Card`. Attempt second refund `400000`. | After Refund 1: `Card.outstanding = 350000`, `NetShoppingSpend = 350000`, `GrossIncome = 0`. Second refund `400000` (`> 350000` remaining) rejected with `DomainRuleError`. |
| `TC-FIN-007` | `BR-FIN-004`, `BR-FIN-005` | `SBI = 5000000`, `Cash = 500000`. Lend `500000` (`SBI -> Ravi`); Borrow `300000` (`Meera -> Cash`). | `SBI = 4500000`, `Cash = 800000`, `Receivables = 500000`, `Liabilities = 300000`, `PeriodExpense = 0`, `PeriodIncome = 0`. |
| `TC-FIN-008` | `BR-FIN-006`, `BR-FIN-007`, `BR-FIN-008`, `BR-FIN-009` | On `Ravi` Lending (`500000`): Repay `200000` into `Cash`, Repay `300000` into `SBI`; then Delete the `300000` repayment. Also on `Meera` Borrowing (`300000`): Repay `100000` from `SBI`. | Lending: Repay 1 -> `remaining=300000` (`PARTIALLY_REPAID`); Repay 2 -> `remaining=0` (`SETTLED`); Delete Repay 2 -> `remaining=300000` (`PARTIALLY_REPAID`), `SBI` decremented by `300000`. Borrowing: Repay -> `SBI` decremented by `100000`, `liability remaining=200000`, `PeriodExpense=0`. |
| `TC-FIN-009` | `BR-FIN-012`, `BR-FIN-018` | `Bank = 21000000`, `Wallet = 1000000`, `Lent = 500000`, `CardOutstanding = 3000000`, `Borrowed = 300000`. Record Wallet Adjustment to `900000` (`-100000`). | Before Adj: `Assets = 22500000`, `Liabilities = 3300000`, `NetWorth = 19200000`. After Adj: `Wallet = 900000`, `NetWorth = 19100000`, `PeriodExpense = 0` (adjustment excluded from regular Expense). |
| `TC-FIN-010` | `BR-FIN-010` | Expense `100000` in `Hobbies` -> Archive `Hobbies` -> Query Jan 2026 Report & Picker. | Active category picker excludes `Hobbies`; Jan 2026 Report & Transaction Details still show `Hobbies = 100000`. |
| `TC-FIN-011` | `NFR-REL-002` | Inject SQLite failure on step 2 of Transfer (`debit` succeeds, `credit` throws). | `TransactionManager` executes `ROLLBACK;`; source account retains 100% original balance; zero partial `transactions` row exists. |
| `TC-FIN-012` | `BR-FIN-015`, `BR-FIN-016` | (A) Attempt direct edit/delete of a `DEBT_REPAY_IN` ledger row outside Debt module. (B) Attempt default Transfer *from* `HDFC Card` to `Cash Wallet`. | (A) Rejected with `DomainRuleError` directing user to Debt Details (`BR-FIN-015`). (B) Blocked by default unless cash-advance mode is explicitly confirmed (`BR-FIN-016`). |
| `TC-FIN-013` | `ASM-003`, `BR-FIN-011` | Record Expense `10000` (`₹100.00 INR`), change primary display currency in Settings to `USD`, inspect historical Expense row. | Historical transaction preserves `currency_code = 'INR'` and `amount_minor = 10000` without silent FX division. |


| `TC-FIN-014` | `BR-FIN-019` | Accounts: Bank INR 1000000 minor, Wallet USD 20000 minor, Card EUR outstanding 5000 minor; reporting currency INR; apply explicit test FX snapshots. Then remove the EUR rate and recompute. | With valid rates, total is calculated only after converting each currency using the supplied snapshot and deterministic integer rounding. With the EUR rate missing, do not return a consolidated total; show INR/USD/EUR subtotals and a conversion-unavailable state. Original currency codes and amounts remain unchanged. |
