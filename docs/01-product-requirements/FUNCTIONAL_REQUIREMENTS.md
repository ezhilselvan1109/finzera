# Functional Requirements Catalog — Finzera

> **Document ID:** `DOC-REQ-004`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## Format Legend

Every functional requirement below specifies all 16 mandatory specification attributes:
`ID` · `Title` · `Description` · `Business Purpose` · `Actors` · `Preconditions` · `Inputs` · `Processing Rules` · `Outputs` · `Validations` · `Error Scenarios` · `Dependencies` · `Acceptance Criteria` · `Priority` · `Source Ref` · `Status`.

---

## Module 01 — App Foundation

### `FR-FND-001` — Encrypted Database Initialization & Schema Migration
- **Description:** Initialize the local SQLCipher-encrypted SQLite database on app startup and execute sequential schema migrations inside `BEGIN IMMEDIATE` transactions with pre-migration safety snapshots.
- **Business Purpose:** Guarantee confidential, reliable local-first persistence across app upgrades.
- **Actors:** System (App Bootstrap), User.
- **Preconditions:** OS secure keystore is accessible; app binary includes SQLCipher + OpenSSL.
- **Inputs:** Provisioned or newly generated 256-bit hex DB master key from `SecureStore`.
- **Processing Rules:** (1) Check/recover any interrupted `restore_state.json`. (2) Load/generate 256-bit key (`randomblob(32)` or WebCrypto CSPRNG). (3) Apply `PRAGMA key`, verify `PRAGMA cipher_version`, enable `PRAGMA foreign_keys = ON` and `PRAGMA journal_mode = WAL`. (4) Run sequential migrations with `PRAGMA foreign_key_check` before `PRAGMA user_version` bump.
- **Outputs:** Ready `AppContainer` and `dbStatus = 'READY'`.
- **Validations:** Key must match `/^[0-9a-f]{64}$/`; schema version cannot exceed app-supported max.
- **Error Scenarios:** Missing SQLCipher -> `EncryptionKeyError`; schema newer than app -> `MigrationError`; interrupted restore -> automatic rollback to safety copy + diagnostic screen.
- **Dependencies:** `NFR-SEC-001`, `FR-SEC-001`.
- **Acceptance Criteria:** `AC-FND-001`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-RUV` (`container.ts`, `ExpoSQLiteClient.ts`, `MigrationRunner.ts`), `SRC-MP`
- **Status:** PROPOSED (RUVILO Pattern)

### `FR-FND-002` — First-Run Onboarding & Currency Selection
- **Description:** Present a multi-step onboarding flow for brand-new installations: Welcome/Value intro, Primary Currency selection, optional PIN & Biometric setup, and optional "Restore from Backup" entry.
- **Business Purpose:** Configure essential localization and privacy defaults before first transaction entry.
- **Actors:** New User.
- **Preconditions:** `app_settings.onboarding_completed = 0` and zero accounts/transactions exist.
- **Inputs:** User display name (optional), primary `currency_code`, currency decimal precision, PIN opt-in/skip, biometric opt-in/skip.
- **Processing Rules:** Persist selected currency and user preferences in `app_settings`; seed default Expense and Income categories (`FR-CAT-001`); optionally allow direct navigation to Restore Flow before creating local data.
- **Outputs:** Completed onboarding state; transition to `Home` tab.
- **Validations:** `currency_code` must be valid ISO-4217 code from supported list; skipped PIN leaves App Lock disabled.
- **Error Scenarios:** DB write failure rolls back seed transaction and keeps onboarding active.
- **Dependencies:** `FR-FND-001`, `FR-CAT-001`, `FR-BAK-003`.
- **Acceptance Criteria:** `AC-FND-002`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-IMG-01`, `SRC-RUV` (`OnboardingScreen.tsx`)
- **Status:** CONFIRMED

---

## Module 02 — Home Dashboard

### `FR-HOM-001` — Total Balance Card & Privacy Hide Toggle
- **Description:** Display the user's computed balance summary card on Home with an inline eye icon to mask/unmask monetary figures.
- **Business Purpose:** Give instant financial awareness while protecting shoulder-surfing privacy in public spaces.
- **Actors:** User.
- **Preconditions:** Database initialized; `Hide Balances` preference loaded.
- **Inputs:** Active accounts (`BANK`, `WALLET`, `CREDIT_CARD`), tap on eye toggle.
- **Processing Rules:** Compute summary per `OD-012` (Liquid Balance vs Net Cash/Card Balance); when `hide_balances = true`, render masked placeholders (e.g., `••••••`) across Home and Account cards; persist or session-toggle state per setting.
- **Outputs:** Rendered Total Balance card with unmasked or masked figures.
- **Validations:** None (read-only derived aggregation).
- **Error Scenarios:** Query failure shows inline retry state banner without crashing shell.
- **Dependencies:** `FR-ACC-001`, `FR-SEC-001`.
- **Acceptance Criteria:** `AC-HOM-001`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-IMG-01`, `SRC-IMG-02`, `SRC-IMG-15`
- **Status:** CONFIRMED (Formula variant `OD-012` PENDING APPROVAL)

### `FR-HOM-002` — Period Financial Summary & Quick Actions
- **Description:** Render period selector (`Today`, `Week`, `Month`, `Year`) updating Income, Expense, and Net Savings cards, alongside Quick Action buttons (`Add Expense`, `Add Income`, `Transfer`) and summary widgets (`Accounts`, `Budgets`, `Recent Transactions`, `+` FAB).
- **Business Purpose:** Surface actionable cashflow health and one-tap transaction capture from launch.
- **Actors:** User.
- **Preconditions:** Database ready.
- **Inputs:** Selected period filter (`Today`/`Week`/`Month`/`Year`), tap on Quick Action or "View All" links.
- **Processing Rules:** Query non-deleted `INCOME` and `EXPENSE` transactions within the selected local calendar window (`TRANSFER` and `DEBT` principals excluded per `BR-FIN-001`, `BR-FIN-004`, `BR-FIN-005`); compute `Savings = Income - Expense`; show top active accounts, top/most-utilized budgets, and latest 3–5 transactions.
- **Outputs:** Interactive Home dashboard cards and navigation triggers to Add Transaction or list views.
- **Validations:** Period boundaries respect `week_starts_on` preference (`Monday` or `Sunday`).
- **Error Scenarios:** Empty ledger renders clean empty-state prompts ("Add your first account/transaction").
- **Dependencies:** `FR-TRN-001..003`, `FR-ACC-001`, `FR-BUD-001`.
- **Acceptance Criteria:** `AC-HOM-002`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-IMG-01`, `SRC-IMG-02`
- **Status:** CONFIRMED

---

## Module 03 — Transactions

