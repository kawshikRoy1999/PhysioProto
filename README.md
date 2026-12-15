# PhysioQinesis · Founder Command Centre — clickable prototype

A frontend-only business-intelligence prototype for the founder of PhysioQinesis / PhysioQinesis Performance Lab.
It follows one investigation-to-action journey: **see what happened → explore why it may have happened → assign responsibility → check the evidence in reports.**

> **Illustrative demo · synthetic data · integrations simulated.** There is no backend, no authentication, no real API calls and no patient data. All figures come from `src/app/core/data/mock-data.json`.

---

## Quick start

Requirements: Node.js 20.19+ / 22.12+ / 24 (Angular 20 support matrix). It was built and tested on Node 26.12.1. The Angular CLI prints an "unsupported Node" notice on that version, but it works.

```powershell
npm install
npm run dev          # http://localhost:4200  (alias: npm start)
npm run build        # production build → dist/founder-command-centre/browser
npm run serve:dist   # serve the production build at http://localhost:8080 (zero-dependency Node server)
npm test             # data-level acceptance checks (96 assertions against the dataset oracles)
```

### Static deployment

`npm run build`, then upload the **contents** of `dist/founder-command-centre/browser/` to any static host (Netlify, S3, GitHub Pages, IIS, nginx…).
The app uses **hash routing** (`/#/dashboard`) and `<base href="./">`, so it needs no SPA-fallback rules and works from a sub-folder.
Browsers block ES modules over `file://`, so serve the folder over HTTP (for example with `npm run serve:dist`) rather than double-clicking `index.html`.

---

## Screens (exactly nine) and routes

| ID | Screen | Route | Highlights |
|---|---|---|---|
| S01 | Executive Dashboard | `#/dashboard` | 6 KPI tiles, revenue by department (actual vs target), needs-attention alerts, financial trend, lead and referral funnels, utilisation, location table |
| S02 | Department Overview | `#/departments` | Ranked comparison (sort by achievement / revenue / utilisation), actual-vs-target chart, department × location matrix |
| S03 | Department Detail | `#/departments/:id` | KPI strip, referral-opportunity CTA, revenue/target/costs, sites, staff capacity, appointment outcomes, "Create management action" |
| S04 | Patient Journey | `#/journey?tab=referrals\|leads\|active\|programmes` | Clickable funnel stages, origin → destination flow, reason filter, searchable and paginated tables |
| S05 | Patient 360° | `#/patients/:id` | All-history profile, timeline with source badges, visits, assessments comparison, finance, referrals & actions, "Assign follow-up" |
| S06 | Staff & Resources | `#/utilisation?tab=staff\|rooms\|equipment` | Staff, room and equipment utilisation; detail drawers with appointments and invoices |
| S07 | Reports | `#/reports/:type` | 7 working reports sharing one simple layout (header → view options → summary cards → chart → table): Revenue, Profit & costs, Unpaid invoices, Referrals, Staff workload, Appointments, Assessments |
| S08 | Connected Systems | `#/integrations` | 7 simulated sources ("Not connected — simulated"), VO2 Master delayed sample, ownership and validation questions |
| S09 | Action Centre | `#/actions` | Local workflow Open → In progress → Completed, history, saved in localStorage |

Unknown routes show a not-found page with a link back to the dashboard. Unknown departments, patients, report types and invalid filter values recover safely.

### Shared state

- **The URL is the source of truth.** For example `?period=2026-11&location=all&department=all`, plus local params such as `tab`, `status`, `q`, `group`, `staffId`, `actionId`, `referralId`. Drill-downs, browser Back and refresh all restore the same view.
- Period options are November 2026 (default), October 2026, and Oct–Nov 2026. Location options are all sites, Owned, Collaborations, or a single site. Department options are all departments or one of six.
- On S05 the filters are kept in the URL so the return path works, but the profile always shows all history. S08 ignores filters, and S09 ignores the period. The filter toolbar under the page title explains this on each of those screens: it hides the controls on S05 and S08 and disables the period on S09.

---

