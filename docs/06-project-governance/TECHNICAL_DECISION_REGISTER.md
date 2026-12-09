# Technical Decision Register — Finzera (`OD-006`..`OD-016`)

> **Document ID:** `DOC-GOV-007`  
> **Step:** Step 03 — Feature-Wise Implementation Planning (Phase 2: Open Decision Analysis)  
> **Governance Rule:** No decision may be treated as `APPROVED` without explicit product-owner sign-off. Features and phases dependent on `BLOCKS STEP 03` decisions remain marked `OWNER_APPROVAL_REQUIRED` / `BLOCKED`.  
> **Related Register:** [OPEN_DECISIONS.md](./OPEN_DECISIONS.md) · [foundation-analysis.md](../04-technical-architecture/foundation-analysis.md)  
> **Last Updated:** 2026-12-09  

---

## 1. Decision Summary & Blocking Classification

Eight decisions remain `PENDING OWNER` at the start of Step 03 (`6` classified `BLOCKS STEP 03`, `2` classified `IMPLEMENTATION-TIME DECISION`). Eight prior decisions (`OD-001`–`OD-005`, `OD-010`–`OD-012`) are **CLOSED — OWNER APPROVED** and locked.

| ID | Subject | Classification | Current Status | Recommended Option | Unlocks Upon Approval |
|---|---|---|---|---|---|
| `OD-016` | FX Rate & Cross-Currency Transaction Policy | **BLOCKS STEP 03** | **OPEN — PENDING OWNER** | Hybrid Local FX Snapshot Store (Manual Entry + Optional User-Triggered Refresh with Offline Cache) | `FEAT-05-05`, `MIG-002`, `FR-CUR-001`, `BR-FIN-019`, multi-currency Home/Ledger/Transfer/Analysis/Net Worth |
| `OD-006` | SQLite Access: Typed Repositories vs Drizzle ORM | **BLOCKS STEP 03** | **PROPOSED — PENDING OWNER** | **Option A:** Hand-written Typed Repositories + serialized `TransactionManager` | `FEAT-01-01` & all 21 DB modules (`PHASE-00`–`PHASE-08`) |
| `OD-007` | Form State: Controlled React State vs React Hook Form | **BLOCKS STEP 03** | **PROPOSED — PENDING OWNER** | **Option A (Scoped Hybrid)** or **Option B (Uniform Controlled)** — Recommend **Option B: Uniform Controlled State + Field Validators + Zod** *(matches RUVILO; see analysis)* | All form screens (`SCR-010`, `017`, `020`, `022`, `025`, `038`, `040`, sheets) |
| `OD-008` | Local Notifications (`expo-notifications`) & WorkManager Copy | **BLOCKS STEP 03** | **PROPOSED — PENDING OWNER** | **Option A:** `expo-notifications` SDK 55 + "Preferred Window (best-effort)" WorkManager copy | `FEAT-13-02`, `FEAT-04-01/02` OS reminders, `FEAT-14-01` |
| `OD-009` | Forgot-PIN Recovery & Local Reset Policy | **BLOCKS STEP 03** | **PROPOSED — PENDING OWNER** | **Option A:** Biometric Fallback (if enrolled) + Guided "Reset App & Restore from `.fzbak` Backup" | `FEAT-15-01`, `SCR-006` App Lock recovery |
| `OD-014` | Charting (`react-native-svg`) & Hermes-Safe XLSX Library | **BLOCKS STEP 03** | **PROPOSED — PENDING OWNER** | **Option A:** Custom `react-native-svg` Donut/Bar/Line + Hermes-safe SheetJS/minimal OOXML writer/reader evaluated before Wave 3 | `FEAT-11-01`, `FEAT-11-02`, `FEAT-14-03`, `FEAT-14-04` |
| `OD-013` | Budget Rollover Behavior | **IMPLEMENTATION-TIME DECISION** | **PROPOSED — PENDING OWNER** | **Option A:** Non-rollover strict per-period reset in v1 | Optional `SCR-020` carry-over toggle (`PHASE-06`) |
| `OD-015` | Scheduled Auto-Post Catch-Up Cap | **IMPLEMENTATION-TIME DECISION** | **PROPOSED — PENDING OWNER** | **Option A:** Auto-post up to 12 overdue occurrences, prompt confirmation if >12 | `FEAT-04-02` scheduler loop (`PHASE-06`) |

