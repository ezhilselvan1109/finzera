# Information Architecture — Finzera

> **Document ID:** `DOC-DES-001`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Structural Hierarchy Overview

**Owner-approved baseline (2026-12-09):** The primary tabs are Home / Transactions / Calendar / Analysis / More. Settings is a destination within More, not a bottom tab. V1 targets Android only. Multi-currency is included in v1.

Finzera follows a **5-Tab Primary Workspace Architecture** separated cleanly from onboarding/authentication gates and modal/stack task flows. This structure reconciles the explicit final product decision (`Home | Transactions | Calendar | Analysis | More`) over earlier 5-tab mockups that labeled the 5th tab `Settings` (`OD-002`).

```mermaid
flowchart TD
    APP["Finzera Application Root"] --> GATE{"First Run or Locked?"}
    GATE -->|First Run| ONB["Onboarding Flow (Welcome, Currency, PIN/Biometric, Restore)"]
    GATE -->|Locked| LOCK["App Lock Overlay (PIN / Biometrics)"]
    GATE -->|Ready| SHELL["5-Tab Main Workspace Shell"]

    SHELL --> T1["Tab 1: Home (Dashboard)"]
    SHELL --> T2["Tab 2: Transactions"]
    SHELL --> T3["Tab 3: Calendar"]
    SHELL --> T4["Tab 4: Analysis"]
    SHELL --> T5["Tab 5: More Hub"]

    T5 --> M1["Accounts & Cards"]
    T5 --> M2["Budgets"]
    T5 --> M3["Categories"]
    T5 --> M4["Tags"]
    T5 --> M5["Scheduled Transactions"]
    T5 --> M6["Debts & Contacts"]
    T5 --> M7["Savings Goals"]
    T5 --> M8["Subscriptions"]
    T5 --> M9["Receipts & Documents"]
    T5 --> M10["Notifications & Reminders"]
    T5 --> M11["Data Management (Backup, Restore, Import & Export)"]
    T5 --> M12["Settings (Appearance, Regional, Preferences)"]
    T5 --> M13["Security & Privacy"]
    T5 --> M14["Help & About"]
```

---

## 2. Responsibility Separation Across Primary Tabs

| Tab | Primary Mental Model | What Lives Here | What Does NOT Live Here |
|---|---|---|---|
| **1. Home** | **At-a-Glance Command Center** | Greeting, notification bell, Total Balance card (+ Hide toggle), period KPIs (Income/Expense/Savings), Quick Actions, Accounts strip, Budgets snapshot, Recent Transactions, `+` FAB. | Full ledger history, deep multi-chart analytics, or settings forms. |
| **2. Transactions** | **Ledger Search, Filter & Audit** | Type tabs (`All`, `Expense`, `Income`, `Transfer`), view switcher (`Day`, `Calendar`, `Custom`), date range controls, keyword search, Filter bottom sheet, grouped transaction list, `+` FAB. | Account setup, category management, or budget configuration. |
| **3. Calendar** | **Temporal Cashflow & Upcoming Bills** | Monthly grid with color dots (Income, Expense, Transfer, Scheduled), `Today` jump, selected-day Income/Expense/Net cards, chronological day timeline, `+` FAB. | Multi-month trend charts or data export controls. |
| **4. Analysis** | **Visual Intelligence & Wealth Overview** | Period selector (`Day`/`Week`/`Month`/`Year`/`Custom`), tabs (`Overview`/`Income`/`Expense`/`Category`), Donut & Bar & Line charts, Financial Summary (`Net Worth`, `Net Savings`, `CC Due`, `Lent`, `Borrowed`), Deterministic Insights, Export trigger. | Raw transaction editing forms or device backup settings. |
| **5. More** | **Structured Module Hub** | Clean grouped directory linking to all 14 secondary management, planning, wealth, data, security, and support modules. | High-frequency daily transaction lists. |

---

## 3. `More` Tab Grouping & Hierarchy

To avoid a flat 14-item wall of links, `More` organizes its 14 mandated destinations into 4 intuitive groups:

1. **Money & Planning:**
   - Accounts & Cards (plus Net Worth summary link)
   - Budgets
   - Scheduled Transactions
   - Subscriptions
   - Savings Goals
   - Debts & Contacts
2. **Organization & Records:**
   - Categories
   - Tags
   - Receipts & Documents
3. **Alerts & Data:**
   - Notifications & Reminders
   - Data Management (Backup & Restore, Import & Export)
4. **System & Support:**
   - Settings (Appearance, Regional, General Preferences, Local Profile)
   - Security & Privacy (App Lock, Biometrics, Auto Lock, Hide Balances, App Switcher Privacy, Security Activity)
   - Help & About (FAQ, Financial Rules Guide, App Version, Licenses, Recovery Diagnostics)

---

## 4. Global Cross-Cutting Surfaces

- **Add / Edit Transaction Flow (`SCR-010`):** Reachable from Home Quick Actions, Home/Transactions/Calendar `+` FABs, Day View `+`, Transaction Details `Edit` / `Duplicate`, and Credit Card `Pay Now`.
- **Transaction Details (`SCR-011`):** Reachable from every transaction row across Home, Transactions, Calendar, Day View, Account Details, Debt Details, and Analysis drilldowns.
- **Filter Bottom Sheet (`SCR-012`):** Shared parameterized filter surface usable across Transactions, Calendar, Custom Date View, and Export Data.
- **App Lock Overlay (`SCR-006`):** Root-level modal gate blocking all workspace content and bottom sheets (`disabled={isLocked}` pattern from RUVILO `RootNavigator.tsx`) until PIN or Biometrics succeed.


## 5. Multi-Currency Information Architecture

- **Account-level currency:** Every bank, wallet, and credit-card account has a currency.
- **Transaction currency:** Preserve the original transaction currency and minor-unit amount in history.
- **Reporting currency:** User selects a reporting currency for consolidated Home, Analysis, budget and net-worth summaries.
- **Per-currency detail:** Account lists and account details retain the original currency amount; do not hide source-currency values behind converted totals.
- **FX detail:** When conversion is needed, provide a visible converted amount and access to rate details (rate, timestamp/effective date, and source or manual-entry indicator). Exact provider and conversion rules remain OD-016.
- **Balance card:** Use Net Cash/Card Balance = converted bank balances + converted wallet balances − converted card outstanding, in the reporting currency. Display liquid and card-outstanding subtotals.
