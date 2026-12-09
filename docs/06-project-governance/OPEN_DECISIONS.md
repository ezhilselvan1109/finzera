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
| `OD-006` | SQLite Access (Typed Repositories vs Drizzle ORM) | **BLOCKS STEP 03** | **PROPOSED** | **PENDING OWNER** |
| `OD-007` | Form State (Controlled State vs React Hook Form) | **BLOCKS STEP 03** | **PROPOSED** | **PENDING OWNER** |
| `OD-008` | Local Notifications Package & Auto-Backup Timing Copy | **BLOCKS STEP 03** | **PROPOSED** | **PENDING OWNER** |
| `OD-009` | Forgot-PIN Recovery & App Reset Policy | **BLOCKS STEP 03** | **PROPOSED** | **PENDING OWNER** |
| `OD-014` | Charting (`react-native-svg`) & XLSX Libraries | **BLOCKS STEP 03** | **PROPOSED** | **PENDING OWNER** |
| `OD-013` | Budget Rollover Behavior | **IMPLEMENTATION-TIME DECISION** | **PROPOSED** | **PENDING OWNER** |
| `OD-015` | Scheduled Auto-Post Catch-Up Cap | **IMPLEMENTATION-TIME DECISION** | **PROPOSED** | **PENDING OWNER** |
| `OD-016` | FX Rate & Cross-Currency Transaction Policy | **BLOCKS STEP 03** | **OPEN** (multi-currency v1 approved; implementation policy pending) | **PENDING OWNER** |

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

