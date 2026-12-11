# PhysioQinesis | Founder Command Centre

**Clickable prototype requirement & implementation brief**  
Version 1.0 · 10 December 2026 · Internal / agent handoff

## 01 — Mission and scope

**Build a working, clickable, frontend-only business intelligence prototype, not a production ERP.** The audience is the founder and senior management of PhysioQinesis and PhysioQinesis Performance Lab (PQPL). The user must be able to move from business performance to a specific issue, understand the supporting evidence, assign an action and review detailed reports.

### Business context

The client operates across physiotherapy, sports performance testing, strength and conditioning, recovery and massage, biomechanics and gait analysis, and specialised rehabilitation. The objective is central visibility across business verticals, reduced founder dependency, improved retention, accountable employees, resource utilisation and financial sustainability. The pre-sales deck reports three units in one building, one unit in Charai, and collaborations at Nerul Gymkhana and Lakshya Shooting Academy. Confirm these operational details in discovery; the prototype uses them as illustrative labels.

Existing tools reported by pre-sales: GritUp (patient management), Tally (accounting), an unnamed HRMS, Sheets/Excel and VALD, VO2 Master and OVR (testing). Retain what works, integrate where feasible and develop missing capabilities. Do not imply any connector is live or any existing system has been replaced.

### Target persona and business outcome

Founder / Business Administrator is the single simulated user, with organisation-wide visibility. This is a business leadership role, not an IT system administrator. Other staff appear as report subjects and action assignees only; there is no role switch, separate employee login or patient portal.

The story: Performance Lab is under target; coach utilisation is low and there are 12 unconverted cross-referral opportunities. The founder investigates, reviews a client, assigns a follow-up to the Performance Lab manager and verifies the action in a management report or action centre. The data shows a possible opportunity, not proof that referrals caused the revenue shortfall.

### Scope boundaries (mandatory)

- Exactly nine primary screens; reusable drawers, tables and dialogs do not count as separate screens.
- Real navigation, filterable reports, KPI and chart drill-downs, client profile and local action workflow; no dead-end buttons in the demonstrated journey.
- No backend/database, actual authentication, real API calls, medical advice, clinical editing, billing transactions, payroll, inventory CRUD, online booking, native apps or patient-facing portal.
- No forecasting, CAC/CLV, retention or incentive calculation without supporting source data. These are valid future requirements, not implemented demo metrics. Do not create fake working features or unsupported health interpretations.

**Source basis:** Original client vision document (sections 1–3 and overall expectations); pre-sales Solution Framework (slides 2–13, 16–18); consolidated Integrated Solution Proposal (slides 3–16); agreed prototype scope in the discussion. All figures, names, department/site assignments, thresholds and workflow details below are synthetic design decisions, not confirmed client requirements.

<!-- PAGE -->
## 02 — Navigation, experience and shared behaviour

### Screen inventory and routes

| ID | Screen / route | Role in demonstration |
|---|---|---|
| S01 | Executive Dashboard `/dashboard` | Landing page; business health and alerts |
| S02 | Department Overview `/departments` | Compare all six verticals |
| S03 | Department Detail `/departments/:id` | Investigate Performance Lab and other departments |
| S04 | Client Journey `/journey` | Referral funnel, opportunities and drop-offs |
| S05 | Client 360° `/clients/:id` | Evidence across systems and assign follow-up |
| S06 | Staff & Resources `/utilisation` | Capacity, productivity and utilisation |
| S07 | Reports `/reports/:type?` | Reusable report viewer with working report types |
| S08 | Connected Systems `/integrations` | Simulated source status, data ownership and freshness |
| S09 | Action Centre `/actions` | Track assigned management actions |

Sidebar: Overview, Departments, Client Journey, Staff & Resources, Reports, Action Centre, Connected Systems. Department detail and client profile are drill-down routes; use breadcrumbs, contextual links and a back control. No empty sidebar modules. Default route is S01. Provide not-found recovery to the dashboard.

### Design direction

