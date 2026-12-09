# Finzera — Project Documentation Index (Step 01)

> **Stage:** Step 01 — Complete Project Documentation  
> **Project:** Finzera — Personal Finance & Expense Management Application  
> **Repository Branch:** `dev` (`d:\learning\finzera`)  
> **Reference Foundation:** `D:\learning\RUVILO` (**ANALYZED**)  
> **Last Updated:** 2026-12-09

---

## 1. Documentation Governance & Status

All documentation in this directory follows strict requirement governance:

- **CONFIRMED**: Derived directly from explicit user instructions, verified repository assets (`application logo/`, `reference image/`), or inspected RUVILO reference code.
- **PROPOSED**: Technical or product recommendations authored in Step 01 awaiting owner confirmation.
- **ASSUMED**: Reasonable baseline assumptions explicitly documented in [ASSUMPTIONS_AND_CONSTRAINTS.md](./00-project-overview/ASSUMPTIONS_AND_CONSTRAINTS.md).
- **PENDING APPROVAL**: Conflicting or open architectural/product choices recorded in [OPEN_DECISIONS.md](./06-project-governance/OPEN_DECISIONS.md).
- **OUT OF SCOPE**: Explicitly excluded capabilities for Finzera v1.

> **Important Source Note:** Source B external text specifications (`Expense App Specification.txt`, `Personal Finance UI UX List.txt`, `Personal Finance Features List.txt`, `Personal Finance UI UX Design Specification.txt`, and Revised Application Structure) were not present in the workspace during Step 01. No details from absent files have been fabricated; this gap is formally tracked in `OD-001`.

---

## 2. Documentation Map

### 00 — Project Overview
| Document | Purpose | Link |
|---|---|---|
| Project Overview | Executive summary, problem statement, objectives, architecture summary | [PROJECT_OVERVIEW.md](./00-project-overview/PROJECT_OVERVIEW.md) |
| Product Vision | Target users, personas, value proposition, long-term direction | [PRODUCT_VISION.md](./00-project-overview/PRODUCT_VISION.md) |
| Project Scope | In-scope modules, v1 boundaries, out-of-scope exclusions | [PROJECT_SCOPE.md](./00-project-overview/PROJECT_SCOPE.md) |
| Assumptions & Constraints | Technical/product assumptions, constraints, external dependencies | [ASSUMPTIONS_AND_CONSTRAINTS.md](./00-project-overview/ASSUMPTIONS_AND_CONSTRAINTS.md) |
| Glossary | Canonical domain, accounting, and technical terminology | [GLOSSARY.md](./00-project-overview/GLOSSARY.md) |

### 01 — Product Requirements
| Document | Purpose | Link |
|---|---|---|
| Product Requirements Document | Strategic product goals, product requirements (`PR-*`), release framing | [PRD.md](./01-product-requirements/PRD.md) |
| Functional Requirements Document | End-to-end module functional behaviors & lifecycles | [FRD.md](./01-product-requirements/FRD.md) |
| Software Requirements Specification | IEEE-style system interfaces, constraints, and formal spec | [SRS.md](./01-product-requirements/SRS.md) |
| Functional Requirements Catalog | Atomic, numbered functional requirements (`FR-*`) with full attributes | [FUNCTIONAL_REQUIREMENTS.md](./01-product-requirements/FUNCTIONAL_REQUIREMENTS.md) |
| Non-Functional Requirements | Measurable security, performance, reliability, offline, accessibility (`NFR-*`) | [NON_FUNCTIONAL_REQUIREMENTS.md](./01-product-requirements/NON_FUNCTIONAL_REQUIREMENTS.md) |
| Acceptance Criteria | Verifiable Given/When/Then criteria mapped to `PR-*`, `FR-*`, `NFR-*` | [ACCEPTANCE_CRITERIA.md](./01-product-requirements/ACCEPTANCE_CRITERIA.md) |

### 02 — Product Design & Information Architecture
| Document | Purpose | Link |
|---|---|---|
| Information Architecture | 5-tab taxonomy, More hub hierarchy, data/entity domain grouping | [INFORMATION_ARCHITECTURE.md](./02-product-design/INFORMATION_ARCHITECTURE.md) |
| Navigation Specification | Stack/tab/modal/sheet routing specification & deep-link contracts | [NAVIGATION_SPECIFICATION.md](./02-product-design/NAVIGATION_SPECIFICATION.md) |
| Screen Inventory | Complete register of screens (`SCR-001`..`SCR-045`) with dependencies | [SCREEN_INVENTORY.md](./02-product-design/SCREEN_INVENTORY.md) |
| User Flows | End-to-end operational flows including full transaction lifecycles | [USER_FLOWS.md](./02-product-design/USER_FLOWS.md) |
| Design System Requirements | Visual direction, brand tokens, typography, theme parity, accessibility | [DESIGN_SYSTEM_REQUIREMENTS.md](./02-product-design/DESIGN_SYSTEM_REQUIREMENTS.md) |
| Reference Image Catalog | Detailed UI/UX analysis of all 20 unique mockups + 4 duplicates | [REFERENCE_IMAGE_CATALOG.md](./02-product-design/REFERENCE_IMAGE_CATALOG.md) |

