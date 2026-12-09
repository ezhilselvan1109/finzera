# Reference Image Catalog — Finzera

> **Document ID:** `DOC-DES-006`  
> **Source Directory:** `d:\learning\finzera\reference image\`  
> **Total Files Inspected:** 24 PNG files (20 unique UI/UX mockups + 4 exact SHA-256 duplicates)  
> **Status:** Draft (Step 01 — Visual Analysis Only; No UI Implementation)  
> **Last Updated:** 2026-12-09  

---

## 1. Duplicate Asset Audit (SHA-256 Verified)

Before mapping screens, every file in `reference image/` was hashed using SHA-256. Four files are byte-for-byte duplicates of primary mockups:

| Canonical File | Exact Duplicate File(s) | SHA-256 Prefix |
|---|---|---|
| `Budget Management UI_UX Presentation.png` | `Budget Management UI_UX Presentation (1).png` | `41369FC5...` |
| `Calendar View_ Daily Finance at a Glance.png` | `Calendar View_ Daily Finance at a Glance (1).png`, `Calendar View_ Daily Finance at a Glance (2).png` | `BCA3B9DF...` |
| `Transaction Details UI_UX Showcase.png` | `Transaction Details UI_UX Showcase (1).png` | `C31DF706...` |

---

## 2. Master Reference Image Index (`SRC-IMG-01` – `SRC-IMG-20`)

| Source ID | Filename | Mockup Title / Screen # | Intended Finzera Module(s) | Mapped Screen ID(s) |
|---|---|---|---|---|
| `SRC-IMG-01` | `Personal Finance App UI Showcase.png` | Complete UI/UX Overview (25+ mini screens) | All Core Modules + Onboarding + More | `SCR-001..005`, `SCR-007..041` |
| `SRC-IMG-02` | `Personal Finance Dashboard UI Mockup.png` | Screen 01 – Home Dashboard | 02 Home | `SCR-007` |
| `SRC-IMG-03` | `Transactions Dashboard_ Light and Dark UI Mockups.png` | Screen 02 – Transactions | 03 Transactions | `SCR-008` |
| `SRC-IMG-04` | `Add Transaction UI_UX Showcase.png` | Screen 03 – Add Transaction | 03 Transactions | `SCR-010` |
| `SRC-IMG-05` | `Transaction Details UI_UX Showcase.png` | Screen 04 – Transaction Details | 03 Transactions | `SCR-011` |
| `SRC-IMG-06` | `Day View Finance App UI_UX Presentation.png` | Screen 05 – Day View | 10 Calendar / 03 Transactions | `SCR-013` |
| `SRC-IMG-07` | `Calendar View_ Daily Finance at a Glance.png` | Screen 06 – Calendar View | 10 Calendar | `SCR-009` |
| `SRC-IMG-08` | `Custom Date View Finance Dashboard.png` | Screen 07 – Custom Date View | 03 Transactions / 21 Search | `SCR-014` |
| `SRC-IMG-09` | `Transaction Filters_ Light, Dark, and Insights.png` | Screen 08 – Transaction Filters | 21 Advanced Search | `SCR-012` |
| `SRC-IMG-10` | `Budget Management UI_UX Presentation.png` | Screen 09 – Budget Management | 06 Budgets | `SCR-018`, `SCR-020` |
| `SRC-IMG-11` | `Analytics & Insights Dashboard.png` | Screen 10 – Analytics & Insights | 11 Analysis & 20 Insights | `SCR-030` |
| `SRC-IMG-12` | `Finance App Account Management UI.png` | Screen 11 – Account Management | 05 Accounts & Cards | `SCR-015`, `SCR-017` |
| `SRC-IMG-13` | `Personal Finance Settings UI Showcase.png` | Screen 12 – Settings | 12 Settings | `SCR-041` |
| `SRC-IMG-14` | `Scheduled Finance App UI Showcase.png` | Screen 13 – Scheduled Transactions | 04 Scheduled Transactions | `SCR-024`, `SCR-025` |
| `SRC-IMG-15` | `Reports & Export Finance Dashboard.png` | Screen 14 – Reports & Export | 11 Analysis & Reports | `SCR-031`, `SCR-040` |
| `SRC-IMG-16` | `Security & Privacy Finance UI Mockup.png` | Screen 15 – Security & Privacy | 15 Security & Privacy | `SCR-042` |
| `SRC-IMG-17` | `Backup & Restore UI Showcase.png` | Screen 16 – Backup & Restore | 14 Backup & Restore | `SCR-038`, `SCR-039` |
| `SRC-IMG-18` | `Finance App Import & Export Showcase.png` | Screen 17 – Import & Export | 14 Import & Export | `SCR-040` |
| `SRC-IMG-19` | `Finance Reports & Insights Dashboard.png` | Screen 18 – Reports & Insights | 11 Analysis & 20 Insights | `SCR-030`, `SCR-031` |
| `SRC-IMG-20` | `Settings & Preferences UI Mockup.png` | Screen 19 – Settings & Preferences | 12 Settings (Conflict Review) | `SCR-041` (`OD-010`) |

---

## 3. Detailed Visual & Functional Analysis Per Image

### `SRC-IMG-01` — `Personal Finance App UI Showcase.png`
- **Intended Modules / Screens:** System-wide bird's-eye overview showing 7 grouped flows: *Onboarding & Authentication* (`SCR-001..005`), *Home (Dashboard)* (`SCR-007`, `SCR-015`, `SCR-018`, `SCR-031`), *Transactions* (`SCR-008`, `SCR-010`, `SCR-011`, `SCR-012`), *Calendar* (`SCR-009`, `SCR-013`, `SCR-024`), *Analysis & Reports* (`SCR-030`), *Accounts & Cards* (`SCR-015`, `SCR-017`, `SCR-016`), *Budgets & Categories* (`SCR-018`, `SCR-021`), *Debts, Goals & Subscriptions* (`SCR-026`, `SCR-029`, `SCR-034`), and *More & Settings* (`SCR-033`, `SCR-041`, `SCR-038`).
- **Layout & Hierarchy:** Multi-screen storyboard organized into soft-bordered purple-accented group containers; top banner claims `123+ Screens`, `13 Modules`, `Local-First`, `Offline Ready`, `Google Drive Backup`, `React Native + TypeScript`.
- **Important Controls & Evidence:**
  - Shows `More` menu explicitly containing `Accounts & Cards`, `Budgets`, `Categories`, `Tags`, `Scheduled Transactions`, `Debts & Contacts`, `Savings Goals`, `Subscriptions`.
  - Shows **Financial Summary** screen (`Net Savings`, `Credit Card Due`, `Money Lent`, `Money Borrowed`), **Credit Card Detail** (`Outstanding ₹10,000`, `Limit ₹1,00,000`, `Statement Date 5th`, `Due Date 20th`, `Available Credit ₹90,000`, `Pay Now` CTA), **Debts** (`Lending`/`Borrowing` segmented tabs with `Due` dates), **Savings Goals** (`Bike ₹36,000/₹60,000 (60%)`, `Vacation 40%`), and **Subscriptions** (`Netflix ₹649/Monthly`, `Spotify ₹119/Monthly` with toggles).
- **Conflicts / Notes:** Uses generic purple wallet icon & title `Personal Finance Manager` instead of Finzera's black pin-`F` logo (`OD-004`). Contains minor AI-mockup text typos (`Cexpense by Category`).

### `SRC-IMG-02` — `Personal Finance Dashboard UI Mockup.png` (Screen 01 – Home Dashboard)
- **Module / Screen:** `02 Home` (`SCR-007`).
- **Layout & Hierarchy:** Vertical scroll canvas with Light & Dark side-by-side phones + feature breakdown panel.
- **UI Regions & Controls:**
  1. Top Header: Avatar/greeting ("Good morning, Alex") + local date subtitle + Notification bell with red unread dot.
  2. Hero Gradient Balance Card: Purple gradient (`#4C1D95`–`#7C3AED`), "Total Balance", bold `₹1,25,000.00`, right-aligned privacy eye icon.
  3. 3-Column KPI Strip: Green-tinted `Income`, red-tinted `Expense`, soft-blue-tinted `Savings`.
  4. Period Pill Selector: `Today | Week | Month | Year` (active pill solid purple).
  5. Quick Actions Row: 3 equal outlined cards (`Add Expense`, `Add Income`, `Transfer`).
  6. Accounts Horizontal Strip: Compact balance chips (`SBI Bank`, `Cash Wallet`, `HDFC Card`) + `View All`.
  7. Budgets Preview Card: Category icon, name, spent/limit (`₹8,500 / ₹12,000`), `%`, green progress bar + `View All`.
  8. Recent Transactions List + `View All` + floating purple `+` FAB.
