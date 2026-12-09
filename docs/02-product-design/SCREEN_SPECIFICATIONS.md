# Screen Specifications — Finzera (`SCR-001` – `SCR-045`)

> **Document ID:** `DOC-DES-013`  
> **Step:** Step 02 — UI/UX Design & Screen Specification  
> **Scope:** All `45` approved route-level screen IDs (`SCR-001`–`SCR-045`) across all `22` functional modules (incl. Multi-Currency `FR-CUR-001`), targeting Android v1 (`OD-005`).  
> **Last Updated:** 2026-12-09  

---

## Specification Checklist Legend (18 Mandatory Attributes Per Screen)
Every screen entry specifies: `(1) ID & Name`, `(2) Purpose`, `(3) Entry Points`, `(4) Navigation Destinations`, `(5) Layout Structure`, `(6) Header & Navigation`, `(7) Components`, `(8) Fields & Defaults`, `(9) User Actions`, `(10) Validation Rules`, `(11) Business Rules`, `(12) Loading State`, `(13) Empty State`, `(14) Error State`, `(15) Success State`, `(16) Disabled State`, `(17) Confirmation Dialogs`, `(18) Accessibility`.

---

## Module 01 — App Foundation & Onboarding (`SCR-001`–`SCR-005`, `SCR-043`–`SCR-044`)

### `SCR-001` — Splash / Boot Init
- **Purpose:** Display official Finzera branding while encrypted SQLCipher DB opens, migrations execute, and interrupted restores are checked.
- **Entry Points:** Android cold/warm app launch.
- **Navigation Destinations:** `SCR-002` (first run), `SCR-006` (if App Lock enabled), `SCR-007` (ready), `SCR-044` (fatal DB/key error or rollback recovery notice).
- **Layout Structure:** Full-screen centered layout over `primaryGradient` (`Light`) or `background` (`Dark`) with official Finzera pin-`F` emblem (`OD-004`), `Finzera` wordmark, subtle progress indicator.
- **Header & Navigation:** No header, no bottom bar; Android Back disabled during boot init.
- **Components:** `GradientSurface`, Brand Emblem Image, `ActivityIndicator`, `LoadingScreen`.
- **Fields & Defaults:** None (read-only boot state).
- **User Actions:** None (automatic routing once `dbStatus === 'READY'`).
- **Validation & Business Rules:** `FR-FND-001`, `NFR-SEC-001`, `NFR-REL-003`, `NFR-REL-004`.
- **States:** *Loading:* Indeterminate spinner (`"Opening encrypted vault..."`). *Empty:* N/A. *Error:* Transitions to `SCR-044` (`Retry` / `Restore`). *Success:* Auto-navigates. *Disabled:* N/A.
- **Confirmations:** None.
- **Accessibility:** `accessibilityLabel="Finzera is initializing"`, polite status announcement on completion/error.

### `SCR-002` — Onboarding Welcome
- **Purpose:** Introduce Finzera's privacy-first offline ledger and offer first-run setup or direct restore from an existing backup.
- **Entry Points:** `SCR-001` when `onboarding_completed = 0`.
- **Navigation Destinations:** `SCR-003` (`Get Started` / `Next` / `Skip`), `SCR-039` (`Restore from Backup`).
- **Layout Structure:** Centered hero illustration + Finzera black pin-`F` lockup + 3-slide swipeable value carousel (`Track Offline`, `Smart Budgets & Debts`, `Encrypted Backups`) + bottom CTA stack (`Get Started` primary button, `Restore Existing Backup` outline button).
- **Header & Navigation:** Top-right `Skip` ghost button jumping straight to `SCR-003`; no bottom bar; Android Back exits app after confirm or minimizes.
- **Components:** `PageSurface`, Horizontal Pager, Pagination Dots, `AppButton` (`primary`, `outline`, `ghost`).
- **Fields & Defaults:** Slide index `0`.
- **User Actions:** Swipe/tap `Next`, tap `Skip`, tap `Restore Existing Backup`.
- **Validation & Business Rules:** `FR-FND-002`, `PR-003`, `OD-004`, `OD-010`.
- **States:** *Loading:* Static local assets (instant). *Empty/Error/Disabled:* N/A. *Success:* Advances to `SCR-003` or `SCR-039`.
- **Confirmations:** None.
- **Accessibility:** Carousel slide announcements (`"Step 1 of 3"`), `48dp` `Skip` & CTA buttons.

### `SCR-003` — Onboarding Currency & Local Profile
- **Purpose:** Choose initial primary/reporting currency (`OD-011`) and optional local profile display name (`OD-010`).
- **Entry Points:** `SCR-002`.
- **Navigation Destinations:** `SCR-004` (`Continue`), `SCR-002` (Back).
- **Layout Structure:** Scrollable page: top header -> optional `Your Name` `AppInput` (default blank -> greeting uses `"there"`) -> `Primary & Reporting Currency` search field + radio list (`INR ₹` default, `USD $`, `EUR €`, `GBP £`, `AED`, etc.) -> pinned bottom `Continue` `AppButton`.
- **Header & Navigation:** Standard `<` back arrow + `"Set Up Finzera"`. Android Back returns to `SCR-002`.
- **Components:** `PageSurface`, `AppInput`, Search Input, Radio Option Cards, `AppButton`.
- **Fields & Defaults:** `displayName = ""` (optional, max 40 chars); `reportingCurrency = "INR"` (pre-selected).
- **User Actions:** Type optional name, search/select currency, tap `Continue`.
- **Validation Rules:** Selected currency must be valid ISO-4217 code (`FR-CUR-001`).
- **Business Rules:** `FR-FND-002`, `BR-FIN-011`, `OD-010`, `OD-011`.
- **States:** *Loading:* Instant local JSON list. *Empty:* Search with no match renders `EmptyState` (`"No matching currency"`). *Error:* Inline error if DB preference write fails. *Success:* Advances to `SCR-004`. *Disabled:* `Continue` disabled only if currency list selection cleared.
- **Confirmations:** None.
- **Accessibility:** Radio items declare `accessibilityRole="radio"` and `accessibilityState={{ selected }}`.

### `SCR-004` — Onboarding Set App PIN
- **Purpose:** Allow optional 4–6 digit local App Lock PIN setup during onboarding.
- **Entry Points:** `SCR-003`.
- **Navigation Destinations:** `SCR-005` (if PIN confirmed & device supports biometrics), `SCR-007` (if skipped or no biometric hardware).
- **Layout Structure:** Centered lock icon badge -> `"Protect Finzera with a PIN"` -> 4–6 dot PIN indicator -> custom numeric keypad (`0–9`, Backspace) -> step toggle (`Create PIN` -> `Confirm PIN`) + bottom `Skip for now` ghost button.
- **Header & Navigation:** `<` Back to `SCR-003`.
- **Components:** `PageSurface`, PIN Dot Indicator, Numeric Keypad (`48dp+` keys), `AppButton` (`ghost`), `StateBanner`.
- **Fields & Defaults:** `pinLength` 4–6 digits, `step = 'CREATE' | 'CONFIRM'`.
- **User Actions:** Tap digits, backspace, switch 4/6 digit option, or tap `Skip for now`.
- **Validation Rules:** `/^\d{4,6}$/`; confirmation digits must match creation digits (`AppPinPolicy.ts`).
- **Business Rules:** `FR-SEC-001`, `NFR-SEC-002`, `OD-009` (displays concise local-only PIN notice).
- **States:** *Loading:* Brief PBKDF2 (`600,000` iter) hashing indicator on confirm. *Empty:* Unfilled dots. *Error:* Shake animation + `"PINs didn't match. Try again."`. *Success:* Saves verifier in `SecureStore` and advances. *Disabled:* Keypad disabled during hashing.
- **Confirmations:** None.
- **Accessibility:** Keypad announces `"Digit 1"` etc.; PIN dots announce `"4 of 6 digits entered"` without reading digits aloud.