### 04 — Technical Architecture & Business Rules
| Document | Purpose | Link |
|---|---|---|
| Technical Architecture | Tech stack, offline-first runtime, encryption, Drive backup integration | [TECHNICAL_ARCHITECTURE.md](./04-technical-architecture/TECHNICAL_ARCHITECTURE.md) |
| Application Architecture | Layered modular architecture, DI container, state & navigation boundary | [APPLICATION_ARCHITECTURE.md](./04-technical-architecture/APPLICATION_ARCHITECTURE.md) |
| Database Design | SQLite/SQLCipher schema, DDL specs, constraints, indexes, Mermaid ERD | [DATABASE_DESIGN.md](./04-technical-architecture/DATABASE_DESIGN.md) |
| Data Model | Domain entities, minor-unit money semantics, invariants, state machines | [DATA_MODEL.md](./04-technical-architecture/DATA_MODEL.md) |
| Financial Business Rules | 18 deterministic financial rules (`BR-FIN-001`..`018`) with worked math | [FINANCIAL_BUSINESS_RULES.md](./04-technical-architecture/FINANCIAL_BUSINESS_RULES.md) |
| Security Architecture | SQLCipher, KeyStore/SecureStore, PIN/PBKDF2, Biometrics, FLAG_SECURE | [SECURITY_ARCHITECTURE.md](./04-technical-architecture/SECURITY_ARCHITECTURE.md) |
| Backup & Restore Architecture | Encrypted `.fzbak` streaming archive, Google Drive AppData, crash recovery | [BACKUP_RESTORE_ARCHITECTURE.md](./04-technical-architecture/BACKUP_RESTORE_ARCHITECTURE.md) |
| Error Handling | Typed error taxonomy, redaction, transaction rollback, UI recovery | [ERROR_HANDLING.md](./04-technical-architecture/ERROR_HANDLING.md) |
| Foundation Analysis (RUVILO) | Evidence-based audit of `D:\learning\RUVILO` (**ANALYZED**) | [foundation-analysis.md](./04-technical-architecture/foundation-analysis.md) |

### 05 — Feature Catalog
| Document | Purpose | Link |
|---|---|---|
| Feature Catalog | Complete 21-module feature register (`FEAT-*`) with full lifecycle specs | [FEATURE_CATALOG.md](./05-feature-catalog/FEATURE_CATALOG.md) |
| Feature Dependencies | Dependency DAG, module coupling, build-order prerequisites | [FEATURE_DEPENDENCIES.md](./05-feature-catalog/FEATURE_DEPENDENCIES.md) |
| Feature Priority | MoSCoW & phased wave prioritization for implementation | [FEATURE_PRIORITY.md](./05-feature-catalog/FEATURE_PRIORITY.md) |

### 06 — Project Governance
| Document | Purpose | Link |
|---|---|---|
| Requirements Traceability | End-to-end matrix (`Source -> PR -> FR -> FEAT -> BR -> TC`) | [REQUIREMENTS_TRACEABILITY.md](./06-project-governance/REQUIREMENTS_TRACEABILITY.md) |
| Open Decisions | Conflicts, unresolved technical/product decisions (`OD-001`..`OD-015`) | [OPEN_DECISIONS.md](./06-project-governance/OPEN_DECISIONS.md) |
| Documentation Audit | Step 01 completeness, consistency, and source-gap validation report | [DOCUMENTATION_AUDIT.md](./06-project-governance/DOCUMENTATION_AUDIT.md) |

### 07 — Testing & Quality
| Document | Purpose | Link |
|---|---|---|
| Testing Strategy | Test pyramid, offline/device/encryption/backup test methodology | [TESTING_STRATEGY.md](./07-testing-and-quality/TESTING_STRATEGY.md) |
| Test Cases | Functional, navigation, security, backup/restore test suite (`TC-*`) | [TEST_CASES.md](./07-testing-and-quality/TEST_CASES.md) |
| Financial Validation Tests | Ledger math, integer paise, transfers, CC & debt precision tests | [FINANCIAL_VALIDATION_TESTS.md](./07-testing-and-quality/FINANCIAL_VALIDATION_TESTS.md) |
| Quality Gates | Pre-implementation, PR, and release quality criteria | [QUALITY_GATES.md](./07-testing-and-quality/QUALITY_GATES.md) |
