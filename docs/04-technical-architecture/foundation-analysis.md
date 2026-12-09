# Foundation Analysis — RUVILO Reference Project

> **Document ID:** `DOC-ARC-009`  
> **Reference Project Path:** `D:\learning\RUVILO`  
> **Assessment Status:** **ANALYZED** (Read-only inspection completed; zero files modified in RUVILO)  
> **Last Updated:** 2026-12-09  

---

## 1. Evidence Legend & Executive Summary

Every claim in this assessment carries an explicit evidence tag per Step 01 audit standards:
- **`[VERIFIED FACT]`**: Directly observed in inspected RUVILO files (with exact file path or package/version cited).
- **`[RECOMMENDATION]`**: Proposed architectural adoption or adaptation for Finzera (pending owner approval where marked in `OPEN_DECISIONS.md`).
- **`[GAP]`**: Capability required by Finzera that is absent or incompatible in RUVILO.
- **`[NOT VERIFIED]`**: Area not executed/built on device during Step 01 static inspection (e.g., live APK runtime execution or Gradle build).

`[VERIFIED FACT]` `D:\learning\RUVILO` is an **Expo SDK 55 / React Native 0.83.10 / TypeScript 5.9.2** offline-first small-business operations application (`package.json`, `app.json`, `tsconfig.json`).  
`[RECOMMENDATION]` Finzera should selectively reuse RUVILO's infrastructure, SQLCipher database client, serialized `TransactionManager`, pure-domain layer rules, cryptographic streaming backup/restore pipeline, and generic UI primitives, while discarding RUVILO's multi-tenant (`owner_id`/`business_id`) and payroll/attendance business modules.

---

## 2. Existing Technology Stack (`[VERIFIED FACT]` via `package.json`, `app.json`, `tsconfig.json`)

