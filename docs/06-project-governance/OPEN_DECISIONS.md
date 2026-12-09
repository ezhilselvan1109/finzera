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

## 2. Summary Classification Table (`OD-001` – `OD-015`)

| ID | Topic | Classification | Current Status | Owner Approval |
|---|---|---|---|---|
| `OD-001` | Source B Specification Documents Reconciliation | **BLOCKS STEP 02** | **OPEN** (`SRC-B1..B5` unavailable on disk) | **PENDING OWNER** |
| `OD-002` | 5-Tab Navigation (`More` vs `Settings` tab) | **BLOCKS STEP 02** | **PROVISIONAL BASELINE** (Master Prompt vs mockups) | **PENDING OWNER** |
| `OD-003` | Dark Theme Primary Accent (`Purple` vs RUVILO `Blue`) | **BLOCKS STEP 02** | **PROPOSED** | **PENDING OWNER** |
| `OD-004` | Canonical Brand Identity & Pin-`F` Logo | **BLOCKS STEP 02** | **PROPOSED** | **PENDING OWNER** |
| `OD-005` | Platform Scope (Android-Only vs Android+iOS v1) | **BLOCKS STEP 02** | **PENDING APPROVAL** | **PENDING OWNER** |
| `OD-010` | Local-First Purity vs Screen 19 `Log Out` & `Data Sync` | **BLOCKS STEP 02** | **PROPOSED** | **PENDING OWNER** |
| `OD-011` | Single-Currency vs Multi-Currency FX Scope | **BLOCKS STEP 02** | **PROPOSED** | **PENDING OWNER** |
| `OD-012` | Home "Total Balance" Card Formula | **BLOCKS STEP 02** | **PROPOSED** | **PENDING OWNER** |
| `OD-006` | SQLite Access (Typed Repositories vs Drizzle ORM) | **BLOCKS STEP 03** | **PROPOSED** | **PENDING OWNER** |
| `OD-007` | Form State (Controlled State vs React Hook Form) | **BLOCKS STEP 03** | **PROPOSED** | **PENDING OWNER** |
| `OD-008` | Local Notifications Package & Auto-Backup Timing Copy | **BLOCKS STEP 03** | **PROPOSED** | **PENDING OWNER** |
| `OD-009` | Forgot-PIN Recovery & App Reset Policy | **BLOCKS STEP 03** | **PROPOSED** | **PENDING OWNER** |
| `OD-014` | Charting (`react-native-svg`) & XLSX Libraries | **BLOCKS STEP 03** | **PROPOSED** | **PENDING OWNER** |
| `OD-013` | Budget Rollover Behavior | **IMPLEMENTATION-TIME DECISION** | **PROPOSED** | **PENDING OWNER** |
| `OD-015` | Scheduled Auto-Post Catch-Up Cap | **IMPLEMENTATION-TIME DECISION** | **PROPOSED** | **PENDING OWNER** |

---

## 3. Detailed Decision Records (`OD-001` – `OD-015`)

### `OD-001` — Source B Document Reconciliation (`BLOCKS STEP 02`)
- **Current Status:** `OPEN` — `Expense App Specification.txt`, `Personal Finance UI UX List.txt`, `Personal Finance Features List.txt`, `Personal Finance UI UX Design Specification.txt`, and Revised Application Structure were not found in `D:\learning\finzera` or user directories.
- **Alternatives:** (A) Owner supplies the `.txt` files for full delta reconciliation; (B) Owner explicitly waives Source B and approves the current Master Prompt + Reference Images + RUVILO baseline.
- **Impacts:** *Product:* Possible missing granular edge cases or custom fields. *UI/UX:* Possible missing screen sub-states. *Technical:* Low once schema is locked.
- **Recommended Option:** Option A (supply files before Step 02), else explicit written waiver (Option B).
- **Blocks Step 02:** Yes (`BLOCKS STEP 02`). **Blocks Step 03:** Yes. **Owner Approval:** Pending.

### `OD-002` — 5-Tab Navigation (`More` vs `Settings` Tab) (`BLOCKS STEP 02`)
- **Current Status:** `PROVISIONAL BASELINE` (Master Prompt specifies `Home | Transactions | Calendar | Analysis | More`, whereas `SRC-IMG-02..19` show `Settings` as 5th tab and `SRC-IMG-15/19` label 4th tab `Reports`).
- **Alternatives:** (A) `Home | Transactions | Calendar | Analysis | More` (Settings inside More); (B) `Home | Transactions | Calendar | Analysis | Settings` (requiring entry points for Budgets/Debts/etc. on Home/Settings).
- **Impacts:** *Product:* High (top-level IA). *UI/UX:* Directly dictates tab bar icons/labels in Step 02. *Technical:* Low (single `BottomTabBar` config).
- **Recommended Option:** Option A (`Home | Transactions | Calendar | Analysis | More`) per Master Prompt Source Priority #1.
- **Blocks Step 02:** Yes. **Blocks Step 03:** Yes. **Owner Approval:** Pending formal confirmation.

