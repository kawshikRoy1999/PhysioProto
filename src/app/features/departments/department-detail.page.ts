import { ChangeDetectionStrategy, Component, computed, inject, input, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { DepartmentId } from '../../core/data/models';
import * as A from '../../core/selectors/analytics';
import { DEFAULT_DUE_DATE } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { UiService } from '../../core/state/ui.service';
import { formatHours, formatINR, formatLakh, formatNumber, formatPct } from '../../core/utils/format';
import { locationLabel } from '../../core/utils/scope-label';
import { ChartSelection, ChartSeries, Column, HOW, PALETTE, SHARED, toneFor } from '../../shared';
import { PerformanceLabComponent } from './performance-lab.component';

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-department-detail',
  imports: [RouterLink, PerformanceLabComponent, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!dept()) {
      <pq-page-header title="Department not found" [crumbs]="[{ label: 'Departments', link: ['/departments'], query: q() }, { label: 'Not found' }]" />
      <pq-empty icon="alert" title="Unknown department “{{ id() }}”" message="This department isn’t in the demo dataset.">
        <a class="btn-primary mt-3" [routerLink]="['/departments']" [queryParams]="q({ department: 'all' })">View all departments</a>
      </pq-empty>
    } @else {
      <pq-page-header [title]="dept()!.name" [subtitle]="scope().periodDef.label + ' · ' + locationLabel(scope().location) + ' · sites: ' + sitesText()"
        [crumbs]="[{ label: 'Business Overview', link: ['/dashboard'], query: q({ department: 'all' }) }, { label: 'Departments', link: ['/departments'], query: q({ department: 'all' }) }, { label: dept()!.name }]"
        [backTo]="{ link: ['/departments'], query: q({ department: 'all' }) }">
        <a class="btn-secondary" [routerLink]="['/utilisation']" [queryParams]="q({ department: id() })">
          <pq-icon name="gauge" [size]="16" /> Review {{ id() === 'PER' ? 'coach' : 'staff' }} utilisation
        </a>
        <fluent-button type="button" appearance="primary" (click)="createAction()"><pq-icon slot="start" name="plus" [size]="16" /> Create management action</fluent-button>
      </pq-page-header>

      <!-- KPI strip -->
      <div class="metric-strip grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <pq-kpi label="Billed revenue" icon="wallet" [value]="lakh(fin().revenue)" [sub]="'Target ' + lakh(fin().target) + ' · ' + pct(fin().achievement)"
          [progress]="fin().achievement" [tone]="achTone()" [link]="['/reports', 'revenue']" [query]="q({ department: id() })" linkLabel="Revenue report" [how]="HOW.revenue" />
        <pq-kpi [label]="fin().gap >= 0 ? 'Gap to target' : 'Above target by'" icon="target" [value]="lakh(Math.abs(fin().gap))" [tone]="achTone()"
          [sub]="fin().gap >= 0 ? 'Shortfall vs plan — not lost revenue' : 'Revenue exceeds target'" [link]="['/reports', 'revenue']" [query]="q({ department: id(), view: 'target' })" linkLabel="Target breakdown" [how]="HOW.target" />
        <pq-kpi label="Operating profit" icon="trending" [value]="lakh(fin().profit)" [valueSuffix]="pct(fin().margin)"
          [sub]="lakh(fin().expenses) + ' allocated costs'" [link]="['/reports', 'profitability']" [query]="q({ department: id() })" linkLabel="Profitability" [how]="HOW.profit" />
        <pq-kpi label="Active patients" icon="users" [value]="num(active().length)" [sub]="'Distinct patients with attended visits'"
          [link]="['/journey']" [query]="q({ department: id(), tab: 'active' })" linkLabel="Patient list" [how]="HOW.activeClients" />
        <pq-kpi [label]="(id() === 'PER' ? 'Coach' : 'Staff') + ' utilisation'" icon="gauge" [value]="pct(util().utilisation)" [progress]="util().utilisation"
          [tone]="(util().utilisation ?? 1) < 0.65 ? 'warning' : 'normal'" [sub]="hours(util().attendedMinutes) + ' of ' + hours(util().availableMinutes)"
          [link]="['/utilisation']" [query]="q({ department: id() })" linkLabel="Staff & resources" [how]="HOW.staffUtil" />
        <pq-kpi label="Appointments attended" icon="calendar" [value]="num(appt().attended)" [valueSuffix]="'of ' + num(appt().total)"
          [sub]="appt().cancelled + ' cancelled · ' + appt().noShow + ' no-shows'" [link]="['/reports', 'appointments']" [query]="q({ department: id() })" linkLabel="Operations report" [how]="HOW.appointments" />
      </div>

      <div class="mt-4 grid gap-4 lg:grid-cols-3">
        <!-- Referral opportunities (primary CTA) -->
        <pq-panel class="lg:col-span-1" title="Referral opportunities" [subtitle]="'Cross-referrals with ' + dept()!.name + ' as destination'">
          <pq-info panel-actions title="Referral conversion" [text]="HOW.referral" />
          @if (ref().eligible) {
            <div class="grid grid-cols-3 gap-2 text-center">
              <a class="rounded-lg bg-canvas p-2.5 hover:ring-2 hover:ring-brand/30" [routerLink]="['/journey']" [queryParams]="q({ department: id(), tab: 'referrals', status: 'all' })">
                <span class="block text-[20px] font-semibold text-coal tnum">{{ ref().eligible }}</span><span class="text-[12px] text-muted">Eligible</span>
              </a>
              <a class="rounded-lg bg-ok-50 p-2.5 hover:ring-2 hover:ring-brand/30" [routerLink]="['/journey']" [queryParams]="q({ department: id(), tab: 'referrals', status: 'converted' })">
                <span class="block text-[20px] font-semibold text-ok tnum">{{ ref().converted }}</span><span class="text-[12px] text-muted">Converted · {{ pct(ref().rate) }}</span>
              </a>
              <a class="rounded-lg bg-amber-50 p-2.5 hover:ring-2 hover:ring-brand/30" [routerLink]="['/journey']" [queryParams]="q({ department: id(), tab: 'referrals', status: 'open' })">
                <span class="block text-[20px] font-semibold text-amber-ink tnum">{{ ref().open }}</span><span class="text-[12px] text-muted">Open</span>
              </a>
            </div>
            @if (ref().byReason.length) {
              <p class="eyebrow mt-4 mb-1.5">Open by illustrative reason</p>
              <ul class="space-y-1.5">
                @for (r of ref().byReason; track r.reason) {
                  <li class="grid grid-cols-[1fr_auto] items-center gap-2 text-[13px]">
                    <span>{{ r.reason }}</span><span class="font-semibold tnum">{{ r.count }}</span>
                    <span class="col-span-2 h-1.5 rounded-full bg-canvas"><pq-chart [mini]="ref().open" [height]="6" [series]="[{ label: 'Value', data: [r.count], color: PALETTE.amber }]" /></span>
                  </li>
                }
              </ul>
            }
            <p class="mt-3 text-[12px] text-muted">Filtered by destination site; originating clinic shown separately in the referral table. A possible opportunity, not proof of a revenue cause.</p>
            @if (ref().open > 0) {
              <a class="btn-primary mt-3 w-full" [routerLink]="['/journey']" [queryParams]="q({ department: id(), tab: 'referrals', status: 'open' })">
                Investigate {{ ref().open }} open referral opportunit{{ ref().open === 1 ? 'y' : 'ies' }} <pq-icon name="arrow-right" [size]="16" />
              </a>
            } @else {
              <a class="btn-secondary mt-3 w-full" [routerLink]="['/journey']" [queryParams]="q({ department: id(), tab: 'referrals', status: 'all' })">View {{ ref().eligible }} referrals</a>
            }
          } @else {
            <pq-empty title="No referrals to this department in scope" message="No eligible cross-referral records have this department and site as destination for the selected period." />
          }
        </pq-panel>

        <!-- Revenue vs target & costs -->
        <pq-panel class="lg:col-span-2" title="Revenue, target and costs by month" subtitle="Click a month to see its invoices.">
          <pq-chart [labels]="finChart().labels" [series]="finChart().series" format="lakh" [height]="250"
            ariaLabel="Department revenue, target, allocated costs and operating profit by month" (select)="openMonth($event)" />
        </pq-panel>
      </div>

      @if (id() === 'PER') { <pq-performance-lab /> }

      <pq-panel class="mt-4 block" [title]="(id() === 'PER' ? 'Coach' : 'Employee') + ' capacity'" subtitle="Hours available vs hours used. Click a person for details.">
        <pq-data-table [rows]="staff()" [columns]="staffCols" [rowKey]="staffKey" [clickable]="true" caption="Employee capacity" [rowLabel]="staffLabel" (rowClick)="openStaff($event)"
          emptyTitle="No staff capacity data" emptyText="No capacity rows for this department in scope.">
          <ng-template pqCell="name" let-r>
            <span class="block sm:whitespace-nowrap font-medium text-coal">{{ r.name }}</span><span class="block sm:whitespace-nowrap text-[12.5px] text-muted">{{ r.role }} · {{ locName(r.locationId) }}</span>
          </ng-template>
          <ng-template pqCell="utilisation" let-r>
            @if ((r.utilisation ?? 1) < 0.65) {
              <span class="inline-flex items-center gap-1.5 tnum font-medium text-amber-ink" title="Below the 65% threshold"><span class="size-2 rounded-full bg-amber" aria-hidden="true"></span><span class="sr-only">Below threshold:</span>{{ pct(r.utilisation) }}</span>
            } @else { <span class="tnum font-medium">{{ pct(r.utilisation) }}</span> }
          </ng-template>
        </pq-data-table>
      </pq-panel>

      <div class="mt-4 grid gap-4 lg:grid-cols-3">
        <pq-panel class="lg:col-span-2" title="Site breakdown" subtitle="Click a site for its revenue report">
          <pq-data-table [rows]="sites()" [columns]="siteCols" [rowKey]="siteKey" [clickable]="true" caption="Site breakdown" [rowLabel]="siteLabel" (rowClick)="openSite($event)"
            emptyTitle="No site activity" emptyText="No invoices, targets or capacity for this department at the selected sites.">
            <ng-template pqCell="name" let-r>
              <span class="sm:whitespace-nowrap font-medium text-coal">{{ r.name }}</span>
              <span class="ml-2 text-[12px] text-muted">{{ r.type === 'Owned' ? 'Owned' : 'Collaboration' }}</span>
            </ng-template>
          </pq-data-table>
        </pq-panel>

        <pq-panel title="Appointments & records" subtitle="Click a figure to open the matching list">
          @if (appt().total) {
            <div class="grid grid-cols-3 gap-2">
              @for (o of outcomes(); track o.label; let i = $index) {
                <button type="button" class="rounded-lg border border-line px-3 py-2.5 text-left hover:border-brand hover:bg-brand-50/40" (click)="openStatus({ index: i, datasetIndex: 0, label: o.label })">
                  <span class="block text-[18px] font-semibold tnum text-coal">{{ num(o.n) }}</span>
                  <span class="flex items-center gap-1.5 text-[12.5px] text-muted"><span [class]="'size-2 rounded-full ' + o.dot" aria-hidden="true"></span>{{ o.label }}</span>
                </button>
              }
            </div>
            <p class="mt-2 text-[12.5px] text-muted tnum">Attendance {{ pct(appt().attendanceRate) }} · no-show {{ pct(appt().noShowRate) }} of {{ num(appt().total) }} appointments</p>
          } @else {
            <pq-empty title="No appointments in scope" />
          }
          @if (prog().total || assess().length) {
            <div class="mt-4 divide-y divide-line border-t border-line text-[13px]">
              @if (prog().total) {
                <a class="flex items-baseline justify-between gap-3 py-2.5 hover:text-brand-600" [routerLink]="['/journey']" [queryParams]="q({ department: id(), tab: 'programmes' })">
                  <span class="text-muted">Programmes completed</span>
                  <span class="tnum"><strong class="font-semibold text-coal">{{ prog().completed }}</strong> <span class="text-muted">· {{ prog().discontinued }} discontinued</span></span>
                </a>
              }
              @if (assess().length) {
                <a class="flex items-baseline justify-between gap-3 py-2.5 hover:text-brand-600" [routerLink]="['/reports', 'assessments']" [queryParams]="q({ department: id() })">
                  <span class="text-muted">Assessment records</span>
                  <span class="tnum"><strong class="font-semibold text-coal">{{ assess().length }}</strong> <span class="text-muted">· {{ assessSources() }}</span></span>
                </a>
              }
            </div>
          }
        </pq-panel>
      </div>
    }
  `,
})
export class DepartmentDetailPage {
  readonly HOW = HOW;
  readonly Math = Math;
  readonly locationLabel = locationLabel;
  readonly id = input.required<string>();
  private f = inject(FilterService);
  private ui = inject(UiService);
  private router = inject(Router);

  readonly dept = computed(() => DATA.departmentById.get(this.id() as DepartmentId) ?? null);
  /** Route department defines scope; period/location from the URL. */
  readonly scope = computed(() => this.f.scopeWith({ department: this.dept() ? this.id() : 'all' }));
  readonly fin = computed(() => A.finance(DATA, this.scope()));
  readonly util = computed(() => A.staffUtilTotals(DATA, this.scope()));
  readonly appt = computed(() => A.appointmentSummary(DATA, this.scope()));
  readonly active = computed(() => A.activeClients(DATA, this.scope()));
  readonly ref = computed(() => A.referralSummary(DATA, this.scope()));
  readonly prog = computed(() => A.programmeSummary(DATA, this.scope()));
  readonly assess = computed(() => A.scopedAssessments(DATA, this.scope()));
  readonly assessSources = computed(() => [...new Set(this.assess().map(a => a.source))].join(' · '));
  readonly staff = computed(() => A.staffUtilisation(DATA, this.scope()).filter(s => s.availableMinutes > 0 || s.appointments > 0));
  readonly sites = computed(() => A.locationRows(DATA, this.scope()).filter(s => s.invoiceCount > 0 || s.target > 0 || s.appointments > 0));
  readonly sitesText = computed(() => this.sites().map(s => s.name).join(', ') || 'none in scope');
  readonly achTone = computed(() => {
    const a = this.fin().achievement;
    return a === null ? 'normal' : a < 0.7 ? 'critical' : a < 0.9 ? 'warning' : 'normal';
  });

  readonly finChart = computed(() => {
    const t = A.monthlyTrend(DATA, this.scope());
    const dim = (c: string, sel: boolean) => (sel ? c : c + '66');
    return {
      labels: t.map(x => x.label), periods: t.map(x => x.period),
      series: [
        { label: 'Billed revenue', data: t.map(x => x.revenue), color: t.map(x => dim(PALETTE.brand, x.selected)) },
        { label: 'Target', data: t.map(x => x.target), color: t.map(x => dim(PALETTE.target, x.selected)) },
        { label: 'Allocated costs', data: t.map(x => x.expenses), color: t.map(x => dim(PALETTE.cost, x.selected)) },
        { label: 'Operating profit', data: t.map(x => x.profit), color: t.map(x => dim(PALETTE.profit, x.selected)) },
      ] as ChartSeries[],
    };
  });
  readonly outcomes = computed(() => [
    { label: 'Attended', n: this.appt().attended, dot: 'bg-ok' },
    { label: 'Cancelled', n: this.appt().cancelled, dot: 'bg-amber' },
    { label: 'No-show', n: this.appt().noShow, dot: 'bg-critical' },
  ]);
  readonly apptChart = computed<ChartSeries[]>(() => [{
    label: 'Appointments', data: [this.appt().attended, this.appt().cancelled, this.appt().noShow], color: [PALETTE.ok, PALETTE.amber, PALETTE.critical],
  }]);

  readonly siteCols: Column<A.LocationRow>[] = [
    { key: 'name', label: 'Site', value: r => r.name },
    { key: 'revenue', label: 'Revenue', align: 'right', value: r => r.revenue, display: r => formatINR(r.revenue), total: rows => formatINR(rows.reduce((a, r) => a + r.revenue, 0)) },
    { key: 'target', label: 'Target', align: 'right', value: r => r.target, display: r => formatINR(r.target), total: rows => formatINR(rows.reduce((a, r) => a + r.target, 0)), hideSm: true },
    { key: 'achievement', label: 'Achiev.', align: 'right', value: r => r.achievement, csv: r => (r.achievement === null ? '' : (r.achievement * 100).toFixed(1)), display: r => formatPct(r.achievement) },
    { key: 'utilisation', label: 'Util.', align: 'right', value: r => r.utilisation, csv: r => (r.utilisation === null ? '' : (r.utilisation * 100).toFixed(1)), display: r => formatPct(r.utilisation) },
  ];
  readonly staffCols: Column<A.StaffUtilRow>[] = [
    { key: 'name', label: 'Employee', value: r => r.name },
    { key: 'available', label: 'Available', align: 'right', value: r => r.availableMinutes, display: r => formatHours(r.availableMinutes), total: rows => formatHours(rows.reduce((a, r) => a + r.availableMinutes, 0)) },
    { key: 'attended', label: 'Attended', align: 'right', value: r => r.attendedMinutes, display: r => formatHours(r.attendedMinutes), total: rows => formatHours(rows.reduce((a, r) => a + r.attendedMinutes, 0)) },
    { key: 'utilisation', label: 'Util.', align: 'right', value: r => r.utilisation, csv: r => (r.utilisation === null ? '' : (r.utilisation * 100).toFixed(1)), total: rows => formatPct(A.utilisationTotals(rows).utilisation) },
    { key: 'revenue', label: 'Revenue', align: 'right', value: r => r.revenue, display: r => formatINR(r.revenue), total: rows => formatINR(rows.reduce((a, r) => a + r.revenue, 0)), hideSm: true },
  ];
  readonly siteKey = (r: A.LocationRow) => r.locationId;
  readonly staffKey = (r: A.StaffUtilRow) => r.staffId;
  readonly siteLabel = (r: A.LocationRow) => `Open revenue report for ${r.name}`;
  readonly staffLabel = (r: A.StaffUtilRow) => `Open utilisation detail for ${r.name}`;

  q(extra: Record<string, string> = {}) { return this.f.params({ department: this.id(), ...extra }); }
  lakh(n: number) { return formatLakh(n); }
  pct(n: number | null) { return formatPct(n); }
  num(n: number) { return formatNumber(n); }
  hours(n: number) { return formatHours(n); }
  tone(s: string) { return toneFor(s); }
  locName(id: string) { return DATA.locationById.get(id)?.name ?? id; }
  readonly PALETTE = PALETTE;

  openMonth(e: ChartSelection) { this.router.navigate(['/reports', 'revenue'], { queryParams: this.q({ period: this.finChart().periods[e.index] }) }); }
  openSite(r: A.LocationRow) { this.router.navigate(['/reports', 'revenue'], { queryParams: this.q({ location: r.locationId }) }); }
  openStaff(r: A.StaffUtilRow) { this.router.navigate(['/utilisation'], { queryParams: this.q({ staffId: r.staffId }) }); }
  openStatus(e: ChartSelection) { this.router.navigate(['/reports', 'appointments'], { queryParams: this.q({ status: e.label }) }); }

  createAction() {
    const loc = this.scope().locationIds.length === 1 ? this.scope().locationIds[0] : null;
    this.ui.openActionDialog({
      departmentId: this.id() as DepartmentId,
      locationId: loc, dueDate: DEFAULT_DUE_DATE,
      context: `Department-level action for ${this.dept()!.name} (${this.scope().periodDef.label}). Choose an assignee from this department.`,
    });
  }
}
