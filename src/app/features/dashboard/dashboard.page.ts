import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import * as A from '../../core/selectors/analytics';
import { FilterService } from '../../core/state/filter.service';
import { formatChangePct, formatINR, formatLakh, formatNumber, formatPct, formatPp } from '../../core/utils/format';
import { scopeLabel } from '../../core/utils/scope-label';
import { ChartSelection, ChartSeries, Column, DEPT_SHORT, HOW, PALETTE, SHARED, groupColor, toneFor } from '../../shared';

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-dashboard',
  imports: [RouterLink, NgTemplateOutlet, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header [title]="'Business overview · ' + scope().periodDef.label" [subtitle]="headline()">
      @if (topAlert(); as t) {
        <a class="btn-primary" [routerLink]="t.link" [queryParams]="t.query">{{ t.linkLabel }} <pq-icon name="arrow-right" [size]="16" /></a>
      }
    </pq-page-header>

    <!-- Headline metrics -->
    <section aria-label="Headline metrics" class="metric-strip grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
      <pq-kpi label="Billed revenue" [value]="lakh(fin().revenue)"
        [sub]="pct(fin().achievement) + ' of ' + lakh(fin().target) + ' target'" [progress]="fin().achievement"
        [tone]="(fin().achievement ?? 1) < 0.7 ? 'critical' : (fin().achievement ?? 1) < 0.9 ? 'warning' : 'normal'" status="Below target"
        [delta]="revenueDelta()" [deltaTone]="priorFin() ? ((revChange() ?? 0) >= 0 ? 'up' : 'down') : 'neutral'"
        [link]="['/reports', 'revenue']" [query]="q()" linkLabel="Revenue by department" [how]="HOW.revenue" />
      <pq-kpi label="Operating profit" [value]="lakh(fin().profit)" [valueSuffix]="pct(fin().margin) + ' margin'"
        [sub]="'After ' + lakh(fin().expenses) + ' allocated costs (illustrative)'" [link]="['/reports', 'profitability']" [query]="q()" linkLabel="Profit by department" [how]="HOW.profit" />
      <pq-kpi label="Still to be paid" [value]="inr(fin().outstanding)"
        [sub]="pct(outstandingShare()) + ' of this period’s ' + fin().invoiceCount + ' invoices'" [link]="['/reports', 'outstanding']" [query]="q()" linkLabel="Unpaid invoices" [how]="HOW.outstanding" />
      <pq-kpi label="Active patients" [value]="num(active())"
        [sub]="num(appt().attended) + ' attended visits'" [link]="['/journey']" [query]="q({ tab: 'active' })" linkLabel="Patient list" [how]="HOW.activeClients" />
      <pq-kpi label="Leads converted" [value]="pct(leads().rate)"
        [sub]="leads().converted + ' of ' + leads().total + ' leads became patients'" [link]="['/journey']" [query]="q({ tab: 'leads' })" linkLabel="Leads by channel" [how]="HOW.leadConversion" />
      <pq-kpi label="Staff utilisation" [value]="pct(util().utilisation)"
        [tone]="(util().utilisation ?? 1) < 0.65 ? 'warning' : 'normal'" status="Below 65%" [progress]="util().utilisation"
        [sub]="num(util().attendedMinutes / 60) + ' of ' + num(util().availableMinutes / 60) + ' available hours used'"
        [link]="['/utilisation']" [query]="q()" linkLabel="Staff &amp; rooms" [how]="HOW.staffUtil" />
    </section>

    <div class="mt-6 grid gap-6 xl:grid-cols-12">
      <!-- Needs attention: the decision list, first in reading order -->
      <section class="card xl:col-span-5 flex flex-col" aria-labelledby="attn-h">
        <header class="flex items-baseline justify-between gap-3 border-b border-line px-5 py-4">
          <h2 id="attn-h" class="section-title">Needs your attention</h2>
          <span class="text-[13px] text-muted tnum">{{ alerts().length ? alerts().length + ' item' + (alerts().length === 1 ? '' : 's') : 'Nothing flagged' }}</span>
        </header>
        <ol class="divide-y divide-line">
          @for (a of visibleAlerts(); track a.id; let i = $index) {
            <li>
              <a [routerLink]="a.link" [queryParams]="a.query" class="group block px-5 py-3.5 transition-colors hover:bg-canvas/70 focus-visible:outline-offset-[-2px]">
                <span class="flex items-start justify-between gap-3">
                  <span class="text-[13px] font-semibold leading-snug text-coal">{{ a.title }}</span>
                  <pq-status class="shrink-0" size="sm" [status]="sevLabel(a.severity)" />
                </span>
                <span class="mt-1 block text-[13px] leading-snug text-muted">{{ a.explanation }}</span>
                <span class="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[13px]">
                  <span class="tnum text-ink/80">{{ a.evidence }}</span>
                  <span class="inline-flex items-center gap-1 font-medium text-brand-600 group-hover:underline underline-offset-2">{{ a.linkLabel }} <pq-icon name="arrow-right" [size]="13" /></span>
                </span>
              </a>
            </li>
          } @empty {
            <li class="px-5 py-8 text-center text-[13px] text-muted">No alerts for this selection.</li>
          }
        </ol>
        @if (alerts().length > 3) {
          <div class="flex justify-center border-t border-line px-3 py-1.5">
            <button type="button" class="pq-more" (click)="showAllAlerts.set(!showAllAlerts())" [attr.aria-expanded]="showAllAlerts()">
              {{ showAllAlerts() ? 'Show less' : 'Show ' + (alerts().length - 3) + ' more' }}
              <pq-icon [name]="'chevron-down'" [size]="14" [class.rotate-180]="showAllAlerts()" />
            </button>
          </div>
        }
        <!-- Data caveat: Fluent warning message bar (icon · title · message · action), pinned to the card's foot. -->
        @if (delayedSource(); as ds) {
          <div class="mt-auto px-4 pb-4 pt-1">
            <a class="pq-msgbar pq-msgbar-warning" [routerLink]="['/integrations']" [queryParams]="q({ source: ds.id })">
              <pq-icon class="pq-msgbar-icon" name="clock" [filled]="true" [size]="16" />
              <span class="min-w-0 flex-1">
                <span class="font-semibold text-ink">Data delayed</span>
                <span class="text-muted"> · {{ ds.name }} last synced {{ ds.lastSampleSync | pqDate }}. Assessment figures may be incomplete.</span>
              </span>
              <span class="pq-msgbar-action">Check source <pq-icon name="arrow-right" [size]="13" /></span>
            </a>
          </div>
        }
      </section>

      <!-- Where the gap is -->
      <pq-panel class="xl:col-span-7" title="Revenue by department" [subtitle]="'Billed vs target. Overall ' + pct(fin().achievement) + ' of target. Select a department to open it.'">
        @if (deptChart().labels.length) {
          <pq-chart [labels]="deptChart().labels" [series]="deptChart().series" [horizontal]="true" format="lakh" [height]="deptChartHeight()"
            ariaLabel="Revenue by department, actual versus target" (select)="openDept($event)" hint="Each department has its own colour. Click a bar, or focus the chart and press Enter." />
        } @else {
          <pq-empty title="No departments in this selection" message="Choose “All departments” or another location." />
        }
      </pq-panel>
    </div>

    <div class="mt-6 grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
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

    <pq-panel class="mt-6 block" title="Performance by location" subtitle="Owned centres and collaborations. Select a row for that location’s revenue report.">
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
  readonly scope = this.f.scope;

  readonly fin = computed(() => A.finance(DATA, this.scope()));
  readonly priorFin = computed(() => {
    const p = A.priorPeriodKey(this.scope());
    return p ? { key: p, ...A.finance(DATA, this.f.scopeWith({ period: p })) } : null;
  });
  readonly revChange = computed(() => {
    const p = this.priorFin();
    return p && p.revenue > 0 ? (this.fin().revenue - p.revenue) / p.revenue : null;
  });
  readonly revenueDelta = computed(() => {
    const p = this.priorFin();
    return p ? `${formatChangePct(this.revChange())} vs Oct` : null;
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
  readonly showAllAlerts = signal(false);
  readonly visibleAlerts = computed(() => (this.showAllAlerts() ? this.alerts() : this.alerts().slice(0, 3)));
  readonly delayedSource = computed(() => DATA.sources.find(s => s.status.toLowerCase().includes('delayed')) ?? null);
  readonly scopeText = computed(() => scopeLabel(this.scope()));
  readonly topAlert = computed(() => this.alerts()[0] ?? null);
  /** One-sentence verdict for the page header: result vs target, then how many items need a decision. */
  readonly headline = computed(() => {
    const f = this.fin(), n = this.alerts().length;
    const where = this.scopeText().split(' · ').slice(1).join(' · ');
    return `${formatLakh(f.revenue)} billed against a ${formatLakh(f.target)} target (${formatPct(f.achievement)}) · ${where}. ` +
      (n ? `${n} item${n === 1 ? '' : 's'} need${n === 1 ? 's' : ''} attention.` : 'Nothing is below the demo thresholds.');
  });
  sevCls(s: string) { return s === 'critical' ? 'text-critical' : s === 'warning' ? 'text-amber-ink' : 'text-[#1f4f8f]'; }
  sevLabel(s: string) { return s === 'critical' ? 'Critical' : s === 'warning' ? 'Attention' : 'Info'; }

  readonly deptChart = computed(() => {
    const rows = this.depts();
    const series: ChartSeries[] = [
      { label: 'Billed revenue', data: rows.map(r => r.revenue), color: rows.map(r => groupColor(r.departmentId)), legendColor: PALETTE.brand },
      { label: 'Target', data: rows.map(r => r.target), color: PALETTE.target },
    ];
    return { labels: rows.map(r => r.name), series };
  });
  readonly deptChartHeight = computed(() => Math.max(150, this.depts().length * 52 + 50));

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
  pp(n: number | null) { return formatPp(n); }
  tone(s: string) { return toneFor(s); }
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
