# Open Decisions & Conflict Resolution Register — Finzera

> **Document ID:** `DOC-GOV-002`  
> **Governance Rule:** No recommendation or provisional choice is marked `CONFIRMED` without explicit owner approval.  
> **Last Updated:** 2026-12-09  

---

## 1. Classification Legend

- **`BLOCKS STEP 02`**: Must be approved (or explicitly accepted as provisional) before Detailed UI/UX Documentation (`Step 02`) begins, because it changes screen layouts, navigation tabs, branding, currency displays, or platform UI rules.
- **`BLOCKS STEP 03`**: Does not block UI/UX documentation, but must be resolved before Feature Implementation Planning & Foundation Setup (`Step 03`/`Step 04`).
- **`IMPLEMENTATION-TIME DECISION`**: Technical package or behavior detail resolvable cleanly during coding/Step 04 without altering Step 02 UI specs.
- **`NON-BLOCKING`**: Polish/deferred choice that does not block Step 02 or Step 03.

---

## 2. Summary Classification Table (`OD-001` – `OD-016`)

| ID | Topic | Classification | Current Status | Owner Approval |
|---|---|---|---|---|
| `OD-001` | Source B Specification Documents Reconciliation | **CLOSED — RECONCILED / WAIVED** | **OWNER APPROVED** (B1–B3 reconciled; B4–B5 waived) | **APPROVED 2026-12-09** |
| `OD-002` | 5-Tab Navigation (`More` vs `Settings` tab) | **CLOSED** | **OWNER APPROVED — Option A (`More`)** | **APPROVED 2026-12-09** |
| `OD-003` | Dark Theme Primary Accent (`Purple` vs RUVILO `Blue`) | **CLOSED** | **OWNER APPROVED — Violet/Purple** | **APPROVED 2026-12-09** |
| `OD-004` | Canonical Brand Identity & Pin-`F` Logo | **CLOSED** | **OWNER APPROVED — Official Finzera assets** | **APPROVED 2026-12-09** |
| `OD-005` | Platform Scope (Android-Only vs Android+iOS v1) | **CLOSED** | **OWNER APPROVED — Android-only v1; iOS deferred** | **APPROVED 2026-12-09** |
| `OD-010` | Local-First Purity vs Screen 19 `Log Out` & `Data Sync` | **CLOSED** | **OWNER APPROVED — Local profile + backup; no logout/live sync** | **APPROVED 2026-12-09** |
| `OD-011` | Single-Currency vs Multi-Currency FX Scope | **CLOSED — MULTI-CURRENCY V1** | **OWNER APPROVED — Multi-currency v1** | **APPROVED 2026-12-09** |
| `OD-012` | Home "Total Balance" Card Formula | **CLOSED — NET CASH/CARD BALANCE** | **OWNER APPROVED — Bank + Wallet − Card Outstanding** | **APPROVED 2026-12-09** |
| `OD-006` | SQLite Access (Typed Repositories vs Drizzle ORM) | **CLOSED** | **OWNER APPROVED — Option A (`Typed Repositories + TransactionManager`)** | **APPROVED 2026-12-09** |
| `OD-007` | Form State (Controlled State vs React Hook Form) | **CLOSED** | **OWNER APPROVED — Option A (`Controlled State + Field Hooks + Zod 4`)** | **APPROVED 2026-12-09** |
| `OD-008` | Local Notifications Package & Auto-Backup Timing Copy | **CLOSED** | **OWNER APPROVED — Option A (`expo-notifications` SDK 55 local-only + `"Preferred Window"`)** | **APPROVED 2026-12-09** |
| `OD-009` | Forgot-PIN Recovery & App Reset Policy | **CLOSED** | **OWNER APPROVED — Option A (`Biometric + Reset & Restore .fzbak`, independent passphrase)** | **APPROVED 2026-12-09** |
| `OD-014` | Charting (`react-native-svg`) & XLSX Libraries | **CLOSED** | **OWNER APPROVED — Option A (`react-native-svg` + `fflate` OOXML `.xlsx` adapter)** | **APPROVED 2026-12-09** |
| `OD-013` | Budget Rollover Behavior | **CLOSED** | **OWNER APPROVED — Option A (`Strict non-rollover reset in v1`)** | **APPROVED 2026-12-09** |
| `OD-015` | Scheduled Auto-Post Catch-Up Cap | **CLOSED** | **OWNER APPROVED — Option A (`Auto-post <=12 overdue; confirm >12`)** | **APPROVED 2026-12-09** |
| `OD-016` | FX Rate & Cross-Currency Transaction Policy | **CLOSED** | **OWNER APPROVED — Option B (`Hybrid local FX store + separated valuations`)** | **APPROVED 2026-12-09** |

