# Backup & Restore Architecture — Finzera

> **Document ID:** `DOC-ARC-007`  
> **Reference Baseline:** `D:\learning\RUVILO` (`RunBackupPipeline.ts`, `ExecuteDriveRestoreUseCase.ts`, `ChunkedArchiveFormat.ts`, `RestoreStateStore.ts`, `GoogleDriveAppDataClient.ts`)  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Design Principles

1. **Zero-Knowledge Encryption:** Neither Google nor local file pickers can read Finzera backups. Backups are encrypted client-side before leaving the app sandbox.
2. **Consistent Database Snapshots:** Backups never copy a live WAL-mode `.db` file blindly; they execute `VACUUM INTO '<snapshot_path>'` inside SQLite to produce a single-file, transactionally consistent snapshot.
3. **Low-Memory Streaming:** Archives use chunked streaming compression + AES-256-GCM encryption (`ChunkedArchiveFormat`) so multi-megabyte backups with receipt attachments fit comfortably in mobile RAM (`<= 32 MiB` heap spike).
4. **Crash-Safe Atomic Restore:** An interrupted restore never bricks the device database—every restore writes a verified pre-restore safety snapshot and a persistent `restore_state.json` rollback marker.

---

## 2. Encrypted Archive Format (`.fzbak`, Adapted from RUVILO `RVBAK2`)

| Component | Specification | Purpose |
|---|---|---|
| **Archive Header** | Magic (`FZBAK1` / versioned), KDF salt (`16` bytes, `APPROVED_SALT_BYTES`), PBKDF2 iterations (`600,000`, `APPROVED_KDF_ITERATIONS`), DEK wrapped with KEK (AES-256-GCM) | Allows password verification before decrypting payload; separates user passphrase (KEK) from random 256-bit Data Encryption Key (DEK). |
| **Payload Stream** | Chunked `fflate` DEFLATE/ZIP stream -> per-chunk AES-256-GCM with unique nonce + chunk-index AAD + 16-byte GCM authentication tag | Prevents chunk reordering, truncation, or tampering; allows streaming decryption without buffering whole file. |
| **Archive Contents** | `database.sqlite` (decrypted consistent snapshot re-encrypted at rest on restore into device SQLCipher), `manifest.json` (appVersion, schemaVersion, createdAtUtc, counts, SHA-256 checksums), optional `attachments/<id>.<ext>` | Self-describing portable archive across devices and future schema versions. |

---

## 3. Backup Pipeline Flow (Drive & Local)

```mermaid
flowchart LR
    T["Manual / Auto Trigger"] --> C1["Check Recovery Credentials & Network/WiFi Policy"]
    C1 --> C2["VACUUM INTO consistent snapshot in staging cache"]
    C2 --> C3["Collect manifest metadata + optional verified attachments"]
    C3 --> C4["Stream compress + AES-256-GCM encrypt to .fzbak"]
    C4 --> C5{"Destination?"}
    C5 -->|Google Drive| D1["Verify non-SQLite magic + Resumable 1 MiB chunk upload to appDataFolder"]
    C5 -->|Local File| L1["Export .fzbak via OS Share / Document Saver"]
    D1 --> H["Record SUCCEEDED / FAILED in backup_history & clean staging"]
    L1 --> H
```

- **Automatic Scheduled Backups:** Uses `expo-background-task` + `expo-task-manager` (Android WorkManager). Checks `lastLocalMutationUtc` vs last backup timestamp (`SKIPPED_NO_CHANGES` if unchanged), connectivity (`DEFERRED_OFFLINE`), and Wi-Fi-only preference (`DEFERRED_WIFI_ONLY`). Uses wrapped recovery key stored in `expo-secure-store` (`BackupCredentialVaultService` pattern).
- **Important Constraint:** OS background schedulers are best-effort; UI must clearly label scheduled time as a preferred cadence window rather than guaranteed exact-minute execution (`OD-008`/WorkManager).

---

## 4. Crash-Safe Atomic Restore Protocol (`RestoreStateStore`)

1. **Authenticate & Fetch:** Connect Drive (or pick local `.fzbak` file) -> download to `finzera_restore_staging`.
2. **Verify & Preview:** Prompt user for Recovery Passphrase -> derive KEK -> unwrap DEK -> decrypt `manifest.json` & verify GCM tags -> display **Restore Preview** (backup date, size, accounts count, transactions count, attachments count).
3. **Confirm & Arm Safety Rollback:**
   - Export live DB snapshot via `VACUUM INTO` into `Paths.document/finzera_safety/safety.db`.
   - Write `Paths.document/restore_state.json` containing `{ safetyDbPath, targetArchiveName, startedAtUtc, checksumSha256 }`.
4. **Swap & Migrate:**
   - Pause background backup executor & close live SQLCipher connection.
   - Replace live DB bytes (re-encrypting with device's SQLCipher key via `sqlcipher_export` or clean import) and stage restored attachments.
   - Re-open SQLCipher DB and run `MigrationRunner.runPendingMigrations()` (so older backup schemas e.g. v1 restore cleanly into v3 app) + `PRAGMA foreign_key_check`.
5. **Reinitialize Session & Disarm:**
   - Reload `AppContainer` & reset `useSessionStore` + navigation stack to `Home`.
   - Delete `restore_state.json` and safety snapshot.
6. **Crash Recovery on Startup:** If `initializeAppContainer()` detects `restore_state.json` on next boot (meaning the app crashed mid-swap), it **automatically restores the verified `safety.db`**, cleans up partial files, sets `rolledBackOnStartup = true`, and surfaces a clear notification / diagnostics link (`SCR-044`).

---

## PHASE-08 Implemented Components

- **Envelope & Crypto (`ChunkedArchiveFormat.ts`):** Binary `FZBAK1` format (`PASSPHRASE` + `RECOVERY_KEY` DEK slots wrapped under `600,000`-iteration PBKDF2-HMAC-SHA256 + AES-256-GCM 1 MiB chunk records with `deriveChunkIv96` & `buildChunkAad`).
- **Archive Safety (`ZipArchiveService.ts` + `BackupManifestPolicy.ts`):** `fflate` ZIP pack/unpack enforcing path traversal blocking, Unix symlink rejection, 256 MiB / 2,048-entry ZIP-bomb caps, and manifest schema compatibility checks.
- **Pipeline, Scheduler & Atomic Restore:** `RunBackupPipeline.ts`, `AutoBackupScheduler.ts` (`expo-background-task` WorkManager + `SKIPPED_NO_CHANGES` / `DEFERRED_OFFLINE` / `DEFERRED_WIFI_ONLY`), `GoogleDriveAppDataClient.ts`, `ExecuteRestoreUseCase.ts` (`PRAGMA rekey` cross-device key alignment + `RestoreStateStore` safety rollback).
- **Portability & Audit (`ImportExportScreen.tsx`):** `GuidedImportUseCase.ts` (`CSV`/`XLSX`/`JSON` + `import_history`) and `FilteredExportUseCase.ts` (`CSV`/`XLSX`/`JSON`/`PDF` + optional receipt attachments ZIP with `OD-P7-04` masking).
