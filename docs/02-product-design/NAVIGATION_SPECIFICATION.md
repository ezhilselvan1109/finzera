# Navigation Specification — Finzera

> **Document ID:** `DOC-DES-002`  
 > **Status:** Draft (Step 01 — owner decisions approved; Step 02 not started)  
> **Last Updated:** 2026-12-09  

---

## 1. Navigation Architecture Model

Following RUVILO's verified React Navigation 7 architecture (`RootNavigator.tsx` + `WorkspaceShellScreen.tsx` + `BottomTabBar.tsx`), Finzera uses a **single Native Stack (`RootStackParamList`) wrapping a custom 5-tab `WorkspaceShell`** rather than nested bottom-tab navigators:

- **Why this pattern:**
  1. Guarantees full-screen detail, form, and backup/restore screens naturally hide the bottom tab bar without hacky `tabBarStyle: { display: 'none' }` flicker.
  2. Keeps a single global `AppLockScreen` overlay and single `BottomSheetPortalProvider` above the stack (`RootNavigator.tsx`), preventing modal leaks behind the lock screen.
  3. Supports instant `initialTab` switching and focus-tick refresh on stack `pop`/`goBack`.

---

## 2. Top-Level Route Map (`RootStackParamList` Proposal)

```mermaid
flowchart LR
    ROOT["RootNavigator"] --> ONB["OnboardingFlow (if firstRun)"]
    ROOT --> SHELL["WorkspaceShell (5 Tabs)"]
    ROOT --> LOCK["AppLockOverlay (if isLocked)"]

    SHELL --> ADD_TX["AddEditTransaction"]
    SHELL --> TX_DET["TransactionDetails"]
    SHELL --> DAY_VW["DayView"]
    SHELL --> CUST_VW["CustomDateView"]
    SHELL --> ACC_LIST["AccountsAndCards"]
    SHELL --> ACC_DET["AccountDetails / CreditCardDetails"]
    SHELL --> ACC_FORM["AddEditAccount"]
    SHELL --> BUD_LIST["Budgets"]
    SHELL --> BUD_FORM["AddEditBudget"]
    SHELL --> CAT_LIST["Categories"]
    SHELL --> TAG_LIST["Tags"]
    SHELL --> SCH_LIST["ScheduledTransactions"]
    SHELL --> SCH_FORM["AddEditScheduled"]
    SHELL --> DBT_HUB["DebtsAndContacts"]
    SHELL --> DBT_DET["DebtDetails / ContactDetails"]
    SHELL --> SAV_LIST["SavingsGoals"]
    SHELL --> SAV_DET["SavingsGoalDetails"]
    SHELL --> SUB_LIST["Subscriptions"]
    SHELL --> NW_SCR["NetWorth"]
    SHELL --> RCP_SCR["ReceiptsAndDocuments"]
    SHELL --> NOT_SCR["NotificationsAndReminders"]
    SHELL --> DATA_HUB["DataManagementHub"]
    SHELL --> BAK_SCR["BackupAndRestore"]
    SHELL --> IMP_EXP["ImportAndExport"]
    SHELL --> SET_SCR["Settings"]
    SHELL --> SEC_SCR["SecurityAndPrivacy"]
    SHELL --> HELP_SCR["HelpAndAbout"]
```

---

## 3. Tab Bar Specification

| Tab Index | Route Key | Label | Icon Concept | Root Screen |
|---|---|---|---|---|
| 0 | `Home` | `Home` | House outline/filled | `SCR-007` Home Dashboard |
| 1 | `Transactions` | `Transactions` | Opposing arrows | `SCR-008` Transactions List |
| 2 | `Calendar` | `Calendar` | Calendar page | `SCR-009` Calendar View |
| 3 | `Analysis` | `Analysis` | Bar chart | `SCR-030` Analysis & Insights |
| 4 | `More` | `More` | Grid / menu icon | `SCR-033` More Hub |