Premium business intelligence with healthcare branding. Desktop-first (1440 × 900 target; usable at 1280 × 720), responsive tablet and mobile layouts. Use a restrained light theme: deep navy #103342, teal #087F83, off-white #F4F7F8, white cards, slate text #203643, amber #B86E16 for attention and red #B42318 for critical states. Colour must not be the only indicator. Use an accessible sans-serif, 14–16 px body, 24–30 px page titles, 30–36 px key figures, clear chart legends and generous whitespace. Brand with text wordmark; no fabricated official logo. Avoid ornamental charts and excessive card nesting.

### Shared state and controls

- Global period: November 2026 (default), October 2026, or Oct–Nov 2026. These are fixed demo periods, not today's date. Location: all, individual units/partners, or Owned locations / Collaborations. Department: all or one of six. Apply immediately to analytics; reset clears all filters and returns November. No arbitrary date picker or unsupported data range.
- Preserve scope in URL query parameters (`period=2026-11&location=all&department=all`, plus report-specific `status`, `metric`, `clientId` where relevant). Drill-down overrides only the relevant dimension; back restores prior view. Department detail uses route department as scope; profile uses client ID and explicitly labelled all-history timeline, even if opened from a department-filtered list.
- Chart selection, KPI click, table row, breadcrumbs and alert links must navigate or open meaningful detail. Give keyboard equivalents and tooltip labels; show no-data states, clear filters and sorting/search where specified. Disabled controls must explain why.
- Sticky top bar: page title, filters, simulated data timestamp, founder avatar. Footer/banner: “Illustrative demo · synthetic data · integrations simulated”. Compact mobile navigation; horizontal table scrolling inside table only.

<!-- PAGE -->
## 03 — S01 Executive Dashboard (highest priority)

**Purpose:** Show a credible organisation-wide management view within the first 30 seconds of the demo. Default filter: November 2026, all locations, all departments.

### Screen layout

Top row: six KPI tiles, each showing a value, relevant comparison or denominator, and an explicit drill-down affordance. On narrower displays use two or three columns. Main content: revenue by department (actual vs target grouped horizontal bars); financial trend (Oct and Nov, or selected month if filtered); client lifecycle (lead conversion and referral conversion as separate funnels); utilisation by department; location performance table. Below or alongside: “Needs attention” with severity, explanation, evidence and action link. Use real calculations from the supplied mock dataset; do not independently hardcode charts or figures.

| KPI / visual | Default result | Click behaviour |
|---|---:|---|
| Billed revenue (net) | ₹13.80L | S07 Revenue, scoped to current filters |
| Operating profit (illustrative) | ₹3.45L / 25% | S07 Profitability |
| Outstanding on period invoices | ₹1,38,033 | S07 Outstanding; individual invoice rows |
| Active clients (unique) | 128 | S04 Active clients view; one row per client |
| Lead conversion | 72/108 = 66.7% | S04 Leads view; converted/unconverted lists |
| Staff utilisation | 72% | S06 staff utilisation |
| Target achievement | 81.2% | S07 Revenue / target view |
| Department bars | PER ₹2.80L / ₹4.50L | S03 selected department; same period/location |
| Location table row | Derived | S07 Revenue filtered by clicked site |
| Referral funnel | 20 eligible / 8 converted | S04 Referrals; clicking open stage filters 12 |
| Appointment / room utilisation | Derived | S06 relevant tab or S07 Operations |

### Attention rules (demo thresholds)

- Revenue below 70% of target: show department alert if target > 0. Performance Lab achieves 62.2%, shortfall ₹1.70L. Clicking opens S03 PER. Do not describe shortfall as lost revenue.
- Staff utilisation below 65%: show scoped department alert when capacity > 0. Performance Lab 54%; Recovery 62%. Clicking opens S06 with matching department.
- Open cross-referrals > 0: show opportunity count and link to S04 Open opportunities. November all-locations default = 12. Assigned follow-ups remain opportunities until conversion is recorded in the source; assignment does not alter clinical or financial facts.
- Discontinued programmes > 0: link to S04 programme list (default 4). Show source freshness warning if any displayed source is marked delayed (S08). Derive alerts from scoped data; if none, render “No alerts for this selection”.

Use Indian currency grouping, lakh notation for summary cards and exact values in tooltips/reports. Distinguish percentages from percentage-point comparisons. Avoid claiming predictive or real-time insights; the reference snapshot is November 30.