| Category | Observed Package / Version | Verification Source | Assessment Tag & Finzera Fit |
|---|---|---|---|
| **Mobile Runtime** | `expo: "55.0.32"`, `react: "19.2.0"`, `react-native: "0.83.10"`, `newArchEnabled: true` | `package.json`, `app.json` | `[VERIFIED FACT]` · `[RECOMMENDATION]` Adopt as Finzera baseline. |
| **TypeScript** | `typescript: "~5.9.2"`, `strict: true`, `noImplicitAny: true`, `noUnusedLocals: true`, `noUnusedParameters: true` | `tsconfig.json` | `[VERIFIED FACT]` · `[RECOMMENDATION]` Adopt exact strict config & path aliases (`@app/*`, `@core/*`, `@database/*`, `@infra/*`, `@features/*`, `@shared/*`, `@theme/*`, `@navigation/*`). |
| **Navigation** | `@react-navigation/native: "^7.5.2"`, `@react-navigation/native-stack: "^7.21.1"`, `react-native-screens: "~4.23.0"`, `react-native-safe-area-context: "~5.6.2"` | `package.json`, `src/navigation/RootNavigator.tsx` | `[VERIFIED FACT]` · `[RECOMMENDATION]` Adopt Native Stack + custom 5-tab `WorkspaceShell` (`Home`, `Transactions`, `Calendar`, `Analysis`, `More`). |
| **State Management** | `zustand: "^5.1.0"` | `package.json`, `src/core/session/SessionStore.ts` | `[VERIFIED FACT]` · `[RECOMMENDATION]` Adopt solely for ephemeral session/lock/DB-readiness state; keep domain truth in SQLite. |
| **Validation** | `zod: "^4.6.7"` | `package.json`, `src/core/validation/commonSchemas.ts` | `[VERIFIED FACT]` · `[RECOMMENDATION]` Adopt for schema & input validation. |
| **Form Handling** | Controlled React state + `CurrencyInput` / `AppInput` + Zod (NO `react-hook-form` in `package.json`) | `package.json`, `src/shared/components/CurrencyInput.tsx` | `[VERIFIED FACT]` · `[GAP]` Diverges from original Finzera spec recommendation (`OD-007`). |
| **Database & Encryption** | `expo-sqlite: "55.0.20"` (`useSQLCipher: true`), custom `plugins/withSqlCipherOpenSsl.js` (`io.github.ronickg:openssl:3.3.2-1`), typed repositories + `TransactionManager` (NO Drizzle ORM) | `package.json`, `app.json`, `src/database/ExpoSQLiteClient.ts`, `src/database/TransactionManager.ts` | `[VERIFIED FACT]` · `[RECOMMENDATION]` Prefer RUVILO's typed repositories + serialized `BEGIN IMMEDIATE` over Drizzle (`OD-006`). |
| **Native Cryptography** | `react-native-quick-crypto: "1.1.10"`, `react-native-nitro-modules: "0.37.2"`, `react-native-quick-base64: "3.0.3"`, `expo-crypto: "~55.0.19"` | `package.json`, `src/infrastructure/crypto/CryptoService.ts`, `QuickCryptoProvider.ts` | `[VERIFIED FACT]` · `[RECOMMENDATION]` Adopt fail-closed JSI crypto (`APPROVED_KDF_ITERATIONS = 600_000`, AES-256-GCM, 16-byte salt). |
| **Secure Storage & Biometrics** | `expo-secure-store: "55.0.18"`, `expo-local-authentication: "~55.0.18"` | `package.json`, `src/infrastructure/security/SecureStorageService.ts`, `BiometricAuthService.ts` | `[VERIFIED FACT]` · `[RECOMMENDATION]` Adopt directly. |
| **Cloud Backup & Compression** | `fflate: "^0.8.3"`, `expo-file-system: "55.0.26"`, `expo-network: "~55.0.18"`, `expo-background-task: "~55.0.22"`, `expo-task-manager: "~55.0.20"`, `expo-auth-session`, `expo-web-browser`, `plugins/withGoogleDriveAuth.js` | `package.json`, `plugins/withGoogleDriveAuth.js`, `src/infrastructure/google-drive/GoogleDriveAppDataClient.ts` | `[VERIFIED FACT]` · `[RECOMMENDATION]` Adopt Android Play Services `drive.appdata` + streaming `.fzbak` pipeline. |
| **UI, Charts & Export** | `react-native-svg: "15.15.3"`, `expo-linear-gradient: "~55.0.18"`, `expo-print: "~55.0.19"`, `expo-sharing: "~55.0.25"` | `package.json`, `src/shared/components/AppIcon.tsx`, `ReportChartCard.tsx`, `LocalReportExporterAdapter.ts` | `[VERIFIED FACT]` · `[GAP]` Missing Donut/Line charts & XLSX export (`OD-014`). |
| **Linting & Testing** | `eslint: "^9.39.0"`, `typescript-eslint: "^8.74.0"`, `jest: "29.7.0"`, `ts-jest: "^29.4.15"` | `eslint.config.mjs`, `jest.config.js`, `tests/helpers/nodeSqliteConnection.ts` | `[VERIFIED FACT]` · `[RECOMMENDATION]` Adopt ESLint layer-isolation gates & Jest/Node SQLite test harness. |
| **Local Notifications** | *None installed* | `package.json` | `[GAP]` Required for Finzera Module 13 (`OD-008`). |
| **Runtime Device Verification** | `android/` folder & `eas`/APK execution | — | `[NOT VERIFIED]` Not built or executed on an Android emulator/device during Step 01. |

---

## 3. Project Structure & Architectural Verification (`[VERIFIED FACT]`)

Inspected across `src/`, `plugins/`, `tests/`:
1. **Composition Root & Boot (`src/app/App.tsx`, `src/app/container.ts`, `src/app/providers/DatabaseProvider.tsx`):**
   - `App.tsx` wraps `SafeAreaProvider -> ThemeProvider -> ErrorBoundary -> DatabaseProvider -> RootNavigator`.
   - `DatabaseProvider.tsx` initializes `initializeAppContainer()`, hydrates `themeMode` via `securityUseCases.loadPreferences()` (lines 51–54), sets `isLocked` when App Lock is enabled (lines 56–59), and tracks `AppState` background timestamps (`lastBackgroundAtMs`).
   - `container.ts` (572 lines) manually wires repositories, use cases, crypto, Drive client, and backup/restore coordinators.
2. **Core Primitives (`src/core/`):**
   - `MoneyPaise.ts`: Branded integer minor units + `roundHalfUpBigInt` (`BigInt` half-up rounding).
   - `BusinessDate.ts`: Distinguishes local `YYYY-MM-DD` (`todayLocalBusinessDate`) from `UtcIsoTimestamp` (`nowUtcIso`).
   - `AppError.ts`: Typed `AppErrorCode` subclasses (`ValidationError`, `DomainRuleError`, `DatabaseError`, `EncryptionKeyError`, `MigrationError`, `StorageError`, `SecurityError`, `BackupError`, `RestoreError`).
   - `Logger.ts`: Regex redaction of `PRAGMA key`/`rekey`, `Bearer` tokens, and sensitive metadata keys (`passphrase|password|pin|secret|token|key|dek|kek|cipher|recovery`).
