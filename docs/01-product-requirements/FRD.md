# Functional Requirements Document (FRD) — Finzera

> **Document ID:** `DOC-REQ-002`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Purpose

This document describes **how Finzera behaves functionally across every module and operational lifecycle**, bridging high-level product goals ([PRD.md](./PRD.md)) and granular requirement specifications ([FUNCTIONAL_REQUIREMENTS.md](./FUNCTIONAL_REQUIREMENTS.md)).

---

## 2. End-to-End Financial Operation Lifecycles

### 2.1 Expense Lifecycle (20-Step Reference Flow)
1. **Entry Trigger:** User taps `+` FAB (Home/Transactions/Calendar), "Add Expense" Quick Action, or Day View `+`.
2. **Type Initialization:** Transaction form opens defaulting to `EXPENSE` (or pre-selected type).
3. **Amount Entry:** User enters monetary amount via currency-aware input; parsed strictly into integer minor units (`amount_minor > 0`), rejecting negative or invalid decimals.
4. **Category Selection:** User selects an active `EXPENSE` Category (and optional Subcategory) or enters **Split Expense** mode to allocate line items summing exactly to `amount_minor`.
5. **Payment Account Selection:** User selects an active `BANK`, `WALLET`, or `CREDIT_CARD` account (displaying current balance or card outstanding).
6. **Date & Time Selection:** Defaults to current local date/time (`YYYY-MM-DD`, `HH:mm`); editable via picker.
7. **Tag Assignment:** Optional zero or more tags selected or created inline.
8. **Contact Linking:** Optional local contact linked (e.g., merchant/friend for shared expense tracking).
9. **Receipt Attachment:** Optional camera/gallery/PDF attachment copied to app-private storage with SHA-256 checksum & 15 MiB limit check.
10. **Description & Notes:** Optional title/description (e.g., max 200 chars) and extended notes.
11. **Input Validation:** Zod schema + domain policy verify positive amount, active account, valid category/splits sum, valid date.
12. **Atomic Save (`TransactionManager`):** Inside `BEGIN IMMEDIATE`, insert row into `transactions` (+ `transaction_splits`, `transaction_tags`, `attachments`), update account balance (decrement Bank/Wallet or increment Credit Card `outstanding_minor`).
13. **Dashboard Summary Update:** Next focus/reactive refresh recomputes Home `Expense`, `Savings/Net`, `Total Balance`, and `Recent Transactions`.
14. **Budget Utilization Update:** Active budgets matching the expense's category (or "All Categories") and date window immediately reflect updated `spent_minor` and utilization `%`; threshold crossing triggers local alert check (`50%/75%/90%/100%`).
15. **Reports & Calendar Update:** Calendar date dot (`Expense` red) and Analysis charts reflect the new record immediately offline.
16. **Edit Expense:** Opening Transaction Details -> Edit loads original record; on save, atomic transaction **reverses** original account delta and applies new amount/account/category/date deltas (`BR-FIN-009`).
17. **Delete Expense:** Soft-deletes transaction (`deleted_at_utc` set), reverses original account balance / credit card outstanding impact atomically, recalculates budget utilization & reports, and marks orphan attachment for cleanup.
18. **Failure Handling:** Any DB or attachment staging error rolls back `BEGIN IMMEDIATE`, cleans up staged cache/files, preserves prior state, and shows non-destructive error banner.
19. **Financial Correctness Verification:** Verified by unit & integration tests checking Bank vs Credit Card balance direction, split sum equality, and edit/delete zero-residual reversal.

### 2.2 Income Lifecycle
- Mirrors Expense flow for `INCOME` type: validates `amount_minor > 0`, active `INCOME` category, destination `BANK` or `WALLET` account (or statement credit on `CREDIT_CARD` if explicitly permitted as credit), increments destination balance atomically, updates Home Income & Net totals, Calendar green dot, and Analysis Income charts. Edit/Delete atomically reverses the credit.

### 2.3 Transfer & Credit Card Repayment Lifecycle
- Requires `from_account_id !== to_account_id`, active source & destination accounts, and `amount_minor > 0`.
- Inside `BEGIN IMMEDIATE`: inserts `TRANSFER` transaction linking both accounts; if destination is `BANK`/`WALLET`, decrements source and increments destination; if destination is `CREDIT_CARD`, decrements source and **decrements** card `outstanding_minor` (`BR-FIN-003`).
- Strictly excluded from Income, Expense, and Budget totals (`BR-FIN-001`).

