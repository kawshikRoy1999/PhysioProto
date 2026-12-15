import { ChangeDetectionStrategy, Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { DATA } from '../../core/data/dataset';
import { DepartmentId } from '../../core/data/models';
import { packageRows } from '../../core/selectors/opportunities';
import { athleteSeries, AthleteSeries } from '../../core/selectors/performance-lab';
import { partnerSummary } from '../../core/selectors/partner';
import { FilterService } from '../../core/state/filter.service';
import { formatDate, formatPct } from '../../core/utils/format';
import { ChartSeries, SHARED, TabDef } from '../../shared';

type Persona = 'transition' | 'rehab' | 'sport';
const PERSONAS: { id: Persona; label: string }[] = [{ id: 'rehab', label: 'In rehabilitation' }, { id: 'sport', label: 'Athlete in training' }, { id: 'transition', label: 'Moving to sport' }];

/** S13: two ideas for later, drawn with demo data. Read only: no sign-in, no booking, no payment. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-experiences',
  imports: [...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header title="Future previews" subtitle="Two ideas for a later phase, shown with demo data."
      [crumbs]="[{ label: 'Command Centre', link: ['/dashboard'], query: f.params() }, { label: 'Future previews' }]"><pq-status status="Planned" label="Preview only, not built" /></pq-page-header>
    <pq-tabs [tabs]="tabs" [active]="tab()" (activeChange)="f.setLocal({ tab: $event === 'patient' ? null : $event }, false)" label="Previews" />

    <div class="mt-4" role="tabpanel" [attr.aria-labelledby]="'tab-' + tab()">
      @if (tab() === 'patient') {
        <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_390px] xl:gap-10">
          <section class="order-2 lg:order-1" aria-labelledby="pv-h">
            <h2 id="pv-h" class="section-title !text-[16px]">What a patient could see on a phone</h2>
            <p class="mt-1 max-w-xl text-[13.5px] leading-[21px] text-muted">The patient sees their own programme, visits, shared reports and the next step that a practitioner has approved. Choose a patient:</p>
            <div class="pq-seg mt-3 max-w-full overflow-x-auto" role="group" aria-label="Example patient">@for (p of personas; track p.id) { <fluent-button type="button" size="small" [attr.appearance]="persona() === p.id ? 'primary' : 'subtle'" [attr.aria-pressed]="persona() === p.id" (click)="f.setLocal({ persona: p.id })">{{ p.label }}</fluent-button> }</div>
            <div class="mt-6 grid max-w-2xl gap-x-8 gap-y-5 border-t border-line pt-5 sm:grid-cols-2">
              <div><h3 class="text-[13.5px] text-coal">Shown to the patient</h3><ul class="mt-1.5 list-disc space-y-1 pl-4 text-[13px] text-ink"><li>Sessions done and left</li><li>The next visits</li><li>Reports a practitioner has shared</li><li>One approved next step</li></ul></div>
              <div><h3 class="text-[13.5px] text-coal">Kept out on purpose</h3><ul class="mt-1.5 list-disc space-y-1 pl-4 text-[13px] text-ink"><li>Clinical notes and diagnoses</li><li>Advice created by software</li><li>Recommendations waiting for review</li><li>Booking and payment</li></ul></div>
            </div>
            <p class="mt-5 max-w-2xl text-[12.5px] text-muted">Before building this, agree on sign-in, consent, who may share a report and how long data is kept.</p>
          </section>

          <section class="order-1 mx-auto w-full max-w-[390px] overflow-hidden rounded-xl border border-line-strong bg-white lg:order-2" aria-label="Phone preview" data-testid="patient-preview">
            <header class="bg-ink px-5 py-4 text-white"><p class="text-[12px] opacity-80">PhysioQinesis · preview</p><p class="mt-0.5 font-[family-name:var(--font-heading)] text-[19px] font-bold">Hello, {{ view().first }}</p></header>
            <div class="divide-y divide-line">
              <div class="px-5 py-4">
                <h3 class="text-[13px] text-muted">Your programme</h3>
                <p class="mt-0.5 text-[15px] font-semibold text-coal">{{ view().programme }}</p>
                @if (view().pack; as k) {
                  <pq-target-bar class="mt-2.5 block" [ratio]="k.utilisation" [label]="k.used + ' of ' + k.sessionsTotal + ' sessions done'" />
                  <p class="mt-1.5 flex justify-between text-[13px] text-ink tnum"><span>{{ k.used }} done</span><span>{{ k.left }} left</span></p>
                } @else { <p class="mt-1 text-[13px] text-ink">{{ view().status }}</p> }
              </div>
              <div class="px-5 py-4"><h3 class="text-[13px] text-muted">Next visits</h3>
                @for (v of view().next; track v.id) { <p class="mt-1.5 flex justify-between gap-3 text-[13.5px]"><span class="font-medium text-coal">{{ d(v.date) }}, {{ v.startHour }}:00</span><span class="text-right text-muted">{{ ln(v.locationId) }}</span></p> }
                @empty { <p class="mt-1 text-[13px] text-ink">No visit is booked.</p> }
              </div>
              @if (view().series; as s) {
                <div class="px-5 py-4"><h3 class="text-[13px] text-muted">Your results: {{ s.metric.toLowerCase() }} ({{ s.unit }})</h3>
                  <pq-chart type="line" [labels]="labels(s)" [series]="chart(s)" format="number" [legend]="false" [clickable]="false" [fitAxis]="true" [height]="120" [ariaLabel]="s.metric + ' over time'" />
                </div>
              }
              <div class="px-5 py-4"><h3 class="text-[13px] text-muted">Shared reports</h3>
                @for (r of view().reports; track r.date) { <p class="mt-1.5 flex items-center justify-between gap-3 text-[13.5px]"><span class="text-coal">Test summary</span><span class="text-muted tnum">{{ d(r.date) }}</span></p> }
                @empty { <p class="mt-1 text-[13px] text-ink">Nothing has been shared yet.</p> }
              </div>
              <div class="bg-brand-50 px-5 py-4"><h3 class="text-[13px] text-muted">Next step</h3><p class="mt-1 text-[14px] leading-[21px] text-coal">{{ view().note?.text ?? 'Your practitioner will add the next step.' }}</p>
                @if (view().note; as n) { <p class="mt-1.5 text-[12px] text-muted">Approved by {{ staff(n.staffId) }}, {{ d(n.date) }}</p> }
              </div>
            </div>
          </section>
        </div>
      } @else {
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
    </div>
  `,
})
export class ExperiencesPage {
  readonly f = inject(FilterService);
  readonly personas = PERSONAS;
  readonly tabs: TabDef[] = [{ id: 'patient', label: 'For patients' }, { id: 'partner', label: 'For partner academies' }];
  readonly tab = computed(() => (this.f.param('tab') === 'partner' ? 'partner' : 'patient'));
  readonly persona = computed<Persona>(() => PERSONAS.find(p => p.id === this.f.param('persona'))?.id ?? 'rehab');
  private readonly packs = packageRows(DATA, this.f.scopeWith({ period: '2026-11', location: 'all', department: 'all' }));
  readonly view = computed(() => {
    const id = DATA.x.previewPersonas[this.persona()], c = DATA.clientById.get(id)!, pack = this.packs.find(p => p.clientId === id) ?? null;
    const prog = DATA.programmes.filter(p => p.clientId === id).sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
    const tests = athleteSeries(DATA, id).filter(s => s.points.length > 1);
    return {
      first: c.name.startsWith('Demo') ? c.name : c.name.split(' ')[0], pack, programme: pack?.name ?? prog?.name ?? 'No programme', status: prog ? `${prog.status} on ${formatDate(prog.endDate)}` : '',
      next: DATA.x.upcoming.filter(v => v.clientId === id).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 2), series: tests[0] ?? null,
      reports: [...new Set(DATA.x.deviceTests.filter(t => t.clientId === id).map(t => t.date))].sort().reverse().slice(0, 2).map(date => ({ date })),
      note: DATA.x.careNotes.find(n => n.clientId === id) ?? null,
    };
  });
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
  dn(id: string) { return DATA.departmentById.get(id as DepartmentId)?.name ?? id; }
  ln(id: string) { return DATA.locationById.get(id)?.name ?? id; }
  staff(id: string) { return DATA.staffById.get(id)?.name ?? id; }
}