## Architecture & folder structure

```
src/app/
├── core/                         # framework-light, pure logic
│   ├── data/      mock-data.json, models.ts, dataset.ts (load, dedupe, FK validation, lookup maps)
│   ├── selectors/ scope.ts (period/location/department scope), analytics.ts (all KPI selectors — pure functions)
│   ├── state/     filter.service.ts (URL query-state), action-store.service.ts (localStorage workflow), ui.service.ts
│   └── utils/     format.ts (₹ lakh / exact INR, %, pp, dates), csv.ts (local CSV export), scope-label.ts
├── shared/                       # reusable UI — everything features share
│   ├── components/ kpi-tile, chart (Chart.js wrapper), data-table, drawer/modal, page-header, panel, tabs,
│   │               badge, source-badge, info-popover ("How calculated"), target-bar, empty-state, icon, action-dialog,
│               filter-bar (global period / location / department toolbar shown under every page title)
│   ├── pipes/      inr, lakh, pct, pp, hours, pqDate, deptName, locName, staffName, clientName
│   ├── kpi-definitions.ts  (How-calculated texts), palette.ts, index.ts (SHARED import bundle)
├── layout/shell.component.ts     # sidebar (spec items, "Analyse"/"Manage" groups, submenus, collapse-to-icons rail), one-row sticky top bar (filters, data timestamp, founder menu with Reset demo), footer
└── features/                     # one lazy-loaded folder per screen
    dashboard/ departments/ journey/ clients/ utilisation/ reports/ integrations/ actions/ not-found/
tests/acceptance.test.ts          # data-level acceptance tests (esbuild → node)
scripts/serve-dist.mjs            # static server for the production build
docs/                             # copy of the requirement brief
```

- **Stack:** Angular 20 (standalone components, signals, OnPush), TypeScript strict, Tailwind CSS 4 (brand tokens in `src/styles.css`), Chart.js 4, Poppins and Montserrat (self-hosted, the fonts of physioqinesis.com).
- **Data flow:** `mock-data.json` → `DATA` (frozen lookups) → pure selectors `fn(DATA, scope)` → `computed()` signals in components. No chart or figure is hardcoded. `expectedDefault` and `expectedPerformanceLab` are used only in `tests/`.
- **Reconciliation rules** (brief §10): scope follows the fact record's department and site, never the patient's home site. Referrals are filtered by destination and treated as a cohort by eligible date. Distinct patients and weighted ratios are recomputed for each scope, never summed. Revenue attribution uses only the invoice `staffId`. Capacity rows count once per resource per month. A zero denominator shows "—".
- **Accessibility:**
  - Status is shown with text and an icon, never colour alone.
  - Clickable rows are focusable and open with Enter.
  - Charts are focusable: arrow keys move between items, Enter drills down, and each chart has an aria summary.
  - Tabs use arrow keys. Dialogs close with Esc and return focus.
  - There is a skip link. Layouts were checked in the browser at 1440 × 900, 1280 × 720, 768 px tablet and 375 px mobile, with no page-level horizontal scrolling.
- **Navigation:** the sidebar is grouped under "Analyse" and "Manage". Rows with a chevron open a submenu when clicked (the whole row toggles); rows without one go straight to the page. Every selected item uses one style: an orange-tinted pill with bold white text. The submenus are:
  - Patient Journey: referrals, new leads, active patients or programmes.
  - Staff & Resources: staff, rooms or equipment.
  - Reports: each of the seven reports.

  Departments has no submenu: the Departments page lists all six.

  Submenu items only set the existing route or `tab` parameter, so there are still exactly nine screens. The section you are in opens automatically. On phones, a report picker appears at the top of the Reports page instead. Wording across the screens uses plain language for non-technical healthcare staff.
