# UI State Specification — Finzera

> **Document ID:** `DOC-DES-016`  
> **Step:** Step 02 — Interaction & State Specification  
> **Scope:** Loading, Empty, Error, Success, Disabled, Offline, and Unavailable-FX States across Finzera  
> **Last Updated:** 2026-12-09  

---

## 1. Global State Design Matrix

| State Category | Visual & Interactive Pattern | Rules & Accessibility |
|---|---|---|
| **Loading State** | **No animated skeletons (`LoadingSkeleton`) for ordinary local SQLite reads** (`SCR-007` dashboard, `SCR-008` transaction lists, `SCR-011` details, `SCR-015` account cards)—local data renders immediately. Minimal loading indicators are shown **only** when an operation genuinely takes time: (1) DB initialization / SQLCipher unlock (`LoadingScreen` on `SCR-001`, brief PBKDF2 `ActivityIndicator` on `SCR-004`/`SCR-006`); (2) expensive multi-period report calculations (`SCR-030`/`SCR-031` brief inline indicator); (3) incomplete database writes (inline `ActivityIndicator` inside primary CTA disabling duplicate taps); (4) Backup, Restore, Import, and Export (`ProgressBar` `0–100%` on `SCR-038`–`SCR-040`). | Avoids artificial shimmer delays on local data; buttons declare `accessibilityState={{ busy: true }}` while commits run; `ProgressBar` exposes `accessibilityValue`. |
| **Empty State** | Centered `EmptyState` card with `48–64dp` muted tinted icon, bold title, concise 1–2 line explanation, and single high-value primary/outline CTA (`Add Account`, `Add Transaction`, `Create Budget`, `Create Schedule`, `Clear Filters`). | Never renders a blank white/dark screen; CTA meets `48dp` target. |
| **Error State** | (1) *Field Validation Error:* Red border + inline 1-line helper. (2) *Recoverable Query/IO Error:* `StateBanner` (`errorBg`) with sanitized message (`Logger.redactText`) + `Retry` button. (3) *Fatal Boot/Restore Error:* Routes cleanly to `SCR-044` Recovery Diagnostics. | Never exposes raw SQL, `PRAGMA key`, stack traces, or tokens; announced via `accessibilityLiveRegion="polite"`. |
| **Success State** | **No generic `ToastBanner` notifications** on button presses, tab changes, filter selections, or routine local saves. Instead: (1) routine CRUD saves immediately update the visible screen state/list (`goBack()` or in-place refresh) and optionally show a contextual inline `StateBanner` when confirmation is helpful (e.g., scheduled post, backup/import summary); (2) consequential/destructive actions use `ConfirmationModal` before execution; (3) reversible actions (such as soft-deleting a transaction or archiving an account/category) may present an optional `UndoSnackbar`; (4) terminal milestones (`"Backup completed"`, `"Backup restored successfully!"`, `"Import completed"`) display dedicated inline status/result cards. | Announced politely to TalkBack; never interrupts rapid local data entry or navigation with repetitive popups. |
| **Disabled State** | `disabledBg` + `textDisabled` on buttons (`Confirm Import` when `0` ready rows; `Save` while submitting); `0.6` opacity + non-editable lock icon on immutable edit fields (Account `type`/`currency` once transactions exist). | `accessibilityState={{ disabled: true }}`; companion helper text explains why control is locked. |
| **Offline State** | All 20 core modules + Local Backup + CSV/XLSX/PDF/JSON Import/Export remain **100% enabled** offline. Contextual internet connectivity status (`StateBanner`: `"Offline — Google Drive unavailable. Local backups and exports still work."` or `"Wi-Fi required for automatic Drive backup"`) is surfaced **only** inside Google Drive backup/restore workflows (`SCR-038`, `SCR-039`), never blocking local financial operations (`PR-001`, `NFR-OFF-001`). | Never blocks local ledger actions with "No internet connection" modals (`PR-001`, `NFR-OFF-001`). |
| **Unavailable-FX State (`OD-011`, `OD-016`)** | When any multi-currency total (`SCR-007`, `SCR-015`, `SCR-018`, `SCR-030`, `SCR-032`) or cross-currency form (`SCR-010`) lacks a valid conversion rate: (1) **Never** sums unconverted mixed currencies (`BR-FIN-019`); (2) Renders amber `FxConversionBanner` (`"Conversion rate unavailable for EUR -> INR"`) + per-currency subtotals; (3) In cross-currency transfer creation, disables `Save` until rate is resolved or entered per `OD-016`. | Clearly separates native-currency facts from reporting-currency conversions. |

---

## 2. Screen-Specific State Highlights

| Screen(s) | Empty State Copy & CTA | Critical Error / Edge State |
|---|---|---|
| `SCR-007` Home | `"Welcome to Finzera — Add an account to start tracking"` (`+ Add Account`) | Missing FX rate shows per-currency account strip + `Rate unavailable` banner on Net Cash/Card card |
| `SCR-008` Transactions | `"No transactions yet"` (`Add Transaction`) or `"No transactions match your filters"` (`Clear Filters`) | Search/filter timeout prevented via indexed SQL + debounce |
| `SCR-009` / `SCR-013` Calendar & Day | `"No transactions on this date"` (`Add Transaction` preset to date) | Upcoming scheduled/debt indicators clearly styled distinct from posted items |
| `SCR-015` Accounts | `"No accounts yet"` (`+ Add Account`) | Archived accounts collapsed under `"Archived Accounts (N)"` |
| `SCR-018` Budgets | `"No budgets yet"` (`Create Budget`) | `>=100%` shows red `Exceeded` pill + `"Budget exceeded by <amount>"` |
| `SCR-024` Scheduled | `"No schedules yet"` (`Create Schedule`) | `Paused` card shows `Resume`; `AUTO_POST` failure shows error badge + `"Retry / Fix Account"` |
| `SCR-026` Debts | `"No lending or borrowing records"` (`Add Lending` / `Add Borrowing`) | Overdue `due_date` highlighted with warning pill |
| `SCR-030` / `SCR-031` Analysis | `"No Data Found for this period"` | Zero-baseline prior period suppresses `%` spike insight (`No NaN%`) |
| `SCR-035` Receipts | `"No receipts attached yet"` | Corrupted/missing file shows `"Integrity check failed"` badge |
| `SCR-038` / `SCR-039` Backup/Restore | `"No backup history yet"` | Wrong passphrase or GCM tamper error aborts restore safely without altering live DB |
| `SCR-040` Import/Export | `"Select a CSV, Excel, or JSON file to import"` | `Import Preview` separates `Ready`, `Duplicates`, and `Errors` with row-level error list |
