# Requirements Traceability Matrix — Finzera

> **Document ID:** `DOC-GOV-001`  
> **Chain:** `Source -> Product Req (PR) -> Functional Req (FR) -> Feature (FEAT) -> Business Rule (BR) -> Test Case (TC) -> Future Task Wave`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. End-to-End Traceability Matrix

| Source Ref | Product Req | Functional / NFR | Feature ID | Business Rule(s) | Test Case(s) | Future Task Ref |
|---|---|---|---|---|---|---|
| `SRC-MP`, `SRC-IMG-16`, `SRC-RUV` | `PR-001` | `NFR-OFF-001..003` | `FEAT-01-01..21-02` | — | `TC-FND-001..TC-SRC-002` | Wave 1–3 (`W1-T01`) |
| `SRC-MP`, `SRC-RUV` | `PR-002` | `NFR-REL-001` | `FEAT-03-01..06`, `FEAT-05-01..03` | `BR-FIN-011` | `TC-FIN-001..011` | Wave 1 (`W1-T02`) |
| `SRC-RUV`, `SRC-IMG-01` | `PR-003` | `FR-FND-001`, `FR-FND-002` | `FEAT-01-01`, `FEAT-01-02` | — | `TC-FND-001..004` | Wave 1 (`W1-T03`) |
| `SRC-MP`, `SRC-IMG-01` | `PR-004` | `FR-HOM-002`, `NFR-ACC-001` | `FEAT-02-01..04` | — | `TC-NAV-001` | Wave 1 (`W1-T04`) |
| `SRC-IMG-01`, `SRC-IMG-02` | `PR-005` | `FR-HOM-001`, `FR-HOM-002` | `FEAT-02-01..04` | `BR-FIN-001`, `BR-FIN-018` | `TC-HOM-001..004` | Wave 1 (`W1-T08`) |
| `SRC-MP`, `SRC-IMG-03..05` | `PR-006` | `FR-TRN-001..006` | `FEAT-03-01..06` | `BR-FIN-001..003`, `009`, `013`, `014` | `TC-TRN-001..006`, `TC-FIN-001..006` | Wave 1 (`W1-T07`) / Wave 2 (`W2-T01`) |
| `SRC-MP`, `SRC-IMG-12` | `PR-007` | `FR-ACC-001..003` | `FEAT-05-01..03` | `BR-FIN-002`, `003`, `010`, `012`, `016` | `TC-ACC-001..003`, `TC-FIN-003`, `009` | Wave 1 (`W1-T05`) / Wave 2 (`W2-T02`) |
| `SRC-MP` | `PR-008` | `FR-TRN-001..006`, `FR-DBT-002` | `FEAT-03-01..06`, `FEAT-09-02..03` | `BR-FIN-001..018` | `TC-FIN-001..011` | Wave 1–2 |
| `SRC-MP`, `SRC-IMG-01`, `05` | `PR-009` | `FR-CAT-001`, `FR-TAG-001` | `FEAT-07-01..02`, `FEAT-08-01` | `BR-FIN-010` | `TC-CAT-001..002`, `TC-TAG-001` | Wave 1 (`W1-T06`) |
| `SRC-IMG-10`, `SRC-MP` | `PR-010` | `FR-BUD-001` | `FEAT-06-01`, `FEAT-06-02` | `BR-FIN-001`, `013`, `014` | `TC-BUD-001..002` | Wave 2 (`W2-T03`) |
| `SRC-IMG-14`, `SRC-MP` | `PR-011` | `FR-SCH-001`, `FR-SCH-002` | `FEAT-04-01`, `FEAT-04-02` | `BR-FIN-001..003` | `TC-SCH-001..002` | Wave 2 (`W2-T04`) |
| `SRC-MP`, `SRC-IMG-01` | `PR-012` | `FR-DBT-001`, `FR-DBT-002` | `FEAT-09-01..03` | `BR-FIN-004..009`, `015` | `TC-DBT-001..003`, `TC-FIN-007..008` | Wave 2 (`W2-T05`) |
| `SRC-IMG-06`, `SRC-IMG-07` | `PR-013` | `FR-CAL-001` | `FEAT-10-01`, `FEAT-10-02` | `BR-FIN-001` | `TC-CAL-001..002` | Wave 2 (`W2-T06`) |
| `SRC-IMG-11`, `15`, `19` | `PR-014` | `FR-ANA-001`, `FR-INS-001` | `FEAT-11-01..02`, `FEAT-20-01` | `BR-FIN-001`, `011`, `013`, `014` | `TC-ANA-001..002`, `TC-INS-001` | Wave 3 (`W3-T01`) |
| `SRC-IMG-01`, `SRC-MP` | `PR-015` | `FR-SAV-001` | `FEAT-16-01` | `BR-FIN-017` | `TC-SAV-001` | Wave 3 (`W3-T02`) |
| `SRC-IMG-01`, `SRC-MP` | `PR-016` | `FR-SUB-001` | `FEAT-19-01` | `BR-FIN-011` | `TC-SUB-001` | Wave 2 (`W2-T07`) |
| `SRC-IMG-01`, `SRC-MP` | `PR-017` | `FR-NW-001` | `FEAT-17-01` | `BR-FIN-018` | `TC-NW-001`, `TC-FIN-009` | Wave 3 (`W3-T03`) |
| `SRC-IMG-05`, `SRC-RUV` | `PR-018` | `FR-RCP-001` | `FEAT-18-01` | `NFR-REL-005` | `TC-RCP-001` | Wave 3 (`W3-T04`) |
| `SRC-IMG-13`, `SRC-MP` | `PR-019` | `FR-NOT-001` | `FEAT-13-01`, `FEAT-13-02` | — | `TC-NOT-001..002` | Wave 2 (`W2-T08`) |
| `SRC-IMG-17`, `SRC-RUV` | `PR-020` | `FR-BAK-001`, `FR-BAK-002` | `FEAT-14-01`, `FEAT-14-02` | `NFR-SEC-003`, `NFR-REL-004` | `TC-BAK-001..006` | Wave 3 (`W3-T05`) |
| `SRC-IMG-18`, `SRC-MP` | `PR-021` | `FR-BAK-003` | `FEAT-14-03`, `FEAT-14-04` | `BR-FIN-009` | `TC-BAK-007..008` | Wave 3 (`W3-T06`) |
| `SRC-IMG-16`, `SRC-RUV` | `PR-022` | `FR-SEC-001`, `NFR-SEC-001..007` | `FEAT-15-01..04` | — | `TC-SEC-001..006` | Wave 1 (`W1-T03`) / Wave 3 (`W3-T07`) |
| `SRC-IMG-13`, `SRC-RUV` | `PR-023` | `FR-SET-001` | `FEAT-12-01`, `FEAT-12-02` | — | `TC-SET-001..002` | Wave 1 (`W1-T03`) / Wave 2 |
| `SRC-IMG-03`, `08`, `09` | `PR-024` | `FR-TRN-007`, `FR-SRC-001` | `FEAT-03-07`, `FEAT-21-01..02` | — | `TC-TRN-007`, `TC-SRC-001..002` | Wave 1 (`W1-T07`) / Wave 3 (`W3-T08`) |
| `SRC-MP`, `SRC-RUV` | `PR-025` | `FR-FND-001`, `NFR-REL-004` | `FEAT-01-03` | — | `TC-FND-005` | Wave 3 (`W3-T09`) |

---

## 2. Uncovered Requirements, Duplications & Conflicts Summary

1. **Missing Source B Gap (`OD-001`):** External text files (`Expense App Specification.txt`, `Personal Finance UI UX List.txt`, `Personal Finance Features List.txt`, etc.) were not in the workspace during Step 01. All requirements currently trace to `SRC-MP` (Master Prompt + Confirmation Prompt), `SRC-REPO`, `SRC-IMG-01..20`, and `SRC-RUV`. Once Source B `.txt` files are added, a traceability reconciliation pass must verify every granular bullet against this matrix.
2. **Duplicated Reference Assets Detected:** 4 exact duplicate PNG files in `reference image/` (`Budget Management (1)`, `Calendar View (1)`, `Calendar View (2)`, `Transaction Details (1)`) were consolidated to canonical IDs (`SRC-IMG-10`, `SRC-IMG-07`, `SRC-IMG-05`).
3. **Unresolved Conflicts:** Recorded in [OPEN_DECISIONS.md](./OPEN_DECISIONS.md) (`OD-001`..`OD-015`). Zero conflicts were silently merged.
