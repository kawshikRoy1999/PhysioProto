import { ChangeDetectionStrategy, Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { ActionStatus, DepartmentId, ManagementAction } from '../../core/data/models';
import * as A from '../../core/selectors/analytics';
import { ActionStore } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { UiService } from '../../core/state/ui.service';
import { formatDate, relativeToReference } from '../../core/utils/format';
import { Column, HOW, SHARED, toneFor } from '../../shared';

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-action-centre',
  imports: [RouterLink, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header title="Action Centre" subtitle="Follow-up tasks you have assigned. Saved in this browser only; nobody is notified."
      [crumbs]="[{ label: 'Overview', link: ['/dashboard'], query: f.params() }, { label: 'Action Centre' }]">
      <fluent-button type="button" appearance="primary" (click)="newAction()"><pq-icon slot="start" name="plus" [size]="16" /> New action</fluent-button>
    </pq-page-header>

    <pq-panel class="block" [title]="'Actions' + (status() ? ' · ' + status() : '')"
      [subtitle]="scoped().length + ' of ' + store.actions().length + ' actions match the selected location and department (not filtered by period). Click a row for details.'">
      <div panel-actions class="flex min-w-0 max-w-full items-center gap-2">
        <div class="pq-seg min-w-0 max-w-full overflow-x-auto" role="group" aria-label="Filter by status">
          <fluent-button type="button" size="small" [attr.appearance]="status() === null ? 'primary' : 'subtle'" [attr.aria-pressed]="status() === null" (click)="setStatus(null)">All {{ scoped().length }}</fluent-button>
          @for (s of summary(); track s.id) {
            <fluent-button type="button" size="small" [attr.appearance]="status() === s.id ? 'primary' : 'subtle'" [attr.aria-pressed]="status() === s.id" (click)="setStatus(s.id)">{{ s.label }} {{ s.n }}</fluent-button>
          }
        </div>
        <pq-info title="Action counts" [text]="HOW.actions" />
      </div>
      <pq-data-table [rows]="rows()" [columns]="cols" [clickable]="true" [searchable]="true" [search]="search()" (searchChange)="f.setLocal({ q: $event || null })"
        [searchText]="searchText" searchPlaceholder="Search title, ID, patient or assignee…" caption="Management actions" [rowLabel]="rowLabel"
        (rowClick)="open($event.id)" [defaultSort]="{ key: 'created', dir: 'desc' }" countNoun="actions" exportName="management-actions"
        [highlight]="isNew" emptyTitle="No actions match" emptyText="Clear the status filter or search, or widen location/department scope.">
        <ng-template pqCell="title" let-r>
          <span class="font-medium text-coal">{{ r.title }}</span>
          <span class="block text-[12px] text-muted"><span class="id-mono">{{ r.id }}</span>{{ r.referralId ? ' · ' + r.referralId : '' }}</span>
        </ng-template>
        <ng-template pqCell="client" let-r>
          @if (r.clientId) {
            <a class="link" [routerLink]="['/patients', r.clientId]" [queryParams]="clientQ(r)" (click)="$event.stopPropagation()">{{ cname(r.clientId) }}</a>
          } @else { <span class="text-muted">—</span> }
        </ng-template>
        <ng-template pqCell="assignee" let-r><span class="whitespace-nowrap">{{ staff(r.assigneeId) }}</span></ng-template>
        <ng-template pqCell="priority" let-r><pq-status [plain]="true" [status]="r.priority" /></ng-template>
        <ng-template pqCell="status" let-r><pq-status [status]="r.status" /></ng-template>
      </pq-data-table>
    </pq-panel>

    <pq-drawer [open]="!!selected()" [title]="selected()?.title ?? ''" [eyebrow]="selected() ? 'Action ' + selected()!.id : ''" (closed)="close()"
      [subtitle]="selected() ? 'Created ' + d(selected()!.createdDate) + ' (' + rel(selected()!.createdDate) + ')' : null">
      @if (selected(); as a) {
        <div class="flex flex-wrap items-center gap-2">
          <pq-status [status]="a.status" />
          <pq-status [plain]="true" [status]="a.priority" [label]="a.priority + ' priority'" />
          <span class="text-[12.5px] text-muted">Due {{ d(a.dueDate) }} · {{ rel(a.dueDate) }}</span>
        </div>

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
          <p class="field-hint mt-3">A completed follow-up does not mean the patient converted. Source records such as referrals and invoices are not changed.</p>
        </section>

        <h3 class="form-section-title mb-3 mt-6">Details</h3>
        <dl class="grid grid-cols-[130px_1fr] gap-x-4 gap-y-2.5 text-[13px]">
          <dt class="text-muted">Assignee</dt>
          <dd><strong>{{ staff(a.assigneeId) }}</strong> <span class="text-muted">· {{ role(a.assigneeId) }} · {{ a.assigneeId }}</span></dd>
          <dt class="text-muted">Department / site</dt><dd>{{ dn(a.departmentId) }} · {{ ln(a.locationId) }}</dd>
          <dt class="text-muted">Patient</dt>
          <dd>
            @if (a.clientId) { <a class="link" [routerLink]="['/patients', a.clientId]" [queryParams]="clientQ(a)">{{ cname(a.clientId) }} ({{ a.clientId }})</a> } @else { — }
          </dd>
          <dt class="text-muted">Referral</dt>
          <dd>
            @if (referral(a.referralId); as r) {
              {{ r.id }} · {{ dn(r.originDepartmentId) }} → {{ dn(r.departmentId) }} · {{ ln(r.locationId) }}
              <pq-status class="ml-1" [status]="r.convertedDate ? 'Converted' : 'Open'" />
            } @else { — }
          </dd>
          <dt class="text-muted">Notes</dt><dd class="whitespace-pre-line">{{ a.notes || '—' }}</dd>
        </dl>

        <h3 class="form-section-title mb-3 mt-6">Activity history</h3>
        <ol class="relative border-l-2 border-line ml-1.5 space-y-2.5">
          @for (h of historyDesc(a); track $index) {
            <li class="pl-4 relative">
              <span class="absolute -left-[6px] top-1.5 size-2.5 rounded-full bg-brand ring-2 ring-white"></span>
              <p class="text-[13px] text-ink">{{ h.event }}</p>
              <p class="text-[12px] text-muted">{{ d(h.date) }} · demo reference timeline</p>
            </li>
          }
        </ol>
      }
      @if (selected(); as a) {
        <div drawer-footer class="dialog-actions border-t border-line">
          <p class="dialog-note">Changes are saved in this browser only.</p>
          <fluent-button type="button" appearance="secondary" (click)="close()">Close</fluent-button>
          @if (store.nextStatus(a.status); as next) {
            <fluent-button type="button" appearance="primary" (click)="advance(a.id)">Move to {{ next }}</fluent-button>
          } @else {
            <span class="inline-flex items-center justify-center gap-1.5 text-[13px] font-medium text-ok"><pq-icon name="check-circle" [size]="15" /> Completed</span>
          }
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
  readonly steps: ActionStatus[] = ['Open', 'In progress', 'Completed'];
  private seedIds = new Set(DATA.actions.map(a => a.id));

  readonly status = computed<ActionStatus | null>(() => {
    const s = this.f.param('status');
    return s === 'Open' || s === 'In progress' || s === 'Completed' ? s : null;
  });
  readonly search = computed(() => this.f.param('q') ?? '');
  readonly scoped = computed(() => A.actionsInScope(this.store.actions(), this.f.scope()));
  readonly rows = computed(() => (this.status() ? this.scoped().filter(a => a.status === this.status()) : this.scoped()));
  readonly summary = computed(() => {
    const s = this.scoped();
    return [
      { id: 'Open' as const, label: 'Open', icon: 'flag', n: s.filter(a => a.status === 'Open').length },
      { id: 'In progress' as const, label: 'In progress', icon: 'clock', n: s.filter(a => a.status === 'In progress').length },
      { id: 'Completed' as const, label: 'Completed', icon: 'check-circle', n: s.filter(a => a.status === 'Completed').length },
    ];
  });
  readonly selected = computed(() => this.store.byId(this.f.param('actionId')));

  readonly cols: Column<ManagementAction>[] = [
    { key: 'title', label: 'Action', value: r => r.title },
    { key: 'client', label: 'Patient', value: r => (r.clientId ? this.cname(r.clientId) : '') },
    { key: 'scope', label: 'Department / site', value: r => `${this.dn(r.departmentId)} · ${this.ln(r.locationId)}`, hideSm: true },
    { key: 'assignee', label: 'Assigned to', value: r => this.staff(r.assigneeId) },
    { key: 'due', label: 'Due', value: r => r.dueDate, display: r => formatDate(r.dueDate) },
    { key: 'priority', label: 'Priority', value: r => ({ High: 1, Medium: 2, Low: 3 })[r.priority] },
    { key: 'status', label: 'Status', value: r => r.status },
    { key: 'created', label: 'Created', value: r => `${r.createdDate} ${r.id}`, display: r => formatDate(r.createdDate), hideSm: true },
    { key: 'id', label: 'Action ID', value: r => r.id, csvOnly: true },
    { key: 'referral', label: 'Referral ID', value: r => r.referralId, csvOnly: true },
    { key: 'clientId', label: 'Patient ID', value: r => r.clientId, csvOnly: true },
    { key: 'notes', label: 'Notes', value: r => r.notes, csvOnly: true },
  ];
  readonly searchText = (r: ManagementAction) => `${r.id} ${r.title} ${r.clientId ?? ''} ${r.clientId ? this.cname(r.clientId) : ''} ${this.staff(r.assigneeId)} ${r.referralId ?? ''}`;
  readonly rowLabel = (r: ManagementAction) => `Open action ${r.id}: ${r.title}`;
  readonly isNew = (r: ManagementAction) => !this.seedIds.has(r.id) && r.status === 'Open';

  setStatus(s: string | null) { this.f.setLocal({ status: this.status() === s ? null : s }); }
  open(id: string) { this.f.setLocal({ actionId: id }, false); }
  close() { this.f.setLocal({ actionId: null }); }
  advance(id: string) { this.store.advance(id); }
  newAction() {
    const dep = (this.f.scope().department !== 'all' ? this.f.scope().department : 'PER') as DepartmentId;
    this.ui.openActionDialog({ departmentId: dep, locationId: this.f.scope().locationIds.length === 1 ? this.f.scope().locationIds[0] : null, priority: 'Medium' });
  }
  clientQ(a: ManagementAction) { return { ...this.f.params(), ...(a.referralId ? { referralId: a.referralId } : {}) }; }
  historyDesc(a: ManagementAction) { return [...a.history].reverse(); }
  stepIndex(s: ActionStatus) { return this.steps.indexOf(s); }
  referral(id: string | null) { return id ? DATA.referrals.find(r => r.id === id) ?? null : null; }
  dn(id: string) { return DATA.departmentById.get(id as DepartmentId)?.name ?? id; }
  ln(id: string | null) { return id ? DATA.locationById.get(id)?.name ?? id : 'All sites'; }
  staff(id: string) { return DATA.staffById.get(id)?.name ?? id; }
  role(id: string) { return DATA.staffById.get(id)?.role ?? ''; }
  cname(id: string) { return DATA.clientById.get(id)?.name ?? id; }
  d(iso: string) { return formatDate(iso); }
  rel(iso: string) { return relativeToReference(iso, DATA.meta.referenceDate); }
  tone(s: string) { return toneFor(s); }
}