### `OD-003` — Dark Theme Primary Accent (`Purple` vs RUVILO `Blue`) (`BLOCKS STEP 02`)
- **Current Status:** `PROPOSED` (`SRC-IMG-02..19` show purple dark accents; RUVILO `DarkLedgerTokens` uses `#3B82F6` blue).
- **Alternatives:** (A) Update Dark Theme primary accent to Violet/Purple (`#7C3AED`/`#6D28D9`); (B) Keep RUVILO's `#3B82F6` blue dark accent.
- **Impacts:** *Product:* Brand consistency. *UI/UX:* Defines Step 02 Dark Design System tokens. *Technical:* Trivial token edit in `tokens.ts`.
- **Recommended Option:** Option A (Purple accent across both Light and Dark themes to match Finzera UI mockups).
- **Blocks Step 02:** Yes. **Blocks Step 03:** No. **Owner Approval:** Pending.

### `OD-004` — Canonical Finzera Brand Identity & Logo (`BLOCKS STEP 02`)
- **Current Status:** `PROPOSED` (`application logo/` has 3 black pin-`F` `Finzera` PNGs; `SRC-IMG-01` shows a generic purple wallet icon & `Personal Finance Manager`).
- **Alternatives:** (A) Use `application logo/` black pin-`F` mark & `Finzera` name; (B) Commission purple-tinted pin-`F` variant.
- **Impacts:** *Product:* Brand identity. *UI/UX:* Splash, Onboarding, About, PDF export header. *Technical:* Asset replacement only.
- **Recommended Option:** Option A (canonical `Finzera` pin-`F` assets in `application logo/`).
- **Blocks Step 02:** Yes. **Blocks Step 03:** No. **Owner Approval:** Pending.

### `OD-005` — Target OS Scope: Android-Only vs Android + iOS v1 (`BLOCKS STEP 02`)
- **Current Status:** `PENDING APPROVAL` (RUVILO `app.json` is `platforms: ["android"]` with Android-only Kotlin plugins; Master Prompt mentions Android & iOS testing).
- **Alternatives:** (A) **Android-first v1** (matching RUVILO), iOS in v2; (B) **Full Android + iOS parity in v1**.
- **Impacts:** *Product:* Release timeline. *UI/UX:* iOS SafeArea/Face ID/Share Sheet/Date-picker conventions in Step 02. *Technical:* High (iOS requires Drive PKCE OAuth, iOS SQLCipher verification, and iOS screen-privacy overlay).
- **Recommended Option:** Option A (Android-first v1) unless Mac/iOS test hardware is available for Step 03–05.
- **Blocks Step 02:** Yes. **Blocks Step 03:** Yes. **Owner Approval:** Pending.

### `OD-006` — SQLite Access Pattern: Typed Repositories vs Drizzle ORM (`BLOCKS STEP 03`)
- **Current Status:** `PROPOSED` (Original spec mentions Drizzle or typed repositories; RUVILO uses typed repositories + `TransactionManager`).
- **Alternatives:** (A) RUVILO Typed Repositories + serialized `TransactionManager`; (B) Drizzle ORM over `expo-sqlite`.
- **Impacts:** *Product:* None. *UI/UX:* None. *Technical:* High — RUVILO verified `withExclusiveTransactionAsync()` breaks SQLCipher; typed repositories guarantee single-keyed connection safety.
- **Recommended Option:** Option A (Typed Repositories + `TransactionManager`).
- **Blocks Step 02:** No. **Blocks Step 03:** Yes. **Owner Approval:** Pending.

### `OD-007` — Form Management: Controlled React State + Zod vs React Hook Form (`BLOCKS STEP 03`)
- **Current Status:** `PROPOSED` (Original spec mentions React Hook Form + Zod; RUVILO uses controlled state + `Zod ^4.6.7`).
- **Alternatives:** (A) Add `react-hook-form` + `@hookform/resolvers` with `Zod`; (B) Reuse RUVILO's controlled state + `CurrencyInput` + `Zod`.
- **Impacts:** *Product:* None. *UI/UX:* None. *Technical:* Medium (form boilerplate & dynamic split-row array handling).
- **Recommended Option:** Option A (`react-hook-form`) for complex multi-split/schedule forms OR Option B uniformly; confirm single standard before Step 03.
- **Blocks Step 02:** No. **Blocks Step 03:** Yes. **Owner Approval:** Pending.