- **Navigation Conflict:** Bottom tab bar shows `Settings` as 5th tab; Finzera replaces with `More` (`OD-002`).

### `SRC-IMG-03` — `Transactions Dashboard_ Light and Dark UI Mockups.png` (Screen 02 – Transactions)
- **Module / Screen:** `03 Transactions` (`SCR-008`).
- **UI Regions & Controls:** Header ("Transactions" + subtitle + Search icon + Filter funnel icon); Type segmented pills (`All | Expense | Income | Transfer`); View mode pills (`Day | Calendar | Custom`); Date range bar (`< Jan 01 – Jan 31, 2025 >`); 3 KPI cards (`Income`, `Expense`, `Net`); Date-grouped transaction list with daily net header (`Today, Jan 23, 2025  -₹2,700`) and category icon badges; `+` FAB.
- **States Shown:** Empty state ("No transactions yet" + `Add Transaction` CTA), Loading spinner state, Filter sheet preview.

### `SRC-IMG-04` — `Add Transaction UI_UX Showcase.png` (Screen 03 – Add Transaction)
- **Module / Screen:** `03 Transactions` (`SCR-010`).
- **UI Regions & Controls:** Top back `<` + `Add Transaction`; 3 large icon+label type selector cards (`Expense` red-tinted, `Income` green-tinted, `Transfer` blue-tinted); Prominent tinted Amount Hero block (`₹2,450.00`) matching type color; Dynamic form rows:
  - Expense: `Category *`, `Paid from *`, `Date & Time *`, `Description (0/200)`.
  - Income: `Category *`, `Received into *`, `Date & Time *`, `Description`.
  - Transfer: `From Account *`, `To Account *`, `Date & Time *`, `Description`.
  - Bottom quick-attach pill row: `# Tags`, `Attachment`, `Note`; Full-width primary purple button (`Save Expense` / `Save Income` / `Save Transfer`).
