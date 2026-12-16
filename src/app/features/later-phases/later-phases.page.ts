import { ChangeDetectionStrategy, Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { packageRows } from '../../core/selectors/opportunities';
import { partnerSummary } from '../../core/selectors/partner';
import { athleteSeries, AthleteSeries } from '../../core/selectors/performance-lab';
import { FilterService } from '../../core/state/filter.service';
import { formatDate, formatPct } from '../../core/utils/format';
import { ChartSeries, SHARED } from '../../shared';

interface Step { title: string; text: string; link?: string[]; query?: Record<string, string>; linkLabel?: string; }
const PHASES: { id: string; when: string; title: string; text: string; steps: Step[] }[] = [
  { id: 'now', when: 'Now', title: 'Agree on the picture', text: 'What this prototype shows, with demo data.', steps: [
    { title: 'Find the reason behind a number', text: 'From the business to a department, a patient and an action.', link: ['/dashboard'], linkLabel: 'Open Business Overview' },
    { title: 'Agree on definitions', text: 'Targets, prices and rules are examples until the team confirms them.' },
  ] },
  { id: 'next', when: 'Next', title: 'Connect and go live', text: 'One unit first, then the others.', steps: [
    { title: 'Bring in the real data', text: 'System by system, starting with the open questions.', link: ['/integrations'], query: { tab: 'options' }, linkLabel: 'Open the options' },
    { title: 'Sign-in and access by role', text: 'Each person sees only what their work needs.' },
    { title: 'Daily roster', text: 'So busy and free hours use the real timetable.' },
  ] },
  { id: 'later', when: 'Later', title: 'Open it to others', text: 'Two ideas, only after consent and sign-in are settled.', steps: [
    { title: 'A progress page for patients', text: 'Their programme, next visits and shared results.', link: ['/later-phases'], query: { view: 'patient' }, linkLabel: 'See the idea' },
    { title: 'A group report for academies', text: 'Averages of athletes who agreed. No single results.', link: ['/later-phases'], query: { view: 'academy' }, linkLabel: 'See the idea' },
  ] },
];

/** S13: a proposed order of work. The two ideas for later open from it and are read only. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-later-phases',
  imports: [RouterLink, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header [title]="title()" [subtitle]="view() ? 'An idea for a later phase, shown with demo data.' : 'A proposed order of work. Scope and dates are agreed together.'" [crumbs]="crumbs()">
      <pq-status status="Planned" [label]="view() ? 'Idea only, not built' : 'Proposal'" />
    </pq-page-header>

    @switch (view()) {
      @case ('patient') {
        <section class="card mx-auto max-w-[920px] overflow-hidden" aria-labelledby="pt-h" data-testid="patient-preview">
          <header class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line px-5 py-3.5"><h2 id="pt-h" class="section-title !text-[16px]">{{ patient.programme }}</h2><p class="text-[13px] text-muted">{{ patient.name }}</p></header>
          <div class="grid md:grid-cols-2">
            <div class="divide-y divide-line md:border-r md:border-line">
              @if (patient.pack; as k) {
                <div class="px-5 py-4"><h3 class="text-[13.5px] text-coal">Sessions</h3><p class="mt-1 text-[13.5px] text-ink tnum">{{ k.used }} of {{ k.sessionsTotal }} done, {{ k.left }} left</p></div>
              }
              <div class="px-5 py-4"><h3 class="text-[13.5px] text-coal">Booked visits</h3>
                @for (v of patient.next; track v.id) { <p class="mt-1.5 flex justify-between gap-3 text-[13.5px]"><span class="text-ink tnum">{{ d(v.date) }}, {{ v.startHour }}:00</span><span class="text-right text-muted">{{ ln(v.locationId) }}</span></p> }
                @empty { <p class="mt-1 text-[13px] text-muted">No visit is booked.</p> }
              </div>
              <div class="px-5 py-4"><h3 class="text-[13.5px] text-coal">From your practitioner</h3><p class="mt-1 text-[13.5px] leading-[20px] text-ink">{{ patient.note?.text ?? 'Nothing has been shared yet.' }}</p>
                @if (patient.note; as n) { <p class="mt-1 text-[12.5px] text-muted">Approved by {{ staff(n.staffId) }}, {{ d(n.date) }}</p> }
              </div>
            </div>
            <div class="divide-y divide-line border-t border-line md:border-t-0">
              @if (patient.series; as s) {
                <div class="px-5 py-4"><h3 class="text-[13.5px] text-coal">{{ s.metric }} ({{ s.unit }})</h3><pq-chart type="line" [labels]="labels(s)" [series]="chart(s)" format="number" [legend]="false" [clickable]="false" [fitAxis]="true" [height]="150" [ariaLabel]="s.metric + ' over time'" /></div>
              }
              <div class="px-5 py-4"><h3 class="text-[13.5px] text-coal">Shared test summaries</h3>@for (r of patient.reports; track r) { <p class="mt-1.5 text-[13.5px] text-ink tnum">{{ d(r) }}</p> } @empty { <p class="mt-1 text-[13px] text-muted">None yet.</p> }</div>
            </div>
          </div>
          <footer class="border-t border-line bg-canvas px-5 py-3 text-[12.5px] leading-[19px] text-muted">Kept out on purpose: clinical notes, diagnoses, advice written by software, recommendations still waiting for review, booking and payment. Before building this, agree on sign-in, consent and how long data is kept.</footer>
        </section>
      }
      @case ('academy') {
        <section class="card overflow-hidden" aria-labelledby="pa-h" data-testid="partner-preview">
          <header class="border-b border-line px-5 py-3.5"><h2 id="pa-h" class="section-title !text-[16px]">{{ partner().name }}</h2><p class="text-[12.5px] text-muted">What a partner academy could see about its own athletes. Progress appears only for athletes who agreed to share it.</p></header>
          <dl class="grid grid-cols-2 gap-px bg-white md:grid-cols-5">@for (k of partnerKpis(); track k.label) { <div class="drawer-stat bg-white !px-5 shadow-[0_0_0_1px_var(--color-line)]"><dt class="drawer-stat-label">{{ k.label }}</dt><dd class="drawer-stat-value">{{ k.value }}</dd><dd class="drawer-stat-sub">{{ k.sub }}</dd></div> }</dl>
          <div class="grid gap-x-8 gap-y-6 border-t border-line p-5 lg:grid-cols-2">
            <div class="min-w-0"><h3 class="text-[13.5px] text-coal">Group progress</h3><p class="mb-2 text-[12.5px] text-muted">Average of athletes tested on both dates. Each measure stays in its own unit.</p>
              <div class="overflow-x-auto"><table class="tbl w-full"><caption class="sr-only">Group progress by measure</caption><thead><tr><th scope="col">Measure</th><th scope="col" class="!text-right">First test</th><th scope="col" class="!text-right">Latest</th><th scope="col" class="!text-right">Athletes</th></tr></thead>
                <tbody>@for (m of partner().progress; track m.metric) { <tr><td class="!whitespace-normal">{{ m.metric }} <span class="text-muted">({{ m.unit }})</span></td><td class="!text-right tnum">{{ m.first }}</td><td class="!text-right font-semibold tnum text-coal">{{ m.latest }}</td><td class="!text-right tnum">{{ m.athletes }}</td></tr> }</tbody></table></div>
            </div>
            <div class="min-w-0"><h3 class="text-[13.5px] text-coal">Sessions attended by month</h3><p class="mb-2 text-[12.5px] text-muted">Visits of registered athletes at {{ partner().name }}.</p>
              <pq-chart [labels]="partner().months" [series]="visits()" format="number" [legend]="false" [clickable]="false" [height]="210" ariaLabel="Sessions attended by month" /></div>
          </div>
          <footer class="border-t border-line bg-canvas px-5 py-3 text-[12.5px] leading-[19px] text-muted">The academy never sees injuries, clinical notes, invoices or results of a single athlete. Averages are hidden when fewer than five athletes were tested.</footer>
        </section>
      }
      @default {
        <ol class="grid gap-4 lg:grid-cols-3" data-testid="phases">
          @for (p of phases; track p.id) {
            <li class="card flex flex-col overflow-hidden" [attr.data-phase]="p.id">
              <header [class]="'border-t-[3px] px-5 pb-3 pt-3.5 ' + (p.id === 'now' ? 'border-t-brand' : p.id === 'next' ? 'border-t-coal' : 'border-t-line-strong')"><p class="text-[12.5px] font-medium text-brand-600">{{ p.when }}</p><h2 class="section-title !text-[16px]">{{ p.title }}</h2><p class="mt-0.5 text-[12.5px] text-muted">{{ p.text }}</p></header>
              <ul class="divide-y divide-line border-t border-line">
                @for (s of p.steps; track s.title) {
                  <li class="px-5 py-3.5"><h3 class="text-[13.5px] text-coal">{{ s.title }}</h3><p class="mt-0.5 text-[13px] leading-[19px] text-muted">{{ s.text }}</p>
                    @if (s.link) { <a class="pq-more mt-1.5 !px-0" [routerLink]="s.link" [queryParams]="f.params(s.query ?? {})">{{ s.linkLabel }} <pq-icon name="arrow-right" [size]="14" /></a> }</li>
                }
              </ul>
            </li>
          }
        </ol>
      }
    }
  `,
})
export class LaterPhasesPage {
  readonly f = inject(FilterService);
  readonly phases = PHASES;
  readonly view = computed(() => { const v = this.f.param('view'); return v === 'patient' || v === 'academy' ? v : null; });
  readonly title = computed(() => { const v = this.view(); return v === 'patient' ? 'A progress page for patients' : v === 'academy' ? 'A group report for academies' : 'Later phases'; });
  readonly crumbs = computed(() => [
    { label: 'Business Overview', link: ['/dashboard'], query: this.f.params() },
    ...(this.view() ? [{ label: 'Later phases', link: ['/later-phases'], query: this.f.params() }, { label: this.title() }] : [{ label: 'Later phases' }]),
  ]);
  /** One sample person with a running programme and repeated tests. */
  readonly patient = (() => {
    const id = DATA.x.previewPersonas.sport, pack = packageRows(DATA, this.f.scopeWith({ period: '2026-11', location: 'all', department: 'all' })).find(p => p.clientId === id) ?? null;
    return {
      name: DATA.clientById.get(id)!.name, pack, programme: pack?.name ?? 'Programme',
      next: DATA.x.upcoming.filter(v => v.clientId === id).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3),
      series: athleteSeries(DATA, id).find(s => s.points.length > 1) ?? null,
      reports: [...new Set(DATA.x.deviceTests.filter(t => t.clientId === id).map(t => t.date))].sort().reverse().slice(0, 3),
      note: DATA.x.careNotes.find(n => n.clientId === id) ?? null,
    };
  })();
  readonly partner = computed(() => partnerSummary(DATA));
  readonly partnerKpis = computed(() => {
    const p = this.partner();
    return [
      { label: 'Registered athletes', value: String(p.registered), sub: `${p.consented} agreed to share progress` },
      { label: 'Screened', value: String(p.screened), sub: `of the ${p.consented} who agreed` },
      { label: 'Tested again', value: String(p.retested), sub: `${formatPct(p.screened ? p.retested / p.screened : null)} of those screened` },
      { label: 'Took part in November', value: String(p.active), sub: `${formatPct(p.registered ? p.active / p.registered : null)} of registered` },
      { label: 'Attendance', value: formatPct(p.attendance), sub: 'Booked sessions attended, both months' },
    ];
  });
  readonly visits = computed<ChartSeries[]>(() => [{ label: 'Sessions attended', data: this.partner().visits, color: ['#f9bd9b', '#f26522'] }]);
  labels(s: AthleteSeries) { return s.points.map(p => formatDate(p.date).split(' ').slice(0, 2).join(' ')); }
  chart(s: AthleteSeries): ChartSeries[] { return [{ label: `${s.metric} (${s.unit})`, data: s.points.map(p => p.value), color: '#f26522', asLine: true }]; }
  d(iso: string) { return formatDate(iso); }
  ln(id: string) { return DATA.locationById.get(id)?.name ?? id; }
  staff(id: string) { return DATA.staffById.get(id)?.name ?? id; }
}
