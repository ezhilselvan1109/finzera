# Application Architecture — Finzera

> **Document ID:** `DOC-ARC-002`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Feature-Based Modular Structure

Adapting RUVILO's clean-architecture module boundaries for Finzera's 21 modules, code is organized by domain feature with strict unidirectional dependencies enforced by ESLint:

```text
src/
├── app/                         # App root, ErrorBoundary, DatabaseProvider, modular DI container
├── core/                        # Framework-agnostic primitives (MoneyMinorUnits, LocalDate, AppError, Logger, SessionStore, Zod schemas)
├── database/                    # SQLCipher client, KeyManager, TransactionManager, MigrationRunner, BaseRepository, migrations/
├── infrastructure/              # Native/OS adapters: crypto/, google-drive/, security/, storage/, notifications/, import-export/
├── navigation/                  # RootNavigator, WorkspaceShellScreen (5 tabs), typed ParamList
├── theme/                       # VioletLightTokens, FinzeraDarkTokens, gradients, ThemeProvider
├── shared/                      # Generic UI primitives, hooks, formatters, AttachmentStoragePort, SVG icon registry
└── features/
    ├── onboarding/              # Splash, Onboarding wizard
    ├── home/                    # Home dashboard aggregation & quick actions
    ├── transactions/            # Expense, Income, Transfer, Split, Refund, Details, Search/Filters
    ├── scheduled/               # Recurring rules & idempotent occurrence engine
    ├── accounts/                # Bank, Wallet, Credit Card, Adjustments
    ├── budgets/                 # Budget CRUD, dynamic utilization & threshold evaluator
    ├── categories/              # Category/Subcategory hierarchy, seeding & archiving
    ├── tags/                    # Tag CRUD & assignment
    ├── debts/                   # Contacts, Lending, Borrowing, Partial Repayments
    ├── calendar/                # Month grid & Day timeline queries
    ├── analysis/                # Charts, Reports, Insights, Net Worth summary, Export
    ├── goals/                   # Savings Goals & contributions
    ├── subscriptions/           # Subscription tracker & cost normalization
    ├── receipts/                # Centralized receipt gallery & checksum verification
    ├── notifications/           # In-app notification inbox & OS scheduler adapter
    ├── backup/                  # Backup & Restore pipelines (Drive + Local) & Import/Export
    ├── settings/                # Preferences, Regional formatting, Help/Diagnostics
    └── security/                # App Lock, PIN KDF, Biometrics, Auto-lock, Security Activity Log
```

---

## 2. Layer Boundary Rules (Adapted from RUVILO `eslint.config.mjs`)

1. **Rule 1 — Presentation Isolation:** Screens and UI components (`src/features/**/screens/**`, `components/**`) **MUST NOT** import repositories (`@features/*/repositories/*`) or `@database/*`. They communicate solely through Use Cases / query services exposed by the DI container or view-model hooks.
2. **Rule 2 — Pure Domain Isolation:** Files under `src/**/domain/**` **MUST NOT** import `react`, `react-native`, `zustand`, `expo-sqlite`, `expo-file-system`, `expo-secure-store`, `@database/*`, `@infra/*`, or `@features/*/repositories/*`. All financial rules (`FINANCIAL_BUSINESS_RULES.md`) reside here and execute at millisecond speed in Node/Jest without device emulators.
3. **Rule 3 — Strict Type Safety:** `@typescript-eslint/no-explicit-any: "error"` and `strict: true` across `src/` and `tests/`.
4. **Rule 4 — Single Transaction Boundary:** Use Cases own transaction boundaries via `txManager.runInTransaction(async (conn) => ...)`; repositories accept an optional/bound `SQLiteConnection` so multi-repository operations (e.g., insert transaction + update account + insert tags) share one atomic `BEGIN IMMEDIATE` transaction.

---

## 3. State Management Strategy

| State Category | Owner | Lifecycle | Why |
|---|---|---|---|
| **Financial & Persistent Domain Data** | SQLCipher SQLite + Typed Query Repositories | Persistent on disk | Avoids stale duplicate in-memory caches and out-of-sync balance bugs across screens. |
| **Session & Security State** | Zustand `useSessionStore` | In-memory app session | Tracks `dbStatus`, `schemaVersion`, `isLocked`, `lastBackgroundAtMs`, `hideBalancesSessionOverride`, `activeTab`, `activePreferences` cache. |
| **Screen / Form Local State** | React local state / hooks + Zod | Screen mount lifecycle | Transient form inputs, modal visibility, filter drafts, loading/error states. |
| **Cross-Screen Refresh Synchronization** | Navigation `focus` listener + lightweight invalidation counter (`dataVersion` or `focusTick` in `SessionStore`) | Session-wide | Ensures editing a transaction or paying a credit card immediately refreshes `Home`, `Accounts`, `Budgets`, and `Analysis` on return without caching full tables in Redux/Zustand. |

---

## 4. DI Composition & Modular Container

Unlike RUVILO's single 572-line `container.ts`, Finzera proposes splitting container assembly into three focused factory modules:
- `createDatabaseInfrastructure()` -> KeyManager, SQLCipher connection, TransactionManager, MigrationRunner, FileSystem, CryptoProvider.
- `createLedgerContainer(infra)` -> Repositories & Use Cases for Accounts, Categories, Tags, Transactions, Scheduled, Budgets, Debts, Goals, Subscriptions, Receipts, Analysis, Search.
- `createPlatformContainer(infra, ledger)` -> Security, Settings, Notifications, Backup, Restore, Import/Export.

This preserves RUVILO's zero-magic explicit constructor injection while keeping bootstrap files clean and testable.
