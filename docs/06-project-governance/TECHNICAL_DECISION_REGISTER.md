# Technical Decision Register — Finzera (`OD-006`..`OD-016`)

> **Document ID:** `DOC-GOV-007`  
> **Step:** Step 03 — Feature-Wise Implementation Planning (Ratified Technical Decisions)  
> **Governance Rule:** Decisions marked `CLOSED — OWNER APPROVED` were explicitly approved by the product owner on **2026-12-09**. Step 04 foundation setup awaits separate explicit authorization.  
> **Related Register:** [OPEN_DECISIONS.md](./OPEN_DECISIONS.md) · [foundation-analysis.md](../04-technical-architecture/foundation-analysis.md)  
> **Last Updated:** 2026-12-11  

---

## 1. Decision Summary & Ratification Status

All eight previously pending Step 03 technical and implementation-time decisions (`6` blocking + `2` implementation-time) were **OWNER APPROVED on 2026-12-09**, joining the eight previously closed decisions (`OD-001`–`OD-005`, `OD-010`–`OD-012`).

| ID | Subject | Prior Classification | Current Status | Approved Decision (2026-12-09) | Unlocked Scope |
|---|---|---|---|---|---|
| `OD-016` | FX Rate & Cross-Currency Transaction Policy | Was `BLOCKS STEP 03` | **CLOSED — OWNER APPROVED** | **Option B:** Hybrid local FX store (manual entry/override + optional user-triggered refresh cache); separated transaction-date snapshot vs current account-balance valuation | `FEAT-05-05`, `MIG-002`, `FR-CUR-001`, `BR-FIN-019`, multi-currency Home/Ledger/Transfer/Analysis/Net Worth |
| `OD-006` | SQLite Access: Typed Repositories vs Drizzle ORM | Was `BLOCKS STEP 03` | **CLOSED — OWNER APPROVED** | **Option A:** Hand-written Typed Repositories + serialized `TransactionManager` (atomic transaction boundaries) | `FEAT-01-01` & all 21 DB modules (`PHASE-00`–`PHASE-08`) |
| `OD-007` | Form State: Controlled React State vs React Hook Form | Was `BLOCKS STEP 03` | **CLOSED — OWNER APPROVED** | **Option A:** Uniform Controlled React State + reusable field validation hooks + Zod 4 *(React Hook Form rejected)* | All form screens (`SCR-010`, `017`, `020`, `022`, `025`, `038`, `040`, sheets) |
| `OD-008` | Local Notifications (`expo-notifications`) & WorkManager Copy | Was `BLOCKS STEP 03` | **CLOSED — OWNER APPROVED** | **Option A:** `expo-notifications` SDK 55 local-only (zero FCM/push token) + `"Preferred Window (Best-Effort)"` WorkManager copy | `FEAT-13-02`, `FEAT-04-01/02` OS reminders, `FEAT-14-01` |
| `OD-009` | Forgot-PIN Recovery & Local Reset Policy | Was `BLOCKS STEP 03` | **CLOSED — OWNER APPROVED** | **Option A:** Biometric fallback (only when enrolled/enabled) + guided Erase & Restore `.fzbak` + independent backup passphrase + onboarding PIN warning | `FEAT-15-01`, `SCR-004`, `SCR-006`, `SCR-039`, `SCR-042` |
| `OD-014` | Charting (`react-native-svg`) & Hermes-Safe XLSX Library | Was `BLOCKS STEP 03` | **CLOSED — OWNER APPROVED** | **Option A:** Custom `react-native-svg` Donut/Bar/Line charts + `fflate`-backed Hermes-safe OOXML `.xlsx` adapter + mandatory security/compat suite | `FEAT-11-01`, `FEAT-11-02`, `FEAT-14-03`, `FEAT-14-04` |
| `OD-013` | Budget Rollover Behavior | Was `IMPLEMENTATION-TIME` | **CLOSED — OWNER APPROVED** | **Option A:** Strict non-rollover per-period budget reset in v1 | `FEAT-06-01`, `SCR-018`–`SCR-020` (`PHASE-06`) |
| `OD-015` | Scheduled Auto-Post Catch-Up Cap | Was `IMPLEMENTATION-TIME` | **CLOSED — OWNER APPROVED** | **Option A:** Auto-post up to `12` overdue occurrences silently; require explicit confirmation when `> 12` overdue | `FEAT-04-02` scheduler loop (`PHASE-06`) |

---

## 2. Detailed Blocking Decision Analyses