---

## 2. Detailed Blocking Decision Analyses

---

### `OD-016` — FX Rate & Cross-Currency Transaction Policy (`BLOCKS STEP 03` — **CRITICAL PATH**)

- **Current Status:** `OPEN — PENDING OWNER` (Multi-currency v1 approved under `OD-011` and Home Net Cash/Card Balance under `OD-012`, but FX mechanics are undefined).
- **Affected Scope:**
  - *Requirements:* `PR-026`, `FR-CUR-001`, `FR-HOM-001..002`, `FR-TRN-001..006`, `FR-ACC-001..002`, `FR-BUD-001`, `FR-DBT-002`, `FR-ANA-001`, `FR-NW-001`, `FR-SAV-001`, `AC-CUR-001`.
  - *Features:* `FEAT-05-05` (primary) and cross-currency touchpoints in `FEAT-02-01..02`, `FEAT-03-01..06`, `FEAT-06-01`, `FEAT-09-02..03`, `FEAT-11-01..02`, `FEAT-16-01`, `FEAT-17-01`.
  - *Screens:* `SCR-003`, `SCR-007`, `SCR-008`, `SCR-010`, `SCR-011`, `SCR-015`–`SCR-020`, `SCR-026`–`SCR-032`, `SCR-041`.
  - *Database & Business Rules:* Requires `MIG-002` beyond the 21 baseline tables; governs `BR-FIN-019` and `TC-CUR-001`, `TC-FIN-014`.

#### Required 10-Point FX Policy Checklist

| Policy Dimension | What Must Be Decided by Owner | Impact on Architecture & Accounting |
|---|---|---|
| 1. **Exchange-Rate Provider / Source** | Purely manual/local rate table vs optional user-triggered online public FX fetch (with manual fallback) | Determines whether `infra/fx/` needs a read-only HTTPS rate client (still optional & zero backend) or zero network calls outside Drive. |
| 2. **Rate Effective Date & Timestamp** | Spot-at-transaction-date vs latest cached user rate vs historical EOD date lookup | Controls `fx_rates` uniqueness `(base_currency, quote_currency, effective_date)` and UI "Rate as of ..." badge. |
| 3. **Rate Retrieval & Caching** | Stored in local SQLCipher table (`fx_rates`) with `fetched_at_utc` + `source` (`MANUAL` / `CACHED_PROVIDER`) | Guarantees offline reads never block or touch network during dashboard/transaction use. |
| 4. **Manual Rate Override** | Whether user can override or enter exact quoted bank rate on transaction/transfer creation | Essential when card/bank actual settlement rate differs from mid-market spot. |
| 5. **Historical Transaction Valuation** | Immutable rate snapshot persisted on `transactions` (`fx_rate_scaled`, `fx_scale`, `converted_reporting_minor`, `reporting_currency_code`) vs dynamic valuation by `tx_date` | Determines whether changing Reporting Currency in Settings later re-values history using historical date rates or only converts from stored pair rates. |
| 6. **Cross-Currency Transfers** | Store dual explicit minor-unit amounts (`amount_minor` in `from_account.currency` AND `to_amount_minor` in `to_account.currency`, plus derived/entered FX rate) | Exact settlement matching actual bank/card statement without rounding drift between accounts (`USD -> INR`). |
| 7. **Fees & Refunds** | Explicit transfer FX fee handling (deducted from source, categorized or transfer-metadata) + Refund FX rule (must use **original parent transaction's FX snapshot**, never today's rate) | Preserves `BR-FIN-013` and `BR-FIN-019 §6` exact reversal parity. |
| 8. **Rounding & Minor Units** | Fixed-point integer scaling (e.g., `rate_micros` / numerator-denominator `BigInt` + `roundHalfUpBigInt`) supporting 0-, 2-, and 3-decimal ISO-4217 currencies (`JPY`, `INR`, `BHD`) | Prevents IEEE-754 floating-point drift on FX conversion. |
| 9. **Missing-Rate Behavior** | Never fabricate `1:1` or stale silent fallbacks: show per-currency subtotals + `"FX rate unavailable — Enter manual rate"` state (`BR-FIN-019 §4`) | Prevents silent math corruption on consolidated KPIs (`SCR-007`, `SCR-030`, `SCR-032`). |
| 10. **Reporting-Currency Aggregation** | How `Net Cash/Card Balance` (`OD-012`), Period KPIs, Budgets (`SCR-018`), and Net Worth (`SCR-032`) convert foreign accounts/transactions when reporting currency changes | Controls SQL query shape and whether cross-currency budget tracking uses transaction-date snapshot vs current reporting-period rate. |

