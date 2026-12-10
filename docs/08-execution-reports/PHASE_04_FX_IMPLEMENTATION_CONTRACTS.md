# Finzera — `PHASE-04` Pre-Coding FX Implementation Contracts (`OD-016` Gate)

> **Document ID:** `DOC-CON-004`  
> **Created Date:** 2026-12-10  
> **Governing Decision:** `OD-016` — Option B (*Hybrid Local FX Store with Manual Entry/Override + Optional User-Triggered Refresh*)  
> **Related Audit:** [PHASE_04_PRE_IMPLEMENTATION_AUDIT.md](./PHASE_04_PRE_IMPLEMENTATION_AUDIT.md)  
> **Approval Gate Status:** **`CLOSED — OWNER APPROVED (2026-12-10)`** — Owner explicitly ratified **Contract 1 (`1A + 1B`)**, **Contract 2 (`2A`)**, **Contract 3 (`3A + Rule 3H-ExactDate`)**, and **Contract 4 (`4A`)**. Authorized for sequential execution of `TSK-0505-01`, `TSK-0505-02`, and `TSK-0505-03`.

---

## Executive Purpose

While owner approval of `OD-016` (Option B on `2026-12-09`) established the core multi-currency architecture—local hybrid FX cache, manual rate overrides, optional user-triggered refresh, strict separation between immutable transaction-date snapshots and current account-balance valuations, exact dual-amount cross-currency transfers, `BigInt` half-up rounding across `0/2/3`-decimal currencies, and zero fabricated `1:1` fallbacks—four implementation-time contracts were intentionally deferred for pre-`PHASE-04` ratification:

1. **Contract 1:** FX Provider and Endpoint Selection
2. **Contract 2:** Current-Balance Refresh and Cache Policy
3. **Contract 3:** Manual Rate vs Cached Provider Rate Precedence
4. **Contract 4:** Missing-Rate and Unavailable-Rate UX Precedence

No existing financial invariant (`BR-FIN-001`–`BR-FIN-019`) or approved owner decision (`OD-001`–`OD-016`) is reopened here.

---

## 1. Contract 1 — FX Provider and Endpoint Selection

### 1.1 Mandatory Non-Negotiable Provider Constraints
- Zero mandatory backend server or Finzera-hosted proxy.
- Normal ledger creation, edits, searches, Home rendering, and offline operation never depend on provider reachability (`PR-001`, `NFR-OFF-001`).
- HTTPS-only transport (`https://...`); plaintext HTTP blocked.
- Strict outbound zero-PII boundary: **never** transmit account IDs, account balances, transaction amounts, notes, contacts, or device identifiers—send **only** normalized ISO-4217 currency code(s) and optional `YYYY-MM-DD` date strings.
- Response treated as untrusted input: strictly validate JSON shape, ISO-4217 3-letter codes, strictly positive rates (`> 0`), max 12 fractional decimal digits parseable into exact `RationalRate` (`parseExchangeRateString`), and valid ISO dates/timestamps before touching SQLite.

### 1.2 Verified Provider Comparison (`4` Realistic Public Candidates)

> **Evidence Note:** Below separates **\[VERIFIED FACT\]** retrieved from current provider documentation (`2026-12-10`) from **\[ENGINEERING ESTIMATE / ASSESSMENT\]** regarding runtime behavior and deprecation exposure.

