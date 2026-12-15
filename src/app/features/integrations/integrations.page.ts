import { ChangeDetectionStrategy, Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { DATA } from '../../core/data/dataset';
import { reconciliation, ReconciliationRow } from '../../core/selectors/trust';
import { FilterService } from '../../core/state/filter.service';
import { formatDate, formatINR, formatNumber } from '../../core/utils/format';
import { Column, SHARED, TabDef } from '../../shared';
import { Option, OPTIONS, SOURCE_META } from './source-catalogue';

type Tab = 'systems' | 'options' | 'quality' | 'checks';
type Issue = (typeof DATA.x.dataIssues)[number];

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-integrations',
  imports: [...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header title="Connected Systems" subtitle="Where the numbers come from and how far you can trust them. Every connection here is simulated."
      [crumbs]="[{ label: 'Command Centre', link: ['/dashboard'], query: f.params() }, { label: 'Connected Systems' }]">
      <pq-status status="Not connected" label="Simulated, nothing is connected" />
    </pq-page-header>
    <pq-tabs [tabs]="tabs()" [active]="tab()" (activeChange)="setTab($event)" label="Connected Systems sections" />

    <div class="mt-4" role="tabpanel" [attr.aria-labelledby]="'tab-' + tab()">
      @switch (tab()) {
        @case ('systems') {
          <section class="card overflow-hidden" aria-labelledby="sy-h">
            <header class="border-b border-line px-5 py-3"><h2 id="sy-h" class="section-title">Systems in use today</h2><p class="text-[12.5px] text-muted">Data moves one way: from each system into the central platform. Sample snapshot of {{ snapshot }}.</p></header>
            <ul class="divide-y divide-line">
              @for (s of sources(); track s.id) {
                <li><button type="button" class="grid w-full grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-3 text-left hover:bg-canvas lg:grid-cols-[40px_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.2fr)_150px_16px]" [attr.data-source]="s.id" [attr.aria-label]="'Open details for ' + s.name" (click)="open(s.id)">
                  <pq-source-logo [name]="s.name" [size]="36" />
                  <span class="min-w-0"><span class="block text-[14px] font-semibold text-coal">{{ s.name }}</span><span class="block text-[12.5px] leading-[17px] text-muted">{{ s.meta.purpose }}</span></span>
                  <span class="hidden min-w-0 text-[12.5px] lg:block"><span class="block text-ink">{{ s.method }}</span><span class="block text-muted">{{ s.records }} demo records</span></span>
                  <span class="hidden min-w-0 text-[12.5px] leading-[17px] text-muted lg:block">{{ s.meta.feasibility }}</span>
                  <span class="text-right lg:text-left"><pq-status size="sm" [status]="s.status" /><span class="mt-0.5 block text-[12px] text-muted tnum">{{ fmt(s.lastSampleSync) }}</span></span>
                  <span class="hidden text-muted lg:block"><pq-icon name="chevron-right" [size]="16" /></span>
                </button></li>
              }
              <li class="grid grid-cols-[40px_minmax(0,1fr)] items-center gap-x-4 bg-canvas px-5 py-3">
                <pq-source-logo name="Central platform" [size]="36" />
                <span class="min-w-0"><span class="block text-[14px] font-semibold text-coal">Central platform <span class="font-normal text-muted">(proposed, this prototype)</span></span><span class="block text-[12.5px] text-muted">One patient ID across systems, referrals between departments, enquiries, the calculations and the Action Centre.</span></span>
              </li>
            </ul>
          </section>
        }
        @case ('options') {
          <section class="card overflow-hidden" aria-labelledby="op-h" data-testid="decision-framework">
            <header class="border-b border-line px-5 py-3"><h2 id="op-h" class="section-title">Four ways to treat each system</h2><p class="text-[12.5px] text-muted">Nothing is decided yet. The table shows which options are worth checking for each system.</p></header>
            <dl class="grid gap-px bg-line sm:grid-cols-2 xl:grid-cols-4">@for (o of options; track o.id) { <div class="bg-white px-5 py-3"><dt class="text-[13.5px] font-semibold text-coal">{{ o.label }}</dt><dd class="mt-0.5 text-[12.5px] leading-[18px] text-muted">{{ o.when }}</dd></div> }</dl>
            <div class="overflow-x-auto border-t border-line">
              <table class="tbl min-w-[820px]">
                <caption class="sr-only">Options to check for each system</caption>
                <thead><tr><th scope="col">System</th>@for (o of options; track o.id) { <th scope="col" class="!text-center">{{ o.label }}</th> }<th scope="col">What settles it</th></tr></thead>
                <tbody>
                  @for (s of sources(); track s.id) {
                    <tr><td><button type="button" class="link whitespace-nowrap font-medium" (click)="open(s.id)">{{ s.name }}</button></td>
                      @for (o of options; track o.id) { <td class="!text-center">@if (has(s.meta.options, o.id)) { <span class="inline-grid size-5 place-items-center rounded-full bg-brand-50 text-brand-600"><pq-icon name="check" [size]="13" /><span class="sr-only">To check</span></span> } @else { <span class="text-muted" aria-label="Not considered">–</span> }</td> }
                      <td class="min-w-[260px] !whitespace-normal text-[12.5px] leading-[18px] text-muted">{{ s.meta.decide }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        }
        @case ('quality') {
          <pq-panel title="Data issues" subtitle="Sample problems of the kind that appear when systems are joined. Select one to see the records.">
            <pq-data-table [rows]="issues()" [columns]="issueCols" [clickable]="true" [rowLabel]="issueLabel" (rowClick)="f.setLocal({ issue: $event.id }, false)" [defaultSort]="null" caption="Data issues" countNoun="issues" exportName="data-issues">
              <ng-template pqCell="source" let-r><pq-source [name]="r.source" /></ng-template>
              <ng-template pqCell="type" let-r><span class="block font-medium text-coal">{{ r.type }}</span><span class="block text-[12.5px] text-muted">{{ r.detail }}</span></ng-template>
              <ng-template pqCell="status" let-r><pq-status size="sm" [status]="r.status" /></ng-template>
            </pq-data-table>
          </pq-panel>
        }
        @case ('checks') {
          <section class="card overflow-hidden" aria-labelledby="ch-h" data-testid="reconciliation">
            <header class="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
              <div><h2 id="ch-h" class="section-title">Do the screens agree?</h2><p class="text-[12.5px] text-muted">Each figure is calculated in two separate ways, for November 2026 across all locations and departments.</p></div>
              <pq-status [status]="failed() ? 'Differs' : 'Matches'" [label]="failed() ? failed() + ' of ' + checks().length + ' differ' : 'All ' + checks().length + ' match'" />
            </header>
            <div class="overflow-x-auto">
              <table class="tbl min-w-full">
                <caption class="sr-only">Reconciliation</caption>
                <thead><tr><th scope="col">Figure</th><th scope="col">First way</th><th scope="col">Second way</th><th scope="col" class="!text-right">Difference</th><th scope="col">Result</th></tr></thead>
                <tbody>
                  @for (c of checks(); track c.id) {
                    <tr [attr.data-check]="c.id"><td class="font-medium text-coal">{{ c.check }}</td>
                      <td><span class="block font-semibold tnum">{{ val(c, c.leftValue) }}</span><span class="block text-[12px] text-muted">{{ c.left }}</span></td>
                      <td><span class="block font-semibold tnum">{{ val(c, c.rightValue) }}</span><span class="block text-[12px] text-muted">{{ c.right }}</span></td>
                      <td class="!text-right tnum">{{ val(c, c.diff) }}</td><td><pq-status size="sm" [status]="c.ok ? 'Matches' : 'Differs'" /></td></tr>
                  }
                </tbody>
              </table>
            </div>
            <footer class="border-t border-line px-5 py-2.5 text-[12.5px] text-muted">These checks compare this prototype’s own sample data. They do not prove that a real source is correct.</footer>
          </section>
        }
      }
    </div>

    <pq-drawer [open]="!!selected()" [title]="selected()?.name ?? ''" eyebrow="Simulated source" (closed)="close()" [focusField]="false" [subtitle]="selected()?.meta?.purpose ?? null">
      @if (selected(); as s) {
        <div class="flex flex-wrap items-center gap-1.5"><pq-source-logo class="mr-1.5" [name]="s.name" [size]="40" /><pq-status [status]="s.status" /><pq-status status="Not connected" label="Not connected, simulated" /></div>
        @if (s.delayed) {
          <div class="message-bar mt-3" data-intent="warning"><div><p class="font-semibold text-coal">The sample is late</p><p class="text-muted">Last sample sync {{ fmt(s.lastSampleSync) }}, behind the snapshot of {{ snapshot }}. Results from this source may be incomplete.</p></div></div>
        }
        <dl class="mt-4 grid grid-cols-[130px_1fr] gap-x-4 gap-y-2.5 text-[13px]">
          <dt class="text-muted">Proposed method</dt><dd>{{ s.method }}</dd>
          <dt class="text-muted">Direction</dt><dd>{{ s.meta.direction }}</dd>
          <dt class="text-muted">Who owns it</dt><dd>{{ s.meta.ownership }}</dd>
          <dt class="text-muted">Last sample sync</dt><dd class="tnum">{{ fmt(s.lastSampleSync) }}</dd>
          <dt class="text-muted">Can it be done?</dt><dd>{{ s.meta.feasibility }}</dd>
          <dt class="text-muted">Options to check</dt><dd>{{ optionText(s.meta.options) }}</dd>
          <dt class="text-muted">In this demo</dt><dd>{{ s.meta.demoCollections.join(', ') }}: {{ s.records }} records</dd>
        </dl>
        <h3 class="form-section-title mb-1.5 mt-6">Data it holds</h3>
        <ul class="list-disc space-y-1 pl-5 text-[13px]">@for (c of s.meta.categories; track c) { <li>{{ c }}</li> }</ul>
        <h3 class="form-section-title mb-1.5 mt-6">Sample issues</h3>
        <ul class="divide-y divide-line rounded-md border border-line">
          @for (i of issuesOf(s.name); track i.id) { <li class="flex items-start justify-between gap-3 px-3 py-2 text-[13px]"><span><span class="block text-ink">{{ i.type }}</span><span class="block text-[12px] text-muted">{{ i.detail }}</span></span><pq-status size="sm" [status]="i.status" /></li> }
          @empty { <li class="px-3 py-2.5 text-[13px] text-muted">No sample issue for this source.</li> }
        </ul>
        <h3 class="form-section-title mb-1.5 mt-6">Questions to settle first</h3>
        <ol class="list-decimal space-y-1 pl-5 text-[13px]">@for (q of s.meta.questions; track q) { <li>{{ q }}</li> }</ol>
        <p class="field-hint mt-5">This prototype makes no network requests, stores no credentials and does not replace {{ s.name }}.</p>
      }
    </pq-drawer>

    <pq-drawer [open]="!!issue()" [title]="issue()?.type ?? ''" eyebrow="Data issue" [subtitle]="issue()?.detail ?? null" [focusField]="false" (closed)="f.setLocal({ issue: null })">
      @if (issue(); as i) {
        <div class="flex flex-wrap items-center gap-2"><pq-source [name]="i.source" /><pq-status [status]="i.status" /><span class="text-[12.5px] text-muted">Owner: {{ i.owner }}</span></div>
        <h3 class="form-section-title mb-2 mt-5">Records ({{ i.recordIds.length }})</h3>
        <ul class="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px] sm:grid-cols-3">@for (r of i.recordIds; track r) { <li class="id-mono">{{ r }}</li> }</ul>
        <p class="field-hint mt-5">Fix these in {{ i.source }}. The central platform only reports them.</p>
      }
    </pq-drawer>
  `,
})
export class IntegrationsPage {
  readonly f = inject(FilterService);
  readonly snapshot = formatDate(DATA.meta.referenceDate);
  readonly options = OPTIONS;
  readonly tab = computed<Tab>(() => { const t = this.f.param('tab'); return t === 'options' || t === 'quality' || t === 'checks' ? t : 'systems'; });
  readonly tabs = computed<TabDef[]>(() => [
    { id: 'systems', label: 'Systems', count: DATA.sources.length }, { id: 'options', label: 'Keep, connect or replace' },
    { id: 'quality', label: 'Data issues', count: DATA.x.dataIssues.length }, { id: 'checks', label: 'Do the numbers match?' },
  ]);
  readonly issues = computed(() => DATA.x.dataIssues);
  readonly issue = computed(() => DATA.x.dataIssues.find(i => i.id === this.f.param('issue')) ?? null);
  readonly checks = computed(() => reconciliation(DATA, this.f.scopeWith({ period: '2026-11', location: 'all', department: 'all' })));
  readonly failed = computed(() => this.checks().filter(c => !c.ok).length);

  private recordCount(name: string) {
    switch (name) {
      case 'GritUp': return DATA.appointments.length + DATA.programmes.length;
      case 'Tally': return DATA.invoices.length + DATA.expenses.length;
      case 'HRMS': return DATA.staff.length + DATA.capacity.length;
      case 'Sheets / Excel': return DATA.targets.length;
      default: return DATA.x.deviceTests.filter(a => a.source === name).length;
    }
  }
  readonly sources = computed(() => DATA.sources.map(s => ({ ...s, meta: SOURCE_META[s.name], delayed: s.status.toLowerCase().includes('delayed'), records: formatNumber(this.recordCount(s.name)) })));
  readonly selected = computed(() => this.sources().find(s => s.id === this.f.param('source')) ?? null);

  readonly issueCols: Column<Issue>[] = [
    { key: 'type', label: 'Issue', value: r => r.type, wrap: true }, { key: 'source', label: 'Source', value: r => r.source },
    { key: 'n', label: 'Records', align: 'right', value: r => r.recordIds.length }, { key: 'owner', label: 'Owner', value: r => r.owner, hideSm: true }, { key: 'status', label: 'Status', value: r => r.status },
  ];
  readonly issueLabel = (r: Issue) => `Open issue: ${r.type}`;

  setTab(t: string) { this.f.setLocal({ tab: t === 'systems' ? null : t, source: null, issue: null }, false); }
  has(o: Option[], id: Option) { return o.includes(id); }
  optionText(o: Option[]) { return OPTIONS.filter(x => o.includes(x.id)).map(x => x.label).join(', '); }
  issuesOf(name: string) { return DATA.x.dataIssues.filter(i => i.source === name); }
  val(c: ReconciliationRow, n: number) { return c.unit === 'inr' ? formatINR(n) : c.unit === 'hours' ? `${formatNumber(Math.round(n))} h` : formatNumber(n); }
  open(id: string) { this.f.setLocal({ source: id }, false); }
  close() { this.f.setLocal({ source: null }); }
  fmt(s: string) { return formatDate(s.replace(' ', 'T')); }
}