### `SCR-005` — Onboarding Enable Biometric
- **Purpose:** Offer Android Fingerprint / Face Biometric unlock enrollment after PIN creation.
- **Entry Points:** `SCR-004` (only when PIN set and `BiometricAuthService.isAvailable()` is true).
- **Navigation Destinations:** `SCR-007` (`Enable` or `Skip for now`).
- **Layout Structure:** Centered fingerprint/biometric icon -> explanatory copy -> `Enable Biometric Unlock` primary CTA + `Skip for now` ghost CTA.
- **Header & Navigation:** `<` Back to `SCR-004`.
- **Components:** `PageSurface`, `AppIcon`, `AppButton` (`primary`, `ghost`), `StateBanner`.
- **Fields & Defaults:** `biometricEnabled = false`.
- **User Actions:** Tap `Enable Biometric Unlock` (invokes Android `BiometricPrompt`), tap `Skip for now`.
- **Validation & Business Rules:** `FR-SEC-001`, `FR-FND-002`; seeds default Expense/Income categories & completes onboarding (`onboarding_completed = 1`) before entering `SCR-007`.
- **States:** *Loading:* Spinner while seeding categories & writing settings. *Error:* Biometric cancel/fail shows non-blocking banner (`"You can enable biometrics later in Security & Privacy"`). *Success:* Lands on `SCR-007`.
- **Confirmations:** None.
- **Accessibility:** Clear label on `Enable Biometric Unlock`.

### `SCR-043` — Help & About & `SCR-044` — Recovery Diagnostics
- **`SCR-043` Help & About:** Entry from `SCR-033` (`More`) or `SCR-041` (`Settings`). Shows official Finzera logo (`OD-004`), app version, MIT License, `"100% Local-First Privacy"` summary, offline Accounting Rules FAQ (Transfers, Credit Cards, Debts, Multi-Currency), and `Recovery Diagnostics` row -> `SCR-044`. Android Back pops stack.
- **`SCR-044` Recovery Diagnostics:** Entry from `SCR-001` (boot/rollback error), `SCR-038`, or `SCR-043`. Shows SQLCipher status (`active`/`error`), `restore_state.json` safety marker inspection, last error (sanitized via `Logger.redactText`), and `Retry Initialization` + `Restore from Backup` (`SCR-039`) buttons.

---

## Module 02 — Home Dashboard (`SCR-007`)

### `SCR-007` — Home Dashboard
- **Purpose:** Primary financial command center showing Net Cash/Card Balance (`OD-012`), period cashflow KPIs, Quick Actions, Accounts & Credit Card strip, Budgets overview, Debt snapshot, and Recent Transactions.
- **Entry Points:** Tab 1 (`Home`), Onboarding finish, Restore reset.
- **Navigation Destinations:** `SCR-010` (Quick Actions / FAB), `SCR-011` (Recent Tx tap), `SCR-015` (Accounts `View All`), `SCR-016` (Account card tap), `SCR-018` (Budgets `View All`), `SCR-019` (Budget tap), `SCR-026` (Debt summary tap), `SCR-036` (Bell icon), Tab 2 `Transactions` (Recent `View All`).
- **Layout Structure:** Single vertical `ScrollView` with `paddingHorizontal: 16dp` + floating `+` FAB bottom-right above `BottomTabBar`:
  1. **Header Row:** Local avatar badge + greeting (`"Good morning, <Name>"`) + local date + Notification Bell (`IconButton` with unread red dot).
  2. **Hero Balance Card (`primaryGradient`):** `"Net Cash/Card Balance"` + Reporting Currency badge (`INR`) + Eye privacy toggle (`48dp`); bold `displayHero` converted total (`OD-012`); compact 2-pill footer (`Liquid Assets: ₹X` | `Card Outstanding: ₹Y`); if any foreign account lacks an FX rate (`OD-016`), displays amber `Rate unavailable · Tap for breakdown` pill opening `FxRateDetailSheet`.
  3. **Period Selector & KPI Triplet:** `Today | Week | Month | Year` `SegmentedControl` + 3 equal cards (`Income` green `+`, `Expense` red `-`, `Savings` blue/purple) in reporting currency.
  4. **Quick Actions Strip:** 3 equal tiles (`Add Expense`, `Add Income`, `Transfer`).
  5. **Accounts & Cards Strip:** `Accounts` + `View All` header -> horizontal `ScrollView` of `AccountCard` minis (Bank, Wallet, Credit Card showing native currency + converted subtitle if foreign).
  6. **Budgets Snapshot:** `Budgets` + `View All` -> top 2–3 `BudgetProgressCard` items.
  7. **Debts Snapshot (Compact):** Shows `Money Lent (Receivable)` & `Money Borrowed (Liability)` summary card tapping through to `SCR-026`.
  8. **Recent Transactions:** `Recent Transactions` + `View All` -> up to `5` `TransactionRow` items.
- **Header & Navigation:** Custom greeting header; `BottomTabBar` visible with `Home` active; Android Back on Home backgrounds app cleanly.
- **Components:** `GradientSurface`, `IconButton`, `SegmentedControl`, `MetricCard`, `AccountCard`, `BudgetProgressCard`, `TransactionRow`, `FloatingActionButton`, `EmptyState`, `FxRateDetailSheet`.
- **Fields & Defaults:** `period = defaultAnalysisPeriod` (default `Month`); `hideBalances` loaded from `SecurityPreferences`.
- **User Actions:** Toggle eye icon (`hideBalances`), switch period pill, tap FX chip -> `FxRateDetailSheet`, tap Quick Action -> `SCR-010`, tap any account/budget/tx/debt/bell -> navigate, tap `+` FAB -> `SCR-010`.
- **Validation & Business Rules:** `FR-HOM-001..002`, `FR-CUR-001`, `BR-FIN-001..005`, `BR-FIN-018`, `BR-FIN-019`, `OD-012`.
- **States:** *Loading:* Instant local SQLite render (no loading skeletons for dashboard data). *Empty:* First-time prompt cards (`"Add your first account"`, `"Log your first expense"`). *Error:* `StateBanner` with `Retry`. *Success:* Live aggregated values. *Disabled:* N/A.
- **Confirmations:** None.
- **Accessibility:** Eye button announces `"Hide balances"` / `"Show balances"`; KPI cards announce `"Income, plus 75,000 rupees"`; Bell announces unread count.

---

## Module 03 — Transactions & Search (`SCR-008`, `SCR-010`, `SCR-011`, `SCR-012`, `SCR-014`)

