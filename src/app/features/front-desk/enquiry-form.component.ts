import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DATA } from '../../core/data/dataset';
import { DepartmentId } from '../../core/data/models';
import { ENQUIRY_SOURCES } from '../../core/selectors/front-desk';
import { FilterService } from '../../core/state/filter.service';
import { EnquiryErrors, EnquiryInput, FrontDeskStore } from '../../core/state/front-desk.service';
import { FluentValueAccessor } from '../../fluent/fluent-forms';
import { SelectOption, SHARED } from '../../shared';

/** New enquiry: who asked, what for, and where it came in. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-enquiry-form',
  imports: [FormsModule, FluentValueAccessor, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-drawer [open]="open()" title="New enquiry" subtitle="Saved in this browser only. Use made-up details in the demo." (closed)="closed.emit()">
      <form id="ef-form" (ngSubmit)="submit()" novalidate class="grid gap-4">
        <div class="grid gap-4 sm:grid-cols-2">
          <div class="field">
            <label class="field-label" for="ef-name">Name<span class="req" aria-hidden="true">*</span></label>
            <fluent-text-input id="ef-name" class="w-full" name="name" [ngModel]="form().name" (ngModelChange)="set({ name: $event })" maxlength="60" autocomplete="off" [attr.aria-invalid]="!!err().name" [class.pq-invalid]="!!err().name"></fluent-text-input>
            @if (err().name) { <p class="field-error"><pq-icon name="critical" [size]="14" /> {{ err().name }}</p> }
          </div>
          <div class="field">
            <label class="field-label" for="ef-phone">Mobile<span class="req" aria-hidden="true">*</span></label>
            <fluent-text-input id="ef-phone" class="w-full" name="phone" type="tel" inputmode="numeric" [ngModel]="form().phone" (ngModelChange)="set({ phone: $event })" maxlength="14" autocomplete="off" placeholder="10 digits" [attr.aria-invalid]="!!err().phone" [class.pq-invalid]="!!err().phone"></fluent-text-input>
            @if (err().phone) { <p class="field-error"><pq-icon name="critical" [size]="14" /> {{ err().phone }}</p> }
          </div>
          <div class="field">
            <label class="field-label" for="ef-dept">Interested in</label>
            <pq-select inputId="ef-dept" name="dept" [options]="departments" [ngModel]="form().departmentId" (ngModelChange)="setDept($event)" />
          </div>
          <div class="field">
            <label class="field-label" for="ef-site">Preferred site</label>
            <pq-select inputId="ef-site" name="site" [options]="sites()" [ngModel]="form().locationId" (ngModelChange)="set({ locationId: $event })" />
          </div>
          <div class="field">
            <label class="field-label" for="ef-source">Came in by<span class="req" aria-hidden="true">*</span></label>
            <pq-select inputId="ef-source" name="source" [options]="sources" [ngModel]="form().source" (ngModelChange)="set({ source: $event })" placeholder="Phone, inbox or in person" [invalid]="!!err().source" />
            @if (err().source) { <p class="field-error"><pq-icon name="critical" [size]="14" /> {{ err().source }}</p> }
          </div>
          <div class="field">
            <label class="field-label" for="ef-next">Call back on<span class="opt">(optional)</span></label>
            <pq-date-picker inputId="ef-next" name="next" [ngModel]="form().nextDate ?? ''" (ngModelChange)="set({ nextDate: $event || null })" [min]="ref" [max]="'2026-12-31'" [today]="ref" />
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="ef-note">What did they ask?<span class="opt">(optional)</span></label>
          <fluent-textarea id="ef-note" class="w-full" resize="vertical" name="note" [ngModel]="form().note" (ngModelChange)="set({ note: $event })" maxlength="300"></fluent-textarea>
        </div>
      </form>
      <div drawer-footer class="dialog-actions border-t border-line">
        <fluent-button type="button" appearance="secondary" (click)="closed.emit()">Cancel</fluent-button>
        <fluent-button type="button" appearance="primary" (click)="submit()">Save enquiry</fluent-button>
      </div>
    </pq-drawer>
  `,
})
export class EnquiryFormComponent {
  readonly open = input(false);
  readonly closed = output<void>();
  readonly saved = output<string>();
  private store = inject(FrontDeskStore);
  private f = inject(FilterService);
  readonly ref = DATA.meta.referenceDate;
  readonly departments: SelectOption<string>[] = DATA.departments.map(d => ({ value: d.id, label: d.name }));
  readonly sources: SelectOption<string>[] = ENQUIRY_SOURCES.map(s => ({ value: s, label: s }));
  readonly form = signal<EnquiryInput>(this.blank());
  readonly err = signal<EnquiryErrors>({});

  constructor() { effect(() => { if (this.open()) untracked(() => { this.form.set(this.blank()); this.err.set({}); }); }); }

  /** Sites where the department works. */
  sites(): SelectOption<string>[] { return this.sitesOf(this.form().departmentId).map(id => ({ value: id, label: DATA.locationById.get(id)!.name })); }
  private sitesOf(dep: DepartmentId) { return DATA.staff.filter(s => s.departmentId === dep).map(s => s.locationId); }
  private blank(): EnquiryInput {
    const s = this.f.scope(), departmentId = s.departmentIds.length === 1 ? s.departmentIds[0] : DATA.staff.find(x => s.locationIds.length === 1 && x.locationId === s.locationIds[0])?.departmentId ?? 'PHY';
    const sites = this.sitesOf(departmentId);
    return { name: '', phone: '', departmentId, locationId: sites.find(l => s.locationIds.includes(l)) ?? sites[0], source: '', nextDate: null, note: '' };
  }
  set(p: Partial<EnquiryInput>) { this.form.set({ ...this.form(), ...p }); if (Object.keys(this.err()).length) this.err.set(this.store.checkEnquiry(this.form())); }
  setDept(id: DepartmentId) { const sites = this.sitesOf(id); this.set({ departmentId: id, locationId: sites.includes(this.form().locationId) ? this.form().locationId : sites[0] }); }
  submit() {
    const e = this.store.checkEnquiry(this.form());
    this.err.set(e);
    if (!Object.keys(e).length) this.saved.emit(this.store.addEnquiry(this.form()).id);
  }
}
