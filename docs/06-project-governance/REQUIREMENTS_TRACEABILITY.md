# Requirements Traceability Matrix — Finzera

> **Document ID:** `DOC-GOV-001`  
> **Chain:** `Source -> Product Req (PR) -> Functional / Non-Functional Req (FR / NFR) -> Feature (FEAT) -> Business Rule (BR) -> Acceptance Criteria (AC) -> Test Case (TC) -> Future Task`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Complete Functional & Product Traceability Matrix

| Source Ref | Product Req | Functional Req | Feature ID | Business Rule(s) | Acceptance Criteria | Test Case(s) | Future Wave |
|---|---|---|---|---|---|---|---|
| `SRC-RUV`, `SRC-MP` | `PR-001`, `PR-025` | `FR-FND-001` | `FEAT-01-01`, `FEAT-01-03` | — | `AC-FND-001` | `TC-FND-001`, `TC-FND-002`, `TC-FND-003`, `TC-FND-005` | Wave 1 / 3 |
| `SRC-IMG-01`, `SRC-RUV` | `PR-003` | `FR-FND-002` | `FEAT-01-02` | `ASM-003` | `AC-FND-002` | `TC-FND-004` | Wave 1 |
| `SRC-IMG-02`, `SRC-IMG-16` | `PR-005` | `FR-HOM-001` | `FEAT-02-01` | `BR-FIN-018` | `AC-HOM-001` | `TC-HOM-001` | Wave 1 |
| `SRC-MP`, `SRC-IMG-01..02` | `PR-004`, `PR-005` | `FR-HOM-002` | `FEAT-02-02`, `FEAT-02-03`, `FEAT-02-04` | `BR-FIN-001`, `BR-FIN-004`, `BR-FIN-005`, `BR-FIN-010` | `AC-HOM-002` | `TC-HOM-002`, `TC-HOM-003`, `TC-HOM-004`, `TC-NAV-001` | Wave 1 |
| `SRC-MP`, `SRC-IMG-04` | `PR-006`, `PR-008` | `FR-TRN-001` | `FEAT-03-01` | `BR-FIN-002`, `BR-FIN-011` | `AC-TRN-001` | `TC-TRN-001`, `TC-FIN-001`, `TC-FIN-003` | Wave 1 |
| `SRC-MP`, `SRC-IMG-04` | `PR-006`, `PR-008` | `FR-TRN-002` | `FEAT-03-02` | `BR-FIN-011` | `AC-TRN-002` | `TC-TRN-002` | Wave 1 |
| `SRC-MP`, `SRC-IMG-04` | `PR-006`, `PR-008` | `FR-TRN-003` | `FEAT-03-03` | `BR-FIN-001`, `BR-FIN-003`, `BR-FIN-016` | `AC-TRN-003` | `TC-TRN-003`, `TC-FIN-002`, `TC-FIN-003`, `TC-FIN-012` | Wave 1 |
| `SRC-MP` | `PR-006`, `PR-008` | `FR-TRN-004` | `FEAT-03-04` | `BR-FIN-014` | `AC-TRN-004` | `TC-TRN-004`, `TC-FIN-004` | Wave 2 |
| `SRC-MP`, `SRC-IMG-05` | `PR-006`, `PR-008` | `FR-TRN-005` | `FEAT-03-05` | `BR-FIN-009`, `BR-FIN-015` | `AC-TRN-005` | `TC-TRN-005`, `TC-FIN-005`, `TC-FIN-012` | Wave 1 |
| `SRC-MP` | `PR-006`, `PR-008` | `FR-TRN-006` | `FEAT-03-06` | `BR-FIN-013` | `AC-TRN-006` | `TC-TRN-006`, `TC-FIN-006` | Wave 2 |
| `SRC-IMG-03`, `SRC-IMG-08` | `PR-006`, `PR-024` | `FR-TRN-007` | `FEAT-03-07`, `FEAT-21-02` | `BR-FIN-001` | `AC-TRN-007` | `TC-TRN-007`, `TC-SRC-002` | Wave 1 |
| `SRC-IMG-14`, `SRC-MP` | `PR-011` | `FR-SCH-001` | `FEAT-04-01` | `BR-FIN-001` | `AC-SCH-001` | `TC-SCH-001` | Wave 2 |
| `SRC-IMG-14`, `SRC-MP` | `PR-011` | `FR-SCH-002` | `FEAT-04-02` | `BR-FIN-001`, `BR-FIN-002`, `BR-FIN-003` | `AC-SCH-002` | `TC-SCH-002` | Wave 2 |
| `SRC-IMG-12`, `SRC-MP` | `PR-007` | `FR-ACC-001` | `FEAT-05-01` | `BR-FIN-010`, `BR-FIN-012` | `AC-ACC-001` | `TC-ACC-001`, `TC-FIN-010` | Wave 1 |
| `SRC-IMG-01`, `SRC-IMG-12` | `PR-007`, `PR-008` | `FR-ACC-002` | `FEAT-05-02` | `BR-FIN-002`, `BR-FIN-003`, `BR-FIN-016` | `AC-ACC-002` | `TC-ACC-002`, `TC-FIN-003` | Wave 1 |
| `SRC-MP` | `PR-007` | `FR-ACC-003` | `FEAT-05-03` | `BR-FIN-012` | `AC-ACC-003` | `TC-ACC-003`, `TC-FIN-009` | Wave 2 |
| `SRC-IMG-10`, `SRC-MP` | `PR-010` | `FR-BUD-001` | `FEAT-06-01`, `FEAT-06-02` | `BR-FIN-001`, `BR-FIN-011`, `BR-FIN-013`, `BR-FIN-014` | `AC-BUD-001` | `TC-BUD-001`, `TC-BUD-002` | Wave 2 |
| `SRC-IMG-01`, `SRC-MP` | `PR-009` | `FR-CAT-001` | `FEAT-07-01`, `FEAT-07-02` | `BR-FIN-010` | `AC-CAT-001` | `TC-CAT-001`, `TC-CAT-002`, `TC-FIN-010` | Wave 1 |
| `SRC-IMG-05`, `SRC-IMG-09`, `SRC-MP` | `PR-009` | `FR-TAG-001` | `FEAT-08-01` | — | `AC-TAG-001` | `TC-TAG-001` | Wave 1 |
| `SRC-MP` | `PR-012` | `FR-DBT-001` | `FEAT-09-01` | — | `AC-DBT-001` | `TC-DBT-001` | Wave 2 |
| `SRC-MP`, `SRC-IMG-01` | `PR-008`, `PR-012` | `FR-DBT-002` | `FEAT-09-02`, `FEAT-09-03` | `BR-FIN-004`, `BR-FIN-005`, `BR-FIN-006`, `BR-FIN-007`, `BR-FIN-008`, `BR-FIN-009`, `BR-FIN-015` | `AC-DBT-002` | `TC-DBT-002`, `TC-DBT-003`, `TC-FIN-007`, `TC-FIN-008`, `TC-FIN-012` | Wave 2 |
| `SRC-IMG-06`, `SRC-IMG-07` | `PR-013` | `FR-CAL-001` | `FEAT-10-01`, `FEAT-10-02` | `BR-FIN-001` | `AC-CAL-001` | `TC-CAL-001`, `TC-CAL-002` | Wave 2 |
| `SRC-IMG-11`, `15`, `19` | `PR-014` | `FR-ANA-001` | `FEAT-11-01`, `FEAT-11-02` | `BR-FIN-001`, `BR-FIN-011`, `BR-FIN-013`, `BR-FIN-014`, `BR-FIN-018` | `AC-ANA-001` | `TC-ANA-001`, `TC-ANA-002` | Wave 3 |
| `SRC-IMG-13`, `SRC-RUV` | `PR-023` | `FR-SET-001` | `FEAT-12-01`, `FEAT-12-02` | `BR-FIN-011` | `AC-SET-001` | `TC-SET-001`, `TC-SET-002`, `TC-FIN-013` | Wave 1 / 2 |
| `SRC-IMG-13`, `SRC-MP` | `PR-019` | `FR-NOT-001` | `FEAT-13-01`, `FEAT-13-02` | — | `AC-NOT-001` | `TC-NOT-001`, `TC-NOT-002` | Wave 2 |
| `SRC-IMG-17`, `SRC-RUV` | `PR-020` | `FR-BAK-001` | `FEAT-14-01` | — | `AC-BAK-001` | `TC-BAK-001`, `TC-BAK-002`, `TC-BAK-003` | Wave 3 |
| `SRC-IMG-17`, `SRC-RUV` | `PR-020` | `FR-BAK-002` | `FEAT-14-02` | — | `AC-BAK-002` | `TC-BAK-004`, `TC-BAK-005`, `TC-BAK-006` | Wave 3 |
| `SRC-IMG-18`, `SRC-MP` | `PR-021` | `FR-BAK-003` | `FEAT-14-03`, `FEAT-14-04` | `BR-FIN-001`, `BR-FIN-011` | `AC-BAK-003` | `TC-BAK-007`, `TC-BAK-008` | Wave 3 |
| `SRC-IMG-16`, `SRC-RUV` | `PR-022` | `FR-SEC-001` | `FEAT-15-01`, `FEAT-15-02`, `FEAT-15-03`, `FEAT-15-04` | — | `AC-SEC-001` | `TC-SEC-001`, `TC-SEC-002`, `TC-SEC-003`, `TC-SEC-004`, `TC-SEC-005`, `TC-SEC-006` | Wave 1 / 3 |
| `SRC-IMG-01`, `SRC-MP` | `PR-015` | `FR-SAV-001` | `FEAT-16-01` | `BR-FIN-017` | `AC-SAV-001` | `TC-SAV-001` | Wave 3 |
| `SRC-IMG-01`, `SRC-MP` | `PR-017` | `FR-NW-001` | `FEAT-17-01` | `BR-FIN-018` | `AC-NW-001` | `TC-NW-001`, `TC-FIN-009` | Wave 3 |
| `SRC-IMG-05`, `SRC-RUV` | `PR-018` | `FR-RCP-001` | `FEAT-18-01` | — | `AC-RCP-001` | `TC-RCP-001` | Wave 3 |
| `SRC-IMG-01`, `SRC-IMG-14`, `SRC-MP` | `PR-016` | `FR-SUB-001` | `FEAT-19-01` | `BR-FIN-011` | `AC-SUB-001` | `TC-SUB-001` | Wave 2 |
| `SRC-IMG-11`, `SRC-IMG-19` | `PR-014` | `FR-INS-001` | `FEAT-20-01` | `BR-FIN-011` | `AC-INS-001` | `TC-INS-001` | Wave 3 |
| `SRC-IMG-03`, `08`, `09`, `SRC-MP` | `PR-024` | `FR-SRC-001` | `FEAT-21-01`, `FEAT-21-02` | — | `AC-SRC-001` | `TC-SRC-001`, `TC-SRC-002` | Wave 1 / 3 |