### `SCR-008` — Transactions List
- **Purpose:** Browse, search, and multi-filter all historical transactions grouped by local date (`UI-012`, `UI-022`, `UI-058`).
- **Entry Points:** Tab 2 (`Transactions`), `Home -> Recent Transactions -> View All`, Tag/Category drilldowns.
- **Navigation Destinations:** `SCR-010` (`+` FAB), `SCR-011` (row tap), `SCR-012` (`Filter` funnel), `SCR-013` (`Day` pill), `SCR-014` (`Custom` pill).
- **Layout Structure:** Top Header (`Transactions` + Search icon + Filter icon with active-count badge) -> collapsible inline Search Bar (`UI-022`) -> Type Tabs (`All | Expense | Income | Transfer`) -> View Mode Pills (`Day | Calendar | Custom`) -> `< Date Range >` navigator -> active Filter Chips strip -> KPI Triplet (`Income | Expense | Net` in reporting currency, or FX-unavailable banner) -> `SectionList` grouped by date (`Today, Jan 23 · Net -₹2,700`) -> `+` FAB.
- **Header & Navigation:** Tab root header; Android Back clears active Search/Filters first or returns to `Home` tab.
- **Components:** `SegmentedControl`, `SearchField`, `FilterChipGroup`, `MetricCard`, `TransactionRow`, `SectionList`, `FloatingActionButton`, `EmptyState`, `UndoSnackbar`.
- **Fields & Defaults:** `typeTab = 'ALL'`, `viewMode = defaultTxView` (`Calendar`/Month default), `searchQuery = ''`.
- **User Actions:** Toggle search bar & type query (`250ms` debounce), open Filter Sheet (`SCR-012`), switch type/view tabs, tap `<` / `>` period arrows, remove individual filter chips (`×`), tap tx -> `SCR-011`, tap `+` -> `SCR-010`.
- **Validation & Business Rules:** `FR-TRN-007`, `FR-SRC-001`, `BR-FIN-001` (`Transfer` rows shown in `All`/`Transfer` lists, never included in Income/Expense KPIs), `BR-FIN-019`.
- **States:** *Loading:* Instant local SQLite query render (no skeleton rows; zero toasts on tab/filter taps). *Empty:* `"No transactions yet"` + `Add Transaction` button (or `"No results for current filters"` + `Clear Filters`). *Error:* `StateBanner` + `Retry`. *Success:* Instant filtered list (optional `UndoSnackbar` when returning from a reversible soft-delete). *Disabled:* N/A.
- **Confirmations:** None.
- **Accessibility:** Filter button announces `"Filters, 2 active"`; daily section headers marked `accessibilityRole="header"`.

