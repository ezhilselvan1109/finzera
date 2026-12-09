# UI/UX Master Specification — Finzera

> **Document ID:** `DOC-DES-012`  
> **Step:** Step 02 — UI/UX Design & Screen Specification  
> **Platform Target:** Android Only v1 (`OD-005`)  
> **Navigation Baseline:** `Home | Transactions | Calendar | Analysis | More` (`OD-002`)  
> **Brand & Accent:** Official Finzera Black Pin-`F` Emblem + Wordmark (`OD-004`); Violet/Purple Primary Accent in Light & Dark (`OD-003`)  
> **Last Updated:** 2026-12-09  

---

## 1. Core UI/UX Design Principles

1. **Zero-Friction Capture, Strict Accounting Behind the Scenes:** Adding an Expense, Income, or Transfer takes `<= 4` taps from launch, while enforcing `BR-FIN-001..019` automatically without forcing users to learn accounting jargon.
2. **Privacy First at Every Pixel:** No cloud registration, no email/password login, no `Log Out`, no live `Data Sync` (`OD-010`). Google Drive is strictly an encrypted Backup & Restore destination inside `Data Management -> Backup & Restore`. One-tap balance masking (`Hide Balances`), App PIN + Android Biometrics, and `FLAG_SECURE` screen protection protect on-device privacy.
3. **Scannable Financial Typography:** Every currency value uses `tabular-nums`, semantic color + non-color sign/icon pairing (`+` green Income, `-` red Expense, `⇄` blue Transfer), and clear visual separation between native currency and converted reporting currency (`OD-011`).
4. **No Silent Mixed-Currency Arithmetic (`BR-FIN-019`):** When accounts or transactions span multiple currencies, Finzera never sums raw values across currencies. Every consolidated KPI displays the selected reporting currency, exposes an inspectable conversion/rate state, and degrades gracefully to per-currency subtotals + an unavailable-rate warning when an FX rate is missing (`OD-016` governs Step 03 rate implementation).
5. **Android-Native Ergonomics (`OD-005`):** Edge-to-edge safe areas, `>= 48dp` touch targets, predictable hardware Back precedence, Material Date/Time pickers, Android `BiometricPrompt`, Android `Share` sheet, and keyboard-avoiding bottom sheets.

---

## 2. Navigation & Screen Interaction Standards

- **5-Tab Bottom Navigation (`BottomTabBar`):** Fixed height `64dp + insets.bottom`, equal-width 5 tabs (`Home`, `Transactions`, `Calendar`, `Analysis`, `More`), active tab pill fill (`primarySoft`) + bold primary tint (`#6D28D9` Light / `#8B5CF6` Dark).
- **Root Stack Screens:** Push over `WorkspaceShell` (`slide_from_right` standard, `slide_from_bottom` optional for Add Transaction) hiding the bottom tab bar so forms and detailed reports get full vertical canvas.
- **Headers:**
  - *Tab Root Headers:* Title (`headingXl`), concise 1-line subtitle (`captionSm`), right-aligned action icon buttons (`48dp` targets, e.g., Search/Filter/Notification Bell).
  - *Stack Screen Headers:* Left `<` Back button (`48dp`), centered or left-aligned title, optional right overflow/export/filter icon.
- **No Decorative Controls:** Every icon, pill, card chevron, or FAB documented in `SCREEN_SPECIFICATIONS.md` has an explicit, deterministic tap behavior.

---

## 3. Multi-Currency UI/UX Contract (`OD-011`, `OD-012`, `OD-016`)

| Surface | Multi-Currency Display & Interaction Standard | Pending `OD-016` Boundary |
|---|---|---|
| **Account Creation / Edit (`SCR-017`)** | `Account Currency` selector (`CurrencyPickerSheet`) defaults to user's primary currency; locked read-only once transactions exist on that account. | None (account currency immutable after tx exist). |
| **Home Net Cash/Card Balance (`SCR-007`)** | Shows `Σ(converted Bank) + Σ(converted Wallet) − Σ(converted Credit Card Outstanding)` in reporting currency (`OD-012`), plus subtitle breakdown (`Liquid` vs `Card Due`) and FX info chip (`Tap for rate details`). If any account lacks an FX rate, displays warning pill + per-currency subtotals instead of a partial silent sum. | Rate source/valuation policy resolved in Step 03 (`OD-016`). |
| **Add / Edit Transaction (`SCR-010`)** | Shows account's native currency by default; allows optional **Transaction Currency** override (`FR-CUR-001`) displaying original amount + converted account/reporting preview + rate detail/override row (`Unavailable Rate` inline state if missing). | Cross-currency posting & manual rate rules finalized in `OD-016`. |
| **Cross-Currency Transfer (`SCR-010`)** | When `From Account` currency != `To Account` currency, dynamically reveals a **Cross-Currency Conversion Preview** block showing `Source Debit`, `Destination Credit`, `Applied Rate`, `Rate Timestamp/Source`, and `Rate Unavailable` error state blocking save if unsettled. | Fee & exact settlement rounding policy governed by `OD-016`. |
| **Transaction Row & Details (`SCR-008`, `SCR-011`)** | Always leads with **Original Currency & Amount** (`-€20.00`) and optionally renders muted reporting equivalent (`≈ ₹1,820.00`) below. Details (`SCR-011`) shows applied FX rate, timestamp, and source/manual badge (`Historical snapshot preserved`). | Historical valuation vs spot rule finalized in `OD-016`. |
| **Analysis, Budgets & Net Worth (`SCR-030..032`, `SCR-018`)** | Consolidates in `Reporting Currency` selected in Settings (`SCR-041`); surfaces `FX Snapshot` indicator and per-currency fallback breakdown whenever any included record lacks a valid conversion rate. | Reporting-date valuation rule finalized in `OD-016`. |

