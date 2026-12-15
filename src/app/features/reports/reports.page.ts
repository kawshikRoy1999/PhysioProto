/* eslint-disable @typescript-eslint/no-explicit-any */
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { Appointment, DepartmentId, Expense, Invoice, Target } from '../../core/data/models';
import * as A from '../../core/selectors/analytics';
import { DEFAULT_PERIOD, Scope } from '../../core/selectors/scope';
import { ActionStore } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { downloadCsv, toCsv } from '../../core/utils/csv';
import { formatChangePct, formatDate, formatHours, formatINR, formatLakh, formatNumber, formatPct } from '../../core/utils/format';
import { departmentLabel, locationLabel } from '../../core/utils/scope-label';
import {
  ChartSelection, ChartSeries, Column, DEPT_SHORT, HOW, PALETTE, SHARED, SelectOption, ValueFormat, groupColor, toneFor,
} from '../../shared';
import { collectionRows, CollectionRow, costBreakdown, revenueMix, revenueMixInvoices, RevenueDimension, RevenueMixRow, revenuePerPatient } from '../../core/selectors/revenue';
import { isReportType, REPORTS, ReportType } from './report-defs';

const pctCsv = (r: number | null) => (r === null ? '' : (r * 100).toFixed(1));

type Group = 'department' | 'location' | 'site';
const DIMS: { id: RevenueDimension; label: string }[] = [{ id: 'service', label: 'Service' }, { id: 'staff', label: 'Employee' }, { id: 'test', label: 'Type of test' }, { id: 'equipment', label: 'Equipment' }];

