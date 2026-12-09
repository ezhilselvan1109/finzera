# Foundation Analysis — RUVILO Reference Project

> **Document ID:** `DOC-ARC-009`  
> **Reference Project Path:** `D:\learning\RUVILO`  
> **Assessment Status:** **ANALYZED** (Read-only inspection completed; zero files modified in RUVILO)  
> **Last Updated:** 2026-12-09  

---

## 1. Executive Summary

`D:\learning\RUVILO` is a production-grade **Expo SDK 55 / React Native 0.83 / TypeScript 5.9** local-first financial & business operations mobile application built by the same project owner. Inspecting its actual codebase (`src/`, `plugins/`, `tests/`, `docs/`, `package.json`, `tsconfig.json`, `app.json`, `eslint.config.mjs`, `jest.config.js`) confirms that **approximately 70% of Finzera's non-business infrastructure, security, SQLCipher database plumbing, design-token architecture, shared UI primitives, and encrypted Google Drive backup/restore pipeline already exist in proven, tested form inside RUVILO.**

However, RUVILO cannot be copied blindly:
1. Its **business domain** is multi-owner / multi-business payroll, attendance, and staff advances (out of scope for Finzera).
2. It targets **Android only** (`platforms: ["android"]`), with Android-specific Kotlin config plugins.
3. Several Finzera-specific capabilities (local notifications, CSV/XLSX import, XLSX export, Donut/Line SVG charts, split expenses, credit card billing cycles, budgets, scheduled recurring engine) are absent and must be designed cleanly.

---

## 2. Existing Technology Stack (Verified from `package.json` & Configs)

| Category | Observed Package / Version | Verification Source | Notes for Finzera |
|---|---|---|---|
| **Core Runtime** | `expo: "55.0.32"`, `react: "19.2.0"`, `react-native: "0.83.10"`, `newArchEnabled: true` | `package.json`, `app.json` | Modern New Architecture RN baseline |
| **TypeScript** | `typescript: "~5.9.2"`, `strict: true`, `noImplicitAny: true`, `noUnusedLocals: true`, `noUnusedParameters: true` | `tsconfig.json` | Path aliases `@app/*`, `@core/*`, `@database/*`, `@infra/*`, `@features/*`, `@shared/*`, `@theme/*`, `@navigation/*` |
| **Navigation** | `@react-navigation/native: "^7.5.2"`, `@react-navigation/native-stack: "^7.21.1"`, `react-native-screens`, `react-native-safe-area-context` | `package.json`, `RootNavigator.tsx` | Single root Native Stack + custom `WorkspaceShellScreen` & `BottomTabBar` |
| **State Management** | `zustand: "^5.1.0"` | `package.json`, `SessionStore.ts` | Used strictly for ephemeral session/lock/DB-readiness state; NOT used as a giant entity cache |
| **Validation** | `zod: "^4.6.7"` | `package.json`, `commonSchemas.ts` | Combined with pure TypeScript domain policies |
| **Form Handling** | Controlled React component state + custom `CurrencyInput` / `AppInput` + Zod | `package.json` (No `react-hook-form` installed) | Diverges from original Finzera spec recommendation (`OD-007`) |
| **Database & Encryption** | `expo-sqlite: "55.0.20"` (`useSQLCipher: true`), custom `withSqlCipherOpenSsl.js` plugin | `app.json`, `ExpoSQLiteClient.ts` | Hand-written typed repositories + serialized `TransactionManager` (No Drizzle ORM, `OD-006`) |
| **Native Cryptography** | `react-native-quick-crypto: "1.1.10"`, `react-native-nitro-modules: "0.37.2"`, `react-native-quick-base64: "3.0.3"`, `expo-crypto: "~55.0.19"` | `package.json`, `QuickCryptoProvider.ts` | JSI native AES-256-GCM, PBKDF2-HMAC-SHA256, SHA-256, CSPRNG |
| **Secure Storage & Auth** | `expo-secure-store: "55.0.18"`, `expo-local-authentication: "~55.0.18"` | `package.json`, `SecureStorageService.ts`, `BiometricAuthService.ts` | Keystore key custody + Fingerprint/Face ID |
| **Cloud Backup & Compression** | `fflate: "^0.8.3"`, `expo-file-system: "55.0.26"`, `expo-network`, `expo-background-task`, `expo-task-manager`, `expo-auth-session`, `expo-web-browser`, custom `withGoogleDriveAuth.js` | `package.json`, `plugins/withGoogleDriveAuth.js`, `GoogleDriveAppDataClient.ts` | Native Play Services `drive.appdata` OAuth + streaming chunked `.rvbak2` AES-256-GCM |
| **UI, Charts & Export** | `react-native-svg: "15.15.3"`, `expo-linear-gradient: "~55.0.18"`, `expo-print: "~55.0.19"`, `expo-sharing: "~55.0.25"` | `package.json`, `AppIcon.tsx`, `ReportChartCard.tsx` | Custom SVG icon set; PDF via `expo-print`; horizontal bar charts only |
| **Linting & Testing** | `eslint: "^9.39.0"`, `typescript-eslint: "^8.74.0"`, `jest: "29.7.0"`, `ts-jest: "^29.4.15"` | `eslint.config.mjs`, `jest.config.js` | Enforces clean-layer boundaries via `no-restricted-imports`; Node SQLite test helper |

