# Software Requirements Specification (SRS) — Finzera

> **Document ID:** `DOC-REQ-003`  
> **Standard Alignment:** IEEE 830 / ISO/IEC/IEEE 29148 Style  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Introduction

### 1.1 Purpose
This SRS defines the software system boundaries, external interfaces, operational modes, data invariants, security specifications, and quality constraints for the **Finzera** mobile application.

### 1.2 Scope
Finzera is a standalone mobile application (React Native / Expo) executing locally on user devices with encrypted SQLite/SQLCipher storage and optional user-controlled Google Drive `appDataFolder` backup.

---

## 2. Overall Description

### 2.1 Product Perspective
```
+-------------------------------------------------------------------+
|                        User Mobile Device                         |
|                                                                   |
|  +-----------------------+     +-------------------------------+  |
|  | Presentation (RN/TSX) | --> | Use-Cases & Domain Policies   |  |
|  +-----------------------+     +-------------------------------+  |
|             |                                  |                  |
|             v                                  v                  |
|  +-----------------------+     +-------------------------------+  |
|  | Zustand Session Store |     | Typed Repositories + TxMgr    |  |
|  +-----------------------+     +-------------------------------+  |
|                                                |                  |
|  +-----------------------+     +-------------------------------+  |
|  | SecureStore / Biometric|    | SQLCipher Encrypted SQLite    |  |
|  +-----------------------+     +-------------------------------+  |
|                                                |                  |
+------------------------------------------------|------------------+
                                                 | Optional TLS 1.2+
                                                 v
                                 +-------------------------------+
                                 | Google Drive appDataFolder    |
                                 | (Client-Encrypted .fzbak)     |
                                 +-------------------------------+
```

### 2.2 Operating Environment
- **Primary OS Target (Confirmed via RUVILO):** Android (API 26+ recommended; Expo SDK 55 / RN 0.83).
- **Secondary OS Target (Pending Approval `OD-005`):** iOS (requires dedicated native config/testing for Drive OAuth, SQLCipher packaging, and screenshot privacy).
- **Network Dependency:** Optional; required solely for Google Drive backup upload/list/download/revoke.

---

## 3. External Interface Requirements

### 3.1 User Interfaces
- Touch-first portrait mobile UI (`minTouchTargetDp = 48` per RUVILO tokens).
- 5-tab bottom navigation (`Home`, `Transactions`, `Calendar`, `Analysis`, `More`) + native stack detail/form screens + modal bottom sheets.
- Full Light & Dark theme support (`useAppTheme()`), tabular numerals (`tabular-nums`) for all monetary figures.

### 3.2 Hardware & OS Interfaces
- **Hardware Keystore / Keychain:** Accessed via `expo-secure-store` for 256-bit SQLCipher master key, PIN verifier salt/hash, OAuth tokens, and backup recovery credential wrapping.
- **Biometric Sensors:** Fingerprint / Face ID via `expo-local-authentication`.
- **Camera / Media Picker / Document Picker:** Receipt attachment ingestion into app-private sandboxed directory (`Paths.document/attachments`).
- **Display Privacy:** Android `WindowManager.LayoutParams.FLAG_SECURE` via native module (`withFlagSecure` plugin).
- **Background Scheduler:** Android Jetpack WorkManager via `expo-background-task` + `expo-task-manager`.
- **Local Notifications:** OS notification center channel for budget, bill, card, and debt reminders (`OD-008`).

### 3.3 Software & External API Interfaces
- **Google Play Services Auth (`Identity.getAuthorizationClient`) & Drive v3 REST API:** Strictly scoped to `https://www.googleapis.com/auth/drive.appdata` using resumable 1 MiB chunk uploads (`DRIVE_RESUMABLE_UPLOAD_URL`) and `appDataFolder` file listing/downloading.

---

## 4. System Data & Financial Integrity Constraints

1. **Integer Minor Units:** Every currency field in SQLite uses `INTEGER` representing minor units (`10^minor_units`). Floating-point `REAL` columns are prohibited for monetary amounts.
2. **Foreign Key Enforcement:** Every DB connection executes `PRAGMA foreign_keys = ON` and `PRAGMA journal_mode = WAL`.
3. **Key Verification on Open:** Every encrypted connection verifies `PRAGMA cipher_version` and reads `sqlite_master` immediately after `PRAGMA key`.
4. **Atomic Multi-Table Mutations:** Every write spanning multiple rows/tables (e.g., transaction + account balance update, split children, debt repayment, edit reversal) executes inside `TransactionManager.runInTransaction` (`BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK`).
5. **No Secret Leakage:** `Logger` must automatically redact `PRAGMA key`, bearer tokens, PINs, passphrases, and key hex values.

---

## 5. Verification Matrix Reference

- Functional Details: [FUNCTIONAL_REQUIREMENTS.md](./FUNCTIONAL_REQUIREMENTS.md)
- Non-Functional Thresholds: [NON_FUNCTIONAL_REQUIREMENTS.md](./NON_FUNCTIONAL_REQUIREMENTS.md)
- Verifiable Acceptance Criteria: [ACCEPTANCE_CRITERIA.md](./ACCEPTANCE_CRITERIA.md)