### `FR-TRN-001` — Create Expense Transaction
- **Description:** Record a personal expense deducted from a Bank Account, Cash/Digital Wallet, or charged to a Credit Card.
- **Business Purpose:** Track outflows accurately per category and payment instrument.
- **Actors:** User.
- **Preconditions:** At least one active Account and one active `EXPENSE` Category exist.
- **Inputs:** `amount_minor > 0`, `category_id` (or split items), optional `subcategory_id`, `account_id`, `transaction_date`, `transaction_time`, optional `tag_ids[]`, optional `contact_id`, optional `attachments[]`, `description` (0–200 chars), `notes`.
- **Processing Rules:** Execute inside `TransactionManager`: insert `transactions` row (`type = 'EXPENSE'`), insert `transaction_tags` & `attachments`; if `account.type IN ('BANK','WALLET')`, decrement `balance_minor` (`balance_minor - amount_minor`); if `account.type = 'CREDIT_CARD'`, increment `outstanding_minor` (`outstanding_minor + amount_minor`) per `BR-FIN-002`.
- **Outputs:** Persisted expense record; updated account balance/outstanding; refreshed budgets, calendar, dashboard, and reports.
- **Validations:** `amount_minor` safe integer `> 0`; `account_id` active; `category.type = 'EXPENSE'` and active; valid `YYYY-MM-DD` date.
- **Error Scenarios:** Negative/zero amount blocked inline; missing category/account highlighted; DB/attachment failure rolls back transaction completely.
- **Dependencies:** `FR-ACC-001`, `FR-CAT-001`, `BR-FIN-002`.
- **Acceptance Criteria:** `AC-TRN-001`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-MP`, `SRC-IMG-03`
- **Status:** CONFIRMED

### `FR-TRN-002` — Create Income Transaction
- **Description:** Record an income inflow (salary, freelance, gift, interest) into an active Bank Account or Wallet.
- **Business Purpose:** Track earnings and compute true net cashflow and savings.
- **Actors:** User.
- **Preconditions:** At least one active non-archived destination Account and active `INCOME` Category exist.
- **Inputs:** `amount_minor > 0`, `category_id`, optional `subcategory_id`, `account_id`, `transaction_date`, `transaction_time`, `tag_ids[]`, `contact_id`, `attachments[]`, `description`, `notes`.
- **Processing Rules:** Inside `TransactionManager`: insert `transactions` row (`type = 'INCOME'`); increment destination account `balance_minor` (or reduce `CREDIT_CARD` `outstanding_minor` if recorded as cashback/statement credit).
- **Outputs:** Persisted income record; updated account balance; refreshed dashboard, calendar, and analytics.
- **Validations:** `amount_minor > 0`; `category.type = 'INCOME'` and active.
- **Error Scenarios:** Validation errors prevent save; DB failure rolls back atomically.
- **Dependencies:** `FR-ACC-001`, `FR-CAT-001`.
- **Acceptance Criteria:** `AC-TRN-002`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-MP`, `SRC-IMG-03`
- **Status:** CONFIRMED

### `FR-TRN-003` — Create Atomic Inter-Account Transfer & Credit Card Repayment
- **Description:** Transfer funds between two distinct user accounts, including paying a Credit Card bill from a Bank/Wallet.
- **Business Purpose:** Reflect liquidity movement and credit card bill settlement without inflating Income or Expense totals.
- **Actors:** User.
- **Preconditions:** At least two active accounts exist.
- **Inputs:** `amount_minor > 0`, `from_account_id`, `to_account_id`, `transaction_date`, `transaction_time`, `tag_ids[]`, `attachments[]`, `description`, `notes`.
- **Processing Rules:** Inside `TransactionManager`: insert single `transactions` row (`type = 'TRANSFER'`, `account_id = from_account_id`, `to_account_id`); decrement `from_account` `balance_minor` (if Bank/Wallet); if `to_account.type = 'CREDIT_CARD'`, **decrement** `to_account.outstanding_minor` (`BR-FIN-003`); else increment `to_account.balance_minor`. Exclude from Income, Expense, and Budget totals (`BR-FIN-001`).
- **Outputs:** Persisted transfer record; atomic dual-account balance update.
- **Validations:** `from_account_id !== to_account_id`; `from_account` cannot be `CREDIT_CARD` unless cash-advance mode is explicitly allowed (default disallowed/flagged `BR-FIN-016`); `amount_minor > 0`.
- **Error Scenarios:** Same source & destination rejected inline; DB failure rolls back both accounts atomically.
- **Dependencies:** `FR-ACC-001`, `BR-FIN-001`, `BR-FIN-003`.
- **Acceptance Criteria:** `AC-TRN-003`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-MP`, `SRC-IMG-03`
- **Status:** CONFIRMED

### `FR-TRN-004` — Split Expense Across Multiple Categories
- **Description:** Allow a single expense transaction to be divided into 2 or more category/subcategory line items whose minor-unit amounts sum exactly to the parent transaction amount.
- **Business Purpose:** Keep multi-category receipts (e.g., supermarket groceries + toiletries + electronics) accurate in category budgets and analytics without splitting bank account withdrawals artificially.
- **Actors:** User.
- **Preconditions:** Expense mode active; >= 2 active `EXPENSE` categories available.
- **Inputs:** Parent `amount_minor`, list of split items `[{ category_id, subcategory_id?, amount_minor, note? }]`.
- **Processing Rules:** Set `transactions.is_split = 1`, `category_id = NULL` (or primary summary); insert N rows into `transaction_splits`; account balance changes once by parent `amount_minor`; budget and category analytics aggregate from `transaction_splits` when `is_split = 1` (`BR-FIN-014`).
- **Outputs:** Parent transaction + child split rows.
- **Validations:** `splits.length >= 2`; every split `amount_minor > 0`; `SUM(split.amount_minor) === parent.amount_minor`.
- **Error Scenarios:** Sum mismatch displays remaining/overallocated delta and blocks save.
- **Dependencies:** `FR-TRN-001`, `BR-FIN-014`.
- **Acceptance Criteria:** `AC-TRN-004`
- **Priority:** P1 (Should Have)
- **Source Ref:** `SRC-MP` ("transaction_splits", "Split expenses")
- **Status:** CONFIRMED

### `FR-TRN-005` — Edit, Duplicate & Soft-Delete Transaction with Reversal
- **Description:** View full transaction details and edit any field, duplicate into a new draft, or delete with full financial reversal and recalculation.
- **Business Purpose:** Correct mistakes cleanly without leaving stale balances or orphaned budgets.
- **Actors:** User.
- **Preconditions:** Transaction exists and is not deleted.
- **Inputs:** Updated fields (Edit), Duplicate action, or Delete confirmation.
- **Processing Rules:** (1) **Edit:** Inside `TransactionManager`, reverse the exact original balance/outstanding impact on old `account_id`/`to_account_id`, update row + splits + tags, apply new balance impact on new account(s) (`BR-FIN-009`). (2) **Duplicate:** Pre-fill Add Transaction form with cloned fields and current timestamp. (3) **Delete:** Set `deleted_at_utc`, reverse original balance impact atomically, soft-unlink/schedule orphan cleanup of attachments.
- **Outputs:** Updated or soft-deleted transaction; exact recalculated balances and budgets.
- **Validations:** Edited fields must pass same schema rules as create; linked debt repayments cannot be edited directly as standalone expenses (`BR-FIN-015`).
- **Error Scenarios:** Attempting to mutate already-deleted row fails gracefully; reversal failure rolls back atomically.
- **Dependencies:** `FR-TRN-001..004`, `BR-FIN-009`.
- **Acceptance Criteria:** `AC-TRN-005`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-MP`, `SRC-IMG-04`
- **Status:** CONFIRMED

