# User Flows — Finzera

> **Document ID:** `DOC-DES-004`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Flow Index

1. `UF-01`: First-Run Onboarding & Restore Entry
2. `UF-02`: Complete Expense Management Lifecycle (Create -> Impact -> Edit -> Delete)
3. `UF-03`: Inter-Account Transfer & Credit Card Bill Repayment
4. `UF-04`: Lending, Borrowing & Partial Repayment
5. `UF-05`: Scheduled Transaction Creation & Idempotent Auto-Post
6. `UF-06`: Budget Setup, Utilization Tracking & Threshold Alert
7. `UF-07`: Encrypted Google Drive Backup & Crash-Safe Restore
8. `UF-08`: CSV/XLSX/JSON Import with Mapping & Duplicate Detection

---

## 2. `UF-01` — First-Run Onboarding & Optional Restore

```mermaid
flowchart TD
    A["App Launch (SCR-001)"] --> B{"onboarding_completed == 1?"}
    B -->|Yes| C{"App Lock Enabled?"}
    C -->|Yes| D["App Lock Overlay (SCR-006)"]
    C -->|No| E["Home Dashboard (SCR-007)"]
    D -->|PIN / Biometric OK| E
    B -->|No| F["Welcome Screen (SCR-002)"]
    F -->|Tap Restore Backup| G["Restore Flow (SCR-039)"]
    G -->|Restore Complete| E
    F -->|Tap Next / Skip| H["Choose Currency & Name (SCR-003)"]
    H -->|Continue| I["Set 4-6 Digit PIN (SCR-004)"]
    I -->|Skip| J["Seed Default Categories & Save Settings"]
    I -->|PIN Confirmed| K["Enable Biometrics (SCR-005)"]
    K -->|Enable or Skip| J
    J --> E
```

---

## 3. `UF-02` — Complete Expense Lifecycle

1. **Trigger:** User taps `+` FAB on `SCR-007` Home or `SCR-008` Transactions (or "Add Expense" Quick Action).
2. **Entry (`SCR-010`):** Form opens on `Expense` tab with highlighted soft-red amount panel (`₹0.00`).
3. **Input:**
   - User types amount (`2450.00` -> `245000` minor units).
   - User picks Category (`Food & Dining`) and optional Subcategory (`Groceries`) — OR toggles Split Expense to add >=2 category rows summing to `245000`.
   - User selects Payment Account (`SBI Bank` or `HDFC Credit Card`).
   - Date & Time defaults to `now`, editable via picker.
   - Optional: Tags (`#Monthly`, `#Essential`), Contact, Receipt attachment (`<= 15 MiB`), Description (`0..200` chars), Notes.
4. **Validation & Save:**
   - Invalid amount (`<= 0`), missing account, missing category, or split sum mismatch shows inline error and keeps `Save Expense` disabled/blocked.
   - Valid save runs inside `TransactionManager.runInTransaction`: inserts `transactions` (+ `transaction_splits`, `transaction_tags`, `attachments`), updates `accounts.current_balance_minor` (Bank/Wallet) or `accounts.outstanding_minor` (Credit Card).
5. **Downstream Propagation:**
   - Home KPIs (`Expense`, `Savings`, `Total Balance`), Budget utilization bars (and threshold check for 50/75/90/100%), Calendar red dot, and Analysis charts all update dynamically from the single SQLite source of truth.
6. **Edit (`SCR-011` -> `SCR-010`):**
   - Opening Details and tapping `Edit` pre-fills all original fields.
   - Saving executes an atomic delta reversal on the old account/amount followed by applying the new account/amount (`BR-FIN-009`).
7. **Delete (`SCR-011`):**
   - Tapping `Delete` opens confirmation modal (`ConfirmationModal`).
   - Confirming sets `deleted_at_utc`, reverses the original balance/outstanding impact atomically, and marks orphan attachment files for cleanup.
   - Any failure rolls back `BEGIN IMMEDIATE` and displays non-destructive error feedback.

---

## 4. `UF-03` — Inter-Account Transfer & Credit Card Repayment

```mermaid
sequenceDiagram
    actor U as User
    participant Form as Add Transaction (SCR-010)
    participant UC as TransactionUseCases
    participant TM as TransactionManager (BEGIN IMMEDIATE)
    participant DB as SQLCipher DB

    U->>Form: Select "Transfer", Amount=10,000, From=SBI Bank, To=HDFC Card
    Form->>UC: createTransfer(cmd)
    UC->>UC: Validate from != to, amount_minor > 0
    UC->>TM: runInTransaction()
    TM->>DB: INSERT transactions (type='TRANSFER')
    TM->>DB: UPDATE accounts SET current_balance_minor = current_balance_minor - 1000000 WHERE id=SBI
    alt To Account is CREDIT_CARD
        TM->>DB: UPDATE accounts SET outstanding_minor = outstanding_minor - 1000000 WHERE id=HDFC_CARD
    else To Account is BANK/WALLET
        TM->>DB: UPDATE accounts SET current_balance_minor = current_balance_minor + 1000000 WHERE id=TO
    end
    TM-->>UC: COMMIT
    UC-->>Form: Success (Excluded from Income, Expense & Budgets)
```