| Criterion | Option 1A: Frankfurter **v2** (`api.frankfurter.dev/v2`) | Option 1B: `@fawazahmed0/currency-api` (jsDelivr + Cloudflare Pages Fallback) | Option 1C: ExchangeRate-API Open Access (`open.er-api.com/v6`) | Option 1D: Frankfurter **v1** / Direct ECB (`api.frankfurter.dev/v1` / `eurofxref-daily.xml`) |
|---|---|---|---|---|
| **Public API Availability** | **\[VERIFIED FACT\]** Free public HTTPS REST API (`api.frankfurter.dev/v2`) & self-hostable Docker image | **\[VERIFIED FACT\]** Free static JSON files over jsDelivr CDN (`cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@...`) + fallback mirror (`*.currency-api.pages.dev`) | **\[VERIFIED FACT\]** Free public keyless endpoint (`open.er-api.com/v6/latest/{BASE}`) | **\[VERIFIED FACT\]** Free ECB XML feed & Frankfurter v1 wrapper |
| **API Key Required?** | **\[VERIFIED FACT\]** No API key or registration | **\[VERIFIED FACT\]** No API key or registration | **\[VERIFIED FACT\]** No for Open Access; key required for Standard (`1,500 req/mo`) / Pro plans | **\[VERIFIED FACT\]** No API key |
| **Free-Tier Limits** | **\[VERIFIED FACT\]** No hard daily/monthly quota; standard fair-use abuse protection applies | **\[VERIFIED FACT\]** Published with no explicit request quota (CDN-cached static files) | **\[VERIFIED FACT\]** Rate-limited per IP; burst traffic returns `HTTP 429` with `20`-minute cooldown | **\[VERIFIED FACT\]** Fair-use (v1) / ECB public HTTP download policy |
| **Commercial-Use Terms** | **\[VERIFIED FACT\]** Software is MIT-licensed; data is aggregated from central banks/institutions (individual central bank data policies vary; provided "as is") | **\[VERIFIED FACT\]** Released under `CC0-1.0` (Public Domain) — copy/modify/commercial use permitted | **\[VERIFIED FACT\]** Commercial & personal currency-conversion use allowed; programmatic redistribution / API reselling prohibited | **\[VERIFIED FACT\]** ECB data free to use "as is" for informational use; no warranty |
| **Rate Update Frequency** | **\[VERIFIED FACT\]** Daily working-day reference updates | **\[VERIFIED FACT\]** Daily via GitHub Actions snapshot commits | **\[VERIFIED FACT\]** Once every `24` hours (`time_next_update_unix` returned in payload) | **\[VERIFIED FACT\]** Working days ~16:00 CET |
| **Historical Date Availability** | **\[VERIFIED FACT\]** Supported (`date` param / historical query back to 1948) | **\[VERIFIED FACT\]** Supported via `@{YYYY-MM-DD}` path segment | **\[VERIFIED FACT\]** Keyless Open Access supports `/latest/{base}` only; historical requires paid plan | **\[VERIFIED FACT\]** Historical back to Jan 4, 1999 |
| **Supported Currencies** | **\[VERIFIED FACT\]** `200+` currencies from `110+` central banks — **covers all `20` Finzera currencies incl. `AED`, `BHD`, `KWD`, `OMR`, `SAR`, `QAR`, `INR`, `USD`, `EUR`, `JPY`** | **\[VERIFIED FACT\]** `200+` fiat/crypto/metal codes — **covers all `20` Finzera currencies incl. `AED`, `BHD`, `KWD`, `OMR`, `SAR`, `QAR`, `INR`, `USD`, `EUR`, `JPY`** | **\[VERIFIED FACT\]** `~160+` ISO currencies (major & Gulf currencies supported) | **\[VERIFIED FACT\]** ECB reference subset (~30 currencies) — **MISSING `AED`, `BHD`, `KWD`, `OMR`, `SAR`, `QAR`** |
| **Base-Currency Support** | **\[VERIFIED FACT\]** Any supported `base` (`?base=INR&quotes=...`) | **\[VERIFIED FACT\]** Per-base JSON (`currencies/inr.min.json`) | **\[VERIFIED FACT\]** Base path param (`/v6/latest/INR`) | **\[VERIFIED FACT\]** EUR default (v1 allows `?base=...`, ECB XML is EUR-only) |
| **HTTPS Support** | **\[VERIFIED FACT\]** Yes | **\[VERIFIED FACT\]** Yes | **\[VERIFIED FACT\]** Yes | **\[VERIFIED FACT\]** Yes |
| **Attribution Requirements** | **\[VERIFIED FACT\]** MIT code + respect underlying central-bank citation norms (`"Central bank reference feeds via Frankfurter"`) | **\[VERIFIED FACT\]** None (`CC0-1.0` Public Domain) | **\[VERIFIED FACT\]** **Mandatory visible UI link** `<a href="https://www.exchangerate-api.com">Rates By Exchange Rate API</a>` wherever rates are shown | **\[VERIFIED FACT\]** ECB source acknowledgment recommended |
| **Privacy Implications** | **\[ASSESSMENT\]** Client IP hits public `api.frankfurter.dev`; pair-only request leaks zero financial data | **\[ASSESSMENT\]** Client IP hits jsDelivr / Cloudflare CDN; fetching `currencies/{base}.min.json` doesn't even disclose quote currency pairs | **\[ASSESSMENT\]** Client IP hits AYR Tech servers; fetching `/latest/{base}` reveals only base currency | **\[ASSESSMENT\]** Zero Finzera data sent, only base/quote query |
| **Maintenance & Deprecation Risk** | **\[ASSESSMENT\]** Low–Moderate: active open-source project (`v2` current generation), Docker self-host escape hatch if hosted domain throttles | **\[ASSESSMENT\]** Low–Moderate: backed by two independent CDNs (`jsDelivr` + Cloudflare `pages.dev`), though publisher is single-maintainer repo | **\[ASSESSMENT\]** Low: commercial SaaS operator (`AYR Tech`), though mandatory visible backlink & IP `429` limits clutter clean Finzera mobile UI | **\[ASSESSMENT\]** Low risk of disappearance, **unacceptable currency gap** (`no BHD/KWD/AED/OMR`) |

