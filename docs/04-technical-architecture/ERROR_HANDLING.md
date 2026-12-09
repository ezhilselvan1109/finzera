# Error Handling Architecture — Finzera

> **Document ID:** `DOC-ARC-008`  
> **Reference Baseline:** `D:\learning\RUVILO` (`AppError.ts`, `Logger.ts`, `ErrorBoundary.tsx`)  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Typed Error Taxonomy

Adapted directly from RUVILO's `src/core/errors/AppError.ts` with Finzera domain additions:

| Error Class | Code | When Thrown | User-Facing Handling |
|---|---|---|---|
| `ValidationError` | `VALIDATION_ERROR` | Invalid input, negative/zero money, integer overflow, split mismatch, over-repayment | Inline form field error or contextual inline status banner |
| `DomainRuleError` | `DOMAIN_RULE_ERROR` | Violated accounting rule (e.g., `from === to` transfer, deleting parent expense with refunds, archived account mutation) | Clear modal/banner explaining business rule |
| `DatabaseError` | `DATABASE_ERROR` | SQLite failure, nested `TransactionManager` call, constraint failure | Rollback `BEGIN IMMEDIATE`; display safe retry message |
| `EncryptionKeyError` | `ENCRYPTION_KEY_ERROR` | Missing SQLCipher, invalid 64-hex key, wrong key decryption failure | Fail closed on boot; route to `SCR-044` Recovery Diagnostics |
| `MigrationError` | `MIGRATION_ERROR` | Schema version newer than app, migration gap, `PRAGMA foreign_key_check` failure | Abort migration (rollback tx); preserve pre-migration snapshot |
| `StorageError` | `STORAGE_ERROR` | Missing WAL mode, file I/O failure, oversized (`>15 MiB`) or missing receipt | Clean up staged cache files; show storage error prompt |
| `SecurityError` | `SECURITY_ERROR` | PIN lockout active, plaintext SQLite upload blocked, tampered token | Enforce lockout countdown or abort insecure action |
| `CryptoProviderNotConfiguredError` | `CRYPTO_PROVIDER_NOT_CONFIGURED` | Native QuickCrypto JSI failure | Fail closed without JS crypto fallback |
| `BackupError` | `BACKUP_ERROR` | Drive API 4xx/5xx, expired OAuth (`NEEDS_REAUTH`), offline manual trigger | Log `FAILED` in `backup_history`; offer Reconnect / Retry |
| `RestoreError` | `RESTORE_ERROR` | Wrong passphrase, AES-GCM tag mismatch, corrupt `.fzbak`, interrupted restore | Abort before touching live DB (or auto-rollback via safety copy) |

---

## 2. Error Propagation & Rollback Guarantees

1. **Use-Case Boundary Atomicity:** Every multi-step write wraps inside `TransactionManager.runInTransaction()`. Any exception inside the callback issues `ROLLBACK;` before propagating upward. If `ROLLBACK` itself throws, the original triggering error is preserved.
2. **File Staging Cleanup:** Attachment ingestion (`FR-RCP-001`) and backup/restore staging (`FR-BAK-001/002`) clean up orphaned cache/staging files in `finally` / `catch` blocks if DB commit fails.
3. **React `ErrorBoundary`:** Top-level `ErrorBoundary` catches unhandled render exceptions, sanitizes `error.message` through `redactText()`, and offers a safe `Retry` recovery UI (`ErrorBoundary.tsx`).
4. **Zero Secret Exposure:** `Logger` and UI error mappers never display raw stack traces containing SQL statements, `PRAGMA key`, bearer tokens, or passphrases to users or console logs.