### `FR-TRN-006` — Record Partial Refund Against Expense
- **Description:** Record a refund linked to a prior expense (or standalone category refund) so net category spending and budget usage decrease accurately while returning funds to the original account.
- **Business Purpose:** Prevent returned purchases from distorting monthly spend or inflating earned income.
- **Actors:** User.
- **Preconditions:** Original expense exists (`type = 'EXPENSE'`, `deleted_at_utc IS NULL`).
- **Inputs:** `refund_amount_minor > 0`, `parent_transaction_id`, `account_id`, `date`, `note`.
- **Processing Rules:** Validate `refund_amount_minor <= original_amount_minor - prior_refunds_minor`; record `type = 'REFUND'` linked to `parent_transaction_id`; credit Bank/Wallet `balance_minor` or reduce Credit Card `outstanding_minor`; net out of category reports & budget utilization (`BR-FIN-013`).
- **Outputs:** Linked refund record; adjusted account balance & budget utilization.
- **Validations:** Cumulative refunds cannot exceed original expense amount.
- **Error Scenarios:** Over-refund rejected with remaining refundable amount shown.
- **Dependencies:** `FR-TRN-001`, `BR-FIN-013`.
- **Acceptance Criteria:** `AC-TRN-006`
- **Priority:** P1 (Should Have)
- **Source Ref:** `SRC-MP` ("Partial refunds")
- **Status:** CONFIRMED

### `FR-TRN-007` — Transactions List Views (`Day`, `Calendar`, `Custom`) & Multi-Facet Filters
- **Description:** Browse transactions grouped by date with type tabs (`All`, `Expense`, `Income`, `Transfer`), period switcher (`Day`, `Calendar`, `Custom`), Income/Expense/Net summary strip, keyword search, and Filter bottom sheet.
- **Business Purpose:** Locate and inspect any subset of historical financial activity in milliseconds offline.
- **Actors:** User.
- **Preconditions:** Database ready.
- **Inputs:** Type tab, view mode, date/range, search query, filter criteria (`types`, `date_range`, `account_ids[]`, `category_ids[]`, `tag_ids[]`, `min_amount`, `max_amount`, `include_scheduled`).
- **Processing Rules:** Build parameterized SQL query over indexed columns; exclude deleted rows (`deleted_at_utc IS NULL`); compute summary cards dynamically over matched results (Note: `Transfer` rows appear in `All`/`Transfer` lists but never enter Income/Expense totals).
- **Outputs:** Grouped transaction list + dynamic summary cards + active filter chips.
- **Validations:** `min_amount <= max_amount`; `from_date <= to_date`.
- **Error Scenarios:** Zero matches render "No Results" state with one-tap "Clear Filters".
- **Dependencies:** `FR-TRN-001..005`, `FR-SRC-001`.
- **Acceptance Criteria:** `AC-TRN-007`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-IMG-05..08`
- **Status:** CONFIRMED

---

## Module 04 — Scheduled Transactions

### `FR-SCH-001` — Create, Edit, Pause, Resume & Skip Recurring Schedules
- **Description:** Manage recurring transaction rules for Expenses, Income, or Transfers with frequency (`DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`, `CUSTOM`), start/end dates, reminder toggle, and `AUTO_POST` vs `REMINDER_ONLY` execution mode.
- **Business Purpose:** Automate predictable bills/salary and prevent missed payments.
- **Actors:** User, System Scheduler.
- **Preconditions:** Valid active category (for Expense/Income) and account(s).
- **Inputs:** `type`, `amount_minor > 0`, `account_id`, `to_account_id?`, `category_id?`, `frequency`, `interval_count`, `start_date`, `end_date?`, `execution_mode`, `reminder_days_before`.
- **Processing Rules:** Persist rule in `scheduled_transactions` with computed `next_due_date`; Pause sets `status = 'PAUSED'`; Resume recalculates next future due date; Skip advances `next_due_date` by one interval without posting.
- **Outputs:** Scheduled rule record + upcoming schedule summary (`Active schedules`, `Upcoming this week`, `Monthly total`).
- **Validations:** `end_date >= start_date` if provided; `amount_minor > 0`.
- **Error Scenarios:** Archived account/category blocks activation until reassigned.
- **Dependencies:** `FR-TRN-001..003`, `FR-NOT-001`.
- **Acceptance Criteria:** `AC-SCH-001`
- **Priority:** P1 (Should Have)
- **Source Ref:** `SRC-IMG-13`, `SRC-MP`
- **Status:** CONFIRMED

### `FR-SCH-002` — Idempotent Scheduled Occurrence Execution
- **Description:** Evaluate due `AUTO_POST` rules on app launch/foreground and post missing occurrences idempotently.
- **Business Purpose:** Guarantee recurring bills post accurately even if the user didn't open the app on the exact due date, without ever double-posting.
- **Actors:** System.
- **Preconditions:** Active `AUTO_POST` rule with `next_due_date <= today`.
- **Inputs:** Current local business date.
- **Processing Rules:** Inside `TransactionManager`, check unique constraint `(scheduled_transaction_id, occurrence_date)` before inserting real transaction; update account balance; advance `next_due_date` (or mark `COMPLETED` if `end_date` passed).
- **Outputs:** Posted transaction(s) linked to `scheduled_transaction_id`; updated `next_due_date`.
- **Validations:** Unique occurrence key prevents duplicate posting on concurrent triggers.
- **Error Scenarios:** Catch-up cap or user confirmation prompt if >12 missed occurrences (`OD-015`).
- **Dependencies:** `FR-SCH-001`, `FR-TRN-001..003`.
- **Acceptance Criteria:** `AC-SCH-002`
- **Priority:** P1 (Should Have)
- **Source Ref:** `SRC-IMG-13`, `SRC-MP`
- **Status:** CONFIRMED

---

## Module 05 — Accounts & Cards

### `FR-ACC-001` — Manage Bank Accounts & Wallets
- **Description:** Create, view, edit, and archive Bank Accounts and Cash/Digital Wallets with opening balance tracking and current balance display.
- **Business Purpose:** Mirror real-world liquidity containers cleanly.
- **Actors:** User.
- **Preconditions:** Database ready.
- **Inputs:** `type` (`BANK` | `WALLET`), `name`, `opening_balance_minor >= 0`, optional `institution_name`, optional `last_4_digits`, `icon`, `color`.
- **Processing Rules:** Store `opening_balance_minor` and initialized `current_balance_minor = opening_balance_minor`; allow editing metadata or performing explicit Balance Adjustment (`FR-ACC-003`); archiving sets `status = 'ARCHIVED'` and hides from new transaction pickers (`BR-FIN-010`).
- **Outputs:** Account row and categorized Account Management view (`Bank Accounts`, `Wallets`, `Credit Cards`).
- **Validations:** Account name non-empty and unique among active accounts (case-insensitive trim).
- **Error Scenarios:** Duplicate name rejected; cannot delete account with transactions (must archive instead).
- **Dependencies:** `FR-FND-001`.
- **Acceptance Criteria:** `AC-ACC-001`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-IMG-11`, `SRC-IMG-01`, `SRC-MP`
- **Status:** CONFIRMED