---

## 3. Project Structure & Architectural Patterns Observed

RUVILO uses a disciplined **Feature-Based Clean Modular Architecture** (`src/`):
- `src/app/` — Composition root (`container.ts` manual Dependency Injection), `App.tsx` (`SafeAreaProvider -> ThemeProvider -> ErrorBoundary -> DatabaseProvider -> RootNavigator`).
- `src/core/` — Cross-cutting primitives:
  - `domain/MoneyPaise.ts` (Branded integer minor units + `roundHalfUpBigInt` using `BigInt`)
  - `domain/BusinessDate.ts` (Local `YYYY-MM-DD` vs UTC ISO separation)
  - `errors/AppError.ts` (Typed error hierarchy)
  - `logging/Logger.ts` (Automatic regex redaction of `PRAGMA key`, `Bearer` tokens, passphrases, DEKs)
  - `session/SessionStore.ts` & `SessionGuard.ts`
  - `validation/commonSchemas.ts`
- `src/database/` — `ExpoSQLiteClient.ts` (`VACUUM INTO`, `PRAGMA cipher_version`, WAL, FK checks), `KeyManager.ts`, `TransactionManager.ts` (serialized `BEGIN IMMEDIATE` queue avoiding `withExclusiveTransactionAsync`), `MigrationRunner.ts` (sequential `PRAGMA user_version` + pre-migration safety backup + `PRAGMA foreign_key_check`), `repositories/BaseRepository.ts`.
- `src/infrastructure/` — `crypto/` (`ChunkedArchiveFormat.ts`, `QuickCryptoProvider.ts`), `google-drive/` (`GoogleDriveAppDataClient.ts`, `NativeAndroidGoogleAuthClient.ts`, `SecureOAuthTokenStore.ts`), `security/` (`BiometricAuthService.ts`, `FlagSecureService.ts`, `SecureStorageService.ts`), `storage/` (`ExpoFileSystemAdapter.ts`, `RestoreStateStore.ts`).
- `src/features/<feature>/` — Strictly partitioned into `domain/` (pure TS), `repositories/`, `use-cases/`, `services/`, `components/`, `screens/`.
- `src/navigation/` — `RootNavigator.tsx`, `WorkspaceShellScreen.tsx`, `types.ts`.
- `src/theme/` — `tokens.ts` (`VioletLightTokens`, `DarkLedgerTokens`), `gradients.ts`, `theme.ts`.
- `src/shared/` — 36 reusable components (`AppButton`, `AppIcon`, `AppInput`, `AppSwitch`, `BottomSheetModal`, `BottomTabBar`, `ConfirmationModal`, `CurrencyInput`, `DatePickerField`, `EmptyState`, `ErrorBoundary`, `FilterChipGroup`, `GradientHeader`, `GradientSurface`, `IconButton`, `KeyValueRow`, `ListCard`, `LoadingScreen`, `LoadingSkeleton`, `MetricCard`, `PageSurface`, `ReportChartCard`, `SectionHeader`, `SegmentedControl`, `SelectDropdown`, `SettingsRow`, `StateBanner`, `StatusPill`, `ToastBanner`, `TransactionRow`), `uiFormatters.ts`, `AttachmentStoragePort.ts`, `uuid.ts`.
- `plugins/` — 3 idempotent Expo config plugins (`withSqlCipherOpenSsl.js`, `withFlagSecure.js`, `withGoogleDriveAuth.js`).

