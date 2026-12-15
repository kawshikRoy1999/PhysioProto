import { DatePickerComponent } from './date-picker.component';
import { SelectComponent, SelectOption } from './select.component';
import { StatusComponent } from './status.component';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FluentValueAccessor } from '../../fluent/fluent-forms';
import { Router } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { ActionPriority, DepartmentId, ManagementAction } from '../../core/data/models';
import { ActionStore, NewActionInput, ValidationResult } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { UiService } from '../../core/state/ui.service';
import { formatDate } from '../../core/utils/format';
import { IconComponent } from './icon.component';
import { DrawerComponent, ModalComponent } from './overlay.components';

/**
 * Shared management-action form (used from S03, S05 and S09).
 * Creates a LOCAL action only — no message is sent and no source record (e.g. referral conversion) changes.
 */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-action-dialog',
  imports: [FormsModule, FluentValueAccessor, DrawerComponent, IconComponent, SelectComponent, DatePickerComponent, StatusComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-drawer [open]="!!cfg()" [title]="created() ? 'Action created' : existing() ? 'Follow-up already exists' : 'Create management action'"
      [subtitle]="created() ? null : existing() ? null : 'Assign a follow-up to one staff member. It is saved in this browser only, and nobody is notified.'"
      (closed)="cancel()">
      @if (created(); as a) {
        <div class="message-bar" data-intent="success" role="status">
          <span class="mt-0.5 text-ok"><pq-icon name="check-circle" [size]="18" /></span>
          <div>
            <p class="font-semibold text-coal">{{ a.id }} saved in this browser</p>
            <p class="text-muted">No notification was sent. {{ a.referralId ? 'The linked referral stays open until a conversion is recorded in the source system.' : 'Patient, invoice and visit records are not changed.' }}</p>
          </div>
        </div>
        <dl class="mt-4 grid grid-cols-[120px_1fr] gap-x-4 gap-y-2.5 text-[13px]">
          <dt class="text-muted">Action</dt><dd class="font-medium text-ink">{{ a.title }}</dd>
          <dt class="text-muted">Assigned to</dt><dd>{{ staffName(a.assigneeId) }}</dd>
          <dt class="text-muted">Due</dt><dd class="tnum">{{ fmt(a.dueDate) }}</dd>
          <dt class="text-muted">Priority</dt><dd><pq-status [plain]="true" [status]="a.priority" /></dd>
        </dl>
      } @else if (existing(); as ex) {
        <div class="message-bar" data-intent="warning" role="alert">
          <span class="mt-0.5 text-amber-ink"><pq-icon name="alert" [size]="18" /></span>
          <div>
            <p class="font-semibold text-coal">{{ cfg()?.referralId ?? 'This opportunity' }} already has a follow-up</p>
            <p class="text-muted">To avoid assigning the same work twice, open the existing action instead of creating another.</p>
          </div>
        </div>
        <dl class="mt-4 grid grid-cols-[120px_1fr] gap-x-4 gap-y-2.5 text-[13px]">
          <dt class="text-muted">Action</dt><dd><span class="font-medium text-ink">{{ ex.title }}</span> <span class="text-muted">· {{ ex.id }}</span></dd>
          <dt class="text-muted">Assigned to</dt><dd>{{ staffName(ex.assigneeId) }}</dd>
          <dt class="text-muted">Status</dt><dd><pq-status [status]="ex.status" /></dd>
        </dl>
      } @else {
        <form id="af-form" (ngSubmit)="submit()" novalidate>
          @if (locked()) {
            <div class="message-bar mb-5" data-intent="info">
              <span class="mt-0.5 text-brand-600"><pq-icon name="lock" [size]="16" /></span>
              <div class="min-w-0">
                <p class="font-semibold text-coal">Linked to referral {{ form.referralId }}</p>
                <p class="text-muted">{{ clientLabel() }} · {{ deptName(form.departmentId) }} · {{ locName(form.locationId) }}. Department and site come from the referral.</p>
              </div>
            </div>
          } @else if (cfg()?.opportunityLabel; as label) {
            <div class="message-bar mb-5" data-intent="info">
              <span class="mt-0.5 text-brand-600"><pq-icon name="link" [size]="16" /></span>
              <div class="min-w-0">
                <p class="font-semibold text-coal">Linked to: {{ label }}</p>
                <p class="text-muted">{{ form.staffId ? 'About ' + staffName(form.staffId) + '. ' : '' }}Finishing the action does not change the records behind it.</p>
              </div>
            </div>
          } @else if (cfg()?.context) {
            <div class="message-bar mb-5" data-intent="info">
              <span class="mt-0.5 text-brand-600"><pq-icon name="info" [size]="16" /></span>
              <p class="text-muted">{{ cfg()?.context }}</p>
            </div>
          }

          <section class="form-section" aria-labelledby="af-s1">
            <h3 id="af-s1" class="form-section-title mb-3">Task</h3>
            <div class="grid gap-4">
              <div class="field">
                <label class="field-label" for="af-title">Title<span class="req" aria-hidden="true">*</span></label>
                <fluent-text-input id="af-title" class="w-full" name="title" [(ngModel)]="form.title" maxlength="120" required aria-required="true"
                  placeholder="e.g. Review Performance Lab capacity" [attr.aria-invalid]="!!err().title" [class.pq-invalid]="!!err().title"
                  [attr.aria-describedby]="err().title ? 'af-title-err' : 'af-title-hint'"></fluent-text-input>
                @if (err().title) { <p id="af-title-err" class="field-error"><pq-icon name="critical" [size]="14" /> {{ err().title }}</p> }
                @else { <p id="af-title-hint" class="field-hint flex justify-between"><span>What should the assignee do?</span><span class="tnum">{{ form.title.length }}/120</span></p> }
              </div>
              <div class="field">
                <label class="field-label" for="af-notes">Notes<span class="opt">(optional)</span></label>
                <fluent-textarea id="af-notes" class="w-full" resize="vertical" name="notes" [(ngModel)]="form.notes" maxlength="500" placeholder="Context for the assignee"></fluent-textarea>
              </div>
            </div>
          </section>

          <section class="form-section" aria-labelledby="af-s2">
            <h3 id="af-s2" class="form-section-title mb-3">Assignment</h3>
            <div class="grid gap-4 sm:grid-cols-2">
              <div class="field">
                <label class="field-label" for="af-dept">Department<span class="req" aria-hidden="true">*</span></label>
                <pq-select inputId="af-dept" name="dept" [options]="deptOptions" [ngModel]="form.departmentId" (ngModelChange)="setDept($event)" [disabled]="locked()" />
              </div>
              <div class="field">
                <label class="field-label" for="af-site">Site<span class="opt">(optional)</span></label>
                <pq-select inputId="af-site" name="site" [options]="siteOptions" [(ngModel)]="form.locationId" [disabled]="locked()" />
              </div>
              <div class="field sm:col-span-2">
                <label class="field-label" for="af-assignee">Assignee<span class="req" aria-hidden="true">*</span></label>
                <pq-select inputId="af-assignee" name="assignee" [options]="assigneeOptions()" [(ngModel)]="form.assigneeId"
                  [placeholder]="'Choose someone in ' + deptName(form.departmentId)" [invalid]="!!err().assigneeId" [describedBy]="err().assigneeId ? 'af-assignee-err' : 'af-assignee-hint'" />
                @if (err().assigneeId) { <p id="af-assignee-err" class="field-error"><pq-icon name="critical" [size]="14" /> {{ err().assigneeId }}</p> }
                @else { <p id="af-assignee-hint" class="field-hint">Only staff in the selected department are listed.</p> }
              </div>
              @if (!locked()) {
                <div class="field sm:col-span-2">
                  <label class="field-label" for="af-client">Patient<span class="opt">(optional)</span></label>
                  <pq-select inputId="af-client" name="client" [options]="clientOptions" [(ngModel)]="form.clientId" />
                </div>
              }
            </div>
          </section>

          <section class="form-section" aria-labelledby="af-s3">
            <h3 id="af-s3" class="form-section-title mb-3">Timing</h3>
            <div class="grid gap-4 sm:grid-cols-2">
              <div class="field">
                <label class="field-label" for="af-due">Due date<span class="req" aria-hidden="true">*</span></label>
                <pq-date-picker inputId="af-due" name="due" [(ngModel)]="form.dueDate" [min]="referenceDate" [today]="referenceDate" [required]="true"
                  [invalid]="!!err().dueDate" [describedBy]="err().dueDate ? 'af-due-err' : ''" />
                @if (err().dueDate) { <p id="af-due-err" class="field-error"><pq-icon name="critical" [size]="14" /> {{ err().dueDate }}</p> }
              </div>
              <fieldset class="field">
                <legend class="field-label">Priority<span class="req" aria-hidden="true">*</span></legend>
                <fluent-radio-group name="priority" orientation="horizontal" aria-label="Priority" class="h-9" [(ngModel)]="form.priority">
                  @for (pr of priorities; track pr) {
                    <fluent-field label-position="after">
                      <label slot="label" [attr.for]="'af-pr-' + pr">{{ pr }}</label>
                      <fluent-radio slot="input" [id]="'af-pr-' + pr" [attr.value]="pr"></fluent-radio>
                    </fluent-field>
                  }
                </fluent-radio-group>
              </fieldset>
            </div>
          </section>

          @if (err().form) { <p class="field-error mt-4" role="alert"><pq-icon name="critical" [size]="14" /> {{ err().form }}</p> }
        </form>
      }

      <div drawer-footer class="dialog-actions border-t border-line">
        @if (created(); as a) {
          <fluent-button type="button" appearance="secondary" (click)="close()">Close</fluent-button>
          <fluent-button type="button" appearance="primary" (click)="viewAction(a.id)">View action</fluent-button>
        } @else if (existing(); as ex) {
          <fluent-button type="button" appearance="secondary" (click)="cancel()">Cancel</fluent-button>
          <fluent-button type="button" appearance="primary" (click)="viewAction(ex.id)">Open existing action</fluent-button>
        } @else {
          <p class="dialog-note flex items-center gap-1.5"><pq-icon name="lock" [size]="13" /> Stored locally · no message is sent</p>
          <fluent-button type="button" appearance="secondary" (click)="cancel()">Cancel</fluent-button>
          <fluent-button type="button" appearance="primary" (click)="submit()" [disabled]="submitting()">{{ submitting() ? 'Saving…' : 'Create action' }}</fluent-button>
        }
      </div>
    </pq-drawer>
  `,
})
export class ActionDialogComponent {
  private ui = inject(UiService);
  private store = inject(ActionStore);
  private router = inject(Router);
  private filters = inject(FilterService);

  readonly cfg = this.ui.actionDialog;
  readonly departments = DATA.departments;
  readonly locations = DATA.locations;
  readonly clients = DATA.clients;
  readonly deptOptions: SelectOption<string>[] = DATA.departments.map(d => ({ value: d.id, label: d.name }));
  readonly siteOptions: SelectOption<string | null>[] = [{ value: null, label: 'All sites' }, ...DATA.locations.map(l => ({ value: l.id, label: l.name }))];
  readonly clientOptions: SelectOption<string | null>[] = [
    { value: null, label: 'No patient — department-level action' }, ...DATA.clients.map(c => ({ value: c.id, label: c.name, hint: c.id })),
  ];
  readonly assigneeOptions = computed<SelectOption<string>[]>(() =>
    this.assignees().map(x => ({ value: x.id, label: x.name, hint: x.role + ' · ' + this.locName(x.locationId) })));
  readonly priorities: ActionPriority[] = ['High', 'Medium', 'Low'];
  readonly referenceDate = DATA.meta.referenceDate;

  form: NewActionInput = this.blank();
  readonly err = signal<ValidationResult['errors']>({});
  readonly submitting = signal(false);
  readonly created = signal<ManagementAction | null>(null);
  readonly deptSig = signal<DepartmentId>('PER');

  readonly locked = computed(() => !!this.cfg()?.lockReferral && !!this.cfg()?.referralId);
  readonly existing = computed(() => {
    const c = this.cfg();
    return !c || this.created() ? null : this.store.activeForReferral(c.referralId) ?? this.store.duplicateOf(c);
  });
  readonly assignees = computed(() => DATA.staff.filter(s => s.departmentId === this.deptSig()));

  constructor() {
    effect(() => {
      const c = this.cfg();
      untracked(() => {
        if (!c) return;
        this.created.set(null);
        this.submitting.set(false);
        this.err.set({});
        const dep = c.departmentId ?? 'PER';
        this.form = {
          title: c.title ?? '',
          departmentId: dep,
          locationId: c.locationId ?? null,
          assigneeId: c.assigneeId ?? '',
          dueDate: c.dueDate ?? '',
          priority: c.priority ?? 'Medium',
          clientId: c.clientId ?? null,
          referralId: c.referralId ?? null,
          notes: c.notes ?? '', staffId: c.staffId ?? null, opportunityId: c.opportunityId ?? null,
        };
        this.deptSig.set(dep);
      });
    });
  }

  private blank(): NewActionInput {
    return { title: '', departmentId: 'PER', locationId: null, assigneeId: '', dueDate: '', priority: 'Medium', clientId: null, referralId: null, notes: '', staffId: null, opportunityId: null };
  }

  setDept(id: DepartmentId) {
    this.form.departmentId = id;
    this.deptSig.set(id);
    if (DATA.staffById.get(this.form.assigneeId)?.departmentId !== id) this.form.assigneeId = '';
  }

  submit() {
    if (this.submitting()) return; // duplicate-submit guard
    this.submitting.set(true);
    const v = this.store.validate(this.form);
    this.err.set(v.errors);
    if (!v.ok) { this.submitting.set(false); return; }
    const a = this.store.create(this.form);
    this.created.set(a);
  }

  viewAction(id: string) {
    this.ui.closeActionDialog();
    this.router.navigate(['/actions'], { queryParams: { ...this.filters.filters(), department: 'all', location: 'all', actionId: id } });
  }
  cancel() { this.ui.closeActionDialog(); }
  close() { this.ui.closeActionDialog(); }

  staffName(id: string) { return DATA.staffById.get(id)?.name ?? id; }
  deptName(id: string) { return DATA.departmentById.get(id as DepartmentId)?.name ?? id; }
  locName(id: string | null) { return id ? DATA.locationById.get(id)?.name ?? id : 'All sites'; }
  clientLabel() { const c = this.form.clientId ? DATA.clientById.get(this.form.clientId) : null; return c ? `${c.name} (${c.id})` : '—'; }
  fmt(d: string) { return formatDate(d); }
}

/** Generic confirmation dialog driven by UiService.ask(). */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-confirm-dialog',
  imports: [ModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-modal [open]="!!c()" [title]="c()?.title ?? ''" size="sm" (closed)="ui.answer(false)">
      <p class="text-[13px] leading-5 text-ink">{{ c()?.message }}</p>
      <div dialog-actions class="dialog-actions">
        <fluent-button type="button" appearance="secondary" (click)="ui.answer(false)">Cancel</fluent-button>
        <fluent-button type="button" appearance="primary" [class.pq-danger]="!!c()?.danger" (click)="ui.answer(true)">{{ c()?.confirmLabel }}</fluent-button>
      </div>
    </pq-modal>
  `,
})
export class ConfirmDialogComponent {
  readonly ui = inject(UiService);
  readonly c = this.ui.confirm;
}