### `SCR-010` — Add / Edit / Duplicate Transaction (`UI-017..021`, `UI-039`)
- **Purpose:** Unified creation, editing, and duplication form for `Expense`, `Income`, `Transfer` (including Credit Card `Pay Now`), and `Split Expense`.
- **Entry Points:** All `+` FABs, Home Quick Actions, `SCR-011` (`Edit` / `Duplicate`), `SCR-016` (`Pay Now`), `SCR-013` Day View.
- **Navigation Destinations:** `goBack()` on save/cancel; `CategorySelectorSheet`, `AccountSelectorSheet`, `CurrencyPickerSheet`, `TagSelectorSheet`, `ContactPickerSheet`, `FxRateDetailSheet`.
- **Layout Structure:** Scrollable form with pinned bottom primary CTA:
  1. Top Type Selector Cards (`Expense` red, `Income` green, `Transfer` blue — locked/read-only if editing a linked Transfer/Split boundary or changeable on standard create).
  2. Tinted Hero Amount Card (`AmountInput` + tappable Currency Badge defaulting to selected account's currency). If Tx Currency != Account/Reporting Currency, shows **Converted Preview + Rate Chip** (`FxConversionBanner`).
  3. **Dynamic Fields by Variant:**
     - **Expense (`UI-018`):** `Category *` (with `Split across categories` switch opening `SplitExpenseEditor`), `Paid from *` (`AccountSelector`), `Date & Time *`, `Description (0/200)`.
     - **Income (`UI-019`):** `Category *` (Income categories), `Received into *` (Bank/Wallet/Card credit), `Date & Time *`, `Description`.
     - **Transfer (`UI-020`, `UI-039`):** `From Account *`, `To Account *` (incl. Credit Card), **Cross-Currency Preview Card** (appears automatically when `from.currency !== to.currency`, showing `Debit`, `Credit`, `Applied Rate`, `Timestamp/Source`, or `Rate Unavailable` warning), `Date & Time *`, `Description`.
  4. Quick-Attach Pill Strip: `# Tags` (`TagSelectorSheet`), `Contact` (`ContactPickerSheet`), `Attachment` (Camera/Gallery/PDF `<= 15 MiB` with thumbnail chips), `Note` (expandable multiline).
  5. Pinned Bottom CTA: `Save Expense` / `Save Income` / `Save Transfer` (`AppButton variant="primary"`).
- **Header & Navigation:** `<` Close/Back + title (`Add Transaction` / `Edit Transaction` / `Pay Credit Card`); dirty-form Android Back guard (`"Discard unsaved changes?"`).
- **Components:** Type Selector Triplet, `AmountInput`, `CurrencyPickerSheet`, `FxConversionBanner`, `SplitExpenseEditor`, `AccountSelectorSheet`, `CategorySelectorSheet`, `DatePickerField`, `TimePickerField`, `AppInput`, `TagSelectorSheet`, `ContactPickerSheet`, Attachment Strip, `AppButton`.
- **Fields & Defaults:** `type = initialType ?? 'EXPENSE'`, `date/time = defaultTransactionDate` (`today`/`now`), `account = presetAccountId ?? defaultPaymentAccount`, `category = preset ?? defaultExpenseCategory`.
- **User Actions:** Switch type, type amount, change tx currency, toggle Split mode & add/remove split rows, pick account(s)/category/date/time/tags/contact/receipts, tap FX rate chip, tap `Save`.
- **Validation Rules:** `amount_minor > 0`; active non-archived account(s) & category; `fromAccount !== toAccount`; if Split ON: `splits.length >= 2` and `SUM(splits) === parent_amount_minor`; attachment `<= 15 MiB` & allowed MIME; cross-currency transfer requires valid rate state (`OD-016`).
- **Business Rules:** `FR-TRN-001..005`, `FR-CUR-001`, `BR-FIN-001..003`, `BR-FIN-009`, `BR-FIN-014`, `BR-FIN-016`, `BR-FIN-019`.
- **States:** *Loading:* Instant local load on Edit (no skeleton); inline `ActivityIndicator` on Save button only while `TransactionManager` DB write has not completed. *Error:* Inline field errors under invalid inputs + inline `StateBanner` on commit failure. *Success:* Updates ledger immediately and navigates back (`goBack()`) without a routine save toast. *Disabled:* Save disabled while saving or if critical inputs blank/invalid (with accessible hint explaining why).
- **Confirmations:** Dirty-form discard dialog; Credit Card cash-advance warning if `fromAccount.type === 'CREDIT_CARD'` (`BR-FIN-016`); Card overpayment warning if `transfer > card.outstanding`.
- **Accessibility:** Required fields announce `"required"`; inline errors use `accessibilityLiveRegion="polite"`.

### `SCR-011` — Transaction Details (`UI-016`)
- **Purpose:** Full audit view of a single transaction showing original & reporting amounts, splits, tags, contact, attachments, notes, and mutation actions.
- **Entry Points:** Tap any `TransactionRow`.
- **Navigation Destinations:** `SCR-010` (`Edit` / `Duplicate`), `SCR-035` / Attachment Viewer modal (tap thumbnail), `SCR-025` (`Add to Schedule`), Partial Refund Sheet, `goBack()`.
- **Layout Structure:** Tinted Hero Card (category icon, title, category/subcategory, type badge, signed original amount + muted reporting equivalent + `FX Rate Info` tap pill if converted) -> Grouped `KeyValueRow` card (`Date & Time`, `Account` [or `From -> To`], `Category` or `Split Breakdown`, `Tags` pills, `Contact`, `Description`, `Attachments` gallery + `+ Add`, `Notes`, `Scheduled Link` if auto-posted) -> Fixed Bottom 3-Button Bar (`Edit`, `Duplicate`, `Delete`).
- **Header & Navigation:** `<` Back + `Transaction Details` + `...` Overflow Menu (`Edit`, `Duplicate`, `Record Refund` [Expense only], `Add to Schedule`, `Share Text Summary`, `Delete`).
- **Components:** `MetricCard`, `StatusPill`, `KeyValueRow`, `FxConversionBanner`, Attachment Thumbnails, `AppButton`, `ConfirmationModal`, Overflow Sheet.
- **Validation & Business Rules:** `FR-TRN-005..006`, `BR-FIN-009`, `BR-FIN-013`, `BR-FIN-015` (debt-linked ledger entries disable `Edit`/`Delete` with link `"Manage via Debt Details"`).
- **States:** *Loading:* Instant local record load (no skeleton). *Error:* Missing/deleted transaction inline `StateBanner`. *Success:* Updated details immediately on edit return; soft-delete confirms via `ConfirmationModal` and returns with optional `UndoSnackbar`.
- **Confirmations:** `"Delete transaction?"` explaining exact balance/card reversal (`"SBI Bank will be credited +₹2,450"`).
- **Accessibility:** Overflow menu & thumbnail previews carry descriptive labels.

### `SCR-012` — Filter Transactions (Bottom Sheet) (`UI-023`, `UI-123`)
- **Purpose:** Multi-criteria modal bottom sheet filtering transactions by Type, Date Range, Accounts, Categories, Tags, Amount Min/Max, and Scheduled inclusion.
- **Entry Points:** Filter funnel icon on `SCR-008`, `SCR-009`, `SCR-013`, `SCR-040`.
- **Navigation Destinations:** Dismisses returning filter object to caller (`Apply Filters`) or clears (`Reset`).
- **Layout Structure:** `BottomSheetModal` (`maxHeight: 88%`): Header (`Filter Transactions` + `X`) -> scrollable filter rows (`Transaction Type`, `Date Range`, `Account(s)`, `Category(ies)` [including archived marked `(Archived)`], `Tags`, `Amount Range Min/Max`, `Include Scheduled Transactions` `AppSwitch`) -> pinned footer (`Reset` outline button + `Apply Filters` primary button).
- **Validation:** `minAmount <= maxAmount`; `fromDate <= toDate`.
- **Business Rules:** `FR-TRN-007`, `FR-SRC-001`, `BR-FIN-010`.
- **Accessibility:** Hardware Back dismisses; switch announces state.

### `SCR-014` — Custom Date View (`UI-015`)
- **Purpose:** Dedicated custom date range filter configuration and grouped results screen.
- **Entry Points:** `Custom` view pill on `SCR-008`.
- **Navigation Destinations:** `SCR-010`, `SCR-011`, `SCR-012`, `goBack()`.
- **Layout Structure:** Collapsible top Filter Builder (`From`/`To` `DatePickerField`, `Type` 4-tile selector, `Account`, `Category`, `Tags`, `Amount Min/Max`, `Include Scheduled`, `Apply` / `Reset`) transitioning cleanly into Grouped Results (`Transactions (N)`, `Sort` selector, KPI Triplet, `SectionList`, `+` FAB).
- **Validation & States:** Rejects `From > To` inline; renders local results immediately without skeletons (brief inline `ActivityIndicator` only if a wide custom query takes noticeable time), `"No results for custom range"` (`Modify Filters`), or live results.

---

## Module 04 — Scheduled Transactions (`SCR-024`–`SCR-025`)

### `SCR-024` — Scheduled Transactions (`UI-025`, `UI-027`, `UI-029`, `UI-030`)
- **Purpose:** View and manage recurring bills, income, transfers, and payment reminders.
- **Entry Points:** `SCR-033` (`More -> Scheduled Transactions`), `SCR-009` (`Calendar` link).
- **Navigation Destinations:** `SCR-025` (`+` FAB / Edit), Schedule Detail Sheet (`UI-027`, showing History `UI-029` + `Pause/Resume/Skip/Edit/Delete`).
- **Layout Structure:** Header (`Scheduled` + Calendar jump + `...` menu) -> 3-column summary banner (`Active schedules`, `Upcoming this week`, `Monthly total` in reporting currency) -> Filter pills (`All | Expense | Income | Reminder`) -> Rule cards (icon, title, amount + currency + cadence day, `Next: Jan 05`, active `AppSwitch`) -> Bottom `Next Payment` highlight banner -> `+` FAB.
- **Business Rules:** `FR-SCH-001..002`, `BR-FIN-001..003`, `OD-015`.
- **States:** *Empty:* `"No schedules yet"` + `Create Schedule`. *Paused:* Muted card + `Paused` pill + `Resume` action. *Error:* Warning pill if linked account/category archived or auto-post failed.
- **Confirmations:** `"Skip next occurrence?"` / `"Delete schedule?"` (clarifying historical posted transactions remain intact).

### `SCR-025` — Add / Edit Schedule (`UI-026`, `UI-028`)
- **Purpose:** Create or edit a recurring Expense, Income, or Transfer schedule.
- **Entry Points:** `SCR-024` (`+` FAB / Detail `Edit`), `SCR-011` (`Add to Schedule`).
- **Navigation Destinations:** `goBack()`.
- **Fields & Defaults:** `Title *`, `Type *` (`Expense`/`Income`/`Transfer`), `Amount *`, `Category *`, `Account *` (`To Account *` if Transfer), `Frequency *` (`Daily/Weekly/Monthly/Yearly/Custom`), `Interval` (`1`), `Start Date *` (today), `End Date` (optional), `Mode` (`Auto-Post` vs `Reminder-Only`), `Reminder` (`AppSwitch` + `Days before`: `0/1/2/3/7`).
- **Validation:** `amount_minor > 0`, `interval >= 1`, `end_date >= start_date`, `from !== to`.
- **Confirmations:** Dirty-form discard guard.

---

## Module 05 — Accounts & Cards (`SCR-015`–`SCR-017`)

### `SCR-015` — Accounts & Cards (`UI-031`)
- **Purpose:** Categorized overview of all Bank Accounts, Wallets, and Credit Cards with converted Net Cash/Card Balance (`OD-012`) and per-currency subtotals (`OD-011`).
- **Entry Points:** `SCR-033` (`More`), `SCR-007` (`Accounts -> View All`).
- **Navigation Destinations:** `SCR-016` (tap account), `SCR-017` (`+ Add Account` / `+` FAB), `SCR-032` (`Net Worth` shortcut).
- **Layout Structure:** Header (`Accounts` + Search + Filter) -> Hero Gradient `Net Cash/Card Balance` card (with eye toggle + `Bank & Wallet` vs `Credit Card Due` breakdown + `FX` pill if multi-currency) -> Type Pills (`All | Bank | Wallet | Credit Card`) -> Grouped Sections (`Bank Accounts (N)`, `Wallets (N)`, `Credit Cards (N)`) showing native currency balances per row + converted reporting-currency subtotal when multi-currency -> Archived collapsible section -> Bottom `+ Add Account` button & `+` FAB.
- **Business Rules:** `FR-ACC-001..002`, `FR-CUR-001`, `BR-FIN-002`, `BR-FIN-010`, `BR-FIN-019`, `OD-012`.
- **States:** *Empty:* `"No accounts yet"` + `Add Account`. *Unavailable FX:* Per-currency section subtotals + conversion warning pill.

### `SCR-016` — Account / Card Details (`UI-032`, `UI-037`, `UI-038`)
- **Purpose:** Inspect single account balance/credit utilization, opening balance, credit card cycle dates, execute `Pay Now` or `Balance Adjustment`, archive, and browse account transactions (`UI-037`).
- **Entry Points:** `SCR-015`, `SCR-007` Accounts strip.
- **Navigation Destinations:** `SCR-017` (`Edit`), `SCR-010` (`Pay Now` pre-filling Bank->Card Transfer, or `+ Add Transaction`), `SCR-011`, `BalanceAdjustmentSheet` (`UI-038`).
- **Layout Structure:** Header (Account Name + `Edit` + `...` `Archive/Unarchive`) -> Hero Card (Bank/Wallet: Native `Current Balance` + `Opening Balance`; Credit Card: Red `Outstanding`, `Credit Limit`, utilization bar, `Available Credit`, `Statement Day`, `Due Day`, `Pay Now` primary button) -> Quick Row (`Balance Adjustment`, `Add Transaction`) -> `Account Transactions` filtered list in native currency.
- **Validation & Business Rules:** `FR-ACC-001..003`, `BR-FIN-002`, `BR-FIN-003`, `BR-FIN-010`, `BR-FIN-012`.
- **Confirmations:** Archive warning if non-zero balance/outstanding (`"Account has ₹10,000 balance. Archive anyway?"`); Balance Adjustment shows exact `delta` before confirming.

### `SCR-017` — Add / Edit Account (`UI-033..036`)
- **Purpose:** Create or edit a Bank Account, Cash/Digital Wallet, or Credit Card.
- **Entry Points:** `SCR-015`, `SCR-016`.
- **Navigation Destinations:** `goBack()`, `CurrencyPickerSheet`.
- **Fields & Defaults:** `Account Type *` (`Bank | Wallet | Credit Card` — locked on edit), `Account Name *`, `Currency *` (`CurrencyPickerSheet` defaulting to primary currency; locked once transactions exist per `BR-FIN-019`), `Opening Balance *` (or `Opening Outstanding` for Card, >= 0), optional `Institution`, optional `Last 4 Digits`, `Icon & Color`. Credit Card adds `Credit Limit * (> 0)`, `Statement Day (1–31)`, `Due Day (1–31)`.
- **Validation:** Unique active account name (case-insensitive); `credit_limit_minor > 0`; cycle days `1..31`; `opening >= 0`.

---

## Module 06 — Budgets (`SCR-018`–`SCR-020`)

### `SCR-018` — Budgets (`UI-040`)
- **Purpose:** Monitor overall and category-scoped spending limits across periods in the reporting currency.
- **Entry Points:** `SCR-033` (`More`), `SCR-007` (`Budgets -> View All`).
- **Navigation Destinations:** `SCR-019` (tap budget), `SCR-020` (`+` FAB / `Create Budget`), `SCR-030` (Analytics icon).
- **Layout Structure:** Header (`Budgets` + Analytics + Filter) -> Period Navigator (`< December 2026 >`) -> Hero Gradient Overall Budget card (`Budget | Spent | Remaining` + `66% used` track) -> `Category Budgets` list (`BudgetProgressCard` showing `<75%` green, `75–89%` amber, `>=90%` red, `>100%` `Exceeded` badge + overage banner) -> `+` FAB.
- **Business Rules:** `FR-BUD-001`, `BR-FIN-001`, `BR-FIN-013`, `BR-FIN-014`, `BR-FIN-019`.
- **States:** *Empty:* `"No budgets yet"` + `Create Budget`. *Unavailable FX:* Warning banner when foreign-currency expenses lack conversion rate (`OD-016`).

### `SCR-019` — Budget Details (`UI-041`, `UI-045`)
- **Purpose:** Detailed utilization breakdown, alert threshold status (`50%/75%/90%/100%`), and matching expense transactions for one budget.
- **Entry Points:** `SCR-018`, Budget notification deep link.
- **Navigation Destinations:** `SCR-020` (`Edit`), `SCR-011` (matching expense row), `goBack()`.
- **Confirmations:** `"Delete budget?"` (does not affect transactions).

### `SCR-020` — Add / Edit Budget (`UI-042..044`)
- **Purpose:** Create or modify an Overall or Category-scoped budget.
- **Entry Points:** `SCR-018`, `SCR-019`.
- **Navigation Destinations:** `goBack()`, `BudgetCategorySelectionSheet` (`UI-044`).
- **Fields & Defaults:** `Budget Name *`, `Limit Amount *` (in reporting currency), `Period Type` (`Monthly` default | `Weekly` | `Yearly` | `Custom`), `Start/End Dates`, `Categories` (`All Categories` or multi-select Expense categories), `Alert Thresholds` (`50%`, `75%`, `90%`, `100%` toggles).
- **Validation:** `limit_minor > 0`, `end_date >= start_date`, overlap warning if duplicate category+period exists.

---

## Module 07 — Categories (`SCR-021`–`SCR-022`) & Module 08 — Tags (`SCR-023`)

### `SCR-021` — Categories (`UI-046..049`)
- **Purpose:** Browse, add, edit, and archive Expense & Income categories and subcategories.
- **Entry Points:** `SCR-033` (`More`).
- **Navigation Destinations:** `SCR-022` (`+` FAB / `Edit` / `+ Add Subcategory`), Category Action Sheet (`UI-049`), `SCR-008` (View Transactions).
- **Layout Structure:** Header -> `Expense | Income` `SegmentedControl` -> expandable Category cards showing icon badge, name, subcategory count, and archived section toggle -> `+` FAB.
- **Business Rules:** `FR-CAT-001`, `BR-FIN-010` (hard delete blocked if used; archive keeps history intact).

### `SCR-022` — Add / Edit Category (`UI-050..052`)
- **Purpose:** Create or edit a Category or Subcategory.
- **Fields & Defaults:** `Name *`, `Type` (`Expense` | `Income` — locked if parent chosen or tx exist), `Parent Category` (`None` = top-level, or active parent of same type), `Icon Picker` grid, `Color Swatch` grid.
- **Validation:** Unique active name within `(tx_type, parent_id)`.

### `SCR-023` — Tags Management (`UI-054..058`)
- **Purpose:** Create, rename, recolor, merge/delete custom tags and jump to tag-filtered transactions (`UI-058`).
- **Entry Points:** `SCR-033` (`More`).
- **Navigation Destinations:** Inline `Add/Edit Tag` sheet (`UI-055/056`), Tag Action Sheet (`UI-057`), `SCR-008` (`presetTagId`).
- **Validation & Confirmations:** Unique case-insensitive tag name (`1–32` chars); `"Delete tag '#Trip'? Existing transactions will be kept without this tag."`


---

## Module 09 — Debts & Contacts (`SCR-026`–`SCR-028`)

### `SCR-026` — Debts & Contacts (`UI-059..062`, `UI-064..065`)
- **Purpose:** Track Money Lent (Receivables) and Money Borrowed (Liabilities) alongside a local Contacts directory without distorting Income or Expenses.
- **Entry Points:** `SCR-033` (`More`), `SCR-007` (Debt summary card).
- **Navigation Destinations:** `SCR-027` (`Debt Details`), `SCR-028` (`Contact Details`), `AddDebtSheet` (`Lending`/`Borrowing`), `AddContactSheet`.
- **Layout Structure:** Header (`Debts & Contacts` + Search) -> Summary Card (`Total Receivable` green vs `Total Liability` red in reporting currency + per-currency breakdown if mixed, `OD-011`) -> `Lending | Borrowing | Contacts` `SegmentedControl` -> Filter pills (`All | Open | Partial | Settled`) -> Debt cards (Contact avatar, name, remaining / principal, due date badge, progress bar) -> `+` FAB.
- **Business Rules:** `FR-DBT-001..002`, `BR-FIN-004`, `BR-FIN-005`, `BR-FIN-008`.
- **States:** *Empty:* `"No lending or borrowing records"` + `Add Lending` / `Add Borrowing` buttons. *Error:* `StateBanner`.

### `SCR-027` — Debt Details & Repayments (`UI-063`, `UI-069`, `UI-070`)
- **Purpose:** Inspect principal, remaining balance, linked account, due date, reminder toggle, and chronological partial/full repayment history (`UI-070`).
- **Entry Points:** `SCR-026`, `SCR-028`, Debt reminder notification.
- **Navigation Destinations:** `RecordRepaymentSheet` (`UI-069`), `SCR-011` (view linked cashflow movement), `goBack()`.
- **User Actions:** Tap `Record Repayment` (pre-fills `remaining_minor` with editable partial amount), edit/delete individual repayment (`BR-FIN-009`), toggle due-date reminder, delete entire debt (with reversal confirm).
- **Validation Rules:** `0 < repayment_minor <= remaining_minor`; repayment account active Bank/Wallet (`BR-FIN-006..008`).
- **Confirmations:** `"Delete repayment? Remaining balance will increase and account balance will be reversed."`

### `SCR-028` — Contact Details (`UI-067`, `UI-068`)
- **Purpose:** Person-level summary showing net receivable/liability for one contact, open/settled debts, and linked transactions.
- **Entry Points:** `SCR-026` (`Contacts` tab).
- **Navigation Destinations:** `SCR-027`, `SCR-010`, `AddDebtSheet` (`presetContactId`), Edit Contact Sheet.
- **Validation & Confirmations:** Hard delete blocked while open/historical debts exist (offer Archive instead).

---

## Module 10 — Calendar & Day View (`SCR-009`, `SCR-013`)

### `SCR-009` — Calendar View (`UI-014`, `UI-087`, `UI-089`, `UI-090`)
- **Purpose:** Temporal monthly calendar grid showing color-coded activity dots (`Green = Income`, `Red = Expense`, `Blue = Transfer`, `Purple/Ring = Scheduled/Due`) plus selected-day KPIs and transaction list.
- **Entry Points:** Tab 3 (`Calendar`).
- **Navigation Destinations:** `SCR-013` (`See All`), `SCR-011` (row tap), `SCR-010` (`+` FAB preset to `selectedDate`), `SCR-012` (Filter funnel), `SCR-024` (Scheduled link).
- **Layout Structure:** Header (`Calendar` + Filter icon) -> Month Switcher (`< January 2025 >`) -> 7-column weekday header (respecting `week_starts_on`) -> Month Grid (selected day highlighted solid purple; up to 4 indicator dots beneath day number) -> Legend row (`Income`, `Expense`, `Transfer`, `Scheduled`) + `Today` pill button -> Selected-Day header + KPI Triplet (`Income | Expense | Net` in reporting currency) -> Selected-day transactions & upcoming scheduled/debt due cards (`UI-089`, `UI-090`) + `+` FAB.
- **Business Rules:** `FR-CAL-001`, `ASM-004` (local `YYYY-MM-DD` grouping), `BR-FIN-001`.
- **States:** *Empty Day:* `"No transactions on this date"` + `Add Transaction`. *Accessibility:* Each date cell announces `"January 23, 2025, has income, expense, and transfer, selected"`.

### `SCR-013` — Day View (`UI-013`, `UI-088`)
- **Purpose:** Chronological timeline of all transactions for a single calendar date (`SCR-013`).
- **Entry Points:** `SCR-008` (`Day` pill), `SCR-009` (`See All`).
- **Navigation Destinations:** `SCR-010` (`+` FAB preset to current day), `SCR-011` (card tap), `SCR-012` (Filter funnel), `goBack()`.
- **Layout Structure:** Header (`Day View` + Date Picker icon + Filter icon) -> `< Thu, Jan 23, 2025 >` bar -> Daily KPI Triplet -> `Transactions (N)` + `Sort` dropdown (`Time Earliest`, `Time Latest`, `Amount High`, `Amount Low`) -> Vertical timeline rail with purple node dots, time pills (`08:10 AM`), and `TransactionRow` cards -> `+` FAB.

---

## Module 11 & 20 — Analysis, Reports & Insights (`SCR-030`–`SCR-031`)

### `SCR-030` — Analysis & Insights (`UI-072..076`, `UI-122`)
- **Purpose:** Visual financial analytics across `Day`, `Week`, `Month`, `Year`, and `Custom` ranges with deterministic spending insights.
- **Entry Points:** Tab 4 (`Analysis`), `SCR-018` (`Analytics` icon).
- **Navigation Destinations:** `SCR-031` (`Detailed Reports` / `See All`), `SCR-040` (Export), `SCR-012` (Filter funnel), `SCR-008` (Category slice drilldown).
- **Layout Structure:** Header (`Analysis` + Calendar/Custom icon + Filter icon) -> Period Pills (`Day | Week | Month | Year | Custom`) -> `< January 2025 >` bar -> KPI Triplet (`Income | Expense | Net` in reporting currency; shows `FxConversionBanner` if multi-currency snapshot unavailable) -> **Spending by Category** (`DonutChartCard` with center total + legend % + `See All`) -> **Income vs Expense** (`GroupedBarChartCard` 5-month or period bars) -> **Monthly Trend** (`TrendLineChartCard`) -> **Financial Insights** (`UI-122` deterministic % delta callouts).
- **Business Rules:** `FR-ANA-001`, `FR-INS-001`, `BR-FIN-001`, `BR-FIN-013`, `BR-FIN-014`, `BR-FIN-019`.
- **States:** *Loading:* Immediate local render (brief inline calculating indicator only when an expensive multi-period range is computing). *Empty:* `"No Data Found"` empty chart placeholder. *Accessibility:* Every chart renders a full tabular breakdown in the legend (`"Food & Dining, 38%, 12,350 rupees"`).

### `SCR-031` — Detailed Reports & Financial Summary (`UI-077..082`, `UI-084..086`)
- **Purpose:** Deep-dive multi-tab reporting (`Overview | Income | Expense | Category`) covering Cash Flow, Savings, Account, Credit Card, Debt, and Budget Performance reports plus one-tap `PDF/XLSX/CSV` export.
- **Entry Points:** `SCR-030` (`Detailed Reports` / `See All`).
- **Navigation Destinations:** `ExportOptionsSheet`, `SCR-040`, `SCR-032` (`Net Worth`), `SCR-008` (drilldown).
- **Layout Structure:** Tab bar (`Overview | Income | Expense | Category`) -> Period & Filter bar -> Tab-specific report cards:
  - `Overview`: Cash Flow KPIs, Savings Rate, Budget Performance summary (`UI-086`), Financial Summary (`Net Savings`, `Credit Card Due`, `Money Lent`, `Money Borrowed`, `UI-084..085`).
  - `Income`: Income by Category Donut + Account Breakdown (`UI-080`).
  - `Expense`: Expense by Category Donut (splits & refunds netted) + Top Merchants/Tags.
  - `Category`: Sortable ranked category & subcategory spend table.
  - Pinned bottom `Export Report` CTA opening `ExportOptionsSheet` (`PDF`, `XLSX`, `CSV`).

---

## Module 16, 17, 18, 19 — Wealth, Goals, Subscriptions & Receipts (`SCR-029`, `SCR-032`, `SCR-034`, `SCR-035`)

### `SCR-029` — Savings Goals (`UI-115..117`)
- **Purpose:** Create savings targets, track progress %, and record non-expense contributions/withdrawals (`BR-FIN-017`).
- **Entry Points:** `SCR-033` (`More`).
- **Navigation Destinations:** `CreateGoalSheet` (`UI-116`), `GoalDetailsSheet` (`UI-117` with `Contribute` / `Withdraw` / `Archive`), `goBack()`.
- **Validation:** `target_minor > 0`; `withdrawal <= saved_minor`.

### `SCR-032` — Net Worth (`UI-083`)
- **Purpose:** Real-time balance sheet (`Total Assets - Total Liabilities`, `BR-FIN-018`) in reporting currency + native-currency account/debt breakdown.
- **Entry Points:** `SCR-033` (`More -> Accounts & Cards / Net Worth`), `SCR-031`.
- **Navigation Destinations:** `SCR-015`, `SCR-026`, `FxRateDetailSheet`.
- **Layout Structure:** Hero Net Worth Card -> `Assets` section (`Bank Accounts`, `Wallets`, `Lending Receivables`) -> `Liabilities` section (`Credit Card Outstandings`, `Borrowing Liabilities`). Never mixes unconverted currencies (`BR-FIN-019`).

### `SCR-034` — Subscriptions (`UI-118..120`)
- **Purpose:** Track recurring subscriptions (`Netflix`, `Spotify`, etc.), pause/cancel renewals, and view normalized monthly & annual cost.
- **Entry Points:** `SCR-033` (`More`).
- **Navigation Destinations:** `AddSubscriptionSheet` (`UI-119`), `SubscriptionDetailSheet` (`UI-120`), `SCR-025` (optional schedule sync).
- **Validation:** `amount_minor > 0`; `BR-FIN-011` `BigInt` monthly/annual normalization.

### `SCR-035` — Receipts & Documents (`UI-024`, `UI-121`)
- **Purpose:** Centralized gallery of all transaction attachments with search/filter, fullscreen image/PDF viewer (`UI-024`), SHA-256 integrity status badge, and transaction link.
- **Entry Points:** `SCR-033` (`More`), `SCR-011` (Attachment thumbnail tap).
- **Navigation Destinations:** Fullscreen Attachment Viewer modal, `SCR-011` (`View Transaction`), `goBack()`.
- **States:** Corrupted/missing disk file surfaces amber `"File Missing or Altered"` badge (`NFR-REL-005`).

---

## `More` Hub (`SCR-033`), Notifications (`SCR-036`), Data Management (`SCR-037`–`SCR-040`), Settings (`SCR-041`), Security (`SCR-006`, `SCR-042`, `SCR-045`)

### `SCR-033` — More Hub
- **Purpose:** Approved Tab 5 hub (`OD-002`) organizing all 14 secondary modules into 4 clear groups.
- **Entry Points:** Tab 5 (`More`).
- **Navigation Destinations:** Exactly the 14 approved items: `SCR-015` (Accounts & Cards, plus `SCR-032` Net Worth), `SCR-018` (Budgets), `SCR-021` (Categories), `SCR-023` (Tags), `SCR-024` (Scheduled Transactions), `SCR-026` (Debts & Contacts), `SCR-029` (Savings Goals), `SCR-034` (Subscriptions), `SCR-035` (Receipts & Documents), `SCR-036` (Notifications & Reminders), `SCR-037` (Data Management), `SCR-041` (Settings), `SCR-042` (Security & Privacy), `SCR-043` (Help & About).
- **Layout Structure:** Header (`More` + compact local profile chip `"Finzera Vault"`) -> 4 grouped `ListCard` sections of `SettingsRow` items with leading tinted `AppIcon` badges, optional status/count pills (e.g., unread notifications, overdue debts), and trailing chevron.

### `SCR-036` — Notifications & Reminders (`UI-100..102`, `UI-071`)
- **Purpose:** Unified In-App Notification Inbox + Android Local Reminder preferences (`Budget Alerts`, `Scheduled Reminders`, `Credit Card Due`, `Debt Due`, `Daily Logging Reminder`).
- **Entry Points:** `SCR-033` (`More`), `SCR-007` Bell icon.
- **Navigation Destinations:** Deep-links to `SCR-019`, `SCR-024`, `SCR-016`, `SCR-027`.
- **Layout Structure:** `Inbox | Preferences` `SegmentedControl`. *Inbox:* Mark all read, notification cards with unread dot & deep-link tap. *Preferences:* Android notification permission status banner (with `Open App Settings` CTA if denied), per-category switches, Daily Reminder time picker (`UI-101`), Budget threshold chips (`50/75/90/100%`, `UI-102`).

### `SCR-037` — Data Management Hub (`UI-113`)
- **Purpose:** Entry hub for encrypted Backup/Restore (`SCR-038`) and spreadsheet Import/Export (`SCR-040`), showing local encrypted vault size & last backup summary.
- **Entry Points:** `SCR-033` (`More`).

### `SCR-038` — Backup & Restore (`UI-107..109`)
- **Purpose:** Manage zero-knowledge `.fzbak` backups to Google Drive `appDataFolder` or local device files (`OD-010`: Drive is backup/restore only, NOT live sync).
- **Entry Points:** `SCR-037`, `SCR-041`.
- **Navigation Destinations:** `SCR-039` (`Restore Backup`), Recovery Passphrase modal, `SCR-044` (Diagnostics).
- **Layout Structure:** Green/Amber `Last Backup` status card (`Date`, `Size`, `Destination`) -> `Back Up Now` primary button + `Restore Backup` outline button -> `Google Drive Connection` card (`drive.appdata` status: `Disconnected` / `Connected` / `Needs Reauth`; `Connect Drive` / `Disconnect Drive` — **no `Log Out`**) -> `Backup Options` (`Automatic Backup` switch + `Frequency` Daily/Weekly + `Preferred Window` best-effort notice [`OD-008`], `Wi-Fi Only` switch, `Include Attachments` switch) -> `Local File Backup` export row -> `Backup History` (`UI-109` showing `Success`/`Failed`) -> Privacy reassurance footer.
- **States:** Determinate `ProgressBar` (`72%`) during Drive/local backup; contextual inline `StateBanner` for `DEFERRED_OFFLINE` / `DEFERRED_WIFI_ONLY` (Drive only—never blocks local operations); inline `StateBanner` `Backup Completed` / `Backup Failed` + `Retry`; `Empty Backup History`.

### `SCR-039` — Restore Flow & Preview (`UI-110`)
- **Purpose:** Guided crash-safe atomic restore from Google Drive `appDataFolder` or local `.fzbak` file.
- **Entry Points:** `SCR-038`, `SCR-002` (Onboarding), `SCR-044`.
- **Navigation Destinations:** Resets nav stack to `SCR-007` on success; `SCR-044` on critical error.
- **Flow Steps:** (1) Pick source (`Google Drive` list or `Local .fzbak File`). (2) Enter Recovery Passphrase / Recovery Key. (3) Decrypt header & display **Restore Preview** (`Created Date`, `Size`, `Accounts`, `Transactions`, `Attachments`, `Schema Version`). (4) Tap `Restore Now` -> Confirmation dialog (`"Replaces current local data; safety snapshot created for crash rollback"`) -> Progress UI -> Success screen (`OK` resets to `SCR-007`).
- **Error States:** Wrong passphrase or AES-GCM tag mismatch fails **before** touching live DB; interrupted swap auto-rolls back on next boot.

### `SCR-040` — Import & Export (`UI-111`, `UI-112`)
- **Purpose:** Filtered transaction export (`CSV`, `XLSX`, `PDF`, `JSON` + optional attachments) and guided import (`CSV`, `XLSX`, `JSON`) with column mapping, duplicate detection, and preview summary.
- **Entry Points:** `SCR-037`, `SCR-030`, `SCR-031`.
- **Layout Structure:** `Export | Import` sections/tabs:
  - **Export (`UI-112`):** 4-tile format selector (`CSV`, `Excel .xlsx`, `PDF`, `JSON`), `Date Range *`, `Filters` (`SCR-012`), `Include Attachments` switch, `Export Data` CTA -> triggers Android Share Sheet (`Export Completed`).
  - **Import (`UI-111`):** 3-pill format selector (`CSV`, `Excel`, `JSON`), File picker card (`name • size • rows`), interactive `Column Mapping` (`Date`, `Description`, `Category`, `Account`, `Amount`, `Type`, `Currency`), `Duplicate Detection` switch, `Preview Import` CTA -> **Import Preview Card** (`Total`, `Ready`, `Duplicates`, `Errors` + `View Errors` sheet) -> `Confirm Import`.

### `SCR-041` — Settings (`UI-091..099`)
- **Purpose:** Personalize Appearance, Language, Typography/Density, Regional Formats, Multi-Currency Reporting, and Defaults inside `More` (`OD-002`, `OD-010`: **no `Log Out` or live `Data Sync`**).
- **Entry Points:** `SCR-033` (`More`).
- **Navigation Destinations:** `SCR-038` (`Backup & Restore`), `SCR-042` (`Security & Privacy`), `SCR-043` (`Help & About`), picker sheets.
- **Sections & Controls (`SRC-B1 §12` complete):**
  1. **Local Profile:** Editable local `Display Name` + optional local avatar badge (stored locally only; zero email/login/logout).
  2. **Appearance (`UI-092`):** `Theme` (`Light | Dark | System`), `Accent Color` (Violet default + presets), `Layout Density` (`Comfortable | Compact`), `Font Size` (`Small | Default | Large`).
  3. **Currency & Formats (`UI-095..098`):** `Reporting Currency` (`OD-011`), `Default Account Currency`, `FX Rate Status` shortcut (`OD-016`), `Language`, `Date Format`, `Time Format` (`12h`/`24h`), `Decimal & Grouping Format`, `Currency Symbol Placement` (`Before` / `After`).
  4. **Defaults (`UI-099`):** `Week Starts On` (`Monday`/`Sunday`), `First Day of Month` (`1–28`), `Default Transaction View` (`Day`/`Calendar`/`Custom`), `Default Analysis Period` (`Week`/`Month`/`Year`), `Default Transaction Date` (`Today`/`Last Used`), `Default Payment Account`, `Default Expense Category`.
  5. **Shortcuts:** `Notifications` -> `SCR-036`, `Backup & Restore` -> `SCR-038`, `Security & Privacy` -> `SCR-042`, `Help & About` -> `SCR-043`.

### `SCR-006` — App Lock Overlay (`UI-104`)
- **Purpose:** Fullscreen modal overlay blocking all routes and bottom sheets when App Lock is engaged on launch or Android foreground return past `auto_lock_seconds`.
- **Entry Points:** `RootNavigator` when `isLocked === true`.
- **Components:** Finzera emblem (`OD-004`), PIN dot array, numeric keypad, Android `BiometricPrompt` trigger button (if enabled), lockout countdown banner (`"Too many attempts. Try again in 30s"`), `"Forgot PIN?"` help link (`OD-009` notice).
- **Accessibility & Security:** `FLAG_SECURE` forced active; Hardware Back swallowed/backgrounds app; constant-time verify.

### `SCR-042` — Security & Privacy (`UI-103..106`)
- **Purpose:** Manage App Lock PIN, Android Biometrics, Auto-Lock timeout, Hide Balances, App Switcher Privacy (`FLAG_SECURE`), Security Activity Log (`SCR-045`), and Data Wipe confirmation.
- **Entry Points:** `SCR-033` (`More`), `SCR-041`.
- **Navigation Destinations:** `SCR-045` (`Security Activity Log`), PIN Change / Verify modal.
- **Confirmations:** Changing/disabling PIN requires verifying current PIN; `"Erase All Local Data"` requires PIN + typing confirmation (`"DELETE"`).

### `SCR-045` — Security Activity Log
- **Purpose:** Read-only chronological log of local security events (`PIN_ENABLED`, `PIN_CHANGED`, `UNLOCK_FAILED`, `LOCKOUT_TRIGGERED`, `BIOMETRIC_TOGGLED`, `BACKUP_KEY_ROTATED`) with empty state and `"Clear Older Events"` confirmation.
- **Entry Points:** `SCR-042`.
