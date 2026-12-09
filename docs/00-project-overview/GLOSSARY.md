# Glossary — Finzera

> **Document ID:** `DOC-OVR-005`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Personal Finance & Accounting Terms

| Term | Definition in Finzera |
|---|---|
| **Minor Currency Unit** | The smallest indivisible integer subunit of a currency (e.g., `100` paise = `₹1.00`, `100` cents = `$1.00`, `1` yen = `¥1`). Stored exclusively as SQLite `INTEGER` to prevent floating-point drift. |
| **Account** | Any financial container holding or owing money: `BANK` (checking/savings), `WALLET` (cash or digital wallet), or `CREDIT_CARD` (revolving credit liability). |
| **Opening Balance** | The initial balance (or initial credit card outstanding) entered when creating an account, representing funds/debt existing prior to Finzera tracking. Included in current balance calculations; **not** counted as period income/expense. |
| **Balance Adjustment** | A manual reconciliation entry created when a user adjusts an account's real-world balance directly to match a bank statement or physical cash count, preserving an explicit audit trail rather than silently mutating opening balance. |
| **Expense** | An outflow of value for consumption, bills, or services from a Bank/Wallet/Credit Card. Increases period Expense totals and reduces Bank/Wallet balance—or **increases** Credit Card `outstanding_minor`. |
| **Income** | An inflow of value (salary, freelance, interest, cashback, bonus) deposited into a Bank or Wallet (or statement credit). Increases period Income totals and increases Bank/Wallet balance. |
| **Transfer** | Movement of funds between two user-owned accounts (e.g., Bank -> Cash Wallet, Bank -> Bank). **Excluded** from Income and Expense totals (`BR-FIN-001`). |
| **Credit Card Repayment** | A specialized transfer from a Bank/Wallet account to a Credit Card account that reduces the card's `outstanding_minor` and decreases the source Bank/Wallet balance without creating a second Expense (`BR-FIN-003`). |
| **Credit Card Outstanding** | Total unpaid balance owed on a credit card (`opening_outstanding + purchases - repayments - refunds`). Displayed as a positive liability metric ("Outstanding ₹10,000") or negative net-worth contributor (`-₹10,000`). |
| **Split Expense** | A single payment transaction divided across multiple categories (e.g., ₹2,000 supermarket bill split into ₹1,500 Groceries + ₹500 Household) whose child split line-items sum exactly to the parent transaction's `amount_minor`. |
| **Partial Refund** | Money returned against a prior expense (or credited to card/bank) that reduces net category spending and increases asset balance / reduces credit card outstanding without distorting gross income (`BR-FIN-013`). |
| **Category / Subcategory** | Hierarchical classification for Income or Expense transactions (e.g., Category: `Food & Dining`; Subcategory: `Groceries`). Transfers and Debt principals are separate transaction types. |
| **Archived Category / Account** | A soft-retired entity hidden from *new* transaction creation pickers while remaining fully intact for viewing, filtering, and reporting historical records (`BR-FIN-010`). |
| **Tag** | A flexible, non-hierarchical label (`#Monthly`, `#Essential`, `#TaxDeductible`, `#Trip2026`) that can be attached many-to-many across any transaction type. |
| **Contact** | A person or counterparty stored locally (name, optional phone/email/note) linked to lending, borrowing, or split-related transactions. |
| **Lending (Receivable)** | Money the user gives to a Contact expecting repayment. Tracked as a **Receivable asset** in Debts & Net Worth—**not** counted as an Expense (`BR-FIN-004`). |
| **Borrowing (Liability)** | Money the user receives from a Contact/lender expecting repayment. Tracked as a **Liability** in Debts & Net Worth—**not** counted as Income (`BR-FIN-005`). |
| **Debt Repayment** | Full or partial settlement against an open Lending or Borrowing record, updating the linked Bank/Wallet account balance and decreasing `remaining_minor` (`BR-FIN-006`, `BR-FIN-007`, `BR-FIN-008`). |
| **Scheduled Transaction** | A recurring template (Daily/Weekly/Monthly/Yearly/Custom) configured either to **Auto-Post** a real transaction on its due date or act as a **Reminder-Only** alert. |
| **Subscription** | A recurring service charge (e.g., Netflix, Spotify, cloud storage) tracked with billing cycle, next renewal date, normalized monthly cost, and active/paused status. |
| **Budget** | A spending cap configured globally or for specific category(ies) over a period (Weekly/Monthly/Yearly/Custom) with threshold alerts (50%/75%/90%/100%). |
| **Savings Goal** | A named target (`Bike`, `Vacation`, `Emergency Fund`) with `target_amount_minor`, `saved_amount_minor`, optional target date, and tracked contributions. |
| **Net Worth** | Total Financial Assets (`Bank Balances + Wallet Balances + Lending Receivables + Unlinked Goal Reserves if tracked`) minus Total Financial Liabilities (`Credit Card Outstanding + Borrowing Liabilities`). |
| **Liquid Balance** | Immediate spendable cash across active Bank Accounts and Wallets (excluding Credit Card limits and non-liquid Lending Receivables). |

---

## 2. Technical & Security Terms

| Term | Definition in Finzera |
|---|---|
| **Local-First / Offline-First** | Architecture where the on-device encrypted SQLite database is the sole authoritative source of truth; all features work without network access. |
| **SQLCipher** | OpenSSL-backed AES-256 full-database encryption extension for SQLite (`PRAGMA cipher_version`). |
| **KeyStore / SecureStore** | Hardware-backed OS credential vault (Android Keystore / iOS Keychain via `expo-secure-store`) storing the 256-bit DB master key, PIN KDF metadata, and OAuth tokens. |
| **`.fzbak` (Proposed Archive)** | Finzera's streaming chunked AES-256-GCM encrypted backup archive format, adapted from RUVILO's `RVBAK2` format (`ChunkedArchiveFormat.ts`). |
| **`appDataFolder`** | Google Drive's hidden, app-scoped storage folder accessible only by the creating application (`drive.appdata` OAuth scope), invisible in the user's normal My Drive UI. |
| **PBKDF2-HMAC-SHA256** | Password-based key derivation function used with high iteration counts (RUVILO `APPROVED_KDF_ITERATIONS = 600,000`) and random salt to derive App PIN verifiers and backup Key Encryption Keys (KEKs). |
| **FLAG_SECURE** | Android `WindowManager.LayoutParams.FLAG_SECURE` flag preventing screenshots, screen recording, and sensitive content previews in the OS Recent Apps switcher. |
| **Soft Delete** | Marking a row (`deleted_at_utc` or `status = 'ARCHIVED'`) rather than executing hard `DELETE`, preserving referential integrity and reversal safety where needed (while ensuring balances/budgets exclude deleted rows). |
| **Atomic Restore** | Crash-safe database replacement protocol using a verified pre-restore safety snapshot + `restore_state.json` marker to guarantee automatic rollback if power is lost mid-restore. |
