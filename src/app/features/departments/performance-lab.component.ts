import { ChangeDetectionStrategy, Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { labAthletes, labSummary, reassessments, ReassessmentRow } from '../../core/selectors/performance-lab';
import { FilterService } from '../../core/state/filter.service';
import { formatDate, formatHours, formatINR, formatPct } from '../../core/utils/format';
import { Column, SHARED, SelectOption } from '../../shared';
import { AthleteProgressComponent } from './athlete-progress.component';

type Lab = ReturnType<typeof labSummary>;

/** Department detail → Performance Lab: tests, equipment, reassessments and one athlete's results over time. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-performance-lab',
  imports: [RouterLink, AthleteProgressComponent, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card mt-4 overflow-hidden" aria-labelledby="lab-h" data-testid="performance-lab">
      <header class="border-b border-line px-5 py-3"><h2 id="lab-h" class="section-title">Assessments and equipment</h2><p class="text-[12.5px] text-muted">Tests recorded by VALD, VO2 Master and OVR in {{ f.scope().periodDef.label }}. Imported sample data.</p></header>
      <dl class="grid grid-cols-2 gap-px bg-white sm:grid-cols-3 xl:grid-cols-5">
        @for (k of kpis(); track k.label) { <div class="drawer-stat bg-white !px-5 shadow-[0_0_0_1px_var(--color-line)]"><dt class="drawer-stat-label">{{ k.label }}</dt><dd class="drawer-stat-value">{{ k.value }}</dd><dd class="drawer-stat-sub">{{ k.sub }}</dd></div> }
      </dl>
      <div class="grid gap-5 border-t border-line p-5 xl:grid-cols-2">
        <div class="min-w-0"><h3 class="mb-2 text-[13px] text-coal">By type of test</h3>
          <pq-data-table [rows]="lab().bySource" [columns]="sourceCols" [dense]="true" caption="Tests by type" [clickable]="true" [rowLabel]="sourceLabel" (rowClick)="openReport()">
            <ng-template pqCell="label" let-r><span class="font-medium text-coal">{{ r.label }}</span></ng-template>
          </pq-data-table></div>
        <div class="min-w-0"><h3 class="mb-2 text-[13px] text-coal">By equipment</h3>
          <pq-data-table [rows]="lab().equipment" [columns]="equipCols" [dense]="true" caption="Equipment" [clickable]="true" [rowLabel]="equipLabel" (rowClick)="openEquipment($event.resourceId)" emptyTitle="No equipment at this location" /></div>
      </div>
    </section>

    <section class="card mt-4" aria-labelledby="ath-h" data-testid="athlete-progress">
      <header class="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <div><h2 id="ath-h" class="section-title">One athlete over time</h2><p class="text-[12.5px] text-muted">Compare the same test on different dates.</p></div>
        <div class="flex items-center gap-2">
          @if (athlete()) { <a class="pq-more" [routerLink]="['/patients', athlete()]" [queryParams]="f.params({ section: 'assessments' })">Open profile</a> }
          <pq-select class="w-[230px]" ariaLabel="Athlete" [options]="athleteOptions()" [value]="athlete()" (valueChange)="f.setLocal({ athlete: $any($event) })" />
        </div>
      </header>
      <div class="p-5">@if (athlete(); as id) { <pq-athlete-progress [clientId]="id" /> } @else { <pq-empty icon="activity" title="No athletes tested at this location" /> }</div>
    </section>

    <pq-panel class="mt-4 block" title="Reassessments" [subtitle]="due().overdue + ' overdue and ' + due().soon + ' due within three weeks of 30 Nov 2026. Next test = last test + ' + interval + ' days.'">
      <pq-data-table [rows]="rows()" [columns]="reCols" [dense]="true" [pageSize]="8" [clickable]="true" [searchable]="true" [searchText]="reSearch" searchPlaceholder="Search athlete…" caption="Reassessments" countNoun="tests" exportName="reassessments" [rowLabel]="reLabel" (rowClick)="open($event.clientId)" emptyTitle="No tests recorded at this location">
        <ng-template pqCell="state" let-r><pq-status size="sm" [status]="r.state" /></ng-template>
      </pq-data-table>
    </pq-panel>
  `,
})
export class PerformanceLabComponent {
  readonly f = inject(FilterService);
  private router = inject(Router);
  readonly interval = DATA.x.rules.reassessmentIntervalDays;
  readonly lab = computed(() => labSummary(DATA, this.f.scope()));
  readonly rows = computed(() => reassessments(DATA, this.f.scope()));
  readonly due = computed(() => ({ overdue: this.rows().filter(r => r.state === 'Overdue').length, soon: this.rows().filter(r => r.state === 'Due soon').length }));
  readonly kpis = computed(() => {
    const l = this.lab();
    return [
      { label: 'Tests', value: String(l.tests), sub: `${l.athletes} athletes` },
      { label: 'Tested more than once', value: formatPct(l.repeatRate), sub: `${l.repeated} of ${l.athletes} athletes` },
      { label: 'Billed for assessments', value: formatINR(l.assessmentRevenue), sub: `${formatPct(l.billed ? l.assessmentRevenue / l.billed : null)} of lab revenue` },
      { label: 'Billed for training', value: formatINR(l.otherRevenue), sub: 'Sessions and programmes' },
      { label: 'Coaches', value: String(l.coaches.length), sub: l.coaches.length ? `${formatPct(Math.min(...l.coaches.map(c => c.utilisation ?? 1)))} lowest use of time` : 'None at this location' },
    ];
  });
  private athletes = computed(() => labAthletes(DATA, this.f.scope()));
  readonly athlete = computed(() => { const a = this.athletes(), id = this.f.param('athlete'); return a.find(x => x.clientId === id)?.clientId ?? [...a].sort((x, y) => y.sources.length - x.sources.length || y.dates - x.dates)[0]?.clientId ?? null; });
  readonly athleteOptions = computed<SelectOption<string>[]>(() => this.athletes().map(a => ({ value: a.clientId, label: a.name })));

  readonly sourceCols: Column<Lab['bySource'][number]>[] = [
    { key: 'label', label: 'Type', value: r => r.label, wrap: true }, { key: 'tests', label: 'Tests', align: 'right', value: r => r.tests, total: rows => String(rows.reduce((a, r) => a + r.tests, 0)) },
    { key: 'athletes', label: 'Athletes', align: 'right', value: r => r.athletes }, { key: 'rev', label: 'Billed', align: 'right', value: r => r.revenue, display: r => formatINR(r.revenue), total: rows => formatINR(rows.reduce((a, r) => a + r.revenue, 0)) },
  ];
  readonly equipCols: Column<Lab['equipment'][number]>[] = [
    { key: 'label', label: 'Equipment', value: r => r.label, wrap: true }, { key: 'used', label: 'Used', align: 'right', value: r => r.attendedMinutes, display: r => `${formatHours(r.attendedMinutes)} of ${formatHours(r.availableMinutes)}` },
    { key: 'util', label: 'Share', align: 'right', value: r => r.utilisation, display: r => formatPct(r.utilisation) }, { key: 'rev', label: 'Billed', align: 'right', value: r => r.revenue, display: r => formatINR(r.revenue) },
  ];
  readonly reCols: Column<ReassessmentRow>[] = [
    { key: 'name', label: 'Athlete', value: r => r.clientName }, { key: 'source', label: 'Device', value: r => r.source }, { key: 'place', label: 'Location', value: r => DATA.locationById.get(r.locationId)?.name ?? '', hideSm: true },
    { key: 'last', label: 'Last test', value: r => r.lastDate, display: r => formatDate(r.lastDate), hideSm: true }, { key: 'due', label: 'Next test due', value: r => r.dueDate, display: r => formatDate(r.dueDate) }, { key: 'state', label: 'Status', value: r => r.state },
  ];
  readonly reSearch = (r: ReassessmentRow) => `${r.clientName} ${r.clientId} ${r.source}`;
  readonly reLabel = (r: ReassessmentRow) => `Open profile of ${r.clientName}`;
  readonly sourceLabel = (r: { label: string }) => `Open the assessment report, ${r.label}`;
  readonly equipLabel = (r: { label: string }) => `Open ${r.label}`;

  open(id: string) { this.router.navigate(['/patients', id], { queryParams: this.f.params({ section: 'assessments' }) }); }
  openReport() { this.router.navigate(['/reports', 'assessments'], { queryParams: this.f.params({ department: 'PER' }) }); }
  openEquipment(id: string) { this.router.navigate(['/utilisation'], { queryParams: this.f.params({ department: 'PER', tab: 'equipment', resourceId: id }) }); }
}