---

### `OD-016` — FX Rate & Cross-Currency Transaction Policy (`CLOSED — OWNER APPROVED`)

- **Current Status:** `CLOSED — OWNER APPROVED (Option B — 2026-12-09)` (Multi-currency v1 approved under `OD-011`, Home formula under `OD-012`, FX policy approved under `OD-016`).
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

- **Approved Decision (`2026-12-09`):** **Option B — Hybrid Local FX Store (Manual Entry/Override + Optional User-Triggered Cached Rate Refresh)**.
  - **Transaction-Date Valuation vs Current Account-Balance Valuation (Mandatory Separation):**
    - *Transaction-Date Valuation:* Uses the immutable FX snapshot persisted on the transaction (`applied_fx_rate`, effective date, retrieval timestamp, source metadata) for historical transaction-date reports, edits, refunds, and reversals; never recalculated using today's exchange rate. Changing reporting currency never mutates historical original transaction currency or `amount_minor`.
    - *Current Account-Balance Valuation:* Uses a separately identified current valuation rate (`fx_rates` with effective date, retrieval timestamp, and source metadata) for current Home balances, Net Cash/Card Balance (`OD-012`), and current Net Worth; updating current valuation rates never rewrites historical transaction snapshots.
  - **Cross-Currency Transfers, Arithmetic & Missing Rates:** Cross-currency transfers preserve exact source and destination integer minor-unit amounts (`from_amount_minor`, `to_amount_minor`). All arithmetic uses fixed-point `BigInt` ratios with deterministic half-up rounding (`roundHalfUpBigInt`), supporting `0`-, `2`-, and `3`-decimal ISO-4217 currencies. Normal financial operations stay 100% offline (online refresh is optional and user-triggered only). Missing rates yield per-currency subtotals and an explicit unavailable state—never silent `1:1` or invented rates.
- **Pre-Coding Implementation Specifications (`CLOSED — OWNER APPROVED 2026-12-10`):** Finalized in [`PHASE_04_FX_IMPLEMENTATION_CONTRACTS.md`](../08-execution-reports/PHASE_04_FX_IMPLEMENTATION_CONTRACTS.md): Contract 1 (`1A + 1B` Frankfurter v2 primary + `@fawazahmed0/currency-api` jsDelivr/pages.dev fallback), Contract 2 (`2A` 0–24h Fresh / 24h–7d Stale / >7d Expired / non-expiring Manual + 30s debounce), Contract 3 (`3A + Rule 3H-ExactDate` Manual > Provider > Exact `BigInt` Inverse precedence + audit history), and Contract 4 (`4A` Native primary, Unavailable Hero + per-currency subtotals when FX missing, cross-currency Transfer Save blocked without rate/toAmount).
- **Migration Consequence:** `MIG-002` (`v1 -> v2`) implemented and verified in `PHASE-04` (`0002_fx_multi_currency.ts`), preserving all `v1` records and passing `PRAGMA foreign_key_check = 0` on both Node SQLite and live `OPPO CPH2269` SQLCipher `4.7.0`.

---

### `OD-006` — SQLite Access Pattern: Typed Repositories vs Drizzle ORM (`CLOSED — OWNER APPROVED`)

- **Current Status:** `CLOSED — OWNER APPROVED (Option A — 2026-12-09)` (Step 01 `TECHNICAL_ARCHITECTURE.md`, `foundation-analysis.md`).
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

- **Approved Decision (`2026-12-09`):** **Option A — Hand-written Typed Repositories + Serialized `TransactionManager` (`BEGIN IMMEDIATE` explicit atomic transaction boundaries)**.
- **Migration Consequence:** Reuses RUVILO's SQLCipher-verified `ExpoSQLiteClient` and `TransactionManager` cleanly without Drizzle ORM wrappers or `withExclusiveTransactionAsync()` failures.

---

### `OD-007` — Form State: Controlled React State + Zod vs React Hook Form (`CLOSED — OWNER APPROVED`)

- **Current Status:** `CLOSED — OWNER APPROVED (Option A — 2026-12-09)` (RUVILO uses controlled state + `Zod ^4.6.7`).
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

- **Approved Decision (`2026-12-09`):** **Option A — Uniform Controlled React State + Reusable Field Validation Hooks + Zod 4** *(for consistency with RUVILO, React 19.2, Zod 4.6.7, `AmountInput`, and bottom-sheet selectors; React Hook Form is NOT adopted)*.
- **Compatibility Consequence:** Eliminates `react-hook-form` dependency churn cleanly across all form screens and keeps validation schemas framework-free.