3. **Database Layer (`src/database/`):**
   - `KeyManager.ts`: Generates/reads 64-char hex 256-bit key in `SecureStore` (`validateSqlCipherHexKey`, `generateOpenSslRandomHex32Async`).
   - `ExpoSQLiteClient.ts`: Opens SQLite with `{ useNewConnection: true }`, runs `PRAGMA key`, verifies `PRAGMA cipher_version` + `SELECT count(*) FROM sqlite_master`, sets `PRAGMA foreign_keys = ON` and `PRAGMA journal_mode = WAL`, and provides `VACUUM INTO` via `exportConsistentSnapshotAsync`.
   - `TransactionManager.ts`: Serialized promise queue executing `BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK` on the single keyed connection—explicitly avoiding `withExclusiveTransactionAsync()` because it creates an un-keyed connection incompatible with SQLCipher (`ADR-004`).
   - `MigrationRunner.ts`: Enforces sequential `PRAGMA user_version`, runs `VACUUM INTO` pre-migration backup, executes migrations inside `TransactionManager`, and validates `PRAGMA foreign_key_check`.
4. **Security & Backup Infrastructure (`src/infrastructure/`, `src/features/settings/`, `src/features/backup/`, `src/features/restore/`):**
   - `AppPinPolicy.ts`: 4–6 digit PIN format, `constantTimeBytesEqual`, exponential lockout (`0ms` for 1–4 fails, `30s` at 5, `60s` at 6, `120s` at 7, `300s` max cap).
   - `ApplicationSettingsRepository.ts`: Enforces `FORBIDDEN_SECRET_PATTERNS` throwing `SecurityError` if secrets are written to SQLite settings (`pin`, `hash`, `token`, `secret`, `password`, `passphrase`, `recovery`, `dbkey`, `cipher`).
   - `CryptoService.ts` & `QuickCryptoProvider.ts`: Enforces `APPROVED_KDF_ITERATIONS = 600_000`, 16-byte salt, 32-byte key, 12-byte GCM IV, 16-byte GCM tag, 1 MiB chunk target.
   - `ChunkedArchiveFormat.ts`: Streaming `.rvbak2` archive (`STREAM_ARCHIVE_MAGIC = 'RVBAK2'`), PASSPHRASE + RECOVERY_KEY key slots.
   - `GoogleDriveAppDataClient.ts`: Scoped to `drive.appdata`, resumable 1 MiB chunk upload, `assertValidRvbak2Prefix` rejecting `SQLite format 3\0` plaintext uploads.
   - `BackupCredentialVaultService.ts`: Wraps recovery credentials in `SecureStore` for unattended background backups (`AndroidBackgroundBackupScheduler.ts`).
   - `RestoreStateStore.ts` & `ExecuteDriveRestoreUseCase.ts`: Writes safety DB copy + `restore_state.json` before swapping DB; rolls back on interrupted startup.
5. **Custom Expo Plugins (`plugins/`):**
   - `withSqlCipherOpenSsl.js`, `withFlagSecure.js` (`RuviloFlagSecure`), `withGoogleDriveAuth.js` (`RuviloGoogleAuth` using Play Services `play-services-auth:21.3.0`).
6. **ESLint Layer Governance (`eslint.config.mjs`):**
   - Pure domain isolation (`src/**/domain/**/*.ts` cannot import React, RN, Zustand, SQLite, `@database/*`, `@infra/*`, `@app/*`, `@navigation/*`, `@features/*/repositories/*`).
   - Screen isolation (`src/features/**/screens/**` cannot import repositories or `@database/*`).

---

## 4. Reusability & Compatibility Assessment for Finzera