---

## 4. Reusable Components & Modules for Finzera

| Component / Module in RUVILO | Reuse Strategy for Finzera | Required Adaptation |
|---|---|---|
| `core/domain/MoneyPaise.ts` | **Reuse Pattern (Rename/Generalize)** | Generalize to `MoneyMinorUnits` supporting dynamic per-currency symbols/decimals & formatting preferences (`1,234.56` vs `1,23,456.00`). |
| `core/domain/BusinessDate.ts`, `AppError.ts`, `Logger.ts`, `commonSchemas.ts` | **Reuse Directly (Rebrand `[RUVILO]` -> `[Finzera]`)** | Remove `TenantScope.ts` (single-user app); keep local-date vs UTC separation. |
| `database/ExpoSQLiteClient.ts`, `KeyManager.ts`, `TransactionManager.ts`, `MigrationRunner.ts` | **Reuse Core Engine** | Rename DB filename (`finzera_prod.db`), SecureStore alias (`finzera_sqlite_master_key_v1`), pre-migration prefix; replace RUVILO migrations with Finzera schema. |
| `infrastructure/crypto/*`, `RestoreStateStore.ts`, `GoogleDriveAppDataClient.ts`, `NativeAndroidGoogleAuthClient.ts` | **Reuse Core Pipeline** | Update magic header / staging dirs (`RVBAK2` -> `FZBAK1` or keep compatible versioned header), add iOS OAuth transport if iOS approved (`OD-005`). |
| `infrastructure/security/*` + `features/settings/domain/AppPinPolicy.ts` | **Reuse Directly** | Rebrand plugin module names (`RuviloFlagSecure` -> `FinzeraFlagSecure`, `RuviloGoogleAuth` -> `FinzeraGoogleAuth`). |
| `features/income/services/AttachmentStorageService.ts` + `AttachmentStoragePort.ts` | **Reuse Pattern** | Remove `businessId` path scoping; organize under `attachments/<year>/<id>` + integrate with centralized Receipts Gallery (`Module 18`). |
| `theme/tokens.ts` + `theme/theme.ts` + `shared/components/*` | **Reuse UI Primitives (Selective)** | Reuse 31 generic UI components; **exclude** `AttendanceRow`, `EmployeeRow`, `BusinessSwitcherModal`, `OwnerSwitcherModal`, `CodeBadge`; update `DarkLedgerTokens` primary accent from Blue (`#3B82F6`) to Finzera Purple (`OD-003`). |
| `navigation/RootNavigator.tsx` + `WorkspaceShellScreen.tsx` + `BottomTabBar.tsx` | **Reuse Pattern** | Replace 5 tabs (`Home/Money/Team/Reports/More`) with Finzera's (`Home/Transactions/Calendar/Analysis/More`), remove Owner/Business switchers, add `floating + FAB` pattern. |
| `eslint.config.mjs` & `jest.config.js` | **Reuse Directly** | Keep exact domain-isolation & screen-isolation lint gates and Jest `ts-jest` node SQLite test harness. |

---

## 5. Compatibility Assessment & Missing Capabilities for Finzera

### 5.1 What RUVILO Solves Out-of-the-Box
- SQLCipher AES-256 + OpenSSL Prefab Android packaging issue (`expo-sqlite@55.0.20` missing `libcrypto.so` fixed by `withSqlCipherOpenSsl.js`).
- `withExclusiveTransactionAsync` un-keyed SQLCipher bug solved via `TransactionManager`.
- Passwordless/client-secret-free Android Google Drive `appDataFolder` auth (`withGoogleDriveAuth.js`).
- Crash-safe atomic backup restore with verified safety snapshot (`RestoreStateStore.ts`).
- Screen-capture / recents privacy (`withFlagSecure.js`).