### `FR-ACC-002` — Manage Credit Cards & Card Repayments
- **Description:** Track Credit Card accounts with credit limit, opening outstanding, current `outstanding_minor`, available credit, statement day, due day, and one-tap "Pay Now" bill repayment flow.
- **Business Purpose:** Prevent credit card overspending and double-counting of card bills.
- **Actors:** User.
- **Preconditions:** At least one Bank/Wallet exists to pay card bill.
- **Inputs:** `name`, `credit_limit_minor > 0`, `opening_outstanding_minor >= 0`, `statement_day` (1–31), `due_day` (1–31), `last_4_digits?`.
- **Processing Rules:** Purchases increment `outstanding_minor` + record Expense (`BR-FIN-002`); Available Credit = `MAX(0, credit_limit_minor - outstanding_minor)`; "Pay Now" pre-fills a `TRANSFER` from chosen Bank/Wallet to this Credit Card (`BR-FIN-003`).
- **Outputs:** Credit card detail card, due-date reminder eligibility, and accurate outstanding tracking.
- **Validations:** `credit_limit_minor > 0`; `statement_day` & `due_day` within `1..31`.
- **Error Scenarios:** Repayment exceeding `outstanding_minor` allowed as overpayment/credit balance with warning confirmation.
- **Dependencies:** `FR-TRN-003`, `BR-FIN-002`, `BR-FIN-003`.
- **Acceptance Criteria:** `AC-ACC-002`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-IMG-01`, `SRC-IMG-11`, `SRC-MP`
- **Status:** CONFIRMED

### `FR-ACC-003` — Explicit Account Balance Adjustment
- **Description:** Reconcile an account's tracked balance to match an actual bank/wallet statement without fabricating fake income/expense or mutating opening balance.
- **Business Purpose:** Preserve auditability when users skip logging small fees or cash discrepancies.
- **Actors:** User.
- **Preconditions:** Active account exists.
- **Inputs:** `target_balance_minor` (or `target_outstanding_minor` for card), optional `reason_note`, `adjustment_date`.
- **Processing Rules:** Compute `delta = target - current`; if `delta !== 0`, insert `transactions` row with `type = 'ADJUSTMENT'` and signed `adjustment_direction`, update `current_balance_minor` / `outstanding_minor`, exclude from regular Income/Expense reports (`BR-FIN-012`).
- **Outputs:** Auditable adjustment record and reconciled balance.
- **Validations:** `target_balance_minor` valid safe integer.
- **Error Scenarios:** Zero delta rejected with "Balance already matches target."
- **Dependencies:** `FR-ACC-001`, `BR-FIN-012`.
- **Acceptance Criteria:** `AC-ACC-003`
- **Priority:** P1 (Should Have)
- **Source Ref:** `SRC-MP` ("Balance adjustments")
- **Status:** CONFIRMED

---

## Module 06 — Budgets

### `FR-BUD-001` — Create, Monitor & Alert on Budgets
- **Description:** Define spending limits (Overall or scoped to one or more Expense Categories) across Weekly, Monthly, Yearly, or Custom date periods, showing spent, remaining, percentage used, and threshold alerts (50%, 75%, 90%, 100%).
- **Business Purpose:** Help users proactively curb overspending before month-end.
- **Actors:** User.
- **Preconditions:** Active Expense categories exist.
- **Inputs:** `name`, `limit_minor > 0`, `period_type`, `start_date`, `end_date?`, `category_ids[]` (empty = overall), `alert_thresholds` (`[50, 75, 90, 100]`).
- **Processing Rules:** Aggregate non-deleted `EXPENSE` amounts (including matching `transaction_splits`) minus linked `REFUND`s within `[period_start, period_end]` for selected categories; trigger local notification once per period per crossed threshold.
- **Outputs:** Budget summary card, per-category progress bars (green <75%, amber 75–89%, red >=90% / exceeded badge), alert notifications.
- **Validations:** `limit_minor > 0`; custom `end_date >= start_date`; prevent duplicate overlapping identical category-period budgets unless explicitly allowed.
- **Error Scenarios:** Exceeded budget clearly displays overage amount ("Budget exceeded by ₹500") without blocking transaction entry.
- **Dependencies:** `FR-TRN-001`, `FR-TRN-004`, `FR-NOT-001`.
- **Acceptance Criteria:** `AC-BUD-001`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-IMG-09`, `SRC-MP`
- **Status:** CONFIRMED

---

## Module 07 — Categories

### `FR-CAT-001` — Seeded & Custom Hierarchical Categories + Safe Archiving
- **Description:** Seed default Expense & Income categories on first run and allow users to create, edit, reorder, and archive custom Categories and Subcategories with icons and colors.
- **Business Purpose:** Tailor classification taxonomy while safeguarding historical reports.
- **Actors:** User, System.
- **Preconditions:** DB initialized.
- **Inputs:** `name`, `type` (`EXPENSE` | `INCOME`), `parent_category_id?`, `icon_name`, `color_hex`.
- **Processing Rules:** Subcategories reference `parent_category_id` (1-level hierarchy enforced); archiving sets `is_archived = 1`, hiding from new transaction forms while remaining selectable in historical filters and visible on historical transactions (`BR-FIN-010`).
- **Outputs:** Categorized `Expense` / `Income` tab directory with subcategory counts.
- **Validations:** Unique `(type, parent_category_id, lower(trim(name)))`; cannot assign parent of mismatched `type`.
- **Error Scenarios:** Cannot hard-delete category referenced by transactions or budgets (prompt to Archive instead).
- **Dependencies:** `FR-FND-001`, `BR-FIN-010`.
- **Acceptance Criteria:** `AC-CAT-001`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-IMG-01`, `SRC-MP`
- **Status:** CONFIRMED

---

## Module 08 — Tags

### `FR-TAG-001` — Custom Tags CRUD & Multi-Tag Assignment
- **Description:** Create, rename, colorize, delete/merge tags and assign multiple tags across any Expense, Income, or Transfer.
- **Business Purpose:** Support cross-cutting classification (e.g., `#Essential`, `#Monthly`, `#Vacation2026`, `#Reimbursable`) independent of strict categories.
- **Actors:** User.
- **Preconditions:** DB ready.
- **Inputs:** `name`, optional `color_hex`, `transaction_id` associations.
- **Processing Rules:** Store normalized tag names in `tags` with unique case-insensitive constraint; associate via `transaction_tags` junction table; deleting a tag removes `transaction_tags` links after user confirmation without deleting transactions.
- **Outputs:** Tag manager list, transaction tag chips, tag filter & tag spend breakdown.
- **Validations:** Non-empty tag name (1–32 chars).
- **Error Scenarios:** Duplicate tag name merges or warns inline.
- **Dependencies:** `FR-TRN-001..003`.
- **Acceptance Criteria:** `AC-TAG-001`
- **Priority:** P1 (Should Have)
- **Source Ref:** `SRC-IMG-04`, `SRC-IMG-08`, `SRC-MP`
- **Status:** CONFIRMED