- **States Shown:** Dark theme and inline Validation Error state (`Please enter a valid amount`, disabled Save button).

### `SRC-IMG-05` — `Transaction Details UI_UX Showcase.png` (Screen 04 – Transaction Details)
- **Module / Screen:** `03 Transactions` (`SCR-011`).
- **UI Regions & Controls:** Top back `<`, `Transaction Details`, `...` overflow menu; Tinted Hero Summary card (category icon, title, category, type pill badge `Expense`, bold `-₹2,450.00`); Single grouped white/dark detail card (`Date & Time`, `Account`, `Category`, `Tags` pill chips, `Description`, `Attachments (2)` image thumbnails + `+` add tile, `Notes`); Fixed bottom 3-button action bar (`Edit`, `Duplicate`, destructive-tinted `Delete`).
- **States Shown:** Income (`+₹35,000.00`) & Transfer (`₹2,000.00`) hero variants; Action Menu (`Edit Transaction`, `Duplicate`, `Share`, `Add to Schedule`, `Delete Transaction`).

### `SRC-IMG-06` — `Day View Finance App UI_UX Presentation.png` (Screen 05 – Day View)
- **Module / Screen:** `10 Calendar` / `03 Transactions` (`SCR-013`).
- **UI Regions & Controls:** Header (`Day View` + calendar & filter icons); Single-day navigator (`< Thu, Jan 23, 2025 >`); Daily `Income / Expense / Net` cards; `Transactions (3)` header with sort dropdown (`Time (Earliest)` / Amount); Vertical chronological timeline with purple node dots, time pill badges (`08:10 AM`, `10:24 AM`, `06:30 PM`), and transaction cards; `+` FAB.
- **States Shown:** Empty Day state and compact Date Picker modal.

