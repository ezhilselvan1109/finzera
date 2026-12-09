# Accessibility & Responsive Specification (Android v1) — Finzera

> **Document ID:** `DOC-DES-017`  
> **Step:** Step 02 — Responsive & Accessibility Specification  
> **Platform Target:** Android Only v1 (`OD-005` — zero iOS-specific specs)  
> **Last Updated:** 2026-12-09  

---

## 1. Android Device & Screen Size Adaptation

### 1.1 Screen Size Breakpoints (Portrait Primary)
| Class | Width Range (`dp`) | Representative Android Devices | Layout Adaptation Rules |
|---|---|---|---|
| **Small** | `< 360dp` (e.g., `320dp`) | Compact budget phones | Horizontal padding `12dp`; KPI triplet font scales cleanly down (`16–18sp`) or wraps gracefully without truncation; Filter/Action tiles switch from 3-across to scrollable/wrapped rows if needed; single-line tab labels use `10–11sp` with `ellipsizeMode` guard. |
| **Standard** | `360dp – 430dp` | Pixel / Samsung Galaxy S/A series | Standard `16dp` horizontal margins, 3-column KPI triplet, 5-tab `BottomTabBar`, 7-column `CalendarMonthGrid`. |
| **Large / Tablet / Unfolded Foldable** | `>= 600dp` | Android tablets / Galaxy Z Fold unfolded | Center primary form/feed column within `maxContentWidthDp = 600dp` (preventing ultra-wide stretched inputs/charts); modals/sheets cap at `maxWidth: 520dp` centered. |

### 1.2 Display Density, Font Scaling & System Chrome
- **Display Densities (`mdpi`–`xxxhdpi`):** All vector icons (`AppIcon`, charts, pin-`F` logo) use `react-native-svg` or high-res `@2x`/`@3x` PNGs so zero pixelation occurs across densities.
- **System Font Scaling (`Settings -> Display -> Font size`):**
  - Never fix heights (`height: 48`) on text-bearing rows; always use **`minHeight: 48`** + vertical padding so `1.3x–1.5x` Android system font scaling expands rows cleanly without clipping text!
  - Combine with Finzera's internal `Font Size` (`Small`/`Default`/`Large`) and `Layout Density` (`Comfortable`/`Compact`) settings (`SCR-041`).
- **Orientation:** Portrait-locked (`orientation: "portrait"` in `app.json`, matching RUVILO) for v1 Android phones, adapting gracefully if a tablet/foldable forces aspect changes.
- **Android System Navigation & Edge-to-Edge Safe Areas:**
  - `SafeAreaProvider` / `SafeAreaInsetsContext` supplies dynamic `insets.top` (status bar / punch-hole cutout) and `insets.bottom` (Android 3-button nav bar or gesture navigation pill).
  - Bottom `FAB` (`56dp`) sits `16dp` above `BottomTabBar` (on tab screens) or `16dp + insets.bottom` (on stack screens).
- **Android Soft Keyboard Visibility:** Forms use `KeyboardAvoidingView` / `useKeyboardOverlap` hook + `ScrollView keyboardShouldPersistTaps="handled"` so tapping `Save` or switching inputs never requires dismissing the keyboard twice.

---

## 2. Android Accessibility (`TalkBack` & WCAG AA)

### 2.1 Touch Targets & Focus Order
- **Minimum Touch Target:** `48dp x 48dp` (`minTouchTargetDp: 48`, `NFR-ACC-001`) on all buttons, bottom tabs, icon buttons, switches, calendar date cells (`>= 44x48dp` cell hit area), and removable filter chips (`hitSlop` padding).
- **Logical TalkBack Traversal:** Top Header (Back -> Title -> Action icons) -> Primary Hero Summary -> Segmented Tabs -> Scrollable Content -> Floating Action Button -> Bottom Tab Bar.

### 2.2 Color Contrast & Non-Color Financial Semantics (`NFR-ACC-002`, `NFR-ACC-003`)
- **Contrast Minimums:** All body/header/button text achieves `>= 4.5:1` contrast (large hero amounts `>= 3.0:1`) in both `FinzeraLightTokens` and `FinzeraDarkTokens`.
- **Never Rely on Color Alone:**
  - Income always pairs Green + `+` prefix + upward arrow / `"Income"` announcement.
  - Expense always pairs Red + `-` prefix + downward/category icon.
  - Transfer always pairs Blue + `⇄` icon + `"Transfer from A to B"` label.
  - Budget Alerts pair Red/Amber color with numeric `%` (`90%`, `106%`) + explicit text badge (`"Exceeded"`).
  - Calendar multi-dots announce full day summary in cell `accessibilityLabel` (e.g., `"January 23, 2025, income, expense, transfer, 3 transactions"`).

### 2.3 Screen Reader Labels, Charts & Live Announcements
- **Icon-Only Buttons:** Every `IconButton` (Eye privacy toggle, Notification Bell, Search, Filter, `<`/`>` chevrons, `+` FAB) MUST set a descriptive `accessibilityLabel` and `accessibilityRole="button"`.
- **Accessible Chart Summaries (`SCR-030`, `SCR-031`):**
  - SVG Donut/Bar/Line canvases set `accessible={true}` with an aggregate `accessibilityLabel` (e.g., `"Spending by Category donut chart, total 32,500 rupees"`), paired with an ordered accessible legend list exposing each category's exact amount and percentage.
- **Error & Status Announcements:** Inline form errors, contextual inline `StateBanner` status messages, and optional `UndoSnackbar` notices use `accessibilityLiveRegion="polite"` / `AccessibilityInfo.announceForAccessibility()` so TalkBack users hear validation failures and reversible/contextual status changes without intrusive toast popups on routine taps.
- **Hide Balances Mode:** When `hideBalances === true`, monetary values announce `"Hidden balance"` instead of reading underlying digits aloud via TalkBack!
