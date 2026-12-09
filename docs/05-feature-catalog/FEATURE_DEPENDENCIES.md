# Feature Dependencies — Finzera

> **Document ID:** `DOC-CAT-002`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Module Dependency Graph (Mermaid)

```mermaid
flowchart TD
    M01["01 App Foundation (SQLCipher, Migrations, Onboarding)"] --> M12["12 Settings & Preferences"]
    M01 --> M15["15 Security & Privacy"]
    M01 --> M05["05 Accounts & Cards"]
    M01 --> M07["07 Categories"]
    M01 --> M08["08 Tags"]
    M01 --> M09A["09 Contacts"]

    M05 --> M03["03 Transactions (Expense, Income, Transfer, Split, Refund)"]
    M07 --> M03
    M08 --> M03
    M09A --> M03

    M05 --> M09B["09 Debts (Lending, Borrowing, Repayments)"]
    M09A --> M09B

    M03 --> M18["18 Receipt Management"]
    M03 --> M06["06 Budgets"]
    M07 --> M06
    M03 --> M04["04 Scheduled Transactions"]
    M04 --> M19["19 Subscription Tracker"]

    M03 --> M10["10 Calendar & Day View"]
    M04 --> M10
    M03 --> M21["21 Advanced Search & Filters"]

    M03 --> M11["11 Analysis & Reports"]
    M05 --> M17["17 Net Worth"]
    M09B --> M17
    M05 --> M16["16 Savings Goals"]

    M11 --> M20["20 Financial Insights"]
    M03 --> M02["02 Home Dashboard"]
    M05 --> M02
    M06 --> M02

    M06 --> M13["13 Notifications & Reminders"]
    M04 --> M13
    M19 --> M13
    M09B --> M13

    M01 --> M14["14 Backup, Restore, Import & Export"]
    M18 --> M14
    M03 --> M14
```

---

## 2. Hard Prerequisites Matrix

| Feature / Module | Must Exist Before Building | Reason |
|---|---|---|
| `M05` Accounts, `M07` Categories, `M12` Settings | `M01` App Foundation (SQLCipher, Migrations, `TransactionManager`) | Schema, KeyManager, and atomic tx manager are foundational. |
| `M03` Transactions | `M05` Accounts + `M07` Categories + `M08` Tags | Every transaction requires a valid `account_id`, and Expenses/Income require `category_id`. |
| `M09` Debts & Repayments | `M05` Accounts + `M09` Contacts + `M03` Transaction ledger types | Debts mutate Bank/Wallet accounts atomically via protected ledger movements. |
| `M06` Budgets | `M03` Transactions (incl. Splits & Refunds) + `M07` Categories | Budget spent calculation aggregates active Expenses & Splits minus Refunds. |
| `M04` Scheduled Transactions | `M03` Transactions + `M05` Accounts + `M07` Categories | Auto-post spawns real `EXPENSE`/`INCOME`/`TRANSFER` rows with idempotency keys. |
| `M14` Backup & Restore | `M01` DB + `M18` Attachments | `.fzbak` snapshots SQLite DB and optional verified receipt files; restore reloads `AppContainer`. |
| `M14` Import (`CSV/XLSX/JSON`) | `M03` Transactions + `M05` Accounts + `M07` Categories | Imported rows must validate and recalculate account balances atomically. |
| `M11` Analysis + `M20` Insights | `M03` Transactions + `M05` Accounts + `M09` Debts | Financial Summary & charts depend on complete cashflow + debt/CC accounting rules. |
| `M13` Notifications | `M06` Budgets + `M04` Scheduled + `M05` Credit Cards + `M09` Debts | Alerts originate from threshold crossings and due dates in those modules. |
