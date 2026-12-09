# Navigation & Interaction Flows — Finzera

> **Document ID:** `DOC-DES-008`  
> **Step:** Step 02 — UI/UX Design & Screen Specification  
> **Platform Scope:** Android-Only v1 (`OD-005`)  
> **Approved 5-Tab Baseline:** `Home | Transactions | Calendar | Analysis | More` (`OD-002`)  
> **Last Updated:** 2026-12-09  

---

## 1. Root & Shell Navigation Architecture

```mermaid
flowchart TD
    LAUNCH["Android Launch -> SCR-001 Splash"] --> RESTORE_CHK{"Pending restore_state.json?"}
    RESTORE_CHK -->|Rolled Back / Error| DIAG["SCR-044 Recovery Diagnostics"]
    RESTORE_CHK -->|Clean| ONB_CHK{"onboarding_completed == 1?"}

    ONB_CHK -->|No| ONB1["SCR-002 Welcome"]
    ONB1 -->|Restore Backup| RESTORE["SCR-039 Restore Flow"]
    ONB1 -->|Next / Skip| ONB2["SCR-003 Currency & Local Profile"]
    ONB2 --> ONB3["SCR-004 Set PIN (Optional)"]
    ONB3 -->|PIN Set & Bio Hardware| ONB4["SCR-005 Biometric Opt-In"]
    ONB3 -->|Skipped| SHELL
    ONB4 --> SHELL

    ONB_CHK -->|Yes| SHELL["WorkspaceShell (5 Tabs)"]
    SHELL --> LOCK_CHK{"App Lock Active?"}
    LOCK_CHK -->|Yes| LOCK["SCR-006 App Lock Overlay (Blocks Stack & Sheets)"]
    LOCK -->|PIN / Biometric OK| SHELL

    SHELL --> T1["Tab 1: Home (SCR-007)"]
    SHELL --> T2["Tab 2: Transactions (SCR-008)"]
    SHELL --> T3["Tab 3: Calendar (SCR-009)"]
    SHELL --> T4["Tab 4: Analysis (SCR-030)"]
    SHELL --> T5["Tab 5: More Hub (SCR-033)"]
```

---

## 2. Primary Tab & Secondary Stack Transitions

### 2.1 Tab Switching Rules
1. Switching among `Home`, `Transactions`, `Calendar`, `Analysis`, and `More` preserves the active `WorkspaceShell` without unmounting the bottom bar.
2. Tapping the **already active tab** scrolls its primary `ScrollView`/`FlatList` back to top (and on `Calendar`, offers quick-jump to today).
3. Tapping `View All` on `Home -> Recent Transactions` switches `WorkspaceShell` to `Transactions` (`Tab 2`), whereas `View All` on `Accounts` (`SCR-015`) or `Budgets` (`SCR-018`) pushes onto the Root Native Stack so Android Back returns cleanly to `Home`.

### 2.2 Global Transaction Entry & Detail Flows
- **Create Flow:** `Home` (Quick Actions / FAB), `Transactions` (FAB), `Calendar` (FAB), `Day View` (FAB), `Account Details` (`Add Tx` / `Pay Now`) -> pushes `SCR-010 AddEditTransaction` -> on `Save`, commits atomically and calls `navigation.goBack()` + triggers shell focus refresh.
- **Inspect / Mutate Flow:** Any transaction row (`Home`, `Transactions`, `Calendar`, `Day View`, `Custom Date View`, `Account Details`, `Budget Details`, `Contact Details`, `Receipts`) -> pushes `SCR-011 TransactionDetails` ->
  - `Edit`: pushes `SCR-010` (`mode: 'edit'`)
  - `Duplicate`: pushes `SCR-010` (`mode: 'duplicate'`)
  - `Partial Refund`: opens Refund Bottom Sheet (`BR-FIN-013`)
  - `Add to Schedule`: pushes `SCR-025` pre-populated
  - `Delete`: opens `ConfirmationModal` -> soft-deletes & reverses balances (`BR-FIN-009`) -> `goBack()`