---

## 2. Complete Non-Functional Traceability Matrix (`NFR-*`)

| NFR ID | Product Req / Source | Architectural Control | Linked Test Case(s) |
|---|---|---|---|
| `NFR-PERF-001` | `PR-001`, `SRC-RUV` | Lazy container init + indexed startup queries | `TC-PERF-001` |
| `NFR-PERF-002` | `PR-006`, `PR-024` | SQLite composite indexes (`idx_tx_*`) | `TC-PERF-001` |
| `NFR-PERF-003` | `PR-006` | Single `BEGIN IMMEDIATE` write cycle | `TC-PERF-001` |
| `NFR-PERF-004` | `PR-014`, `SRC-RUV` | Pre-aggregated SQL queries & `expo-print`/CSV writer | `TC-PERF-001`, `TC-ANA-002` |
| `NFR-PERF-005` | `PR-020`, `SRC-RUV` | Streaming 1 MiB chunk `.fzbak` (`ChunkedArchiveFormat`) | `TC-BAK-001` |
| `NFR-SEC-001` | `PR-022`, `SRC-RUV` | SQLCipher AES-256 + fail-closed `PRAGMA cipher_version` | `TC-FND-001`, `TC-FND-002` |
| `NFR-SEC-002` | `PR-022`, `SRC-RUV` | `expo-secure-store` + CSPRNG/`randomblob(32)` + `FORBIDDEN_SECRET_PATTERNS` | `TC-SEC-001` |
| `NFR-SEC-003` | `PR-020`, `SRC-RUV` | AES-256-GCM + PBKDF2 (`600,000` iter) + non-SQLite magic check | `TC-BAK-001`, `TC-BAK-005` |
| `NFR-SEC-004` | `PR-022`, `SRC-RUV` | `Logger` & `ErrorBoundary` secret redaction | `TC-SEC-005` |
| `NFR-SEC-005` | `PR-022`, `SRC-RUV` | `allowBackup: false` + `withFlagSecure.js` | `TC-SEC-005` |
| `NFR-SEC-006` | `PR-022`, `SRC-RUV` | `AppPinPolicy` exponential throttling (`30s..300s`) | `TC-SEC-002` |
| `NFR-SEC-007` | `PR-020`, `SRC-RUV` | Native Play Services `drive.appdata` only, zero `client_secret` | `TC-BAK-001` |
| `NFR-REL-001` | `PR-002`, `SRC-MP` | Integer minor-unit storage + `BigInt` rounding | `TC-FIN-001` |
| `NFR-REL-002` | `PR-008`, `SRC-RUV` | Serialized `TransactionManager` (`BEGIN IMMEDIATE` / `ROLLBACK`) | `TC-FIN-011` |
| `NFR-REL-003` | `PR-002`, `SRC-RUV` | `PRAGMA foreign_keys = ON` + `PRAGMA foreign_key_check` | `TC-FND-003` |
| `NFR-REL-004` | `PR-020`, `SRC-RUV` | `RestoreStateStore` safety snapshot & startup rollback | `TC-BAK-006` |
| `NFR-REL-005` | `PR-018`, `SRC-RUV` | SHA-256 & byte-size manifest verification | `TC-BAK-003`, `TC-RCP-001` |
| `NFR-OFF-001` | `PR-001`, `SRC-MP` | Zero-network core runtime across 20 modules | `TC-FND-004`, `TC-FND-005` |
| `NFR-OFF-002` | `PR-001`, `PR-020` | `DEFERRED_OFFLINE` / `DEFERRED_WIFI_ONLY` in backup scheduler | `TC-BAK-002` |
| `NFR-OFF-003` | `PR-001`, `SRC-MP` | Zero proprietary Finzera backend servers | `TC-FND-004` |
| `NFR-ACC-001` | `PR-004`, `SRC-RUV` | `minTouchTargetDp: 48` token enforcement | `TC-NAV-001` |
| `NFR-ACC-002` | `PR-023`, `SRC-IMG-02..19` | WCAG AA contrast across Light & Dark tokens | `TC-SET-001`, `TC-NAV-001` |
| `NFR-ACC-003` | `PR-004` | Screen-reader `accessibilityRole` / `accessibilityLabel` | `TC-NAV-001` |
| `NFR-ACC-004` | `PR-023`, `SRC-RUV` | `tabular-nums` + locale date/number formatting | `TC-SET-002` |
| `NFR-MNT-001` | `SRC-RUV` | `tsc --noEmit` + ESLint domain/screen isolation rules | `TC-MNT-001` |
| `NFR-MNT-002` | `SRC-RUV` | Jest unit + integration + financial validation suite | `TC-MNT-001` |
| `NFR-CMP-001` | `SRC-MP`, `SRC-RUV` | Android target verified; iOS gated on `OD-005` | `TC-MNT-001` |
| `NFR-CMP-002` | `PR-020`, `SRC-RUV` | `PRAGMA user_version` + forward-compatible restore migration | `TC-FND-003`, `TC-BAK-004` |


