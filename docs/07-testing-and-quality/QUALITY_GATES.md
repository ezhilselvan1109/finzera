# Quality Gates — Finzera

> **Document ID:** `DOC-TST-004`  
> **Status:** Active Execution Gates (`Step 01`–`Step 03` Exit PASS; `PHASE-00`–`PHASE-07` + `Rule 15` Verified)  
> **Last Updated:** 2026-12-11  

---

## 1. Stage-Gated Quality Criteria

### Gate 1 — Documentation & Governance Exit Gate (Step 01 -> Step 02)
- [x] All 37 documents generated under `docs/` without missing required sections.
- [x] RUVILO foundation (`D:\learning\RUVILO`) inspected & documented in `foundation-analysis.md` (**ANALYZED**).
- [x] All 20 unique reference images + 4 duplicates + 3 logo assets inspected and mapped in `REFERENCE_IMAGE_CATALOG.md`.
- [x] Missing Source B `.txt` files and all conflicting/open decisions (`OD-001..015`) explicitly logged without silent resolution.
- [x] **Owner Sign-Off Resolved (Historical Gate 1):** `OPEN_DECISIONS.md` (`OD-001..016`) explicitly reviewed and **OWNER APPROVED (2026-12-09)**.

### Gate 2 — Per-PR / Pre-Merge Code Quality Gate (Active)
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

### Gate 4 — Step 04 Wave Verification Snapshot (`PHASE-04`, 2026-12-10)
- [x] `npm run typecheck` (`0` errors, `strict: true`) & `npm run lint` (`0` errors, `0` warnings).
- [x] `npm test -- --maxWorkers=2 --verbose`: **`23/23` suites, `81/81` tests PASS** (`0` skipped, including `MIG-002`, `FxConversionPolicy` `0/2/3`-decimal `BigInt`, FX provider/use-case contracts, end-to-end multi-currency ledger, and `10,000`-row `TC-PERF-001`).
- [x] Physical Android 12 (`OPPO CPH2269`, `LRDYR8SKTW6HFE4D`) verification PASS: live `v1 -> v2` SQLCipher `4.7.0` upgrade, Contract `1A+1B` Frankfurter v2 refresh, `2A` `30s` debounce, `3A` Manual rate precedence over refresh, `4A` Unavailable Hero + subtotals, `USD -> INR` cross-currency transfer + fee, immutable tx FX snapshot isolation, and `FLAG_SECURE` ON (`0`-byte screencap).

### Gate 5 — Step 04 Wave Verification Snapshot (`PHASE-05`, 2026-12-10)
- [x] `npm run typecheck` (`0` errors, `strict: true`) & `npm run lint` (`0` errors, `0` warnings).
- [x] `npm test -- --maxWorkers=2 --verbose`: **`26/26` suites, `92/92` tests PASS** (`0` skipped, including `splitExpenseLifecycle.test.ts`, `expenseRefundLifecycle.test.ts`, `balanceAdjustmentLifecycle.test.ts`, `PHASE-05` component render checks in `workspaceShellAndComponents.test.tsx`, and `10,000`-row `TC-PERF-001` in `978 ms`).
- [x] Gradle Android debug build PASS: `./gradlew.bat assembleDebug --max-workers=2` (`BUILD SUCCESSFUL in 1m 9s`, `452` actionable tasks, `app-debug.apk` `228,853,523` bytes).
- [x] Physical Android 12 (`OPPO CPH2269`, `LRDYR8SKTW6HFE4D`) runtime verification PASS: APK install (`Success`), split expense (`₹1,000.00` across 2 categories) balance/breakdown check, partial refund (`₹300.00`) + parent lock (`OD-P5-03`) + `Expense` filter offset reconciliation (`OD-P5-04`) + refund soft-delete/unlock, `BalanceAdjustmentSheet` (`+₹200.00`) preserving unchanged Income/Expense KPIs, background/foreground resume, and `0` Logcat errors.