### 2.4 Lending, Borrowing & Partial Repayment Lifecycle
- **Create Debt:** User selects Contact, Direction (`LENDING` = Receivable, `BORROWING` = Liability), Principal `amount_minor > 0`, Account (`BANK`/`WALLET`), Date, optional Due Date, optional Note.
- **Atomic Impact:** Creates `debts` row (`remaining_minor = principal_minor`, `status = 'OPEN'`) and linked settlement/principal movement reducing (`LENDING`) or increasing (`BORROWING`) the chosen account balance—without creating an Expense or Income (`BR-FIN-004`, `BR-FIN-005`).
- **Record Repayment:** User enters `repayment_minor > 0` (`<= remaining_minor`), selects Account, and saves. Atomically inserts `debt_repayments`, decrements `remaining_minor`, updates status (`PARTIALLY_REPAID` or `SETTLED`), and credits (`LENDING`) or debits (`BORROWING`) the account (`BR-FIN-006`, `BR-FIN-007`, `BR-FIN-008`).

### 2.5 Budget Lifecycle
- Create overall or multi-category budget (`amount_minor > 0`, period type `WEEKLY`/`MONTHLY`/`YEARLY`/`CUSTOM`, optional alert thresholds).
- Utilization computed dynamically from non-deleted `EXPENSE` transactions (including split line items matching `budget_categories`) within `[period_start, period_end]`, subtracting linked refunds (`BR-FIN-013`).
- Edit/Delete updates rules without altering historical transactions.

### 2.6 Scheduled Transaction & Subscription Lifecycle
- Create recurring rule with frequency (`DAILY`/`WEEKLY`/`MONTHLY`/`YEARLY`/`CUSTOM`), `next_run_date`, optional `end_date`, `execution_mode` (`AUTO_POST` vs `REMINDER_ONLY`).
- On app foreground/launch or background worker tick: evaluate due occurrences (`next_run_date <= today` and `status = 'ACTIVE'`); if `AUTO_POST`, atomically post transaction(s) with idempotency key (`scheduled_id + occurrence_date`) and advance `next_run_date`; if `REMINDER_ONLY`, queue local notification & pending badge until user confirms/skips.
- Subscriptions link optionally to a scheduled rule or act as a specialized recurring tracker with annualized cost calculation.

### 2.7 Account & Opening Balance / Balance Adjustment Lifecycle
- Create `BANK`, `WALLET`, or `CREDIT_CARD` with `opening_balance_minor` (for Bank/Wallet: initial balance >= 0; for Credit Card: `opening_outstanding_minor >= 0` + `credit_limit_minor > 0`, `statement_day`, `due_day`).
- Manual **Balance Adjustment** computes `delta = target_balance_minor - current_balance_minor` and records an explicit `ADJUSTMENT` entry so balance history stays auditable and opening balance is not silently rewritten (`BR-FIN-012`).
- Archiving hides the account from new pickers while keeping historical transactions & reports intact (`BR-FIN-010`).

### 2.8 Backup, Restore, Import & Export Lifecycle
- **Backup:** Snapshot SQLCipher DB via `VACUUM INTO`, collect manifest metadata + optionally staged attachments, pack into streaming chunked `.fzbak` (AES-256-GCM + PBKDF2 recovery passphrase or device vault key), upload to Google Drive `appDataFolder` or export locally, log row in `backup_history`.
- **Restore:** Authenticate & download/pick `.fzbak`, verify manifest & integrity tags, preview record counts & timestamps, save verified pre-restore safety snapshot + `restore_state.json` marker, replace DB atomically, run pending schema migrations, verify `PRAGMA foreign_key_check`, reload container & Zustand session, clear safety marker. Interrupted restores auto-roll back on next startup.
- **Export:** Filter transactions by date/type/account/category/tags -> generate CSV, XLSX, PDF, or JSON -> share/save via system share sheet.
- **Import:** Pick CSV/XLSX/JSON -> map columns (`Date`, `Description`, `Category`, `Account`, `Amount`, `Type`) -> run Zod validation + duplicate detection -> show preview counts (`Ready`, `Duplicates`, `Errors`) -> atomic batch commit inside `TransactionManager`.