<!-- PAGE -->
## 04 — S02 Department Overview & S03 Department Detail

### S02: Compare the business verticals

Show six department cards or a ranked comparison table with revenue, target, achievement %, operating margin, active clients, staff utilisation and status. Include an actual/target bar and a comparison by location (owned/collaboration tags). Provide sort by target achievement, revenue or utilisation; default lowest target achievement first. Rows and cards open S03; column-level links open matching S07 or S06 view. Department scope selects a subset; no-data groups remain labelled rather than displaying fabricated zero-value ratios.

| Department (Nov, all sites) | Actual | Target | Utilisation |
|---|---:|---:|---:|
| Physiotherapy | ₹6.20L | ₹6.50L | 89% |
| Performance Lab | ₹2.80L | ₹4.50L | 54% |
| Strength & conditioning | ₹2.10L | ₹2.50L | 78% |
| Recovery & massage | ₹1.20L | ₹1.50L | 62% |
| Biomechanics & gait | ₹0.50L | ₹0.70L | 68% |
| Specialised rehabilitation | ₹1.00L | ₹1.30L | 81% |

### S03: Department detail (primary demonstration: Performance Lab)

Header: department, period, relevant sites and breadcrumb. KPI strip: revenue, target gap, operating profit, active clients, coach/staff utilisation, appointment status. Default PER: ₹2.80L revenue, ₹4.50L target, ₹1.70L shortfall, ₹20,000 operating profit, 26 active clients, 54% staff utilisation, 162 attended of 177 appointments (9 cancelled, 6 no-shows).

Layout: revenue vs target and operating costs; site breakdown; employee capacity summary; appointment outcomes; referral opportunities panel; relevant programme or assessment summary (only if data exists). Revenue breakdown links S07; staff rows link S06 detail; appointment status links S07 Operations. For other departments render the same layout from the dataset, with the referral section explicitly scoped to destination department. If there are no matching records show a neutral empty state.

**Main CTA:** “Investigate 12 open referral opportunities.” The panel shows 20 eligible for Performance Lab, 8 converted (40%), 12 open, grouped by illustrative reason. Clicking opens S04 Referrals with `department=PER&status=open` and current period/site. The destination site, not originating clinic, determines referral filtering. Show originating clinic as a separate column. The label must change with filters.

Secondary CTA: “Review coach utilisation” opens S06 scoped to PER. Offer “Create management action” as a department-level dialog with prefilled department and optional location; reuse S09 action form. No automatic assignment or action creation on merely viewing a metric.

<!-- PAGE -->
## 05 — S04 Client Journey & S05 Client 360°

### S04: Client Journey Analytics

Provide four tabs: Referrals (default when arriving from PER), Leads, Active clients and Programmes. Referrals: display eligible/converted/open counts and referral rate; clickable funnel stages filter the table. Include origin-to-destination flow (simple labelled bars or flow graphic), reason breakdown and open opportunities table. Columns: client ID/name, origin department/site, destination department/site, eligibility date, conversion status, reason, linked action status and row link. Search by name/ID; sort and paginate; show total filtered count independent of pagination. In November, all locations and PER, Open must show exactly 12 distinct rows. Pin Rahul Sharma (PQ-1001) to top through default client-ID sort; no hardcoded “12” outside expected-value tests.

Leads tab: total, converted and unconverted lead events by channel; filterable row list with client links. Active clients: distinct clients with at least one attended appointment in scope; show attended visit count and services used within scope. Programmes: completed and discontinued counts, completion rate and programme rows, using origin/record site and department. Keep lead conversion separate from referral conversion. No inferred retention or dropout causes. Every client row opens S05 and preserves the source view for return.

### S05: Unified Client 360° (read-only except actions)

Open PQ-1001 (Rahul Sharma) from the referral table. Header: fictional client name/ID, home unit, source patient reference and open referral status. Provide tabs or stacked sections: Overview, Visits & programmes, Assessments, Financial summary and Referrals & actions. All history in the fixture is visible across locations/verticals, explicitly marked “All demo history”; highlight the clicked referral and originating period. Show event timeline sorted newest first and source badges.

