# Form and Validation Specification — Finzera

> **Document ID:** `DOC-DES-015`  
> **Step:** Step 02 — Interaction & Form Specification  
> **Platform:** Android Only v1 (`OD-005`)  
> **Note on Form Library:** UI/UX behavior is library-agnostic (`OD-007` remains a Step 03 implementation choice between `react-hook-form` and controlled state + Zod).  
> **Last Updated:** 2026-12-09  

---

## 1. Universal Form Interaction Standards

1. **Validation Timing:**
   - *Keystroke / Blur:* Numeric format & currency decimal-precision checks (`parseDecimalInputToMinorUnits`), character-limit counters (`0/200`), and split-sum live delta feedback (`Remaining to allocate: ₹100.00`).
   - *Submit Tap:* Full cross-field validation (required fields, date range bounds, same-account transfer check, available FX state check).
2. **Error Presentation:** Highlight invalid `AppInput`/`AmountInput` with `tokens.colors.error` border, render concise 1-line error copy directly beneath the field, scroll to the first invalid field automatically, and announce via `AccessibilityInfo.announceForAccessibility`.
3. **Keyboard & Viewport:** Forms wrap inside keyboard-avoiding scroll views (`useKeyboardOverlap` pattern from RUVILO) so pinned bottom Save CTAs remain accessible above the Android soft keyboard, with `returnKeyType="next"` / `"done"`.
4. **Unsaved-Changes Guard:** Leaving any dirty form via header `<` or Android Hardware Back prompts `ConfirmationModal` (`"Discard unsaved changes?"` -> `Keep Editing` / `Discard`).

---

## 2. Form-by-Form Field & Validation Specifications

### 2.1 Add / Edit Transaction (`SCR-010`)
| Field | Type / Control | Default | Required? | Validation Rule | Exact Error Message |
|---|---|---|---|---|---|
| `txType` | Segmented Cards (`Expense`, `Income`, `Transfer`) | `initialType ?? 'EXPENSE'` | Yes | Valid enum; locked when editing a Split/Transfer if changing type violates links | — |
| `amountMinor` | `AmountInput` (Decimal pad) | Empty (`null`) | Yes | Strictly positive safe integer `> 0`, `<=` currency minor-unit decimals | `"Please enter a valid amount greater than 0."` / `"Enter a valid number with up to 2 decimal places."` |
| `txCurrency` | `CurrencyPickerSheet` | Selected Account's currency | Yes | Valid ISO-4217 code; if `!== account.currency`, requires valid FX state (`OD-016`) | `"Conversion rate is unavailable for this currency pair."` |
| `categoryId` | `CategorySelectorSheet` | `defaultExpenseCategory` (or null) | Yes (`Expense`/`Income` non-split) | Active category matching `txType` | `"Please select a category."` |
| `splits[]` | `SplitExpenseEditor` | Off | When Split ON | `splits.length >= 2`, each `> 0`, `SUM(splits) === amountMinor` | `"Split amounts must equal the total amount (diff: ₹X)."` |
| `accountId` (`fromAccountId`) | `AccountSelectorSheet` | `defaultPaymentAccount` | Yes | Active non-archived account; Credit Card cash-advance prompts confirm (`BR-FIN-016`) | `"Please select an account."` |
| `toAccountId` | `AccountSelectorSheet` | Empty | Yes (`Transfer`) | Active account AND `toAccountId !== fromAccountId` | `"Destination account must differ from source account."` |
| `txDate` & `txTime` | `DatePickerField` + `TimePickerField` | `today` / `now` | Yes | Valid `YYYY-MM-DD` and `HH:mm:ss` | `"Select a valid date and time."` |
| `title` | `AppInput` | `""` | No | Max `200` chars | `"Description cannot exceed 200 characters."` |
| `attachments[]` | File/Camera/Gallery Picker | `[]` | No | Each `<= 15 MiB`, MIME `image/*`, `application/pdf`, `text/plain` | `"Attachment exceeds 15 MB limit or unsupported format."` |

### 2.2 Add / Edit Account (`SCR-017`)
- **Fields:** `accountType` (`Bank` | `Wallet` | `Credit Card`, locked on edit), `name` (required, 1–50 chars, unique active case-insensitive -> `"An active account with this name already exists."`), `currencyCode` (locked once transactions exist -> tooltip `"Currency cannot be changed after transactions are recorded."`), `openingBalanceMinor` (`>= 0` -> `"Opening balance cannot be negative."`).
- **Credit Card Extra Fields:** `creditLimitMinor` (`> 0` -> `"Credit limit must be greater than 0."`), `openingOutstandingMinor` (`>= 0`), `statementDay` (`1..31`), `dueDay` (`1..31`).

