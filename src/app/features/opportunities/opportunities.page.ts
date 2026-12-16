import { ChangeDetectionStrategy, Component, computed, inject, signal, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { DepartmentId } from '../../core/data/models';
import {
  activeActionForRecord, CATEGORY_LABEL, CATEGORY_NOTE, CATEGORY_ORDER, managementOpportunities, OPPORTUNITY_TYPES, OpportunityCategory,
  opportunityRecords, OpportunityRecord, OpportunityType, OpportunityTypeSummary, Priority, priorityRank, summariseOpportunities,
} from '../../core/selectors/opportunities';
import { ActionStore, DEFAULT_DUE_DATE } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { UiService } from '../../core/state/ui.service';
import { formatDate, formatINR, formatLakh, formatNumber } from '../../core/utils/format';
import { scopeLabel } from '../../core/utils/scope-label';
import { Column, SHARED } from '../../shared';
import { OpportunityFeedComponent } from './opportunity-feed.component';

const PRIORITIES: Priority[] = ['High', 'Medium', 'Low'];

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-opportunities',
  imports: [RouterLink, OpportunityFeedComponent, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header title="Revenue and opportunity intelligence"
      subtitle="Where money is waiting, where work did not become billing, and where patients could be offered more. The three groups mean different things, so they are never added together."
      [crumbs]="[{ label: 'Business Overview', link: ['/dashboard'], query: f.params() }, { label: 'Opportunities' }]">
      <a class="btn-secondary" [routerLink]="['/reports', 'revenue']" [queryParams]="f.params()"><pq-icon name="report" [size]="16" /> Revenue reports</a>
      <a class="btn-primary" [routerLink]="['/planning']" [queryParams]="f.params()">Plan growth <pq-icon name="arrow-right" [size]="16" /></a>
    </pq-page-header>

    <!-- Three categories side by side, deliberately without a total -->
    <section class="grid gap-4 lg:grid-cols-3" aria-label="Opportunity categories">
      @for (c of categories(); track c.id) {
        <div class="card flex flex-col" [attr.data-category]="c.id">
          <header class="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
            <div><h2 class="section-title">{{ c.label }}</h2><p class="text-[12.5px] text-muted">{{ c.note }}</p></div>
            <button type="button" class="pq-more" [attr.aria-pressed]="category() === c.id" (click)="setCategory(c.id)">{{ category() === c.id ? 'Show all' : 'Show only' }}</button>
          </header>
          <ul class="divide-y divide-line">
            @for (t of c.types; track t.type) {
              <li class="flex items-center">
                <button type="button" class="grid min-h-[46px] min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2 text-left text-[13px] transition-colors hover:bg-canvas"
                  [class.!bg-brand-50]="type() === t.type" [attr.aria-pressed]="type() === t.type" (click)="setType(t.type)" [disabled]="!t.count" [class.opacity-60]="!t.count">
                  <span class="min-w-0"><span class="font-medium text-coal">{{ def(t.type).label }}</span> <span class="block text-[12px] text-muted">{{ t.count }} {{ unit(t) }}</span></span>
                  <span class="text-right"><span class="block text-[14px] font-semibold tnum text-coal">{{ t.value !== null ? inr(t.value) : num(t.hours ?? 0) + ' h' }}</span><span class="block text-[11.5px] text-muted">{{ def(t.type).valueBasis ?? 'Not valued in rupees' }}</span></span>
                </button>
                <pq-info class="mr-2" [title]="def(t.type).label" [text]="def(t.type).how" />
              </li>
            }
          </ul>
          @if (c.id === 'Collection') { <p class="mt-auto border-t border-line px-4 py-2 text-[12px] text-muted">Past due plus not due yet equals the outstanding balance of {{ inr(outstanding()) }}.</p> }
        </div>
      }
    </section>

    <section class="card mt-4" aria-labelledby="opp-h">
      <header class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-line px-5 py-3">
        <div class="min-w-0 flex-[1_1_260px]">
          <h2 id="opp-h" class="section-title">{{ heading() }}</h2>
          <p class="flex gap-2 text-[12.5px] text-muted"><span class="truncate">{{ scopeText() }}</span> @if (type() || category() || priority()) { <button type="button" class="link shrink-0" (click)="clear()">Clear selection</button> }</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <div class="pq-seg" role="group" aria-label="Filter by priority">
            @for (p of priorities; track p) {
              <fluent-button type="button" size="small" [attr.appearance]="priority() === p ? 'primary' : 'subtle'" [attr.aria-pressed]="priority() === p" (click)="f.setLocal({ priority: priority() === p ? null : p })">{{ p }}</fluent-button>
            }
          </div>
          <div class="pq-seg" role="group" aria-label="View">
            <fluent-button type="button" size="small" [attr.appearance]="view() === 'issues' ? 'primary' : 'subtle'" [attr.aria-pressed]="view() === 'issues'" (click)="f.setLocal({ view: 'issues' })">By issue</fluent-button>
            <fluent-button type="button" size="small" [attr.appearance]="view() === 'records' ? 'primary' : 'subtle'" [attr.aria-pressed]="view() === 'records'" (click)="f.setLocal({ view: 'records' })">By record</fluent-button>
          </div>
        </div>
      </header>

      @if (view() === 'issues') {
        <pq-opportunity-feed [items]="showAll() ? issues() : issues().slice(0, 10)" />
        @if (issues().length > 10) {
          <div class="flex justify-center border-t border-line py-1.5"><button type="button" class="pq-more" [attr.aria-expanded]="showAll()" (click)="showAll.set(!showAll())">{{ showAll() ? 'Show less' : 'Show all ' + issues().length }}</button></div>
        }
      } @else {
        <div class="p-4 sm:p-5">
          <pq-data-table [rows]="records()" [columns]="cols()" [clickable]="true" [searchable]="true" [search]="f.param('q') ?? ''" (searchChange)="f.setLocal({ q: $event || null })"
            [searchText]="searchText" searchPlaceholder="Search patient, employee or ID…" caption="Opportunity records" [rowLabel]="rowLabel" countNoun="records" exportName="opportunity-records" [dense]="true"
            [defaultSort]="{ key: 'priority', dir: 'asc' }" (rowClick)="f.setLocal({ record: $event.id }, false)"
            emptyTitle="No records match" emptyText="Clear the search or the priority, or widen the period, location or department.">
            <ng-template pqCell="who" let-r>
              <span class="font-medium text-coal">{{ who(r) }}</span> <span class="block text-[12px] text-muted id-mono">{{ r.refId }}</span>
            </ng-template>
            <ng-template pqCell="priority" let-r><pq-status [plain]="true" [status]="r.priority" /></ng-template>
            <ng-template pqCell="action" let-r>
              @if (action(r); as a) { <pq-status size="sm" [status]="store.isOverdue(a) ? 'Overdue' : a.status" /> } @else { <span class="text-muted">None</span> }
            </ng-template>
          </pq-data-table>
        </div>
      }
    </section>

    <pq-drawer [open]="!!selected()" [title]="selected() ? who(selected()!) : ''" [eyebrow]="selected() ? def(selected()!.type).label : ''" [subtitle]="selected() ? dn(selected()!.departmentId) + ' · ' + ln(selected()!.locationId) : null" [focusField]="false" (closed)="closeRecord()">
      @if (selected(); as r) {
        <div class="metric-strip grid-cols-2">
          <div class="drawer-stat"><span class="drawer-stat-label">{{ r.value !== null ? def(r.type).valueBasis : 'Free hours' }}</span><p class="drawer-stat-value">{{ r.value !== null ? inr(r.value) : num(r.hours ?? 0) + ' h' }}</p></div>
          <div class="drawer-stat"><span class="drawer-stat-label">Priority</span><p class="drawer-stat-value"><pq-status [status]="r.priority" /></p></div>
        </div>
        <dl class="mt-4 grid grid-cols-[120px_1fr] gap-x-4 gap-y-2.5 text-[13px]">
          <dt class="text-muted">Evidence</dt><dd>{{ r.detail }}</dd>
          <dt class="text-muted">{{ r.type === 'renewal' ? 'Package ends' : r.type === 'capacity' ? 'Up to' : 'Date' }}</dt><dd class="tnum">{{ date(r.date) }}</dd>
          <dt class="text-muted">Record</dt><dd class="id-mono">{{ r.refId }}</dd>
          @if (r.staffId) { <dt class="text-muted">Employee</dt><dd><a class="link" [routerLink]="['/utilisation']" [queryParams]="f.params({ staffId: r.staffId })">{{ staff(r.staffId) }}</a></dd> }
          <dt class="text-muted">Data source</dt><dd class="flex flex-wrap gap-1.5">@for (s of sources(r.type); track s) { <pq-source [name]="s" /> }</dd>
          <dt class="text-muted">Next step</dt><dd class="font-medium text-coal">{{ def(r.type).nextStep }}</dd>
          <dt class="text-muted">How it is found</dt><dd class="text-muted">{{ def(r.type).how }}</dd>
        </dl>
        @if (r.clientId) {
          <a class="lens-step mt-4" [routerLink]="['/patients', r.clientId]" [queryParams]="f.params(r.type === 'referral' ? { referralId: r.refId } : {})"><span>Open {{ who(r) }}’s profile</span><pq-icon name="arrow-right" [size]="15" /></a>
        }
        @if (action(r); as a) {
          <div class="message-bar mt-4" data-intent="info"><span class="mt-0.5 text-brand-600"><pq-icon name="nav-actions" [size]="16" /></span>
            <div class="min-w-0 flex-1"><p class="font-semibold text-coal">{{ a.id }} is {{ a.status.toLowerCase() }}</p><p class="text-muted">{{ a.title }} · {{ staff(a.assigneeId) }} · due {{ date(a.dueDate) }}</p></div></div>
        }
      }
      @if (selected(); as r) {
        <div drawer-footer class="dialog-actions border-t border-line">
          <fluent-button type="button" appearance="secondary" (click)="closeRecord()">Close</fluent-button>
          @if (action(r); as a) { <a class="btn-primary" [routerLink]="['/actions']" [queryParams]="f.params({ actionId: a.id })">Open {{ a.id }}</a> }
          @else { <fluent-button type="button" appearance="primary" (click)="assign(r)">Assign action</fluent-button> }
        </div>
      }
    </pq-drawer>
  `,
})
export class OpportunitiesPage {
  readonly f = inject(FilterService);
  readonly store = inject(ActionStore);
  private ui = inject(UiService);
  readonly priorities = PRIORITIES;
  readonly showAll = signal(false);

  readonly all = computed(() => opportunityRecords(DATA, this.f.scope()));
  readonly summary = computed(() => summariseOpportunities(this.all()));
  readonly outstanding = computed(() => this.summary().filter(s => s.category === 'Collection').reduce((a, s) => a + (s.value ?? 0), 0));
  readonly categories = computed(() => CATEGORY_ORDER.map(id => ({ id, label: CATEGORY_LABEL[id], note: CATEGORY_NOTE[id], types: this.summary().filter(s => s.category === id) })));

  readonly type = computed<OpportunityType | null>(() => { const t = this.f.param('type'); return t && t in OPPORTUNITY_TYPES ? (t as OpportunityType) : null; });
  readonly category = computed<OpportunityCategory | null>(() => { const c = this.f.param('category'); return CATEGORY_ORDER.find(x => x === c) ?? null; });
  readonly priority = computed<Priority | null>(() => PRIORITIES.find(p => p === this.f.param('priority')) ?? null);
  /** A chosen type opens its records; otherwise the issues come first. */
  readonly view = computed(() => { const v = this.f.param('view'); return v === 'issues' || v === 'records' ? v : this.type() ? 'records' : 'issues'; });

  private match = (r: { type: OpportunityType; category: OpportunityCategory; priority: Priority }) =>
    (!this.type() || r.type === this.type()) && (!this.category() || r.category === this.category()) && (!this.priority() || r.priority === this.priority());
  readonly records = computed(() => this.all().filter(this.match));
  readonly issues = computed(() => managementOpportunities(DATA, this.f.scope()).filter(this.match));
  readonly selected = computed(() => this.all().find(r => r.id === this.f.param('record')) ?? null);
  readonly heading = computed(() => { const t = this.type(), c = this.category(); return t ? OPPORTUNITY_TYPES[t].label : c ? CATEGORY_LABEL[c] : 'All opportunities'; });
  readonly scopeText = computed(() => scopeLabel(this.f.scope()));

  readonly cols = computed<Column<OpportunityRecord>[]>(() => [
    { key: 'who', label: 'Patient or employee', value: r => this.who(r), csv: r => this.who(r) },
    ...(this.type() ? [] : [{ key: 'type', label: 'Type', value: (r: OpportunityRecord) => this.def(r.type).label, wrap: true }]),
    { key: 'place', label: 'Department and location', value: r => `${this.dn(r.departmentId)} · ${this.ln(r.locationId)}`, hideSm: true, wrap: true },
    { key: 'detail', label: 'Evidence', value: r => r.detail, hideSm: true, wrap: true },
    { key: 'date', label: 'Date', value: r => r.date, display: r => formatDate(r.date), hideSm: true },
    { key: 'value', label: 'Value', align: 'right', value: r => r.value, display: r => (r.value !== null ? formatINR(r.value) : `${formatNumber(Math.round(r.hours ?? 0))} h`),
      // One type has one meaning, so it can be summed. Mixed types are never summed.
      total: this.type() && OPPORTUNITY_TYPES[this.type()!].valueBasis ? rows => formatINR(rows.reduce((a, r) => a + (r.value ?? 0), 0)) : undefined },
    { key: 'priority', label: 'Priority', value: r => priorityRank(r.priority), csv: r => r.priority },
    { key: 'action', label: 'Action', value: r => this.action(r)?.status ?? '' },
    { key: 'category', label: 'Category', value: r => CATEGORY_LABEL[r.category], csvOnly: true },
    { key: 'basis', label: 'Value basis', value: r => this.def(r.type).valueBasis ?? 'Free hours, not valued', csvOnly: true },
    { key: 'ref', label: 'Record ID', value: r => r.refId, csvOnly: true },
  ]);
  readonly searchText = (r: OpportunityRecord) => `${this.who(r)} ${r.refId} ${r.clientId ?? ''} ${r.staffId ?? ''} ${r.detail}`;
  readonly rowLabel = (r: OpportunityRecord) => `Open ${this.def(r.type).label}: ${this.who(r)}`;

  setType(t: OpportunityType) { this.f.setLocal({ type: this.type() === t ? null : t, category: null, view: null }, false); }
  setCategory(c: OpportunityCategory) { this.f.setLocal({ category: this.category() === c ? null : c, type: null }, false); }
  clear() { this.f.setLocal({ type: null, category: null, priority: null, view: null, q: null }); }
  closeRecord() { this.f.setLocal({ record: null }); }

  action(r: OpportunityRecord) { return activeActionForRecord(r, this.store.actions()); }
  assign(r: OpportunityRecord) {
    const def = this.def(r.type), owner = DATA.staff.find(s => s.departmentId === r.departmentId && s.locationId === r.locationId);
    this.ui.openActionDialog({
      departmentId: r.departmentId, locationId: r.locationId, clientId: r.clientId, staffId: r.type === 'capacity' ? r.staffId : null, referralId: r.type === 'referral' ? r.refId : null, lockReferral: r.type === 'referral',
      opportunityId: `${r.type}:${r.departmentId}`, opportunityLabel: `${def.label} · ${this.who(r)}`, title: `${def.nextStep}: ${this.who(r)}`, priority: r.priority, assigneeId: owner?.id, dueDate: DEFAULT_DUE_DATE,
      notes: `${r.refId}. ${r.detail}.`,
    });
  }

  def(t: OpportunityType) { return OPPORTUNITY_TYPES[t]; }
  unit(t: OpportunityTypeSummary) { return OPPORTUNITY_TYPES[t.type].unit[t.count === 1 ? 0 : 1]; }
  sources(t: OpportunityType): string[] { return t === 'overdue' || t === 'notdue' ? ['Tally'] : t === 'capacity' ? ['HRMS'] : t === 'unbilled' ? ['GritUp', 'Tally'] : ['GritUp']; }
  who(r: OpportunityRecord) { return r.clientId ? DATA.clientById.get(r.clientId)?.name ?? r.clientId : this.staff(r.staffId); }
  staff(id: string | null) { return id ? DATA.staffById.get(id)?.name ?? id : ''; }
  dn(id: string) { return DATA.departmentById.get(id as DepartmentId)?.name ?? id; }
  ln(id: string) { return DATA.locationById.get(id)?.name ?? id; }
  inr(n: number) { return formatINR(n); }
  lakh(n: number) { return formatLakh(n); }
  num(n: number) { return formatNumber(Math.round(n)); }
  date(iso: string) { return formatDate(iso); }
}