| RUVILO Asset / Pattern | Tag | Reuse Strategy for Finzera | Required Modification |
|---|---|---|---|
| `core/domain/MoneyPaise.ts`, `BusinessDate.ts`, `AppError.ts`, `Logger.ts` | `[RECOMMENDATION]` | Reuse pattern & primitives | Generalize `MoneyPaise` -> `MoneyMinorUnits` supporting currency decimals/formats; remove `TenantScope.ts`; update `[RUVILO]` log prefix -> `[Finzera]`. |
| `database/*` (`ExpoSQLiteClient`, `KeyManager`, `TransactionManager`, `MigrationRunner`) | `[RECOMMENDATION]` | Reuse core engine | Rename DB (`finzera_prod.db`) & key alias (`finzera_sqlite_master_key_v1`); replace RUVILO 25-table business schema with Finzera 21-table personal finance schema. |
| `infrastructure/crypto/*`, `google-drive/*`, `security/*`, `storage/RestoreStateStore.ts` | `[RECOMMENDATION]` | Reuse pipeline | Rebrand magic/prefixes (`RVBAK2` -> `FZBAK1`, `ruvilo_safety` -> `finzera_safety`), Kotlin module names (`FinzeraFlagSecure`, `FinzeraGoogleAuth`); add iOS adapters if `OD-005` approves iOS. |
| `theme/tokens.ts` + `theme/theme.ts` | `[RECOMMENDATION]` / `[GAP]` | Reuse token structure; adapt dark palette | `VioletLightTokens` aligns with Finzera light mockups; `DarkLedgerTokens` (`#3B82F6` blue primary) must change to Finzera purple (`OD-003`). |
| `ApplicationSettingsRepository.ts` | `[RECOMMENDATION]` / `[GAP]` | Reuse secret-guard pattern | `themeModeSchema` only allows `'dark' \| 'light'`—must extend to `'light' \| 'dark' \| 'system'` (`SRC-IMG-13`). |
| `shared/components/*` (`36` components in `index.ts`) | `[RECOMMENDATION]` / `[GAP]` | Selective reuse (`31` generic UI primitives) | **Discard** `AttendanceRow`, `EmployeeRow`, `BusinessSwitcherModal`, `OwnerSwitcherModal`, `CodeBadge`. Add Calendar Month Grid, Donut/Bar/Line SVG charts, Split rows, and FAB. |
| `navigation/*` (`RootNavigator`, `WorkspaceShellScreen`, `BottomTabBar`) | `[RECOMMENDATION]` | Reuse pattern | Replace `Home/Money/Team/Reports/More` tabs with `Home/Transactions/Calendar/Analysis/More`; remove Owner/Business switchers & `TenantIsolationError` session guards. |
| `features/{owner,business,employees,attendance,salary,payroll,advances}/*` | `[GAP]` (Out of Scope) | **Do NOT reuse** | Business/payroll domain is explicitly out of scope (`OOS-003`). |

---

## 5. Missing Capabilities & Technical Risks (`[GAP]`)

| ID | Finding | Tag | Impact & Required Action |
|---|---|---|---|
| `RSK-FND-01` | RUVILO `app.json` (`platforms: ["android"]`) & all 3 custom plugins are Android-only | `[GAP]` | Resolve `OD-005` before Step 03/04; iOS requires Apple keychain/SQLCipher verification, iOS OAuth PKCE, and screen-privacy overlay. |
| `RSK-FND-02` | `DarkLedgerTokens` uses `#3B82F6` blue accent vs Finzera purple mockups | `[GAP]` | Update dark theme tokens (`OD-003`). |
| `RSK-FND-03` | No local notification library (`expo-notifications`) in `package.json` | `[GAP]` | Evaluate & integrate SDK 55 compatible notification library (`OD-008`). |
| `RSK-FND-04` | No Donut/Bar/Line chart components or XLSX import/export in RUVILO | `[GAP]` | Design `react-native-svg` Donut/Bar/Line charts + evaluate Hermes-safe XLSX package (`OD-014`). |
| `RSK-FND-05` | `container.ts` is a 572-line single-file DI container | `[RECOMMENDATION]` | Modularize Finzera's DI factory into `databaseContainer`, `ledgerContainer`, `platformContainer`. |
| `RSK-FND-06` | `ApplicationSettingsRepository.ts` lacks `'system'` theme mode (though `DatabaseProvider.tsx` *does* hydrate `themeMode` on boot) | `[VERIFIED FACT]` / `[GAP]` | Extend `themeModeSchema` to `'light' \| 'dark' \| 'system'` and subscribe to `Appearance.getColorScheme()`. |
| `RSK-FND-07` | RUVILO `TenantScope` / `owner_id` / `business_id` columns permeate repositories & session store | `[VERIFIED FACT]` | Strip multi-tenant scaffolding cleanly so Finzera stays a pure single-user personal finance ledger. |