---

## Module 09 — Debts & Contacts

### `FR-DBT-001` — Local Contacts Directory
- **Description:** Manage personal contacts (name, optional phone, email, notes) linked to lending, borrowing, or shared transactions.
- **Business Purpose:** Group receivables and liabilities clearly by person.
- **Actors:** User.
- **Preconditions:** DB ready.
- **Inputs:** `name`, `phone?`, `email?`, `notes?`.
- **Processing Rules:** Persist in `contacts`; compute per-contact net balance (`total_lent_remaining - total_borrowed_remaining`); block hard deletion if open/historical debts exist (offer archive).
- **Outputs:** Contacts list & per-contact debt summary.
- **Validations:** `name` required, trimmed, non-blank.
- **Error Scenarios:** Duplicate phone/name warning.
- **Dependencies:** `FR-FND-001`.
- **Acceptance Criteria:** `AC-DBT-001`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-MP`
- **Status:** CONFIRMED

### `FR-DBT-002` — Lending, Borrowing & Partial/Full Repayments
- **Description:** Track money lent to others (Receivables) and money borrowed from others (Liabilities), supporting multiple partial repayments until settled.
- **Business Purpose:** Ensure loans never distort Expense/Income analytics while keeping cash/bank account balances exact (`BR-FIN-004..008`).
- **Actors:** User.
- **Preconditions:** Contact and active Bank/Wallet account exist.
- **Inputs:** Debt: `contact_id`, `direction` (`LENDING` | `BORROWING`), `principal_minor > 0`, `account_id`, `debt_date`, `due_date?`, `note?`. Repayment: `debt_id`, `amount_minor > 0`, `account_id`, `repayment_date`, `note?`.
- **Processing Rules:** Inside `TransactionManager`: (1) Creating `LENDING` creates `debts` row (`remaining_minor = principal_minor`) + linked `DEBT_LEND` cashflow decrementing `account_id` (`BR-FIN-004`). (2) Creating `BORROWING` creates `debts` row + linked `DEBT_BORROW` cashflow incrementing `account_id` (`BR-FIN-005`). (3) Repayment inserts `debt_repayments`, decrements `debts.remaining_minor`, updates status (`PARTIALLY_REPAID` or `SETTLED`), and credits (`LENDING`, `BR-FIN-006`) or debits (`BORROWING`, `BR-FIN-007`) the repayment account.
- **Outputs:** Lending & Borrowing tabs (`Open`, `Partially Repaid`, `Settled`), repayment timeline, updated account & Net Worth balances.
- **Validations:** `repayment_minor > 0` and `repayment_minor <= remaining_minor` (`BR-FIN-008`).
- **Error Scenarios:** Over-repayment blocked with exact remaining balance message; editing/deleting repayment atomically restores `remaining_minor` and reverses account delta.
- **Dependencies:** `FR-DBT-001`, `FR-ACC-001`, `BR-FIN-004..008`.
- **Acceptance Criteria:** `AC-DBT-002`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-MP`, `SRC-IMG-01`
- **Status:** CONFIRMED

---

## Module 10 — Calendar

### `FR-CAL-001` — Monthly Calendar Grid & Day View Timeline
- **Description:** Present a monthly calendar with color-coded activity dots (Green = Income, Red = Expense, Blue = Transfer, Scheduled indicator), selected-day Income/Expense/Net cards, and chronological Day View timeline with sort/filter controls.
- **Business Purpose:** Give temporal visibility into daily cashflow patterns and upcoming scheduled dates.
- **Actors:** User.
- **Preconditions:** DB ready.
- **Inputs:** Selected month, selected date, `Today` jump, sort mode (`Time Earliest`/`Latest`, `Amount High`/`Low`), optional filters.
- **Processing Rules:** Aggregate day-level type presence flags for the visible month grid; load selected date's transactions and scheduled due items; format all dates strictly using local `YYYY-MM-DD`.
- **Outputs:** Interactive monthly grid, daily summary cards, chronological timeline.
- **Validations:** Respects `week_starts_on` setting (`Sunday` or `Monday`).
- **Error Scenarios:** Empty day displays clean empty state + quick `Add Transaction` button pre-populated with selected date.
- **Dependencies:** `FR-TRN-001..007`, `FR-SCH-001`.
- **Acceptance Criteria:** `AC-CAL-001`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-IMG-05`, `SRC-IMG-06`
- **Status:** CONFIRMED

---

## Module 11 — Analysis & Reports

### `FR-ANA-001` — Spending, Income, Trend Charts & Report Export
- **Description:** Provide interactive period analysis (`Day`, `Week`, `Month`, `Year`, `Custom`) with Overview/Income/Expense/Category tabs, Spending by Category donut chart, Income vs Expense grouped bar chart, Monthly Trend line chart, Financial Summary (Net Savings, CC Due, Lent, Borrowed), and PDF/XLSX/CSV export.
- **Business Purpose:** Turn raw ledger records into visual financial intelligence and shareable statements.
- **Actors:** User.
- **Preconditions:** DB ready.
- **Inputs:** Period selector, report tab (`Overview`/`Income`/`Expense`/`Category`), optional account/category/tag filter, export format (`PDF`/`XLSX`/`CSV`).
- **Processing Rules:** Exclude deleted rows, transfers (`BR-FIN-001`), and debt principals (`BR-FIN-004/005`) from Income/Expense charts; aggregate split expenses by split categories (`BR-FIN-014`); subtract linked refunds (`BR-FIN-013`). Format export safely (CSV formula-injection neutralization per RUVILO `reportExportFormatter.ts`) and share via OS share sheet.
- **Outputs:** Charts, summary metrics, generated export file.
- **Validations:** Custom date range `from <= to`.
- **Error Scenarios:** Zero transactions show "No Data Found" empty state instead of broken zero-radius charts.
- **Dependencies:** `FR-TRN-001..006`, `FR-DBT-002`, `FR-ACC-002`.
- **Acceptance Criteria:** `AC-ANA-001`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-IMG-01`, `SRC-IMG-10`, `SRC-IMG-14`, `SRC-IMG-18`
- **Status:** CONFIRMED (XLSX library choice `OD-014`)

---

## Module 12 — Settings

