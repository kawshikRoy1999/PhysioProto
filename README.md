# PhysioQinesis · Connected Business Intelligence (prototype V2)

A clickable, frontend-only prototype for the founder of PhysioQinesis. **Understand your business. Act with confidence. Grow with clarity.**

It supports four activities: **Monitor** (Business Overview, Today's Priorities), **Investigate** (departments, patients, people, reports, Business Lens), **Act** (opportunities, Action Centre) and **Plan** (Growth Planning).

> **Illustrative demo · synthetic data · integrations simulated.** There is no backend, sign-in, AI model or real connection. Every person and figure is invented.

| Document | Content |
|---|---|
| [docs/SCREENS.md](docs/SCREENS.md) | Screens, routes and parameters |
| [docs/METRICS.md](docs/METRICS.md) | Definition of every business metric |
| [docs/DEMO-SCRIPT.md](docs/DEMO-SCRIPT.md) | Demonstration script, 10 to 12 minutes |
| [docs/TEST-RESULTS.md](docs/TEST-RESULTS.md) | What was tested, with results |
| [docs/LIMITATIONS.md](docs/LIMITATIONS.md) | Known limits and simulated capabilities |
| [presentation-assets/](presentation-assets/) | Screenshots of the working prototype |

---

## Quick start

Requirements: Node.js 20.19+ / 22.12+ / 24. The browser tests use the Microsoft Edge that is already installed (`PW_CHANNEL=chrome` uses Chrome).

```powershell
npm install
npm run dev          # http://localhost:4200
npm run build        # production build → dist/founder-command-centre/browser
npm run serve:dist   # serve that build at http://localhost:8080
npm test             # calculations and data checks
npm run test:e2e     # browser tests; needs a build first
npm run screens      # renew presentation-assets; needs a build first
npm run data         # rebuild mock-data-v2.json from mock-data.json
```

### Static deployment

The build is a set of static files with hash routing (`/#/dashboard`), so it works on Vercel or any static host without rewrite rules.

### Data

`mock-data.json` is the original dataset and is never changed. `scripts/extend-data.mjs` checks its totals, then builds `mock-data-v2.json`: services, invoice lines, cost split, packages, hourly roster, marketing spend, device results, practitioner reviews, consents and sample data issues. Both are linked by the same IDs. Screens calculate everything from these records, and **Connected Systems → Do the numbers match?** compares eight figures calculated in two ways.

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
├── layout/shell.component.ts     # sidebar (Monitor/Investigate/Act/Plan/Connect groups, submenus, collapse-to-icons rail), one-row sticky top bar (filters, data timestamp, founder menu with Reset demo), footer
└── features/                     # one lazy-loaded folder per screen
    dashboard/ priorities/ departments/ journey/ clients/ utilisation/ reports/ opportunities/ planning/ lens/ actions/ integrations/ later-phases/ not-found/
tests/                            # acceptance.test.ts and v2.test.ts (calculations), e2e/ (Playwright)
scripts/serve-dist.mjs            # static server for the production build
docs/                             # metrics, screens, demo script, test results, limits, original brief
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
- **Navigation:** the sidebar is grouped under Monitor, Investigate, Act, Plan and Connect. Rows with a chevron open a submenu when clicked (the whole row toggles); rows without one go straight to the page. Every selected item uses one style: an orange-tinted pill with bold white text. The submenus are:
  - Patient Journey: referrals, new leads, active patients, programmes or lifecycle and retention.
  - Staff & Resources: staff, rooms, equipment, goals by role, or busy and free hours.
  - Reports: each of the eight reports.

  Departments has no submenu: the Departments page lists all six.

  Submenu items only set the existing route or `tab` parameter, so they add no screens. The section you are in opens automatically. On phones, a report picker appears at the top of the Reports page instead. Wording across the screens uses plain language for non-technical healthcare staff.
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

## Design decisions

- **Brand:** colours and fonts follow physioqinesis.com.
- **Opportunity groups have no grand total.** Unpaid balances, work without billing and possible sales mean different things.
- **Finishing an action changes no business record.** A referral stays open and an invoice unpaid until the source system says otherwise.
- **Business Lens** states what the data shows together and never claims a cause. It says so when it cannot answer.
- **Stack:** Angular and Chart.js, as chosen at the start of the project.