- Visits: four attended physiotherapy sessions on 1–4 Nov; programme completed 6 Nov; referral eligible 6 Nov; consultation not scheduled. Derive these from fixture, do not invent a diagnosis or clinical recommendation.
- Assessments: compare Oct 10 / Nov 4 sample values for VALD, VO2 Master and OVR; use labelled units, source and date. These are illustrative indices/measurements, not validated device-specific outputs or medical conclusions.
- Finance: linked Tally sample invoice ₹68,889, collected ₹62,000, outstanding ₹6,889. Show exact transaction reference; no payment or invoice editing.
- Referrals: originating Physiotherapy / Main Unit 1, destination Performance Lab / Main Unit 2. Show linked actions and statuses, and only supported facts from records.

**Primary CTA:** “Assign follow-up” opens shared action dialog. Prefill client PQ-1001, referral REF-0001, department PER, destination L2, assignee Priya Mehta (S-PER-L2), suggested title “Arrange Performance Lab consultation”, priority High, due date 3 Dec 2026, optional notes. Founder may edit title, assignee, due date and priority. Submit creates one local action; show success, action ID and “View action”. Cancel leaves data unchanged. Do not send a real message or alter referral conversion status.

<!-- PAGE -->
## 06 — S06 Staff & Resource Utilisation

**Purpose:** Connect revenue performance with capacity and accountability, without recreating HRMS or scheduling software. Show that the founder can investigate where available capacity is not being used.

### Screen specification

Summary tiles: staff utilisation, attended hours, available hours, room utilisation, equipment utilisation. Show scope and denominator for each. Three tabs: Staff, Rooms and Equipment. In Staff, provide a sortable employee table with name, role, department/site, available hours, attended hours, utilisation %, billed revenue attributed to staff and attended appointments. Draw a utilisation bar chart using the same rows. Show an amber attention indicator for utilisation below 65%, based on scope.

Rooms and Equipment: table by resource ID (use readable label derived from department/site), available hours, attended appointment hours and utilisation. Include equipment only where an equipment ID exists in the fixture. An equipment-free department displays “No equipment capacity data in this demo”, not 0%. Rooms and equipment are synthetic resource mappings; they do not represent confirmed inventory.

### Click-through and detail

- Clicking a staff row opens a detail drawer showing scoped appointment rows and invoice rows with status, date, client and exact billed values. Include link to the corresponding S07 report and client profile when relevant.
- Clicking a room/equipment row opens a drawer with matched appointment records and capacity totals; no booking editing.
- Chart bar click filters the matching table or opens the same detail drawer. Clicking an attended/cancelled/no-show count opens S07 Operations with corresponding status and scope.
- Location and department filters affect both numerator and denominator. Staff, rooms and equipment are keyed by stable IDs, not displayed names.

### Expected PER walkthrough (November, all sites)

Three synthetic Performance Lab employees across L2, L4 and L6; 300 available staff hours, 162 attended hours, 54% weighted utilisation. Each has 100 available and 54 attended hours. Staff revenue sums to ₹2.80L. Rooms: 360 available hours, 162 used, 45%. Equipment: 300 available hours, 162 used, 54%. Compare all departments and use current scoped figures when filtered.

The UI should explain that capacity is a planning input in the mock fixture, attended time is a usage proxy, and revenue attribution uses the staff ID on invoices. It does not measure clinical quality, compensation, profit by employee, KRA completion, or actual timesheets. Existing HRMS and GritUp are proposed source labels only.

<!-- PAGE -->
## 07 — S07 Reports & Analytics (reusable viewer)

**Purpose:** A major client-facing deliverable. Reports must be real interactive views, not thumbnails or links to blank pages. Use a shared report shell: category tabs, report selection, breadcrumbs, global filters, KPI summary, chart, sortable/searchable table, pagination, totals and CSV export of all filtered rows (not just current page).