---

### `OD-008` — Local Notifications Package & Auto-Backup WorkManager Timing Copy (`CLOSED — OWNER APPROVED`)

- **Current Status:** `CLOSED — OWNER APPROVED (Option A — 2026-12-09)` (RUVILO lacks `expo-notifications`; Android WorkManager scheduling is best-effort).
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

- **Approved Decision (`2026-12-09`):** **Option A — `expo-notifications` SDK 55 local-only notifications (zero remote push token or FCM dependency) + honest Android WorkManager `"Preferred Window (Best-Effort)"` copy on `SCR-038`**.

---

### `OD-009` — Forgot-PIN Recovery & Local Reset Policy (`CLOSED — OWNER APPROVED`)

- **Current Status:** `CLOSED — OWNER APPROVED (Option A — 2026-12-09)` (Local-first app has no cloud email OTP or password reset server).
- **Affected Scope:** `FEAT-15-01`, `FEAT-15-02`, `FEAT-14-02`, `SCR-004`, `SCR-006`, `SCR-039`, `SCR-042`.
- **Alternatives:**
  - **Option A — Biometric Fallback (if enabled) + Guided "Erase Local Data & Restore from Encrypted `.fzbak` Backup"** *(PIN-cannot-be-reset warning during `SCR-004` onboarding)*.
  - **Option B — Android Device Credential Fallback (`disableDeviceFallback: false` in `expo-local-authentication`)**.

| Evaluation Criterion | Option A: Biometric + `.fzbak` Wipe & Restore | Option B: OS Device Credential Fallback |
|---|---|---|
| **Security** | Maximum security: device OS unlock PIN alone cannot unlock Finzera unless Biometrics were explicitly enabled by the user; true zero-trust local custody. | Slightly weaker isolation if someone knows the shared phone unlock PIN/pattern; simpler UX recovery for casual forgetfulness. |
| **Offline & Android Compat** | 100% deterministic; requires clear onboarding notice (`"Write down your backup passphrase — forgotten Finzera PIN cannot be emailed"`). | Supported natively on Android via `BiometricPrompt` (`DEVICE_CREDENTIAL`), though behavior varies on older vendor ROMs without screen lock. |
| **Data Recovery** | User resets local app storage -> lands on Onboarding -> restores from Google Drive or local `.fzbak` using backup passphrase. | Unlocks without wiping DB. |

- **Approved Decision (`2026-12-09`):** **Option A — Biometric Fallback (only when explicitly enrolled/enabled) + Guided Local Erase & Restore from Encrypted `.fzbak` Backup**, paired with a clear onboarding warning (`SCR-004`) that a forgotten Finzera PIN cannot be recovered via email or OTP, and keeping the `.fzbak` backup passphrase strictly independent of the App PIN.

---

### `OD-014` — Charting (`react-native-svg`) & Hermes-Safe XLSX Library (`CLOSED — OWNER APPROVED`)

- **Current Status:** `CLOSED — OWNER APPROVED (Option A — 2026-12-09)` (RUVILO already uses `react-native-svg: 15.15.3` and `fflate: ^0.8.3`).
- **Affected Scope:** `FEAT-11-01`, `FEAT-11-02`, `FEAT-14-03`, `FEAT-14-04` (`SCR-030`, `SCR-031`, `SCR-040`).
- **Alternatives:**
  - **Charts:** (A1) Custom `react-native-svg` Donut, Grouped Bar & Trend Line components vs (A2) Third-party chart library (`victory-native` / `@shopify/react-native-skia`).
  - **XLSX:** (B1) Custom Hermes-safe OOXML `.xlsx` reader/writer adapter built over `fflate` (minimal OOXML worksheet XML inside `.zip` via `fflate`, already in RUVILO) vs (B2) `exceljs`.