### 1.3 Contract 1 Alternatives & Recommendation
- **Alternative 1A (Primary Frankfurter v2 + Optional Manual Entry):** Clean central-bank-sourced REST API covering all `20` Finzera currencies (`0/2/3` decimals), arbitrary `base` query, optional `date` history support, and MIT open codebase.
- **Alternative 1B (Fawaz Ahmed CDN JSON with `pages.dev` Mirror):** Zero API key, `CC0-1.0` Public Domain license with zero mandatory commercial attribution clutter, dual global CDNs (`jsDelivr` -> `pages.dev`), covers `200+` currencies + `YYYY-MM-DD` date snapshots without revealing quote currencies in URLs (`.../currencies/{base}.min.json` pulls the whole base map!).
- **Alternative 1C (`open.er-api.com`):** Rejected as recommended choice due to mandatory visible attribution link requirement on financial views (`Rates By Exchange Rate API`) and lack of keyless historical date endpoints.
- **Alternative 1D (Frankfurter v1 / Direct ECB):** Disqualified as sole provider because it omits `AED`, `BHD`, `KWD`, `OMR`, `SAR`, `QAR` (`6` of `20` Finzera currencies, breaking required 3-decimal tests).
- **Recommended Choice (Pending Approval):** **Hybrid Dual-Provider Adapter (`1A + 1B`): `Frankfurter v2` (`https://api.frankfurter.dev/v2/rates?base={BASE}&quotes={QUOTES}`) as Primary with deterministic Failover to `@fawazahmed0/currency-api` (`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/{base}.min.json` -> `pages.dev`)** behind a single `FxRateProviderPort` interface — OR strictly **`1B` (`@fawazahmed0/currency-api` + mirror) alone** if the owner prefers `CC0-1.0` public-domain data with zero central-bank-specific license ambiguity and stronger privacy (only the single base currency `{base}.min.json` is in the URL).
- **Approval Status:** **NOT SELECTED — PENDING OWNER APPROVAL** (choose **`1A` Frankfurter v2**, **`1B` Fawaz Ahmed CDN (`CC0-1.0`)**, **`1A+1B` Primary+Failover**, or **`Manual-Only / Disable Online Fetch`**).

---

## 2. Contract 2 — Current-Balance Refresh and Cache Policy

### 2.1 Evaluated Cache Validity & Refresh Alternatives

