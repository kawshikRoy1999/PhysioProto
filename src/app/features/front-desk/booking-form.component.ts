import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { DepartmentId } from '../../core/data/models';
import {
  BookingErrors, BookingInput, checkBooking, FIRST_BOOKING_DAY, HOURS, hourTaken, LAST_BOOKING_DAY, leadRows, ownRoom, roomName, roomsAt, Visit,
} from '../../core/selectors/front-desk';
import { FilterService } from '../../core/state/filter.service';
import { BookingDraft, FrontDeskStore } from '../../core/state/front-desk.service';
import { formatDay } from '../../core/utils/format';
import { FluentValueAccessor } from '../../fluent/fluent-forms';
import { SelectOption, SHARED } from '../../shared';

/** Book a visit, book a first assessment for a lead, or move a planned visit. Used on both front-desk boards. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-booking-form',
  imports: [FormsModule, FluentValueAccessor, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-drawer [open]="!!draft()" [title]="done() ? (draft()?.move ? 'Visit moved' : 'Visit booked') : draft()?.move ? 'Move visit' : draft()?.leadId ? 'Book assessment' : 'Book a visit'" (closed)="close()"
      [subtitle]="done() ? null : 'Saved in this browser only. GritUp stays the booking system; nothing is written to it and no message is sent.'">
      @if (done(); as v) {
        <div role="status" data-testid="booking-done">
          <p class="text-[18px] font-semibold text-coal">{{ day(v.date) }}, {{ v.startHour }}:00</p>
          <p class="mt-1 text-[13.5px] text-ink">{{ v.name }} with {{ staffName(v.staffId) }}</p>
          <p class="text-[13px] text-muted">{{ v.purpose }} · {{ room(v.roomId) }}, {{ site(v.locationId) }}</p>
          <p class="field-hint mt-4">No message was sent. Reports count the visit after it has taken place in GritUp.</p>
        </div>
      } @else if (draft()) {
        <form id="bf-form" (ngSubmit)="submit()" novalidate class="grid gap-4">
          @if (draft()!.move || draft()!.leadId || draft()!.clientId) {
            <div class="border-l-[3px] border-brand pl-3">
              <p class="text-[14px] font-semibold text-coal">{{ form().name }}</p>
              <p class="text-[12.5px] text-muted">@if (draft()!.move; as m) { {{ m.purpose }}, now {{ day(m.date) }} at {{ m.startHour }}:00 with {{ staffName(m.staffId) }} } @else if (draft()!.leadId) { Enquiry {{ draft()!.leadId }} } @else { Patient {{ draft()!.clientId }} }</p>
            </div>
          } @else {
            <div class="grid gap-4 sm:grid-cols-2">
              <div class="field">
                <label class="field-label" for="bf-patient">Patient<span class="req" aria-hidden="true">*</span></label>
                <pq-select inputId="bf-patient" name="patient" [options]="patients" [ngModel]="form().clientId" (ngModelChange)="setPatient($event)" />
              </div>
              @if (!form().clientId) {
                <div class="field">
                  <label class="field-label" for="bf-name">Name<span class="req" aria-hidden="true">*</span></label>
                  <fluent-text-input id="bf-name" class="w-full" name="name" [ngModel]="form().name" (ngModelChange)="set({ name: $event })" maxlength="60" [attr.aria-invalid]="!!err().name" [class.pq-invalid]="!!err().name"></fluent-text-input>
                  @if (err().name) { <p class="field-error"><pq-icon name="critical" [size]="14" /> {{ err().name }}</p> }
                </div>
              }
            </div>
          }
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="field">
              <label class="field-label" for="bf-dept">Department<span class="req" aria-hidden="true">*</span></label>
              <pq-select inputId="bf-dept" name="dept" [options]="departments" [ngModel]="form().departmentId" (ngModelChange)="setDept($event)" [disabled]="!!draft()!.move" />
            </div>
            <div class="field">
              <label class="field-label" for="bf-purpose">Visit for<span class="req" aria-hidden="true">*</span></label>
              <pq-select inputId="bf-purpose" name="purpose" [options]="purposes()" [ngModel]="form().purpose" (ngModelChange)="set({ purpose: $event })" [disabled]="!!draft()!.move" />
            </div>
            <div class="field">
              <label class="field-label" for="bf-staff">Therapist<span class="req" aria-hidden="true">*</span></label>
              <pq-select inputId="bf-staff" name="staff" [options]="staff()" [ngModel]="form().staffId" (ngModelChange)="setStaff($event)" placeholder="Choose a person" [invalid]="!!err().staffId" />
              @if (err().staffId) { <p class="field-error"><pq-icon name="critical" [size]="14" /> {{ err().staffId }}</p> }
            </div>
            <div class="field">
              <label class="field-label" for="bf-room">Room<span class="req" aria-hidden="true">*</span></label>
              <pq-select inputId="bf-room" name="room" [options]="rooms()" [ngModel]="form().roomId" (ngModelChange)="set({ roomId: $event })" [placeholder]="form().staffId ? 'Choose a room' : 'Choose a therapist first'" [disabled]="!form().staffId" [invalid]="!!err().roomId" />
              @if (err().roomId) { <p class="field-error"><pq-icon name="critical" [size]="14" /> {{ err().roomId }}</p> }
            </div>
            <div class="field">
              <label class="field-label" for="bf-date">Date<span class="req" aria-hidden="true">*</span></label>
              <pq-date-picker inputId="bf-date" name="date" [ngModel]="form().date" (ngModelChange)="set({ date: $event })" [min]="first" [max]="last" [today]="first" [required]="true" [invalid]="!!err().date" />
              @if (err().date) { <p class="field-error"><pq-icon name="critical" [size]="14" /> {{ err().date }}</p> }
            </div>
          </div>
          <fieldset class="field" data-testid="booking-times">
            <legend class="field-label">Time<span class="req" aria-hidden="true">*</span></legend>
            <div class="fd-times">
              @for (h of times(); track h.hour) {
                <button type="button" [attr.aria-pressed]="form().startHour === h.hour" [disabled]="!!h.taken" [attr.title]="h.taken" (click)="set({ startHour: h.hour })">{{ h.hour }}:00@if (h.taken) { <span>Taken</span> }</button>
              }
            </div>
            @if (err().startHour) { <p class="field-error" role="alert"><pq-icon name="critical" [size]="14" /> {{ err().startHour }}</p> }
            @else if (form().staffId && freeCount() === 0) { <p class="field-hint">No time is free on this day. Choose another date or person.</p> }
          </fieldset>
        </form>
      }
      <div drawer-footer class="dialog-actions border-t border-line">
        @if (done(); as v) {
          <fluent-button type="button" appearance="secondary" (click)="close()">Close</fluent-button>
          @if (!onBoard(v)) { <fluent-button type="button" appearance="primary" (click)="show(v)">Show on the day board</fluent-button> }
        } @else {
          <fluent-button type="button" appearance="secondary" (click)="close()">Cancel</fluent-button>
          <fluent-button type="button" appearance="primary" (click)="submit()">{{ draft()?.move ? 'Move visit' : 'Book' }}</fluent-button>
        }
      </div>
    </pq-drawer>
  `,
})
export class BookingFormComponent {
  private store = inject(FrontDeskStore);
  private f = inject(FilterService);
  private router = inject(Router);
  readonly draft = this.store.draft;
  readonly first = FIRST_BOOKING_DAY;
  readonly last = LAST_BOOKING_DAY;
  readonly departments: SelectOption<string>[] = DATA.departments.map(d => ({ value: d.id, label: d.name }));
  readonly patients: SelectOption<string | null>[] = [{ value: null, label: 'Someone new' }, ...DATA.clients.map(c => ({ value: c.id, label: c.name, hint: c.id }))];

  readonly form = signal<BookingInput>(this.from(null));
  readonly err = signal<BookingErrors>({});
  readonly done = signal<Visit | null>(null);

  readonly purposes = computed<SelectOption<string>[]>(() => {
    const keep = this.draft()?.move?.purpose;
    const list = ['Assessment', ...DATA.x.services.filter(s => s.departmentId === this.form().departmentId && s.kind !== 'Programme').map(s => s.name)];
    return [...new Set(keep ? [keep, ...list] : list)].map(x => ({ value: x, label: x }));
  });
  readonly staff = computed<SelectOption<string>[]>(() => DATA.staff.filter(s => s.departmentId === this.form().departmentId).map(s => ({ value: s.id, label: s.name, hint: this.site(s.locationId) })));
  readonly rooms = computed<SelectOption<string>[]>(() => {
    const s = DATA.staffById.get(this.form().staffId);
    return s ? roomsAt(DATA, s.locationId).map(r => ({ value: r, label: roomName(DATA, r) })) : [];
  });
  readonly times = computed(() => { const i = this.form(); return HOURS.map(hour => ({ hour, taken: hourTaken(DATA, this.store.state(), i, i.date, hour, this.draft()?.move?.id ?? null) })); });
  readonly freeCount = computed(() => this.times().filter(t => !t.taken).length);

  constructor() {
    effect(() => { const d = this.draft(); untracked(() => { if (d) { this.err.set({}); this.done.set(null); this.form.set(this.from(d)); } }); });
  }

  private from(d: BookingDraft | null): BookingInput {
    const m = d?.move, departmentId = m?.departmentId ?? d?.departmentId ?? 'PHY', staffId = m?.staffId ?? d?.staffId ?? '';
    return {
      name: m?.name ?? d?.name ?? '', clientId: m?.clientId ?? d?.clientId ?? null, leadId: m?.leadId ?? d?.leadId ?? null, departmentId, staffId,
      roomId: m?.roomId ?? d?.roomId ?? (staffId ? ownRoom(staffId) : ''), date: m?.date ?? d?.date ?? FIRST_BOOKING_DAY, startHour: m?.startHour ?? d?.startHour ?? null, purpose: m?.purpose ?? d?.purpose ?? 'Assessment',
    };
  }
  set(p: Partial<BookingInput>) {
    this.form.set({ ...this.form(), ...p });
    const h = this.form().startHour; // a chosen hour that is no longer free is dropped, not kept silently
    if (h !== null && !('startHour' in p) && this.times().find(t => t.hour === h)?.taken) this.form.set({ ...this.form(), startHour: null });
    if (Object.keys(this.err()).length) this.err.set(this.check());
  }
  setPatient(id: string | null) { this.set({ clientId: id, name: id ? DATA.clientById.get(id)!.name : '' }); }
  setDept(id: DepartmentId) { this.set({ departmentId: id, staffId: '', roomId: '', purpose: 'Assessment' }); }
  setStaff(id: string) { this.set({ staffId: id, roomId: ownRoom(id) }); }
  private check() { return checkBooking(DATA, this.store.state(), this.form(), this.draft()?.move?.id ?? null); }
  submit() {
    const e = this.check(), i = this.form();
    this.err.set(e);
    if (Object.keys(e).length) return;
    const all = this.f.scopeWith({ period: '2026-10..2026-11', location: 'all', department: 'all' });
    const lead = i.leadId ? leadRows(DATA, all, this.store.state()).find(l => l.id === i.leadId) ?? null : null;
    this.done.set(this.store.book(i, lead, this.draft()?.move ?? null));
  }
  onBoard(v: Visit) { return this.f.path() === '/appointments' && this.f.param('date') === v.date; }
  show(v: Visit) {
    this.close();
    const s = this.f.scope(), hidden = !s.locationIds.includes(v.locationId) || !s.departmentIds.includes(v.departmentId);
    this.router.navigate(['/appointments'], { queryParams: this.f.params({ date: v.date, ...(hidden ? { location: 'all', department: 'all' } : {}) }) });
  }
  close() { this.store.draft.set(null); }

  day(iso: string) { return formatDay(iso); }
  staffName(id: string) { return DATA.staffById.get(id)?.name ?? id; }
  room(id: string) { return roomName(DATA, id); }
  site(id: string) { return DATA.locationById.get(id)?.name ?? id; }
}