### `FR-SET-001` — Appearance, Regional Formatting & General Preferences
- **Description:** Configure theme (`Light`, `Dark`, `System`), accent color, currency, date format (`DD/MM/YYYY`, `MM/DD/YYYY`, `YYYY-MM-DD`), time format (`12h`/`24h`), decimal/number format, week start day, default transaction view (`Day`/`Calendar`/`Custom`), and local display name.
- **Business Purpose:** Adapt visual ergonomics and regional conventions to each user.
- **Actors:** User.
- **Preconditions:** DB ready (`app_settings` table).
- **Inputs:** Preference key-value updates.
- **Processing Rules:** Persist immediately in `app_settings`; update theme context / formatting helpers reactively across screens.
- **Outputs:** Updated UI theme and formatted dates/numbers.
- **Validations:** Allowed enum values checked via Zod.
- **Error Scenarios:** Invalid setting fallback to safe defaults without crashing.
- **Dependencies:** `FR-FND-001`.
- **Acceptance Criteria:** `AC-SET-001`
- **Priority:** P1 (Should Have)
- **Source Ref:** `SRC-IMG-12`, `SRC-IMG-19`
- **Status:** CONFIRMED

---

## Module 13 — Notifications

### `FR-NOT-001` — Local Notification Triggers & In-App Notification Center
- **Description:** Generate, store, and schedule local alerts for Budget thresholds (50/75/90/100%), Scheduled transaction due dates, Credit Card payment due dates, Debt due dates, and optional Daily Expense reminder.
- **Business Purpose:** Prevent late fees, forgotten debts, and unnoticed budget overruns offline.
- **Actors:** User, System.
- **Preconditions:** User opted into respective notification toggles; OS notification permission granted (graceful in-app fallback if denied).
- **Inputs:** Toggle preferences, daily reminder time, upcoming due events, budget threshold crossings.
- **Processing Rules:** Record alert items in `notifications` table (unread/read state, deep-link target); schedule OS local notifications where supported (`OD-008`); deduplicate alerts per entity/period/threshold.
- **Outputs:** OS local notifications + Home bell badge + Notification Center list.
- **Validations:** Respect per-type enable/disable toggles.
- **Error Scenarios:** Denied OS permission disables OS banners gracefully while preserving in-app notification inbox.
- **Dependencies:** `FR-BUD-001`, `FR-SCH-001`, `FR-ACC-002`, `FR-DBT-002`.
- **Acceptance Criteria:** `AC-NOT-001`
- **Priority:** P1 (Should Have)
- **Source Ref:** `SRC-IMG-02`, `SRC-IMG-09`, `SRC-IMG-12`, `SRC-MP`
- **Status:** CONFIRMED (Package `OD-008` PENDING APPROVAL)

---

## Module 14 — Backup, Restore, Import & Export

### `FR-BAK-001` — Recovery Passphrase & Encrypted Google Drive / Local Backup
- **Description:** Create password-encrypted chunked backups (`.fzbak`, AES-256-GCM + PBKDF2-HMAC-SHA256) containing a consistent SQLCipher snapshot, metadata manifest, and optional receipt attachments, stored in Google Drive `appDataFolder` or exported locally.
- **Business Purpose:** Protect user data against device loss/damage while maintaining zero-knowledge privacy.
- **Actors:** User, Background Worker.
- **Preconditions:** Recovery passphrase/credentials configured (stored wrapped in SecureStore for automatic scheduled backups); for Drive: Google account authorized (`drive.appdata`).
- **Inputs:** Trigger (`MANUAL` or `AUTO_SCHEDULE`), `include_attachments` toggle, destination (`GOOGLE_DRIVE` | `LOCAL_FILE`), Wi-Fi-only preference.
- **Processing Rules:** Export consistent snapshot via `VACUUM INTO`; stream-encrypt into `.fzbak` chunks using `QuickCryptoProvider`; assert encrypted header before upload (security gate against plaintext SQLite upload); record outcome in `backup_history`.
- **Outputs:** Encrypted `.fzbak` archive on Drive or local storage + `backup_history` entry.
- **Validations:** Recovery passphrase minimum strength; network & Wi-Fi-only check before Drive upload; never upload plaintext SQLite.
- **Error Scenarios:** Offline/Wi-Fi mismatch defers auto-backup cleanly; expired Drive token triggers `NEEDS_REAUTH`; failed upload updates history to `FAILED` with retry action.
- **Dependencies:** `FR-FND-001`, `NFR-SEC-004`.
- **Acceptance Criteria:** `AC-BAK-001`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-IMG-16`, `SRC-RUV` (`ADR-010`, `ADR-011`)
- **Status:** CONFIRMED (RUVILO `.fzbak` pipeline PROPOSED)

### `FR-BAK-002` — Crash-Safe Atomic Restore from Google Drive or Local Backup
- **Description:** Preview backup metadata (date, size, record counts), verify recovery passphrase, take a safety snapshot of live data, and atomically restore the database and attachments with automatic crash rollback.
- **Business Purpose:** Guarantee zero permanent data loss even if battery dies or app crashes mid-restore.
- **Actors:** User.
- **Preconditions:** Backup archive exists; user provides recovery passphrase (or active vault credential).
- **Inputs:** Selected Drive backup or local `.fzbak` file, recovery passphrase.
- **Processing Rules:** Download/stage archive -> decrypt & verify GCM auth tags + SHA-256 manifest -> show preview confirmation -> write `ruvilo/finzera` safety DB copy + `restore_state.json` marker -> close live DB -> replace DB & attachments -> run pending migrations -> reinitialize `AppContainer` & Zustand session -> clear marker. On startup, any lingering `restore_state.json` triggers automatic rollback from safety copy.
- **Outputs:** Fully restored Finzera database + reloaded UI session.
- **Validations:** Wrong passphrase rejected before touching live DB; schema version compatibility validated.
- **Error Scenarios:** Corrupted/tampered archive rejected via GCM tag mismatch before modifying live DB; interrupted swap auto-recovers on next launch.
- **Dependencies:** `FR-BAK-001`.
- **Acceptance Criteria:** `AC-BAK-002`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-IMG-16`, `SRC-RUV` (`ExecuteDriveRestoreUseCase.ts`, `RestoreStateStore.ts`)
- **Status:** CONFIRMED (RUVILO Atomic Protocol PROPOSED)

### `FR-BAK-003` — Guided Import & Filtered Export (CSV / XLSX / PDF / JSON)
- **Description:** Export filtered transactions (with optional attachments zip) to CSV, XLSX, PDF, or JSON, and import external CSV/XLSX/JSON files with interactive column mapping, duplicate detection, and validation preview before commit.
- **Business Purpose:** Enable migration from spreadsheets or other expense apps and portable data ownership.
- **Actors:** User.
- **Preconditions:** For Export: DB ready. For Import: user picks valid `.csv`, `.xlsx`, or `.json` file.
- **Inputs:** Export: date range, type/account/category/tag filters, format, `include_attachments`. Import: source file, column mappings (`Date`, `Description`, `Category`, `Account`, `Amount`, `Type`), `duplicate_detection` toggle.
- **Processing Rules:** Parse file rows -> validate each row with Zod (date, positive minor units, valid/auto-mapped category & account) -> detect duplicates matching `(date, amount_minor, normalized_description, account)` -> present preview (`Total`, `Ready`, `Duplicates`, `Errors`) -> on confirm, insert valid non-skipped rows inside `TransactionManager` and recalculate affected account balances atomically.
- **Outputs:** Exported file or imported transactions + summary report.
- **Validations:** Reject malformed files cleanly; prevent partial corruption via single atomic import transaction.
- **Error Scenarios:** Invalid rows listed with row numbers & reasons for inspection; 0 valid rows disables Confirm Import.
- **Dependencies:** `FR-TRN-001..003`, `FR-ACC-001`, `FR-CAT-001`.
- **Acceptance Criteria:** `AC-BAK-003`
- **Priority:** P1 (Should Have)
- **Source Ref:** `SRC-IMG-17`, `SRC-MP`
- **Status:** CONFIRMED