Because approved `OD-016` requires **zero network calls during Home/Ledger/DB reads** and mandates **"Never silently use an expired rate as though it were current"**, Finzera separates `FRESH`, `STALE`, and `EXPIRED` states cleanly:

| Policy Option | Triggered Refresh Behavior | Local Cache Freshness Window | Behavior After Window Elapses (Expiry Policy) | Weekend / Bank Holiday Resilience | Manual Rate Lifetime |
|---|---|---|---|---|---|
| **Option 2A — Daily Soft-Stale (`24h` Fresh, `24h–7d` Warned Stale Usage, `> 7d` Expired/Unavailable)** *(Recommended Balance)* | Only when user taps `"Refresh FX Rates"` in `SCR-041` Settings, FX Rate Sheet, or Home `FxConversionBanner` | `0–24 hours` since `fx_rates.effective_date` / `retrieved_at_utc` -> **`FRESH`** | Between `24h` and `7 days`: still computes **non-silent** conversion ONLY while visibly stamping amber **`STALE (Nd ago)`** indicator (`BR-FIN-019` honest UI; never styled as current). Above `7 days`: **`EXPIRED` -> falls back to `Unavailable` per-currency subtotals** | Smoothly bridges 2–3 day central-bank weekends/holidays without dropping user's Home balance offline | **`MANUAL`** rates **never auto-expire** (`FRESH/PINNED` until overridden or cleared by user) |
| **Option 2B — Strict 24h Expiry (`24h` Fresh -> Immediately `EXPIRED / Unavailable`)** | Same manual trigger only | `0–24 hours` -> **`FRESH`** | Immediately at `> 24h`: treats cached provider rate as expired -> consolidated Home total switches to **`Unavailable` + per-currency subtotals** until user taps Refresh online or enters Manual rate | Breaks Home consolidated total every Sunday/Monday morning or after 25 hours offline (`NFR-OFF-001` friction) | **`MANUAL`** rates remain valid indefinitely |
| **Option 2C — Indefinite Cache (`24h` Fresh, Always Convertible With Age Label)** | Same manual trigger only | `0–24 hours` -> **`FRESH`** | Even after months offline, keeps converting with an amber `"Updated Nd ago"` label without hard expiry cutoff | High offline continuity, **risks violating owner guardrail against old rates masking sharp FX swings** | **`MANUAL`** rates remain valid indefinitely |

### 2.2 Mandatory Refresh Operational Rules (Common Across 2A–2C)
1. **Manual Refresh Only:** Exposed on `SCR-041` Settings (`FX & Multi-Currency` section), `FxRateDetailSheet`, and Home/Accounts `FxConversionBanner` `"Refresh"` CTA. Zero automatic foreground, background (`WorkManager`), or focus-triggered network requests in `PHASE-04`.
2. **Minimum Cooldown / Debounce:** `30-second` client-side debounce between consecutive taps (`"Up to date — refreshed seconds ago"`) to respect keyless public API fair-use & prevent double-tap storms.
3. **Offline & Failed Refresh Behavior:** Checks `expo-network` / request `AbortSignal.timeout(8000)` cleanly:
   - Existing `fx_rates` cached & manual rows remain **100% untouched** (zero deletion on failure).
   - Stores `last_fx_refresh_attempt_utc`, `last_fx_refresh_status` (`SUCCESS | FAILED | OFFLINE`), and `last_fx_refresh_error` in `app_settings`.
   - Surfaces concise inline `StateBanner` error (`"Unable to refresh FX rates offline. Using saved rates."`) — never blocks navigation or ledger operations.
4. **Effective Date vs Retrieval Timestamp:** Every cached row persists **both** `effective_date` (`YYYY-MM-DD` returned by provider or user) and `retrieved_at_utc` (`YYYY-MM-DDTHH:mm:ss.sssZ` device receipt time), plus `rate_source` (`'MANUAL' | 'CACHED_PROVIDER'`) and `provider_id`.
5. **Recommended Choice:** **Option 2A** (`24h` Fresh · `24h–7d` Warned Stale with explicit amber age pill · `> 7d` Hard Expired to `Unavailable`), preserving offline continuity across weekends/short trips while honoring *"never silently use an expired rate as though it were current."*
- **Approval Status:** **PENDING OWNER APPROVAL** (`Option 2A`, `Option 2B`, or `Option 2C`).