### `SRC-IMG-07` — `Calendar View_ Daily Finance at a Glance.png` (Screen 06 – Calendar View)
- **Module / Screen:** `10 Calendar` (`SCR-009`).
- **UI Regions & Controls:** Header (`Calendar` + filter icon); Month switcher (`< January 2025 >`); 7-column calendar grid with active day highlighted in solid purple (`23`) and multi-color activity dots underneath each day (`Green = Income`, `Red = Expense`, `Blue = Transfer`) + legend row + `Today` pill button; Selected-day header + transaction count + 3 KPI cards; Preview of day's transactions + `See All` + `+` FAB.
- **States Shown:** Empty Day state and multi-transaction list (`View All Transactions ->`).

### `SRC-IMG-08` — `Custom Date View Finance Dashboard.png` (Screen 07 – Custom Date View)
- **Module / Screen:** `03 Transactions` / `21 Advanced Search` (`SCR-014`).
- **Layout:** Left phone shows full-screen inline filter configuration (`From` & `To` date cards, `Transaction Type` 4-tile selector, `Account`, `Category`, `Tags`, `Min/Max Amount`, `Include Scheduled Transactions` switch, `Apply Filters` & `Reset Filters` buttons); Right phone shows dark-mode filtered results (`Transactions (12)`, `Sort: Date`, grouped list, `+` FAB).
- **States Shown:** Applied filter tag chips, `No Results` empty state with `Modify Filters` button, `Fetching transactions...` loading state.

### `SRC-IMG-09` — `Transaction Filters_ Light, Dark, and Insights.png` (Screen 08 – Transaction Filters)
- **Module / Screen:** `21 Advanced Search` (`SCR-012`).
- **Layout:** Dimmed backdrop over `SCR-008` Transactions with rounded-top bottom sheet (`Filter Transactions`, drag handle, `X` close). Rows: `Transaction Type`, `Date Range`, `Account`, `Category`, `Tags`, `Amount Range`, `Include Scheduled Transactions` switch; Footer dual buttons: `Reset` + `Apply Filters`.
- **States Shown:** Removable filter chip examples & `No Results` + `Clear Filters`.

### `SRC-IMG-10` — `Budget Management UI_UX Presentation.png` (Screen 09 – Budget Management)
- **Module / Screen:** `06 Budgets` (`SCR-018`).
- **UI Regions & Controls:** Header (`Budgets` + analytics & filter icons); Month navigator (`< December 2026 >`); Hero Purple Gradient Overall `Monthly Budget` card (`Budget ₹40,000`, `Spent ₹26,500`, `Remaining ₹13,500`) + white lower strip showing `66% used` & green progress bar; `Category Budgets` list with icon badges, spent/limit, `%`, and semantic progress bars (`Shopping` highlighted in soft red at `90%`).
- **States Shown:** Exceeded card (`Exceeded` pill, `106%`, red banner `Budget exceeded by ₹500`) and Empty state (`No budgets yet` + `Create Budget`).

### `SRC-IMG-11` — `Analytics & Insights Dashboard.png` (Screen 10 – Analytics & Insights)
- **Module / Screen:** `11 Analysis & Reports` + `20 Financial Insights` (`SCR-030`).
- **UI Regions & Controls:** Header (`Analytics` + calendar & filter icons); `Day | Week | Month | Year` pills; Period bar (`< January 2025 >`); `Income / Expense / Net` KPI strip; **Spending by Category** card (multi-color Donut chart with centered `₹32,500 Total Spend` + legend % breakdown + `See All`); **Income vs Expense** grouped vertical bar chart (5-month Sep–Jan green vs purple bars); **Spending Trend** footer row (`↓ 12% vs last month >`).
- **States Shown:** Yearly Trend area/line chart card & Lightbulb `Insights Card` ("You spent 22% more on Shopping this month (₹7,200) than last month (₹5,900)").