## 2.1 Owner-Approved Multi-Currency Requirement Traceability

| Source Ref | Product Req | Functional Req | Feature ID | Business Rule(s) | Acceptance Criteria | Test Case(s) | Future Wave |
|---|---|---|---|---|---|---|---|
| `SRC-B1 §12.3, §§18–20`, `SRC-B3 §11.4`, `OD-011` | `PR-026` | `FR-CUR-001` | `FEAT-05-05` | `BR-FIN-019` | `AC-CUR-001` | `TC-CUR-001`, `TC-FIN-014` | Wave 1 (account currency and original-value preservation); FX policy finalization in Step 03 under OD-016 |


---

## 3. Step 02 UI/UX & Component Traceability Summary

| Step 02 Deliverable | Covered Identifiers | Cross-Referenced Step 01 Sources |
|---|---|---|
| [SOURCE_UI_CROSSWALK.md](../02-product-design/SOURCE_UI_CROSSWALK.md) | `UI-001..123` (`123/123` mapped) -> `SCR-001..045` | `SRC-B2`, `SCREEN_INVENTORY.md`, `SOURCE_RECONCILIATION_REPORT.md` |
| [SCREEN_SPECIFICATIONS.md](../02-product-design/SCREEN_SPECIFICATIONS.md) | `SCR-001..045` (`45/45` routes, 18 attributes each) | `PR-001..026`, `FR-*`, `BR-FIN-001..019`, `AC-*`, `OD-016` |
| [SCREEN_COMPONENT_MAPPING.md](../02-product-design/SCREEN_COMPONENT_MAPPING.md) | `SCR-001..045` -> `28` RUVILO-adapted + `16` new Finzera components | `UI_COMPONENT_CATALOG.md`, `foundation-analysis.md` |
| [DESIGN_TOKENS.md](../02-product-design/DESIGN_TOKENS.md) & [THEME_SPECIFICATION.md](../02-product-design/THEME_SPECIFICATION.md) | `FinzeraLightTokens` & `FinzeraDarkTokens` (Violet/Purple accent `OD-003`) | `OD-003`, `OD-004`, `NFR-ACC-001..004` |
| [NAVIGATION_INTERACTION_FLOWS.md](../02-product-design/NAVIGATION_INTERACTION_FLOWS.md) | 5 Tabs (`Home/Transactions/Calendar/Analysis/More`), Android Back & Sheets | `OD-002`, `OD-005`, `OD-010`, `NAVIGATION_SPECIFICATION.md` |
| [FORM_AND_VALIDATION_SPECIFICATION.md](../02-product-design/FORM_AND_VALIDATION_SPECIFICATION.md) | All Create/Edit forms, splits, FX previews, confirmations | `FR-*`, `BR-FIN-001..019`, `OD-007`, `OD-016` |
| [UI_STATE_SPECIFICATION.md](../02-product-design/UI_STATE_SPECIFICATION.md) | Loading, Empty, Error, Success, Disabled, Offline, Unavailable-FX | `NFR-OFF-001..003`, `BR-FIN-019`, `OD-016` |
| [ACCESSIBILITY_AND_RESPONSIVE_SPECIFICATION.md](../02-product-design/ACCESSIBILITY_AND_RESPONSIVE_SPECIFICATION.md) | Small/Standard/Large Android widths, TalkBack, contrast, `tabular-nums` | `OD-005`, `NFR-ACC-001..004` |