| Category / report route type | Report content / grain | Required drill-down |
|---|---|---|
| Financial / `revenue` | Department/site aggregates: billed revenue, target, gap, achievement; period comparison | Click group → invoice drawer; row → client; target value → contextual breakdown |
| Financial / `profitability` | Department/site revenue, allocated expenses, operating profit and margin | Group → invoice and expense details |
| Financial / `outstanding` | Invoice ID/date, client, department/site, net billed, paid, remaining | Client row → S05; no payment action |
| Client / `referrals` | Eligible, converted, open; rows by referral and reason | Stage → filtered list; row → S05; journey link S04 |
| People / `staff` | Employee/site capacity, usage, utilisation and attributed revenue | Staff row → S06 drawer / detail |
| Operations / `appointments` | Appointment date, time, staff, client, site, status, duration; totals and outcome bars | Status bar filters list; client link → S05 |
| Clinical & performance / `assessments` | Individual test records by source, date, metric, value, unit and client; compare same metric only | Client → S05; filter by source / metric |

Also link from Client report category to S04 Leads, Active clients and Programmes (reuse S04 rather than creating separate report implementations). Link People/Operations to S06 room and equipment views. No chart should aggregate values across different clinical units or unrelated assessment types.

### Shared report interactions

- Default report is Revenue; navigate report type via URL. Preserve period/location/department, and support relevant local filters (status, source, metric or search). Display active filter chips and total row count. Report summaries respect applicable filters; clearly indicate if a summary covers full report scope rather than searched rows. All row-level totals must match exported records.
- Revenue and profitability report group totals must reconcile to invoice, target and expense data. Do not duplicate amounts when joining appointments or multiple assessments. Show INR exact values in tables. On zero target/denominator use “—” not infinity or 0%.
- CSV export generates a local downloadable file with header and filtered rows, escaped cells, stable dates, exact amounts, no fake export toast. No PDF export or email report scheduling required.
- Include a “Open related actions” link from department-scoped financial reports to S09; do not imply actions already generated additional revenue.

For the demo conclusion, open Revenue with all departments and all locations; compare November and October, then export. The founder must see ₹13.80L in November and ₹12.42L in October, not identical placeholder charts.

<!-- PAGE -->
## 08 — S08 Connected Systems & S09 Action Centre

### S08: Connected Systems (simulated integration)

Show seven source cards from `sources`: GritUp, Tally, HRMS, VALD, VO2 Master, OVR, Sheets/Excel. Each displays purpose, proposed connection method, mock freshness, last sample sync, and an always-visible “Not connected — simulated” label. Clicking opens a drawer with example data categories, proposed system ownership, and technical validation questions. VO2 Master is marked simulated delayed; selecting it shows last sample sync 28 Nov and a warning that delayed inputs may affect management visibility. No real connection, sync or credentials UI. This screen ignores business period filters and labels the fixed source snapshot.

| Source | Proposed ownership / data in demo |
|---|---|
| GritUp | Clinical visits, appointments, programme records; confirm APIs/export and workflow suitability |
| Tally | Financial invoice/payment/expense snapshot; confirm deployment and reconciliation |
| HRMS | Staff identity and capacity inputs; actual vendor and capabilities to confirm |
| VALD / VO2 Master / OVR | Assessment results; validate vendor permissions, export fields and device coverage |
| Sheets/Excel | Migration/reporting input candidate; fixture uses central sample targets, no live file access |
| Central platform | Unified IDs, cross-service referrals, lead tracking, analytics and management actions |

Source labels are conceptual ownership, not confirmed interfaces. Data consolidation can use batch imports; transactional writes require supported APIs and explicit ownership. No implication that a file export supports live booking.

### S09: Action Centre (local workflow)

List management actions with ID, title, client (optional), department/site, assigned staff, due date, priority, status and created date. Summary counts: Open, In progress, Completed. Default list shows all actions across dates, clearly separate from the report period; department/site scope and local status/search still apply. Include original sample recovery action and any locally created follow-ups. Click row → detail drawer with linked client/referral, assignee, notes, due date and local activity history. Clicking a linked client returns S05.

Action form (also used by S03/S05): required title (trimmed), department, assignee, due date and priority; optional site/client/referral and notes. Assignee dropdown uses staff of selected department; validate valid IDs, due date on/after demo reference date for new actions, and disable duplicate submit. For a referral-linked action, lock client/referral/destination scope. If a non-completed action already exists for the same referral, offer “View existing action” instead of creating another. Generate unique local ID and history entry. Display created/updated relative to the fixed demo reference date, not actual clinical timestamps.

