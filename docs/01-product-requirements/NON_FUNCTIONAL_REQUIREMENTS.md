# Non-Functional Requirements — Finzera

> **Document ID:** `DOC-REQ-005`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Performance (`NFR-PERF`)

| ID | Title | Measurable Target | Verification Method | Status |
|---|---|---|---|---|
| `NFR-PERF-001` | Cold Startup Time | Cold app start to unlocked Home (or App Lock prompt) completes in `<= 2.0s` on mid-range Android devices (incl. SQLCipher key load & pending migration check). | Startup profiling & container benchmark test | PROPOSED |
| `NFR-PERF-002` | Ledger Query Latency | Filtered transaction list queries, calendar month grid queries, and Home dashboard aggregations over `10,000` transactions execute in `<= 100ms` via SQLite composite indexes. | SQLite integration performance benchmark | PROPOSED |
| `NFR-PERF-003` | Transaction Write Latency | Creating, editing, or deleting a transaction (including atomic balance + budget recalculation) completes in `<= 150ms`. | Integration DB timing test | PROPOSED |
| `NFR-PERF-004` | Chart & Report Generation | Analysis screen period aggregation (`10,000` rows) completes in `<= 250ms`; PDF/CSV/XLSX export of `5,000` rows completes in `<= 3.0s`. | Report performance test (mirroring RUVILO `reportsPerformance.test.ts`) | PROPOSED |
| `NFR-PERF-005` | Streaming Backup Memory Ceiling | Backup encryption/decryption streams archives in fixed chunks (e.g., 64 KiB–1 MiB) so peak JS heap growth remains `<= 32 MiB` even with large receipt attachments. | Streaming memory unit/integration test | PROPOSED (RUVILO `ChunkedArchiveFormat.ts`) |

---

## 2. Security & Privacy (`NFR-SEC`)

| ID | Title | Measurable Target | Verification Method | Status |
|---|---|---|---|---|
| `NFR-SEC-001` | Database Encryption at Rest | 100% of SQLite database files encrypted with SQLCipher AES-256 (`PRAGMA cipher_version` verified on every open); unencrypted SQLite fallback prohibited. | DB open guard test + APK inspection | PROPOSED (RUVILO `ADR-003`) |
| `NFR-SEC-002` | Cryptographic Key Custody | 256-bit DB master key, PIN salt/hash, OAuth tokens, and backup recovery credentials stored solely in hardware-backed `expo-secure-store`; generated via OS CSPRNG/`randomblob(32)` (zero `Math.random()`). | Static code audit + KeyManager unit tests | PROPOSED (RUVILO `KeyManager.ts`) |
| `NFR-SEC-003` | Zero-Knowledge Backup Encryption | Every cloud/local backup archive encrypted client-side with AES-256-GCM + AAD + PBKDF2-HMAC-SHA256 (`>= 600,000` iterations matching RUVILO `APPROVED_KDF_ITERATIONS`); upload transport must reject any buffer starting with `SQLite format 3\0`. | Backup security audit tests | PROPOSED (RUVILO `CryptoService.ts`, `GoogleDriveAppDataClient.ts`) |
| `NFR-SEC-004` | Secret Redaction in Logs & Errors | `Logger` and `ErrorBoundary` must redact `PRAGMA key`, `Bearer` tokens, PINs, passphrases, and DEKs (`[REDACTED]`). Zero plaintext secrets in console/crash outputs. | Logger & error redaction unit tests | PROPOSED (RUVILO `Logger.ts`) |
| `NFR-SEC-005` | OS Backup Exclusion & Screen Privacy | Android `allowBackup="false"` in `app.json` manifest; `FLAG_SECURE` dynamically enforced when App Switcher Privacy is enabled. | `app.json` + native module tests | PROPOSED (RUVILO `withFlagSecure.js`) |
| `NFR-SEC-006` | App PIN Lockout Protection | 5+ consecutive incorrect PIN attempts enforce exponential cooldown (`30s`, `60s`, `120s`, max `300s`), checked using constant-time byte comparison. | `AppPinPolicy` unit tests | PROPOSED (RUVILO `AppPinPolicy.ts`) |
| `NFR-SEC-007` | Least-Privilege Drive Scope | Google Drive OAuth requests exclusively `https://www.googleapis.com/auth/drive.appdata` (no broad `drive`, `profile`, or `email` scopes required; zero `client_secret` embedded in mobile binary). | Config plugin & OAuth scope unit tests | PROPOSED (RUVILO `ADR-010`) |

---

## 3. Reliability & Data Integrity (`NFR-REL`)