### 5.2 Gaps & Missing Capabilities vs Finzera Requirements
1. **iOS Platform Gap (`CON-006`, `OD-005`):** `app.json` declares `platforms: ["android"]`. All 3 custom Expo plugins (`withFlagSecure`, `withGoogleDriveAuth`, `withSqlCipherOpenSsl`) target Android only. If iOS is in scope for v1, iOS privacy overlay (`UIApplicationWillResignActive`), iOS Google OAuth PKCE (`expo-auth-session`), and iOS `expo-sqlite` SQLCipher binary verification must be added.
2. **No Local Notifications Package (`OD-008`):** `package.json` has `expo-background-task` & `expo-task-manager`, but **no** `expo-notifications` (or Notifee) for Budget Alerts, Scheduled Bill Reminders, Credit Card Due Dates, Debt Due Dates, or Daily Expense Reminders.
3. **No React Hook Form (`OD-007`) & No Drizzle ORM (`OD-006`):** RUVILO uses controlled state + Zod + raw parameterized SQLite repositories. Adopting Drizzle or RHF would introduce new dependencies/patterns not present in RUVILO.
4. **No Donut / Bar / Line Chart Primitives:** RUVILO's `ReportChartCard.tsx` renders CSS/View horizontal progress bars only. Finzera's `Analysis` & `Reports` screens require a **Donut chart** (with center total), **Grouped Vertical Bar chart** (Income vs Expense), and **Line/Area Trend chart** (likely custom `react-native-svg` or `victory-native` / `react-native-gifted-charts`, `OD-014`).
5. **No Calendar Month Grid Component:** Finzera's `Calendar` tab requires a custom 7-column monthly grid with multi-dot indicators (`Income`, `Expense`, `Transfer`, `Scheduled`) and `week_starts_on` configurability.
6. **No Spreadsheet Import / XLSX Export:** RUVILO exports CSV/HTML/PDF (`expo-print`) only. Finzera requires **XLSX export** and **CSV/XLSX/JSON Import** with interactive column mapping & duplicate detection (`SCR-040`, `OD-014`).
7. **Theme & Domain Mismatch in Existing Tokens/Models:**
   - `DarkLedgerTokens.colors.primary` is `#3B82F6` (blue) instead of Finzera's purple (`OD-003`).
   - `AppIcon.tsx` lacks Finzera-specific icons (e.g., credit card, tag, goal trophy/target, bell, subscription, repeat/schedule, receipt, transfer arrows, category icons).
   - `WorkspaceShellScreen.tsx` & `SessionStore.ts` are coupled to `activeOwnerId` / `activeBusinessId` multi-tenancy, which must be stripped cleanly for Finzera's single-user model.

---

## 6. Technical Risks & Required Changes for Future Implementation

| Risk ID | Risk / Gap | Severity | Mitigation / Required Change |
|---|---|---|---|
| `RSK-FND-01` | Blindly copying RUVILO's multi-tenant `owner_id`/`business_id` columns & `SessionStore` | High | Strip multi-tenant abstractions completely when designing Finzera's single-user schema (`DATABASE_DESIGN.md`). |
| `RSK-FND-02` | `DarkLedgerTokens` blue accent clashing with Finzera purple brand UI | Medium | Update Finzera dark theme tokens to purple accent & gradient (`OD-003`). |
| `RSK-FND-03` | Android-only native plugins failing if iOS build is run prematurely | High | Decide iOS v1 vs v2 target upfront (`OD-005`) before scaffolding Step 04. |
| `RSK-FND-04` | Missing local notifications & XLSX/chart libraries in RUVILO | Medium | Evaluate `expo-notifications`, `xlsx`/`exceljs` (size & Hermes compatibility), and `react-native-svg` chart implementations (`OD-008`, `OD-014`). |
| `RSK-FND-05` | `app/container.ts` monolith growth (RUVILO's `container.ts` is 572 lines) | Low | Split Finzera DI container into modular composition factories (`coreContainer`, `ledgerContainer`, `backupContainer`) to preserve maintainability. |
| `RSK-FND-06` | `ThemeProvider` in RUVILO defaults `initialMode="light"` without reading persisted `app_settings` on boot | Medium | Hydrate persisted `themeMode` (`light` | `dark` | `system`) and `accentColor` from SQLite/SecureStore during bootstrap (`SCR-001`). |
