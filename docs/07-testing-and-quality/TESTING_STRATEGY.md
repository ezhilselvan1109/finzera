# Testing Strategy — Finzera

> **Document ID:** `DOC-TST-001`  
> **Reference Baseline:** `D:\learning\RUVILO` (`jest.config.js`, `tests/helpers/nodeSqliteConnection.ts`, `tests/unit/`, `tests/integration/`)  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Testing Pyramid & Environments

Adapting RUVILO's proven Jest + `ts-jest` + Node SQLite test harness:

1. **Layer 1 — Pure Domain & Financial Policy Unit Tests (`tests/unit/`):**
   - Runs directly in Node (`jest` with `ts-jest`) with zero RN/Expo runtime mocks needed for `src/**/domain/**` (enforced by ESLint pure-domain isolation).
   - Tests minor-unit currency math (`MoneyMinorUnits`, `roundHalfUpBigInt`), `AppPinPolicy` lockouts, `BR-FIN-001..018` state transitions, recurrence date stepping, and CSV/XLSX formula sanitization.
2. **Layer 2 — SQLite Repository & Use-Case Integration Tests (`tests/integration/database/`, `tests/integration/features/`):**
   - Uses an in-memory/temp-file Node SQLite adapter implementing `SQLiteConnection` (mirroring RUVILO's `nodeSqliteConnection.ts`) with `PRAGMA foreign_keys = ON`.
   - Executes real migrations, `TransactionManager` `BEGIN IMMEDIATE` / `ROLLBACK` failure injection, multi-table reversals, `10,000`-row query benchmarks, and backup/restore pipeline streaming tests.
3. **Layer 3 — Component, Navigation & UI State Tests (`tests/unit/features/*Ui.test.tsx`, `tests/unit/navigation/`):**
   - Tests screen state transitions (Loading, Empty, Error, Validation, Light/Dark tokens), `BottomTabBar` 5-tab routing, `AppLockScreen` gating over `BottomSheetPortalProvider`, and accessibility attributes (`accessibilityRole`, `accessibilityLabel`).
4. **Layer 4 — Device / Prebuild Verification (Android & Conditional iOS):**
   - Real-device verification of SQLCipher `PRAGMA cipher_version`, OpenSSL `libcrypto.so` bundling in Debug & Release APKs, `FLAG_SECURE` recents masking, Play Services Google Drive OAuth, Biometric prompt, WorkManager background deferral, and Airplane-Mode offline smoke tests.

---

## 2. Specialized Coverage Tracks

| Track | Scope & Methodology |
|---|---|
| **Offline Testing** | Run full 20-module integration suite with mocked offline `NetworkConnectivityPort`; verify Airplane Mode on device blocks only Drive upload with graceful `DEFERRED_OFFLINE` status. |
| **Backup & Restore Testing** | End-to-end `.fzbak` encrypt -> tamper detection (flip 1 ciphertext byte -> expect `RestoreError`) -> wrong passphrase rejection -> v1-to-vN schema migration on restore -> simulated mid-restore crash rollback via `RestoreStateStore`. |
| **Security Testing** | Static audit verifying zero `Math.random()`, zero `REAL` money columns, `Logger` secret redaction, `GoogleDriveAppDataClient` plaintext SQLite rejection, constant-time PIN compare, and `allowBackup: false`. |
| **Accessibility Testing** | Verify `>= 48dp` touch targets, `tabular-nums` on monetary text, WCAG AA contrast across Light & Dark tokens, and screen-reader labels on icon-only controls. |
| **Performance Testing** | Automated Jest benchmark seeding `10,000` transactions across 3 years and asserting dashboard, filter, calendar, and analysis queries complete `<= 100–250ms`. |
| **Regression Testing** | Full `npm run typecheck && npm run lint && npm test` required on every PR/wave gate. |