Supported status transitions: Open → In progress → Completed (no skip or reopen required). Detail drawer provides explicit transition button; append history on changes. Completed follow-up does not mean converted client. Persist local actions and status history across refresh using localStorage. Reset demo restores the original one action, clears UI filters and returns dashboard; confirm before reset. No real notifications, assignment delivery or writes to external systems.

<!-- PAGE -->
## 09 — Mock data contract (companion JSON)

**Use `PhysioQinesis_Prototype_Mock_Data.json` as the single source of truth.** Copy it into the frontend project, import locally, keep IDs stable and derive all views via pure selectors. Do not modify seed values to make charts look better. `expectedDefault` and `expectedPerformanceLab` are test oracles, never data for rendering. Reference date 2026-11-30; two full months Oct/Nov 2026. Entirely synthetic; no real patient, staff, payment or clinical records. Names are fictional placeholders.

| Collection | Key fields / relationships |
|---|---|
| `locations` (6) | `id`, `name`, `type` (Owned/Collaboration); L1–L4 owned, L5–L6 collaboration |
| `departments` (6) | `id`: PHY, PER, SNC, REC, BIO, REH; `name` |
| `clients` (140) | `id`, `name`, `homeLocationId`, `sourcePatientId`; home location is not transaction location |
| `staff` (18) | `id`, `name`, `role`, `departmentId`, `locationId`, `source` |
| `targets`, `expenses` (36 each) | `month`, `departmentId`, `locationId`, `amount` (INR); expense `category`, `source` |
| `invoices` (108) | `date`, dept/site/staff/client IDs, `netAmount`, `paidByPeriodEnd`, `source`; one row per invoice |
| `capacity` (36) | `month`, dept/site/staff IDs, `staffAvailableMinutes`, `roomId`, `roomAvailableMinutes`, nullable `equipmentId`, `equipmentAvailableMinutes` |
| `appointments` (2,862) | `date`, `startHour`, `durationMinutes`, dept/site/staff/client/room IDs, nullable equipment ID, status (Attended/Cancelled/No-show) |
| `referrals` (32) | `eligibleDate`, client ID, `originDepartmentId`, `originLocationId`, destination `departmentId`/`locationId`, nullable `convertedDate`, `reason` |
| `leads` (216) | `date`, client/dept/site IDs, `channel`, `converted` boolean; event grain |
| `programmes` (40) | `clientId`, `endDate`, dept/site, `name`, status Completed/Discontinued |
| `assessments` (90) | `clientId`, `date`, dept/site, `source`, `metric`, `unit`, `value` |
| `actions` (1 initial) | Action scope and linked IDs, title, due date, priority, status, notes, created date, history |
| `sources` (7) | `name`, `method`, `status`, `lastSampleSync`, `verified=false` |

All records have stable IDs. The `meta` object includes hero client/referral/assignee IDs. Use dates as ISO date strings, interpret month prefixes without timezone conversion. Amounts are integer rupees and time is minutes. Period snapshots are simplified, not actual ledger ageing or real-time cash flow. Validate foreign keys, deduplicate by ID where required and never sum invoice values after joining one-to-many visits.

### Baseline verification values

November all: billed ₹13,80,000; target ₹17,00,000; costs ₹10,35,000; profit ₹3,45,000; 1,386 appointments (1,296 attended, 54 cancelled, 36 no-show); 1,296 / 1,800 staff hours; 128 distinct active clients; 108 leads, 72 converted; 20 eligible referrals, 8 converted, 12 open; 20 completed and 4 discontinued programmes. October has 12 eligible referrals, 6 converted, 6 open. Oct–Nov combined has 32 eligible, 14 converted, 18 open.

<!-- PAGE -->
## 10 — KPI definitions and data consistency

These definitions are explicitly simplified demo rules, not final accounting or clinical KPI definitions. Document them in tooltips or a “How calculated” popover. Display ratios to one decimal if non-integer and full precision for calculations.