### `OD-008` — Local Notifications Library & Auto-Backup Timing Copy (`BLOCKS STEP 03`)
- **Current Status:** `PROPOSED` (RUVILO lacks `expo-notifications`; `SRC-IMG-17` shows exact `02:00 AM` backup time while Android WorkManager is best-effort).
- **Alternatives:** (A) Integrate `expo-notifications` + frame backup time as "Preferred Window (best-effort)"; (B) In-app alerts only without OS notifications.
- **Impacts:** *Product:* Reminder reliability. *UI/UX:* Minor copy label in `SCR-038` & permission prompt in `SCR-036`. *Technical:* SDK 55 plugin verification.
- **Recommended Option:** Option A (`expo-notifications` + honest "Preferred Window" copy).
- **Blocks Step 02:** No (minor copy note only). **Blocks Step 03:** Yes. **Owner Approval:** Pending.

### `OD-009` — Forgot-PIN Recovery & Local Reset Policy (`BLOCKS STEP 03`)
- **Current Status:** `PROPOSED` (No cloud password-reset server exists in local-first architecture).
- **Alternatives:** (A) Biometric fallback (if enabled) or "Reset App & Restore from Encrypted `.fzbak` Backup"; (B) Device-credential fallback via `expo-local-authentication` (`disableDeviceFallback: false`).
- **Impacts:** *Product:* Prevents permanent lockout ambiguity. *UI/UX:* Forgot-PIN help modal copy on `SCR-006`. *Technical:* Lockout & wipe handler.
- **Recommended Option:** Option A (with clear onboarding warning when setting PIN).
- **Blocks Step 02:** No (copy only). **Blocks Step 03:** Yes. **Owner Approval:** Pending.

### `OD-010` — Local-First Behavior vs Screen 19 `Log Out` & `Data Sync` (`BLOCKS STEP 02`)
- **Current Status:** `PROPOSED` (`SRC-IMG-20` shows `rahul.mehta@gmail.com`, `Data Sync`, `Log Out`; Master Prompt & `SRC-IMG-16` specify no backend).
- **Alternatives:** (A) Remove `Log Out` and cloud `Data Sync`; keep local profile name + Google Drive backup disconnect inside `SCR-038`; (B) Keep cloud auth (violates offline-first scope).
- **Impacts:** *Product:* Preserves privacy positioning. *UI/UX:* Changes `SCR-041` Settings layout in Step 02. *Technical:* Eliminates unnecessary auth backend.
- **Recommended Option:** Option A.
- **Blocks Step 02:** Yes. **Blocks Step 03:** Yes. **Owner Approval:** Pending.

### `OD-011` — Single-Currency vs Multi-Currency FX Scope (`BLOCKS STEP 02`)
- **Current Status:** `PROPOSED` (`SRC-IMG-01` has currency selector; Master Prompt mentions historical currency handling).
- **Alternatives:** (A) Single primary currency across accounts in v1 (snapshotting `currency_code` on historical transactions); (B) Per-account foreign currencies with manual/FX conversion rates.
- **Impacts:** *Product:* Complexity of totals & Net Worth. *UI/UX:* Account creation & transaction display badges in Step 02. *Technical:* High schema/query impact.
- **Recommended Option:** Option A for v1.
- **Blocks Step 02:** Yes. **Blocks Step 03:** Yes. **Owner Approval:** Pending.

### `OD-012` — Home "Total Balance" Card Formula (`BLOCKS STEP 02`)
- **Current Status:** `PROPOSED` (`SRC-IMG-02` & `SRC-IMG-12` show `Total Balance` header alongside Bank, Wallet, and Credit Card).
- **Alternatives:** (A) **Net Cash/Card Balance** = `(Bank + Wallet) - Credit Card Outstanding`; (B) **Liquid Balance** = `Bank + Wallet` only (card shown separately).
- **Impacts:** *Product:* Core KPI semantics. *UI/UX:* Hero card subtitle & breakdown label on `SCR-007` and `SCR-015` in Step 02. *Technical:* One SQL aggregation formula.
- **Recommended Option:** Option A (`Bank + Wallet - CC Outstanding` with subtitle showing Liquid vs Card Due).
- **Blocks Step 02:** Yes. **Blocks Step 03:** Yes. **Owner Approval:** Pending.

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
- **Recommended Option:** Option A (`react-native-svg` already in RUVILO, zero new native deps).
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
