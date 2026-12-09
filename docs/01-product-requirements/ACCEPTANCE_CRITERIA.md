# Acceptance Criteria — Finzera

> **Document ID:** `DOC-REQ-006`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Purpose

This document defines **testable Given / When / Then acceptance criteria** mapped directly to `PR-*`, `FR-*`, and `NFR-*` identifiers so every future implementation task has unambiguous completion definitions.

---

## 2. Acceptance Criteria Register

### `AC-FND-001` — Encrypted Database Startup & Migration (`FR-FND-001`, `NFR-SEC-001`, `NFR-REL-003`)
- **Given** a fresh or existing Finzera installation on a device with SecureStore:
- **When** the application launches:
- **Then** a 256-bit hex key is loaded/provisioned in SecureStore, `expo-sqlite` opens with active SQLCipher (`PRAGMA cipher_version` non-empty), `PRAGMA foreign_keys = ON` and `PRAGMA journal_mode = WAL` are active, and all pending sequential migrations complete with `0` `PRAGMA foreign_key_check` violations.

### `AC-FND-002` — Onboarding Completion & Seeding (`FR-FND-002`, `PR-003`)
- **Given** an uninitialized installation (`onboarding_completed = 0`):
- **When** the user selects `INR`, optionally enables or skips PIN/Biometrics, and completes onboarding:
- **Then** default Expense and Income categories are seeded atomically, `app_settings` records onboarding completion, and the user lands on `Home` without requiring internet access.

### `AC-HOM-001` — Home Balance Masking (`FR-HOM-001`, `PR-005`)
- **Given** the user is on the `Home` tab with active accounts totaling `₹75,000.00`:
- **When** the user taps the eye privacy icon on the Total Balance card (or enables `Hide Balances` in Security):
- **Then** all displayed balance amounts mask immediately (e.g., `••••••`) without altering underlying database figures, and un-mask when toggled back (or after PIN confirmation if configured).

### `AC-HOM-002` — Home Period Switcher & Summaries (`FR-HOM-002`, `PR-005`)
- **Given** recorded Income of `₹75,000.00`, Expense of `₹32,500.00`, and Transfer of `₹10,000.00` in the current Month:
- **When** the user views `Home` with period `Month` selected:
- **Then** Income shows `₹75,000.00`, Expense shows `₹32,500.00`, Savings shows `₹42,500.00`, and the `₹10,000.00` transfer is **excluded** from both Income and Expense.

### `AC-TRN-001` — Expense Creation Against Bank vs Credit Card (`FR-TRN-001`, `BR-FIN-002`)
- **Given** `SBI Bank` has balance `₹50,000.00` (`5000000` paise) and `HDFC Card` has outstanding `₹10,000.00` (`1000000` paise):
- **When** the user records Expense A (`₹2,450.00`, `Groceries`, `SBI Bank`) and Expense B (`₹800.00`, `Food & Dining`, `HDFC Card`):
- **Then** `SBI Bank` becomes `₹47,550.00`, `HDFC Card` outstanding becomes `₹10,800.00`, total Expense increases by `₹3,250.00`, and `Food & Dining` budget spent increases by `₹3,250.00`.

### `AC-TRN-002` — Income Creation (`FR-TRN-002`, `PR-006`)
- **Given** `HDFC Bank` has balance `₹90,000.00`:
- **When** the user records Income (`₹35,000.00`, `Salary`, `HDFC Bank`):
- **Then** `HDFC Bank` becomes `₹1,25,000.00`, period Income increases by `₹35,000.00`, and Calendar shows a green Income dot on that date.

### `AC-TRN-003` — Inter-Account Transfer & Credit Card Repayment (`FR-TRN-003`, `BR-FIN-001`, `BR-FIN-003`)
- **Given** `SBI Bank` has `₹85,000.00`, `Cash Wallet` has `₹10,000.00`, and `HDFC Card` has outstanding `₹30,000.00`:
- **When** the user records Transfer 1 (`₹2,000.00` from `SBI Bank` -> `Cash Wallet`) and Transfer 2 (`₹10,000.00` from `SBI Bank` -> `HDFC Card`):
- **Then** `SBI Bank` becomes `₹73,000.00`, `Cash Wallet` becomes `₹12,000.00`, `HDFC Card` outstanding becomes `₹20,000.00`, and **neither** transfer changes Income, Expense, or Budget spent totals.