---

## 3. Detailed Decision Records (`OD-001` – `OD-016`)

### `OD-001` — Source B Document Reconciliation (`CLOSED — RECONCILED / WAIVED`)
- **Owner Decision:** Reconcile the three supplied source files and waive the two additional documents that were not available.
- **Sources reconciled:** `Expense App Specification.txt` (1,415 lines), `Personal Finance UI UX List.txt` (402 lines), and `Personal Finance Features List.txt` (1,021 lines), supplied as owner uploads and analyzed in full.
- **Waived sources:** `Personal Finance UI UX Design Specification.txt` and Revised Application Structure documentation. No content was inferred from either.
- **Resolution:** Source requirements, feature modules, and all 123 numbered UI entries are reconciled against the Step 01 documents. See `SOURCE_RECONCILIATION_REPORT.md`.
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** No.

### `OD-002` — 5-Tab Navigation (`CLOSED — OWNER APPROVED`)
- **Owner Decision:** Option A — `Home | Transactions | Calendar | Analysis | More`; Settings remains inside More.
- **Resolution:** The approved five-tab shell is canonical. Earlier source lists and mockups that show Settings as a tab are retained as source evidence but do not override this decision.
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** No.

### `OD-003` — Dark Theme Primary Accent (`CLOSED — OWNER APPROVED`)
- **Owner Decision:** Violet/Purple is the primary accent in both Light and Dark themes.
- **Resolution:** Use the Finzera purple token family; do not reuse RUVILO's blue `#3B82F6` as the primary accent. Semantic transfer/info blue may remain.
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** No.

### `OD-004` — Canonical Finzera Brand Identity & Logo (`CLOSED — OWNER APPROVED`)
- **Owner Decision:** Use the official black pin-`F` Finzera emblem and Finzera wordmark from `application logo/`.
- **Resolution:** Replace generic wallet / “Personal Finance Manager” placeholder branding in the relevant UI reference treatment. Use the icon-only asset where a launcher/app icon is required and the wordmark asset where a brand lockup is required.
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** No.

### `OD-005` — Target OS Scope (`CLOSED — OWNER APPROVED`)
- **Owner Decision:** Android-only v1 (Android-first); iOS is deferred to a later release and is not a v1 parity commitment.
- **Resolution:** Step 02 specifications must target Android behavior. Do not add iOS-only navigation, permission, safe-area, Face ID, or share-sheet requirements to v1 acceptance criteria.
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** No.

