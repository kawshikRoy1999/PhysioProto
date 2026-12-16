import { ChangeDetectionStrategy, Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { DepartmentId } from '../../core/data/models';
import * as A from '../../core/selectors/analytics';
import { ActionStore } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { formatDate, formatNumber, formatPct } from '../../core/utils/format';
import { scopeLabel } from '../../core/utils/scope-label';
import { ChartSelection, ChartSeries, Column, HOW, PALETTE, SHARED, TabDef } from '../../shared';
import { LifecycleTabComponent } from './lifecycle-tab.component';

type Tab = 'referrals' | 'leads' | 'active' | 'programmes' | 'lifecycle';

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-journey',
  imports: [RouterLink, LifecycleTabComponent, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header title="Patient Journey" [subtitle]="'Referrals, new leads, active patients and programmes · ' + scopeText()"
      [crumbs]="[{ label: 'Business Overview', link: ['/dashboard'], query: base() }, { label: 'Patient Journey' }]">
      <a class="btn-secondary" [routerLink]="['/reports', 'referrals']" [queryParams]="base({ status: tab() === 'referrals' ? status() : null })"><pq-icon name="report" [size]="16" /> Referral report</a>
    </pq-page-header>

    <pq-tabs [tabs]="tabs()" [active]="tab()" (activeChange)="setTab($event)" label="Patient journey views" />

    <div class="mt-4" role="tabpanel" [attr.aria-labelledby]="'tab-' + tab()">
      @switch (tab()) {
        @case ('lifecycle') { <pq-lifecycle-tab /> }
        @case ('referrals') {
          <div class="grid gap-4 lg:grid-cols-3">
            <pq-panel class="lg:col-span-2" title="Referral funnel" [subtitle]="'Patients referred to ' + destText() + '. Click a stage to filter the list.'">
              <pq-info panel-actions title="Referral conversion" [text]="HOW.referral" />
              <div class="grid grid-cols-3 gap-3" role="group" aria-label="Referral stages">
                @for (s of stages(); track s.id) {
                  <button type="button" [attr.aria-pressed]="status() === s.id" (click)="setStatus(s.id)"
                    [class]="'rounded-xl border-2 p-3 text-left transition ' + (status() === s.id ? 'border-brand bg-brand-50' : 'border-line hover:border-brand/50')">
                    <span class="flex items-center gap-1.5 text-[12.5px] font-medium text-muted"><span [class]="'size-2.5 rounded-full ' + s.dot"></span>{{ s.label }}</span>
                    <span class="mt-1 block text-[26px] font-semibold text-coal tnum leading-none">{{ s.n }}</span>
                    <span class="mt-1 block text-[12px] text-muted tnum">{{ s.sub }}</span>
                    <span class="mt-2 block h-1.5 rounded-full bg-white"><pq-chart [mini]="refSum().eligible" [height]="6" [series]="[{ label: 'Value', data: [s.n], color: s.bar }]" /></span>
                  </button>
                }
              </div>
              <p class="mt-5 mb-2 text-[13px] font-semibold text-coal">Where referrals come from</p>
              @if (refSum().flows.length) {
                <ul class="space-y-2">
                  @for (fl of refSum().flows; track $index) {
                    <li class="rounded-lg border border-line px-3 py-2.5">
                      <div class="grid grid-cols-[1fr_20px_1fr] items-center gap-2 text-[13px]">
                        <span class="min-w-0"><span class="block text-[11.5px] text-muted">From</span><span class="block truncate font-medium text-ink">{{ dn(fl.originDepartmentId) }}</span><span class="block truncate text-[12px] text-muted">{{ ln(fl.originLocationId) }}</span></span>
                        <span class="text-brand"><pq-icon name="arrow-right" [size]="16" /></span>
                        <span class="min-w-0"><span class="block text-[11.5px] text-muted">To</span><span class="block truncate font-semibold text-coal">{{ dn(fl.departmentId) }}</span><span class="block truncate text-[12px] text-muted">{{ ln(fl.locationId) }}</span></span>
                      </div>
                      <div class="mt-2 flex items-center gap-3">
                        <span class="flex h-2 flex-1 overflow-hidden rounded-full bg-[#e9e9e9]" role="img" [attr.aria-label]="fl.converted + ' converted, ' + fl.open + ' open of ' + fl.eligible">
                          <pq-chart class="w-full" [mini]="fl.eligible" [height]="8" [series]="[{ label: 'Converted', data: [fl.converted], color: PALETTE.ok }, { label: 'Open', data: [fl.open], color: PALETTE.amber + 'cc' }]" />
                        </span>
                        <span class="shrink-0 text-[12.5px] text-muted tnum"><strong class="font-semibold text-coal">{{ fl.eligible }}</strong> referred · {{ fl.converted }} converted · {{ fl.open }} open</span>
                      </div>
                    </li>
                  }
                </ul>
                <p class="mt-2 flex gap-4 text-[12px] text-muted"><span class="flex items-center gap-1"><span class="size-2.5 rounded-sm bg-ok"></span>Converted</span><span class="flex items-center gap-1"><span class="size-2.5 rounded-sm bg-amber/80"></span>Open</span></p>
              } @else { <pq-empty title="No referral flows in this selection" /> }
            </pq-panel>
            <pq-panel title="Why referrals are still open" subtitle="Illustrative reasons. Click one to filter the list.">
              @if (refSum().byReason.length) {
                <ul class="space-y-1.5" role="group" aria-label="Filter by reason">
                  @for (r of refSum().byReason; track r.reason) {
                    <li>
                      <button type="button" [attr.aria-pressed]="reason() === r.reason" (click)="toggleReason(r.reason)"
                        [class]="'w-full rounded-lg border px-3 py-2 text-left transition ' + (reason() === r.reason ? 'border-brand bg-brand-50' : 'border-line hover:border-brand/50')">
                        <span class="flex items-center justify-between text-[13px]"><span>{{ r.reason }}</span><strong class="tnum">{{ r.count }}</strong></span>
                        <span class="mt-1.5 block h-1.5 rounded-full bg-canvas"><pq-chart [mini]="refSum().open" [height]="6" [series]="[{ label: 'Value', data: [r.count], color: PALETTE.amber }]" /></span>
                      </button>
                    </li>
                  }
                </ul>
                @if (reason()) {
                  <button type="button" class="chip mt-2 hover:border-brand" (click)="setLocal({ reason: null })">Reason: {{ reason() }} <pq-icon name="x" [size]="12" /></button>
                }
              } @else { <pq-empty title="No open referrals" message="All referrals in this selection are converted, or there are none." /> }
              <p class="mt-3 text-[12px] text-muted">Reasons are illustrative labels in the demo data. Assigned follow-ups remain opportunities until conversion is recorded in the source.</p>
            </pq-panel>
          </div>

          <pq-panel class="mt-4 block" [title]="statusTitle()" [subtitle]="'Destination department/site determines filtering · originating clinic shown separately · ' + scope().periodDef.label">
            <div panel-actions class="flex flex-wrap gap-1.5">
              @for (chip of refChips(); track chip.label) {
                <button type="button" class="chip hover:border-brand" (click)="setLocal(chip.clear)">{{ chip.label }} <pq-icon name="x" [size]="12" /></button>
              }
            </div>
            <pq-data-table [rows]="refRows()" [columns]="refCols" [rowKey]="refKey" [clickable]="true" [searchable]="true" [search]="search()" (searchChange)="setSearch($event)"
              searchPlaceholder="Search patient name or ID…" [searchText]="refSearch" caption="Referral records" [rowLabel]="refLabel" (rowClick)="openReferral($event)"
              [defaultSort]="{ key: 'client', dir: 'asc' }" [pageSize]="10" countNoun="referrals" [exportName]="'referrals-' + scope().period + '-' + status()"
              emptyTitle="No referrals match" emptyText="Change the stage, search or filters.">
              <ng-template pqCell="client" let-r>
                <span class="font-medium text-coal">{{ r.clientName }}</span><span class="block text-[12px] text-muted">{{ r.clientId }} · {{ r.id }}</span>
              </ng-template>
              <ng-template pqCell="origin" let-r><span class="text-[13px]">{{ dn(r.originDepartmentId) }}</span><span class="block text-[12px] text-muted">{{ ln(r.originLocationId) }}</span></ng-template>
              <ng-template pqCell="dest" let-r><span class="text-[13px] font-medium">{{ dn(r.departmentId) }}</span><span class="block text-[12px] text-muted">{{ ln(r.locationId) }}</span></ng-template>
              <ng-template pqCell="status" let-r><pq-status [status]="r.status" /></ng-template>
              <ng-template pqCell="action" let-r>
                @if (actionFor(r.id); as a) {
                  <a class="inline-flex" [routerLink]="['/actions']" [queryParams]="base({ department: 'all', location: 'all', actionId: a.id })" (click)="$event.stopPropagation()">
                    <pq-status [status]="a.status" [label]="a.id + ' · ' + a.status" />
                  </a>
                } @else { <span class="text-muted/60" aria-label="No linked action">—</span> }
              </ng-template>
              <ng-template pqCell="open" let-r><span class="text-brand"><pq-icon name="chevron-right" [size]="16" /></span></ng-template>
            </pq-data-table>
          </pq-panel>
        }

        @case ('leads') {
          <div class="grid gap-4 lg:grid-cols-3">
            <div class="grid grid-cols-3 gap-3 lg:col-span-3">
              @for (s of leadStages(); track s.id) {
                <button type="button" [attr.aria-pressed]="leadStatus() === s.id" (click)="setLocal({ status: s.id === 'all' ? null : s.id })"
                  [class]="'card p-4 text-left border-2 ' + (leadStatus() === s.id ? '!border-brand bg-brand-50' : 'hover:border-brand/50')">
                  <span class="text-[12.5px] font-medium text-muted">{{ s.label }}</span>
                  <span class="block text-[26px] font-semibold text-coal tnum">{{ s.n }}</span>
                  <span class="text-[12px] text-muted">{{ s.sub }}</span>
                </button>
              }
            </div>
            <pq-panel title="Leads by channel" subtitle="Where new leads came from. Click a channel to filter.">
              <pq-info panel-actions title="Lead conversion" [text]="HOW.leadConversion" />
              <pq-chart [labels]="channelChart().labels" [series]="channelChart().series" [stacked]="true" [height]="220" ariaLabel="Leads by channel, converted and not converted" (select)="setChannel($event)" />
            </pq-panel>
            <pq-panel class="lg:col-span-2" title="New leads" [subtitle]="leadRows().length + ' lead events in scope'">
              <div panel-actions class="flex gap-1.5">
                @if (channel()) { <button type="button" class="chip hover:border-brand" (click)="setLocal({ channel: null })">Channel: {{ channel() }} <pq-icon name="x" [size]="12" /></button> }
              </div>
              <pq-data-table [rows]="leadRows()" [columns]="leadCols" [clickable]="true" [searchable]="true" [search]="search()" (searchChange)="setSearch($event)"
                [searchText]="leadSearch" searchPlaceholder="Search patient…" caption="Lead events" [rowLabel]="clientRowLabel" (rowClick)="openClient($event.clientId)"
                [defaultSort]="{ key: 'date', dir: 'asc' }" countNoun="lead events" [exportName]="'leads-' + scope().period">
                <ng-template pqCell="client" let-r><span class="font-medium text-coal">{{ r.clientName }}</span><span class="block text-[12px] text-muted">{{ r.clientId }}</span></ng-template>
                <ng-template pqCell="converted" let-r><pq-status [status]="r.converted ? 'Converted' : 'Not converted'" /></ng-template>
              </pq-data-table>
            </pq-panel>
          </div>
        }

        @case ('active') {
          <div class="metric-strip grid-cols-2 lg:grid-cols-4">
            <pq-kpi label="Active patients (distinct)" icon="users" [value]="num(activeRows().length)" sub="≥1 attended appointment in scope" [how]="HOW.activeClients" />
            <pq-kpi label="Attended visits" icon="calendar" [value]="num(appt().attended)" [sub]="'Avg ' + avgVisits() + ' per active patient'" [link]="['/reports', 'appointments']" [query]="base({ status: 'Attended' })" linkLabel="Appointments report" />
            <pq-kpi label="Multi-service patients" icon="layers" [value]="num(multiService())" sub="Used ≥2 departments in scope" />
            <pq-kpi label="Multi-site patients" icon="building" [value]="num(multiSite())" sub="Visited ≥2 sites in scope" />
          </div>
          <pq-panel class="mt-4 block" title="Active patients" subtitle="One row per patient, with the services they used.">
            <pq-data-table [rows]="activeRows()" [columns]="activeCols" [rowKey]="activeKey" [clickable]="true" [searchable]="true" [search]="search()" (searchChange)="setSearch($event)"
              [searchText]="activeSearch" searchPlaceholder="Search patient…" caption="Active patients" [rowLabel]="clientRowLabel" (rowClick)="openClient($event.clientId)"
              [defaultSort]="{ key: 'client', dir: 'asc' }" countNoun="patients" [exportName]="'active-patients-' + scope().period">
              <ng-template pqCell="client" let-r><span class="font-medium text-coal">{{ r.name }}</span><span class="block text-[12px] text-muted">{{ r.clientId }}</span></ng-template>
              <ng-template pqCell="services" let-r>
                <div class="flex flex-wrap gap-1">@for (d of r.departments; track d) { <span class="chip !text-[11.5px] !py-0">{{ dn(d) }}</span> }</div>
              </ng-template>
            </pq-data-table>
          </pq-panel>
        }

        @case ('programmes') {
          <div class="metric-strip grid-cols-2 lg:grid-cols-4">
            <button type="button" [attr.aria-pressed]="progStatus() === 'all'" (click)="setLocal({ status: null })" class="stat-filter">
              <span class="flex items-start gap-3">
                <span class="kpi-icon kpi-target" aria-hidden="true"><pq-icon name="flag" [size]="20" /></span>
                <span class="flex min-w-0 flex-col items-start">
                  <span class="text-[12.5px] font-medium leading-snug text-muted">Programmes ended</span>
                  <span class="figure mt-0.5 !text-coal">{{ prog().total }}</span>
                  <span class="stat-filter-hint">@if (progStatus() === 'all') {<pq-icon name="check" [size]="13" /> Showing below} @else {Show in list}</span>
                </span>
              </span>
            </button>
            <button type="button" [attr.aria-pressed]="progStatus() === 'Completed'" (click)="setLocal({ status: 'Completed' })" class="stat-filter">
              <span class="flex items-start gap-3">
                <span class="kpi-icon kpi-outcome" aria-hidden="true"><pq-icon name="check-circle" [size]="20" /></span>
                <span class="flex min-w-0 flex-col items-start">
                  <span class="text-[12.5px] font-medium leading-snug text-muted">Completed</span>
                  <span class="figure mt-0.5 !text-ok">{{ prog().completed }}</span>
                  <span class="stat-filter-hint">@if (progStatus() === 'Completed') {<pq-icon name="check" [size]="13" /> Showing below} @else {Show in list}</span>
                </span>
              </span>
            </button>
            <button type="button" [attr.aria-pressed]="progStatus() === 'Discontinued'" (click)="setLocal({ status: 'Discontinued' })" class="stat-filter">
              <span class="flex items-start gap-3">
                <span class="kpi-icon kpi-risk" aria-hidden="true"><pq-icon name="x" [size]="20" /></span>
                <span class="flex min-w-0 flex-col items-start">
                  <span class="text-[12.5px] font-medium leading-snug text-muted">Discontinued</span>
                  <span class="figure mt-0.5 !text-critical">{{ prog().discontinued }}</span>
                  <span class="stat-filter-hint">@if (progStatus() === 'Discontinued') {<pq-icon name="check" [size]="13" /> Showing below} @else {Show in list}</span>
                </span>
              </span>
            </button>
            <pq-kpi label="Completion rate" icon="check-circle" [value]="pct(prog().completionRate)" sub="Completed ÷ ended" [how]="HOW.programmes" />
          </div>
          <pq-panel class="mt-4 block" title="Programmes" subtitle="Programmes ending in this period, by department and location.">
            <pq-data-table [rows]="progRows()" [columns]="progCols" [clickable]="true" [searchable]="true" [search]="search()" (searchChange)="setSearch($event)"
              [searchText]="progSearch" searchPlaceholder="Search patient…" caption="Programmes" [rowLabel]="clientRowLabel" (rowClick)="openClient($event.clientId)"
              [defaultSort]="{ key: 'client', dir: 'asc' }" countNoun="programmes" [exportName]="'programmes-' + scope().period"
              emptyTitle="No programmes ended in this selection">
              <ng-template pqCell="client" let-r><span class="font-medium text-coal">{{ r.clientName }}</span><span class="block text-[12px] text-muted">{{ r.clientId }}</span></ng-template>
              <ng-template pqCell="status" let-r><pq-status [status]="r.status" /></ng-template>
            </pq-data-table>
          </pq-panel>
        }
      }
    </div>
  `,
})
export class JourneyPage {
  readonly HOW = HOW;
  readonly Math = Math;
  private f = inject(FilterService);
  private router = inject(Router);
  private store = inject(ActionStore);
  readonly scope = this.f.scope;
  readonly scopeText = computed(() => scopeLabel(this.scope()));

  readonly tab = computed<Tab>(() => {
    const t = this.f.param('tab');
    return t === 'leads' || t === 'active' || t === 'programmes' || t === 'lifecycle' ? t : 'referrals';
  });
  readonly status = computed(() => {
    const s = this.f.param('status');
    return s === 'open' || s === 'converted' ? s : 'all';
  });
  readonly leadStatus = computed(() => { const s = this.f.param('status'); return s === 'converted' || s === 'unconverted' ? s : 'all'; });
  readonly progStatus = computed(() => { const s = this.f.param('status'); return s === 'Completed' || s === 'Discontinued' ? s : 'all'; });
  readonly reason = computed(() => this.f.param('reason'));
  readonly channel = computed(() => this.f.param('channel'));
  readonly search = computed(() => this.f.param('q') ?? '');

  readonly allRefRows = computed(() => A.referralRows(DATA, this.scope()));
  readonly refSum = computed(() => A.summariseReferrals(this.allRefRows()));
  readonly refRows = computed(() => {
    let rows = this.allRefRows();
    const s = this.status();
    if (s === 'open') rows = rows.filter(r => r.status === 'Open');
    if (s === 'converted') rows = rows.filter(r => r.status === 'Converted');
    const reason = this.reason();
    if (reason) rows = rows.filter(r => (r.reason ?? 'Reason not recorded') === reason);
    return rows;
  });
  readonly PALETTE = PALETTE;
  readonly maxFlow = computed(() => Math.max(1, ...this.refSum().flows.map(f => f.eligible)));
  readonly destText = computed(() => (this.scope().department === 'all' ? 'all departments' : this.dn(this.scope().department)));
  readonly stages = computed(() => {
    const s = this.refSum();
    return [
      { id: 'all', label: 'Eligible', n: s.eligible, sub: `${s.uniqueClients} unique patients`, dot: 'bg-[#2f80ed]', bar: PALETTE.total },
      { id: 'converted', label: 'Converted', n: s.converted, sub: `${formatPct(s.rate)} referral rate`, dot: 'bg-ok', bar: PALETTE.ok },
      { id: 'open', label: 'Open opportunities', n: s.open, sub: 'No conversion recorded', dot: 'bg-amber', bar: PALETTE.amber },
    ];
  });
  readonly statusTitle = computed(() => {
    const n = this.refRows().length;
    return this.status() === 'open' ? `Open opportunities (${n})` : this.status() === 'converted' ? `Converted referrals (${n})` : `All eligible referrals (${n})`;
  });
  readonly refChips = computed(() => {
    const out: { label: string; clear: Record<string, string | null> }[] = [];
    if (this.status() !== 'all') out.push({ label: `Stage: ${this.status()}`, clear: { status: null } });
    if (this.reason()) out.push({ label: `Reason: ${this.reason()}`, clear: { reason: null } });
    if (this.search()) out.push({ label: `Search: “${this.search()}”`, clear: { q: null } });
    return out;
  });

  readonly leadSum = computed(() => A.leadSummary(DATA, this.scope()));
  readonly leadStages = computed(() => {
    const l = this.leadSum();
    return [
      { id: 'all', label: 'Lead events', n: l.total, sub: 'All channels' },
      { id: 'converted', label: 'Converted', n: l.converted, sub: `${formatPct(l.rate)} conversion` },
      { id: 'unconverted', label: 'Not converted', n: l.unconverted, sub: 'Open or lost — not inferred' },
    ];
  });
  readonly channelChart = computed(() => {
    const c = this.leadSum().byChannel;
    return {
      labels: c.map(x => x.channel),
      series: [
        { label: 'Converted', data: c.map(x => x.converted), color: PALETTE.ok },
        { label: 'Not converted', data: c.map(x => x.total - x.converted), color: PALETTE.target },
      ] as ChartSeries[],
    };
  });
  readonly leadRows = computed(() => {
    let rows = A.leadRows(DATA, this.scope());
    if (this.leadStatus() === 'converted') rows = rows.filter(r => r.converted);
    if (this.leadStatus() === 'unconverted') rows = rows.filter(r => !r.converted);
    if (this.channel()) rows = rows.filter(r => r.channel === this.channel());
    return rows;
  });

  readonly appt = computed(() => A.appointmentSummary(DATA, this.scope()));
  readonly activeRows = computed(() => A.activeClients(DATA, this.scope()));
  readonly avgVisits = computed(() => (this.activeRows().length ? (this.appt().attended / this.activeRows().length).toFixed(1) : '—'));
  readonly multiService = computed(() => this.activeRows().filter(r => r.departments.length > 1).length);
  readonly multiSite = computed(() => this.activeRows().filter(r => r.locations.length > 1).length);

  readonly prog = computed(() => A.programmeSummary(DATA, this.scope()));
  readonly progRows = computed(() => {
    const rows = A.programmeRows(DATA, this.scope());
    return this.progStatus() === 'all' ? rows : rows.filter(r => r.status === this.progStatus());
  });

  readonly tabs = computed<TabDef[]>(() => [
    { id: 'referrals', label: 'Referrals', count: this.refSum().eligible },
    { id: 'leads', label: 'Leads', count: this.leadSum().total },
    { id: 'active', label: 'Active patients', count: this.activeRows().length },
    { id: 'programmes', label: 'Programmes', count: this.prog().total },
    { id: 'lifecycle', label: 'Lifecycle and retention' },
  ]);

  readonly refCols: Column<A.ReferralRow>[] = [
    { key: 'client', label: 'Patient', value: r => r.clientId },
    { key: 'origin', label: 'Origin (clinic)', value: r => `${this.dn(r.originDepartmentId)} ${this.ln(r.originLocationId)}` },
    { key: 'dest', label: 'Destination', value: r => `${this.dn(r.departmentId)} ${this.ln(r.locationId)}` },
    { key: 'eligible', label: 'Eligible', value: r => r.eligibleDate, display: r => formatDate(r.eligibleDate) },
    { key: 'status', label: 'Status', value: r => r.status },
    { key: 'reason', label: 'Reason', value: r => r.reason ?? '—', hideSm: true },
    { key: 'action', label: 'Linked action', value: r => this.actionFor(r.id)?.id ?? '', sortable: false },
    { key: 'open', label: '', value: () => '', sortable: false },
    { key: 'clientName', label: 'Patient name', value: r => r.clientName, csvOnly: true },
    { key: 'converted', label: 'Converted date', value: r => r.convertedDate, csvOnly: true },
  ];
  readonly refKey = (r: A.ReferralRow) => r.id;
  readonly refLabel = (r: A.ReferralRow) => `Open patient profile for ${r.clientName}, referral ${r.id}`;
  readonly refSearch = (r: A.ReferralRow) => `${r.clientId} ${r.clientName} ${r.id}`;

  readonly leadCols: Column<A.LeadRow>[] = [
    { key: 'date', label: 'Date', value: r => r.date, display: r => formatDate(r.date) },
    { key: 'client', label: 'Patient', value: r => r.clientId },
    { key: 'dept', label: 'Department', value: r => this.dn(r.departmentId) },
    { key: 'site', label: 'Site', value: r => this.ln(r.locationId), hideSm: true },
    { key: 'channel', label: 'Channel', value: r => r.channel },
    { key: 'converted', label: 'Outcome', value: r => (r.converted ? 'Converted' : 'Not converted') },
    { key: 'id', label: 'Lead ID', value: r => r.id, csvOnly: true },
  ];
  readonly leadSearch = (r: A.LeadRow) => `${r.clientId} ${r.clientName}`;

  readonly activeCols: Column<A.ActiveClientRow>[] = [
    { key: 'client', label: 'Patient', value: r => r.clientId },
    { key: 'visits', label: 'Attended visits', align: 'right', value: r => r.visits, total: rows => formatNumber(rows.reduce((a, r) => a + r.visits, 0)) },
    { key: 'services', label: 'Services used', value: r => r.departments.map(d => this.dn(d)).join('; '), sortable: false },
    { key: 'sites', label: 'Sites', value: r => r.locations.map(l => this.ln(l)).join('; '), hideSm: true },
    { key: 'last', label: 'Last visit', value: r => r.lastVisit, display: r => formatDate(r.lastVisit) },
  ];
  readonly activeKey = (r: A.ActiveClientRow) => r.clientId;
  readonly activeSearch = (r: A.ActiveClientRow) => `${r.clientId} ${r.name}`;

  readonly progCols: Column<A.ProgrammeRow>[] = [
    { key: 'client', label: 'Patient', value: r => r.clientId },
    { key: 'name', label: 'Programme', value: r => r.name },
    { key: 'dept', label: 'Department', value: r => this.dn(r.departmentId) },
    { key: 'site', label: 'Site', value: r => this.ln(r.locationId), hideSm: true },
    { key: 'end', label: 'End date', value: r => r.endDate, display: r => formatDate(r.endDate) },
    { key: 'status', label: 'Status', value: r => r.status },
  ];
  readonly progSearch = (r: A.ProgrammeRow) => `${r.clientId} ${r.clientName}`;
  readonly clientRowLabel = (r: { clientId: string }) => `Open patient profile ${r.clientId}`;

  base(extra: Record<string, string | null> = {}) { return this.f.params(extra); }
  setLocal(p: Record<string, string | null>) { this.f.setLocal(p); }
  setTab(t: string) { this.f.setLocal({ tab: t, status: null, reason: null, channel: null, stage: null, q: null }, false); }
  setStatus(s: string) { this.f.setLocal({ status: s === 'all' ? 'all' : s }); }
  setSearch(v: string) { this.f.setLocal({ q: v || null }); }
  toggleReason(r: string) { this.f.setLocal({ reason: r === this.reason() ? null : r, status: 'open' }); }
  setChannel(e: ChartSelection) { this.f.setLocal({ channel: e.label === this.channel() ? null : e.label }); }

  actionFor(referralId: string) {
    const list = this.store.actions().filter(a => a.referralId === referralId);
    return list.find(a => this.store.isActive(a)) ?? list.filter(a => a.status !== 'Cancelled').pop() ?? null;
  }
  openReferral(r: A.ReferralRow) {
    this.router.navigate(['/patients', r.clientId], { queryParams: { ...this.f.query(), referralId: r.id } });
  }
  openClient(id: string) {
    this.router.navigate(['/patients', id], { queryParams: { ...this.f.query() } });
  }
  dn(id: string) { return DATA.departmentById.get(id as DepartmentId)?.name ?? id; }
  ln(id: string) { return DATA.locationById.get(id)?.name ?? id; }
  num(n: number) { return formatNumber(n); }
  pct(n: number | null) { return formatPct(n); }
}