| Evaluation Criterion | Option A (Approved): Custom `react-native-svg` + `fflate`-backed Hermes-Safe OOXML `.xlsx` Adapter | Option B: `victory-native`/Skia + `exceljs` |
|---|---|---|
| **Android / Hermes / RN 0.83 Compat** | `react-native-svg` `15.15.3` is **already verified in RUVILO** (`New Architecture` ready); zero extra Skia native `.so` bloat (`~8–12 MB` saved on APK!). Custom `fflate` OOXML writer/reader has **zero Node `stream`/`buffer` polyfill issues on Hermes**. | `react-native-skia` adds large C++ native binary size & prebuild coupling; `exceljs` depends on Node `fs`/`stream`/`Buffer` polyfills that frequently fail under Hermes. |
| **Offline & Performance** | Instant `<250ms` SVG render; lightweight streaming zip generation via existing `fflate`. | Heavy JS bundle & slower boot parse. |
| **Security** | Full control over formula-injection neutralization (`'=`/`'+`/`'-`/`'@`) and strict XLSX ZIP bomb / cell count bounds on import. | Harder to audit third-party parser vulnerabilities in large spreadsheet libs. |
| **Testing** | Pure SVG geometry & XML generator tested directly in Jest (`roundHalfUpBigInt` sector angles, valid OOXML ZIP headers). | Requires extensive RN Skia mocks in Jest. |

- **Approved Decision (`2026-12-09`):** **Option A — Custom `react-native-svg` Donut/Grouped Bar/Trend Line Charts + `fflate`-Backed Hermes-Safe OOXML `.xlsx` Reader/Writer Adapter**, requiring automated tests for malformed archives, ZIP bomb/compression-ratio guards, oversized worksheet bounds, spreadsheet formula injection neutralization, and cross-tool Excel/Sheets compatibility.

---

## 3. Implementation-Time Decisions (`CLOSED — OWNER APPROVED`)

### `OD-013` — Budget Rollover Behavior (`CLOSED — OWNER APPROVED — 2026-12-09`)
- **Approved Decision (`2026-12-09`):** **Option A — Strict Per-Period Budget Non-Rollover in v1** (every Weekly/Monthly/Yearly/Custom budget resets cleanly at period boundaries; zero carry-over column required in `MIG-001`).

### `OD-015` — Scheduled Auto-Post Catch-Up Cap (`CLOSED — OWNER APPROVED — 2026-12-09`)
- **Approved Decision (`2026-12-09`):** **Option A — Automatically post up to `12` overdue occurrences; require explicit user confirmation when `> 12` are overdue** (`MAX_SILENT_CATCHUP_OCCURRENCES = 12`).

---

## 4. Consolidated Owner Ratification Ledger (`2026-12-09`)

All sixteen decisions (`OD-001`–`OD-016`) are now **CLOSED — OWNER APPROVED**:

1. **`OD-001`–`OD-005`, `OD-010`–`OD-012`:** Previously approved during Step 01/02 (`2026-12-09`) — preserved intact.
2. **`OD-016` (FX Policy):** **APPROVED — Option B** (`Hybrid local FX store`, separated transaction-date snapshot vs current account-balance valuation, dual cross-currency transfer amounts, fixed-point `BigInt` half-up rounding, offline core + optional user-triggered refresh).
3. **`OD-006` (Database Access):** **APPROVED — Option A** (`Hand-written Typed Repositories + serialized TransactionManager`).
4. **`OD-007` (Form Management):** **APPROVED — Option A** (`Uniform Controlled React State + reusable field hooks + Zod 4`; no React Hook Form).
5. **`OD-008` (Notifications & WorkManager Copy):** **APPROVED — Option A** (`expo-notifications` SDK 55 local-only + `"Preferred Window (Best-Effort)"` copy).
6. **`OD-009` (Forgot-PIN Policy):** **APPROVED — Option A** (`Enrolled biometric fallback + Erase & Restore .fzbak`; independent backup passphrase + onboarding PIN recovery warning).
7. **`OD-014` (Charts & XLSX):** **APPROVED — Option A** (`Custom react-native-svg Donut/Bar/Line + fflate OOXML .xlsx adapter` + mandatory malformed/ZIP-bomb/oversized/formula/compat tests).
8. **`OD-013` (Budget Rollover):** **APPROVED — Option A** (`Strict non-rollover per-period reset in v1`).
9. **`OD-015` (Schedule Catch-Up Cap):** **APPROVED — Option A** (`Auto-post <=12 overdue; explicit confirmation if >12`).

---

## 5. `PHASE-05` Extended Ledger Ratifications (`OD-P5-01` – `OD-P5-04`, `2026-12-10`)