### `SRC-IMG-12` — `Finance App Account Management UI.png` (Screen 11 – Account Management)
- **Module / Screen:** `05 Accounts & Cards` (`SCR-015`, `SCR-017`).
- **UI Regions & Controls:** Header (`Accounts` + search & filter icons); Hero Purple Gradient `Total Balance` card with eye toggle; Filter pills (`All | Bank | Wallet | Credit Card`); Grouped account sections with section totals (`Bank Accounts (2)  ₹2,10,000`, `Wallets (1)  ₹10,000`, `Credit Cards (1)  ₹30,000`); Each row shows icon badge, name, masked last 4 (`•••• 4582`), `Opening Balance`, and right-aligned current balance (or red `Outstanding ₹30,000` for Credit Cards); Bottom `+ Add Account` pill + `+` FAB.
- **States Shown:** `Add Account` bottom sheet (`Account Type`: Bank/Wallet/Credit Card, `Account Name`, `Opening Balance`, `Save Account`) and `No accounts yet` empty state.

### `SRC-IMG-13` — `Personal Finance Settings UI Showcase.png` (Screen 12 – Settings)
- **Module / Screen:** `12 Settings` (`SCR-041`).
- **UI Regions & Controls:** Profile header card; Grouped sections:
  - `Appearance`: Theme (`Light`/`Dark`/`System`), Accent Color swatch.
  - `Preferences`: Currency (`INR ₹`), Date Format (`DD/MM/YYYY`), Time Format (`12-hour`), Decimal Format (`1,234.56`), Week Starts On (`Monday`), Default Transaction View (`Day`).
  - `Notifications`: Toggles for `Budget Alerts`, `Scheduled Transaction Reminders`, `Daily Expense Reminder`.
  - `Backup & Restore`: `Google Drive Backup`, `Local Backup`, `Last Backup`.
  - `Security`: Toggles for `App Lock`, `Biometric Lock`, `Hide Balances`.
  - `About`: `App Version 1.0.0`, `Privacy Policy`.
- **States Shown:** 3-way Theme selector (`Light | Dark | System`) and Backup Status green pill (`Last backup successful`).

### `SRC-IMG-14` — `Scheduled Finance App UI Showcase.png` (Screen 13 – Scheduled Transactions)
- **Module / Screen:** `04 Scheduled Transactions` (`SCR-024`, `SCR-025`).
- **UI Regions & Controls:** Header (`Scheduled` + calendar & `...` icons); Soft-purple 3-column summary banner (`Active schedules: 6`, `Upcoming this week: 3`, `Monthly total: ₹18,500`); Filter chips (`All | Expense | Income | Reminder`); List rows with icon, title, amount + day of month, `Next: Jan 05`, and active purple switch; Bottom `Next Payment` highlight banner + `+` FAB.
- **States Shown:** `Paused Schedule` card with `Resume` button, Empty State (`Create Schedule`), and `Schedule Form` preview (`Transaction Type`, `Amount`, `Category`, `Account`, `Frequency`, `Next Due Date`, `Reminder` switch, `Save Schedule`).

### `SRC-IMG-15` — `Reports & Export Finance Dashboard.png` (Screen 14 – Reports & Export)
- **Module / Screen:** `11 Analysis & Reports` (`SCR-031`, `SCR-040`).
- **UI Regions & Controls:** Period pills (`Day | Week | Month | Year | Custom`); KPI strip (`Income`, `Expense`, `Savings`); `Income vs Expense` bar chart; `Spending by Category` donut chart; Full-width `Export Report` button.
- **States Shown:** `Export Options` bottom sheet (`Export as PDF`, `Export as Excel (XLSX)`, `Export as CSV`, `Share Report` primary button) and `Custom Date Range` picker.

### `SRC-IMG-16` — `Security & Privacy Finance UI Mockup.png` (Screen 15 – Security & Privacy)
- **Module / Screen:** `15 Security & Privacy` (`SCR-042`).
- **UI Regions & Controls:** Vertical list of elevated cards: `App Lock` toggle, `Biometric Authentication` toggle + green `Enabled` badge, `PIN & Password` drilldown, `Auto Lock` (`Immediately >`), `Hide Balances` toggle, `App Switcher Privacy` toggle, `Security Activity` drilldown; Privacy assurance footer card (`"Your financial data stays on your device."`).
- **States Shown:** `Biometric Disabled` badge state & `Enter App PIN` 6-box masked dot input.

