import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { DepartmentId } from '../../core/data/models';
import { findVisit, leadRows, plannedVisits, roomName, TODAY, Visit, visitOptions, visitsOfPatient } from '../../core/selectors/front-desk';
import { FilterService } from '../../core/state/filter.service';
import { FrontDeskStore } from '../../core/state/front-desk.service';
import { UiService } from '../../core/state/ui.service';
import { formatDay } from '../../core/utils/format';
import { SHARED } from '../../shared';
import { BookingFormComponent } from './booking-form.component';

/** One appointment. The question it answers first: did the patient come? */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-appointment',
  imports: [RouterLink, BookingFormComponent, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visit(); as v) {
      <pq-page-header [title]="v.name" [crumbs]="crumbs()" [backTo]="back()" />

      <section class="card fd-record" aria-labelledby="ap-h">
        <div class="min-w-0">
          <div class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-5 py-4" data-testid="appointment-state" aria-live="polite">
            <div class="min-w-0 max-w-[52ch]">
              <h2 id="ap-h" [class]="'text-[16px] font-semibold ' + (v.status === 'No-show' ? 'text-critical' : v.status === 'Attended' ? 'text-[#17663a]' : 'text-coal')">{{ headline() }}</h2>
              <p class="text-[13px] text-muted">{{ explain() }}</p>
            </div>
            <div class="flex flex-wrap gap-2">
              @if (can().miss) { <fluent-button type="button" appearance="secondary" (click)="store.mark(v, 'No-show')">Did not come</fluent-button> }
              @if (can().attend) { <fluent-button type="button" appearance="primary" (click)="store.mark(v, 'Attended')">Mark as attended</fluent-button> }
              @if (can().undo) { <fluent-button type="button" appearance="secondary" (click)="store.mark(v, null)">Undo</fluent-button> }
            </div>
          </div>
          <dl class="fd-facts">
            <div><dt>When</dt><dd>{{ day(v.date) }} {{ v.date.slice(0, 4) }}, {{ v.startHour }}:00 to {{ v.startHour + 1 }}:00</dd></div>
            <div><dt>Therapist</dt><dd>{{ staff(v.staffId) }}</dd></div>
            <div><dt>Visit for</dt><dd>{{ dn(v.departmentId) }}{{ v.purpose === 'Visit' ? '' : ', ' + v.purpose.toLowerCase() }}</dd></div>
            <div><dt>Where</dt><dd>{{ room(v.roomId) }}, {{ ln(v.locationId) }}</dd></div>
            @if (v.clientId) { <div><dt>Patient</dt><dd>{{ v.clientId }}&ngsp;<a class="link ml-2" [routerLink]="['/patients', v.clientId]" [queryParams]="f.params()">Open profile</a></dd></div> }
            @if (v.leadId) { <div><dt>Enquiry</dt><dd>{{ v.leadId }}&ngsp;<a class="link ml-2" [routerLink]="['/leads']" [queryParams]="f.params({ leadId: v.leadId, location: 'all', department: 'all', period: '2026-10..2026-11' })">Open on the lead board</a></dd></div> }
            @if (clash(); as c) { <div><dt class="!text-critical">Booked twice</dt><dd>{{ c }} is booked for the same hour. Move one of the two.</dd></div> }
          </dl>
          @if (can().change) {
            <p class="flex flex-wrap gap-x-5 gap-y-1 px-5 py-3.5 text-[13px]">
              <button type="button" class="link" (click)="store.draft.set({ move: v })">Move to another time</button>
              <button type="button" class="link !text-critical" (click)="cancel(v)">Cancel this appointment</button>
            </p>
          }
          @if (can().again) { <p class="px-5 py-3.5 text-[13px]"><button type="button" class="link" (click)="again(v)">Book a new date</button></p> }
        </div>

        @if (others().length) {
          <div class="fd-others">
            <h3 class="section-title px-5 pb-2 pt-4">Visits before and after</h3>
            <table class="w-full text-[13px]">
              <caption class="sr-only">Other visits of this patient in {{ dn(v.departmentId) }}</caption>
              @for (o of others(); track o.id) {
                <tr><td class="py-1.5 pl-5"><a class="tnum text-coal hover:underline" [routerLink]="['/appointments', o.id]" [queryParams]="f.params({ from: f.param('from') })">{{ day(o.date) }}, {{ o.startHour }}:00</a></td>
                  <td [class]="'py-1.5 pr-5 text-right ' + (o.status === 'No-show' ? 'font-semibold text-critical' : 'text-muted')">{{ word(o) }}</td></tr>
              }
            </table>
          </div>
        }
      </section>
      <pq-booking-form />
    } @else {
      <pq-page-header title="Appointment not found" [crumbs]="crumbs()" [backTo]="back()" />
      <pq-empty icon="calendar" title="This appointment is not stored" message="It may have been booked in another browser, or removed when the demo was reset."><a class="btn-primary mt-3" [routerLink]="['/appointments']" [queryParams]="f.params()">Open the day board</a></pq-empty>
    }
  `,
})
export class AppointmentPage {
  readonly id = input.required<string>();
  readonly f = inject(FilterService);
  readonly store = inject(FrontDeskStore);
  private ui = inject(UiService);

  readonly visit = computed(() => findVisit(DATA, this.store.state(), this.id()));
  readonly can = computed(() => visitOptions(this.visit()!));

  private readonly fromMissed = computed(() => this.f.param('from') === 'missed');
  readonly back = computed(() => (this.fromMissed() ? { link: ['/appointments/missed'], query: this.f.params({ start: this.f.param('start'), end: this.f.param('end'), view: this.f.param('view') }) } : { link: ['/appointments'], query: this.f.params({ date: this.visit()?.date }) }));
  readonly crumbs = computed(() => [
    { label: this.fromMissed() ? 'Missed appointments' : 'Day board', link: this.back().link, query: this.back().query }, { label: this.visit()?.name ?? 'Not found' },
  ]);

  readonly headline = computed(() => {
    const v = this.visit()!;
    if (v.status === 'Attended') return 'Attended';
    if (v.status === 'No-show') return 'Missed';
    if (v.status === 'Cancelled') return 'Cancelled';
    return v.date === TODAY ? `Today at ${v.startHour}:00` : `Booked for ${formatDay(v.date)}`;
  });
  readonly explain = computed(() => {
    const v = this.visit()!, source = v.id.startsWith('APP-');
    if (v.status === 'Attended') return v.changedHere ? 'Marked in this browser. GritUp and the reports are not changed.' : 'The appointment is fulfilled.';
    if (v.status === 'No-show') return source ? 'GritUp has this as a no-show. If the patient did come, mark it as attended.' : 'Marked in this browser. If the patient comes after all, mark it as attended.';
    if (v.status === 'Cancelled') return 'The hour was given back.';
    return v.date === TODAY ? 'Mark it as attended when the patient arrives.' : 'It can be marked as attended on the day.';
  });
  readonly clash = computed(() => {
    const v = this.visit()!;
    return v.status !== 'Booked' ? null : plannedVisits(DATA, this.store.state()).find(x => x.id !== v.id && x.status === 'Booked' && x.date === v.date && x.startHour === v.startHour && (x.staffId === v.staffId || x.roomId === v.roomId))?.name ?? null;
  });
  /** Three before and three after, so the list stays short. */
  readonly others = computed(() => {
    const v = this.visit();
    if (!v?.clientId) return [];
    const all = visitsOfPatient(DATA, this.store.state(), v.clientId, v.departmentId), i = all.findIndex(x => x.id === v.id);
    return [...all.slice(Math.max(0, i - 3), i), ...all.slice(i + 1, i + 4)];
  });

  again(v: Visit) { this.store.draft.set({ date: TODAY, name: v.name, clientId: v.clientId, departmentId: v.departmentId, staffId: v.staffId, purpose: DATA.x.services.find(s => s.departmentId === v.departmentId && s.kind === 'Session')?.name }); }
  async cancel(v: Visit) {
    const ok = await this.ui.ask({ title: 'Cancel this appointment?', message: `${v.name}, ${formatDay(v.date)} at ${v.startHour}:00. The hour opens again${v.leadId ? ' and the enquiry goes back to Contacted' : ''}. Nobody is notified.`, confirmLabel: 'Cancel appointment', danger: true });
    if (!ok) return;
    const all = this.f.scopeWith({ period: '2026-10..2026-11', location: 'all', department: 'all' });
    this.store.cancelVisit(v, v.leadId ? leadRows(DATA, all, this.store.state()).find(l => l.id === v.leadId) ?? null : null);
  }

  word(v: Visit) { return v.status === 'No-show' ? 'Missed' : v.status; }
  day(iso: string) { return formatDay(iso); }
  dn(id: string) { return DATA.departmentById.get(id as DepartmentId)?.name ?? id; }
  ln(id: string) { return DATA.locationById.get(id)?.name ?? id; }
  staff(id: string) { return DATA.staffById.get(id)?.name ?? id; }
  room(id: string) { return roomName(DATA, id); }
}