| Metric | Formula / filter rule |
|---|---|
| Revenue | Sum `netAmount` of invoices with invoice date in selected months and matching department/site; labelled billed revenue, net of tax, not cash received |
| Target | Sum scoped `targets.amount` by month; achievement = revenue ÷ target × 100; gap = target − revenue (negative is above target) |
| Operating expenses / profit | Sum scoped `expenses.amount`; profit = billed revenue − allocated costs; margin = profit ÷ revenue × 100; illustrative only |
| Collections / outstanding | Sum `paidByPeriodEnd`; outstanding = sum(netAmount − paidByPeriodEnd) for period invoices. Not organisation-wide debtor ageing; no dated payment ledger exists |
| Active clients | Distinct `clientId` in scoped Attended appointments, not sum of department-level distinct counts |
| Lead conversion | Count converted lead rows ÷ total scoped lead rows by `date`; not unique-client conversion |
| Referral conversion | Cohort by `eligibleDate`, destination dept/site; converted if `convertedDate` exists and is on/before selected period end; open otherwise. Count eligible records, converted and open; show unique client rows in supplied cohort |
| Programme completion | Completed ÷ (Completed + Discontinued), grouped by `endDate` and programme dept/site; no clinical outcome inference |
| Staff utilisation | Sum attended appointment `durationMinutes` ÷ sum `staffAvailableMinutes`; join staff IDs and apply identical month/site/dept scope |
| Room / equipment utilisation | Same attended duration grouped by room/equipment ID ÷ matching available minutes; exclude null equipment; use capacity rows once per resource/month |
| Appointment outcomes | Count scoped appointment rows by status; no-show rate = no-show ÷ all appointments; no scheduling conflict or demand forecasting logic |
| Revenue contribution | Sum scoped invoice `netAmount` by `staffId`; no attribution based on appointment joins |
| Assessment comparison | Same client + source + metric + unit; latest minus prior value; display absolute change and dates, no clinical judgement |
| Action counts | Count persisted actions by status, scoped by destination dept/site; ignore report period as labelled |

### Filter and reconciliation rules

- Scope by the fact record's department/site, not client's home site. Referral uses destination; programmes use recorded origin. For group filters expand location type to matching IDs. Month presets use full calendar months. Combined period distinct clients are recomputed, ratios are weighted; never average percentages or sum monthly unique clients.
- All-scope department totals equal dashboard monetary totals, drill-down rows equal displayed counts, report export matches filtered dataset. Local action updates affect only action counts and linked badges; source records are immutable.
- Empty denominators show “— / Not available”; zero records show a helpful empty state. Do not imply missing data is zero business activity. No cross-filter unsupported clinical metrics; client profile explicitly all-history and linked selection highlighted.

<!-- PAGE -->
## 11 — Technical build instructions & acceptance tests

### Implementation approach (agent instructions)

Use React + TypeScript + Vite, Tailwind CSS or equivalent design tokens, Recharts or equivalent accessible chart library, and client-side routing. This is a suggested stack for fast prototype delivery, not the production architecture. Prefer hash routing for simple static hosting unless SPA fallback is configured; route paths in this brief describe logical routes. Use local JSON import, typed models, a shared filter/query-state layer and reusable KPI, chart, table, drawer, alert and action form components. Keep selector logic separate from UI. No external network, paid dependencies, server, secrets, authentication or live clinical data. Fonts/icons should have reliable local/system fallbacks.

Build order: (1) load/validate seed and calculate selectors; (2) app shell and routing; (3) S01–S05 core journey; (4) S06/S07 analytics; (5) S08/S09 plus action persistence; (6) polish, tests, demo rehearsal. Prioritise completing the main journey over adding decorative pages. Deliver source project, README with setup/build/static deploy commands, seed JSON, and test results. `npm install`, `npm run dev`, `npm run build` must work in the supplied project. Do not claim tests passed unless run.

### Acceptance criteria (must pass)