### `OD-006` — SQLite Access Pattern: Typed Repositories vs Drizzle ORM (`BLOCKS STEP 03`)
- **Current Status:** `PROPOSED` (Original spec mentions Drizzle or typed repositories; RUVILO uses typed repositories + `TransactionManager`).
- **Alternatives:** (A) RUVILO Typed Repositories + serialized `TransactionManager`; (B) Drizzle ORM over `expo-sqlite`.
- **Impacts:** *Product:* None. *UI/UX:* None. *Technical:* High — RUVILO verified `withExclusiveTransactionAsync()` breaks SQLCipher; typed repositories guarantee single-keyed connection safety.
- **Recommended Option:** Option A (Typed Repositories + `TransactionManager`). See full 8-dimension analysis & Owner Brief in [TECHNICAL_DECISION_REGISTER.md](./TECHNICAL_DECISION_REGISTER.md#od-006--sqlite-access-pattern-typed-repositories-vs-drizzle-orm-blocks-step-03).
- **Blocks Step 02:** No. **Blocks Step 03:** Yes. **Owner Approval:** Pending.

### `OD-007` — Form Management: Controlled React State + Zod vs React Hook Form (`BLOCKS STEP 03`)
- **Current Status:** `PROPOSED` (Original spec mentions React Hook Form + Zod; RUVILO uses controlled state + `Zod ^4.6.7`).
- **Alternatives:** (A) Add `react-hook-form` + `@hookform/resolvers` with `Zod`; (B) Reuse RUVILO's controlled state + `CurrencyInput` + `Zod`.
- **Impacts:** *Product:* None. *UI/UX:* None. *Technical:* Medium (form boilerplate & dynamic split-row array handling).
- **Recommended Option:** Option A (`Controlled State + Zod 4`, matching RUVILO; see 8-dimension comparison vs `react-hook-form` in [TECHNICAL_DECISION_REGISTER.md](./TECHNICAL_DECISION_REGISTER.md#od-007--form-state-controlled-react-state--zod-vs-react-hook-form-blocks-step-03)).
- **Blocks Step 02:** No. **Blocks Step 03:** Yes. **Owner Approval:** Pending.

### `OD-008` — Local Notifications Library & Auto-Backup Timing Copy (`BLOCKS STEP 03`)
- **Current Status:** `PROPOSED` (RUVILO lacks `expo-notifications`; `SRC-IMG-17` shows exact `02:00 AM` backup time while Android WorkManager is best-effort).
- **Alternatives:** (A) Integrate `expo-notifications` + frame backup time as "Preferred Window (best-effort)"; (B) In-app alerts only without OS notifications.
- **Impacts:** *Product:* Reminder reliability. *UI/UX:* Minor copy label in `SCR-038` & permission prompt in `SCR-036`. *Technical:* SDK 55 plugin verification.
- **Recommended Option:** Option A (`expo-notifications` + honest "Preferred Window" copy). See [TECHNICAL_DECISION_REGISTER.md](./TECHNICAL_DECISION_REGISTER.md#od-008--local-notifications-package--auto-backup-workmanager-timing-copy-blocks-step-03).
- **Blocks Step 02:** No (minor copy note only). **Blocks Step 03:** Yes. **Owner Approval:** Pending.

### `OD-009` — Forgot-PIN Recovery & Local Reset Policy (`BLOCKS STEP 03`)
- **Current Status:** `PROPOSED` (No cloud password-reset server exists in local-first architecture).
- **Alternatives:** (A) Biometric fallback (if enabled) or "Reset App & Restore from Encrypted `.fzbak` Backup"; (B) Device-credential fallback via `expo-local-authentication` (`disableDeviceFallback: false`).
- **Impacts:** *Product:* Prevents permanent lockout ambiguity. *UI/UX:* Forgot-PIN help modal copy on `SCR-006`. *Technical:* Lockout & wipe handler.
- **Recommended Option:** Option A (Biometric fallback if enabled + Reset & Restore from `.fzbak` with clear onboarding warning on PIN set). See [TECHNICAL_DECISION_REGISTER.md](./TECHNICAL_DECISION_REGISTER.md#od-009--forgot-pin-recovery--local-reset-policy-blocks-step-03).
- **Blocks Step 02:** No (copy only). **Blocks Step 03:** Yes. **Owner Approval:** Pending.

### `OD-010` — Local-First Behavior vs Screen 19 `Log Out` & `Data Sync` (`CLOSED — OWNER APPROVED`)
- **Owner Decision:** Option A — local profile + Google Drive backup connection; remove `Log Out` and live cloud `Data Sync` controls.
- **Resolution:** No mandatory user account or backend session. Google Drive authorization is scoped to backup/restore only and is managed from Backup & Restore. Disconnecting Drive does not log the user out of Finzera or delete local financial data.
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** No.

### `OD-011` — Currency Scope (`CLOSED — MULTI-CURRENCY V1 APPROVED`)
- **Owner Decision:** Multi-currency support is included in v1.
- **Resolution:** Accounts and transactions retain their own ISO-4217 currency codes and integer minor-unit amounts. The app also has a user-selected reporting/display currency for consolidated summaries. Historical amounts must never be reinterpreted when the display currency changes.
- **Source reconciliation:** Source B1 §12.3 calls for preserving original transaction currency and amount and describes multi-currency as future scope; Source B3 §11.4 explicitly lists multiple-currency support. The owner decision advances multi-currency into v1.
- **Remaining technical detail:** FX rate source, rate timestamp, manual override, cross-currency transfer settlement, fees, and rounding are tracked separately as `OD-016` and do not block Step 02 if UI specs expose these as explicit states/fields without selecting a provider.
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** Yes for implementation rules.

### `OD-012` — Home Balance Card Formula (`CLOSED — OWNER APPROVED`)
- **Owner Decision:** Net Cash/Card Balance.
- **Formula:** In the selected reporting currency, `Σ(converted Bank balances) + Σ(converted Wallet balances) − Σ(converted Credit Card outstanding)`.
- **Display requirements:** Show the reporting currency; provide a breakdown of liquid bank/wallet balance and credit-card outstanding; expose per-currency account balances where conversion is unavailable or not yet calculated.
- **FX dependency:** Conversion method and rate timestamp are governed by `OD-016`; do not sum amounts of different currencies without conversion.
- **Owner Approval:** Approved 2026-12-09. **Blocks Step 02:** No. **Blocks Step 03:** Yes for final aggregation implementation.

### `OD-013` — Budget Rollover Behavior (`IMPLEMENTATION-TIME DECISION`)
- **Current Status:** `PROPOSED`.
- **Alternatives:** (A) Non-rollover (strict per-period reset) in v1; (B) Optional carry-over of unused surplus/deficit.
- **Impacts:** *Product:* Simplicity vs advanced budgeting. *UI/UX:* Optional toggle in `SCR-020`. *Technical:* Period boundary SQL complexity.
- **Recommended Option:** Option A (non-rollover in v1).
- **Blocks Step 02:** No. **Blocks Step 03:** No. **Owner Approval:** Pending.

### `OD-014` — Charting & XLSX Libraries (`BLOCKS STEP 03`)
- **Current Status:** `PROPOSED` (RUVILO lacks Donut/Line SVG charts and XLSX parser/writer).
- **Alternatives:** (A) Custom `react-native-svg` charts + Hermes-safe XLSX package (e.g., `xlsx` / `exceljs` evaluated in Step 03); (B) Third-party chart kit (`victory-native` / Skia).
- **Impacts:** *Product:* Chart fidelity & Excel portability. *UI/UX:* None for Step 02 wireframes. *Technical:* Bundle size & RN 0.83 New Architecture compatibility.
- **Recommended Option:** Option A (`react-native-svg` already in RUVILO + `fflate`-backed Hermes-safe `.xlsx` adapter). See [TECHNICAL_DECISION_REGISTER.md](./TECHNICAL_DECISION_REGISTER.md#od-014--charting-react-native-svg--hermes-safe-xlsx-library-blocks-step-03).
- **Blocks Step 02:** No. **Blocks Step 03:** Yes. **Owner Approval:** Pending.

### `OD-015` — Scheduled Auto-Post Catch-Up Behavior (`IMPLEMENTATION-TIME DECISION`)
- **Current Status:** `PROPOSED`.
- **Alternatives:** (A) Auto-post up to 12 overdue occurrences silently, prompt batch confirmation if >12; (B) Always confirm overdue occurrences >3.
- **Impacts:** *Product:* Prevents surprise balance jumps after long inactivity. *UI/UX:* Optional confirmation modal. *Technical:* Low.
- **Recommended Option:** Option A (or prompt >3 overdue).
- **Blocks Step 02:** No. **Blocks Step 03:** No. **Owner Approval:** Pending.

---

## 4. Decision History & Change Log

- **2026-12-09 (Initial Step 01):** Created `OD-001`–`OD-015`.
- **2026-12-09 (Final Audit Correction):** Removed premature `CONFIRMED` label on `OD-002` (reclassified to `PROVISIONAL BASELINE — PENDING OWNER`), added full impact/alternative fields and Step 02/03 blocking classifications to all 15 decisions.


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

Approval source: explicit owner response in the Finzera project conversation, 2026-12-09. These are owner-approved product decisions, not recommendations.

## 6. New Decision — OD-016: FX Rate and Cross-Currency Transaction Policy

- **Classification:** BLOCKS STEP 03; does not block Step 02.
- **Current Status:** OPEN — implementation policy required.
- **Context:** Multi-currency v1 is approved under OD-011. Consolidated balances, cross-currency transfers, refunds, debt movements, and reports require deterministic FX handling.
- **Options to evaluate in Step 03:** user-entered rate; cached/manual rate table; online rate provider with offline fallback; or a hybrid. No provider is selected by this record.
- **UI/UX requirement for Step 02:** specify account currency selection, reporting currency selection, transaction currency display, converted amount preview, exchange-rate detail/override state, rate timestamp/source display, and unavailable-rate/error states. Do not hard-code a provider or imply live rates.
- **Required implementation decision:** rate source and effective date, rate precision, conversion direction, cross-currency transfer source/destination amounts, fees, refund-rate policy, reporting-date valuation, and rounding/remainder treatment.
- **Owner Approval:** Pending. **Blocks Step 02:** No. **Blocks Step 03:** Yes. *(Full 10-point FX policy options, rounding/transfer mechanics & Owner Decision Brief documented in [TECHNICAL_DECISION_REGISTER.md](./TECHNICAL_DECISION_REGISTER.md#od-016--fx-rate--cross-currency-transaction-policy-blocks-step-03--critical-path).)*