---

## 5. `UF-04` — Lending, Borrowing & Partial Repayment

1. **Create Lending (`SCR-026`):** User picks Contact (`Ravi`), Direction `Lending`, Principal `₹5,000.00`, Source Account (`SBI Bank`), Due Date (`Feb 10`).
2. **DB Commit:** Inserts `debts` (`direction='LENDING'`, `principal_minor=500000`, `remaining_minor=500000`, `status='OPEN'`) + linked cashflow entry decrementing `SBI Bank` by `₹5,000.00`. Net Worth remains unchanged (`-₹5,000` Cash + `+₹5,000` Receivable); Expense total stays `0`.
3. **Partial Repayment (`SCR-027`):** User receives `₹2,000.00` into `Cash Wallet`.
4. **DB Commit:** Inserts `debt_repayments`, updates `debts` (`remaining_minor=300000`, `status='PARTIALLY_REPAID'`), increments `Cash Wallet` by `+₹2,000.00`. Income total stays `0`.
5. **Final Settlement:** User records remaining `₹3,000.00` -> `remaining_minor=0`, `status='SETTLED'`.

---

## 6. `UF-05` — Scheduled Transaction Lifecycle

1. User opens `More -> Scheduled Transactions` (`SCR-024`) -> `+` (`SCR-025`).
2. Configures `House Rent`, `Expense`, `₹10,000.00`, `Housing`, `SBI Bank`, `Monthly` (5th), `Mode: Auto-Post`, `Reminder: 2 days before`.
3. On `3rd` -> Local reminder notification fires (if enabled).
4. On `5th` (or next app launch after 5th) -> Scheduler checks `idempotency_key = scheduleId + '2026-12-05'`, atomically posts Expense, updates `SBI Bank` & `Housing` budget, and advances `next_due_date` to `2027-01-05`.
5. User can **Pause**, **Resume**, or **Skip Next Occurrence** anytime from `SCR-024`.

---

## 7. `UF-06` — Budget Setup & Threshold Alerting

1. User creates `Food & Dining` Monthly Budget = `₹12,000.00` with thresholds `[50, 75, 90, 100]` (`SCR-020`).
2. Expenses in `Food & Dining` accumulate:
   - At `₹6,000` (50%) -> 50% notification logged once for current month.
   - At `₹9,000` (75%) -> Progress bar shifts to warning tint; 75% alert logged once.
   - At `₹10,800` (90%) -> Row card highlights red warning; 90% alert logged once.
   - At `₹12,500` (104%) -> Shows `Exceeded` badge + `Budget exceeded by ₹500`; 100% alert logged once.
3. Deleting or refunding an expense drops utilization back down accurately.

---

## 8. `UF-07` — Encrypted Backup & Crash-Safe Restore

1. **Backup (`SCR-038`):** User connects Google Drive (`drive.appdata`), sets Recovery Passphrase, taps `Back Up Now` -> DB snapshot via `VACUUM INTO` -> streaming chunked AES-256-GCM `.fzbak` -> resumable upload to Drive -> `backup_history` logs `SUCCESS`.
2. **Restore (`SCR-039`):**
   - User selects backup file (Drive or local `.fzbak`) -> enters Recovery Passphrase.
   - App decrypts header/manifest and shows **Restore Preview** (date, size, transaction count, account count).
   - User taps `Confirm Restore` -> app exports verified safety copy + writes `restore_state.json` -> closes live DB -> replaces DB + attachments -> runs migrations -> reinitializes `AppContainer` & Zustand -> removes `restore_state.json` -> resets nav stack to `Home`.
   - If app crashes during replacement, next startup detects `restore_state.json`, automatically restores the verified safety copy, and logs `rolledBackOnStartup`.

---

## 9. `UF-08` — CSV/XLSX/JSON Import Flow

1. User opens `More -> Data Management -> Import & Export` (`SCR-040`).
2. Selects `CSV`, picks `transactions_dec_2026.csv`.
3. Reviews & adjusts **Column Mapping** (`Date`, `Description`, `Category`, `Account`, `Amount`, `Type`).
4. Toggles `Duplicate Detection = ON`, taps `Preview Import`.
5. Reviews **Import Preview** card (`Total: 1,250 | Ready: 1,224 | Duplicates: 20 | Errors: 6`), optionally inspects Errors or Duplicates.
6. Taps `Confirm Import` -> commits all `1,224` valid rows inside a single atomic `TransactionManager` batch and recalculates affected account balances.
