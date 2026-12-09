# Quality Gates — Finzera

> **Document ID:** `DOC-TST-004`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Stage-Gated Quality Criteria

### Gate 1 — Documentation & Governance Exit Gate (Step 01 -> Step 02)
- [x] All 37 documents generated under `docs/` without missing required sections.
- [x] RUVILO foundation (`D:\learning\RUVILO`) inspected & documented in `foundation-analysis.md` (**ANALYZED**).
- [x] All 20 unique reference images + 4 duplicates + 3 logo assets inspected and mapped in `REFERENCE_IMAGE_CATALOG.md`.
- [x] Missing Source B `.txt` files and all conflicting/open decisions (`OD-001..015`) explicitly logged without silent resolution.
- [ ] **Owner Sign-Off Required:** Review & resolve `OPEN_DECISIONS.md` (`OD-001..015`) before Step 02/03 implementation.

### Gate 2 — Per-PR / Pre-Merge Code Quality Gate (Future Implementation)
1. `npx tsc --noEmit` passes with `0` errors (`strict: true`, `noImplicitAny: true`).
2. `npm run lint` passes with `0` errors (pure-domain isolation, screen-repository isolation, zero `any`).
3. `npm test` (unit + integration + financial validation tests) passes `100%` with zero skipped assertions.
4. Zero `REAL` SQLite currency columns and zero floating-point financial math in `src/`.
5. Every multi-table mutation wrapped in `TransactionManager.runInTransaction()`.

### Gate 3 — Wave / Release Readiness Gate (Android APK / Device)
1. `npx expo prebuild --platform android --clean` succeeds deterministically with all config plugins (`withSqlCipherOpenSsl`, `withFlagSecure`, `withGoogleDriveAuth`).
2. Release APK verified on physical Android device:
   - `PRAGMA cipher_version` non-empty (SQLCipher active).
   - `FLAG_SECURE` masks app in Android Recents when enabled.
   - Biometric + PIN lockout cooldown verified across app restart.
   - Google Drive `drive.appdata` upload + fresh-install restore + crash-rollback verified.
   - Airplane Mode smoke test confirms all 20 offline modules + local backup/import/export operate cleanly.
3. Performance benchmark (`10,000` transactions) meets `<= 100ms` ledger / `<= 250ms` analysis thresholds.