---

## 3. Contract 3 — Manual Rate vs Cached Provider Rate Precedence

### 3.1 Immutable Baseline Guarantee
Once any transaction is written to `transactions`, its `applied_fx_numerator`, `applied_fx_scale`, `fx_effective_date`, `fx_retrieved_utc`, `fx_source`, `reporting_currency_at_post`, and `converted_reporting_minor` constitute an **immutable historical snapshot**:
- Provider refreshes **never** update or delete existing `transactions` snapshots (`OD-016`).
- Reports, edits (`BR-FIN-009`), and future refunds (`BR-FIN-013`) use the transaction's persisted snapshot rather than querying `fx_rates` for today's rate.

### 3.2 Lookup Precedence Alternatives (For Current Account Valuation & New Tx Lookup)

Suppose a conversion is needed for `(sourceCurrency = S, targetCurrency = T)` on `lookupMode = 'CURRENT_VALUATION' | 'TX_DATE'`:

1. **Identity Rule (Always Precedence #0):** If `S === T`, rate is exact `1 / 1` (`numerator = 1n, denominator = 1n`, source `'IDENTITY'`), zero lookup required.
2. **Override Protection (Mandatory):** Optional online refresh ONLY writes `source = 'CACHED_PROVIDER'` rows and **never modifies or removes any `source = 'MANUAL'` row**.
3. **Precedence Model Alternatives:**

| Dimension | Option 3A: Manual-First + Direct & Exact Inverse (`1/R`) Precedence *(Recommended)* | Option 3B: Newest Timestamp Wins Regardless of Source | Option 3C: Strict Forward-Direction Only (No Inverse `1/R` or Triangulation) |
|---|---|---|---|
| **Source Priority** | On matching scope (`date` for `TX_DATE`; latest valid row for `CURRENT_VALUATION`): **`MANUAL` ALWAYS beats `CACHED_PROVIDER`** unless the user explicitly deletes/clears the manual override | Whichever row has newest `retrieved_at_utc` / `updated_at_utc` wins | `MANUAL` beats `CACHED_PROVIDER` |
| **Direction Resolution** | **Step 1:** Direct `MANUAL` `(S -> T)` <br>**Step 2:** Inverse `MANUAL` `(T -> S)` via exact swapped `BigInt` ratio `{ num: storedDen, den: storedNum }` <br>**Step 3:** Direct `CACHED_PROVIDER` `(S -> T)` (non-expired) <br>**Step 4:** Inverse `CACHED_PROVIDER` `(T -> S)` (non-expired) | Same or direct only | Forward `(S -> T)` match ONLY — reverse requires entering a separate row |
| **Cross-Currency Triangulation (`S -> USD -> T`)?** | **NO** hidden multi-hop triangulation in domain math (each pair rate is direct/inverse so users never see unexplained spread variance) | Optional | NO |
| **Deterministic Conflict Resolution** | For `(base, quote, effective_date, rate_source)` unique key in `fx_rates`, highest `effective_date` DESC then `updated_at_utc` DESC within tier | Timestamp tie-breaker only | Exact `(S, T)` only |
| **Pros** | Manual rate stays locked even after online rate refresh; exact BigInt inversion (`T -> S` -> swap numerator/denominator with zero float loss) cuts missing-rate UX friction by 50% | Zero stale manual risk, **but dangerously overwrites user's pinned bank rate on next refresh** | Simplest SQL query, **but forces user to enter both `USD->INR` and `INR->USD` manually** |

### 3.3 Exact `TX_DATE` Historical Rate Lookup Order (When Reporting Currency Switches Later)
If a `v1` transaction or foreign transaction in `INR` is viewed while `reportingCurrencyCode` is switched later to `EUR`:
1. If transaction's own persisted `reporting_currency_at_post === targetCurrency`, return transaction's immutable snapshot (`converted_reporting_minor`, zero `fx_rates` lookup).
2. Otherwise check `fx_rates` for `(tx.currencyCode -> targetCurrency)` at `effective_date <= tx.txDate`? **Design choice for Owner under Contract 3:** For past-date lookup when `reportingCurrencyCode` changes:
   - **Rule 3H-ExactDate *(Recommended)*:** Match `(tx.currencyCode <-> targetCurrency)` specifically where `effective_date = tx.txDate` (with `MANUAL` before `CACHED_PROVIDER`), OR if missing -> mark historical equivalent **`Unavailable` for `tx.txDate`** (offering user a `"Set Historical Rate for DD/MM/YYYY"` button; **never** silently applying today's spot rate to past transactions!).
- **Recommended Choice:** **Option 3A + Rule 3H-ExactDate** (Manual > Provider; Direct then exact `BigInt` swapped Inverse `(T -> S)`; no silent triangulation; historical re-reporting requires same-date snapshot match or manual entry, never today's rate).
- **Approval Status:** **PENDING OWNER APPROVAL** (`Option 3A`, `Option 3B`, or `Option 3C`; and `Rule 3H-ExactDate`).

---

## 4. Contract 4 — Missing-Rate and Unavailable-Rate UX Precedence

### 4.1 Screen-by-Screen UX Precedence Rules

| Screen / Flow | Situation | Primary Display Precedence | Required Fallback / Action Shown | Prohibited Behavior |
|---|---|---|---|---|
| **Home (`SCR-007`)** | All active accounts valid in `reportingCurrencyCode` | 1. Consolidated `OD-012` Hero (`Bank + Wallet - Card Due`) in `reportingCurrencyCode` + `Liquid Assets` & `Card Outstanding` pills <br>2. Compact `FxConversionBanner` showing active valuation rate(s), freshness (`Live/Cached/Stale/Manual`), `"Tap for details"` -> `FxRateDetailSheet` | Period Cashflow KPI triplet also converts historical foreign transactions using each tx's historical snapshot; any foreign tx lacking historical rate triggers amber cashflow note + per-currency breakdown | **Never** fetch FX on Home render; **never** mutate stored balances |
| **Home (`SCR-007`)** | `>= 1` active foreign account lacks valid/non-expired current rate | **Precedence:** <br>1. Native `reportingCurrencyCode` Hero card explicitly tagged **`"Partial — Consolidated Total Unavailable"`** (or reporting-currency-only subtotal clearly labeled `INR Accounts Only` alongside explicit unavailable alert, **never** presented as global Net Cash/Card Balance!) <br>2. Per-currency subtotal rows (e.g., `USD: +$1,200.00`, `EUR: €450.00`) <br>3. Amber `FxConversionBanner`: `"Conversion rate unavailable for EUR -> INR"` + `"Enter Manual Rate"` / `"Refresh"` buttons | Must display **both** native subtotals for every currency AND the explicit unavailable state so the user never mistakes a single-currency total for all accounts | **Never** assume `1:1`; **never** omit foreign currency balances from view; **never** sum `INR + USD + EUR` |
| **Ledger (`SCR-008`) & Period Summary** | Mixed-currency transactions exist in filtered view | Every row ALWAYS shows its **original native amount & currency** prominently (`-$100.00`). If `tx.currencyCode !== reportingCurrencyCode` and historical snapshot/rate exists, shows muted secondary text `≈ ₹8,450.00` (with `Tx-Date Snapshot` cue) | Top period KPI strip converts transactions using immutable historical snapshots. If any matching foreign tx has missing historical rate for `reportingCurrencyCode`, KPI strip degrades cleanly to per-currency subtotals + `"Historical FX rate missing on X entries"` pill | **Never** convert historical rows with today's current valuation rate |
| **Tx Details (`SCR-011`)** | Cross-currency / foreign-currency entry or transfer | Shows Hero amount in original currency (`amount_minor` + `currency_code`). For transfers, shows both `Sent: $100.00` and `Received: ₹8,450.00` (+ optional fee). Below summary card renders immutable `FxConversionBanner` (`Applied Rate`, `Effective Date`, `Source: Manual / Cached`, `Reporting Eq at Post`) | If `reportingCurrencyCode` switched since post and exact-date rate for new reporting currency doesn't exist, keeps original + post-time snapshot visible + displays `"No historical rate for USD -> EUR on DD/MM/YYYY"` + action to enter rate without modifying original record | **Never** overwrite original snapshot when rates refresh later |
| **Accounts (`SCR-015`, `SCR-016`, `SCR-017`)** | Account currency differs from `reportingCurrencyCode` | Card & Detail Hero ALWAYS show **native account currency** (`$1,200.00 USD`) first (`OD-011`), with secondary converted current valuation (`≈ ₹1,01,400.00 INR`) and rate metadata pill below | Missing/expired current rate renders `"Converted value unavailable"` pill + `"Set Rate"` shortcut on `SCR-015`/`SCR-016` while keeping native account balance & card utilization 100% functional. `SCR-017` allows `CurrencyPickerSheet` on create and locks currency after tx exist | **Never** hide native account balance or block viewing/editing account metadata offline |
| **Transfer Form (`SCR-010`)** | `fromAccount.currencyCode !== toAccount.currencyCode` | Switches dynamically to dual-amount cross-currency settlement UI: <br>1. `From Amount` (`fromAccount.currency`) + optional `Applied Rate` / `To Amount` (`toAccount.currency`) (auto-filling `toAmount` ONLY if a valid rate exists and user hasn't manually edited `To Amount`, OR auto-computing implied exact rate when user enters both `From` & `To` amounts!) <br>2. Optional `Transfer Fee` (`fee_minor` in `fromAccount.currency`) <br>3. Live `FxConversionBanner` preview | If no cached/manual rate exists in `fx_rates`, displays amber notice `"No saved USD -> INR rate — enter exact Received Amount or Exchange Rate below"` and **blocks `Save` (`disabled` / inline Zod error) until user enters either a valid positive rate or exact `To Amount > 0`** | **Never** prefill `1.0` (`1:1`); **never** save single-amount mixed-currency transfer |

- **Recommended UX Choice (`Option 4A` — Strict Per-Currency Fallback + Inline Action):** Preserves native currency truth first on every screen, switches consolidated Hero/KPI headers to explicit per-currency breakdown + `"Conversion rate unavailable"` banner whenever any required currency lacks a valid rate under Contracts 2 & 3, and gives direct 1-tap `Enter Manual Rate` / `Refresh Rates` recovery without interrupting offline work.
- **Approval Status:** **PENDING OWNER APPROVAL** (`Option 4A`).

---

## 5. Summary of Alternatives Considered & Trade-Offs

| Contract | Recommended | Main Alternative | Why Rejected / Deferred |
|---|---|---|---|
| **1. Provider** | `1B` (`@fawazahmed0/currency-api` CDN) OR `1A+1B` (`Frankfurter v2` + `CDN` mirror) | `1C` (`open.er-api.com`) / `1D` (ECB direct) | `1D` lacks `AED/BHD/KWD/OMR` (`3-decimal` test failures); `1C` requires visible HTML attribution link and IP burst `HTTP 429`. |
| **2. Cache / Refresh** | `2A` (`24h` Fresh, `24h–7d` Warned Stale, `>7d` Expired -> Unavailable; `Manual` never expires) | `2B` (Hard `24h` expiry) / `2C` (Never expire) | `2B` breaks weekend/offline totals too aggressively; `2C` risks displaying months-old rates indefinitely. |
| **3. Precedence** | `3A` (`MANUAL` always overrides `CACHED_PROVIDER`; direct + swapped `1/R` BigInt inverse; no silent triangulation) | `3B` (Newest timestamp wins) / `3C` (Forward-only) | `3B` allows refresh to clobber user's bank rate; `3C` forces duplicate pair entry (`USD->INR` & `INR->USD`). |
| **4. Missing-Rate UX** | `4A` (Native amounts always visible + full per-currency subtotals & `"Unavailable"` banner on consolidated KPIs) | `4B` (Partial sum omitting missing currency) | `4B` misleads users into thinking consolidated Net Cash Balance represents all accounts. |

---

## 6. Technical, Financial, Security & Testing Consequences

- **Technical (`MIG-002`, `infra/fx/`):** Single `FxRateProviderPort` adapter in `src/infrastructure/fx/`; zero ORM/React Query needed; `fx_rates` indexed on `(base_currency, quote_currency, effective_date, rate_source)`; `HomeDashboardUseCase` and `TransactionQueryRepository` consume cached `fx_rates` strictly in memory with `<5ms` target.
- **Financial Integrity (`BR-FIN-011`, `013`, `019`):** Dual transfer legs store exact `amount_minor` (source account) and `to_amount_minor` (destination account) + `fee_minor`/`fee_currency_code` (`deducted from source`); BigInt conversion scales cleanly by `10^dstDecimals / 10^srcDecimals` using `convertMinorUnitsByRate`; historical tx edits/reversals/refunds read only immutable tx columns (`applied_fx_*`, `to_amount_minor`, `fee_minor`).
- **Security & Privacy:** Public FX requests carry **zero** financial values, account metadata, or tokens; Zod rejects negative/zero/NaN/`>12`-decimal/non-ISO-4217 payloads; `Logger` redaction untouched.
- **Testing Matrix Impact:** Enables deterministic mock-HTTP tests for provider timeouts/malformed payloads/failover, `BigInt` boundary & `0/2/3`-decimal tests (`TC-CUR-004`), `24h`/`7d` stale/expiry clock tests, manual > provider + reverse-pair precedence tests (`TC-CUR-003`), cross-currency transfer fee & rollback tests (`TC-CUR-002`), and Home/Ledger unavailable-rate UI state tests (`TC-CUR-001`, `TC-FIN-014`).

---

## 7. Explicit Owner Approval Decision Summary

**Execution Rule:** No `MIG-002` DDL, repository code, `FxConversionPolicy.ts`, or FX UI code will be written until you confirm your decisions below.

| Contract | Decision Required from Project Owner | Recommended Option | Owner Status |
|---|---|---|---|
| **Contract 1 — FX Provider** | Approve optional online provider (`1A`: Frankfurter v2, `1B`: Fawaz Ahmed `CC0-1.0` CDN + `pages.dev` mirror, `1A+1B`: Dual Primary+Fallback, or `Manual-Only`) | **`1B` (`@fawazahmed0/currency-api` CDN, `CC0-1.0`) or `1A+1B` (`Frankfurter v2` + CDN Failover)** | **`OWNER APPROVED — 1A + 1B (2026-12-10)`** |
| **Contract 2 — Cache & Refresh** | Approve refresh trigger (`Manual tap only`, 30s cooldown) & expiry policy (`2A`: `24h` fresh / `24h–7d` explicit Stale badge / `>7d` Unavailable; `2B`: Strict `24h` expiry; `2C`: Never expire) | **`2A` (`24h` Fresh · `<=7d` Warned Stale · `>7d` Unavailable; Manual pinned)** | **`OWNER APPROVED — 2A (2026-12-10)`** |
| **Contract 3 — Rate Precedence** | Approve precedence (`3A`: `MANUAL` > `CACHED_PROVIDER`, exact `BigInt` swapped reverse `1/R`, exact tx-date match on historical reporting switch, no silent triangulation) | **`3A` + `Rule 3H-ExactDate`** | **`OWNER APPROVED — 3A + Rule 3H-ExactDate (2026-12-10)`** |
| **Contract 4 — Missing-Rate UX** | Approve UX fallback priority (`4A`: Native currency truth + full per-currency subtotals + `"Unavailable"` consolidated state + `Save` block without valid cross-currency rate/amount) | **`4A`** | **`OWNER APPROVED — 4A (2026-12-10)`** |