---

## Module 15 — Security & Privacy

### `FR-SEC-001` — App Lock (4–6 Digit PIN), Biometric Unlock & Lockout Throttling
- **Description:** Protect application entry and sensitive actions with an optional 4–6 digit App PIN (PBKDF2-HMAC-SHA256 hashed in SecureStore), optional OS Biometric unlock, configurable Auto-Lock timeout (`Immediately`, `30s`, `1m`, `5m`, `Never`), exponential failure lockout, App Switcher Privacy (`FLAG_SECURE`), and Security Activity log.
- **Business Purpose:** Ensure physical device possession alone cannot expose private financial records.
- **Actors:** User.
- **Preconditions:** Device supports SecureStore (and optional biometric hardware for biometric toggle).
- **Inputs:** 4–6 digit PIN, biometric prompt result, auto-lock duration, `hide_balances` toggle, `app_switcher_privacy` toggle.
- **Processing Rules:** Hash PIN with random salt + PBKDF2-HMAC-SHA256 in SecureStore; compare in constant time (`constantTimeBytesEqual`); throttle failures after 5 consecutive misses (`30s -> 60s -> 120s -> 300s` cap); track `lastBackgroundAtMs` to relock on foreground past `auto_lock_seconds`; sync `FLAG_SECURE` natively on Android; log security events (`PIN_CHANGED`, `UNLOCK_FAILED`, `LOCKOUT_TRIGGERED`, `BIOMETRIC_TOGGLED`) in local security activity log.
- **Outputs:** Locked/Unlocked `SessionStore` state; protected recents preview; security event history.
- **Validations:** PIN must be 4–6 numeric digits (`/^\d{4,6}$/`); changing/disabling PIN requires verifying current PIN.
- **Error Scenarios:** Biometric failure or hardware change falls back cleanly to PIN entry; forgot-PIN flow warns that local-first encryption cannot reset PIN without backup recovery or factory wipe (`OD-009` / security policy).
- **Dependencies:** `FR-FND-001`.
- **Acceptance Criteria:** `AC-SEC-001`
- **Priority:** P0 (Must Have)
- **Source Ref:** `SRC-IMG-01`, `SRC-IMG-15`, `SRC-RUV` (`AppPinPolicy.ts`, `FlagSecureService.ts`)
- **Status:** CONFIRMED

---

## Module 16 — Savings Goals

### `FR-SAV-001` — Savings Goals Creation & Linked Contributions
- **Description:** Create savings targets (e.g., Bike, Vacation, Emergency Fund) with target amount, optional target date, and track contributions/withdrawals linked to source Bank/Wallet accounts.
- **Business Purpose:** Motivate goal-based saving and track progress clearly.
- **Actors:** User.
- **Preconditions:** Active Bank/Wallet account exists for linked contributions.
- **Inputs:** `name`, `target_minor > 0`, `target_date?`, `linked_account_id?`, `icon`, `color`, contribution `amount_minor > 0`.
- **Processing Rules:** Track `saved_minor` in `savings_goals` via `goal_contributions`; if user links an account transfer or dedicated goal contribution, maintain clear distinction so goal contributions do **not** double-count as expenses (`BR-FIN-017`).
- **Outputs:** Goals list with progress bars, % funded, remaining amount, target countdown.
- **Validations:** `target_minor > 0`; withdrawal cannot exceed `saved_minor`.
- **Error Scenarios:** Over-contribution warns or marks goal `COMPLETED`.
- **Dependencies:** `FR-ACC-001`, `BR-FIN-017`.
- **Acceptance Criteria:** `AC-SAV-001`
- **Priority:** P1 (Should Have)
- **Source Ref:** `SRC-IMG-01`, `SRC-MP`
- **Status:** CONFIRMED

---

## Module 17 — Net Worth

### `FR-NW-001` — Real-Time Net Worth Calculation & Breakdown
- **Description:** Compute and display Net Worth (`Total Assets - Total Liabilities`) broken down across Bank Accounts, Wallets, Lending Receivables, Credit Card Outstandings, and Borrowing Liabilities.
- **Business Purpose:** Give an accurate holistic balance-sheet view beyond monthly cashflow.
- **Actors:** User.
- **Preconditions:** Accounts and/or Debts exist.
- **Inputs:** Active non-archived accounts + open/partially-repaid debts.
- **Processing Rules:** `Assets = SUM(Bank + Wallet balances) + SUM(open Lending remaining_minor)`; `Liabilities = SUM(Credit Card outstanding_minor) + SUM(open Borrowing remaining_minor)`; `Net Worth = Assets - Liabilities` (`BR-FIN-018`). (Savings Goal amounts already held inside Bank/Wallet accounts are not double-counted as separate assets unless explicitly marked external.)
- **Outputs:** Net Worth dashboard card + Assets vs Liabilities breakdown list.
- **Validations:** Strictly integer minor-unit arithmetic.
- **Error Scenarios:** Negative Net Worth displayed clearly with minus sign and semantic styling.
- **Dependencies:** `FR-ACC-001..002`, `FR-DBT-002`, `BR-FIN-018`.
- **Acceptance Criteria:** `AC-NW-001`
- **Priority:** P1 (Should Have)
- **Source Ref:** `SRC-MP`, `SRC-IMG-01`
- **Status:** CONFIRMED

---

## Module 18 — Receipt Management

### `FR-RCP-001` — Receipt & Document Vault, Verification & Gallery
- **Description:** Attach image/PDF receipts to transactions, browse all receipts in a centralized Receipts & Documents screen, preview full files, verify integrity via SHA-256, and delete unlinked/removed receipts safely.
- **Business Purpose:** Keep warranty bills, tax receipts, and payment proofs organized offline alongside financial records.
- **Actors:** User.
- **Preconditions:** Storage permissions / picker available; app-private attachment directory initialized.
- **Inputs:** Candidate file URI (`image/*`, `application/pdf`, `text/plain`), `<= 15 MiB`.
- **Processing Rules:** Copy file to app-private directory (`attachments/<year>/<attachmentId>.<ext>`), compute SHA-256 + byte size, store metadata in `attachments` linked to `transaction_id`; verify checksum on preview; on transaction delete, remove attachment file after retention/soft-delete cleanup.
- **Outputs:** Attachment thumbnails on Transaction Details + centralized Receipts gallery.
- **Validations:** MIME type allow-list; size `<= 15 MiB`.
- **Error Scenarios:** Oversized/unsupported file rejected with clear message; missing/corrupted disk file flagged with integrity warning badge.
- **Dependencies:** `FR-TRN-001`, `FR-BAK-001`.
- **Acceptance Criteria:** `AC-RCP-001`
- **Priority:** P1 (Should Have)
- **Source Ref:** `SRC-IMG-04`, `SRC-MP`, `SRC-RUV` (`AttachmentStoragePort.ts`)
- **Status:** CONFIRMED