---

## 4. Financial Representation Rules Summary

| Metric / Entry | Display Sign & Color | Accounting Rule Reference |
|---|---|---|
| Expense | `-` prefix · Red (`expense`) | `BR-FIN-002`, `BR-FIN-014` |
| Income | `+` prefix · Green (`income`) | `FR-TRN-002` |
| Transfer / CC Bill Pay | `⇄` prefix · Blue (`transfer`) | `BR-FIN-001`, `BR-FIN-003` (excluded from Income/Expense/Budgets) |
| Partial Refund | `+` (or `↩`) · Green/Teal (`Refund`) | `BR-FIN-013` (nets out Expense & Budget spend; not Gross Income) |
| Bank / Wallet Balance | Positive or negative signed native currency | `BR-FIN-012` |
| Credit Card Balance | Labeled `Outstanding <amount>` (Red) + `Available <amount>` | `BR-FIN-002`, `BR-FIN-003` |
| Lending | `Lent · Receivable` (Green/Neutral) | `BR-FIN-004`, `BR-FIN-006` |
| Borrowing | `Borrowed · Liability` (Red/Amber) | `BR-FIN-005`, `BR-FIN-007` |
| Balance Adjustment | `Adj +/-` badge (Neutral) | `BR-FIN-012` (excluded from regular Income/Expense) |

---

## 5. Step 02 Document Suite Index

- Crosswalk (`123` UI entries -> `45` routes): [SOURCE_UI_CROSSWALK.md](./SOURCE_UI_CROSSWALK.md)
- Detailed Route Specs (`SCR-001..045`): [SCREEN_SPECIFICATIONS.md](./SCREEN_SPECIFICATIONS.md)
- Screen-to-Component Matrix: [SCREEN_COMPONENT_MAPPING.md](./SCREEN_COMPONENT_MAPPING.md)
- Component Catalog: [UI_COMPONENT_CATALOG.md](./UI_COMPONENT_CATALOG.md)
- Design Tokens & Themes: [DESIGN_TOKENS.md](./DESIGN_TOKENS.md), [THEME_SPECIFICATION.md](./THEME_SPECIFICATION.md)
- Navigation Flows: [NAVIGATION_INTERACTION_FLOWS.md](./NAVIGATION_INTERACTION_FLOWS.md)
- Forms & Validation: [FORM_AND_VALIDATION_SPECIFICATION.md](./FORM_AND_VALIDATION_SPECIFICATION.md)
- Global UI States: [UI_STATE_SPECIFICATION.md](./UI_STATE_SPECIFICATION.md)
- Android Accessibility & Responsive Rules: [ACCESSIBILITY_AND_RESPONSIVE_SPECIFICATION.md](./ACCESSIBILITY_AND_RESPONSIVE_SPECIFICATION.md)

---

## 6. Step 02 Priority Visual Design Deliverables

Illustrative Light & Dark Android visual plates generated to reflect approved Step 02 specs (`SCREEN_SPECIFICATIONS.md` remains authoritative for exact text copy and calendar day grids):
- **Home Dashboard, More Hub & Settings:** [finzera-home-more-settings.jpg](./visuals/finzera-home-more-settings.jpg)
- **Transactions List & Add Expense / Income / Transfer Forms:** [finzera-transactions-forms.jpg](./visuals/finzera-transactions-forms.jpg)
- **Accounts & Cards (Multi-Currency) & Budgets:** [finzera-accounts-budgets.jpg](./visuals/finzera-accounts-budgets.jpg)
- **Analysis Dashboard & Calendar View:** [finzera-analysis-calendar.jpg](./visuals/finzera-analysis-calendar.jpg)
