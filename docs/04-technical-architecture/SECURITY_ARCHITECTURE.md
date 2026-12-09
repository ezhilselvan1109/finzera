# Security Architecture — Finzera

> **Document ID:** `DOC-ARC-006`  
> **Reference Baseline:** `D:\learning\RUVILO` (`ADR-003`, `ADR-010`, `ADR-011`, `withFlagSecure.js`, `AppPinPolicy.ts`)  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Threat Model & Security Objectives

Finzera protects sensitive personal financial history on user-owned mobile devices against five primary threats:
1. **Raw File Extraction (Rooted Device / ADB Backup / Forensic Pull):** Mitigated via SQLCipher AES-256 database encryption + `allowBackup: false`.
2. **Casual Physical Access / Shoulder Surfing:** Mitigated via App Lock (4–6 digit PIN + Biometrics), Auto-Lock timeout, Hide Balances mode, and Android `FLAG_SECURE`.
3. **Brute-Force PIN Guessing:** Mitigated via PBKDF2-HMAC-SHA256 salting, constant-time verification, and exponential lockout throttling (`30s -> 300s`).
4. **Cloud Storage Compromise (Google Drive Account Breach):** Mitigated via zero-knowledge client-side AES-256-GCM encryption + hidden `appDataFolder` scope + upload plaintext guard.
5. **Log / Crash Dump Secret Leakage:** Mitigated via `Logger` regex/key sanitization and `ErrorBoundary` redaction.

---

## 2. Defense-in-Depth Controls

| Layer | Mechanism | Details & Source |
|---|---|---|
| **Database at Rest** | SQLCipher AES-256 (`expo-sqlite` `useSQLCipher: true` + `withSqlCipherOpenSsl.js`) | 256-bit random hex key generated via OS CSPRNG / OpenSSL `randomblob(32)`; verified via `PRAGMA cipher_version` + `sqlite_master` read on every open. Zero plaintext fallback. |
| **Key Custody** | `expo-secure-store` (Android Keystore / iOS Keychain) | Stores `finzera_sqlite_master_key_v1`, PIN PBKDF2 salt + verifier digest, Drive OAuth token state, and wrapped auto-backup recovery credential. SQLite settings repository enforces `FORBIDDEN_SECRET_PATTERNS` guard (`ApplicationSettingsRepository.ts`) blocking accidental plaintext secret storage in SQLite. |
| **App PIN** | 4–6 digit numeric PIN + PBKDF2-HMAC-SHA256 (`QuickCryptoProvider`) | Salt (16 bytes CSPRNG) + `600,000` iterations (`APPROVED_KDF_ITERATIONS` in RUVILO `CryptoService.ts`); verified via `constantTimeBytesEqual`. |
| **Lockout Policy** | Exponential cooldown (`AppPinPolicy.ts`) | Failures 1–4: `0s`; 5: `30s`; 6: `60s`; 7: `120s`; 8+: `300s` cap. Persisted across app restarts so killing app cannot bypass lockout. |
| **Biometric Auth** | `expo-local-authentication` (`BiometricAuthService.ts`) | Opt-in convenience unlock when PIN is configured; hardware changes or biometric lockout fall back cleanly to App PIN. |
| **Screen & Recents Privacy** | Android `WindowManager.LayoutParams.FLAG_SECURE` (`withFlagSecure.js`) | Blocks screenshots, screen recordings, and Recent Apps thumbnail leakage whenever `App Switcher Privacy` is enabled (and on App Lock screen). |
| **OAuth Least Privilege** | Native Google Play Services `AuthorizationClient` (`withGoogleDriveAuth.js`) | Requests ONLY `https://www.googleapis.com/auth/drive.appdata`. Zero `client_secret` in APK; zero `openid`/`email`/`profile` scopes needed. |
| **Log Sanitization** | `Logger.ts` + `ErrorBoundary.tsx` | Automatically replaces `PRAGMA key=...`, `Bearer ...`, and object keys matching `/(passphrase|password|pin|secret|token|key|dek|kek|cipher|recovery)/i` with `[REDACTED]`. |
| **Security Audit Log** | `security_events` table | Records `PIN_ENABLED`, `PIN_CHANGED`, `PIN_DISABLED`, `BIOMETRIC_ENABLED`, `UNLOCK_FAILED`, `LOCKOUT_TRIGGERED`, `BACKUP_KEY_UPDATED` for user inspection in `SCR-045`. |

---

## 3. Fail-Closed Security Guarantees

1. If `PRAGMA cipher_version` returns empty or `sqlite_master` read fails -> abort startup immediately and surface `SCR-044` Recovery Diagnostics; **never** open an unencrypted SQLite file.
2. If `QuickCryptoProvider` native JSI module fails to load -> throw `CryptoProviderNotConfiguredError`; **never** fall back to weak pure-JS crypto.
3. If a Drive upload buffer begins with `SQLite format 3\0` -> throw `SecurityError` and abort upload (`GoogleDriveAppDataClient.ts`).