### `SRC-IMG-17` — `Backup & Restore UI Showcase.png` (Screen 16 – Backup & Restore)
- **Module / Screen:** `14 Backup & Restore` (`SCR-038`).
- **UI Regions & Controls:** Top green status card (`Last backup: 07 Dec 2026, 7:15 PM`, `12.8 MB Backup Size`, `Google Drive Destination`); Primary `Back Up Now` + outlined `Restore Backup` buttons; `Backup Options` (`Automatic Backup` switch, `Frequency: Daily`, `Backup Time: 02:00 AM`, `Include Attachments` switch); `Backup History` list with `Success` green pills & `See All >`; `Local Backup` card; Privacy footer (`"Your data is stored on your device and backups are user-controlled."`).
- **States Shown:** `Backup in Progress` (`72%`), `Backup Failed` (`Retry`), `Restore Confirmation` (`Backup restored successfully!`), `Empty Backup History`.
- **Technical Note:** Automatic backup exact clock time (`02:00 AM`) conflicts with Android WorkManager best-effort constraints (`CON` / RUVILO `BRR-003`)—must be framed as preferred window (`OD-008`/WorkManager docs).

### `SRC-IMG-18` — `Finance App Import & Export Showcase.png` (Screen 17 – Import & Export)
- **Module / Screen:** `14 Import & Export` (`SCR-040`).
- **UI Regions & Controls:** Split into two clean sections:
  1. `Export Data`: 4-tile format selector (`CSV`, `Excel .xlsx`, `PDF`, `JSON`), `Date Range *`, optional filters (`Transaction Type`, `Account`, `Category`, `Tags`), `Include Attachments` toggle, `Export Data` primary CTA.
  2. `Import Data`: 3-tab format selector (`CSV`, `Excel`, `JSON`), selected file card (`transactions_dec_2026.csv • 2.4 MB • 1,250 rows`), inline `Column Mapping` preview (`Date`, `Description`, `Category`, `Account`, `Amount`, `Type` + `Edit Mapping`), `Duplicate Detection` toggle, `Preview Import` CTA.
- **States Shown:** `Export Completed` download card, `Import Preview` summary (`1,250 Total | 1,224 Ready | 20 Duplicates | 6 Errors | Confirm Import`), `Duplicate Warning`, `Import Failed` (`View Errors`).

### `SRC-IMG-19` — `Finance Reports & Insights Dashboard.png` (Screen 18 – Reports & Insights)
- **Module / Screen:** `11 Analysis & Reports` + `20 Financial Insights` (`SCR-031`).
- **UI Regions & Controls:** Header (`Reports & Insights` + top-right share/export icon); Category tabs (`Overview | Income | Expense | Category`); Date bar; KPI strip; `Expense by Category` donut chart; `Monthly Trend` green area/line chart with metric dropdown (`Income v`); `Insight` lightbulb card (`"Your income increased by 12% compared to last month (₹67,000 -> ₹75,000)"`).
- **States Shown:** `Period Selector`, `Report Types`, `Export Options` (`PDF`, `Excel`), `Report Generated`, `No Data Found`, `Generating Report...`.

### `SRC-IMG-20` — `Settings & Preferences UI Mockup.png` (Screen 19 – Settings & Preferences)
- **Module / Screen:** `12 Settings` (`SCR-041`).
- **UI Regions & Controls:** Profile header (`Rahul Mehta`, `rahul.mehta@gmail.com`), rows for `Account & Profile`, `Security & Privacy`, `Backup & Restore`, `Import & Export`, `Preferences` (`Currency`, `App Theme`, `Notifications`, `Data Sync` toggle, `Language`), `About` (`Help & Support`, `About App`), and red `Log Out` button + confirmation dialog.
- **Conflict Resolution (`OD-010`):** `rahul.mehta@gmail.com`, `Data Sync` cloud toggle, and `Log Out` belong to a cloud-authenticated mockup variant and **conflict** with Finzera's confirmed local-first, no-backend architecture (`PR-001`, `SRC-IMG-16`, `SRC-IMG-17`). Marked `OUT OF SCOPE` / superseded by local profile & optional Google Drive backup link disconnect.