### 2.3 Balance Adjustment Sheet (`UI-038` on `SCR-016`)
- **Fields:** `targetBalanceMinor` (pre-filled with current balance), `adjustmentDate` (today), `reasonNote` (optional).
- **Validation:** `targetBalanceMinor !== currentBalanceMinor` (`"Target balance already matches current balance."`). Shows live signed delta preview (`+₹200.00` or `-₹150.00`) before confirmation.

### 2.4 Add / Edit Budget (`SCR-020`)
- **Fields:** `name` (required), `limitMinor` (`> 0` in reporting currency -> `"Budget limit must be greater than 0."`), `periodType` (`Monthly` default | `Weekly` | `Yearly` | `Custom`), `startDate`, `endDate` (`endDate >= startDate` for `Custom` -> `"End date cannot be earlier than start date."`), `categoryIds[]` (empty = Overall), `thresholds` (`[50, 75, 90, 100]`).

### 2.5 Add / Edit Schedule (`SCR-025`) & Subscription (`UI-119`)
- **Fields:** `title`/`serviceName` (required), `txType`, `amountMinor > 0`, `accountId` (+ `toAccountId` for Transfer), `categoryId`, `frequency` (`Daily/Weekly/Monthly/Yearly/Custom`), `intervalCount >= 1`, `startDate`, `endDate` (`>= startDate`), `executionMode` (`Auto-Post` vs `Reminder-Only`), `reminderDaysBefore` (`0..30`).

### 2.6 Add Debt (`UI-064/065`) & Record Repayment (`UI-069`)
- **Add Debt:** `contactId` (required), `direction` (`Lending` | `Borrowing`), `principalMinor > 0`, `accountId` (active Bank/Wallet), `debtDate`, `dueDate` (`>= debtDate` if set).
- **Record Repayment:** `amountMinor` (pre-filled `remainingMinor`, validated `0 < amountMinor <= remainingMinor` -> `"Repayment cannot exceed remaining balance of ₹X."`), `accountId` (active Bank/Wallet), `repaymentDate` (`>= debtDate`).

### 2.7 Backup Recovery Passphrase (`SCR-038/039`) & Import (`SCR-040`)
- **Passphrase:** Minimum length (`>= 8` chars), confirmation match on create, non-blank on restore. Wrong restore passphrase shows `"Incorrect passphrase or corrupted backup archive."` without modifying live data.
- **Import Mapping (`SCR-040`):** Requires mapping `Date`, `Amount`, and `Type` (or signed amount convention) before enabling `Preview Import`; `Confirm Import` enabled only when `readyCount > 0`.

### 2.8 App PIN Setup / Change (`SCR-004`, `SCR-042`)
- **PIN:** `/^\d{4,6}$/`; confirmation must match; changing/disabling requires verifying current PIN first; 5+ wrong entries trigger exponential lockout (`30s -> 60s -> 120s -> 300s`).

---

## 3. Confirmation Dialog Matrix

| Action | Dialog Title | Body Summary | Buttons |
|---|---|---|---|
| Delete Transaction | `"Delete Transaction?"` | States exact balance/card reversal amount | `Cancel` / `Delete` (destructive) |
| Delete Repayment | `"Delete Repayment?"` | States remaining debt increase & account reversal | `Cancel` / `Delete` (destructive) |
| Archive Account (non-zero) | `"Archive Account?"` | Warns current balance/outstanding & hides from new tx | `Cancel` / `Archive` |
| Delete Category/Tag | `"Archive Category?"` / `"Delete Tag?"` | Confirms historical transactions remain intact | `Cancel` / `Confirm` |
| Credit Card Cash Advance | `"Transfer from Credit Card?"` | Clarifies card outstanding increases (`BR-FIN-016`) | `Cancel` / `Proceed` |
| Credit Card Overpayment | `"Payment Exceeds Outstanding"` | Confirms surplus creates negative card outstanding | `Cancel` / `Pay Anyway` |
| Restore Backup | `"Restore Backup?"` | States current data will be replaced; safety copy kept | `Cancel` / `Restore Now` (destructive) |
| Erase All Local Data | `"Erase All Finzera Data?"` | Requires PIN + typing `DELETE`; irreversible local wipe | `Cancel` / `Erase Forever` (destructive) |