### 2.3 `More` Hub (`SCR-033`) Outbound Routes (14 Destinations)
Every row in `SCR-033` pushes its dedicated stack screen (`bottomTabBar` hidden for focused vertical space):
- `Accounts & Cards` -> `SCR-015` (links to `SCR-016`, `SCR-017`, and `SCR-032 Net Worth`)
- `Budgets` -> `SCR-018` (`SCR-019`, `SCR-020`)
- `Categories` -> `SCR-021` (`SCR-022`)
- `Tags` -> `SCR-023`
- `Scheduled Transactions` -> `SCR-024` (`SCR-025`)
- `Debts & Contacts` -> `SCR-026` (`SCR-027`, `SCR-028`)
- `Savings Goals` -> `SCR-029`
- `Subscriptions` -> `SCR-034`
- `Receipts & Documents` -> `SCR-035`
- `Notifications & Reminders` -> `SCR-036`
- `Data Management` -> `SCR-037` (`SCR-038 Backup & Restore`, `SCR-039 Restore Flow`, `SCR-040 Import & Export`)
- `Settings` -> `SCR-041`
- `Security & Privacy` -> `SCR-042` (`SCR-045 Security Activity Log`)
- `Help & About` -> `SCR-043` (`SCR-044 Recovery Diagnostics`)

---

## 3. Modal & Bottom-Sheet Flows

All transient selectors, filters, and quick sub-forms use `BottomSheetModal` rendered inside a single `BottomSheetPortalProvider` disabled whenever `isLocked === true`:

| Sheet / Modal | Trigger Screen(s) | Purpose & Completion Behavior |
|---|---|---|
| `FilterSheet` (`SCR-012`) | `SCR-008`, `SCR-009`, `SCR-013`, `SCR-040` | Configures multi-facet criteria; `Apply` updates parent query; `Reset` clears criteria. |
| `CategoryPickerSheet` (`UI-053`) | `SCR-010`, `SCR-020`, `SCR-025`, `SCR-034` | Searchable 2-level category/subcategory selection; excludes archived (`BR-FIN-010`). |
| `AccountPickerSheet` | `SCR-010`, `SCR-025`, `SCR-026`, `SCR-029` | Groups active Bank, Wallet, Credit Card accounts with native currency balance/outstanding. |
| `CurrencyPickerSheet` | `SCR-003`, `SCR-017`, `SCR-010`, `SCR-041` | Searchable ISO-4217 currency selector with symbol & minor-unit decimals. |
| `FxRateDetailSheet` | `SCR-007`, `SCR-010`, `SCR-011`, `SCR-015`, `SCR-030` | Inspects applied conversion rate, effective timestamp, source/manual badge, or unavailable-rate state (`OD-016` UI boundary). |
| `TagPickerSheet` (`UI-055`) | `SCR-010`, `SCR-012` | Multi-select tags + inline `+ Create Tag`. |
| `ContactPickerSheet` (`UI-066`) | `SCR-010`, `SCR-026` | Select local contact + inline `+ New Contact`. |
| `BalanceAdjustmentSheet` (`UI-038`) | `SCR-016` | Enter actual balance -> preview delta -> confirm `ADJUSTMENT` entry (`BR-FIN-012`). |
| `AddDebtSheet` (`UI-064/065`) | `SCR-026`, `SCR-028` | Create `LENDING` or `BORROWING` linked to Bank/Wallet (`BR-FIN-004/005`). |
| `RecordRepaymentSheet` (`UI-069`) | `SCR-027` | Enter partial/full repayment (`<= remaining`), pick account, save (`BR-FIN-006..008`). |
| `ExportOptionsSheet` | `SCR-030`, `SCR-031` | Quick export format picker (`PDF`, `XLSX`, `CSV`) -> OS Share Sheet. |
| `ConfirmationModal` | Delete tx, Delete debt/repayment, Archive entity, Confirm Restore | Explicit destructive/irreversible confirmation with Cancel + Confirm buttons. |

---

## 4. Android Hardware Back Button & Deep-Link Precedence

1. **Priority 1 — `AppLockOverlay` (`SCR-006`):** Hardware Back is swallowed (or minimizes app via `BackHandler` exit) — **never** dismisses lock screen.
2. **Priority 2 — Active `BottomSheetModal` / `ConfirmationModal`:** Hardware Back dismisses the topmost sheet/dialog without navigating back.
3. **Priority 3 — Unsaved Form Guard (`SCR-010`, `SCR-017`, `SCR-020`, `SCR-025`):** If form is dirty (`isDirty === true`), Hardware Back or `<` header back opens "Discard unsaved changes?" confirmation dialog (`Keep Editing` / `Discard`).
4. **Priority 4 — Root Stack Screen:** Pops top screen to previous route (`goBack()`).
5. **Priority 5 — `WorkspaceShell` Tabs:** If `activeTab !== 'Home'`, first Back press returns to `Home` tab; Back press on `Home` allows normal Android app backgrounding.
6. **Notification Deep-Linking:** Tapping an Android local notification queues target route in memory; if `isLocked`, waits until `AppLockOverlay` unlocks, then navigates directly to `Budgets`/`BudgetDetails`, `ScheduledTransactions`, `AccountDetails`, or `DebtDetails`.
