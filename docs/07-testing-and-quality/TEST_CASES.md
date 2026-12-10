# Test Cases Catalog — Finzera

> **Document ID:** `DOC-TST-002`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Functional, Security, Backup, Quality & Navigation Test Cases

| Test ID | Module / Area | Test Scenario | Linked Req(s) | Priority |
|---|---|---|---|---|
| `TC-FND-001` | 01 Foundation | Open SQLCipher DB with valid 64-hex key; verify `PRAGMA cipher_version`, `WAL`, `foreign_keys = ON`. | `FR-FND-001`, `NFR-SEC-001` | P0 |
| `TC-FND-002` | 01 Foundation | Fail closed when SQLCipher inactive or key malformed (never open plaintext DB). | `FR-FND-001`, `NFR-SEC-001` | P0 |
| `TC-FND-003` | 01 Foundation | Run sequential migrations v1->vN; verify pre-migration snapshot cleanup & `PRAGMA foreign_key_check = 0`. | `FR-FND-001`, `NFR-REL-003`, `NFR-CMP-002` | P0 |
| `TC-FND-004` | 01 Foundation | Complete Onboarding selecting `INR` & skipping PIN -> seeds default Expense/Income categories offline. | `FR-FND-002`, `NFR-OFF-001`, `NFR-OFF-003` | P0 |
| `TC-FND-005` | 01 Foundation | Open Help & Diagnostics (`SCR-043`, `SCR-044`) offline and verify status rendering. | `PR-025`, `NFR-OFF-001` | P2 |
| `TC-HOM-001` | 02 Home | Toggle privacy eye icon -> masks all balances (`••••••`) without altering DB values. | `FR-HOM-001` | P0 |
| `TC-HOM-002` | 02 Home | Switch `Today`/`Week`/`Month`/`Year` -> updates Income, Expense, Savings excluding Transfers & Debts. | `FR-HOM-002`, `BR-FIN-001`, `BR-FIN-004`, `BR-FIN-005` | P0 |
| `TC-HOM-003` | 02 Home | Quick Actions (`Add Expense/Income/Transfer`) open `SCR-010` with matching pre-selected type. | `FR-HOM-002` | P0 |
| `TC-HOM-004` | 02 Home | Accounts strip, Budgets snapshot & Recent Transactions sync immediately after transaction save/delete. | `FR-HOM-002` | P0 |
| `TC-TRN-001` | 03 Transactions | Create Expense on Bank (`-balance`) and Credit Card (`+outstanding`); reject zero/negative amounts. | `FR-TRN-001`, `BR-FIN-002` | P0 |
| `TC-TRN-002` | 03 Transactions | Create Income into Bank/Wallet; verify balance increment & calendar green dot. | `FR-TRN-002` | P0 |
| `TC-TRN-003` | 03 Transactions | Create Transfer Bank->Wallet and Bank->Credit Card; reject same-account transfer; enforce CC cash-advance guard. | `FR-TRN-003`, `BR-FIN-001`, `BR-FIN-003`, `BR-FIN-016` | P0 |
| `TC-TRN-004` | 03 Transactions | Create Split Expense across 2+ categories; reject sum mismatch; verify split aggregation (`PHASE-05` Verified: `splitExpenseLifecycle.test.ts`). | `FR-TRN-004`, `BR-FIN-014` | P1 |
| `TC-TRN-005` | 03 Transactions | Edit tx (changing amount, category, account) & Soft-Delete tx -> verify zero-residual reversal; block direct mutation of debt-linked tx. | `FR-TRN-005`, `BR-FIN-009`, `BR-FIN-015` | P0 |
| `TC-TRN-006` | 03 Transactions | Record Partial/Full Refund on Expense (incl. split-parent refunds, soft-delete + undo, parent lock); reject over-refund (`PHASE-05` Verified: `expenseRefundLifecycle.test.ts`). | `FR-TRN-006`, `BR-FIN-013` | P1 |
| `TC-TRN-007` | 03 Transactions | Switch `All/Expense/Income/Transfer` + `Day/Calendar/Custom` + Filter Sheet + Reset. | `FR-TRN-007`, `FR-SRC-001` | P0 |
| `TC-SCH-001` | 04 Scheduled | Create Monthly rule, Pause, Resume, Skip occurrence; validate `end_date >= start_date`. | `FR-SCH-001` | P1 |
| `TC-SCH-002` | 04 Scheduled | Execute due `AUTO_POST` twice -> unique index prevents double-posting; advances `next_due_date`; enforces catch-up guard (`OD-015`). | `FR-SCH-002` | P1 |
| `TC-ACC-001` | 05 Accounts | Create/Edit/Archive Bank & Wallet; block duplicate active name; keep historical tx after archive. | `FR-ACC-001`, `BR-FIN-010` | P0 |
| `TC-ACC-002` | 05 Accounts | Create Credit Card with limit/days; Pay Now pre-fills Bank->Card Transfer; compute available credit. | `FR-ACC-002`, `BR-FIN-003` | P0 |
| `TC-ACC-003` | 05 Accounts | Record Balance Adjustment; verify `opening_balance_minor` unchanged & Expense reports unaffected (`PHASE-05` Verified: `balanceAdjustmentLifecycle.test.ts`). | `FR-ACC-003`, `BR-FIN-012` | P1 |
| `TC-BUD-001` | 06 Budgets | Create Overall & Category budgets; verify spent/remaining/% bars update on Expense/Split/Refund across date ranges. | `FR-BUD-001` | P0 |
| `TC-BUD-002` | 06 Budgets | Cross 50%, 75%, 90%, 100% thresholds -> trigger deduplicated alerts once per period. | `FR-BUD-001`, `FR-NOT-001` | P0 |
| `TC-CAT-001` | 07 Categories | Create Expense/Income Category & Subcategory; reject mismatched parent type. | `FR-CAT-001` | P0 |
| `TC-CAT-002` | 07 Categories | Archive Category -> disappears from new form picker; historical tx & reports remain intact. | `FR-CAT-001`, `BR-FIN-010` | P0 |
| `TC-TAG-001` | 08 Tags | Create/Rename/Delete Tag; assign multiple tags to tx; deleting tag preserves tx rows. | `FR-TAG-001` | P1 |
| `TC-DBT-001` | 09 Debts | Create/Edit Contact; block hard delete while debts exist. | `FR-DBT-001` | P0 |
| `TC-DBT-002` | 09 Debts | Record Lending & Borrowing -> adjust Bank/Wallet without creating Expense/Income. | `FR-DBT-002`, `BR-FIN-004`, `BR-FIN-005` | P0 |
| `TC-DBT-003` | 09 Debts | Multiple Partial Repayments -> `OPEN -> PARTIALLY_REPAID -> SETTLED`; reject over-repayment; delete repayment reverts status. | `FR-DBT-002`, `BR-FIN-006`, `BR-FIN-007`, `BR-FIN-008`, `BR-FIN-009` | P0 |
| `TC-CAL-001` | 10 Calendar | Month grid displays Income/Expense/Transfer/Scheduled dots; `Today` jumps cleanly; respects `week_starts_on` & local midnight boundaries. | `FR-CAL-001` | P0 |
| `TC-CAL-002` | 10 Calendar | Day View displays chronological timeline & sort (`Time`/`Amount`) + Empty Day state. | `FR-CAL-001` | P0 |
| `TC-ANA-001` | 11 Analysis | Donut, Bar & Trend charts match SQLite totals across Day/Week/Month/Year/Custom; zero-data renders EmptyState. | `FR-ANA-001` | P0 |
| `TC-ANA-002` | 11 Analysis | Export CSV, XLSX & PDF; verify CSV formula-injection escaping (`=`, `+`, `-`, `@` prefixed). | `FR-ANA-001`, `NFR-PERF-004` | P0 |
| `TC-SET-001` | 12 Settings | Switch Light / Dark / System theme & persist across restart. | `FR-SET-001`, `NFR-ACC-002` | P1 |
| `TC-SET-002` | 12 Settings | Change date format, 12h/24h time, decimal style, week start day & currency -> reflected across screens without mutating historical amounts. | `FR-SET-001`, `NFR-ACC-004` | P1 |
| `TC-NOT-001` | 13 Notifications | Alert records populate Notification Center with unread badge & mark-read toggle. | `FR-NOT-001` | P1 |
| `TC-NOT-002` | 13 Notifications | Toggle notification types & handle denied OS permission gracefully. | `FR-NOT-001` | P1 |
| `TC-BAK-001` | 14 Backup | Manual encrypted `.fzbak` backup to Google Drive `appDataFolder` & Local file; verify non-SQLite magic gate, least-privilege scope & memory ceiling. | `FR-BAK-001`, `NFR-SEC-003`, `NFR-SEC-007`, `NFR-PERF-005` | P0 |
| `TC-BAK-002` | 14 Backup | Auto-backup defers cleanly when offline or on cellular with Wi-Fi-only enabled (`DEFERRED_OFFLINE`/`DEFERRED_WIFI_ONLY`). | `FR-BAK-001`, `NFR-OFF-002` | P0 |
| `TC-BAK-003` | 14 Backup | Backup with `include_attachments = true` bundles & verifies SHA-256 of receipt files. | `FR-BAK-001`, `NFR-REL-005` | P1 |
| `TC-BAK-004` | 14 Restore | Restore `.fzbak` with valid passphrase (incl. older schema v1->vN migration); preview counts match restored DB & attachments. | `FR-BAK-002`, `NFR-CMP-002` | P0 |
| `TC-BAK-005` | 14 Restore | Reject wrong passphrase or 1-byte tampered ciphertext via AES-GCM tag error without mutating live DB. | `FR-BAK-002`, `NFR-SEC-003` | P0 |
| `TC-BAK-006` | 14 Restore | Simulate crash mid-restore (`restore_state.json` left on disk) -> next startup auto-rolls back to safety copy. | `FR-BAK-002`, `NFR-REL-004` | P0 |
| `TC-BAK-007` | 14 Export | Filtered export (CSV/XLSX/PDF/JSON) matches filter criteria & date range. | `FR-BAK-003` | P1 |
| `TC-BAK-008` | 14 Import | Import CSV with column mapping + Duplicate Detection -> accurate Preview counts & atomic commit. | `FR-BAK-003` | P1 |
| `TC-SEC-001` | 15 Security | Set 4–6 digit PIN; verify PBKDF2 (`600,000` iter) storage in SecureStore, constant-time verify & `FORBIDDEN_SECRET_PATTERNS` guard. | `FR-SEC-001`, `NFR-SEC-002` | P0 |
| `TC-SEC-002` | 15 Security | 5+ failed PINs trigger `30s -> 60s -> 120s -> 300s` lockout persisted across restart. | `FR-SEC-001`, `NFR-SEC-006` | P0 |
| `TC-SEC-003` | 15 Security | Auto-lock relocks app when backgrounded past configured timeout (`Immediately` / `30s` / `5m`). | `FR-SEC-001` | P0 |
| `TC-SEC-004` | 15 Security | Biometric unlock succeeds & falls back cleanly to PIN if cancelled or hardware unavailable. | `FR-SEC-001` | P0 |
| `TC-SEC-005` | 15 Security | Verify `FLAG_SECURE`, `allowBackup: false` & `Logger` redaction of `PRAGMA key` / `Bearer` / secrets. | `FR-SEC-001`, `NFR-SEC-004`, `NFR-SEC-005` | P0 |
| `TC-SEC-006` | 15 Security | Security events (`PIN_CHANGED`, `LOCKOUT_TRIGGERED`) logged to `security_events` (`SCR-045`). | `FR-SEC-001` | P2 |
| `TC-SAV-001` | 16 Savings Goals | Create Goal, add contribution & withdrawal (`<= saved`), verify non-expense treatment (`BR-FIN-017`). | `FR-SAV-001`, `BR-FIN-017` | P1 |
| `TC-NW-001` | 17 Net Worth | Verify Net Worth equation across Bank, Wallet, Lending, Credit Card & Borrowing. | `FR-NW-001`, `BR-FIN-018` | P1 |
| `TC-RCP-001` | 18 Receipts | Attach image/PDF (`<=15 MiB`), reject `>15 MiB`, verify SHA-256 in gallery, detect missing/corrupted file. | `FR-RCP-001`, `NFR-REL-005` | P1 |
| `TC-SUB-001` | 19 Subscriptions | Create Monthly/Yearly/Weekly subscriptions; verify normalized monthly/annual cost & pause behavior. | `FR-SUB-001`, `BR-FIN-011` | P1 |
| `TC-INS-001` | 20 Insights | Compute period % delta with `BigInt`; verify zero-baseline guard (no `NaN%`/`Infinity%`). | `FR-INS-001` | P2 |
| `TC-SRC-001` | 21 Search | Keyword search across title, notes, category, tag, contact, amount with bound SQL params. | `FR-SRC-001` | P1 |
| `TC-SRC-002` | 21 Search | Compound Filter Sheet (`Type`+`Date`+`Account`+`Category`+`Tags`+`Amount Range`) + `No Results` state. | `FR-SRC-001`, `FR-TRN-007` | P0 |
| `TC-NAV-001` | Navigation / Accessibility | 5-tab `WorkspaceShell` (`Home`, `Transactions`, `Calendar`, `Analysis`, `More`), stack push/pop, `AppLock` modal priority, `48dp` touch targets & screen reader labels. | `PR-004`, `NFR-ACC-001`, `NFR-ACC-002`, `NFR-ACC-003` | P0 |
| `TC-PERF-001` | Performance | Cold boot `<= 2.0s`; `10,000`-row ledger/calendar queries `<= 100ms`; tx write `<= 150ms`; analysis charts `<= 250ms`. | `NFR-PERF-001`, `NFR-PERF-002`, `NFR-PERF-003`, `NFR-PERF-004` | P0 |
| `TC-MNT-001` | Engineering / Platform | CI gate `tsc --noEmit`, ESLint pure-domain & screen-isolation rules, full Jest suite & Android v1 build smoke check. | `NFR-MNT-001`, `NFR-MNT-002`, `NFR-CMP-001` | P0 |