- **Scrollbars:** slim and rounded, with a light grey thumb that turns orange on hover and no up/down arrow buttons. Chromium-based browsers style them with `::-webkit-scrollbar`; Firefox uses `scrollbar-width: thin`.
- **Visual design:** flat white surfaces with hairline borders on the off-white brand canvas. The sidebar keeps the three-bar PhysioQinesis mark, and the active page uses the pill style above. The dashboard opens with a one-sentence verdict (billed vs target, how many items need attention) and a single primary button for the most urgent item. Headline numbers sit in one hairline-divided metric strip, not a row of separate cards. Each status badge has one cue: a coloured dot plus its name ("Open" is blue, not a warning). Priority is shown as a dot and text, not a badge. Change is shown as coloured text with an arrow, and section tabs are underlined. Amber text uses a darker `amber-ink` (#775000) for contrast on white.
- **Colour use:** the palette comes from physioqinesis.com: orange #F26522 (`--color-brand`), near-black #231F20 (`--color-coal`, used for the sidebar and headings), white and plain greys. Orange text uses a darker step, #B8430A (`--color-brand-600`), so it stays readable on white. Green, amber and red only mean status. There are no coloured card edges: status is never shown by a border.
- **Chart colours:** each department and each site has one fixed colour, used in every chart that compares them (`GROUP_COLOR` in `src/app/shared/palette.ts`). Targets are grey. A bar's colour says which department it is, not how it is doing; status is shown by badges, table bars and the dashed 65% line.
- **Fonts:** Poppins for text, menus and buttons; Montserrat bold for headings and key figures, as on physioqinesis.com. Number columns in tables use Montserrat, because Poppins has no even-width digits.
- **Wording:** people treated by the clinic are called "patients" on screen and in CSV files. The code and data keep `client` in internal names (`clientId`, `features/clients/`), and old `#/clients/:id` links redirect to `#/patients/:id`.
- **Status labels:** every status uses the shared `pq-status` component (`src/app/shared/components/status.component.ts`): a coloured dot and text on a soft tint, so colour is never the only signal. One registry maps each status to one of five meanings, the same on every screen. Green = done or good (On track, Converted, Completed, Attended, Paid, Simulated current). Amber = watch (Watch, Open, Medium, Cancelled, Part-paid, Simulated delayed). Red = problem (Below target, High, No-show, Discontinued, Unpaid). Blue = in progress (In progress, Prototype only). Slate = inactive (Not converted, Low, Not connected). Add new statuses to the registry, not to templates; `toneFor()` reads the same registry.
- **Dropdowns:** every dropdown (filters, report switcher, assessment source/metric, action form) uses the shared `pq-select` component in `src/app/shared/components/select.component.ts`. It shows a theme-matched list with group headings and a solid orange selected option. Keyboard: Enter/Space/↓ open the list, ↑/↓/Home/End move, typing jumps to a match, Enter picks and Esc closes. It works with `[(value)]` or `ngModel`, and the list is position-fixed so dialogs never clip it.
- **Date picker:** the action form’s Due date uses the shared `pq-date-picker` (`src/app/shared/components/date-picker.component.ts`) instead of the browser’s native picker. It is a Monday-first calendar: past dates are struck through and disabled, the demo’s “today” (30 Nov 2026) has an orange ring, and the chosen day is solid orange, with a Today shortcut. Keyboard: arrows move by day or week, Home/End go to the start/end of the week, PageUp/PageDown change month (Shift for year), Enter picks and Esc closes. The value is still an ISO `yyyy-mm-dd` string, so saving and validation are unchanged.
- **Dialogs and drawers (Fluent 2):** `pq-modal` and `pq-drawer` in `overlay.components.ts` follow Fluent 2 Dialog / OverlayDrawer anatomy. They have an 8px radius and shadow-64 elevation, a 20/28 semibold title with a one-line description, and a scrolling body whose divider appears only after scrolling. Actions sit bottom-right via `[dialog-actions]` / `[drawer-footer]`, primary rightmost, and stack full-width on phones. Motion uses a 250ms decelerate entrance and respects reduced motion. Focus is trapped, starts on the first field and returns on close; Esc closes only the top-most layer. Form fields use the Fluent text-field look (4px radius, stronger bottom stroke, orange border on focus, red underline and icon message on error). Inputs, `pq-select` and `pq-date-picker` share it through the `control` utility. Forms are grouped into titled sections, with message bars for success, warning and info.
- **Icons and navigation:** icons are Microsoft Fluent UI System Icons (`@fluentui/svg-icons`, MIT), 20px regular with the filled variant on the selected menu item, bundled locally into `fluent-icons.ts` by `node scripts-gen-icons.cjs`. The left menu collapses to a 64px icon rail (button at the bottom of the sidebar, or Ctrl+B) with tooltips; the choice is saved per browser. On phones the menu stays a full-width slide-over.
- **No network:** Poppins and Montserrat are bundled from the `@fontsource/poppins` and `@fontsource-variable/montserrat` packages and served from the build's own `media/` folder. The browser downloads only the Latin and extended-Latin subsets; extended Latin includes ₹. Icons are inline SVG and charts are bundled. The app makes no external requests (verified in the browser).

---

## Demo script (≈ 7 minutes)

1. **S01:** ₹13.80L billed revenue, 81.2% of target, 72% staff utilisation. Point out the synthetic-data banner.
2. **S02:** Performance Lab is ranked lowest at 62.2% of target. Click its row, or go back and click the dashboard alert.
3. **S03:** ₹1.70L shortfall against plan (not lost revenue) and 54% coach utilisation. Click "Review coach utilisation" to open S06, then open Priya Mehta's drawer and return.
4. Click **"Investigate 12 open referral opportunities"** to open S04: 20 eligible, 8 converted, 12 open. Rahul Sharma (PQ-1001) is the first row; open him.
5. **S05:** four physiotherapy visits on 1–4 Nov, programme completed 6 Nov, VALD / VO2 / OVR comparisons, ₹6,889 outstanding, and source badges.
6. **Assign follow-up** is prefilled with Priya Mehta, due 3 Dec, High priority. Create it, then click "View action" to open S09. Move it to In progress. Point out that this does not count as a conversion.
7. **S07:** open Revenue with all departments and locations, toggle Nov (₹13.80L) and Oct (₹12.42L), click a department to see its invoices, then Download CSV. Briefly show Profit & costs or Unpaid invoices from the Reports submenu, and a site filter.
8. **S08:** explain the retain / integrate / build approach and show the VO2 Master delayed sample. Close on S01 or S07.

Use **Reset demo** (founder avatar menu, top right) before presenting. It restores the single seed action, clears filters and returns to the dashboard.

---

## Acceptance criteria: results (10 Dec 2026)

`npm test` → **96 passed, 0 failed** (numeric oracles, selectors, action workflow, CSV).
The following were checked by hand in the browser against the dev server and the production build.

| ID | Result | How verified |
|---|---|---|
| AC01 | ✅ | Defaults are November / all. KPIs match `expectedDefault` (₹13.80L, ₹3.45L / 25%, ₹1,38,033, 128, 72/108 = 66.7%, 72%, 81.2%). No console errors. |
| AC02 | ✅ | The Revenue KPI opens S07. Group and invoice totals are ₹13,80,000. Oct shows ₹12.42L, and switching back shows ₹13.80L. |
| AC03 | ✅ | The PER alert or bar opens S03 with the same period and site: ₹2.80L / ₹4.50L, 54%, 12 open. |
| AC04 | ✅ | 12 open rows (Rahul first) across 2 pages. Converted shows 8 and all shows 20. Searching "rahul" leaves 1 row. |
| AC05 | ✅ | PQ-1001 shows the visits, programme, referral, source badges and ₹6,889 outstanding. Back returns to the same filtered list. |
| AC06 | ✅ | Exactly one action (ACT-0002, Priya Mehta) is created, even on a double click. Cancel adds nothing. A duplicate shows "View existing action". The action survives a page reload. |
| AC07 | ✅ | S09 lists both actions. Open → In progress → Completed works with history. The 12 open referrals are unchanged. |
| AC08 | ✅ | PER staff 162/300 h (54%), rooms 162/360 h (45%), equipment 162/300 h (54%). Each person has 100/54 h. Staff revenue sums to ₹2.80L. |
| AC09 | ✅ | L2 + PER: 7 eligible / 3 converted / 4 open, with no Charai rows. Scope carries through every drill-down. |
| AC10 | ✅ | Oct–Nov: 32 / 14 / 18. Active patients are recomputed (140). Utilisation is weighted (74.5%). |
| AC11 | ✅ | All 7 reports render with charts, filters, sort, patient links and a CSV download that reconciles to ₹13,80,000. |
| AC12 | ✅ | S08 shows 7 simulated sources and the VO2 delayed warning. No external requests. Invalid scope, unknown report, department and patient, and unknown routes all recover. |
| AC13 | ✅ | Keyboard rows, tabs and charts work. Desktop and mobile have no page-level horizontal overflow. Reset demo restores the seed, the filters and the dashboard. |

Not automated: browser end-to-end tests and a formal WCAG contrast audit. Screens were checked by hand. Contrast ratios were computed for the main text/background pairs: teal on white 4.8 : 1, muted on white 5.6 : 1, amber-ink on amber-50 5.75 : 1, red on red-50 5.75 : 1. A full audit of every component state was not done.

---

## Known limitations & design decisions

- **This is a prototype, not production.** There is no backend, auth, audit, notifications or integration. The actions live only in this browser's localStorage.
- **Utilisation, profit and outstanding** use the simplified demo rules from the brief (see "How calculated" on each KPI). They are not accounting or clinical definitions. There is no forecasting, CAC/CLV, retention or incentive logic.
- **Assessments** are illustrative values. Only the same patient, source, metric and unit are compared, and the app draws no clinical conclusion.
- **Dates:** action timestamps use the fixed demo reference date (30 Nov 2026), not today's date.
- **Charting:** Chart.js is wrapped in an accessible component that adds keyboard navigation and drill-down. The small bars inside cards (leads, referrals and referral reasons) are Chart.js too, through its `mini` option; the cards keep their own labels and clicks. All charts are drawn at no less than double pixel density so they stay sharp on any screen or zoom level, and long side labels wrap onto two lines. Thin progress bars in tables and KPI rings are plain CSS/SVG.
- **Tests:** data-level acceptance tests run in Node via esbuild. The default Karma or Jasmine scaffold was not used.
- Everything in `docs/` is a copy of the source requirement brief.


## Spec compliance (requirements v1.0, checked 11 Dec 2026)

- **Colours and fonts (changed from §02 at the user’s request):** the brief’s navy and teal are replaced by the colours and fonts of physioqinesis.com: orange #F26522, near-black #231F20, grey canvas #F6F6F6, white cards, text #2E2B2C, amber #B98200, red #B42318. Body text is 14px, page titles 26–28px and key figures 30px.
- **Sticky top bar (§02):** one row with the Period / Location / Department filters (a single "Filters" button on phones), the simulated data timestamp and the founder avatar. The page title is the large heading at the top of each page, so it is not repeated in the bar. Footer reads “Illustrative demo · synthetic data · integrations simulated”.
- **Sidebar (§02):** Overview, Departments, Patient Journey, Staff & Resources, Reports, Action Centre, Connected Systems.
- **UI components:** Microsoft Fluent UI Web Components (`@fluentui/web-components` v3) for buttons, dropdowns, tabs, badges, text fields, radios, dialog and drawer, themed from the orange brand colour. Fluent has no date picker or data grid, so those stay as custom components styled to match.
- **Acceptance checks AC01–AC13** were run in the browser at 1366×768 / 1440×900 and all matched the expected values (see the test summary in the hand-over notes). `npm run test:data` covers the selector maths (96 assertions).
- **Additions beyond the spec (kept at the user's request):** sidebar submenus that jump to existing tabs and report types, and a collapse-to-icons sidebar (button or Ctrl+B). No other unspecified features remain: quick search, the density switch and the notification bell were removed.
- **Stack departure:** the brief suggests React + Recharts; this build uses Angular + Chart.js as requested at the start of the project.
