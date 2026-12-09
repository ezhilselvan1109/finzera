# Technical Architecture — Finzera

> **Document ID:** `DOC-ARC-001`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Architectural Philosophy

Finzera is engineered around five non-negotiable technical pillars:
1. **Local-First & Offline-First:** The on-device SQLite/SQLCipher database is the single source of truth. Every feature operates offline with zero remote Finzera backend.
2. **Exact Integer Accounting:** Zero floating-point numbers touch currency storage, business rules, or report aggregations.
3. **Defense-in-Depth Privacy:** Encrypted database at rest (`SQLCipher`), hardware Keystore key custody (`expo-secure-store`), constant-time PIN + Biometrics, Android `FLAG_SECURE`, and zero-knowledge client-encrypted backups.
4. **Pure-Domain Isolation:** Financial business rules live in framework-free TypeScript (`src/**/domain/`) enforced by ESLint, enabling fast deterministic unit tests.
5. **Proven Expo / RN Baseline:** Aligned with the owner's verified RUVILO reference stack (`Expo SDK 55`, `React Native 0.83`, `React 19.2`, `TypeScript 5.9`).

---

## 2. Recommended Technology Stack (Evaluated Against RUVILO & Prompt Spec)

| Concern | Original Spec Mention | RUVILO Reference Reality | Finzera Step 01 Recommendation | Governance Status |
|---|---|---|---|---|
| **Mobile Framework** | React Native + TypeScript | Expo SDK `55.0.32` (bare/prebuild workflow), RN `0.83.10`, React `19.2.0`, TS `~5.9.2` (`strict: true`) | **Adopt Expo SDK 55 + RN 0.83 + TS 5.9** (with custom native plugins) | PROPOSED (Aligned with RUVILO) |
| **Target Platforms** | Android & iOS | Android only (`platforms: ["android"]`) | **Android v1 confirmed**; iOS parity gated on plugin decision | PENDING APPROVAL (`OD-005`) |
| **Navigation** | React Navigation | `@react-navigation/native` `7.x` + `native-stack` + custom `BottomTabBar` | **Adopt React Navigation 7 Native Stack + 5-Tab `WorkspaceShell`** | PROPOSED (Aligned with RUVILO) |
| **State Management** | Zustand | Zustand `5.1.0` (session/lock/DB status only) | **Adopt Zustand 5** for ephemeral app/session/filter UI state; SQLite repositories for domain truth | PROPOSED (Aligned with RUVILO) |
| **Database & ORM** | SQLite + Drizzle ORM or Typed Repositories | `expo-sqlite` `55.0.20` (`useSQLCipher: true`) + **Hand-written Typed Repositories** + `TransactionManager` (No Drizzle) | **Adopt Typed Repositories + `TransactionManager` (`BEGIN IMMEDIATE`)** over Drizzle to preserve exact SQLCipher `PRAGMA key` & migration control | PENDING APPROVAL (`OD-006`) |
| **Forms & Validation** | React Hook Form + Zod | Controlled React state + `zod ^4.6.7` | **Zod 4 (Confirmed)**; evaluate React Hook Form vs controlled state + `CurrencyInput` | PENDING APPROVAL (`OD-007`) |
| **Cryptography** | Native crypto | `react-native-quick-crypto` + `react-native-nitro-modules` + `fflate` | **Adopt RUVILO JSI QuickCrypto + `fflate` streaming** (fail-closed, zero JS fallback) | PROPOSED (Aligned with RUVILO) |
| **Secure Storage & Biometrics** | Secure storage | `expo-secure-store` + `expo-local-authentication` + `withFlagSecure.js` | **Adopt RUVILO SecureStore + Biometrics + `FLAG_SECURE`** | PROPOSED (Aligned with RUVILO) |
| **Google Drive Backup** | Google Drive API | Native Android Play Services `withGoogleDriveAuth.js` + `GoogleDriveAppDataClient.ts` (`drive.appdata`) | **Adopt RUVILO `appDataFolder` resumable client** | PROPOSED (Aligned with RUVILO) |
| **Local Notifications** | Local notifications | *Not present in RUVILO* | Evaluate `expo-notifications` (SDK 55 compatible) for local scheduled alerts | PENDING APPROVAL (`OD-008`) |
| **Charts & File Export/Import** | Charts, PDF/XLSX/CSV | Custom `react-native-svg` (`ReportChartCard`), `expo-print` (PDF), CSV/HTML | Custom `react-native-svg` Donut/Bar/Line charts + `expo-print` (PDF) + CSV/JSON + Hermes-safe XLSX lib | PENDING APPROVAL (`OD-014`) |

---

## 3. High-Level System Architecture Diagram

```mermaid
flowchart TB
    subgraph UI["Presentation Layer (React Native + Theme Tokens)"]
        SCREENS["Screens & Bottom Sheets"]
        SHELL["WorkspaceShell (5 Tabs) + RootNavigator"]
        LOCK["AppLockOverlay"]
    end

    subgraph STATE["State & DI Composition"]
        ZUSTAND["Zustand SessionStore (Lock, DB Status, Active Tab, Preferences Cache)"]
        CONTAINER["Modular AppContainer (DI Wiring)"]
    end

    subgraph APP["Application & Domain Layer (Framework-Free TS)"]
        UC["Use Cases (Transactions, Accounts, Budgets, Scheduled, Debts, Backup, Import/Export)"]
        POL["Pure Domain Policies (Financial Rules, Minor-Unit Math, Recurrence, Insights)"]
    end

    subgraph DATA["Persistence & Infrastructure Layer"]
        REPOS["Typed SQLite Repositories + Query Repositories"]
        TXM["TransactionManager (Serialized BEGIN IMMEDIATE)"]
        SQLITE["ExpoSQLiteClient + SQLCipher AES-256"]
        FS["ExpoFileSystemAdapter (Receipts, Staging, Safety Snapshot)"]
        CRYPTO["QuickCryptoProvider (AES-256-GCM, PBKDF2, SHA-256)"]
        SEC["SecureStorage + Biometrics + FLAG_SECURE"]
        DRIVE["GoogleDriveAppDataClient (drive.appdata)"]
        NOTIF["Local Notification Scheduler + WorkManager"]
    end

    SCREENS --> ZUSTAND
    SCREENS --> CONTAINER
    SHELL --> SCREENS
    LOCK --> ZUSTAND
    CONTAINER --> UC
    UC --> POL
    UC --> REPOS
    UC --> TXM
    REPOS --> SQLITE
    TXM --> SQLITE
    UC --> FS
    UC --> CRYPTO
    UC --> SEC
    UC --> DRIVE
    UC --> NOTIF
```

---

## 4. Platform & Build Architecture

- **Expo Prebuild (CNG) + Custom Config Plugins:** Following RUVILO, native Android customizations live deterministically in `plugins/` so `npx expo prebuild --clean` regenerates `android/` cleanly:
  1. `withSqlCipherOpenSsl.js`: Extracts `libcrypto.so` from `io.github.ronickg:openssl:3.3.2-1` Prefab AAR into `jniLibs` for Debug & Release ABIs.
  2. `withFlagSecure.js`: Registers `FinzeraFlagSecure` Kotlin native module toggling `WindowManager.LayoutParams.FLAG_SECURE`.
  3. `withGoogleDriveAuth.js`: Registers `FinzeraGoogleAuth` Kotlin native module using Google Play Services `Identity.getAuthorizationClient(activity)` strictly for `drive.appdata`.
- **Android Manifest Privacy:** `android.allowBackup: false` prevents unencrypted Android ADB/cloud auto-backup of app private files.
