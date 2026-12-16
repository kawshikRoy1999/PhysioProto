import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { DepartmentId } from '../../core/data/models';
import { BoardBy, BoardRow, dayBoard, FIRST_RECORDED_DAY, HOURS, isDate, missedAppointments, TODAY, Visit } from '../../core/selectors/front-desk';
import { FilterService } from '../../core/state/filter.service';
import { FrontDeskStore } from '../../core/state/front-desk.service';
import { formatDay } from '../../core/utils/format';
import { SHARED } from '../../shared';
import { BookingFormComponent } from './booking-form.component';

const shift = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

/** One day at every site: who is seen when, which hours are still open, and who did not come. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-appointment-board',
  imports: [RouterLink, BookingFormComponent, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header title="Appointment board" subtitle="One day at a time, by therapist or by room. Past days are the GritUp sample, which has visits from 9:00 to 14:00 only; bookings made here are saved in this browser only."
      [crumbs]="[{ label: 'Business Overview', link: ['/dashboard'], query: f.params() }, { label: 'Appointments' }]">
      <fluent-button type="button" appearance="primary" (click)="store.draft.set({ date: bookable() })"><pq-icon slot="start" name="plus" [size]="16" /> New booking</fluent-button>
    </pq-page-header>

    <div class="fd-day">
      <section class="card min-w-0 overflow-hidden" aria-labelledby="ab-h">
        <header class="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-3">
          <div class="flex items-center gap-1">
            <button type="button" class="fd-step" aria-label="Previous day" (click)="go(-1)"><pq-icon name="chevron-left" [size]="18" /></button>
            <pq-date-picker class="w-[168px]" inputId="ab-date" [value]="date()" (valueChange)="pick($event)" [today]="today" />
            <button type="button" class="fd-step" aria-label="Next day" (click)="go(1)"><pq-icon name="chevron-right" [size]="18" /></button>
            @if (date() !== today) { <button type="button" class="pq-more" (click)="pick(today)">Today</button> }
          </div>
          <div class="pq-seg sm:order-last sm:ml-auto" role="group" aria-label="Show by">
            @for (b of views; track b.id) { <fluent-button type="button" size="small" [attr.appearance]="by() === b.id ? 'primary' : 'subtle'" [attr.aria-pressed]="by() === b.id" (click)="f.setLocal({ by: b.id === 'staff' ? null : b.id })">{{ b.label }}</fluent-button> }
          </div>
          <div class="min-w-0 basis-full sm:basis-auto">
            <h2 id="ab-h" class="section-title">{{ day(date()) }}{{ date() === today ? ', today' : date().slice(0, 4) === today.slice(0, 4) ? '' : ' ' + date().slice(0, 4) }}</h2>
            <p class="text-[12.5px] text-muted" data-testid="day-summary" aria-live="polite">{{ summary() }}@if (board().noShow; as n) { <a class="font-semibold text-critical hover:underline" [routerLink]="['/appointments/missed']" [queryParams]="f.params()">{{ n }} missed.</a> }@if (board().clashes) { <span class="font-semibold text-critical"> {{ board().clashes }} {{ board().clashes === 1 ? 'hour is' : 'hours are' }} booked twice.</span> }</p>
          </div>
        </header>

        @if (board().closed) {
          <div class="border-t border-line p-5"><pq-empty icon="calendar" title="No appointments stored for this day" [message]="date() < firstDay ? 'The sample records start on 1 October 2026. In the live product, older days come from GritUp.' : 'Nobody was on the rota.'"><fluent-button type="button" appearance="secondary" class="mt-3" (click)="pick(date() < firstDay ? firstDay : today)">{{ date() < firstDay ? 'Go to 1 October 2026' : 'Go to today' }}</fluent-button></pq-empty></div>
        } @else {
          <div class="fd-scroll" tabindex="0" role="region" aria-label="Day board, 8:00 to 20:00">
          <table class="fd-grid" data-testid="day-grid">
            <caption class="sr-only">Appointments on {{ day(date()) }} by {{ by() === 'staff' ? 'therapist' : 'room' }}</caption>
            <thead><tr><th scope="col"><span class="sr-only">{{ by() === 'staff' ? 'Therapist' : 'Room' }}</span></th>@for (h of hours; track h) { <th scope="col">{{ h }}:00</th> }</tr></thead>
            @for (s of board().sites; track s.id) {
              <tbody>
                <tr class="fd-site"><th scope="colgroup" [attr.colspan]="hours.length + 1"><div>{{ s.name }}<span>{{ siteNote(s.rows) }}</span></div></th></tr>
                @for (r of s.rows; track r.id) {
                  <tr [attr.data-row]="r.id">
                    <th scope="row"><span class="block">{{ r.name }}</span>@if (by() === 'staff') { <span class="block truncate text-[11.5px] font-normal text-muted">{{ dn(r.departmentId) }}</span> }</th>
                    @for (c of r.cells; track c.hour) {
                      <td [class.is-clash]="c.clash" [class.is-closed]="!c.open && !c.visits.length" [attr.data-hour]="c.hour">
                        @for (v of c.visits; track v.id) {
                          <button type="button" class="fd-visit" [attr.data-kind]="kind(v)" [class.is-picked]="v.id === f.param('visitId')" [attr.aria-label]="label(v)" (click)="open(v)"><span>{{ v.name }}</span>@if (tag(v); as t) { <small>{{ t }}</small> }</button>
                        }
                        @if (!c.visits.length) {
                          @if (!c.open) { <span class="sr-only">Closed</span> }
                          @else if (board().past) { <span class="fd-unused">Not booked</span> }
                          @else { <button type="button" class="fd-open" [attr.aria-label]="'Book ' + r.name + ' at ' + c.hour + ':00'" (click)="book(r, c.hour)"><pq-icon name="plus" [size]="14" /></button> }
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            }
          </table>
          </div>

          <!-- Phones: the same day as a list, because the hour columns do not fit. -->
          <div class="fd-list" data-testid="day-list">
            @for (s of board().sites; track s.id) {
              <h3>{{ s.name }}<span>{{ siteNote(s.rows) }}</span></h3>
              @for (r of s.rows; track r.id) {
                <div class="fd-person">
                  <p class="text-[13.5px] font-medium text-coal">{{ r.name }} @if (by() === 'staff') { <span class="text-[12px] font-normal text-muted">{{ dn(r.departmentId) }}</span> }</p>
                  @for (c of r.cells; track c.hour) { @for (v of c.visits; track v.id) {
                    <button type="button" class="fd-visit" [class.is-clash]="c.clash" [attr.data-kind]="kind(v)" (click)="open(v)"><b class="tnum">{{ c.hour }}:00</b><span>{{ v.name }}</span>@if (c.clash) { <small>Booked twice</small> } @else if (tag(v)) { <small>{{ tag(v) }}</small> }</button>
                  } }
                  @if (!board().past && r.free) {
                    <button type="button" class="pq-more -ml-2 mt-1" [attr.aria-label]="'Book ' + r.name + ', ' + r.free + ' hours open'" (click)="book(r)">Book, {{ r.free }} {{ r.free === 1 ? 'hour' : 'hours' }} open</button>
                  }
                </div>
              }
            }
          </div>
        }
      </section>

      <section class="card min-w-0 self-start overflow-hidden" aria-labelledby="ab-m" data-testid="rebook">
        <header class="px-4 py-3"><h2 id="ab-m" class="section-title">Last missed appointments</h2><p class="text-[12.5px] text-muted">{{ missedText() }}</p></header>
        <ul class="fd-missed">
          @for (m of missed().slice(0, 6); track m.visit.id) {
            @let v = m.visit;
            <li class="flex items-center justify-between gap-3 px-4 py-2">
              <span class="min-w-0"><a class="block truncate text-[13px] font-medium text-coal hover:underline" [routerLink]="['/appointments', v.id]" [queryParams]="f.params()">{{ v.name }}</a><span class="block truncate text-[12px] text-muted">{{ day(v.date) }}, {{ dn(v.departmentId) }}</span></span>
              @if (m.next; as n) { <span class="shrink-0 text-right text-[12px] leading-4 text-muted">{{ n.came ? 'Came' : 'Booked' }}<br /><span [class.text-coal]="!n.came">{{ day(n.date) }}</span></span> }
              @else { <button type="button" class="pq-more" [attr.aria-label]="'Book ' + v.name + ' again'" (click)="again(v)">Book again</button> }
            </li>
          } @empty { <li class="px-4 py-4 text-[13px] text-muted">None for this location and department.</li> }
        </ul>
        @if (missed().length > 6) { <a class="pq-more m-1.5" [routerLink]="['/appointments/missed']" [queryParams]="f.params()">All {{ missed().length }} missed appointments <pq-icon name="arrow-right" [size]="14" /></a> }
      </section>
    </div>

    <pq-booking-form />
  `,
})
export class AppointmentBoardPage {
  readonly f = inject(FilterService);
  readonly store = inject(FrontDeskStore);
  private router = inject(Router);
  readonly hours = HOURS;
  readonly views: { id: BoardBy; label: string }[] = [{ id: 'staff', label: 'Therapist' }, { id: 'room', label: 'Room' }];
  readonly today = TODAY;
  readonly firstDay = FIRST_RECORDED_DAY;

  /** Any day can be opened: old records stay stored, and visits can be booked as far ahead as needed. */
  readonly date = computed(() => { const d = this.f.param('date') ?? ''; return isDate(d) ? d : TODAY; });
  readonly bookable = computed(() => (this.date() < TODAY ? TODAY : this.date()));
  readonly by = computed<BoardBy>(() => (this.f.param('by') === 'room' ? 'room' : 'staff'));
  readonly board = computed(() => dayBoard(DATA, this.f.scope(), this.store.state(), this.date(), this.by()));
  readonly missed = computed(() => missedAppointments(DATA, this.f.scope(), this.store.state()));
  readonly missedText = computed(() => {
    const m = this.missed(), none = m.filter(x => !x.next).length, came = m.filter(x => x.next?.came).length, booked = m.length - none - came;
    return m.length ? `${m.length} in all. ${came} came later, ${booked} ${booked === 1 ? 'has' : 'have'} a new date${none ? `, ${none} still to book` : ''}.` : '';
  });
  readonly summary = computed(() => {
    const b = this.board();
    if (b.closed) return '';
    const open = `${b.free} ${b.free === 1 ? 'hour' : 'hours'} open. `;
    if (b.date === TODAY) return `${b.booked} booked, ${b.attended} attended so far, ${open}`;
    if (!b.past) return `${b.booked} booked, ${open}`;
    return `${b.attended} attended, ${b.cancelled} cancelled, ${b.free} open hours not used. `;
  });

  siteNote(rows: BoardRow[]) { const n = rows.reduce((a, r) => a + (this.board().past ? r.booked : r.free), 0); return this.board().past ? `${n} ${n === 1 ? 'visit' : 'visits'}` : `${n} open`; }
  kind(v: Visit) { return v.status === 'No-show' ? 'missed' : v.status === 'Cancelled' ? 'cancelled' : v.status === 'Attended' ? 'attended' : v.purpose === 'Assessment' ? 'first' : 'booked'; }
  tag(v: Visit) { return v.status === 'No-show' ? 'Missed' : v.status === 'Cancelled' ? 'Cancelled' : v.status === 'Attended' && v.date === TODAY ? 'Attended' : v.purpose === 'Assessment' ? 'Assessment' : ''; }
  label(v: Visit) { return `${v.name}, ${v.startHour}:00, ${v.status === 'No-show' ? 'missed' : v.status}`; }

  /** A red appointment opens the list of missed ones with this one on top; any other opens its own screen. */
  open(v: Visit) {
    this.router.navigate(v.status === 'No-show' ? ['/appointments/missed'] : ['/appointments', v.id], { queryParams: this.f.params(v.status === 'No-show' ? { visitId: v.id } : {}) });
  }
  pick(date: string) { if (date) this.f.setLocal({ date, visitId: null }); }
  go(n: number) { this.pick(shift(this.date(), n)); }
  book(r: BoardRow, startHour?: number) {
    const staffId = this.by() === 'staff' ? r.id : r.id.replace(/^ROOM-/, 'S-');
    this.store.draft.set({ departmentId: r.departmentId, staffId, date: this.date(), startHour });
  }
  again(v: Visit) {
    this.store.draft.set({ date: TODAY, name: v.name, clientId: v.clientId, departmentId: v.departmentId, staffId: v.staffId, purpose: DATA.x.services.find(s => s.departmentId === v.departmentId && s.kind === 'Session')?.name });
  }

  day(iso: string) { return formatDay(iso); }
  dn(id: string) { return DATA.departmentById.get(id as DepartmentId)?.name ?? id; }
}
