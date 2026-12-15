import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import * as A from '../../core/selectors/analytics';
import { businessOutlook, executiveSummary } from '../../core/selectors/brief';
import { managementOpportunities } from '../../core/selectors/opportunities';
import { ActionStore } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { formatChangePct, formatINR, formatLakh, formatNumber, formatPct, formatPp } from '../../core/utils/format';
import { scopeLabel } from '../../core/utils/scope-label';
import { ChartSelection, ChartSeries, Column, DEPT_SHORT, HOW, PALETTE, SHARED, groupColor } from '../../shared';
import { OpportunityFeedComponent } from '../opportunities/opportunity-feed.component';

type Metric = 'revenue' | 'achievement' | 'profit' | 'active' | 'leads' | 'util';

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-dashboard',
  imports: [RouterLink, NgTemplateOutlet, OpportunityFeedComponent, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header title="Executive Command Centre" [subtitle]="'What needs a decision, what is going well and what to do next. ' + scopeText()">
      <a class="btn-secondary" [routerLink]="['/brief']" [queryParams]="q()"><pq-icon name="nav-brief" [size]="16" /> Daily brief</a>
      @if (topAlert(); as t) {
        <a class="btn-primary" [routerLink]="t.link" [queryParams]="t.query">{{ t.linkLabel }} <pq-icon name="arrow-right" [size]="16" /></a>
      }
    </pq-page-header>

    <!-- Executive summary: written from the selected data -->
    <section class="card" aria-labelledby="sum-h" data-testid="executive-summary">
      <div class="px-5 pb-4 pt-4">
        <p class="text-[12.5px] text-muted">For the Founder · {{ scopeText() }}</p>
        <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 id="sum-h" class="text-[18px] leading-6 text-coal">{{ summary().headline }}</h2>
          <pq-status [status]="summary().overall" />
        </div>
        <p class="mt-1 text-[14px] leading-[21px] text-ink">{{ summary().detail }}</p>
      </div>
      <div class="grid border-t border-line md:grid-cols-3">
        @for (c of summaryColumns(); track c.title) {
          <div class="border-line px-5 py-3 max-md:border-b max-md:last:border-b-0 md:border-r md:last:border-r-0">
            <h3 class="text-[12.5px] text-coal">{{ c.title }}</h3>
            <ul class="mt-1">
              @for (l of c.lines; track l.id) {
                <li><a class="group flex items-start justify-between gap-2 rounded py-1.5 text-[13px] leading-[19px] text-ink hover:text-brand-600" [routerLink]="l.link" [queryParams]="l.query" [attr.aria-label]="l.text + ' ' + l.linkLabel">
                  <span>{{ l.text }}</span><pq-icon class="mt-0.5 shrink-0 text-muted group-hover:text-brand-600" name="chevron-right" [size]="15" /></a></li>
              } @empty { <li class="py-1.5 text-[13px] text-muted">{{ c.empty }}</li> }
            </ul>
          </div>
        }
      </div>
    </section>

    <!-- Headline metrics -->
    <section aria-label="Headline metrics" class="metric-strip mt-4 grid-cols-2 lg:grid-cols-4">
      <pq-kpi label="Billed revenue" [value]="lakh(fin().revenue)" [sub]="fin().invoiceCount + ' invoices'"
        [delta]="delta('revenue')" [deltaTone]="tone('revenue')" [link]="['/reports', 'revenue']" [query]="q()" linkLabel="Revenue by department" [how]="HOW.revenue" />
      <pq-kpi label="Target achievement" [value]="pct(fin().achievement)" [sub]="'of ' + lakh(fin().target)" [progress]="fin().achievement"
        [tone]="(fin().achievement ?? 1) < 0.7 ? 'critical' : (fin().achievement ?? 1) < 0.9 ? 'warning' : 'normal'" status="Below target"
        [delta]="delta('achievement')" [deltaTone]="tone('achievement')" [link]="['/reports', 'revenue']" [query]="q({ view: 'target' })" linkLabel="Revenue against target" [how]="HOW.target" />
      <pq-kpi label="Collected" [value]="lakh(fin().collected)" [sub]="inr(fin().outstanding) + ' outstanding (' + pct(outstandingShare()) + ')'"
        [link]="['/reports', 'outstanding']" [query]="q({ status: 'outstanding' })" linkLabel="Unpaid invoices" [how]="HOW.outstanding" />
      <pq-kpi label="Operating profit" [value]="lakh(fin().profit)" [valueSuffix]="pct(fin().margin) + ' margin'" [sub]="'After ' + lakh(fin().expenses) + ' costs'"
        [delta]="delta('profit')" [deltaTone]="tone('profit')" [link]="['/reports', 'profitability']" [query]="q()" linkLabel="Profit by department" [how]="HOW.profit" />
      <pq-kpi label="Active patients" [value]="num(active())" [sub]="num(appt().attended) + ' attended visits'"
        [delta]="delta('active')" [deltaTone]="tone('active')" [link]="['/journey']" [query]="q({ tab: 'active' })" linkLabel="Patient list" [how]="HOW.activeClients" />
      <pq-kpi label="Enquiry conversion" [value]="pct(leads().rate)" [sub]="leads().converted + ' of ' + leads().total + ' enquiries'"
        [delta]="delta('leads')" [deltaTone]="tone('leads')" [link]="['/journey']" [query]="q({ tab: 'leads' })" linkLabel="Enquiries by channel" [how]="HOW.leadConversion" />
      <pq-kpi label="Staff utilisation" [value]="pct(util().utilisation)" [tone]="(util().utilisation ?? 1) < 0.65 ? 'warning' : 'normal'" status="Below 65%" [progress]="util().utilisation"
        [sub]="num(util().attendedMinutes / 60) + ' of ' + num(util().availableMinutes / 60) + ' hours'"
        [delta]="delta('util')" [deltaTone]="tone('util')" [link]="['/utilisation']" [query]="q()" linkLabel="Staff and rooms" [how]="HOW.staffUtil" />
      <pq-kpi label="Open actions" icon="nav-actions" [value]="num(actions().active)" [sub]="actions().overdue ? actions().overdue + ' overdue' : 'None overdue'" [tone]="actions().overdue ? 'warning' : 'normal'" status="Overdue"
        [link]="['/actions']" [query]="q()" linkLabel="Action Centre" [how]="HOW.actions" />
    </section>

    <div class="mt-4 grid gap-4 xl:grid-cols-12">
      <!-- Management opportunities -->
      <section class="card flex flex-col overflow-hidden xl:col-span-7" aria-labelledby="opp-h">
        <header class="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <div><h2 id="opp-h" class="section-title">Management opportunities</h2><p class="text-[12.5px] text-muted">Highest priority first. Select a title to see the records behind it.</p></div>
          <a class="pq-more shrink-0" [routerLink]="['/opportunities']" [queryParams]="q()">All {{ opportunities().length }} <pq-icon name="arrow-right" [size]="14" /></a>
        </header>
        <pq-opportunity-feed [items]="opportunities().slice(0, 5)" />
      </section>

      <!-- Where the gap is -->
      <pq-panel class="xl:col-span-5" title="Revenue by department" [subtitle]="'Billed against target. Select a department to open it.'">
        @if (deptChart().labels.length) {
          <pq-chart [labels]="deptChart().labels" [series]="deptChart().series" [horizontal]="true" format="lakh" [height]="deptChartHeight()"
            ariaLabel="Revenue by department, actual versus target" (select)="openDept($event)" hint="Each department has its own colour. Click a bar, or focus the chart and press Enter." />
        } @else {
          <pq-empty title="No departments in this selection" message="Choose “All departments” or another location." />
        }
      </pq-panel>
    </div>

    <!-- Executive comparison -->
    <pq-panel class="mt-4 block" title="Departments compared" subtitle="Select a row to open the department.">
      <pq-data-table [rows]="depts()" [columns]="deptCols()" [rowKey]="deptKey" [clickable]="true" [dense]="true" [pageSize]="10" caption="Departments compared" [rowLabel]="deptLabel" (rowClick)="openDeptId($event.departmentId)" exportName="departments-compared"
        emptyTitle="No departments in this selection" emptyText="Choose another location or department.">
        <ng-template pqCell="achievement" let-r>
          <div class="flex items-center justify-end gap-2"><pq-target-bar class="hidden w-20 sm:block" [ratio]="r.achievement" [label]="pct(r.achievement)" /><span class="tnum w-12 text-right">{{ pct(r.achievement) }}</span></div>
        </ng-template>
        <ng-template pqCell="change" let-r>
          <span [class]="'tnum ' + ((change(r) ?? 0) < 0 ? 'text-critical' : 'text-ink')">{{ change(r) === null ? '—' : changePct(change(r)) }}</span>
        </ng-template>
        <ng-template pqCell="status" let-r><pq-status size="sm" [status]="deptStatus(r)" /></ng-template>
      </pq-data-table>
    </pq-panel>

    <!-- Business outlook -->
    <section class="card mt-4" aria-labelledby="out-h">
      <header class="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <div><h2 id="out-h" class="section-title">Business outlook</h2><p class="text-[12.5px] text-muted">Known opportunities and commitments. This is not a forecast.</p></div>
        <a class="pq-more shrink-0" [routerLink]="['/planning']" [queryParams]="q()">Growth planning <pq-icon name="arrow-right" [size]="14" /></a>
      </header>
      <div class="grid sm:grid-cols-2 xl:grid-cols-4">
        @for (c of outlookColumns(); track c.title) {
          <div class="border-line px-5 py-3 max-xl:border-b xl:border-r xl:last:border-r-0">
            <h3 class="text-[12.5px] text-coal">{{ c.title }}</h3>
            <ul class="mt-1">
              @for (x of c.items; track x.title) {
                <li><a class="group block rounded py-1.5" [routerLink]="x.link" [queryParams]="x.query"><span class="block text-[13px] font-medium text-ink group-hover:text-brand-600">{{ x.title }}</span><span class="block text-[12.5px] leading-[18px] text-muted">{{ x.text }}</span></a></li>
              } @empty { <li class="py-1.5 text-[13px] text-muted">None in this selection.</li> }
            </ul>
          </div>
        }
      </div>
    </section>

    <div class="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
      <pq-panel title="October vs November" subtitle="Revenue, target, costs and profit per month. Select a month for its revenue report.">
        <pq-chart [labels]="trendChart().labels" [series]="trendChart().series" format="lakh" [height]="240"
          ariaLabel="Monthly revenue, target, allocated costs and operating profit" (select)="openMonth($event)" />
        <p class="mt-2 text-[12px] text-muted">The demo holds two months; the selected period is in full colour. No forecast is implied.</p>
      </pq-panel>

      <pq-panel title="Leads and referrals" subtitle="How many enquiries and cross-referrals became paying patients">
        <div class="space-y-6">
          <div>
            <div class="flex items-center justify-between"><p class="text-[13px] font-semibold text-coal">New leads</p><pq-info title="Lead conversion" [text]="HOW.leadConversion" /></div>
            <div class="mt-2 space-y-2">
              <ng-container *ngTemplateOutlet="stage; context: { label: 'All leads', n: leads().total, of: leads().total, color: PALETTE.total, link: q({ tab: 'leads' }) }" />
              <ng-container *ngTemplateOutlet="stage; context: { label: 'Converted', n: leads().converted, of: leads().total, color: PALETTE.ok, link: q({ tab: 'leads', status: 'converted' }) }" />
              <ng-container *ngTemplateOutlet="stage; context: { label: 'Not converted', n: leads().unconverted, of: leads().total, color: PALETTE.target, link: q({ tab: 'leads', status: 'unconverted' }) }" />
            </div>
          </div>
          <div>
            <div class="flex items-center justify-between"><p class="text-[13px] font-semibold text-coal">Cross-referrals between departments</p><pq-info title="Referral conversion" [text]="HOW.referral" /></div>
            <div class="mt-2 space-y-2">
              <ng-container *ngTemplateOutlet="stage; context: { label: 'Referred', n: ref().eligible, of: ref().eligible, color: PALETTE.total, link: q({ tab: 'referrals', status: 'all' }) }" />
              <ng-container *ngTemplateOutlet="stage; context: { label: 'Converted', n: ref().converted, of: ref().eligible, color: PALETTE.ok, link: q({ tab: 'referrals', status: 'converted' }) }" />
              <ng-container *ngTemplateOutlet="stage; context: { label: 'Still open', n: ref().open, of: ref().eligible, color: PALETTE.amber, link: q({ tab: 'referrals', status: 'open' }) }" />
            </div>
          </div>
        </div>
        <ng-template #stage let-label="label" let-n="n" let-of="of" let-color="color" let-link="link">
          <a [routerLink]="['/journey']" [queryParams]="link" class="group grid grid-cols-[100px_1fr_auto] items-center gap-3 rounded-md px-1.5 py-1 hover:bg-canvas"
            [attr.aria-label]="label + ': ' + n + ' of ' + of">
            <span class="text-[13px] text-ink group-hover:text-brand-600">{{ label }}</span>
            <span class="h-2.5 rounded-full bg-[#f1f1f1] overflow-hidden"><pq-chart [mini]="of" [height]="10" [series]="[{ label: 'Value', data: [n], color: color }]" /></span>
            <span class="text-[13px] font-semibold tnum w-20 text-right text-coal">{{ n }} <span class="font-normal text-muted">{{ of ? '(' + pct(n / of) + ')' : '' }}</span></span>
          </a>
        </ng-template>
      </pq-panel>

      <pq-panel title="Staff utilisation by department" subtitle="Share of available staff hours used. The dashed line marks 65%.">
        @if (utilChart().labels.length) {
          <pq-chart [labels]="utilChart().labels" [series]="utilChart().series" [horizontal]="true" format="pct" [height]="220" [legend]="false" [threshold]="0.65" [suggestedMax]="1"
            ariaLabel="Staff utilisation by department with 65 percent threshold" (select)="openUtil($event)" />
        } @else { <pq-empty title="No capacity data for this selection" /> }
        <div class="mt-4 divide-y divide-line border-t border-line text-[13px]">
          <a [routerLink]="['/reports', 'appointments']" [queryParams]="q()" class="flex items-baseline justify-between gap-3 py-2.5 hover:text-brand-600">
            <span class="text-muted">Appointments attended</span>
            <span class="tnum text-right"><strong class="font-semibold text-coal">{{ num(appt().attended) }}</strong> / {{ num(appt().total) }} <span class="text-muted">· {{ appt().cancelled }} cancelled · {{ appt().noShow }} no-show</span></span>
          </a>
          <a [routerLink]="['/utilisation']" [queryParams]="q({ tab: 'rooms' })" class="flex items-baseline justify-between gap-3 py-2.5 hover:text-brand-600">
            <span class="text-muted">Room utilisation</span>
            <span class="tnum text-right"><strong class="font-semibold text-coal">{{ pct(rooms().utilisation) }}</strong> <span class="text-muted">· {{ num(rooms().attendedMinutes / 60) }} of {{ num(rooms().availableMinutes / 60) }} h</span></span>
          </a>
        </div>
      </pq-panel>
    </div>

    <pq-panel class="mt-4 block" title="Performance by location" subtitle="Owned centres and collaborations. Select a row for that location’s revenue report.">
      <pq-data-table [rows]="locs()" [columns]="locCols" [rowKey]="locKey" [clickable]="true" [pageSize]="10" caption="Location performance"
        [rowLabel]="locLabel" (rowClick)="openLocation($event)">
        <ng-template pqCell="name" let-r>
          <span class="block font-medium text-coal">{{ r.name }}</span>
          <span class="block text-[12px] text-muted">{{ r.type === 'Owned' ? 'Owned centre' : 'Collaboration' }}</span>
        </ng-template>
        <ng-template pqCell="achievement" let-r>
          <div class="flex items-center justify-end gap-2">
            <pq-target-bar class="w-20 hidden sm:block" [ratio]="r.achievement" [label]="pct(r.achievement)" />
            <span class="tnum w-12">{{ pct(r.achievement) }}</span>
          </div>
        </ng-template>
      </pq-data-table>
    </pq-panel>
  `,
})
export class DashboardPage {
  readonly HOW = HOW;
  private f = inject(FilterService);
  private router = inject(Router);
  private store = inject(ActionStore);
  readonly scope = this.f.scope;

  readonly fin = computed(() => A.finance(DATA, this.scope()));
  /** Previous-month values of the headline figures, or null when the period has no earlier month. */
  private readonly before = computed(() => {
    const p = A.priorPeriodKey(this.scope());
    if (!p) return null;
    const s = this.f.scopeWith({ period: p }), f = A.finance(DATA, s);
    return { label: s.periodDef.short.split(' ')[0], revenue: f.revenue, achievement: f.achievement, profit: f.profit, active: A.activeClients(DATA, s).length, leads: A.leadSummary(DATA, s).rate, util: A.staffUtilTotals(DATA, s).utilisation,
      byDept: new Map(A.departmentRows(DATA, s).map(r => [r.departmentId, r.revenue])) };
  });
  private readonly now = computed(() => ({ revenue: this.fin().revenue, achievement: this.fin().achievement, profit: this.fin().profit, active: this.active(), leads: this.leads().rate, util: this.util().utilisation }));
  /** Rates change in points, amounts and counts in percent. */
  delta(k: Metric): string | null {
    const b = this.before(), was = b?.[k], is = this.now()[k];
    if (!b || was == null || is == null) return null;
    const rate = k === 'achievement' || k === 'leads' || k === 'util';
    if (!rate && was <= 0) return null;
    return `${rate ? formatPp(is - was) : formatChangePct((is - was) / was)} vs ${b.label}`;
  }
  tone(k: Metric): 'up' | 'down' | 'neutral' {
    const was = this.before()?.[k], is = this.now()[k];
    return was == null || is == null || Math.abs(is - was) < 0.0005 ? 'neutral' : is > was ? 'up' : 'down';
  }
  readonly summary = computed(() => executiveSummary(DATA, this.scope()));
  readonly summaryColumns = computed(() => {
    const s = this.summary();
    return [
      { title: 'What changed', lines: s.changes, empty: this.before() ? 'No change worth noting.' : 'No earlier month to compare with.' },
      { title: 'Needs attention', lines: s.attention, empty: 'Nothing is below the demo thresholds.' },
      { title: 'Going well and possible', lines: [...s.strengths, ...s.opportunities].slice(0, 4), empty: 'Nothing to show for this selection.' },
    ];
  });
  readonly opportunities = computed(() => managementOpportunities(DATA, this.scope()));
  readonly actions = computed(() => {
    const a = A.actionsInScope(this.store.actions(), this.scope());
    return { active: a.filter(x => this.store.isActive(x)).length, overdue: a.filter(x => this.store.isOverdue(x)).length };
  });
  readonly outlookColumns = computed(() => {
    const o = businessOutlook(DATA, this.scope(), this.store.actions());
    return [{ title: 'Growth opportunities', items: o.growth }, { title: 'Room in the teams', items: o.limits }, { title: 'Risks', items: o.risks }, { title: 'Commitments', items: o.commitments }];
  });
  readonly outstandingShare = computed(() => (this.fin().revenue ? this.fin().outstanding / this.fin().revenue : null));
  readonly util = computed(() => A.staffUtilTotals(DATA, this.scope()));
  readonly appt = computed(() => A.appointmentSummary(DATA, this.scope()));
  readonly active = computed(() => A.activeClients(DATA, this.scope()).length);
  readonly leads = computed(() => A.leadSummary(DATA, this.scope()));
  readonly ref = computed(() => A.referralSummary(DATA, this.scope()));
  readonly depts = computed(() => A.departmentRows(DATA, this.scope()));
  readonly locs = computed(() => A.locationRows(DATA, this.scope()));
  readonly rooms = computed(() => A.utilisationTotals(A.resourceUtilisation(DATA, this.scope(), 'room')));
  readonly alerts = computed(() => A.alerts(DATA, this.scope(), { lakh: n => formatLakh(n), pct: formatPct }));
  readonly scopeText = computed(() => scopeLabel(this.scope()));
  readonly topAlert = computed(() => this.alerts()[0] ?? null);
  readonly deptChart = computed(() => {
    const rows = this.depts();
    const series: ChartSeries[] = [
      { label: 'Billed revenue', data: rows.map(r => r.revenue), color: rows.map(r => groupColor(r.departmentId)), legendColor: PALETTE.brand },
      { label: 'Target', data: rows.map(r => r.target), color: PALETTE.target },
    ];
    return { labels: rows.map(r => r.name), series };
  });
  readonly deptChartHeight = computed(() => Math.max(150, this.depts().length * 72 + 50));

  readonly trendChart = computed(() => {
    const t = A.monthlyTrend(DATA, this.scope());
    const dim = (c: string, sel: boolean) => (sel ? c : c + '66');
    return {
      labels: t.map(x => x.label),
      series: [
        { label: 'Billed revenue', data: t.map(x => x.revenue), color: t.map(x => dim(PALETTE.brand, x.selected)) },
        { label: 'Target', data: t.map(x => x.target), color: t.map(x => dim(PALETTE.target, x.selected)) },
        { label: 'Allocated costs', data: t.map(x => x.expenses), color: t.map(x => dim(PALETTE.cost, x.selected)) },
        { label: 'Operating profit', data: t.map(x => x.profit), color: t.map(x => dim(PALETTE.profit, x.selected)) },
      ] as ChartSeries[],
      periods: t.map(x => x.period),
    };
  });

  readonly utilChart = computed(() => {
    const rows = this.depts().filter(r => r.availableMinutes > 0);
    return {
      labels: rows.map(r => DEPT_SHORT[r.departmentId] ?? r.name),
      ids: rows.map(r => r.departmentId),
      series: [{ label: 'Staff utilisation', data: rows.map(r => r.utilisation), color: rows.map(r => groupColor(r.departmentId)) }] as ChartSeries[],
    };
  });

  readonly PALETTE = PALETTE;
  change(r: A.DepartmentRow) { const b = this.before()?.byDept.get(r.departmentId); return b ? (r.revenue - b) / b : null; }
  deptStatus(r: A.DepartmentRow) { return r.achievement === null ? 'No target' : r.achievement >= 0.9 ? 'On track' : r.achievement >= 0.7 ? 'Watch' : 'Below target'; }
  readonly deptCols = computed<Column<A.DepartmentRow>[]>(() => [
    { key: 'name', label: 'Department', value: r => r.name },
    { key: 'achievement', label: 'Target reached', align: 'right', value: r => r.achievement, csv: r => (r.achievement === null ? '' : (r.achievement * 100).toFixed(1)) },
    { key: 'revenue', label: 'Billed', align: 'right', value: r => r.revenue, display: r => formatINR(r.revenue), total: rows => formatINR(rows.reduce((a, r) => a + r.revenue, 0)) },
    { key: 'target', label: 'Target', align: 'right', value: r => r.target, display: r => formatINR(r.target), total: rows => formatINR(rows.reduce((a, r) => a + r.target, 0)), hideSm: true },
    { key: 'margin', label: 'Margin', align: 'right', value: r => r.margin, display: r => formatPct(r.margin), csv: r => (r.margin === null ? '' : (r.margin * 100).toFixed(1)), hideSm: true },
    { key: 'clients', label: 'Active patients', align: 'right', value: r => r.activeClients, display: r => formatNumber(r.activeClients), hideSm: true },
    { key: 'utilisation', label: 'Staff time used', align: 'right', value: r => r.utilisation, display: r => formatPct(r.utilisation), csv: r => (r.utilisation === null ? '' : (r.utilisation * 100).toFixed(1)), hideSm: true },
    ...(this.before() ? [{ key: 'change', label: `Billed vs ${this.before()!.label}`, align: 'right' as const, value: (r: A.DepartmentRow) => this.change(r), hideSm: true }] : []),
    { key: 'status', label: 'Status', value: r => r.achievement },
  ]);
  readonly deptKey = (r: A.DepartmentRow) => r.departmentId;
  readonly deptLabel = (r: A.DepartmentRow) => `Open ${r.name}`;
  openDeptId(id: string) { this.router.navigate(['/departments', id], { queryParams: this.q() }); }
  readonly locCols: Column<A.LocationRow>[] = [
    { key: 'name', label: 'Location', value: r => r.name },
    { key: 'revenue', label: 'Revenue', align: 'right', value: r => r.revenue, display: r => formatINR(r.revenue), total: rows => formatINR(rows.reduce((a, r) => a + r.revenue, 0)) },
    { key: 'target', label: 'Target', align: 'right', value: r => r.target, display: r => formatINR(r.target), total: rows => formatINR(rows.reduce((a, r) => a + r.target, 0)), hideSm: true },
    { key: 'achievement', label: 'Achievement', align: 'right', value: r => r.achievement },
    { key: 'profit', label: 'Profit', align: 'right', value: r => r.profit, display: r => formatINR(r.profit), hideSm: true },
    { key: 'attended', label: 'Visits attended', align: 'right', value: r => r.attended, display: r => formatNumber(r.attended), hideSm: true },
    { key: 'utilisation', label: 'Team utilisation', align: 'right', value: r => r.utilisation, csv: r => (r.utilisation === null ? '' : (r.utilisation * 100).toFixed(1)), display: r => formatPct(r.utilisation) },
  ];
  readonly locKey = (r: A.LocationRow) => r.locationId;
  readonly locLabel = (r: A.LocationRow) => `Open revenue report for ${r.name}`;

  q(extra: Record<string, string> = {}) { return this.f.params(extra); }
  lakh(n: number) { return formatLakh(n); }
  inr(n: number) { return formatINR(n); }
  pct(n: number | null) { return formatPct(n); }
  num(n: number) { return formatNumber(n); }
  changePct(n: number | null) { return formatChangePct(n); }

  openDept(e: ChartSelection) {
    const id = this.depts()[e.index]?.departmentId;
    if (id) this.router.navigate(['/departments', id], { queryParams: this.q({ department: id }) });
  }
  openMonth(e: ChartSelection) {
    const p = this.trendChart().periods[e.index];
    this.router.navigate(['/reports', 'revenue'], { queryParams: this.q({ period: p }) });
  }
  openUtil(e: ChartSelection) {
    const id = this.utilChart().ids[e.index];
    this.router.navigate(['/utilisation'], { queryParams: this.q({ department: id }) });
  }
  openLocation(r: A.LocationRow) {
    this.router.navigate(['/reports', 'revenue'], { queryParams: this.q({ location: r.locationId }) });
  }
}