#### Alternatives Evaluated

| Option | Description | Pros | Cons |
|---|---|---|---|
| **Option A — Manual / User-Maintained Local FX Table (Zero FX Network)** | User defines/updates pair rates locally and enters exact settlement amounts/rates on cross-currency transfers & foreign expenses; cached locally per `(base, quote, date)`. | 100% offline deterministic (`PR-001`), zero external API breakage or API-key cost, zero privacy leakage of currency holdings, simplest testing. | Requires user to enter/update FX rates manually when using multiple currencies. |
| **Option B — Hybrid Local FX Table + Optional User-Triggered Cached Rate Sync** | Default local manual table + optional "Refresh FX Rates" action inside Settings/FX banner using a keyless/public reference feed (cached into SQLite, manual override always allowed). Core financial flows never make automatic network calls. | Convenient everyday UX for travelers/expats while remaining 100% offline during ledger reads/writes and still supporting exact bank/manual rates. | Introduces one optional external read-only HTTP dependency (needs fallback handling if endpoint changes or user is offline). |
| **Option C — Automatic Live Network FX Lookup on Every Transaction/Dashboard Open** | Live API calls during screen load/save. | Always up-to-date online. | **Violates local-first responsiveness & offline guarantees (`PR-001`, `NFR-OFF-001`)**; fails/blocks in airplane mode. **Rejected.** |

#### 8-Dimension Engineering Evaluation (`Option B` vs `Option A`)
- **Maintainability:** Option A simpler (zero HTTP client); Option B adds one small isolated read-only adapter (`FxRateProviderPort`).
- **Offline Behavior:** Both 100% functional offline (Option B only fetches on explicit tap).
- **Android Compatibility:** Both 100% Hermes/Android compatible.
- **Security & Privacy:** Option A leaks zero metadata; Option B only queries public currency pairs (no user amounts or account IDs sent).
- **Performance:** Both instant (`<5ms` local SQLite lookup).
- **Testing Complexity:** Option A trivial; Option B adds deterministic mock HTTP adapter tests.
- **Long-Term Support:** Option A has zero external API deprecation risk; Option B requires pluggable provider interface + manual fallback if provider sunsets.

- **Recommended Option:** **Option B (Hybrid: Local Persistent FX Snapshot Store + Manual Entry/Override + Optional On-Demand Cache Refresh)** — OR **Option A** if owner prefers zero network calls outside Google Drive Backup. In BOTH cases:
  - Fixed-point `BigInt` ratio (`rate_numerator / rate_denominator` or `10^-6` micro-rate) with `roundHalfUpBigInt`.
  - Cross-currency transfers record exact `from_amount_minor` + `to_amount_minor` (and optional separate fee).
  - Edits and refunds lock onto the original transaction's FX snapshot.
  - Missing rates always fail cleanly to per-currency breakdown + unavailable indicator (never `1:1`).
- **Migration Consequence:** Blocks schema `MIG-002` until approved; **all multi-currency implementation planning remains `BLOCKED` until owner signs off**.

> **OWNER DECISION BRIEF (`OD-016`):** Please confirm: (1) Should Finzera use **Option A (Pure manual/local FX rates)** or **Option B (Manual + optional on-demand refresh cached locally)**? (2) For cross-currency transfers, confirm storing exact `from_amount_minor` and `to_amount_minor` (with manual rate override)? (3) Confirm refunds/edits reverse using the original FX snapshot and reporting totals convert via fixed-point `BigInt` ratios while showing per-currency breakdown when any rate is missing?