### Owner-Approved Navigation Decision (`OD-002`)
- **Approved 2026-12-09:** `Home | Transactions | Calendar | Analysis | More`.
- Settings is inside the More hub. The earlier Source B2 / image mockups that label the fifth tab Settings are retained as source evidence but do not override the owner's decision.
- V1 navigation and interaction specs target Android only (`OD-005`).

---

## 4. Typed Route Parameter Contracts (Specification)

| Route Name | Parameters | Entry Sources | Back / Completion Behavior |
|---|---|---|---|
| `WorkspaceShell` | `{ initialTab?: 'Home' \| 'Transactions' \| 'Calendar' \| 'Analysis' \| 'More' }` | App boot, Onboarding finish, Restore reset | Root of authenticated shell |
| `AddEditTransaction` | `{ mode: 'create' \| 'edit' \| 'duplicate'; initialType?: 'EXPENSE' \| 'INCOME' \| 'TRANSFER'; transactionId?: string; presetAccountId?: string; presetToAccountId?: string; presetDate?: string }` | FABs, Quick Actions, Day View, Details Edit/Dup, CC Pay Now | `goBack()` on save/cancel; triggers focus refresh |
| `TransactionDetails` | `{ transactionId: string }` | Any transaction row | `goBack()` on delete/back; pushes `AddEditTransaction` on Edit |
| `DayView` | `{ date: string }` (`YYYY-MM-DD`) | Transactions `Day` chip, Calendar `See All` | `goBack()` or switch tab view mode |
| `CustomDateView` | `{ initialFrom?: string; initialTo?: string }` | Transactions `Custom` chip | `goBack()` |
| `AccountDetails` | `{ accountId: string }` | Home Accounts strip, Accounts & Cards list | `goBack()` |
| `AddEditAccount` | `{ mode: 'create' \| 'edit'; initialType?: 'BANK' \| 'WALLET' \| 'CREDIT_CARD'; accountId?: string }` | Accounts list `+ Add Account`, Account Details Edit | `goBack()` |
| `BudgetDetails` / `BudgetForm` | `{ budgetId?: string; mode: 'create' \| 'edit' }` | Budgets screen, Home Budgets `View All` | `goBack()` |
| `DebtDetails` | `{ debtId: string }` | Debts & Contacts list, Contact Details | `goBack()` |
| `BackupAndRestore` | `{ initialAction?: 'backup' \| 'restore' }` | More -> Data Management, Onboarding Restore | `goBack()`, or `reset` stack to `WorkspaceShell` after Restore |
| `ImportAndExport` | `{ initialMode?: 'export' \| 'import' }` | More -> Data Management, Analysis Export | `goBack()` |
| `RecoveryDiagnostics` | `{ errorMessage?: string \| null }` | Help & About, DB/Restore error fallback | `goBack()` or opens `BackupAndRestore` |

---

## 5. Deep-Link & Notification Navigation Rules

1. **Local Notification Tap:** Tapping a Budget Alert navigates to `Budgets` (or `BudgetDetails`); Scheduled Bill reminder navigates to `ScheduledTransactions`; Credit Card due reminder navigates to `AccountDetails` (`accountId`); Debt due reminder navigates to `DebtDetails` (`debtId`).
2. **Lock Gate Priority:** If `isLocked === true` when a notification is tapped, pending target route is queued in memory and navigated only after `AppLockScreen` unlocks.
3. **Android Hardware Back Button:** Closes open `BottomSheetModal` first; otherwise pops top stack screen; on non-`Home` tab in `WorkspaceShell`, optionally returns to `Home` before exiting (standard mobile UX).


## 6. Owner-Approved V1 Navigation Constraints

- Do not include a Log Out route or live Data Sync route. Drive authorization and backup actions are nested under Backup & Restore.
- More is the canonical fifth tab. Its Settings destination includes theme, language, font size, regional formats, currency preferences, and defaults.
- The 123 Source B2 screen entries must remain traceable to the 45 route-level IDs; route consolidation must not remove required form variants, report tabs, settings controls, sheets, or empty/error states.