### `AC-TRN-004` — Split Expense Integrity (`FR-TRN-004`, `BR-FIN-014`)
- **Given** the user enters an Expense of `₹2,000.00` paid from `SBI Bank`:
- **When** the user enables Split mode with `Groceries: ₹1,400.00` and `Household: ₹600.00` and saves:
- **Then** `SBI Bank` decreases once by `₹2,000.00`, `Groceries` budget/report increases by `₹1,400.00`, `Household` budget/report increases by `₹600.00`, and any split sum `!= ₹2,000.00` is blocked from saving.

### `AC-TRN-005` — Edit & Soft-Delete Reversal (`FR-TRN-005`, `BR-FIN-009`)
- **Given** an existing Expense of `₹2,450.00` on `SBI Bank` (`Food & Dining`):
- **When** the user edits it to `₹3,000.00` on `Cash Wallet` (`Shopping`), and subsequently deletes it:
- **Then** after the edit, `SBI Bank` is fully restored by `+₹2,450.00`, `Cash Wallet` decreases by `₹3,000.00`, and budgets shift from `Food & Dining` to `Shopping`; after deletion, `Cash Wallet` is restored by `+₹3,000.00` and all budgets/reports exclude the deleted transaction.

### `AC-TRN-006` — Partial Refund Handling (`FR-TRN-006`, `BR-FIN-013`)
- **Given** an Expense of `₹5,000.00` in `Shopping` paid via `HDFC Card`:
- **When** the user records a Partial Refund of `₹1,500.00` against that expense:
- **Then** `HDFC Card` outstanding decreases by `₹1,500.00`, net `Shopping` spend & budget usage become `₹3,500.00`, gross Income remains unchanged, and attempting an additional `₹4,000.00` refund is rejected.

### `AC-TRN-007` — Multi-Criteria Search & Filtering (`FR-TRN-007`, `FR-SRC-001`)
- **Given** a ledger containing diverse Expense, Income, and Transfer records across multiple accounts and tags:
- **When** the user filters by `Expense` + `SBI Bank` + tag `#Monthly` + amount `₹500–₹5,000`:
- **Then** only matching non-deleted transactions appear, summary cards update to match filtered Income/Expense/Net, and tapping `Reset` restores unfiltered state.

### `AC-SCH-001` & `AC-SCH-002` — Scheduled Rule & Idempotent Posting (`FR-SCH-001`, `FR-SCH-002`)
- **Given** an active monthly `AUTO_POST` Expense schedule (`House Rent`, `₹10,000.00`, `SBI Bank`) due on `2026-12-05`:
- **When** the scheduler runs twice on `2026-12-06`:
- **Then** exactly **one** `House Rent` transaction is posted for `2026-12-05`, `SBI Bank` decreases once by `₹10,000.00`, and `next_due_date` advances to `2027-01-05`.

### `AC-ACC-001`, `AC-ACC-002` & `AC-ACC-003` — Accounts, Credit Cards & Adjustments (`FR-ACC-001..003`)
- **Given** an account created with `Opening Balance = ₹10,000.00`:
- **When** the user records a Balance Adjustment to `₹9,850.00`:
- **Then** current balance becomes `₹9,850.00`, `opening_balance_minor` remains `1000000`, an auditable `ADJUSTMENT (-₹150.00)` entry is recorded, and monthly Expense reports are not distorted.

### `AC-BUD-001` — Budget Utilization & Threshold Alert (`FR-BUD-001`)
- **Given** a Monthly Budget of `₹10,000.00` on `Food & Dining` with alerts enabled at `50%`, `75%`, `90%`, `100%`:
- **When** spending reaches `₹9,100.00` (91%):
- **Then** the card renders `91%` in alert styling and triggers the `90%` alert once for that month without duplicating alerts on subsequent views.

### `AC-CAT-001` — Archived Category Historical Preservation (`FR-CAT-001`, `BR-FIN-010`)
- **Given** historical transactions categorized under `Hobbies`:
- **When** the user archives `Hobbies`:
- **Then** `Hobbies` no longer appears in the Add Transaction category picker, while all historical transactions and past Analysis reports continue displaying `Hobbies` accurately.

