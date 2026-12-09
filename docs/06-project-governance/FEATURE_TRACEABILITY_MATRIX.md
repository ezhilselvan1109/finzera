# Feature Traceability Matrix — Finzera (Step 03)

> **Document ID:** `DOC-GOV-008`  
> **Chain:** `Feature (FEAT) -> PRD (PR) -> FR / NFR -> Screen(s) (SCR) -> Source UI / Components -> Business Rule(s) -> DB Tables -> Acceptance Criteria -> Test Cases -> Phase & Tasks -> Status`  
> **Coverage Totals:** `51` Features · `26` PRs · `35` FRs · `45` Routes (`SCR-001..045`) · `123` Source UI (`UI-001..123` via `SOURCE_UI_CROSSWALK.md`) · `44` UI Components · `19` Business Rules (`BR-FIN-001..019`) · `21` Baseline Tables (+ `MIG-002` FX)  
> **Last Updated:** 2026-12-09  

---

## 1. End-to-End Implementation Traceability Table (All `51` Features)

| Feature ID | PR ID(s) | FR / Primary NFR | Screen ID(s) | Source UI Coverage | Business Rule(s) | DB Tables | AC ID | Test Case(s) | Phase & Tasks | Blocker / Status |
|---|---|---|---|---|---|---|---|---|---|---|
| `FEAT-01-01` | `PR-001`, `PR-002` | `FR-FND-001`, `NFR-SEC-001`, `NFR-REL-003` | `SCR-001`, `SCR-033`, `SCR-044` | `UI-001` | — | `schema_migrations`, `app_settings` | `AC-FND-001` | `TC-FND-001`, `TC-FND-002`, `TC-FND-003`, `TC-NAV-001` | `P1` · `TSK-0101-01..05` | **`OWNER_APPROVAL_REQUIRED` (`OD-006`)** |
| `FEAT-01-02` | `PR-003`, `PR-026` | `FR-FND-002`, `NFR-OFF-001` | `SCR-002`, `SCR-003`, `SCR-004`, `SCR-005` | `UI-002..005` | `BR-FIN-011` | `app_settings`, `categories` | `AC-FND-002` | `TC-FND-004` | `P2` · `TSK-0102-01` | `BLOCKED` (`OD-006, 007, 009`) |
| `FEAT-01-03` | `PR-025` | `FR-FND-001`, `NFR-OFF-001` | `SCR-043`, `SCR-044` | `UI-114` | `BR-FIN-001`–`BR-FIN-019` | `app_settings` | `AC-FND-001` | `TC-FND-005` | `P8` · `TSK-0103-01` | `BLOCKED` (`OD-006`) |
| `FEAT-02-01` | `PR-005, 026` | `FR-HOM-001`, `NFR-ACC-002` | `SCR-007` | `UI-007` | `BR-FIN-018, 019` (`OD-012`) | `accounts`, `app_settings` | `AC-HOM-001` | `TC-HOM-001, FIN-014` | `P3` · `TSK-0201-01` | **`OWNER_APPROVAL_REQUIRED` (`OD-016`)** |
| `FEAT-02-02` | `PR-004`, `PR-005` | `FR-HOM-002`, `NFR-PERF-002` | `SCR-007` | `UI-008..010` | `BR-FIN-001`, `BR-FIN-004`, `BR-FIN-005`, `BR-FIN-019` | `transactions`, `app_settings` | `AC-HOM-002` | `TC-HOM-002`, `TC-CUR-001` | `P3` · `TSK-0202-01` | **`OWNER_APPROVAL_REQUIRED` (`OD-016`)** |
| `FEAT-02-03` | `PR-005` | `FR-HOM-002`, `NFR-ACC-001` | `SCR-007 -> 010` | `UI-006, 011` | — | `accounts` (check) | `AC-TRN-001` | `TC-HOM-003` | `P3` · `TSK-0203-01` | `BLOCKED` (`FEAT-03-01..03`) |
| `FEAT-02-04` | `PR-005` | `FR-HOM-002`, `NFR-PERF-001` | `SCR-007` | `UI-007..011` | `BR-FIN-010` | `accounts`, `transactions`, `budgets`, `debts` | `AC-HOM-002` | `TC-HOM-004, NAV-002` | `P3` · `TSK-0204-01` | `BLOCKED` (`FEAT-05-01, 03-01`) |
| `FEAT-03-01` | `PR-006, 008` | `FR-TRN-001`, `NFR-REL-001..002` | `SCR-010` | `UI-017, 018` | `BR-FIN-002, 011, 019` | `transactions`, `accounts`, `transaction_tags` | `AC-TRN-001` | `TC-TRN-001, FIN-001, 003` | `P3` · `TSK-0301-01..02` | **`OWNER_APPROVAL_REQUIRED` (`OD-007`)** |
| `FEAT-03-02` | `PR-006` | `FR-TRN-002`, `NFR-REL-001` | `SCR-010` | `UI-019` | `BR-FIN-011, 019` | `transactions`, `accounts`, `transaction_tags` | `AC-TRN-002` | `TC-TRN-002` | `P3` · `TSK-0302-01` | **`OWNER_APPROVAL_REQUIRED` (`OD-007`)** |
| `FEAT-03-03` | `PR-006`, `PR-007`, `PR-008` | `FR-TRN-003`, `NFR-REL-002` | `SCR-010`, `SCR-016` | `UI-020`, `UI-039` | `BR-FIN-001`, `BR-FIN-003`, `BR-FIN-016`, `BR-FIN-019` | `transactions`, `accounts` | `AC-TRN-003` | `TC-TRN-003`, `TC-FIN-002`, `TC-FIN-003`, `TC-FIN-011` | `P3` · `TSK-0303-01` | **`OWNER_APPROVAL_REQUIRED` (`OD-007, 016`)** |
| `FEAT-03-04` | `PR-006` | `FR-TRN-004`, `NFR-REL-001` | `SCR-010`, `SCR-011` | `UI-018` | `BR-FIN-014` | `transactions`, `transaction_splits`, `accounts` | `AC-TRN-004` | `TC-TRN-004`, `TC-FIN-004` | `P5` · `TSK-0304-01` | `BLOCKED` (`OD-007`) |
| `FEAT-03-05` | `PR-006`, `PR-008` | `FR-TRN-005`, `NFR-REL-002` | `SCR-011`, `SCR-010`, `SCR-008` | `UI-016`, `UI-021` | `BR-FIN-009`, `BR-FIN-013`, `BR-FIN-015`, `BR-FIN-019` | `transactions`, `transaction_splits`, `accounts` | `AC-TRN-005` | `TC-TRN-005`, `TC-FIN-005`, `TC-FIN-012` | `P3` · `TSK-0305-01` | `BLOCKED` (`FEAT-03-01..03`) |
| `FEAT-03-06` | `PR-006`, `PR-008` | `FR-TRN-006`, `NFR-REL-001` | `SCR-011` | `UI-016` | `BR-FIN-013`, `BR-FIN-019` | `transactions`, `accounts` | `AC-TRN-006` | `TC-TRN-006`, `TC-FIN-006`, `TC-CUR-002` | `P5` · `TSK-0306-01` | `BLOCKED` (`OD-016`) |
| `FEAT-03-07` | `PR-004`, `PR-006` | `FR-TRN-007`, `NFR-PERF-002` | `SCR-008`, `SCR-014` | `UI-012`, `UI-015` | `BR-FIN-001`, `BR-FIN-019` | `transactions`, `categories`, `accounts` | `AC-TRN-007` | `TC-TRN-007`, `TC-PERF-001` | `P3` · `TSK-0307-01` | `BLOCKED` (`FEAT-03-01..03`) |
| `FEAT-04-01` | `PR-011` | `FR-SCH-001` | `SCR-024`, `SCR-025`, `SCR-011` | `UI-025..030` | `BR-FIN-001`–`BR-FIN-003` | `scheduled_transactions` | `AC-SCH-001` | `TC-SCH-001` | `P6` · `TSK-0401-01` | `BLOCKED` (`OD-007, 008`) |
| `FEAT-04-02` | `PR-011` | `FR-SCH-002`, `NFR-REL-002` | `SCR-024`, `SCR-007` | `UI-028` | `BR-FIN-001`–`BR-FIN-003` (`OD-015`) | `scheduled_transactions`, `transactions`, `notifications` | `AC-SCH-002` | `TC-SCH-002` | `P6` · `TSK-0402-01` | `BLOCKED` (`FEAT-04-01`) |
| `FEAT-05-01` | `PR-007`, `PR-026` | `FR-ACC-001`, `NFR-REL-003` | `SCR-015`, `SCR-016`, `SCR-017` | `UI-031..037, 040` | `BR-FIN-010`, `BR-FIN-012`, `BR-FIN-019` | `accounts`, `transactions` | `AC-ACC-001` | `TC-ACC-001`, `TC-FIN-010` | `P2` · `TSK-0501-01..02` | **`OWNER_APPROVAL_REQUIRED` (`OD-007`)** |
| `FEAT-05-02` | `PR-007`, `PR-008` | `FR-ACC-002` | `SCR-015`, `SCR-016`, `SCR-017`, `SCR-010` | `UI-035, 037, 039` | `BR-FIN-002`, `BR-FIN-003`, `BR-FIN-016` | `accounts`, `transactions` | `AC-ACC-002` | `TC-ACC-002`, `TC-FIN-003` | `P2` · `TSK-0502-01` | `BLOCKED` (`FEAT-05-01`) |
| `FEAT-05-03` | `PR-007` | `FR-ACC-003`, `NFR-REL-002` | `SCR-016` | `UI-038` | `BR-FIN-012`, `BR-FIN-009` | `accounts`, `transactions` | `AC-ACC-003` | `TC-ACC-003`, `TC-FIN-009` | `P5` · `TSK-0503-01` | `BLOCKED` (`OD-007`) |
| `FEAT-05-05` | `PR-026`, `PR-002` | `FR-CUR-001`, `NFR-REL-001` | `SCR-003`, `SCR-007`, `SCR-008`, `SCR-010`, `SCR-011`, `SCR-015`–`SCR-017`, `SCR-030`–`SCR-032`, `SCR-041` | `UI-003, 095` | `BR-FIN-019`, `BR-FIN-011` (`OD-011, 012`) | `accounts`, `transactions`, `app_settings`, **`MIG-002`** | `AC-CUR-001` | `TC-CUR-001`, `TC-CUR-002`, `TC-FIN-013`, `TC-FIN-014` | `P4` · `TSK-0505-01..03` | **`OWNER_APPROVAL_REQUIRED` (`OD-016`)** |
| `FEAT-06-01` | `PR-010` | `FR-BUD-001` | `SCR-018`, `SCR-019`, `SCR-020` | `UI-041..048` | `BR-FIN-001`, `BR-FIN-011`, `BR-FIN-013`, `BR-FIN-014`, `BR-FIN-019` | `budgets`, `budget_categories`, `transactions`, `transaction_splits` | `AC-BUD-001` | `TC-BUD-001`, `TC-FIN-004`, `TC-FIN-006` | `P6` · `TSK-0601-01..02` | `BLOCKED` (`OD-007, 016`) |
| `FEAT-06-02` | `PR-010`, `PR-019` | `FR-BUD-001`, `FR-NOT-001` | `SCR-018`, `SCR-019`, `SCR-007`, `SCR-036` | `UI-041..045, 049` | `BR-FIN-011` | `budgets`, `notifications` | `AC-BUD-001` | `TC-BUD-002` | `P6` · `TSK-0602-01` | `BLOCKED` (`FEAT-06-01`) |
| `FEAT-07-01` | `PR-009` | `FR-CAT-001` | `SCR-021`, `SCR-022` | `UI-050..054` | `BR-FIN-010` | `categories` | `AC-CAT-001` | `TC-CAT-001` | `P2` · `TSK-0701-01..02` | **`OWNER_APPROVAL_REQUIRED` (`OD-007`)** |
| `FEAT-07-02` | `PR-009` | `FR-CAT-001` | `SCR-021`, `SCR-012` | `UI-052, 055` | `BR-FIN-010` | `categories`, `transactions`, `budgets`, `scheduled_transactions` | `AC-CAT-001` | `TC-CAT-002`, `TC-FIN-010` | `P2` · `TSK-0702-01` | `BLOCKED` (`FEAT-07-01`) |
| `FEAT-08-01` | `PR-009` | `FR-TAG-001` | `SCR-023`, `SCR-010`, `SCR-012` | `UI-056..058` | — | `tags`, `transaction_tags` | `AC-TAG-001` | `TC-TAG-001` | `P2` · `TSK-0801-01` | **`OWNER_APPROVAL_REQUIRED` (`OD-007`)** |
| `FEAT-09-01` | `PR-012` | `FR-DBT-001` | `SCR-026`, `SCR-028`, `SCR-010` | `UI-062, 066..068` | `BR-FIN-004`–`BR-FIN-008` | `contacts`, `debts`, `transactions` | `AC-DBT-001` | `TC-DBT-001` | `P6` · `TSK-0901-01` | `BLOCKED` (`OD-007`) |
| `FEAT-09-02` | `PR-008`, `PR-012` | `FR-DBT-002` | `SCR-026`, `SCR-027`, `SCR-028` | `UI-059..065` | `BR-FIN-004`, `BR-FIN-005`, `BR-FIN-009`, `BR-FIN-015`, `BR-FIN-019` | `debts`, `transactions`, `accounts` | `AC-DBT-002` | `TC-DBT-002`, `TC-FIN-007`, `TC-FIN-012` | `P6` · `TSK-0902-01` | `BLOCKED` (`OD-007, 016`) |
| `FEAT-09-03` | `PR-008`, `PR-012` | `FR-DBT-002` | `SCR-027` | `UI-063, 069, 070` | `BR-FIN-006`, `BR-FIN-007`, `BR-FIN-008`, `BR-FIN-009`, `BR-FIN-015`, `BR-FIN-019` | `debt_repayments`, `debts`, `transactions`, `accounts` | `AC-DBT-002` | `TC-DBT-003`, `TC-FIN-008` | `P6` · `TSK-0903-01` | `BLOCKED` (`FEAT-09-02`) |
| `FEAT-10-01` | `PR-013` | `FR-CAL-001`, `NFR-PERF-002` | `SCR-009` | `UI-014, 087, 089, 090` | `BR-FIN-001, 019` (`ASM-004`) | `transactions`, `scheduled_transactions`, `debts`, `app_settings` | `AC-CAL-001` | `TC-CAL-001, PERF-001` | `P6` · `TSK-1001-01` | `BLOCKED` (`FEAT-04-01, 09-02`) |
| `FEAT-10-02` | `PR-013` | `FR-CAL-001` | `SCR-013` | `UI-013, 088` | `BR-FIN-001, 019` | `transactions`, `categories`, `accounts` | `AC-CAL-001` | `TC-CAL-002` | `P6` · `TSK-1002-01` | `BLOCKED` (`FEAT-10-01`) |
| `FEAT-11-01` | `PR-014, 026` | `FR-ANA-001, CUR-001`, `NFR-PERF-004` | `SCR-030` | `UI-072..076, 079` | `BR-FIN-001, 013, 014, 019` | `transactions`, `transaction_splits`, `categories` | `AC-ANA-001` | `TC-ANA-001, CUR-001, PERF-001` | `P7` · `TSK-1101-01` | **`OWNER_APPROVAL_REQUIRED` (`OD-014, 016`)** |
| `FEAT-11-02` | `PR-014` | `FR-ANA-001`, `NFR-PERF-004` | `SCR-031` | `UI-077..082, 084..086` | `BR-FIN-001..008, 013, 014, 018, 019` | `transactions`, `budgets`, `debts`, `accounts` | `AC-ANA-001` | `TC-ANA-002, FIN-003` | `P7` · `TSK-1102-01` | **`OWNER_APPROVAL_REQUIRED` (`OD-014, 016`)** |
| `FEAT-12-01` | `PR-023` | `FR-SET-001`, `NFR-ACC-002` | `SCR-041` *(All via Theme)* | `UI-091, 092` | — | `app_settings` | `AC-SET-001` | `TC-SET-001` | `P1` · `TSK-1201-01..02` | `BLOCKED` (`FEAT-01-01`) |
| `FEAT-12-02` | `PR-023, 026` | `FR-SET-001`, `NFR-ACC-004` | `SCR-041, 003, 033` | `UI-093..099` | `BR-FIN-011, 019` (`ASM-003`) | `app_settings` | `AC-SET-001` | `TC-SET-002, FIN-013` | `P1` · `TSK-1202-01` | `BLOCKED` (`FEAT-01-01`) |
| `FEAT-13-01` | `PR-019` | `FR-NOT-001` | `SCR-036, 007` | `UI-071, 100` | — | `notifications` | `AC-NOT-001` | `TC-NOT-001, BUD-002` | `P6` · `TSK-1301-01` | `BLOCKED` (`FEAT-06-02, 04-01`) |
| `FEAT-13-02` | `PR-019` | `FR-NOT-001`, `NFR-OFF-001` | `SCR-036` | `UI-100..102` | — | `app_settings`, `scheduled_transactions`, `accounts`, `debts`, `subscriptions` | `AC-NOT-001` | `TC-NOT-002` | `P6` · `TSK-1302-01` | **`OWNER_APPROVAL_REQUIRED` (`OD-008`)** |
| `FEAT-14-01` | `PR-020`, `PR-001` | `FR-BAK-001`, `NFR-SEC-003`, `NFR-SEC-007`, `NFR-PERF-005` | `SCR-037`, `SCR-038` | `UI-107..109, 113` | — | `backup_history`, `attachments`, `app_settings` | `AC-BAK-001` | `TC-BAK-001`, `TC-BAK-002`, `TC-BAK-003`, `TC-NAV-002` | `P8` · `TSK-1401-01` | **`OWNER_APPROVAL_REQUIRED` (`OD-008`)** |
| `FEAT-14-02` | `PR-020` | `FR-BAK-002`, `NFR-REL-004`, `NFR-CMP-002` | `SCR-039`, `SCR-044` | `UI-110` | — | All `21+` tables + `backup_history` | `AC-BAK-002` | `TC-BAK-004`, `TC-BAK-005`, `TC-BAK-006` | `P8` · `TSK-1402-01` | `BLOCKED` (`FEAT-14-01, OD-009`) |
| `FEAT-14-03` | `PR-021` | `FR-BAK-003` | `SCR-040` | `UI-112` | `BR-FIN-001`, `BR-FIN-011` | `transactions`, `transaction_splits`, `tags`, `attachments` | `AC-BAK-003` | `TC-BAK-007` | `P8` · `TSK-1403-01` | **`OWNER_APPROVAL_REQUIRED` (`OD-014`)** |
| `FEAT-14-04` | `PR-021` | `FR-BAK-003` | `SCR-040` | `UI-111` | `BR-FIN-001`, `BR-FIN-011`, `BR-FIN-019` | `transactions`, `accounts`, `categories` | `AC-BAK-003` | `TC-BAK-008` | `P8` · `TSK-1404-01` | **`OWNER_APPROVAL_REQUIRED` (`OD-014, 007, 016`)** |
| `FEAT-15-01` | `PR-022` | `FR-SEC-001`, `NFR-SEC-002`, `NFR-SEC-006` | `SCR-004`, `SCR-006`, `SCR-042` | `UI-103, 104` | — | `app_settings`, `security_events` *(SecureStore)* | `AC-SEC-001` | `TC-SEC-001`, `TC-SEC-002`, `TC-SEC-003` | `P1` · `TSK-1501-01..02` | **`OWNER_APPROVAL_REQUIRED` (`OD-009`)** |
| `FEAT-15-02` | `PR-022` | `FR-SEC-001`, `NFR-SEC-002` | `SCR-005, 006, 042` | `UI-104` | — | `app_settings`, `security_events` | `AC-SEC-001` | `TC-SEC-004` | `P1` · `TSK-1502-01` | `BLOCKED` (`FEAT-15-01`) |
| `FEAT-15-03` | `PR-022, 005` | `FR-SEC-001, HOM-001`, `NFR-SEC-005` | `SCR-042, 007` | `UI-105, 106` | — | `app_settings` | `AC-SEC-001` | `TC-SEC-005` | `P1` · `TSK-1503-01` | `BLOCKED` (`FEAT-15-01`) |
| `FEAT-15-04` | `PR-022` | `FR-SEC-001`, `NFR-SEC-004` | `SCR-045` | `UI-106` | — | `security_events` | `AC-SEC-001` | `TC-SEC-006` | `P8` · `TSK-1504-01` | `BLOCKED` (`FEAT-15-01, 14-01`) |
| `FEAT-16-01` | `PR-015` | `FR-SAV-001` | `SCR-029` | `UI-115..117` | `BR-FIN-017, 011, 019` | `savings_goals`, `goal_contributions`, `accounts` | `AC-SAV-001` | `TC-SAV-001` | `P7` · `TSK-1601-01` | `BLOCKED` (`OD-007, 016`) |
| `FEAT-17-01` | `PR-017, 026` | `FR-NW-001, CUR-001` | `SCR-032` | `UI-083` | `BR-FIN-018, 019` | `accounts`, `debts`, `MIG-002` | `AC-NW-001` | `TC-NW-001, FIN-009, CUR-001` | `P7` · `TSK-1701-01` | `BLOCKED` (`FEAT-09-02, OD-016`) |
| `FEAT-18-01` | `PR-018` | `FR-RCP-001`, `NFR-REL-005` | `SCR-035, 010, 011` | `UI-024, 121` | — | `attachments`, `transactions` | `AC-RCP-001` | `TC-RCP-001, BAK-003` | `P7` · `TSK-1801-01` | `BLOCKED` (`FEAT-03-05`) |
| `FEAT-19-01` | `PR-016` | `FR-SUB-001` | `SCR-034` | `UI-118..120` | `BR-FIN-011` | `subscriptions`, `scheduled_transactions`, `accounts`, `categories` | `AC-SUB-001` | `TC-SUB-001` | `P6` · `TSK-1901-01` | `BLOCKED` (`OD-007, 008`) |
| `FEAT-20-01` | `PR-014` | `FR-INS-001` | `SCR-030, 031` | `UI-122` | `BR-FIN-001, 011, 019` | `transactions`, `categories` | `AC-INS-001` | `TC-INS-001` | `P7` · `TSK-2001-01` | `BLOCKED` (`FEAT-11-01`) |
| `FEAT-21-01` | `PR-024` | `FR-SRC-001`, `NFR-PERF-002` | `SCR-008` | `UI-022` | `BR-FIN-001, 010` | `transactions`, `categories`, `tags`, `contacts`, `accounts` | `AC-SRC-001` | `TC-SRC-001, PERF-001` | `P3` · `TSK-2101-01` | `BLOCKED` (`FEAT-03-07`) |
| `FEAT-21-02` | `PR-006, 024` | `FR-TRN-007, SRC-001` | `SCR-012, 008, 009, 013, 014, 040` | `UI-023, 123` | `BR-FIN-001, 010` | `transactions`, `accounts`, `categories`, `tags` | `AC-TRN-007` | `TC-SRC-002, TRN-007, BAK-007` | `P3` · `TSK-2102-01` | `BLOCKED` (`FEAT-21-01, OD-007`) |

---

## 2. Step 03 Coverage Verification Summary

- **Features Accounted For:** `51 / 51` (`100%`)
- **Product Requirements Covered:** `26 / 26` (`PR-001`–`PR-026`, `100%`)
- **Functional Requirements Covered:** `35 / 35` (`100%`)
- **Screen IDs Mapped:** `45 / 45` (`SCR-001`–`SCR-045` — `SCR-033 More Hub` structural shell traced via `FEAT-01-01` navigation shell `TSK-0101-04` and `PR-004`/`FR-HOM-002`, all 44 functional routes mapped directly to features)
- **Business Rules Covered:** `19 / 19` (`BR-FIN-001`–`BR-FIN-019`, `100%`; `BR-FIN-019` multi-currency policy blocked on `OD-016`)
- **Orphaned Elements:** `0`