- **`OD-P5-01` (Split Parent Header Category):** **APPROVED — Option A** (`category_id = NULL`, `subcategory_id = NULL` on split parent `transactions`; analytics/filters read `transaction_splits`).
- **`OD-P5-02` (Split-Parent Refund Category Selection):** **APPROVED — Option A** (Pick target category from parent split rows, or `"Full Receipt Refund"` on 100% remaining refund).
- **`OD-P5-03` (Refund Account & Lifecycle):** **APPROVED — Option A** (Any active same-currency account defaulting to parent; soft-delete + undo supported on `REFUND`; parent Expense locked while active child refunds exist).
- **`OD-P5-04` (`Transactions` `TypeTab` Reconciliation):** **APPROVED — Option A** (`All` shows `REFUND` and `ADJUSTMENT`; `Expense` tab shows `EXPENSE` and `REFUND` offset rows matching Expense KPI).

*(See full contract specification in [PHASE_05_IMPLEMENTATION_CONTRACTS.md](../08-execution-reports/PHASE_05_IMPLEMENTATION_CONTRACTS.md).)*

---

## 6. `PHASE-06` Implementation Decisions (`OD-P6-01` – `OD-P6-05`, `APPROVED 2026-12-10`)

Verified conflict-free against `OD-006`–`OD-016` and `OD-P5-01`–`OD-P5-04`:

- **`OD-P6-01` (Budget Currency Scope):** **APPROVED** — Budgets evaluate dynamically in the active `reportingCurrencyCode` using immutable transaction-date FX snapshots (`OD-016`) + `roundHalfUpBigInt` (`OD-013` non-rollover), preserve native currency totals, display explicit unavailable FX states when conversion is missing (never `1:1`), and require zero schema migration.
- **`OD-P6-02` (Debt & Repayment Currency):** **APPROVED** — Debt inherits original `account_id` currency (`contacts` / `debts` / `debt_repayments` without extra `MIG-003`), repayment accounts must be active and same-currency, over-repayment is strictly blocked, and principal/repayments stay excluded from Income/Expense.
- **`OD-P6-03` (Scheduled Auto-Post Time & FX):** **APPROVED** — Auto-posting uses `09:00` local time preserving occurrence date, native account currency, immutable occurrence identity (`ux_tx_scheduled_occurrence`), and `OD-015` catch-up policy (`<= 12` silent auto-post, `> 12` confirmation modal), never fabricating missing `1:1` FX snapshots.
- **`OD-P6-04` (Subscription Normalization & Schedule Coupling):** **APPROVED** — Normalize weekly/monthly/yearly costs via `BigInt`/`roundHalfUpBigInt` into `reportingCurrencyCode`, show native amounts + unavailable FX banner cleanly, pause linked schedules on pause, prompt confirmation before stopping linked schedules on cancel, and prevent duplicate payment creation.
- **`OD-P6-05` (Local Notifications & Permissions):** **APPROVED** — Integrate `expo-notifications` SDK 55 local-only (zero FCM/remote push per `OD-008`), degrade gracefully when Android permission is denied without blocking the in-app Inbox, and reschedule/cancel OS triggers whenever source records pause, settle, cancel, or delete.

---

## 7. `PHASE-07` Implementation Decisions (`OD-P7-01` – `OD-P7-04` & `Rule 15`, `APPROVED 2026-12-11`)

- **`OD-P7-01` (Savings Goals Currency & Account Coupling):** **APPROVED — Option A** (Preserve `v2` schema, no `MIG-003`; derive goal currency from `linked_account_id` or `reportingCurrencyCode`; `BR-FIN-017` earmarked savings non-expense/non-income tracking).
- **`OD-P7-02` (Receipt Attachment Picker):** **APPROVED — Option A** (Install Expo SDK 55 `expo-image-picker` and `expo-document-picker` with CNG Android permissions for camera, gallery, and PDF/document selection into app-private `attachments/` storage).
- **`OD-P7-03` (Analytics & Net Worth Multi-Currency Rules):** **APPROVED — Option A** (Enforce `OD-016` and `BR-FIN-018` strictly: historical tx-date FX snapshots for analytics, current valuation FX for Net Worth, zero `1:1` fallback, unavailable consolidated headline + native subtotals when FX is missing, savings goals not double-counted).
- **`OD-P7-04` (Report Export Privacy):** **APPROVED — Privacy-First Policy** (Default masked monetary values when Hide Balances is enabled, unmasked only after explicit confirmation warning; CSV/XLSX formula-injection escaping `=`, `+`, `-`, `@`; zero logging of exported monetary values).
- **`Rule 15` (Inline OS Notification Resync):** **INCLUDED** (Resynchronize OS notification triggers immediately after in-app `ScheduledUseCases`, `DebtUseCases`, `SubscriptionUseCases`, and `AccountUseCases` mutations without duplicating historical Inbox rows).