### `AC-DBT-001` & `AC-DBT-002` — Lending, Borrowing & Partial Repayments (`FR-DBT-001..002`, `BR-FIN-004..008`)
- **Given** `SBI Bank` has `₹20,000.00`:
- **When** the user lends `₹5,000.00` to `Ravi` from `SBI Bank`, then receives a partial repayment of `₹2,000.00` into `Cash Wallet`:
- **Then** `SBI Bank` becomes `₹15,000.00`, `Cash Wallet` becomes `+₹2,000.00`, `Ravi`'s Lending status is `PARTIALLY_REPAID` with `remaining = ₹3,000.00`, Net Worth reflects `₹3,000.00` receivable, and **zero** Expense or Income is created.

### `AC-CAL-001` — Calendar Dots & Day Timeline (`FR-CAL-001`)
- **Given** `2026-12-09` has 1 Income and 2 Expenses:
- **When** the user opens `Calendar` and selects `Dec 9`:
- **Then** `Dec 9` shows green and red activity dots, daily summary reflects Income/Expense/Net for that date, and the timeline renders all 3 items in chronological order.

### `AC-ANA-001` & `AC-INS-001` — Analytics & Export Integrity (`FR-ANA-001`, `FR-INS-001`)
- **Given** transactions across multiple categories in Dec 2026:
- **When** the user opens `Analysis` and exports `CSV`, `PDF`, and `XLSX`:
- **Then** category donut percentages sum accurately (100% +/- rounding display), exports match on-screen totals, and CSV fields beginning with `=`, `+`, `-`, `@` are neutralized against spreadsheet formula injection.

### `AC-BAK-001` & `AC-BAK-002` — Encrypted Backup & Crash-Safe Restore (`FR-BAK-001..002`, `NFR-SEC-003`, `NFR-REL-004`)
- **Given** an encrypted `.fzbak` backup on Google Drive (or local file) with 100 transactions and 5 receipts:
- **When** the user restores with the correct recovery passphrase—or simulates a crash mid-restore:
- **Then** normal restore verifies GCM tags, replaces DB & attachments atomically, runs migrations, and reloads all 100 transactions + 5 receipts; simulated crash rolls back cleanly to the pre-restore safety snapshot on next startup; wrong passphrase fails without altering live DB.

### `AC-BAK-003` — CSV/XLSX/JSON Import Preview & Duplicate Skip (`FR-BAK-003`)
- **Given** a CSV with 100 rows (90 new valid, 8 duplicates, 2 invalid amounts):
- **When** the user maps columns and runs Preview Import with Duplicate Detection ON:
- **Then** Preview displays `Total: 100`, `Ready: 90`, `Duplicates: 8`, `Errors: 2`, and Confirm commits only the 90 valid rows atomically.

### `AC-SEC-001` — PIN Lockout & `FLAG_SECURE` (`FR-SEC-001`, `NFR-SEC-005..006`)
- **Given** App Lock is enabled with a 6-digit PIN and `App Switcher Privacy = ON`:
- **When** 5 consecutive wrong PINs are entered:
- **Then** input locks for `30s` (doubling per failure up to `300s`), security activity logs the lockout event, and Android `FLAG_SECURE` prevents screenshots/recents previews.

### `AC-NW-001` & `AC-SAV-001` — Net Worth & Savings Goal Math (`FR-NW-001`, `FR-SAV-001`)
- **Given** Bank `₹1,00,000`, Wallet `₹5,000`, Lending Receivable `₹10,000`, Credit Card Outstanding `₹15,000`, Borrowing Liability `₹20,000`:
- **When** the user opens Net Worth:
- **Then** Assets = `₹1,15,000`, Liabilities = `₹35,000`, and Net Worth = `₹80,000`.


### `AC-CUR-001` — Multi-Currency Preservation & Reporting (`PR-026`, `FR-CUR-001`, `BR-FIN-019`)
- **Given** the user has Bank accounts in INR and USD, a Wallet in EUR, and has selected INR as the reporting currency:
- **When** the Home balance and Analysis totals are calculated with valid stored FX snapshots:
- **Then** original account/transaction values remain visible in their own currencies, consolidated totals are converted to INR using the applicable persisted snapshots, and the Home Net Cash/Card Balance subtracts converted credit-card outstanding from converted bank and wallet balances.
- **And** if a required FX snapshot is missing or invalid, the app must not add raw amounts across currencies; it shows per-currency subtotals and a clear conversion-unavailable state.
- **And** changing the reporting currency must not mutate any historical original amount or currency code.