| ID | Test and expected outcome |
|---|---|
| AC01 | App starts at S01 with fixed November/all scope. KPI results match `expectedDefault` and derived formulas; no runtime or console errors. |
| AC02 | Revenue KPI opens S07 Revenue; invoice details reconcile to ₹13.80L; switch Oct = ₹12.42L; switch back restores baseline. |
| AC03 | Click PER bar or alert → S03, same period/site. Revenue ₹2.80L, target ₹4.50L, utilisation 54%, 12 open referrals. |
| AC04 | Click 12 opportunities → S04; exactly 12 matching rows, searchable and pageable. Change to converted → 8; all eligible → 20. |
| AC05 | Open PQ-1001 → S05; correct visits, linked programme/referral, source badges and ₹6,889 outstanding; Back returns same filtered list. |
| AC06 | Submit hero follow-up → one action, linked badge, assignee Priya Mehta. Cancel adds none; duplicate creation blocked; refresh preserves record. |
| AC07 | S09 shows new action plus initial recovery action in unfiltered view. Open → In progress → Completed works; 12 open referrals unchanged. |
| AC08 | S06 PER: 162/300 staff hours (54%), room 162/360 (45%), equipment 162/300 (54%); row drill-downs reconcile. |
| AC09 | Change scope to L2 + PER, November: 7 eligible, 3 converted, 4 open; no unrelated L4 referral rows. All analytics scope persists on drill-down. |
| AC10 | Oct–Nov combined: 32 eligible, 14 converted, 18 open; active-client distinct count and weighted ratios recomputed. |
| AC11 | All seven S07 reports render; chart clicks, filters, sort, client links and actual CSV downloads work. Export values reconcile; no dummy buttons. |
| AC12 | S08 shows all seven sources as simulated; delayed VO2 sample shown; no external requests. Empty/invalid scope and unknown route recover safely. |
| AC13 | Keyboard navigation, contrast, desktop/tablet/mobile layouts and table overflow checked. Reset demo restores seed, filters and original action. |

<!-- PAGE -->
## 12 — Client demo script & final delivery checklist

### Demonstration (approximately 6–8 minutes)

| Time | Presenter action / narrative |
|---|---|
| 0:00–0:45 | S01: “One view of all business verticals, including your existing ecosystem.” Show revenue ₹13.80L, 81.2% target and utilisation. Explain that this is synthetic demonstration data. |
| 0:45–1:30 | S02: Compare six verticals; show Performance Lab below target. Click department or return to dashboard and click alert. |
| 1:30–2:15 | S03: ₹1.70L shortfall, 54% utilisation. Click coach utilisation to S06, show hours and staff drill-down, return to S03. “The numbers indicate where to investigate, not a proven cause.” |
| 2:15–3:00 | Click “Investigate 12 open referral opportunities” → S04. Show 20 eligible, 8 converted and 12 open; open the first client. |
| 3:00–4:00 | S05: Show physiotherapy visits, programme completion, assessment comparisons, billing and proposed source labels; explain consolidated profile without duplicate entry. |
| 4:00–4:45 | Assign follow-up to Priya Mehta, due 3 Dec, High priority. Save locally, open S09. Show ownership and history. Move action to In progress. Explain it is not a conversion. |
| 4:45–6:15 | S07: Open Revenue, clear department/site scope, compare Nov and Oct, drill into invoices, export CSV. Briefly show Profitability or Outstanding report. Demonstrate location filters and report links. |
| 6:15–7:00 | S08: Explain retain/integrate/build approach; show delayed source snapshot and proposed connections. Close on S01 or S07: “Identify the issue, understand the evidence, assign accountability.” |

### Before handing the prototype to the presenter

- Run acceptance checks; verify all routes directly and through the storyline. Reset demo state; no action assigned yet, November/all scope, dashboard landing.
- Test at 1440 × 900 and 1280 × 720, and narrow mobile layout. Ensure charts, tooltips, drawers and dialogs are legible; no horizontal page overflow. Verify export works offline and browser reload retains actions.
- Provide clear README, source code and static build output; a hosted URL is optional and depends on available hosting. Do not use actual patient information in a shared demo.
- Capture known limitations, failed tests and any design departures in README. Distinguish prototype capability from production commitments. Do not add unspecified features at the cost of the core flow.

### Decisions for later discovery (not blockers for the prototype)

Confirm actual vendor APIs/exports, subscriptions, site and department structure, source ownership, KPI definitions, referral eligibility criteria, cost allocation, data access/consent, assessment metric semantics, and action ownership/escalation. Production security, privacy, audit, integrations and workflow validation remain separate work. The prototype is a pre-sales demonstration, not a validated product or final SRS.

**Success:** The founder can see what happened, explore why it may have happened, assign responsibility and access the evidence in detailed reports. The agent should stop once that experience works reliably; do not expand into a full operational platform.
