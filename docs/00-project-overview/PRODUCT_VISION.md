# Product Vision — Finzera

> **Document ID:** `DOC-OVR-002`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Vision Statement

> **Empower every individual to achieve complete financial clarity, disciplined budgeting, and debt-free confidence through a fast, private, mathematically exact financial companion that lives entirely on their own device.**

---

## 2. Target Audience & User Personas

| Persona ID | Persona | Profile & Context | Primary Pain Points | Key Finzera Capabilities |
|---|---|---|---|---|
| `PER-001` | **Daily Salaried Professional** | Earns monthly salary across 1–2 bank accounts, uses UPI/cash/credit card daily, tracks rent and utilities. | Loses track of small UPI/cash spends; shocked by credit card bill at month end; dislikes sharing bank SMS or credentials. | Quick Expense entry, Category Budgets + alerts, Credit Card outstanding tracking, Calendar view, Scheduled Bills. |
| `PER-002` | **Privacy-Conscious Individual** | Refuses cloud finance trackers that sell data or require account logins. | Distrusts cloud-only apps; worries about losing history when switching phones. | Zero-account local-first SQLCipher DB, App Lock + Biometrics, Hide Balances, Encrypted Google Drive / local backup. |
| `PER-003` | **Social / Shared-Expense User** | Frequently splits dinners/trips, lends cash to friends or borrows short-term. | Forgets who owes whom; existing apps count lent money as personal expense, skewing monthly spend reports. | Contacts + Lending/Borrowing ledger, partial repayments, split transactions, accurate Expense vs Receivable separation. |
| `PER-004` | **Goal-Oriented Planner** | Saves for specific milestones (vehicle, travel, emergency fund) and audits subscriptions/net worth. | Cannot see real Net Worth across bank balances, card dues, loans, and savings goals in one place. | Savings Goals, Subscription Tracker, Net Worth dashboard, Analysis trends & PDF/Excel exports. |

---

## 3. Core Value Propositions

1. **Privacy Without Compromise:** Financial records never leave the device in plaintext. Even cloud backups in Google Drive `appDataFolder` are client-side encrypted before upload.
2. **True Accounting Discipline for Everyday People:** Transfers don't inflate expenses; credit card payments don't double-count spending; lending isn't mistaken for consumption.
3. **Instantaneous Local Speed:** Because all queries execute locally against an indexed SQLite/SQLCipher database, filtering 10,000+ transactions, switching calendar days, or generating charts happens in milliseconds without spinners or network timeouts.
4. **Unified Personal Money Hub:** Replaces disconnected spreadsheets, reminder apps, debt notes, and receipt folders inside a cohesive Violet-Light / Dark UI design language.

---

## 4. Brand Direction & Visual Identity

Inspected from `application logo/` and `reference image/`:

- **Brand Name:** `Finzera`
- **Brand Mark:** Stylized teardrop map-pin emblem containing a geometric negative-space **`F`** glyph (`Black Finzera Logo on White.png`, `Finzera Map Pin Icon.png`, `Finzera-Inspired Pin Emblem.png`).
- **Aesthetic Tone:** Clean, modern fintech clarity—crisp white/lavender-tinted cards (`#F6F4FC` / `#FFFFFF`) paired with vibrant deep violet/purple primary gradients (`#4C1D95 -> #6D28D9 -> #7C3AED`), balanced dark mode (`#0F172A` / `#1E293B`), and high-contrast semantic colors (green for income/positive, red for expense/over-budget, blue for transfers/neutral, amber for warnings).
- **Color Conflict Note:** RUVILO's existing `DarkLedgerTokens` uses blue (`#3B82F6`) for dark mode primary accent, whereas Finzera UI mockups show purple primary accents in both Light and Dark themes (`OD-003`).

---

## 5. Long-Term Product Evolution (Beyond Step 01 / v1)

While excluded from v1 scope to protect offline-first simplicity, the modular architecture leaves clean extension points for future optional capabilities:
- Multi-currency live/manual exchange rate tables (currently `OD-011`).
- Optional opt-in bank statement / SMS parser plugins on Android (strictly local parsing).
- iOS build parity and iCloud Drive backup adapter (pending Apple target confirmation `OD-005`).
- Shared household / family export bundles.