---

### `OD-006` — SQLite Access Pattern: Typed Repositories vs Drizzle ORM (`BLOCKS STEP 03`)

- **Current Status:** `PROPOSED — PENDING OWNER` (Step 01 `TECHNICAL_ARCHITECTURE.md`, `foundation-analysis.md`).
- **Affected Scope:** `FEAT-01-01` and **ALL 21 modules** (`src/database/`, `src/features/*/repositories/*`, `MIG-001..003`).
- **Alternatives:**
  - **Option A — Hand-written Typed Repositories + Serialized `TransactionManager` (`BEGIN IMMEDIATE`)** *(verified in RUVILO `ExpoSQLiteClient.ts`, `TransactionManager.ts`, `MigrationRunner.ts`)*.
  - **Option B — Drizzle ORM (`drizzle-orm/expo-sqlite`)** *(mentioned as alternative in original prompt spec)*.

| Evaluation Criterion | Option A: Typed Repositories + `TransactionManager` | Option B: Drizzle ORM |
|---|---|---|
| **Maintainability** | Explicit SQL queries & row mappers; matches RUVILO patterns 1:1; zero ORM upgrade surprises across Expo SDK bumps. | Clean TypeScript schema builder, but dynamic multi-facet filter queries + recursive subcategory/balance CTEs often drop back to raw SQL anyway. |
| **Offline Behavior** | Zero overhead, deterministic. | Same local SQLite engine underneath. |
| **Android / SQLCipher Compatibility (`RN 0.83 / Expo SDK 55`)** | **`[VERIFIED FACT]` in RUVILO:** Guarantees `PRAGMA key`, `useNewConnection: true`, and single-connection serialized `BEGIN IMMEDIATE` queues without touching `withExclusiveTransactionAsync()` (which opens an un-keyed connection and **breaks SQLCipher**). | Drizzle's built-in `db.transaction()` and Expo driver wrappers risk calling `withExclusiveTransactionAsync()` or hiding connection lifecycle away from SQLCipher `PRAGMA key` verification. |
| **Security** | Direct enforcement of `FORBIDDEN_SECRET_PATTERNS`, parameterized SQL bindings, fail-closed `PRAGMA cipher_version`. | Harder to enforce centralized repository-level guardrails cleanly inside ORM queries. |
| **Performance** | Zero ORM hydration overhead on 10,000-row ledger/calendar/analysis queries (`NFR-PERF-002` `<=100ms`). | Slight JS object mapping & query-builder allocation overhead on large scans. |
| **Testing Complexity** | Reuses RUVILO's proven `nodeSqliteConnection.ts` adapter cleanly in Jest (`npm test` runs without Metro/Expo mocks). | Requires mocking/bridging Drizzle's Expo driver in Node Jest tests. |
| **Long-Term Support** | Standard SQLite SQL + strict TypeScript interfaces never go stale. | Coupled to `drizzle-orm` & `drizzle-kit` tracking `expo-sqlite` breaking releases. |

- **Recommended Option:** **Option A — Hand-written Typed Repositories + Serialized `TransactionManager`**.
- **Migration Consequence:** Adopting Drizzle later requires rewriting repository & migration layers; Option A reuses RUVILO's battle-tested database core immediately.

