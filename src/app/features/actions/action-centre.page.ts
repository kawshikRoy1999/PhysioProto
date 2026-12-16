import { ChangeDetectionStrategy, Component, computed, inject, signal, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { DepartmentId, ManagementAction } from '../../core/data/models';
import * as A from '../../core/selectors/analytics';
import { OPPORTUNITY_TYPES, OpportunityType } from '../../core/selectors/opportunities';
import { ActionStore } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { UiService } from '../../core/state/ui.service';
import { formatDate, relativeToReference } from '../../core/utils/format';
import { FluentValueAccessor } from '../../fluent/fluent-forms';
import { Column, HOW, SHARED } from '../../shared';

type View = 'attention' | 'overdue' | 'all' | 'done' | 'cancelled';
type Group = 'none' | 'department' | 'employee';

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-action-centre',
  imports: [RouterLink, FormsModule, FluentValueAccessor, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header title="Action Centre" subtitle="Follow-up tasks you have assigned. Saved in this browser only; nobody is notified."
      [crumbs]="[{ label: 'Business Overview', link: ['/dashboard'], query: f.params() }, { label: 'Action Centre' }]">
      <fluent-button type="button" appearance="primary" (click)="newAction()"><pq-icon slot="start" name="plus" [size]="16" /> New action</fluent-button>
    </pq-page-header>

    <section class="card" aria-labelledby="ac-h">
      <header class="border-b border-line px-5 py-3">
        <!-- The tabs come first and have their own row: the text below changes length, and must not move them. -->
        <div class="flex min-w-0 flex-wrap items-center gap-2">
          <div class="pq-seg min-w-0 max-w-full overflow-x-auto" role="group" aria-label="View">
            @for (v of views(); track v.id) {
              <fluent-button type="button" size="small" [attr.appearance]="view() === v.id ? 'primary' : 'subtle'" [attr.aria-pressed]="view() === v.id" [attr.data-view]="v.id" (click)="f.setLocal({ view: v.id, status: null })">{{ v.label }} {{ v.n }}</fluent-button>
            }
          </div>
          <div class="pq-seg" role="group" aria-label="Group">
            <fluent-button type="button" size="small" [attr.appearance]="group() === 'department' ? 'primary' : 'subtle'" [attr.aria-pressed]="group() === 'department'" (click)="setGroup('department')">By department</fluent-button>
            <fluent-button type="button" size="small" [attr.appearance]="group() === 'employee' ? 'primary' : 'subtle'" [attr.aria-pressed]="group() === 'employee'" (click)="setGroup('employee')">By employee</fluent-button>
          </div>
          <pq-info class="sm:ml-auto" title="Action counts" [text]="HOW.actions" />
        </div>
        <h2 id="ac-h" class="section-title mt-3">{{ viewLabel() }}</h2><p class="text-[12.5px] text-muted">{{ viewNote() }}</p>
      </header>

      @if (group() !== 'none') {
        <ul class="grid gap-px border-b border-line bg-line sm:grid-cols-2 xl:grid-cols-3" data-testid="action-groups">
          @for (g of groups(); track g.id) {
            <li><button type="button" class="flex w-full items-center justify-between gap-3 bg-white px-5 py-2.5 text-left text-[13px] hover:bg-canvas" [class.!bg-brand-50]="who() === g.id" [attr.aria-pressed]="who() === g.id" (click)="f.setLocal({ who: who() === g.id ? null : g.id })">
              <span class="min-w-0"><span class="block truncate font-medium text-coal">{{ g.label }}</span><span class="block text-[12px] text-muted">{{ g.active }} active{{ g.overdue ? ', ' + g.overdue + ' overdue' : '' }}</span></span><span class="text-[15px] font-semibold tnum text-coal">{{ g.n }}</span></button></li>
          } @empty { <li class="bg-white px-5 py-4 text-[13px] text-muted">No actions in this view.</li> }
        </ul>
      }

      <div class="p-4 sm:p-5">
        <pq-data-table [rows]="rows()" [columns]="cols" [clickable]="true" [searchable]="true" [search]="search()" (searchChange)="f.setLocal({ q: $event || null })" [dense]="true"
          [searchText]="searchText" searchPlaceholder="Search title, ID, patient or assignee…" caption="Management actions" [rowLabel]="rowLabel"
          (rowClick)="open($event.id)" [defaultSort]="{ key: 'due', dir: 'asc' }" countNoun="actions" exportName="management-actions"
          [highlight]="isNew" emptyTitle="No actions here" emptyText="Choose another view, clear the search, or widen the location and department.">
          <ng-template pqCell="title" let-r>
            <span class="block font-medium text-coal">{{ r.title }}</span>
            <span class="block text-[12px] text-muted"><span class="id-mono">{{ r.id }}</span>{{ opp(r) ? ' · ' + opp(r) : '' }}</span>
          </ng-template>
          <ng-template pqCell="client" let-r>
            @if (r.clientId) { <a class="link" [routerLink]="['/patients', r.clientId]" [queryParams]="clientQ(r)" (click)="$event.stopPropagation()">{{ cname(r.clientId) }}</a> }
            @else if (r.staffId) { {{ staff(r.staffId) }} } @else { <span class="text-muted">—</span> }
          </ng-template>
          <ng-template pqCell="due" let-r><span [class.text-critical]="store.isOverdue(r)" [class.font-semibold]="store.isOverdue(r)">{{ d(r.dueDate) }}</span></ng-template>
          <ng-template pqCell="priority" let-r><pq-status [plain]="true" [status]="r.priority" /></ng-template>
          <ng-template pqCell="status" let-r><pq-status size="sm" [status]="store.isOverdue(r) ? 'Overdue' : r.status" /></ng-template>
        </pq-data-table>
      </div>
    </section>

    <pq-drawer [open]="!!selected()" [title]="selected()?.title ?? ''" [eyebrow]="selected() ? 'Action ' + selected()!.id : ''" (closed)="close()" [focusField]="false"
      [subtitle]="selected() ? 'Created ' + d(selected()!.createdDate) + ' (' + rel(selected()!.createdDate) + ')' : null">
      @if (selected(); as a) {
        <div class="flex flex-wrap items-center gap-2" data-testid="action-state">
          <pq-status [status]="a.status" />
          @if (store.isOverdue(a)) { <pq-status status="Overdue" /> }
          <pq-status [plain]="true" [status]="a.priority" [label]="a.priority + ' priority'" />
          <span class="text-[12.5px] text-muted">Due {{ d(a.dueDate) }} · {{ rel(a.dueDate) }}</span>
        </div>

        @if (a.status !== 'Cancelled') {
          <section class="mt-5" aria-labelledby="wf-h">
            <h3 id="wf-h" class="form-section-title mb-3">Progress</h3>
            <ol class="flex items-start" aria-label="Status steps">
              @for (st of steps; track st; let i = $index; let last = $last) {
                <li class="flex flex-1 items-start last:flex-none" [attr.aria-current]="stepIndex(a.status) === i ? 'step' : null">
                  <span class="flex flex-col items-center gap-1.5 text-center">
                    <span [class]="'grid size-7 place-items-center rounded-full text-[12px] font-semibold ring-1 ring-inset ' +
                      (stepIndex(a.status) > i || (stepIndex(a.status) === i && st === 'Completed') ? 'bg-brand text-white ring-brand'
                        : stepIndex(a.status) === i ? 'bg-white text-brand-600 ring-brand shadow-[0_0_0_3px_var(--color-brand-50)]' : 'bg-white text-muted ring-line-strong')">
                      @if (stepIndex(a.status) > i || (stepIndex(a.status) === i && st === 'Completed')) { <pq-icon name="check" [size]="14" /> } @else { {{ i + 1 }} }
                    </span>
                    <span [class]="'whitespace-nowrap text-[12.5px] ' + (stepIndex(a.status) === i ? 'font-semibold text-coal' : 'text-muted')">{{ st }}</span>
                  </span>
                  @if (!last) { <span [class]="'mx-2 mt-3.5 h-0.5 flex-1 rounded-full ' + (stepIndex(a.status) > i ? 'bg-brand' : 'bg-line')"></span> }
                </li>
              }
            </ol>
          </section>
        }

        @if (store.isActive(a)) {
          <div class="field mt-5">
            <label class="field-label" for="ac-note">{{ cancelling() ? 'Why is it cancelled?' : 'Completion note' }}<span class="opt">(optional)</span></label>
            <fluent-textarea id="ac-note" class="w-full" resize="vertical" name="note" [ngModel]="note()" (ngModelChange)="note.set($event)" maxlength="300" [attr.placeholder]="cancelling() ? 'Reason' : 'What was done or agreed?'"></fluent-textarea>
          </div>
        } @else if (a.completionNotes) {
          <div class="message-bar mt-5" [attr.data-intent]="a.status === 'Completed' ? 'success' : 'info'"><div><p class="font-semibold text-coal">{{ a.status === 'Completed' ? 'What was done' : 'Why it was cancelled' }}</p><p class="whitespace-pre-line text-muted">{{ a.completionNotes }}</p></div></div>
        }
        <p class="field-hint mt-3">Finishing an action does not change the records behind it: a referral stays open and an invoice stays unpaid until the source system says otherwise.</p>

        <h3 class="form-section-title mb-3 mt-6">Details</h3>
        <dl class="grid grid-cols-[130px_1fr] gap-x-4 gap-y-2.5 text-[13px]">
          <dt class="text-muted">Person responsible</dt><dd><a class="link" [routerLink]="['/utilisation']" [queryParams]="f.params({ location: 'all', department: 'all', staffId: a.assigneeId })">{{ staff(a.assigneeId) }}</a> <span class="text-muted">· {{ role(a.assigneeId) }}</span></dd>
          <dt class="text-muted">Department and site</dt><dd>{{ dn(a.departmentId) }} · {{ ln(a.locationId) }}</dd>
          @if (a.opportunityId) { <dt class="text-muted">Opportunity</dt><dd><a class="link" [routerLink]="['/opportunities']" [queryParams]="oppQ(a)">{{ opp(a) }}</a></dd> }
          @if (a.staffId) { <dt class="text-muted">About employee</dt><dd>{{ staff(a.staffId) }}</dd> }
          @if (a.clientId) { <dt class="text-muted">Patient</dt><dd><a class="link" [routerLink]="['/patients', a.clientId]" [queryParams]="clientQ(a)">{{ cname(a.clientId) }} ({{ a.clientId }})</a></dd> }
          @if (referral(a.referralId); as r) {
            <dt class="text-muted">Referral</dt><dd>{{ r.id }} · {{ dn(r.originDepartmentId) }} → {{ dn(r.departmentId) }} <pq-status class="ml-1" size="sm" [status]="r.convertedDate ? 'Converted' : 'Open'" /></dd>
          }
          <dt class="text-muted">Notes</dt><dd class="whitespace-pre-line">{{ a.notes || '—' }}</dd>
        </dl>

        <h3 class="form-section-title mb-3 mt-6">Activity history</h3>
        <ol class="relative ml-1.5 space-y-2.5 border-l-2 border-line">
          @for (h of historyDesc(a); track $index) {
            <li class="relative pl-4">
              <span class="absolute -left-[6px] top-1.5 size-2.5 rounded-full bg-brand ring-2 ring-white"></span>
              <p class="text-[13px] text-ink">{{ h.event }}</p><p class="text-[12px] text-muted">{{ d(h.date) }}</p>
            </li>
          }
        </ol>
      }
      @if (selected(); as a) {
        <div drawer-footer class="dialog-actions border-t border-line">
          @if (store.isActive(a)) {
            @if (cancelling()) {
              <p class="dialog-note">The record and its history stay.</p>
              <fluent-button type="button" appearance="secondary" (click)="cancelling.set(false)">Keep action</fluent-button>
              <fluent-button type="button" appearance="primary" class="pq-danger" (click)="cancel(a.id)">Cancel action</fluent-button>
            } @else {
              <button type="button" class="pq-more mr-auto !text-critical" (click)="cancelling.set(true)">Cancel this action</button>
              <fluent-button type="button" appearance="secondary" (click)="close()">Close</fluent-button>
              <fluent-button type="button" appearance="primary" (click)="advance(a)">{{ a.status === 'Open' ? 'Start work' : 'Mark as completed' }}</fluent-button>
            }
          } @else { <fluent-button type="button" appearance="secondary" (click)="close()">Close</fluent-button> }
        </div>
      }
    </pq-drawer>
  `,
})
export class ActionCentrePage {
  readonly HOW = HOW;
  readonly f = inject(FilterService);
  readonly store = inject(ActionStore);
  private ui = inject(UiService);
  private router = inject(Router);
  readonly steps = ['Open', 'In progress', 'Completed'];
  private seedIds = new Set(DATA.actions.map(a => a.id));
  readonly note = signal('');
  readonly cancelling = signal(false);

  readonly scoped = computed(() => A.actionsInScope(this.store.actions(), this.f.scope()));
  readonly view = computed<View>(() => {
    const v = this.f.param('view'), s = this.f.param('status'); // "status" = links shared from the first version
    if (v === 'overdue' || v === 'all' || v === 'done' || v === 'cancelled' || v === 'attention') return v;
    return s === 'Completed' ? 'done' : 'attention';
  });
  private inView(v: View): ManagementAction[] {
    const s = this.scoped();
    switch (v) {
      case 'attention': return s.filter(a => this.store.isActive(a));
      case 'overdue': return s.filter(a => this.store.isOverdue(a));
      case 'done': return s.filter(a => a.status === 'Completed');
      case 'cancelled': return s.filter(a => a.status === 'Cancelled');
      default: return s;
    }
  }
  readonly views = computed(() => ([['attention', 'To do'], ['overdue', 'Overdue'], ['done', 'Completed'], ['cancelled', 'Cancelled'], ['all', 'All']] as [View, string][]).map(([id, label]) => ({ id, label, n: this.inView(id).length })));
  readonly viewLabel = computed(() => ({ attention: 'Actions to do', overdue: 'Overdue actions', done: 'Completed actions', cancelled: 'Cancelled actions', all: 'All actions' })[this.view()]);
  readonly viewNote = computed(() => this.view() === 'overdue' ? 'Due before the demo date, 30 Nov 2026, and not finished.' : 'All dates, for the selected location and department. Earliest due date first.');

  readonly group = computed<Group>(() => { const g = this.f.param('by'); return g === 'department' || g === 'employee' ? g : 'none'; });
  readonly who = computed(() => this.f.param('who'));
  private keyOf(a: ManagementAction) { return this.group() === 'employee' ? a.assigneeId : a.departmentId; }
  readonly groups = computed(() => {
    const m = new Map<string, ManagementAction[]>();
    for (const a of this.inView(this.view())) m.set(this.keyOf(a), [...(m.get(this.keyOf(a)) ?? []), a]);
    return [...m.entries()].map(([id, l]) => ({ id, label: this.group() === 'employee' ? this.staff(id) : this.dn(id), n: l.length, active: l.filter(a => this.store.isActive(a)).length, overdue: l.filter(a => this.store.isOverdue(a)).length }))
      .sort((a, b) => b.overdue - a.overdue || b.n - a.n || a.label.localeCompare(b.label));
  });
  readonly search = computed(() => this.f.param('q') ?? '');
  readonly rows = computed(() => { const r = this.inView(this.view()), w = this.who(); return this.group() !== 'none' && w ? r.filter(a => this.keyOf(a) === w) : r; });
  readonly selected = computed(() => this.store.byId(this.f.param('actionId')));

  readonly cols: Column<ManagementAction>[] = [
    { key: 'title', label: 'Action', value: r => r.title, wrap: true },
    { key: 'client', label: 'Patient or employee', value: r => (r.clientId ? this.cname(r.clientId) : r.staffId ? this.staff(r.staffId) : ''), hideSm: true },
    { key: 'scope', label: 'Department and site', value: r => `${this.dn(r.departmentId)} · ${this.ln(r.locationId)}`, hideSm: true, wrap: true },
    { key: 'assignee', label: 'Assigned to', value: r => this.staff(r.assigneeId), hideSm: true },
    { key: 'due', label: 'Due', value: r => r.dueDate, csv: r => r.dueDate },
    { key: 'priority', label: 'Priority', value: r => ({ High: 1, Medium: 2, Low: 3 })[r.priority], csv: r => r.priority, hideSm: true },
    { key: 'status', label: 'Status', value: r => (this.store.isOverdue(r) ? 'Overdue' : r.status) },
    { key: 'id', label: 'Action ID', value: r => r.id, csvOnly: true },
    { key: 'opportunity', label: 'Opportunity', value: r => this.opp(r), csvOnly: true },
    { key: 'referral', label: 'Referral ID', value: r => r.referralId, csvOnly: true },
    { key: 'clientId', label: 'Patient ID', value: r => r.clientId, csvOnly: true },
    { key: 'created', label: 'Created', value: r => r.createdDate, csvOnly: true },
    { key: 'notes', label: 'Notes', value: r => r.notes, csvOnly: true },
    { key: 'done', label: 'Completion notes', value: r => r.completionNotes ?? '', csvOnly: true },
  ];
  readonly searchText = (r: ManagementAction) => `${r.id} ${r.title} ${r.clientId ?? ''} ${r.clientId ? this.cname(r.clientId) : ''} ${this.staff(r.assigneeId)} ${r.referralId ?? ''}`;
  readonly rowLabel = (r: ManagementAction) => `Open action ${r.id}: ${r.title}`;
  readonly isNew = (r: ManagementAction) => !this.seedIds.has(r.id) && r.status === 'Open';

  setGroup(g: Group) { this.f.setLocal({ by: this.group() === g ? null : g, who: null }); }
  open(id: string) { this.clear(); this.f.setLocal({ actionId: id }, false); }
  close() { this.clear(); this.f.setLocal({ actionId: null }); }
  private clear() { this.note.set(''); this.cancelling.set(false); }
  advance(a: ManagementAction) { this.store.advance(a.id, a.status === 'In progress' ? this.note() : ''); if (a.status === 'In progress') this.clear(); }
  cancel(id: string) { this.store.cancel(id, this.note()); this.clear(); }
  newAction() {
    const dep = (this.f.scope().department !== 'all' ? this.f.scope().department : 'PER') as DepartmentId;
    this.ui.openActionDialog({ departmentId: dep, locationId: this.f.scope().locationIds.length === 1 ? this.f.scope().locationIds[0] : null, priority: 'Medium' });
  }
  clientQ(a: ManagementAction) { return { ...this.f.params(), ...(a.referralId ? { referralId: a.referralId } : {}) }; }
  /** "referral:PER" → "Referrals not converted, Performance Lab" */
  opp(a: ManagementAction) { const [t, dep] = (a.opportunityId ?? '').split(':'); const def = OPPORTUNITY_TYPES[t as OpportunityType]; return def ? `${def.label}, ${this.dn(dep)}` : ''; }
  oppQ(a: ManagementAction) { const [type, department] = a.opportunityId!.split(':'); return this.f.params({ type, department }); }
  historyDesc(a: ManagementAction) { return [...a.history].reverse(); }
  stepIndex(s: string) { return this.steps.indexOf(s); }
  referral(id: string | null) { return id ? DATA.referrals.find(r => r.id === id) ?? null : null; }
  dn(id: string) { return DATA.departmentById.get(id as DepartmentId)?.name ?? id; }
  ln(id: string | null) { return id ? DATA.locationById.get(id)?.name ?? id : 'All sites'; }
  staff(id: string) { return DATA.staffById.get(id)?.name ?? id; }
  role(id: string) { return DATA.staffById.get(id)?.role ?? ''; }
  cname(id: string) { return DATA.clientById.get(id)?.name ?? id; }
  d(iso: string) { return formatDate(iso); }
  rel(iso: string) { return relativeToReference(iso, DATA.meta.referenceDate); }
}