interface FinGroup {
  key: string; label: string; sub: string; scope: Scope;
  revenue: number; target: number; gap: number; achievement: number | null; expenses: number; profit: number; margin: number | null;
  invoiceCount: number; priorRevenue: number | null; change: number | null; outstanding: number; direct: number; shared: number;
}
interface Kpi { label: string; value: string; sub?: string; how?: string; tone?: 'normal' | 'warning' | 'critical'; }
interface ChartCfg { labels: string[]; series: ChartSeries[]; format: ValueFormat; legend?: boolean; horizontal?: boolean; stacked?: boolean; height: number; aria: string; hint: string; threshold?: number | null; max?: number | null; }

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-reports',
  imports: [RouterLink, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header [title]="def().label" [subtitle]="def().description"
      [crumbs]="[{ label: 'Reports', link: ['/reports', 'revenue'], query: g() }, { label: def().label }]">
      @if (relatedActions() !== null) {
        <a class="btn-secondary" [routerLink]="['/actions']" [queryParams]="g()"><pq-icon name="tasks" [size]="16" /> Related actions ({{ relatedActions() }})</a>
      }
      <fluent-button type="button" appearance="primary" (click)="exportMain()" [disabled]="!table().rows.length"
        [attr.title]="table().rows.length ? 'Download all ' + table().rows.length + ' rows as CSV' : 'No rows to export'">
        <pq-icon slot="start" name="download" [size]="16" /> Download CSV
      </fluent-button>
    </pq-page-header>

    <!-- Report switcher for small screens (the sidebar submenu does this on desktop) -->
    <div class="mb-4 flex items-center gap-2 lg:hidden">
      <span class="text-[13px] font-medium text-muted" aria-hidden="true">Report</span>
      <pq-select class="flex-1" ariaLabel="Report" [options]="reportOptions" [value]="type()" (valueChange)="switchReport($any($event))" />
    </div>

    <!-- View options (only what applies to this report) -->
    @if (hasOptions() || localChips().length) {
      <div class="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3" role="group" aria-label="Report view options">
        @if (type() === 'revenue' || type() === 'profitability') {
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[13px] font-medium text-muted">Show by</span>
            <div class="pq-seg" role="group" aria-label="Show by">
              <fluent-button type="button" size="small" [attr.appearance]="(group() === 'department') ? 'primary' : 'subtle'" [attr.aria-pressed]="group() === 'department'" (click)="setLocal({ group: null })">Department</fluent-button>
              <fluent-button type="button" size="small" [attr.appearance]="(group() === 'location') ? 'primary' : 'subtle'" [attr.aria-pressed]="group() === 'location'" (click)="setLocal({ group: 'location' })">Location</fluent-button>
              <fluent-button type="button" size="small" [attr.appearance]="(group() === 'site') ? 'primary' : 'subtle'" [attr.aria-pressed]="group() === 'site'" (click)="setLocal({ group: 'site' })">Both</fluent-button>
            </div>
          </div>
        }
        @if (type() === 'mix') {
          <div class="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <span class="text-[13px] font-medium text-muted">Show by</span>
            <div class="pq-seg min-w-0 max-w-full overflow-x-auto" role="group" aria-label="Show revenue by">
              @for (m of dims; track m.id) { <fluent-button type="button" size="small" [attr.appearance]="dim() === m.id ? 'primary' : 'subtle'" [attr.aria-pressed]="dim() === m.id" (click)="setLocal({ by: m.id === 'service' ? null : m.id, k: null, q: null })">{{ m.label }}</fluent-button> }
            </div>
          </div>
        }
        @if (type() === 'outstanding') {
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[13px] font-medium text-muted">Show</span>
            <div class="pq-seg" role="group" aria-label="Invoice balance">
              <fluent-button type="button" size="small" [attr.appearance]="(status() === null) ? 'primary' : 'subtle'" [attr.aria-pressed]="status() === null" (click)="setLocal({ status: null })">All invoices</fluent-button>
              <fluent-button type="button" size="small" [attr.appearance]="(status() === 'outstanding') ? 'primary' : 'subtle'" [attr.aria-pressed]="status() === 'outstanding'" (click)="setLocal({ status: 'outstanding' })">Still unpaid</fluent-button>
              <fluent-button type="button" size="small" [attr.appearance]="(status() === 'paid') ? 'primary' : 'subtle'" [attr.aria-pressed]="status() === 'paid'" (click)="setLocal({ status: 'paid' })">Fully paid</fluent-button>
              <fluent-button type="button" size="small" [attr.appearance]="(status() === 'pastdue') ? 'primary' : 'subtle'" [attr.aria-pressed]="status() === 'pastdue'" (click)="setLocal({ status: 'pastdue' })">Past due</fluent-button>
            </div>
          </div>
        }
        @if (type() === 'referrals' || type() === 'appointments') {
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[13px] font-medium text-muted">Show</span>
            <div class="pq-seg" role="group" [attr.aria-label]="type() === 'referrals' ? 'Referral stage' : 'Appointment status'">
              <fluent-button type="button" size="small" [attr.appearance]="(status() === null) ? 'primary' : 'subtle'" [attr.aria-pressed]="status() === null" (click)="setLocal({ status: null })">All</fluent-button>
              @for (s of statusOptions(); track s) {
                <fluent-button type="button" size="small" [attr.appearance]="(status() === s) ? 'primary' : 'subtle'" [attr.aria-pressed]="status() === s" (click)="setLocal({ status: s })">{{ s }}</fluent-button>
              }
            </div>
          </div>
        }
        @if (type() === 'assessments') {
          <div class="flex items-center gap-2">
            <label class="text-[13px] font-medium text-muted" for="r-source">Source</label>
            <pq-select class="min-w-[170px]" inputId="r-source" size="sm" [options]="sourceOptions" [value]="source() ?? ''"
              (valueChange)="setLocal({ source: $any($event) || null, metric: null })" />
          </div>
          <div class="flex items-center gap-2">
            <label class="text-[13px] font-medium text-muted" for="r-metric">Metric</label>
            <pq-select class="min-w-[200px]" inputId="r-metric" size="sm" [options]="metricSelect()" [value]="metric() ?? ''"
              (valueChange)="setLocal({ metric: $any($event) || null })" />
          </div>
        }
        @if (localChips().length) {
          <div class="flex flex-wrap items-center gap-1.5 lg:ml-auto" aria-label="Extra filters">
            @for (c of localChips(); track c.label) {
              <button type="button" class="chip bg-brand-50 border-transparent text-brand-600 hover:bg-brand-100" (click)="clearChip(c.clear!)" [attr.aria-label]="'Remove filter ' + c.label">
                {{ c.label }} <pq-icon name="x" [size]="12" />
              </button>
            }
          </div>
        }
      </div>
    }

    <!-- Summary cards -->
    <div class="metric-strip grid-cols-2" [class]="kpis().length === 4 ? 'md:grid-cols-4' : 'md:grid-cols-3 xl:grid-cols-5'">
      @for (k of kpis(); track k.label) {
        <pq-kpi [label]="k.label" [value]="k.value" [sub]="k.sub ?? null" [how]="k.how ?? null" [tone]="k.tone ?? 'normal'" />
      }
    </div>
    @if (search()) {
      <p class="mt-2 text-[12.5px] text-muted flex items-center gap-1"><pq-icon name="info" [size]="14" /> The summary cards show the whole report. Your search “{{ search() }}” only narrows the table and the download.</p>
    }

    <!-- Chart -->
    @if (chart(); as c) {
      <pq-panel class="mt-5 block" [title]="chartTitle()" [subtitle]="c.hint">
        @if (c.labels.length) {
          <pq-chart [labels]="c.labels" [series]="c.series" [format]="c.format" [horizontal]="!!c.horizontal" [stacked]="!!c.stacked" [height]="c.height"
            [threshold]="c.threshold ?? null" [suggestedMax]="c.max ?? null" [legend]="c.legend ?? true" [ariaLabel]="c.aria" (select)="onChart($event)" />
        } @else { <pq-empty title="No data for this selection" message="Widen the filters or clear the local filter." /> }
      </pq-panel>
    }

    <!-- Table -->
    <pq-panel class="mt-5 block" [title]="table().title" [subtitle]="table().subtitle">
      <pq-data-table [rows]="table().rows" [columns]="table().columns" [rowKey]="table().key" [clickable]="true" [searchable]="true"
        [search]="search()" (searchChange)="setLocal({ q: $event || null })" [searchText]="table().searchText" [searchPlaceholder]="table().placeholder"
        [pageSize]="table().pageSize" [caption]="def().label + ' report'" [rowLabel]="table().rowLabel" (rowClick)="onRow($event)"
        [defaultSort]="table().sort" [countNoun]="table().noun" [highlight]="table().highlight">
        <ng-template pqCell="group" let-r>
          <span class="block whitespace-nowrap font-medium text-coal">{{ r.label }}</span>
          @if (r.sub) { <span class="block whitespace-nowrap text-[12.5px] text-muted" [attr.title]="r.sub">{{ subSummary(r.sub) }}</span> }
        </ng-template>
        <ng-template pqCell="mix" let-r><span class="block font-medium text-coal">{{ r.label }}</span><span class="block text-[12.5px] text-muted">{{ r.sub }}</span></ng-template>
        <ng-template pqCell="target" let-r>
          <button type="button" class="inline-flex items-center gap-1 rounded px-1 tnum text-brand-600 underline decoration-dotted underline-offset-4 hover:bg-brand-50" (click)="$event.stopPropagation(); openTarget(r.key)" [attr.aria-label]="'Target breakdown for ' + r.label" title="See how this target is made up">{{ inr(r.target) }}<pq-icon name="info" [size]="13" /></button>
        </ng-template>
        <ng-template pqCell="achievement" let-r>
          <span class="inline-flex items-center gap-2 justify-end">
            <pq-target-bar class="w-16 hidden md:block" [ratio]="r.achievement" [label]="pct(r.achievement)" />
            <span class="tnum font-medium w-12">{{ pct(r.achievement) }}</span>
          </span>
        </ng-template>
        <ng-template pqCell="client" let-r>
          <a class="link" [routerLink]="['/patients', r.clientId]" [queryParams]="clientQ()" (click)="$event.stopPropagation()">{{ cname(r.clientId) }}</a>
          <span class="block text-[12px] text-muted">{{ r.clientId }}</span>
        </ng-template>
        <ng-template pqCell="status" let-r><pq-status [status]="r.status" /></ng-template>
        <ng-template pqCell="balance" let-r>
          <pq-status size="sm" [status]="r.state" />
        </ng-template>
        <ng-template pqCell="util" let-r>
          <span [class]="'tnum font-medium ' + ((r.utilisation ?? 1) < 0.65 ? 'text-amber-ink' : '')">{{ (r.utilisation ?? 1) < 0.65 ? '▲ ' : '' }}{{ pct(r.utilisation) }}</span>
        </ng-template>
        <ng-template pqCell="source" let-r><pq-source [name]="r.source" /></ng-template>
      </pq-data-table>
      @if (type() === 'revenue') {
        <p class="mt-3 text-[12px] text-muted">Tip: click a target amount to see how the target is made up.</p>
      }
      @if (type() === 'mix') {
        <p class="mt-3 text-[12px] text-muted">{{ dim() === 'staff' ? 'Revenue follows the employee named on the invoice. It does not measure the quality of care.' : dim() === 'service' ? 'Invoice lines add up to billed revenue. Payments are recorded per invoice, so they cannot be split by service.' : 'Covers only invoice lines that name a test device. The rest of the revenue is in the Service view.' }}</p>
      }
      @if (type() === 'profitability') {
        <p class="mt-3 max-w-4xl text-[12px] text-muted"><strong class="text-ink">How costs are split.</strong> Direct costs are staff and consumables of the unit. {{ sharedBasis }} Direct plus shared costs equal allocated costs.</p>
      }
      @if (type() === 'assessments') {
        <p class="mt-3 text-[12px] text-muted">Illustrative results. Different metrics and units are never added together; the chart only counts records.</p>
      }
    </pq-panel>

    <!-- Group drill-down drawer (invoices + expenses) -->
    <pq-drawer [open]="!!drawerGroup()" [title]="drawerGroup()?.label ?? ''" [eyebrow]="def().label + ' · ' + scope().periodDef.label" [wide]="true"
      (closed)="setLocal({ g: null })">
      @if (drawerGroup(); as dg) {
        <!-- Summary: one compact strip; each cell = coloured chip (what) + value + context line (how it is doing). -->
        <div class="metric-strip grid-cols-2 sm:grid-cols-4">
          <div class="drawer-stat">
            <p class="drawer-stat-label"><span class="kpi-mini kpi-revenue"><pq-icon name="wallet" [size]="13" /></span>Billed revenue</p>
            <p class="drawer-stat-value">{{ inr(dg.revenue) }}</p>
            <div class="mt-1.5 h-1 overflow-hidden rounded-full bg-recess" aria-hidden="true">
              <div data-bar [class]="'h-full rounded-full ' + (dg.achievement === null ? 'bg-ok' : dg.achievement < 0.7 ? 'bg-critical' : dg.achievement < 1 ? 'bg-amber' : 'bg-ok')" [style.width.%]="Math.min(100, (dg.achievement ?? 0) * 100)"></div>
            </div>
            <p [class]="'drawer-stat-sub ' + (dg.achievement === null ? '' : dg.achievement < 0.7 ? 'text-critical' : dg.achievement < 1 ? 'text-amber-ink' : 'text-ok')">{{ pct(dg.achievement) }} of target</p>
          </div>
          <div class="drawer-stat">
            <p class="drawer-stat-label"><span class="kpi-mini kpi-target"><pq-icon name="target" [size]="13" /></span>Target</p>
            <p class="drawer-stat-value">{{ inr(dg.target) }}</p>
            <p [class]="'drawer-stat-sub ' + (dg.gap > 0 ? 'text-amber-ink' : 'text-ok')">{{ dg.gap > 0 ? 'Gap ' + inr(dg.gap) : 'Target met' }}</p>
          </div>
          <div class="drawer-stat">
            <p class="drawer-stat-label"><span class="kpi-mini kpi-cost"><pq-icon name="money" [size]="13" /></span>Allocated costs</p>
            <p class="drawer-stat-value">{{ inr(dg.expenses) }}</p>
            <p class="drawer-stat-sub">{{ inr(dg.direct) }} direct, {{ inr(dg.shared) }} shared</p>
          </div>
          <div class="drawer-stat">
            <p class="drawer-stat-label"><span [class]="'kpi-mini ' + (dg.profit < 0 ? 'kpi-risk' : 'kpi-profit')"><pq-icon name="trending" [size]="13" /></span>Operating profit</p>
            <p [class]="'drawer-stat-value ' + (dg.profit < 0 ? '!text-critical' : '')">{{ inr(dg.profit) }}</p>
            <p class="drawer-stat-sub">{{ pct(dg.margin) }} margin</p>
          </div>
        </div>
        <pq-data-table class="mt-5" heading="Invoices" [dense]="true" [rows]="drawerInvoices()" [columns]="drawerInvoiceCols()" [clickable]="true" [pageSize]="8" caption="Group invoices" [rowLabel]="clientRowLabel"
          (rowClick)="openClient($event.clientId)" countNoun="invoices" [exportName]="'invoices-' + dg.key + '-' + scope().period" [defaultSort]="{ key: 'date', dir: 'asc' }">
          <ng-template pqCell="client" let-r>
            <span class="font-medium">{{ cname(r.clientId) }}</span><span class="block text-[12px] text-muted">{{ r.clientId }}</span>
          </ng-template>
        </pq-data-table>
        @if (type() === 'profitability') {
          <pq-data-table class="mt-6" heading="Allocated expenses" [dense]="true" [rows]="drawerExpenses()" [columns]="expenseCols" [pageSize]="8" caption="Group expenses" countNoun="expense rows" />
        }
      }
    </pq-drawer>

    <!-- Revenue detail drawer -->
    <pq-drawer [open]="!!mixRow()" [title]="mixRow()?.label ?? ''" [eyebrow]="'Revenue detail · ' + scope().periodDef.label" [wide]="true" [focusField]="false" (closed)="setLocal({ k: null })"
      [subtitle]="mixRow() ? mixRow()!.sub + ' · ' + inr(mixRow()!.revenue) + ' from ' + mixRow()!.patients + ' patients' : null">
      @if (mixRow()) {
        <pq-data-table heading="Invoices" [dense]="true" [rows]="mixInvoices()" [columns]="mixInvoiceCols" [clickable]="true" [pageSize]="12" caption="Invoices behind this figure" [rowLabel]="clientRowLabel" (rowClick)="openClient($event.clientId)" countNoun="invoices" [exportName]="'revenue-detail-' + dim()" />
        @if (dim() === 'staff') { <a class="pq-more mt-3" [routerLink]="['/utilisation']" [queryParams]="g({ staffId: mixRow()!.key })">Open employee details</a> }
      }
    </pq-drawer>

    <!-- Target breakdown drawer -->
    <pq-drawer [open]="!!targetGroup()" [title]="'Target breakdown · ' + (targetGroup()?.label ?? '')" eyebrow="Revenue vs target" (closed)="setLocal({ t: null })"
      [subtitle]="targetGroup() ? 'Achievement ' + pct(targetGroup()!.achievement) + ' · gap ' + inr(targetGroup()!.gap) : null">
      @if (targetGroup(); as tg) {
        <pq-data-table [rows]="targetRows()" [columns]="targetCols" caption="Target rows" countNoun="target rows" [exportName]="'targets-' + tg.key + '-' + scope().period" />
        <p class="mt-3 text-[12px] text-muted">Central sample targets (Sheets/Excel candidate). Gap = target − billed revenue; a shortfall against plan, not lost revenue.</p>
      }
    </pq-drawer>
  `,
})
export class ReportsPage {
  protected readonly Math = Math;
  readonly typeParam = input<string>('revenue', { alias: 'type' });
  private f = inject(FilterService);
  private router = inject(Router);
  private store = inject(ActionStore);

  readonly dims = DIMS;
  readonly sharedBasis = DATA.x.rules.sharedCostBasis;
  readonly dim = computed<RevenueDimension>(() => DIMS.find(d => d.id === this.f.param('by'))?.id ?? 'service');
  readonly mixRows = computed(() => revenueMix(DATA, this.scope(), this.dim()));
  readonly mixRow = computed(() => (this.type() === 'mix' ? this.mixRows().find(r => r.key === this.f.param('k')) ?? null : null));
  readonly mixInvoices = computed(() => (this.mixRow() ? revenueMixInvoices(DATA, this.scope(), this.dim(), this.mixRow()!.key) : []));
  readonly mixInvoiceCols: Column<Invoice & { part: number }>[] = [
    { key: 'id', label: 'Invoice', value: r => r.id }, { key: 'date', label: 'Date', value: r => r.date, display: r => formatDate(r.date) },
    { key: 'client', label: 'Patient', value: r => this.cname(r.clientId) }, { key: 'site', label: 'Location', value: r => this.ln(r.locationId), hideSm: true },
    { key: 'part', label: 'This item', align: 'right', value: r => r.part, display: r => formatINR(r.part), total: rows => formatINR(rows.reduce((a, r) => a + r.part, 0)) },
    { key: 'net', label: 'Whole invoice', align: 'right', value: r => r.netAmount, display: r => formatINR(r.netAmount), hideSm: true },
  ];
  readonly reports = REPORTS;
  readonly scope = this.f.scope;
  readonly type = computed<ReportType>(() => (isReportType(this.typeParam()) ? (this.typeParam() as ReportType) : 'revenue'));
  readonly def = computed(() => REPORTS.find(r => r.type === this.type())!);
  readonly group = computed<Group>(() => { const g = this.f.param('group'); return g === 'location' || g === 'site' ? g : 'department'; });
  readonly status = computed(() => this.f.param('status'));
  readonly search = computed(() => this.f.param('q') ?? '');
  readonly source = computed(() => this.f.param('source'));
  readonly metric = computed(() => this.f.param('metric'));
  readonly staffId = computed(() => this.f.param('staffId'));
  readonly view = computed(() => this.f.param('view'));
  readonly assessSources = [...new Set(DATA.assessments.map(a => a.source))];
  readonly metricOptions = computed(() => [...new Set(DATA.assessments.filter(a => !this.source() || a.source === this.source()).map(a => a.metric))]);
  readonly reportOptions: SelectOption<string>[] = REPORTS.map(r => ({ value: r.type, label: r.label }));
  readonly sourceOptions: SelectOption<string>[] = [{ value: '', label: 'All sources' }, ...this.assessSources.map(x => ({ value: x, label: x }))];
  readonly metricSelect = computed<SelectOption<string>[]>(() => [{ value: '', label: 'All metrics' }, ...this.metricOptions().map(m => ({ value: m, label: m }))]);
  readonly statusOptions = computed(() => (this.type() === 'referrals' ? ['Open', 'Converted'] : ['Attended', 'Cancelled', 'No-show']));

  constructor() {
    // Unknown report type in URL → recover to the revenue report.
    effect(() => {
      const t = this.typeParam();
      if (!isReportType(t)) untracked(() => this.router.navigate(['/reports', 'revenue'], { queryParams: this.f.params(), replaceUrl: true }));
    });
  }

  readonly hasOptions = computed(() => this.type() !== 'staff');
  /** Report-local filters only (period / location / department live in the global filter toolbar). */
  readonly localChips = computed(() => this.chips().filter(c => c.local));
  switchReport(t: string) { this.router.navigate(['/reports', t], { queryParams: this.g() }); }

  /* ---------------- Financial groups ---------------- */
  readonly groups = computed<FinGroup[]>(() => {
    const s = this.scope();
    const prior = A.priorPeriodKey(s);
    const mk = (key: string, label: string, sub: string, gs: Scope): FinGroup => {
      const fin = A.finance(DATA, gs);
      const cb = costBreakdown(DATA, gs);
      const pr = prior ? A.finance(DATA, { ...gs, ...this.periodPart(prior) }).revenue : null;
      return {
        key, label, sub, scope: gs, revenue: fin.revenue, target: fin.target, gap: fin.gap, achievement: fin.achievement,
        expenses: fin.expenses, profit: fin.profit, margin: fin.margin, invoiceCount: fin.invoiceCount, outstanding: fin.outstanding, direct: cb.direct, shared: cb.shared,
        priorRevenue: pr, change: pr ? (fin.revenue - pr) / pr : null,
      };
    };
    const out: FinGroup[] = [];
    if (this.group() === 'department') {
      for (const d of s.departmentIds) out.push(mk(d, this.dn(d), this.sitesFor({ ...s, departmentIds: [d] }), { ...s, departmentIds: [d] }));
    } else if (this.group() === 'location') {
      for (const l of s.locationIds) out.push(mk(l, this.ln(l), DATA.locationById.get(l)!.type, { ...s, locationIds: [l] }));
    } else {
      for (const d of s.departmentIds) for (const l of s.locationIds) {
        const gs = { ...s, departmentIds: [d], locationIds: [l] };
        const g = mk(`${d}-${l}`, `${this.dn(d)} · ${this.ln(l)}`, DATA.locationById.get(l)!.type, gs);
        if (g.invoiceCount || g.target || g.expenses) out.push(g);
      }
    }
    return out;
  });

  private periodPart(key: string) {
    const ps = this.f.scopeWith({ period: key });
    return { period: ps.period, periodDef: ps.periodDef, months: ps.months, periodEnd: ps.periodEnd };
  }
  private sitesFor(s: Scope) {
    const ids = new Set(A.scopedInvoices(DATA, s).map(i => i.locationId));
    A.scopedTargets(DATA, s).forEach(t => ids.add(t.locationId));
    return [...ids].sort().map(id => this.ln(id)).join(', ') || 'No site activity';
  }

  readonly fin = computed(() => A.finance(DATA, this.scope()));

  /* ---------------- Row sets per report ---------------- */
  readonly outstandingRows = computed(() => {
    let rows = collectionRows(DATA, this.scope());
    if (this.status() === 'pastdue') rows = rows.filter(i => i.state === 'Past due');
    if (this.status() === 'outstanding') rows = rows.filter(i => i.netAmount > i.paidByPeriodEnd);
    if (this.status() === 'paid') rows = rows.filter(i => i.netAmount <= i.paidByPeriodEnd);
    return rows;
  });
  readonly referralRows = computed(() => {
    const rows = A.referralRows(DATA, this.scope());
    const s = this.status();
    return s === 'Open' || s === 'Converted' ? rows.filter(r => r.status === s) : rows;
  });
  readonly staffRows = computed(() => A.staffUtilisation(DATA, this.scope()).filter(r => r.availableMinutes > 0 || r.appointments > 0));
  readonly apptBase = computed(() => {
    const rows = A.scopedAppointments(DATA, this.scope());
    return this.staffId() ? rows.filter(a => a.staffId === this.staffId()) : rows;
  });
  readonly apptRows = computed(() => {
    const s = this.status();
    return s === 'Attended' || s === 'Cancelled' || s === 'No-show' ? this.apptBase().filter(a => a.status === s) : this.apptBase();
  });
  readonly assessRows = computed(() => {
    let rows = A.assessmentRows(DATA, this.scope());
    if (this.source()) rows = rows.filter(a => a.source === this.source());
    if (this.metric()) rows = rows.filter(a => a.metric === this.metric());
    return rows;
  });

  /* ---------------- KPI summaries ---------------- */
  readonly kpis = computed<Kpi[]>(() => {
    const f = this.fin();
    switch (this.type()) {
      case 'revenue': {
        const prior = A.priorPeriodKey(this.scope());
        const pr = prior ? A.finance(DATA, this.f.scopeWith({ period: prior })).revenue : null;
        return [
          { label: 'Billed revenue', value: formatLakh(f.revenue), sub: formatINR(f.revenue), how: HOW.revenue },
          { label: 'Target', value: formatLakh(f.target), sub: formatINR(f.target), how: HOW.target },
          { label: f.gap >= 0 ? 'Gap to target' : 'Above target', value: formatLakh(Math.abs(f.gap)), sub: formatINR(Math.abs(f.gap)), tone: f.gap > 0 ? 'warning' : 'normal' },
          { label: 'Target achieved', value: formatPct(f.achievement), sub: `${f.invoiceCount} invoices`, tone: (f.achievement ?? 1) < 0.7 ? 'critical' : (f.achievement ?? 1) < 0.9 ? 'warning' : 'normal' },
          { label: 'Change vs last month', value: pr ? formatChangePct((f.revenue - pr) / pr) : '—', sub: pr ? `Oct 2026: ${formatLakh(pr)}` : 'No earlier month in the demo' },
        ];
      }
      case 'mix': {
        const m = this.mixRows(), pp = revenuePerPatient(DATA, this.scope()), sum = m.reduce((a, r) => a + r.revenue, 0);
        return [
          { label: 'Billed revenue', value: formatLakh(f.revenue), sub: formatINR(f.revenue), how: HOW.revenue },
          { label: 'In this view', value: formatLakh(sum), sub: `${formatPct(f.revenue ? sum / f.revenue : null)} of billed revenue` },
          { label: 'Average per patient', value: formatINR(pp.value), sub: `${pp.patients} patients with an invoice`, how: 'Billed revenue ÷ distinct patients with an invoice in the selection.' },
          { label: 'Largest', value: m[0] ? formatPct(m[0].share) : '—', sub: m[0]?.label ?? 'No revenue' },
        ];
      }
      case 'profitability':
        return [
          { label: 'Billed revenue', value: formatLakh(f.revenue), sub: formatINR(f.revenue), how: HOW.revenue },
          { label: 'Allocated costs', value: formatLakh(f.expenses), sub: `${formatLakh(costBreakdown(DATA, this.scope()).direct)} direct, ${formatLakh(costBreakdown(DATA, this.scope()).shared)} shared` },
          { label: 'Operating profit', value: formatLakh(f.profit), sub: formatINR(f.profit), how: HOW.profit },
          { label: 'Profit margin', value: formatPct(f.margin), sub: 'Illustrative only' },
          { label: 'Making a loss', value: String(this.groups().filter(g => g.profit < 0).length), sub: `of ${this.groups().length} shown` },
        ];
      case 'outstanding': {
        const rows = A.scopedInvoices(DATA, this.scope());
        const withBal = rows.filter(i => i.netAmount > i.paidByPeriodEnd).length;
        const late = collectionRows(DATA, this.scope()).filter(r => r.state === 'Past due');
        return [
          { label: 'Billed', value: formatLakh(f.revenue), sub: `${rows.length} invoices` },
          { label: 'Paid so far', value: formatLakh(f.collected), sub: formatINR(f.collected) },
          { label: 'Still to be paid', value: formatINR(f.outstanding), sub: `${formatPct(f.revenue ? f.outstanding / f.revenue : null)} of billed`, how: HOW.outstanding, tone: 'warning' },
          { label: 'Past due', value: formatINR(late.reduce((a, r) => a + r.balance, 0)), sub: `${late.length} of ${withBal} unpaid invoices`, tone: late.length ? 'critical' : 'normal' },
        ];
      }
      case 'referrals': {
        const s = A.referralSummary(DATA, this.scope());
        return [
          { label: 'Referred', value: String(s.eligible), sub: `${s.uniqueClients} unique patients`, how: HOW.referral },
          { label: 'Converted', value: String(s.converted) },
          { label: 'Still open', value: String(s.open), tone: s.open ? 'warning' : 'normal' },
          { label: 'Conversion rate', value: formatPct(s.rate) },
          { label: 'Most common open reason', value: s.byReason[0] ? String(s.byReason[0].count) : '—', sub: s.byReason[0]?.reason ?? 'No open referrals' },
        ];
      }
      case 'staff': {
        const t = A.staffUtilTotals(DATA, this.scope());
        const low = this.staffRows().filter(r => r.utilisation !== null && r.utilisation < 0.65).length;
        return [
          { label: 'Team members', value: String(this.staffRows().length) },
          { label: 'Hours available', value: formatHours(t.availableMinutes) },
          { label: 'Hours used', value: formatHours(t.attendedMinutes) },
          { label: 'Utilisation', value: formatPct(t.utilisation), how: HOW.staffUtil, tone: (t.utilisation ?? 1) < 0.65 ? 'warning' : 'normal' },
          { label: 'Under 65% busy', value: String(low), sub: 'Team members below the demo threshold', tone: low ? 'warning' : 'normal' },
        ];
      }
      case 'appointments': {
        const s = A.summariseAppointments(this.apptBase());
        return [
          { label: 'Appointments', value: formatNumber(s.total), how: HOW.appointments },
          { label: 'Attended', value: formatNumber(s.attended), sub: formatPct(s.attendanceRate) },
          { label: 'Cancelled', value: formatNumber(s.cancelled) },
          { label: 'Missed (no-show)', value: formatNumber(s.noShow), sub: `No-show rate ${formatPct(s.noShowRate)}` },
          { label: 'Attended hours', value: formatHours(s.attendedMinutes) },
        ];
      }
      case 'assessments': {
        const rows = this.assessRows();
        return [
          { label: 'Test results', value: String(rows.length), how: HOW.assessments },
          { label: 'Patients assessed', value: String(new Set(rows.map(r => r.clientId)).size) },
          { label: 'Sources', value: String(new Set(rows.map(r => r.source)).size), sub: [...new Set(rows.map(r => r.source))].join(' · ') || '—' },
          { label: 'Metrics', value: String(new Set(rows.map(r => r.metric)).size), sub: 'Compared within the same metric only' },
        ];
      }
    }
  });

  /* ---------------- Charts ---------------- */
  readonly chartTitle = computed(() => ({
    revenue: 'Billed revenue vs target', mix: `Billed revenue by ${DIMS.find(d => d.id === this.dim())!.label.toLowerCase()}`, profitability: 'Revenue, costs and profit', outstanding: 'Unpaid amount by department',
    referrals: 'Referral stages', staff: 'How busy each team member was', appointments: 'Appointment outcomes', assessments: 'Test results by source',
  })[this.type()]);

  readonly chart = computed<ChartCfg | null>(() => {
    const gs = this.groups();
    const short = (g: FinGroup) => (this.group() === 'department' ? DEPT_SHORT[g.key] : g.label);
    switch (this.type()) {
      case 'revenue':
        return {
          labels: gs.map(short), format: 'lakh', height: Math.max(220, gs.length * (this.group() === 'site' ? 34 : 46) + 60), horizontal: true,
          aria: 'Billed revenue versus target by group', hint: 'Click a bar to see its invoices.',
          series: [
            { label: 'Billed revenue', data: gs.map(g => g.revenue), color: gs.map(g => groupColor(g.key)), legendColor: PALETTE.brand },
            { label: 'Target', data: gs.map(g => g.target), color: PALETTE.target },
          ],
        };
      case 'mix': {
        const m = this.mixRows().slice(0, 12);
        return { labels: m.map(r => (this.dim() === 'equipment' ? r.sub : r.label)), format: 'inr', height: m.length * 34 + 50, horizontal: true, legend: false, aria: 'Billed revenue by ' + this.dim(),
          hint: `${this.mixRows().length > 12 ? 'The 12 largest. ' : ''}Colour = department. Click a bar to see its invoices.`,
          series: [{ label: 'Billed revenue', data: m.map(r => r.revenue), color: m.map(r => groupColor(r.departmentId)) }] };
      }
      case 'profitability':
        return {
          labels: gs.map(short), format: 'lakh', height: Math.max(220, gs.length * (this.group() === 'site' ? 40 : 56) + 60), horizontal: true,
          aria: 'Revenue, allocated costs and operating profit by group', hint: 'Click a bar to see its invoices and costs.',
          series: [
            { label: 'Billed revenue', data: gs.map(g => g.revenue), color: PALETTE.brand },
            { label: 'Allocated costs', data: gs.map(g => g.expenses), color: PALETTE.cost },
            { label: 'Operating profit', data: gs.map(g => g.profit), color: gs.map(g => (g.profit < 0 ? PALETTE.critical : PALETTE.profit)) },
          ],
        };
      case 'outstanding': {
        const ids = this.scope().departmentIds;
        const vals = ids.map(d => A.finance(DATA, { ...this.scope(), departmentIds: [d] }).outstanding);
        return {
          labels: ids.map(d => DEPT_SHORT[d]), format: 'inr', height: 240, legend: false,
          aria: 'Outstanding by department', hint: 'Click a bar to show only that department.',
          series: [{ label: 'Outstanding', data: vals, color: ids.map(groupColor) }],
        } as ChartCfg;
      }
      case 'referrals': {
        const s = A.referralSummary(DATA, this.scope());
        return {
          labels: ['Eligible', 'Converted', 'Open'], format: 'number', height: 200, horizontal: true,
          aria: 'Referral stages', hint: 'Click a bar to filter the list below.',
          series: [{ label: 'Referrals', data: [s.eligible, s.converted, s.open], color: [PALETTE.total, PALETTE.ok, PALETTE.amber] }],
        };
      }
      case 'staff': {
        const rows = [...this.staffRows()].sort((a, b) => (a.utilisation ?? 0) - (b.utilisation ?? 0));
        return {
          labels: rows.map(r => `${r.name} (${r.locationId})`), format: 'pct', height: Math.max(160, rows.length * 26 + 50), horizontal: true, threshold: 0.65, max: 1,
          aria: 'Utilisation by employee', hint: 'Colour = department, dashed line = 65%. Click a bar for that person’s details.',
          series: [{ label: 'Utilisation', data: rows.map(r => r.utilisation), color: rows.map(r => groupColor(r.departmentId)) }],
        };
      }
      case 'appointments': {
        const s = A.summariseAppointments(this.apptBase());
        return {
          labels: ['Attended', 'Cancelled', 'No-show'], format: 'number', height: 180, horizontal: true,
          aria: 'Appointment outcomes', hint: 'Click a bar to filter the list below.',
          series: [{ label: 'Appointments', data: [s.attended, s.cancelled, s.noShow], color: [PALETTE.ok, PALETTE.amber, PALETTE.critical] }],
        };
      }
      case 'assessments': {
        const rows = A.assessmentRows(DATA, this.scope()).filter(a => !this.metric() || a.metric === this.metric());
        const months = [...new Set(rows.map(r => r.date.slice(0, 7)))].sort();
        return {
          labels: this.assessSources, format: 'number', height: 220, stacked: true,
          aria: 'Count of assessment records by source and month', hint: 'Number of results per source. Click a bar to filter.',
          series: months.map((m, i) => ({ label: m === '2026-10' ? 'Oct 2026' : m === '2026-11' ? 'Nov 2026' : m, data: this.assessSources.map(s => rows.filter(r => r.source === s && r.date.startsWith(m)).length), color: i === 0 ? PALETTE.assessmentsPrevious : PALETTE.assessments })),
        };
      }
    }
  });

  onChart(e: ChartSelection) {
    switch (this.type()) {
      case 'mix': { const m = this.mixRows()[e.index]; if (m) this.setLocal({ k: m.key }, false); break; }
      case 'revenue': case 'profitability': { const g = this.groups()[e.index]; if (g) this.setLocal({ g: g.key }, false); break; }
      case 'outstanding': this.setGlobal({ department: this.scope().departmentIds[e.index] }); break;
      case 'referrals': this.setLocal({ status: e.index === 0 ? null : e.label }); break;
      case 'appointments': this.setLocal({ status: e.label }); break;
      case 'staff': {
        const rows = [...this.staffRows()].sort((a, b) => (a.utilisation ?? 0) - (b.utilisation ?? 0));
        const r = rows[e.index]; if (r) this.openStaff(r);
        break;
      }
      case 'assessments': this.setLocal({ source: e.label === this.source() ? null : e.label, metric: null }); break;
    }
  }

  /* ---------------- Tables ---------------- */
  readonly invoiceCols: Column<Invoice>[] = [
    { key: 'id', label: 'Invoice', value: r => r.id },
    { key: 'date', label: 'Date', value: r => r.date, display: r => formatDate(r.date) },
    { key: 'client', label: 'Patient', value: r => r.clientId },
    { key: 'scope', label: 'Department / site', value: r => `${this.dn(r.departmentId)} · ${this.ln(r.locationId)}`, hideSm: true },
    { key: 'staff', label: 'Staff', value: r => DATA.staffById.get(r.staffId)?.name ?? r.staffId, hideSm: true },
    { key: 'net', label: 'Net billed', align: 'right', value: r => r.netAmount, display: r => formatINR(r.netAmount), total: rows => formatINR(rows.reduce((a, r) => a + r.netAmount, 0)) },
    { key: 'paid', label: 'Paid', align: 'right', value: r => r.paidByPeriodEnd, display: r => formatINR(r.paidByPeriodEnd), total: rows => formatINR(rows.reduce((a, r) => a + r.paidByPeriodEnd, 0)) },
    { key: 'clientName', label: 'Patient name', value: r => this.cname(r.clientId), csvOnly: true },
    { key: 'source', label: 'Source', value: r => r.source, csvOnly: true },
  ];
  readonly expenseCols: Column<Expense>[] = [
    { key: 'id', label: 'Expense', value: r => r.id },
    { key: 'month', label: 'Month', value: r => r.month },
    { key: 'scope', label: 'Department / site', value: r => `${this.dn(r.departmentId)} · ${this.ln(r.locationId)}` },
    { key: 'cat', label: 'Category', value: r => r.category, hideSm: true },
    { key: 'amt', label: 'Amount', align: 'right', value: r => r.amount, display: r => formatINR(r.amount), total: rows => formatINR(rows.reduce((a, r) => a + r.amount, 0)) },
  ];
  readonly targetCols: Column<Target>[] = [
    { key: 'month', label: 'Month', value: r => r.month },
    { key: 'dept', label: 'Department', value: r => this.dn(r.departmentId) },
    { key: 'site', label: 'Site', value: r => this.ln(r.locationId) },
    { key: 'amt', label: 'Target', align: 'right', value: r => r.amount, display: r => formatINR(r.amount), total: rows => formatINR(rows.reduce((a, r) => a + r.amount, 0)) },
  ];
  readonly clientRowLabel = (r: { clientId: string }) => `Open patient profile ${r.clientId}`;

  readonly table = computed(() => {
    const sumInr = (f: (r: any) => number) => (rows: any[]) => formatINR(rows.reduce((a, r) => a + f(r), 0));
    const base = { key: (r: any) => String(r.id ?? r.key ?? r.staffId), pageSize: 10, sort: null as { key: string; dir: 'asc' | 'desc' } | null, highlight: (_r: any) => false };
    switch (this.type()) {
      case 'revenue': {
        const cols: Column<FinGroup>[] = [
          { key: 'group', label: this.groupLabel(), value: r => r.label },
          { key: 'revenue', label: 'Billed revenue', align: 'right', value: r => r.revenue, display: r => formatINR(r.revenue), total: sumInr(r => r.revenue) },
          { key: 'target', label: 'Target', align: 'right', value: r => r.target, total: sumInr(r => r.target) },
          { key: 'gap', label: 'Gap', align: 'right', value: r => r.gap, display: r => formatINR(r.gap), total: sumInr(r => r.gap), hideSm: true },
          { key: 'achievement', label: 'Achievement', align: 'right', value: r => r.achievement, csv: r => pctCsv(r.achievement), total: rows => formatPct(this.ratioOf(rows, 'revenue', 'target')) },
          { key: 'prior', label: 'Oct 2026', align: 'right', value: r => r.priorRevenue, display: r => formatINR(r.priorRevenue), total: rows => (A.priorPeriodKey(this.scope()) ? formatINR(rows.reduce((a, r) => a + (r.priorRevenue ?? 0), 0)) : '—'), hideSm: true, headerTitle: 'Prior-month billed revenue (November only)' },
          { key: 'change', label: 'Change', align: 'right', value: r => r.change, csv: r => pctCsv(r.change), display: r => formatChangePct(r.change), hideSm: true },
          { key: 'invoices', label: 'Invoices', align: 'right', value: r => r.invoiceCount, total: rows => String(rows.reduce((a, r) => a + r.invoiceCount, 0)) },
        ];
        return { ...base, title: `Revenue by ${this.groupLabel().toLowerCase()}`, subtitle: 'Click a row to see its invoices.', rows: this.groups(), columns: cols as Column<any>[],
          key: (r: any) => r.key, searchText: (r: any) => r.label, placeholder: 'Search group…', rowLabel: (r: any) => `Open invoices for ${r.label}`, noun: 'groups',
          highlight: (r: any) => this.view() === 'target' && r.achievement !== null && r.achievement < 0.7 };
      }
      case 'mix': {
        const staff = this.dim() === 'staff';
        const cols: Column<RevenueMixRow>[] = [
          { key: 'mix', label: DIMS.find(d => d.id === this.dim())!.label, value: r => r.label },
          { key: 'revenue', label: 'Billed', align: 'right', value: r => r.revenue, display: r => formatINR(r.revenue), total: sumInr(r => r.revenue) },
          { key: 'share', label: 'Share', align: 'right', value: r => r.share, csv: r => pctCsv(r.share), display: r => formatPct(r.share) },
          { key: 'patients', label: 'Patients', align: 'right', value: r => r.patients, hideSm: true, headerTitle: 'One patient can appear in several rows, so this column has no total' },
          { key: 'per', label: 'Average per patient', align: 'right', value: r => r.perPatient, display: r => formatINR(r.perPatient), hideSm: true },
          ...(staff ? [
            { key: 'collected', label: 'Collected', align: 'right', value: (r: RevenueMixRow) => r.collected, display: (r: RevenueMixRow) => formatINR(r.collected), total: sumInr(r => r.collected), hideSm: true },
            { key: 'outstanding', label: 'Outstanding', align: 'right', value: (r: RevenueMixRow) => r.outstanding, display: (r: RevenueMixRow) => formatINR(r.outstanding), total: sumInr(r => r.outstanding), hideSm: true },
          ] as Column<RevenueMixRow>[] : []),
          { key: 'sub', label: 'Details', value: r => r.sub, csvOnly: true },
        ];
        return { ...base, title: this.chartTitle(), subtitle: 'Click a row to see its invoices.', rows: this.mixRows(), columns: cols as Column<any>[], key: (r: any) => r.key, searchText: (r: any) => `${r.label} ${r.sub}`, placeholder: 'Search…', rowLabel: (r: any) => `Open invoices for ${r.label}`, noun: 'rows', sort: { key: 'revenue', dir: 'desc' as const } };
      }
      case 'profitability': {
        const cols: Column<FinGroup>[] = [
          { key: 'group', label: this.groupLabel(), value: r => r.label },
          { key: 'revenue', label: 'Billed revenue', align: 'right', value: r => r.revenue, display: r => formatINR(r.revenue), total: sumInr(r => r.revenue) },
          { key: 'direct', label: 'Direct costs', align: 'right', value: r => r.direct, display: r => formatINR(r.direct), total: sumInr(r => r.direct), hideSm: true },
          { key: 'shared', label: 'Shared costs', align: 'right', value: r => r.shared, display: r => formatINR(r.shared), total: sumInr(r => r.shared), hideSm: true },
          { key: 'expenses', label: 'Allocated costs', align: 'right', value: r => r.expenses, display: r => formatINR(r.expenses), total: sumInr(r => r.expenses) },
          { key: 'profit', label: 'Operating profit', align: 'right', value: r => r.profit, display: r => formatINR(r.profit), total: sumInr(r => r.profit) },
          { key: 'margin', label: 'Margin', align: 'right', value: r => r.margin, csv: r => pctCsv(r.margin), display: r => formatPct(r.margin), total: rows => formatPct(this.ratioOf(rows, 'profit', 'revenue')) },
        ];
        return { ...base, title: `Operating profit by ${this.groupLabel().toLowerCase()}`, subtitle: 'Illustrative cost allocation. Click a row to see invoices and costs.', rows: this.groups(), columns: cols as Column<any>[],
          key: (r: any) => r.key, searchText: (r: any) => r.label, placeholder: 'Search group…', rowLabel: (r: any) => `Open invoices and expenses for ${r.label}`, noun: 'groups' };
      }
      case 'outstanding': {
        const cols: Column<CollectionRow>[] = [
          { key: 'id', label: 'Invoice', value: r => r.id },
          { key: 'date', label: 'Date', value: r => r.date, display: r => formatDate(r.date) },
          { key: 'client', label: 'Patient', value: r => r.clientId },
          { key: 'scope', label: 'Department / site', value: r => `${this.dn(r.departmentId)} · ${this.ln(r.locationId)}`, hideSm: true },
          { key: 'net', label: 'Billed', align: 'right', value: r => r.netAmount, display: r => formatINR(r.netAmount), total: sumInr(r => r.netAmount) },
          { key: 'paid', label: 'Paid', align: 'right', value: r => r.paidByPeriodEnd, display: r => formatINR(r.paidByPeriodEnd), total: sumInr(r => r.paidByPeriodEnd) },
          { key: 'remaining', label: 'Still due', align: 'right', value: r => r.netAmount - r.paidByPeriodEnd, display: r => formatINR(r.netAmount - r.paidByPeriodEnd), total: sumInr(r => r.netAmount - r.paidByPeriodEnd) },
          { key: 'due', label: 'Due date', value: r => r.dueDate, display: r => formatDate(r.dueDate), hideSm: true },
          { key: 'balance', label: 'Status', value: r => r.state },
          { key: 'clientName', label: 'Patient name', value: r => this.cname(r.clientId), csvOnly: true },
        ];
        return { ...base, title: 'Invoices', subtitle: 'Invoices from this period only. Click a row to open the patient.', rows: this.outstandingRows(), columns: cols as Column<any>[],
          searchText: (r: any) => `${r.id} ${r.clientId} ${this.cname(r.clientId)}`, placeholder: 'Search invoice or patient…', rowLabel: (r: any) => `Open patient ${r.clientId}`, noun: 'invoices',
          sort: { key: 'remaining', dir: 'desc' as const } };
      }
      case 'referrals': {
        const cols: Column<A.ReferralRow>[] = [
          { key: 'id', label: 'Referral', value: r => r.id },
          { key: 'client', label: 'Patient', value: r => r.clientId },
          { key: 'origin', label: 'Origin', value: r => `${this.dn(r.originDepartmentId)} · ${this.ln(r.originLocationId)}`, hideSm: true },
          { key: 'dest', label: 'Destination', value: r => `${this.dn(r.departmentId)} · ${this.ln(r.locationId)}` },
          { key: 'eligible', label: 'Eligible', value: r => r.eligibleDate, display: r => formatDate(r.eligibleDate) },
          { key: 'status', label: 'Status', value: r => r.status },
          { key: 'reason', label: 'Reason', value: r => r.reason ?? '—', hideSm: true },
          { key: 'converted', label: 'Converted date', value: r => r.convertedDate, csvOnly: true },
          { key: 'clientName', label: 'Patient name', value: r => r.clientName, csvOnly: true },
        ];
        return { ...base, title: 'Referrals', subtitle: 'Click a row to open the patient.', rows: this.referralRows(), columns: cols as Column<any>[],
          searchText: (r: any) => `${r.id} ${r.clientId} ${r.clientName}`, placeholder: 'Search patient or referral…', rowLabel: (r: any) => `Open patient ${r.clientName}`, noun: 'referrals',
          sort: { key: 'client', dir: 'asc' as const } };
      }
      case 'staff': {
        const cols: Column<A.StaffUtilRow>[] = [
          { key: 'name', label: 'Employee', value: r => r.name },
          { key: 'role', label: 'Role', value: r => r.role, hideSm: true },
          { key: 'scope', label: 'Department / site', value: r => `${this.dn(r.departmentId)} · ${this.ln(r.locationId)}` },
          { key: 'avail', label: 'Available h', align: 'right', value: r => r.availableMinutes / 60, display: r => formatNumber(r.availableMinutes / 60), total: rows => formatNumber(rows.reduce((a, r) => a + r.availableMinutes, 0) / 60) },
          { key: 'att', label: 'Attended h', align: 'right', value: r => r.attendedMinutes / 60, display: r => formatNumber(r.attendedMinutes / 60), total: rows => formatNumber(rows.reduce((a, r) => a + r.attendedMinutes, 0) / 60) },
          { key: 'util', label: 'Utilisation', align: 'right', value: r => r.utilisation, csv: r => pctCsv(r.utilisation), total: rows => formatPct(A.utilisationTotals(rows).utilisation) },
          { key: 'rev', label: 'Attributed revenue', align: 'right', value: r => r.revenue, display: r => formatINR(r.revenue), total: sumInr(r => r.revenue) },
          { key: 'appts', label: 'Attended appts', align: 'right', value: r => r.attended, total: rows => formatNumber(rows.reduce((a, r) => a + r.attended, 0)) },
          { key: 'staffId', label: 'Staff ID', value: r => r.staffId, csvOnly: true },
        ];
        return { ...base, title: 'Team members', subtitle: 'Click a row for that person’s details.', rows: this.staffRows(), columns: cols as Column<any>[],
          key: (r: any) => r.staffId, searchText: (r: any) => `${r.name} ${r.staffId} ${this.dn(r.departmentId)} ${this.ln(r.locationId)}`, placeholder: 'Search employee…',
          rowLabel: (r: any) => `Open detail for ${r.name}`, noun: 'staff', sort: { key: 'util', dir: 'asc' as const } };
      }
      case 'appointments': {
        const cols: Column<Appointment>[] = [
          { key: 'date', label: 'Date', value: r => `${r.date} ${String(r.startHour).padStart(2, '0')}`, display: r => formatDate(r.date) },
          { key: 'time', label: 'Time', value: r => r.startHour, display: r => `${String(r.startHour).padStart(2, '0')}:00` },
          { key: 'staff', label: 'Staff', value: r => DATA.staffById.get(r.staffId)?.name ?? r.staffId, hideSm: true },
          { key: 'client', label: 'Patient', value: r => r.clientId },
          { key: 'site', label: 'Department / site', value: r => `${this.dn(r.departmentId)} · ${this.ln(r.locationId)}`, hideSm: true },
          { key: 'status', label: 'Status', value: r => r.status },
          { key: 'dur', label: 'Duration', align: 'right', value: r => r.durationMinutes, display: r => `${r.durationMinutes} min`, total: rows => formatHours(rows.reduce((a, r) => a + r.durationMinutes, 0)) },
          { key: 'id', label: 'Appointment ID', value: r => r.id, csvOnly: true },
          { key: 'room', label: 'Room', value: r => r.roomId, csvOnly: true },
          { key: 'equipment', label: 'Equipment', value: r => r.equipmentId, csvOnly: true },
        ];
        return { ...base, title: 'Appointments', subtitle: 'Read-only sample from the scheduling system. Click a row to open the patient.', rows: this.apptRows(), columns: cols as Column<any>[],
          searchText: (r: any) => `${r.clientId} ${this.cname(r.clientId)} ${DATA.staffById.get(r.staffId)?.name ?? ''}`, placeholder: 'Search patient or staff…',
          rowLabel: (r: any) => `Open patient ${r.clientId}`, noun: 'appointments', pageSize: 15, sort: { key: 'date', dir: 'asc' as const } };
      }
      case 'assessments': {
        const cols: Column<A.AssessmentRow>[] = [
          { key: 'date', label: 'Date', value: r => r.date, display: r => formatDate(r.date) },
          { key: 'client', label: 'Patient', value: r => r.clientId },
          { key: 'source', label: 'Source', value: r => r.source },
          { key: 'metric', label: 'Metric', value: r => r.metric },
          { key: 'value', label: 'Value', align: 'right', value: r => r.value, display: r => `${r.value}` },
          { key: 'unit', label: 'Unit', value: r => r.unit },
          { key: 'scope', label: 'Recorded at', value: r => `${this.dn(r.departmentId)} · ${this.ln(r.locationId)}`, hideSm: true },
          { key: 'id', label: 'Record ID', value: r => r.id, csvOnly: true },
        ];
        return { ...base, title: 'Test results', subtitle: 'Click a row to open the patient.', rows: this.assessRows(), columns: cols as Column<any>[],
          searchText: (r: any) => `${r.clientId} ${r.clientName}`, placeholder: 'Search patient…', rowLabel: (r: any) => `Open patient ${r.clientName}`, noun: 'records',
          sort: { key: 'client', dir: 'asc' as const } };
      }
    }
  });

  onRow(r: any) {
    switch (this.type()) {
      case 'mix': this.setLocal({ k: r.key }, false); break;
      case 'revenue': case 'profitability': this.setLocal({ g: r.key }, false); break;
      case 'staff': this.openStaff(r); break;
      default: this.openClient(r.clientId);
    }
  }

  /* ---------------- Drawers ---------------- */
  readonly drawerGroup = computed(() => {
    const k = this.f.param('g');
    return k && (this.type() === 'revenue' || this.type() === 'profitability') ? this.groups().find(g => g.key === k) ?? null : null;
  });
  readonly drawerInvoices = computed(() => (this.drawerGroup() ? A.scopedInvoices(DATA, this.drawerGroup()!.scope) : []));
  /** Drawer invoice columns: the group already fixes the department or the site, so show only the part that varies. */
  readonly drawerInvoiceCols = computed<Column<Invoice>[]>(() => {
    const sc = this.drawerGroup()?.scope;
    const oneDept = sc?.departmentIds.length === 1, oneSite = sc?.locationIds.length === 1;
    return this.invoiceCols.flatMap(c => {
      if (c.key === 'scope') {
        if (oneDept && oneSite) return [];
        if (oneDept) return [{ ...c, label: 'Site', value: (r: Invoice) => this.ln(r.locationId), wrap: true }];
        if (oneSite) return [{ ...c, label: 'Department', value: (r: Invoice) => this.dn(r.departmentId), wrap: true }];
        return [{ ...c, wrap: true }];
      }
      return c.key === 'staff' ? [{ ...c, wrap: true }] : [c];
    });
  });
  readonly drawerExpenses = computed(() => (this.drawerGroup() ? A.scopedExpenses(DATA, this.drawerGroup()!.scope) : []));
  readonly targetGroup = computed(() => {
    const k = this.f.param('t');
    return k && this.type() === 'revenue' ? this.groups().find(g => g.key === k) ?? null : null;
  });
  readonly targetRows = computed(() => (this.targetGroup() ? A.scopedTargets(DATA, this.targetGroup()!.scope) : []));
  /** "A, B, C" site lists collapse to "3 sites" (full list in the tooltip). */
  subSummary(sub: string) { const n = sub.split(', ').length; return n > 1 ? n + ' sites' : sub; }
  openTarget(key: string) { this.setLocal({ t: key }, false); }

  /* ---------------- Chips, links, export ---------------- */
  readonly chips = computed(() => {
    const s = this.scope();
    const out: { label: string; clear: Record<string, string | null> | null; local?: boolean }[] = [
      { label: s.periodDef.label, clear: s.period !== DEFAULT_PERIOD ? { period: DEFAULT_PERIOD } : null },
      { label: locationLabel(s.location), clear: s.location !== 'all' ? { location: 'all' } : null },
      { label: departmentLabel(s.department), clear: s.department !== 'all' ? { department: 'all' } : null },
    ];
    const n0 = out.length;
    if (this.staffId() && this.type() === 'appointments') out.push({ label: `Staff: ${DATA.staffById.get(this.staffId()!)?.name ?? this.staffId()}`, clear: { staffId: null } });
    if (this.search()) out.push({ label: `Search: “${this.search()}”`, clear: { q: null } });
    return out.map((c, i) => ({ ...c, local: i >= n0 }));
  });

  /** Department-scoped financial reports link to the Action Centre (no implication of revenue impact). */
  readonly relatedActions = computed<number | null>(() => {
    if (!['revenue', 'mix', 'profitability', 'outstanding'].includes(this.type()) || this.scope().department === 'all') return null;
    return A.actionsInScope(this.store.actions(), this.scope()).length;
  });

  readonly exportName = computed(() => `${this.type()}${this.type() === 'mix' ? '-' + this.dim() : ''}-report-${this.scope().period}-${this.scope().location}-${this.scope().department}${this.status() ? '-' + this.status() : ''}`.replace(/\.\./g, '_'));

  exportMain() {
    const t = this.table();
    const q = this.search().trim().toLowerCase();
    const rows = q ? t.rows.filter((r: any) => t.searchText(r).toLowerCase().includes(q)) : t.rows;
    downloadCsv(`${this.exportName()}.csv`, toCsv(rows, t.columns.map(c => ({ header: c.csv ? `${c.label} (%)` : c.label, value: c.csv ?? c.value }))));
  }

  clearChip(p: Record<string, string | null>) {
    const global = ['period', 'location', 'department'];
    if (Object.keys(p).some(k => global.includes(k))) this.f.set(p as never);
    else this.setLocal(p);
  }

  g(extra: Record<string, string | null> = {}) { return this.f.params(extra); }
  clientQ() { return this.f.query(); }
  setLocal(p: Record<string, string | null>, replace = true) { this.f.setLocal(p, replace); }
  setGlobal(p: Record<string, string>) { this.f.set(p); }
  openClient(id: string) { this.router.navigate(['/patients', id], { queryParams: this.f.query() }); }
  openStaff(r: A.StaffUtilRow) { this.router.navigate(['/utilisation'], { queryParams: this.f.params({ staffId: r.staffId }) }); }

  groupLabel() { return ({ department: 'Department', location: 'Site', site: 'Department × site' } as const)[this.group()]; }
  ratioOf(rows: any[], num: string, den: string) {
    const n = rows.reduce((a, r) => a + r[num], 0), d = rows.reduce((a, r) => a + r[den], 0);
    return d > 0 ? n / d : null;
  }
  dn(id: string) { return DATA.departmentById.get(id as DepartmentId)?.name ?? id; }
  ln(id: string) { return DATA.locationById.get(id)?.name ?? id; }
  cname(id: string) { return DATA.clientById.get(id)?.name ?? id; }
  inr(n: number) { return formatINR(n); }
  pct(n: number | null) { return formatPct(n); }
  tone(s: string) { return toneFor(s); }
}