---

## Module 19 — Subscription Tracker

### `FR-SUB-001` — Subscription Catalog, Cost Normalization & Renewal Tracking
- **Description:** Manage recurring subscriptions (streaming, cloud, gym, utilities) with billing cycle (`WEEKLY`/`MONTHLY`/`YEARLY`), amount, linked account, next billing date, active/paused toggle, and monthly/annualized total cost summary.
- **Business Purpose:** Expose recurring "silent spend" and prevent unwanted auto-renewals.
- **Actors:** User.
- **Preconditions:** Active account & category exist.
- **Inputs:** `service_name`, `amount_minor > 0`, `billing_cycle`, `next_billing_date`, `account_id`, `category_id`, `status` (`ACTIVE`/`PAUSED`/`CANCELLED`), optional link to `scheduled_transaction_id`.
- **Processing Rules:** Normalize monthly equivalent (`YEARLY / 12` using integer display/BigInt, `WEEKLY * 52 / 12`) and annual cost; optionally auto-create/sync a `scheduled_transactions` rule for payment logging & renewal reminders.
- **Outputs:** Subscription list with Active/Paused toggles, next renewal countdown, and monthly/yearly totals.
- **Validations:** `amount_minor > 0`; valid cycle enum.
- **Error Scenarios:** Pausing stops future reminder notifications without deleting historical transactions.
- **Dependencies:** `FR-SCH-001`, `FR-NOT-001`.
- **Acceptance Criteria:** `AC-SUB-001`
- **Priority:** P1 (Should Have)
- **Source Ref:** `SRC-IMG-01`, `SRC-IMG-13`, `SRC-MP`
- **Status:** CONFIRMED

---

## Module 20 — Financial Insights

### `FR-INS-001` — Deterministic Period & Category Insights Engine
- **Description:** Generate human-readable, 100% deterministic on-device financial insights comparing current vs prior periods (e.g., category % change, income growth, top spending category, savings rate, subscription share).
- **Business Purpose:** Surface meaningful trends automatically without external AI APIs or cloud telemetry.
- **Actors:** User, System.
- **Preconditions:** At least one transaction exists in current or prior period.
- **Inputs:** Current & previous period aggregated metrics from SQLite.
- **Processing Rules:** Compute exact integer/basis-point percentage deltas (`BigInt` safe division); suppress misleading % spikes when prior baseline = 0 (display absolute delta instead); rank top 2–3 notable insights for Analysis & Reports screens.
- **Outputs:** Insight callout cards (e.g., "You spent 22% more on Shopping this month (₹7,200) than last month (₹5,900)").
- **Validations:** Division-by-zero guarded.
- **Error Scenarios:** Insufficient history hides comparison insight cleanly rather than showing `NaN%` or `Infinity%`.
- **Dependencies:** `FR-ANA-001`.
- **Acceptance Criteria:** `AC-INS-001`
- **Priority:** P2 (Could Have)
- **Source Ref:** `SRC-IMG-10`, `SRC-IMG-18`, `SRC-MP`
- **Status:** CONFIRMED

---

## Module 21 — Advanced Search

### `FR-SRC-001` — Global Keyword & Multi-Criteria Transaction Search
- **Description:** Search across transaction descriptions, notes, category names, contact names, tag names, and formatted/raw amounts combined with multi-facet filter chips.
- **Business Purpose:** Retrieve any transaction record rapidly across years of local history.
- **Actors:** User.
- **Preconditions:** DB ready.
- **Inputs:** Search query string + optional filter object (`type`, `date_range`, `accounts`, `categories`, `tags`, `amount_min`, `amount_max`, `include_scheduled`).
- **Processing Rules:** Debounced parameterized SQL `LIKE` / indexed query across `transactions`, `categories`, `tags`, `contacts`, and `accounts`; exclude deleted rows; support instant clear/reset.
- **Outputs:** Matching transactions grouped by date + matched summary totals.
- **Validations:** Sanitized bound SQL parameters (zero raw string interpolation).
- **Error Scenarios:** Empty query shows recent/filtered transactions; zero matches render "No Results" + "Clear Filters".
- **Dependencies:** `FR-TRN-007`.
- **Acceptance Criteria:** `AC-SRC-001`
- **Priority:** P1 (Should Have)
- **Source Ref:** `SRC-IMG-05`, `SRC-IMG-08`, `SRC-MP`
- **Status:** CONFIRMED


## Module 22 — Multi-Currency & FX Reporting

### `FR-CUR-001` — Account Currency, Original Transaction Currency & Reporting Currency
- **Description:** Support multi-currency accounts and transactions in v1. Preserve each account's currency and each transaction's original currency/amount in integer minor units, and calculate consolidated totals in a user-selected reporting currency using an explicit FX snapshot.
- **Business Purpose:** Allow users to manage domestic and foreign-currency accounts without corrupting historical values or producing mathematically invalid cross-currency totals.
- **Actors:** User; local Finzera domain services.
- **Preconditions:** Database initialized; supported ISO-4217 currency metadata available.
- **Inputs:** Account currency, transaction original currency, reporting currency, amount in minor units, and (when conversion is required) an FX rate snapshot.
- **Processing Rules:** (1) Preserve original currency code, minor-unit precision, and original amount. (2) Never sum amounts denominated in different currencies directly. (3) Convert to the selected reporting currency only with an explicit, persisted FX snapshot. (4) Preserve the applied rate and effective timestamp/source metadata for reproducible historical reporting. (5) If a required rate is unavailable, retain per-currency subtotals and show an unavailable-conversion state; never invent a rate. (6) Changing reporting currency must not mutate original transaction or account values.
- **Outputs:** Original-currency ledger values, per-currency account subtotals, converted reporting-currency totals, and conversion detail.
- **Validations:** ISO-4217 currency code; valid minor-unit precision; positive/valid rate representation; source and destination currencies differ for FX conversion; no mixed-currency aggregate without conversion.
- **Error Scenarios:** Missing rate; invalid rate; unsupported currency metadata; overflow/rounding failure; conversion snapshot absent for a cross-currency aggregate.
- **Dependencies:** `FR-FND-001`, `FR-ACC-001`, `FR-TRN-001..003`, `OD-016` for implementation-level FX policy.
- **Acceptance Criteria:** `AC-CUR-001`.
- **Priority:** P0 (Must Have).
- **Source Ref:** `SRC-B1 §12.3, §§18–20`, `SRC-B3 §11.4`, owner-approved `OD-011`.
- **Status:** OWNER APPROVED — PRODUCT SCOPE; FX implementation policy pending `OD-016`.