### `OD-006` — SQLite Access Pattern: Typed Repositories vs Drizzle ORM (`CLOSED — OWNER APPROVED`)
- **Owner Decision (`2026-12-09`):** **Option A — Hand-written Typed Repositories + serialized `TransactionManager` (`BEGIN IMMEDIATE` explicit atomic boundaries)** (verified compatible with SQLCipher; Drizzle ORM rejected). See [TECHNICAL_DECISION_REGISTER.md](./TECHNICAL_DECISION_REGISTER.md#od-006--sqlite-access-pattern-typed-repositories-vs-drizzle-orm-closed--owner-approved).
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** No.

### `OD-007` — Form Management: Controlled React State + Zod vs React Hook Form (`CLOSED — OWNER APPROVED`)
- **Owner Decision (`2026-12-09`):** **Option A — Uniform Controlled React State + reusable field validation hooks + Zod 4** (`react-hook-form` explicitly rejected). See [TECHNICAL_DECISION_REGISTER.md](./TECHNICAL_DECISION_REGISTER.md#od-007--form-state-controlled-react-state--zod-vs-react-hook-form-closed--owner-approved).
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** No.

### `OD-008` — Local Notifications Library & Auto-Backup Timing Copy (`CLOSED — OWNER APPROVED`)
- **Owner Decision (`2026-12-09`):** **Option A — `expo-notifications` SDK 55 local-only (zero remote push token or FCM) + honest Android WorkManager `"Preferred Window (Best-Effort)"` copy**. See [TECHNICAL_DECISION_REGISTER.md](./TECHNICAL_DECISION_REGISTER.md#od-008--local-notifications-package--auto-backup-workmanager-timing-copy-closed--owner-approved).
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** No.

### `OD-009` — Forgot-PIN Recovery & Local Reset Policy (`CLOSED — OWNER APPROVED`)
- **Owner Decision (`2026-12-09`):** **Option A — Enrolled biometric fallback + guided local erase and restore from encrypted `.fzbak` backup**, clear onboarding warning that forgotten Finzera PIN cannot be recovered via email/OTP, and backup passphrase kept strictly independent of App PIN. See [TECHNICAL_DECISION_REGISTER.md](./TECHNICAL_DECISION_REGISTER.md#od-009--forgot-pin-recovery--local-reset-policy-closed--owner-approved).
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** No.

### `OD-010` — Local-First Behavior vs Screen 19 `Log Out` & `Data Sync` (`CLOSED — OWNER APPROVED`)
- **Owner Decision:** Option A — local profile + Google Drive backup connection; remove `Log Out` and live cloud `Data Sync` controls.
- **Resolution:** No mandatory user account or backend session. Google Drive authorization is scoped to backup/restore only and is managed from Backup & Restore. Disconnecting Drive does not log the user out of Finzera or delete local financial data.
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** No.

### `OD-011` — Currency Scope (`CLOSED — MULTI-CURRENCY V1 APPROVED`)
- **Owner Decision:** Multi-currency support is included in v1.
- **Resolution:** Accounts and transactions retain their own ISO-4217 currency codes and integer minor-unit amounts. The app also has a user-selected reporting/display currency for consolidated summaries. Historical amounts must never be reinterpreted when the display currency changes.
- **Source reconciliation:** Source B1 §12.3 calls for preserving original transaction currency and amount and describes multi-currency as future scope; Source B3 §11.4 explicitly lists multiple-currency support. The owner decision advances multi-currency into v1.
- **Remaining technical detail:** FX rate source, rate timestamp, manual override, cross-currency transfer settlement, fees, and rounding are tracked separately as `OD-016` and do not block Step 02 if UI specs expose these as explicit states/fields without selecting a provider.
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** No (`OD-016` approved 2026-12-09).

### `OD-012` — Home Balance Card Formula (`CLOSED — OWNER APPROVED`)
- **Owner Decision:** Net Cash/Card Balance.
- **Formula:** In the selected reporting currency, `Σ(converted Bank balances) + Σ(converted Wallet balances) − Σ(converted Credit Card outstanding)`.
- **Display requirements:** Show the reporting currency; provide a breakdown of liquid bank/wallet balance and credit-card outstanding; expose per-currency account balances where conversion is unavailable or not yet calculated.
- **FX dependency:** Conversion method and rate timestamp are governed by `OD-016`; do not sum amounts of different currencies without conversion.
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** No (`OD-016` approved 2026-12-09).

### `OD-013` — Budget Rollover Behavior (`CLOSED — OWNER APPROVED`)
- **Owner Decision (`2026-12-09`):** **Option A — Non-rollover (strict per-period reset) in v1**.
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** No.

### `OD-014` — Charting & XLSX Libraries (`CLOSED — OWNER APPROVED`)
- **Owner Decision (`2026-12-09`):** **Option A — Custom `react-native-svg` Donut/Bar/Line charts + `fflate`-backed Hermes-safe OOXML `.xlsx` reader/writer adapter**, requiring malformed archive, ZIP bomb, oversized worksheet, formula injection, and compatibility tests. See [TECHNICAL_DECISION_REGISTER.md](./TECHNICAL_DECISION_REGISTER.md#od-014--charting-react-native-svg--hermes-safe-xlsx-library-closed--owner-approved).
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** No.

### `OD-015` — Scheduled Auto-Post Catch-Up Behavior (`CLOSED — OWNER APPROVED`)
- **Owner Decision (`2026-12-09`):** **Option A — Auto-post up to 12 overdue occurrences silently; require explicit confirmation when more than 12 are overdue**.
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** No.

---

## 4. Decision History & Change Log

- **2026-12-09 (Initial Step 01):** Created `OD-001`–`OD-015`.
- **2026-12-09 (Final Audit Correction):** Removed premature `CONFIRMED` label on `OD-002` (reclassified to `PROVISIONAL BASELINE — PENDING OWNER`), added full impact/alternative fields and Step 02/03 blocking classifications to all 15 decisions.
- **2026-12-09 (Step 02 Owner Approval):** Owner approved `OD-001`–`OD-005`, `OD-010`–`OD-012`; added `OD-016`.
- **2026-12-09 (Step 03 Owner Ratification):** Owner explicitly approved all 6 Step 03 blockers (`OD-016`, `OD-006`, `OD-007`, `OD-008`, `OD-009`, `OD-014`) and both implementation-time decisions (`OD-013`, `OD-015`). All 16 decisions `OD-001`–`OD-016` are now `CLOSED — OWNER APPROVED`.
- **2026-12-10 (`PHASE-05` Contract Approval):** Owner explicitly approved `OD-P5-01`–`OD-P5-04` (Option A across all four extended ledger decisions) and authorized `PHASE-05`.
- **2026-12-10 (`PHASE-06` Decision Ratification):** Owner explicitly approved `OD-P6-01`–`OD-P6-05` and authorized `PHASE-06` (`COMPLETED` at commit `4ab4ece`).
- **2026-12-11 (`PHASE-07` Decision Ratification):** Owner explicitly approved `OD-P7-01` (Option A), `OD-P7-02` (Option A), `OD-P7-03` (Option A), `OD-P7-04` (Privacy-First Export Policy), `Rule 15` (Include inline OS reminder resync), and authorized sequential `PHASE-07` execution (`Waves 7A–7E`).


## 5. Owner Approval Register

The following decisions were explicitly approved by the project owner on 2026-12-09:

| Decision | Approved value | Status |
|---|---|---|
| OD-001 | Reconcile the three supplied source files; waive unavailable UI/UX Design Specification and Revised Application Structure documents | CLOSED |
| OD-002 | Home / Transactions / Calendar / Analysis / More; Settings inside More | CLOSED |
| OD-003 | Violet/Purple primary accent in Dark Theme (and consistent brand family) | CLOSED |
| OD-004 | Official Finzera pin-F logo and wordmark | CLOSED |
| OD-005 | Android-only v1; iOS deferred | CLOSED |
| OD-010 | Local profile and Drive backup; no Log Out or live Data Sync | CLOSED |
| OD-011 | Multi-currency support in v1 | CLOSED |
| OD-012 | Net Cash/Card Balance in reporting currency | CLOSED |
| OD-013 | Option A — Budget non-rollover (strict per-period reset in v1) | CLOSED |
| OD-014 | Option A — Custom `react-native-svg` Donut/Bar/Line charts + `fflate`-backed Hermes-safe OOXML `.xlsx` adapter + security/compat suite | CLOSED |
| OD-015 | Option A — Auto-post up to 12 overdue occurrences; require explicit confirmation when >12 | CLOSED |
| OD-016 | Option B — Hybrid local FX store (manual entry/override + optional user-triggered refresh cache), separated transaction-date snapshot vs current account-balance valuation, dual cross-currency transfer amounts, fixed-point `BigInt` half-up rounding, offline-first core | CLOSED |

Approval source: explicit owner responses in the Finzera project conversation, 2026-12-09. These are owner-approved product and technical decisions, not unapproved recommendations.

## 6. Ratified Decision — `OD-016`: FX Rate and Cross-Currency Transaction Policy (`CLOSED — OWNER APPROVED`)

- **Classification:** Previously `BLOCKS STEP 03` -> **CLOSED — OWNER APPROVED (Option B — 2026-12-09)**.
- **Context:** Multi-currency v1 is approved under `OD-011`. Consolidated balances, cross-currency transfers, refunds, debt movements, and reports require deterministic FX handling.
- **Ratified Owner Policy (`2026-12-09`):**
  1. **Hybrid Local FX Store (Option B):** Persist local FX rates (`fx_rates`) supporting manual entry/override plus an optional user-triggered online refresh cached locally. Normal financial operations remain 100% offline.
  2. **Transaction-Date Valuation vs Current Account-Balance Valuation:** Separate immutable persisted transaction-date FX snapshots (used for historical transaction-date reports, refunds, edits, and reversals; never recalculated using today's rate) from separately identified current valuation rates (used for current Home balances, Net Cash/Card Balance `OD-012`, and current Net Worth; retains source, effective date, and retrieval timestamp without rewriting historical transaction snapshots).
  3. **Precision, Transfers & Missing Rates:** Preserve original transaction currency, amount, and cross-currency transfer source/destination minor-unit amounts (`from_amount_minor`, `to_amount_minor`). Arithmetic uses fixed-point `BigInt` + deterministic half-up rounding. Missing rates yield per-currency subtotals + an explicit unavailable state—never `1:1` or invented rates. Changing reporting currency never mutates historical transaction amounts.
- **Step 04 FX Implementation Contracts (`CLOSED — OWNER APPROVED 2026-12-10`):** Owner ratified Contract 1 (`1A + 1B`: Frankfurter v2 primary + `@fawazahmed0/currency-api` fallback), Contract 2 (`2A`: 0–24h Fresh, 24h–7d Stale, >7d Expired, Manual non-expiring, 30s debounce), Contract 3 (`3A + Rule 3H-ExactDate`: Manual > Provider > Inverse + exact-date historical rule), and Contract 4 (`4A`: native primary, Unavailable fallback, cross-currency Transfer block). Implemented and verified across `MIG-002`, `FxConversionPolicy.ts`, and `PHASE-04`.
- **Owner Approval:** **APPROVED 2026-12-09 (Option B)** + **2026-12-10 (4 FX Contracts)**. **Blocks Step 03 / `PHASE-04`:** No (`PHASE-04 COMPLETED`). *(See [PHASE_04_FX_IMPLEMENTATION_CONTRACTS.md](../08-execution-reports/PHASE_04_FX_IMPLEMENTATION_CONTRACTS.md) and [TECHNICAL_DECISION_REGISTER.md](./TECHNICAL_DECISION_REGISTER.md#od-016--fx-rate--cross-currency-transaction-policy-closed--owner-approved).)*

---

## 7. Ratified `PHASE-05` Implementation Decisions (`OD-P5-01` – `OD-P5-04`, `APPROVED 2026-12-10`)

| Decision | Approved Value | Status |
|---|---|---|
| `OD-P5-01` | **Option A:** Split parent stores `category_id = NULL` and `subcategory_id = NULL`; reporting/filtering aggregate strictly from `transaction_splits`. | **CLOSED — OWNER APPROVED (`2026-12-10`)** |
| `OD-P5-02` | **Option A:** Refund against a split expense selects a target category from parent split rows, or `"Full Receipt Refund"` when refunding 100% remaining. | **CLOSED — OWNER APPROVED (`2026-12-10`)** |
| `OD-P5-03` | **Option A:** Refund destination allows any active same-currency account (defaulting to parent account); refund supports soft-delete + undo while parent expense stays locked until active child refunds are deleted. | **CLOSED — OWNER APPROVED (`2026-12-10`)** |
| `OD-P5-04` | **Option A:** `All` tab includes `REFUND` and `ADJUSTMENT`; `Expense` tab includes `EXPENSE` and `REFUND` offset rows so visible rows reconcile with Expense KPI totals. | **CLOSED — OWNER APPROVED (`2026-12-10`)** |

---

## 8. Ratified `PHASE-06` Implementation Decisions (`OD-P6-01` – `OD-P6-05`, `APPROVED 2026-12-10`)

Checked against `OD-001`–`OD-016` and `OD-P5-01`–`OD-P5-04` with **zero conflicts**:

| Decision | Approved Value & Rationale | Status |
|---|---|---|
| `OD-P6-01` | **Budget Currency:** Budgets use current `reportingCurrencyCode` dynamically (`OD-011`/`OD-013`), converting eligible ledger amounts via immutable tx-date snapshots (`OD-016`); native subtotals remain available; unavailable FX displays an explicit unavailable state (never `1:1`; zero `MIG-003` needed). | **CLOSED — OWNER APPROVED (`2026-12-10`)** |
| `OD-P6-02` | **Debt Currency:** Debt currency inherits original `account_id` currency; repayment accounts must be active and same-currency; over-repayment is blocked; debt/repayment history preserved cleanly separate from Income/Expense (`BR-FIN-004`–`008`, `BR-FIN-015`). | **CLOSED — OWNER APPROVED (`2026-12-10`)** |
| `OD-P6-03` | **Scheduled Transaction Time & Catch-Up:** Auto-post runs at `09:00` local time preserving occurrence date & original account currency; missing FX never fabricates `1:1`; unique `(scheduled_transaction_id, occurrence_date)` blocks duplicates; enforces `OD-015` (`<= 12` auto-post, `> 12` confirmation). | **CLOSED — OWNER APPROVED (`2026-12-10`)** |
| `OD-P6-04` | **Subscription Behavior:** Normalize active costs into reporting currency via `BigInt`/`roundHalfUpBigInt`; preserve native currency + unavailable state (`OD-016`); pausing pauses linked schedule; cancelling confirms whether linked schedule stops; prevents duplicate payment tx. | **CLOSED — OWNER APPROVED (`2026-12-10`)** |
| `OD-P6-05` | **Notifications (`OD-008`):** Use `expo-notifications` SDK 55 local-only (zero FCM/push tokens); handle Android notification permission denial gracefully while keeping in-app inbox operational; reschedule/cancel local reminders whenever source records mutate. | **CLOSED — OWNER APPROVED (`2026-12-10`)** |

---

## 9. Ratified `PHASE-07` Implementation Decisions (`OD-P7-01` – `OD-P7-04` & `Rule 15`, `APPROVED 2026-12-11`)

Checked against `OD-001`–`OD-016`, `OD-P5-01`–`OD-P5-04`, and `OD-P6-01`–`OD-P6-05` with **zero conflicts**:

| Decision | Approved Value & Rationale | Status |
|---|---|---|
| `OD-P7-01` | **Option A — Savings Goals Currency & Account Coupling:** Keep existing `v2` schema (no `MIG-003`); derive currency from `linked_account_id` or active `reportingCurrencyCode` when unlinked; track `goal_contributions` as earmarked non-expense savings (`BR-FIN-017`, never Expense/Income, zero double-counting in account balances or Net Worth). | **CLOSED — OWNER APPROVED (`2026-12-11`)** |
| `OD-P7-02` | **Option A — Receipt Attachment Picker:** Install Expo SDK 55 compatible `expo-image-picker` and `expo-document-picker`, configure Android permissions via Expo config plugins, and support camera capture, gallery selection, and PDF/document import stored strictly in app-private storage (`15 MiB` cap, SHA-256 verified). | **CLOSED — OWNER APPROVED (`2026-12-11`)** |
| `OD-P7-03` | **Option A — Analytics & Net Worth Multi-Currency Rules:** Enforce `OD-016` strictly (never silent `1:1`, unavailable consolidated headline + native per-currency subtotals when FX is missing); immutable tx-date FX snapshots for historical analytics; current valuation FX for Net Worth (`BR-FIN-018`: Bank + Wallet + Open Lending − CC Due − Open Borrowing; savings goals excluded from asset additions); exact `BigInt` minor-unit math. | **CLOSED — OWNER APPROVED (`2026-12-11`)** |
| `OD-P7-04` | **Recommended Privacy-First Policy — Report Export Privacy:** Export actual values when Hide Balances is off; default to masked monetary values when Hide Balances is on with explicit confirmation-gated option to export unmasked values; enforce CSV/XLSX formula-injection protection and zero logging of exported figures. | **CLOSED — OWNER APPROVED (`2026-12-11`)** |
| `Rule 15` | **Include Inline OS Notification Resynchronization:** Implement lightweight immediate OS-trigger resynchronization (`rescheduleOsTriggersOnly`) after relevant in-app mutations (`ScheduledUseCases`, `DebtUseCases`, `SubscriptionUseCases`, `AccountUseCases`) without duplicating historical Inbox notifications. | **CLOSED — OWNER APPROVED (`2026-12-11`)** |