## Multi-Currency Test Cases (PR-026 / FR-CUR-001)

| Test ID | Module / Area | Test Scenario | Linked Req(s) | Priority |
|---|---|---|---|---|
| `TC-CUR-001` | Currency / Reporting | Create INR, USD and EUR accounts; select INR reporting currency; verify source-currency amounts remain unchanged and consolidated totals use explicit FX snapshots. Remove one required rate and verify the app shows per-currency subtotals plus conversion-unavailable state instead of summing raw values. | `PR-026`, `FR-CUR-001`, `BR-FIN-019` | P0 |
| `TC-CUR-002` | Multi-Currency Transfers & Fees | Execute cross-currency transfer (`USD -> INR`) with dual exact amounts (`from_amount_minor`, `to_amount_minor`) & optional source fee; block missing-FX transfer without `1:1`; reverse cleanly on edit/delete (`PHASE-04` Verified). | `FR-CUR-001`, `BR-FIN-009`, `BR-FIN-019` | P0 |
| `TC-CUR-003` | Historical vs Current FX Valuation | Verify current balance refresh/manual override (`Contract 2A`/`3A`) updates Home valuation without rewriting historical transaction-date snapshots (`Rule 3H-ExactDate`, `PHASE-04` Verified). | `FR-CUR-001`, `OD-012`, `OD-016`, `BR-FIN-019` | P0 |
| `TC-CUR-004` | Multi-Decimal `BigInt` FX Precision | Verify `0`-decimal (`JPY`), `2`-decimal (`INR`/`USD`), and `3`-decimal (`BHD`/`KWD`) minor-unit FX conversions and deterministic `roundHalfUpBigInt` rounding without float arithmetic (`PHASE-04` Verified). | `PR-002`, `FR-CUR-001`, `BR-FIN-011`, `BR-FIN-019` | P0 |