### Gate 6 — Step 04 Wave Verification Snapshot (`PHASE-06`, 2026-12-10)
- [x] `npm run typecheck` (`0` errors, `strict: true`) & `npm run lint` (`0` errors, `0` warnings).
- [x] `npm test -- --maxWorkers=2 --verbose`: **`36/36` suites, `113/113` tests PASS** (`0` skipped, covering Budgets, Threshold Alerts, Scheduled Recurrence & `OD-015` Catch-Up, Contacts & Debts Lifecycle, Calendar 6x7 Grid + `10,000`-row `<= 100ms` benchmark + Day View, Subscriptions `BigInt` Normalization & Cascade, Local Notification Inbox + SDK 55 `expo-notifications` Scheduler + Lockscreen Masking, and UI Render checks).
- [x] `npx expo prebuild --platform android --clean` + Gradle Android debug build PASS (`./gradlew.bat assembleDebug --max-workers=2 --no-daemon` via temporary `S:` SDK mapping, `BUILD SUCCESSFUL in 13m 43s`, `452` actionable tasks, `228,534,856` bytes, SQLCipher enabled).
- [x] Physical Android 12 (`OPPO CPH2269`, `LRDYR8SKTW6HFE4D`) verification PASS: `adb install -r` (`Success`), cold start (`am start -n com.finzera.app/.MainActivity`), process active (`pidof`), `0` `AndroidRuntime:E` / `ReactNativeJS:E` fatal errors.
- [x] Post-commit `4ab4ece2690ff0c3d31096df82f0ea641e570b54` independent audit rerun PASS (`2026-12-11`): `typecheck` (`0`), `lint` (`0`), Jest `36/36` suites (`113/113` tests, `29.606 s`), clean prebuild + `assembleDebug` (`BUILD SUCCESSFUL in 24m 20s`, `452` actionable tasks), `OPPO CPH2269` `PID 19549` (`0` Logcat errors), plus standalone `assembleRelease` (`BUILD SUCCESSFUL in 37m 3s`, `567` tasks, `144,112,451` bytes, `PID 24550`).

### Gate 7 — Step 04 Wave Verification Snapshot (`PHASE-07` & `Rule 15`, 2026-12-11)
- [x] `npm run typecheck` (`tsc --noEmit`: `0` errors, `strict: true`) & `npm run lint` (`0` errors, `0` warnings).
- [x] `npm test -- --maxWorkers=2 --verbose`: **`41/41` suites passed, `126/126` tests passed, `0` failed, `0` skipped** (`52.719 s`), covering Receipt Vault (`15 MiB`, chunked SHA-256 tamper/missing-disk detection), Savings Goals (`BR-FIN-017` non-expense check), Net Worth Balance Sheet (`BR-FIN-018` + `OD-016`), Visual SVG Analytics (`Donut`/`Bar`/`Trend`, `<= 250ms` @ `10,000` rows `TC-PERF-001`), Detailed Reports & Exports (`expo-print` PDF, CSV + OOXML `.xlsx` via `fflate` with OWASP formula neutralization & ZIP-bomb rejection `TC-BAK-009`, `OD-P7-04` masking), Deterministic Insights (`BigInt` deltas & zero-baseline guard `TC-INS-001`), and `Rule 15` immediate post-mutation OS trigger resynchronization without Inbox duplication.
- [x] `npx expo prebuild --platform android --clean` + Gradle Android debug build PASS (`.\gradlew.bat assembleDebug --max-workers=2 --no-daemon` via temporary `S:` SDK mapping after `.cxx` cleanup: `BUILD SUCCESSFUL in 36m 55s`, `452` actionable tasks, `app-debug.apk` `229,122,334` bytes).
- [x] Physical Android 12 (`OPPO CPH2269`, `LRDYR8SKTW6HFE4D`) verification PASS: `adb install -r app-debug.apk` (`Success`), cold start `com.finzera.app/.MainActivity` (`Status: ok`, `TotalTime: 5833 ms`, active `PID 8016`, `0` `AndroidRuntime:E` / `ReactNativeJS:E` fatal Logcat errors).