| ID | Title | Measurable Target | Verification Method | Status |
|---|---|---|---|---|
| `NFR-REL-001` | Integer Minor-Unit Precision | 100% of currency amounts stored as SQLite `INTEGER` and computed via integer/`BigInt` half-up arithmetic; zero `REAL`/float columns or JS `parseFloat` conversions. | Schema audit + financial unit tests | CONFIRMED |
| `NFR-REL-002` | Atomic Multi-Table Writes | 100% of multi-step mutations execute inside serialized `BEGIN IMMEDIATE` transactions (`TransactionManager`), rolling back cleanly on any failure. | Failure-injection DB tests | PROPOSED (RUVILO `ADR-004`) |
| `NFR-REL-003` | Referential Integrity Enforcement | `PRAGMA foreign_keys = ON` active on every connection; `PRAGMA foreign_key_check` passes with `0` violations after every schema migration and restore. | `MigrationRunner` & restore tests | PROPOSED (RUVILO `MigrationRunner.ts`) |
| `NFR-REL-004` | Crash-Safe Atomic Restore | Interrupted database restore leaves `restore_state.json` marker and automatically rolls back to verified pre-restore safety snapshot on next startup with zero data corruption. | Crash-recovery integration tests | PROPOSED (RUVILO `RestoreStateStore.ts`) |
| `NFR-REL-005` | Attachment Integrity Verification | Every stored receipt records byte size + SHA-256 hex digest; missing or tampered files are detected on read/backup verification. | Attachment verification tests | PROPOSED (RUVILO `AttachmentStoragePort.ts`) |

---

## 4. Offline-First & Availability (`NFR-OFF`)

| ID | Title | Measurable Target | Verification Method | Status |
|---|---|---|---|---|
| `NFR-OFF-001` | Full Offline Core Functionality | 20 of 21 modules (and local file backup/import/export in Module 14) function 100% with Airplane Mode enabled. | Airplane-mode E2E / integration verification | CONFIRMED |
| `NFR-OFF-002` | Graceful Network Deferral | When offline or not on Wi-Fi (when Wi-Fi-only enabled), Google Drive auto-backup defers without UI crashes, error dialogs, or blocking local saves. | Offline backup coordinator tests | PROPOSED |
| `NFR-OFF-003` | Zero Finzera Backend Dependency | Zero DNS calls to any proprietary backend domain; app operates indefinitely with zero server uptime requirements. | Network audit | CONFIRMED |

---

## 5. Usability & Accessibility (`NFR-ACC`)

| ID | Title | Measurable Target | Verification Method | Status |
|---|---|---|---|---|
| `NFR-ACC-001` | Minimum Touch Targets | All interactive buttons, tabs, icon actions, and chips have minimum touch target `48dp x 48dp` (`minTouchTargetDp: 48`). | Component test & UI inspection | PROPOSED (RUVILO `tokens.ts`) |
| `NFR-ACC-002` | Theme Parity & Contrast | Both Light and Dark themes maintain WCAG AA contrast (`>= 4.5:1` normal text, `>= 3:1` large text/icons) across semantic states. | Token contrast audit | PROPOSED |
| `NFR-ACC-003` | Screen Reader & Accessibility Roles | All icon-only buttons, tabs, switches, and inputs expose meaningful `accessibilityLabel`, `accessibilityRole`, and `accessibilityState`. | Component UI tests | PROPOSED |
| `NFR-ACC-004` | Numeric Alignment & Localization | All currency totals use `fontVariant: ['tabular-nums']` and respect user-selected currency symbol, decimal format, and date/time formats. | Formatter unit & UI snapshot tests | PROPOSED |

---

## 6. Maintainability & Platform Compatibility (`NFR-MNT`, `NFR-CMP`)

| ID | Title | Measurable Target | Verification Method | Status |
|---|---|---|---|---|
| `NFR-MNT-001` | Strict TypeScript & ESLint Layer Isolation | `tsc --noEmit` (`strict: true`, `noImplicitAny: true`) and ESLint layer boundary rules pass with `0` errors (domain pure TS; screens never import repositories/DB directly). | CI lint + typecheck gates | PROPOSED (RUVILO `eslint.config.mjs`) |
| `NFR-MNT-002` | Automated Regression Gate | Pure domain policies, repository transactions, financial math, backup/restore, and screen UI flows covered by automated Jest unit & integration suites. | `npm test` gate | PROPOSED |
| `NFR-CMP-001` | Target Platform Support | Android (API 26+) confirmed via RUVILO Expo SDK 55 / RN 0.83 foundation; iOS support (`OD-005`) gated on native plugin parity & Mac/iOS verification. | Platform prebuild & device tests | PENDING APPROVAL (`OD-005`) |
| `NFR-CMP-002` | Forward-Compatible Schema & Backup Versioning | Database migrations use monotonic `PRAGMA user_version` with pre-migration backups; `.fzbak` manifest carries `schemaVersion` so older backups migrate cleanly on restore into newer app versions. | Migration restore tests (like RUVILO `v2ToV3RestoreMigration.test.ts`) | PROPOSED |


## Platform Scope Amendment (OD-005 — OWNER APPROVED)

V1 is Android-only. iOS is deferred to a later release and is not part of v1 compatibility, accessibility, permission, privacy, or release acceptance gates. The RUVILO Android-only native configuration is the reference baseline, subject to Finzera-specific verification during Step 03/04.
