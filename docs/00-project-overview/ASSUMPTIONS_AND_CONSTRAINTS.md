# Assumptions and Constraints — Finzera

> **Document ID:** `DOC-OVR-004`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Key Assumptions

| ID | Category | Assumption | Impact if Invalidated | Status |
|---|---|---|---|---|
| `ASM-001` | Source Completeness | External Source B `.txt` files (`Expense App Specification.txt`, `Personal Finance UI UX List.txt`, `Personal Finance Features List.txt`, etc.) were not in the workspace; the Master Prompt + 20 unique reference images + RUVILO foundation represent the complete baseline until Source B is supplied. | When Source B files are provided, a delta reconciliation against `REQUIREMENTS_TRACEABILITY.md` will be needed (`OD-001`). | ASSUMED |
| `ASM-002` | User Model | Finzera v1 serves a **single local user** per app installation (no multi-tenant owner/business switching). | Schema & session state would need `owner_id`/`workspace_id` isolation if multi-profile ledgers are later requested. | ASSUMED |
| `ASM-003` | Primary Currency | Each Finzera installation has one primary display/reporting currency (default `INR`, selectable during onboarding/settings). Per-account foreign currency with static/manual conversion or single-currency enforcement is tracked in `OD-011`. | Multi-currency reporting across accounts requires FX rate snapshots per transaction. | ASSUMED |
| `ASM-004` | Calendar & Timezone | Transaction timestamps store both local business date/time (`YYYY-MM-DD`, `HH:mm` or local ISO) for calendar grouping and UTC timestamp (`created_at_utc`, `updated_at_utc`) for audit/sync ordering, preventing midnight timezone shifts. | Storing UTC-only dates causes late-night transactions to appear on the wrong calendar day when traveling. | ASSUMED (from RUVILO `BusinessDate.ts`) |
| `ASM-005` | Minor Units Precision | Currencies use 0–4 decimal places (`minor_units` stored per currency, default 2 for `INR`/`USD`/`EUR`/`GBP`), and all calculations use JavaScript safe integers (`<= 9,007,199,254,740,991`) or `BigInt` for intermediate ratios. | Currencies with high nominal values (e.g., IDR/VND) stay well within 53-bit safe integer limits (~9 quadrillion). | CONFIRMED |
| `ASM-006` | Offline-First Storage | Device internal storage has sufficient capacity for SQLite DB + compressed receipt attachments (capped at 15 MiB per file, matching RUVILO's `MAX_ATTACHMENT_SIZE_BYTES`). | Large PDF/image imports require downscaling or size validation errors. | ASSUMED |
| `ASM-007` | Google Drive Scope | Users who enable cloud backup have a Google account and Google Play Services (Android) / standard OAuth (iOS if enabled) and grant `drive.appdata` scope only. | Devices without Play Services (e.g., de-Googled Android) fall back to encrypted local backup files. | ASSUMED (from RUVILO `ADR-010`) |

---

## 2. Technical, Business & Platform Constraints

| ID | Category | Constraint | Source |
|---|---|---|---|
| `CON-001` | Architectural | **No Mandatory Backend:** Core application must function 100% offline with zero required remote APIs. | Master Prompt (`CONFIRMED`) |
| `CON-002` | Financial Data | **No Floating-Point Money:** Monetary amounts must be stored and calculated strictly in integer minor currency units (`INTEGER` in SQLite, branded integer / `BigInt` in TypeScript). | Master Prompt (`CONFIRMED`) |
| `CON-003` | Tech Foundation | **React Native + Expo + TypeScript:** Target codebase must align with RUVILO's verified React Native `0.83.10`, Expo SDK `55.0.32`, React `19.2.0`, TypeScript `~5.9.2` strict mode. | RUVILO `package.json` (`CONFIRMED`) |
| `CON-004` | Security / Crypto | **Native Crypto & SQLCipher Only:** No pure-JS AES/PBKDF2 fallbacks; must fail closed if native `react-native-quick-crypto` or SQLCipher (`PRAGMA cipher_version`) is unavailable. | RUVILO `ADR-003`, `ADR-011` (`PROPOSED`) |
| `CON-005` | Transaction Safety | **Serialized `BEGIN IMMEDIATE` Transactions:** Do not use `expo-sqlite`'s `withExclusiveTransactionAsync()` with SQLCipher because it spawns un-keyed connections; use serialized single-connection `TransactionManager`. | RUVILO `TransactionManager.ts` (`ADR-004`, `CONFIRMED` technical constraint) |
| `CON-006` | Platform Readiness | **Android First in RUVILO:** RUVILO's `app.json` and custom config plugins (`withFlagSecure`, `withGoogleDriveAuth`, `withSqlCipherOpenSsl`) target **Android only** (`platforms: ["android"]`). Supporting iOS requires iOS equivalents for Drive OAuth, Privacy Screen overlay, and Keychain/SQLCipher verification (`OD-005`). | RUVILO `app.json` (`CONFIRMED` constraint) |
| `CON-007` | Scope Boundary (Step 01) | **Documentation Only:** No React Native source files, components, database code, or RUVILO modifications may occur during Step 01. | Master Prompt (`CONFIRMED`) |
| `CON-008` | Historical Integrity | Archived accounts, archived categories, and deleted/reversed records must never corrupt historical balances, reports, or foreign keys. | Master Prompt (`CONFIRMED`) |

---

## 3. External Dependencies

| Dependency | Purpose | Risk / Mitigation |
|---|---|---|
| `expo-sqlite` (`55.0.20`, `useSQLCipher: true`) | Encrypted local relational storage + `VACUUM INTO` consistent snapshots | Requires custom OpenSSL Prefab extraction plugin (`withSqlCipherOpenSsl.js`) on Android so `libcrypto.so` is packaged in Debug & Release APKs. |
| `react-native-quick-crypto` + `react-native-nitro-modules` | JSI native PBKDF2-HMAC-SHA256, SHA-256, AES-256-GCM, CSPRNG | Must verify Nitro module ABI compatibility during any Expo SDK upgrade. |
| `expo-secure-store` | Hardware-backed Keystore/Keychain storage for DB master key, PIN salt/hash, OAuth tokens | Fails closed if device has corrupted keystore; user must rely on encrypted backup recovery passphrase. |
| Google Play Services Auth + Drive v3 REST API (`drive.appdata`) | Passwordless/client-secret-free Android OAuth & hidden app-folder backup upload/download | Requires matching Android package ID + SHA-1 fingerprint in Google Cloud Console (`DEVELOPER_ERROR 10` otherwise). |
| `expo-local-authentication` | Fingerprint / Face ID biometric prompt | Gracefully falls back to App PIN when biometric hardware is absent or un-enrolled. |
| `expo-background-task` + `expo-task-manager` | Best-effort periodic Android WorkManager backup & reminder checks | OS Doze/battery optimization may delay exact wall-clock timing; never promise exact minute execution. |
| Local Notification Library (`TBD`, e.g., `expo-notifications`) | Scheduled local alerts for bills, budgets, credit card due dates | **Not present in RUVILO** (`OD-008`); must be evaluated for Expo SDK 55 Android/iOS compatibility before Step 03. |
| Charting / Export Libraries (`TBD`) | Donut/Bar/Line charts (`Analysis` tab) & PDF/CSV/XLSX export | RUVILO uses custom SVG (`react-native-svg`) + `ReportChartCard` + `expo-print` (PDF) + CSV/HTML. XLSX export needs evaluation (`OD-014`). |