> **OWNER DECISION BRIEF (`OD-006`):** Approve **Option A (Hand-written Typed Repositories + Serialized `TransactionManager` matching RUVILO's SQLCipher-safe design)** instead of Drizzle ORM?

---

### `OD-007` — Form State: Controlled React State + Zod vs React Hook Form (`BLOCKS STEP 03`)

- **Current Status:** `PROPOSED — PENDING OWNER` (RUVILO uses controlled state + `Zod ^4.6.7`; original spec mentioned React Hook Form + Zod).
- **Affected Scope:** `FEAT-03-01..06`, `FEAT-04-01`, `FEAT-05-01..03`, `FEAT-06-01`, `FEAT-07-01`, `FEAT-08-01`, `FEAT-09-01..03`, `FEAT-16-01`, `FEAT-19-01` (`SCR-010`, `017`, `020`, `022`, `025`, `040`, sheets).
- **Alternatives:**
  - **Option A — Controlled React State + Reusable Field Hooks + Zod 4** *(reuses RUVILO's exact pattern & `zod ^4.6.7`)*.
  - **Option B — `react-hook-form` + `@hookform/resolvers/zod`**.

| Evaluation Criterion | Option A: Controlled State + Zod 4 | Option B: React Hook Form + Zod Resolver |
|---|---|---|
| **Maintainability** | Zero extra form-wrapper boilerplate around `AmountInput`, bottom-sheet pickers (`CategorySelectorSheet`, `AccountSelectorSheet`), and custom minor-unit formatting. | Adds `Controller` wrappers for every RN picker/bottom-sheet input; `@hookform/resolvers` adds version-lock coupling with `zod v4`. |
| **Offline & Android Compat** | 100% pure React 19 state; zero external dependency risk. | Must verify `@hookform/resolvers` compatibility with `zod ^4.6.7` & React `19.2`. |
| **Security & Financial Accuracy** | `AmountInput` holds raw string + deterministic integer `MoneyMinorUnits` directly without float coercion risk; `SplitExpenseEditor` validates exact `SUM(splits) === parent` synchronously. | Requires careful `Controller` value transforms so strings vs minor-unit integers never drift or emit `NaN`. |
| **Performance** | Minimal form field counts (`5–10` fields max per Finzera screen); React 19 renders instantaneously with zero perceivable lag. | Main advantage (uncontrolled DOM refs preventing re-renders) is largely negated on RN where inputs are controlled components anyway. |
| **Testing Complexity** | Pure Zod schemas tested in Node Jest; UI state hooks simple to test without FormProvider test wrappers. | Requires `FormProvider` / `act()` RHF wrapper utilities in tests. |

- **Recommended Option:** **Option A — Uniform Controlled React State + Reusable `useFormValidation` Hook + Zod 4** *(for consistency with RUVILO, React 19.2, Zod 4.6.7, and Finzera's integer `AmountInput` & bottom-sheet selectors)*.
- **Compatibility Consequence:** Eliminates `react-hook-form` dependency churn cleanly; all validation schemas remain 100% reusable either way.

> **OWNER DECISION BRIEF (`OD-007`):** Approve **Option A (Uniform Controlled React State + Zod 4, matching RUVILO)** or prefer adding `react-hook-form`?

---

### `OD-008` — Local Notifications Package & Auto-Backup WorkManager Timing Copy (`BLOCKS STEP 03`)

- **Current Status:** `PROPOSED — PENDING OWNER` (RUVILO lacks `expo-notifications`; `SRC-IMG-17` shows exact `02:00 AM` backup schedule while Android WorkManager is best-effort).
- **Affected Scope:** `FEAT-13-01`, `FEAT-13-02`, `FEAT-04-01`, `FEAT-04-02`, `FEAT-14-01`, `FEAT-19-01` (`SCR-036`, `SCR-038`).
- **Alternatives:**
  - **Option A — Integrate `expo-notifications` (`~55.x` SDK 55) + Honest "Preferred Window (Best-Effort)" WorkManager Copy**.
  - **Option B — In-App Notification Inbox Only (Zero OS Notifications)**.

| Evaluation Criterion | Option A: `expo-notifications` + Best-Effort Window Copy | Option B: In-App Inbox Only |
|---|---|---|
| **Product Value** | Delivers offline OS reminders (`FR-NOT-001`, `PR-019`) for due bills, credit card payment dates, debt due dates, and daily expense logging. | Misses proactive reminders when user doesn't open app; weakens `PR-019`. |
| **Offline Behavior** | 100% local scheduled notifications (Android `AlarmManager` / WorkManager); zero FCM/push server needed. | Offline-only, passive. |
| **Android Compatibility** | Must verify `expo-notifications` SDK 55 plugin + Android 13+ `POST_NOTIFICATIONS` permission flow (`SCR-036` already includes fallback if denied). | Zero Android permission needed. |
| **Security & Privacy** | Reminder copy uses generic non-sensitive text when `Hide Balances` / `App Lock` is active (never leaks transaction amounts on lockscreen). | Minimal risk. |
| **Performance / Testing** | Wrapped behind `NotificationSchedulerPort` so unit/integration tests run offline without native OS triggers. | Trivial. |

- **Recommended Option:** **Option A — `expo-notifications` (SDK 55 local-only plugin, no remote push token) + "Preferred Window (Best-Effort via Android WorkManager)" copy on `SCR-038`**.

> **OWNER DECISION BRIEF (`OD-008`):** Approve **Option A (`expo-notifications` local-only + Android WorkManager "Preferred Window" copy)**?

---

### `OD-009` — Forgot-PIN Recovery & Local Reset Policy (`BLOCKS STEP 03`)

- **Current Status:** `PROPOSED — PENDING OWNER` (Local-first app has no cloud email OTP or password reset server).
- **Affected Scope:** `FEAT-15-01`, `FEAT-15-02`, `FEAT-14-02`, `SCR-004`, `SCR-006`, `SCR-039`, `SCR-042`.
- **Alternatives:**
  - **Option A — Biometric Fallback (if enabled) + Guided "Erase Local Data & Restore from Encrypted `.fzbak` Backup"** *(PIN-cannot-be-reset warning during `SCR-004` onboarding)*.
  - **Option B — Android Device Credential Fallback (`disableDeviceFallback: false` in `expo-local-authentication`)**.

| Evaluation Criterion | Option A: Biometric + `.fzbak` Wipe & Restore | Option B: OS Device Credential Fallback |
|---|---|---|
| **Security** | Maximum security: device OS unlock PIN alone cannot unlock Finzera unless Biometrics were explicitly enabled by the user; true zero-trust local custody. | Slightly weaker isolation if someone knows the shared phone unlock PIN/pattern; simpler UX recovery for casual forgetfulness. |
| **Offline & Android Compat** | 100% deterministic; requires clear onboarding notice (`"Write down your backup passphrase — forgotten Finzera PIN cannot be emailed"`). | Supported natively on Android via `BiometricPrompt` (`DEVICE_CREDENTIAL`), though behavior varies on older vendor ROMs without screen lock. |
| **Data Recovery** | User resets local app storage -> lands on Onboarding -> restores from Google Drive or local `.fzbak` using backup passphrase. | Unlocks without wiping DB. |

- **Recommended Option:** **Option A (Biometric Fallback if opted-in + Erase-and-Restore `.fzbak` flow, with explicit non-recoverable PIN notice on `SCR-004`/`SCR-006`)**.

> **OWNER DECISION BRIEF (`OD-009`):** Approve **Option A (Biometric fallback if enabled + Reset & Restore from `.fzbak` backup)** or prefer **Option B (allow Android device screen-lock credential as Forgot-PIN fallback)**?

---

### `OD-014` — Charting (`react-native-svg`) & Hermes-Safe XLSX Library (`BLOCKS STEP 03`)

- **Current Status:** `PROPOSED — PENDING OWNER` (RUVILO already uses `react-native-svg: 15.15.3` for custom `ReportChartCard`, but lacks Donut/Line charts and XLSX export/import).
- **Affected Scope:** `FEAT-11-01`, `FEAT-11-02`, `FEAT-14-03`, `FEAT-14-04` (`SCR-030`, `SCR-031`, `SCR-040`).
- **Alternatives:**
  - **Charts:** (A1) Custom `react-native-svg` Donut, Grouped Bar & Trend Line components vs (A2) Third-party chart library (`victory-native` / `@shopify/react-native-skia`).
  - **XLSX:** (B1) Lightweight Hermes-safe XLSX builder/parser built over `fflate` (minimal OOXML worksheet XML inside `.zip` via `fflate`, already in RUVILO!) or SheetJS `xlsx` (`0.20.x` CDN tarball) vs (B2) `exceljs`.

| Evaluation Criterion | Option A (Recommended): Custom `react-native-svg` + `fflate`-based/minimal XLSX (or pinned Hermes-verified `xlsx`) | Option B: `victory-native`/Skia + `exceljs` |
|---|---|---|
| **Android / Hermes / RN 0.83 Compat** | `react-native-svg` `15.15.3` is **already verified in RUVILO** (`New Architecture` ready); zero extra Skia native `.so` bloat (`~8–12 MB` saved on APK!). Custom `fflate` OOXML writer/reader has **zero Node `stream`/`buffer` polyfill issues on Hermes**. | `react-native-skia` adds large C++ native binary size & prebuild coupling; `exceljs` depends on Node `fs`/`stream`/`Buffer` polyfills that frequently fail under Hermes. |
| **Offline & Performance** | Instant `<250ms` SVG render; lightweight streaming zip generation via existing `fflate`. | Heavy JS bundle & slower boot parse. |
| **Security** | Full control over formula-injection neutralization (`'=`/`'+`/`'-`/`'@`) and strict XLSX ZIP bomb / cell count bounds on import. | Harder to audit third-party parser vulnerabilities in large spreadsheet libs. |
| **Testing** | Pure SVG geometry & XML generator tested directly in Jest (`roundHalfUpBigInt` sector angles, valid OOXML ZIP headers). | Requires extensive RN Skia mocks in Jest. |

- **Recommended Option:** **Option A — Custom `react-native-svg` Charts (Donut, Grouped Bar, Trend Line) + Lightweight `fflate`-backed OOXML `.xlsx` Adapter** (zero new native dependencies beyond verified RUVILO stack, smallest Android APK footprint, and Hermes-guaranteed).

> **OWNER DECISION BRIEF (`OD-014`):** Approve **Option A (Custom `react-native-svg` Donut/Bar/Line charts + `fflate`-backed Hermes-safe `.xlsx` reader/writer)**?

---

## 3. Implementation-Time Decisions (Non-Blocking for Step 03, Pending Owner)

### `OD-013` — Budget Rollover Behavior (`IMPLEMENTATION-TIME DECISION` — `PENDING OWNER`)
- **Alternatives:** (A) **Strict Per-Period Non-Rollover in v1** (recommended — every Weekly/Monthly/Yearly/Custom period starts at `₹0` spent, matching `SRC-IMG-09` and `FR-BUD-001` simplicity); (B) Optional `rollover_enabled` carry-over column in `budgets`.
- **Recommendation:** **Option A** for clean v1 predictability; reserve nullable `rollover_enabled INTEGER NOT NULL DEFAULT 0` only if owner opts into (B) before `MIG-001` freezes.

### `OD-015` — Scheduled Auto-Post Catch-Up Cap (`IMPLEMENTATION-TIME DECISION` — `PENDING OWNER`)
- **Alternatives:** (A) **Auto-post up to 12 overdue occurrences silently, show batch confirmation modal if >12** (recommended — handles up to 1 year of missed monthly bills or ~1.5 weeks daily seamlessly while preventing runaway multi-year catch-up surprises); (B) Confirm any >3 overdue occurrences.
- **Recommendation:** **Option A (`MAX_SILENT_CATCHUP_OCCURRENCES = 12`)**.

---

## 4. Consolidated Owner Sign-Off Summary Sheet

To unblock **Step 03 Completion** and authorize **Step 04 Foundation Setup**, the product owner only needs to confirm or override these 6 decisions:

1. **`OD-016` (FX Policy):** Option A *(manual/local FX only)* **OR** Option B *(Recommended: manual/local FX + optional manual refresh cache)* + dual-amount cross-currency transfers + original-snapshot refunds/edits.
2. **`OD-006` (Database Access):** Option A *(Recommended: Typed Repositories + `TransactionManager`, matching RUVILO)*.
3. **`OD-007` (Form Management):** Option A *(Recommended: Controlled State + Zod 4, matching RUVILO)* **OR** Option B *(add `react-hook-form`)*.
4. **`OD-008` (Notifications & Auto-Backup Copy):** Option A *(Recommended: `expo-notifications` SDK 55 local-only + "Preferred Window" copy)*.
5. **`OD-009` (Forgot-PIN Policy):** Option A *(Recommended: Biometric fallback if enabled + Reset & Restore from `.fzbak`)* **OR** Option B *(OS device screen-lock fallback)*.
6. **`OD-014` (Charts & XLSX):** Option A *(Recommended: Custom `react-native-svg` charts + `fflate`-backed OOXML `.xlsx`)*.
