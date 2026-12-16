import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { DepartmentId } from '../../core/data/models';
import { BoardBy, BoardRow, dayBoard, FIRST_BOOKING_DAY, FIRST_RECORDED_DAY, HOURS, LAST_BOOKING_DAY, leadRows, roomName, recentNoShows, Visit } from '../../core/selectors/front-desk';
import { FilterService } from '../../core/state/filter.service';
import { FrontDeskStore } from '../../core/state/front-desk.service';
import { UiService } from '../../core/state/ui.service';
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
    <pq-page-header title="Appointment board" subtitle="One day at a time, by therapist or by room. Past days are the GritUp sample; bookings made here are saved in this browser only."
      [crumbs]="[{ label: 'Business Overview', link: ['/dashboard'], query: f.params() }, { label: 'Appointments' }]">
      <fluent-button type="button" appearance="primary" (click)="store.draft.set({ date: bookable() })"><pq-icon slot="start" name="plus" [size]="16" /> New booking</fluent-button>
    </pq-page-header>

    <div class="fd-day">
      <section class="card min-w-0 overflow-hidden" aria-labelledby="ab-h">
        <header class="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-3">
          <div class="flex items-center gap-1">
            <button type="button" class="fd-step" aria-label="Previous day" [disabled]="date() <= firstDay" (click)="go(-1)"><pq-icon name="chevron-left" [size]="18" /></button>
            <pq-date-picker class="w-[168px]" inputId="ab-date" [value]="date()" (valueChange)="pick($event)" [min]="firstDay" [max]="lastDay" [today]="tomorrow" />
            <button type="button" class="fd-step" aria-label="Next day" [disabled]="date() >= lastDay" (click)="go(1)"><pq-icon name="chevron-right" [size]="18" /></button>
          </div>
          <div class="pq-seg sm:order-last sm:ml-auto" role="group" aria-label="Show by">
            @for (b of views; track b.id) { <fluent-button type="button" size="small" [attr.appearance]="by() === b.id ? 'primary' : 'subtle'" [attr.aria-pressed]="by() === b.id" (click)="f.setLocal({ by: b.id === 'staff' ? null : b.id })">{{ b.label }}</fluent-button> }
          </div>
          <div class="min-w-0 basis-full sm:basis-auto">
            <h2 id="ab-h" class="section-title">{{ day(date()) }}{{ date() === tomorrow ? ', tomorrow' : '' }}</h2>
            <p class="text-[12.5px] text-muted" data-testid="day-summary" aria-live="polite">{{ summary() }}@if (board().clashes) { <span class="font-semibold text-critical"> {{ board().clashes }} {{ board().clashes === 1 ? 'hour is' : 'hours are' }} booked twice.</span> }</p>
          </div>
        </header>

        @if (board().closed) {
          <div class="border-t border-line p-5"><pq-empty icon="calendar" [title]="'No clinic hours on ' + day(date())" message="The demo records stop on 29 November and bookings start on 1 December."><fluent-button type="button" appearance="secondary" class="mt-3" (click)="pick(tomorrow)">Go to 1 December</fluent-button></pq-empty></div>
        } @else {
          <table class="fd-grid" data-testid="day-grid">
            <caption class="sr-only">Appointments on {{ day(date()) }} by {{ by() === 'staff' ? 'therapist' : 'room' }}</caption>
            <thead><tr><th scope="col"><span class="sr-only">{{ by() === 'staff' ? 'Therapist' : 'Room' }}</span></th>@for (h of hours; track h) { <th scope="col">{{ h }}:00</th> }</tr></thead>
            @for (s of board().sites; track s.id) {
              <tbody>
                <tr class="fd-site"><th scope="colgroup" [attr.colspan]="hours.length + 1">{{ s.name }}<span>{{ siteNote(s.rows) }}</span></th></tr>
                @for (r of s.rows; track r.id) {
                  <tr [attr.data-row]="r.id">
                    <th scope="row"><span class="block">{{ r.name }}</span>@if (by() === 'staff') { <span class="block truncate text-[11.5px] font-normal text-muted">{{ dn(r.departmentId) }}</span> }</th>
                    @for (c of r.cells; track c.hour) {
                      <td [class.is-clash]="c.clash" [class.is-closed]="!c.open && !c.visits.length" [attr.data-hour]="c.hour">
                        @for (v of c.visits; track v.id) {
                          <button type="button" class="fd-visit" [attr.data-kind]="kind(v)" [class.is-picked]="v.id === f.param('visitId')" [attr.aria-label]="label(v)" (click)="f.setLocal({ visitId: v.id }, false)"><span>{{ v.name }}</span>@if (tag(v); as t) { <small>{{ t }}</small> }</button>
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

          <!-- Phones: the same day as a list, because five hour columns do not fit. -->
          <div class="fd-list" data-testid="day-list">
            @for (s of board().sites; track s.id) {
              <h3>{{ s.name }}<span>{{ siteNote(s.rows) }}</span></h3>
              @for (r of s.rows; track r.id) {
                <div class="fd-person">
                  <p class="text-[13.5px] font-medium text-coal">{{ r.name }} @if (by() === 'staff') { <span class="text-[12px] font-normal text-muted">{{ dn(r.departmentId) }}</span> }</p>
                  @for (c of r.cells; track c.hour) { @for (v of c.visits; track v.id) {
                    <button type="button" class="fd-visit" [class.is-clash]="c.clash" [attr.data-kind]="kind(v)" (click)="f.setLocal({ visitId: v.id }, false)"><b class="tnum">{{ c.hour }}:00</b><span>{{ v.name }}</span>@if (c.clash) { <small>Booked twice</small> } @else if (tag(v)) { <small>{{ tag(v) }}</small> }</button>
                  } }
                  @if (!board().past && r.free) {
                    <p class="fd-free"><span>Open</span>@for (c of r.cells; track c.hour) { @if (c.open && !c.visits.length) { <button type="button" [attr.aria-label]="'Book ' + r.name + ' at ' + c.hour + ':00'" (click)="book(r, c.hour)">{{ c.hour }}:00</button> } }</p>
                  }
                </div>
              }
            }
          </div>
        }
      </section>

      <section class="card min-w-0 self-start overflow-hidden" aria-labelledby="ab-m" data-testid="rebook">
        <header class="px-4 py-3"><h2 id="ab-m" class="section-title">No-shows since 23 Nov</h2><p class="text-[12.5px] text-muted">{{ missedText() }}</p></header>
        <ul class="divide-y divide-line border-t border-line">
          @for (m of missed(); track m.visit.id) {
            @let v = m.visit;
            <li class="flex items-center justify-between gap-3 px-4 py-2">
              <span class="min-w-0"><a class="block truncate text-[13px] font-medium text-coal hover:underline" [routerLink]="['/patients', v.clientId]" [queryParams]="f.params()">{{ v.name }}</a><span class="block truncate text-[12px] text-muted">{{ day(v.date) }}, {{ dn(v.departmentId) }}</span></span>
              @if (m.next; as n) { <span class="shrink-0 text-right text-[12px] leading-4 text-muted">{{ n.came ? 'Came' : 'Booked' }}<br /><span [class.text-coal]="!n.came">{{ day(n.date) }}</span></span> }
              @else { <button type="button" class="pq-more" [attr.aria-label]="'Book ' + v.name + ' again'" (click)="again(v)">Book again</button> }
            </li>
          } @empty { <li class="px-4 py-4 text-[13px] text-muted">No no-shows for this location and department.</li> }
        </ul>
      </section>
    </div>

    <pq-drawer [open]="!!selected()" [title]="selected()?.name ?? ''" [subtitle]="selected() ? day(selected()!.date) + ', ' + selected()!.startHour + ':00 to ' + (selected()!.startHour + 1) + ':00' : null" [focusField]="false" (closed)="close()">
      @if (selected(); as v) {
        <dl class="grid grid-cols-[110px_1fr] gap-x-4 gap-y-2.5 text-[13px]">
          <dt class="text-muted">Status</dt><dd><pq-status [plain]="true" [status]="v.status" /></dd>
          <dt class="text-muted">Visit for</dt><dd>{{ v.purpose }}, {{ dn(v.departmentId) }}</dd>
          <dt class="text-muted">Therapist</dt><dd>{{ staff(v.staffId) }}</dd>
          <dt class="text-muted">Room</dt><dd>{{ room(v.roomId) }}, {{ ln(v.locationId) }}</dd>
          @if (v.clientId) { <dt class="text-muted">Patient</dt><dd><a class="link" [routerLink]="['/patients', v.clientId]" [queryParams]="f.params()">Open profile</a>&ngsp;<span class="text-muted">{{ v.clientId }}</span></dd> }
          @if (v.leadId) { <dt class="text-muted">Enquiry</dt><dd><a class="link" [routerLink]="['/leads']" [queryParams]="f.params({ leadId: v.leadId, location: 'all', department: 'all', period: '2026-10..2026-11' })">{{ v.leadId }} on the lead board</a></dd> }
        </dl>
        @if (clashWith(v); as c) {
          <p class="mt-5 border-l-[3px] border-critical pl-3 text-[13px] text-ink"><strong class="text-critical">Booked twice.</strong> {{ c }} is booked for the same hour. Move one of the two.</p>
        }
        @if (v.changedHere) { <p class="field-hint mt-5">Booked or changed in this browser. GritUp does not have it.</p> }
      }
      @if (selected(); as v) {
        <div drawer-footer class="dialog-actions border-t border-line">
          @if (v.status === 'Booked') {
            <button type="button" class="pq-more mr-auto !text-critical" (click)="cancel(v)">Cancel this visit</button>
            <fluent-button type="button" appearance="secondary" (click)="close()">Close</fluent-button>
            <fluent-button type="button" appearance="primary" (click)="moveVisit(v)">Move visit</fluent-button>
          } @else {
            <fluent-button type="button" appearance="secondary" (click)="close()">Close</fluent-button>
            @if (v.status === 'No-show') { <fluent-button type="button" appearance="primary" (click)="again(v)">Book again</fluent-button> }
          }
        </div>
      }
    </pq-drawer>

    <pq-booking-form />
  `,
})
export class AppointmentBoardPage {
  readonly f = inject(FilterService);
  readonly store = inject(FrontDeskStore);
  private ui = inject(UiService);
  readonly hours = HOURS;
  readonly views: { id: BoardBy; label: string }[] = [{ id: 'staff', label: 'Therapist' }, { id: 'room', label: 'Room' }];
  readonly tomorrow = FIRST_BOOKING_DAY;
  readonly firstDay = FIRST_RECORDED_DAY;
  readonly lastDay = LAST_BOOKING_DAY;

  readonly date = computed(() => {
    const d = this.f.param('date') ?? '';
    return /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= FIRST_RECORDED_DAY && d <= LAST_BOOKING_DAY && !Number.isNaN(Date.parse(d)) ? d : FIRST_BOOKING_DAY;
  });
  readonly bookable = computed(() => (this.date() < FIRST_BOOKING_DAY ? FIRST_BOOKING_DAY : this.date()));
  readonly by = computed<BoardBy>(() => (this.f.param('by') === 'room' ? 'room' : 'staff'));
  readonly board = computed(() => dayBoard(DATA, this.f.scope(), this.store.state(), this.date(), this.by()));
  readonly missed = computed(() => recentNoShows(DATA, this.f.scope(), this.store.state()));
  readonly missedText = computed(() => {
    const m = this.missed(), none = m.filter(x => !x.next).length, came = m.filter(x => x.next?.came).length, booked = m.length - none - came;
    return m.length ? `${m.length} in all. ${came} came later, ${booked} ${booked === 1 ? 'has' : 'have'} a new date${none ? `, ${none} still to book` : ''}.` : '';
  });
  private readonly shown = computed(() => this.board().sites.flatMap(s => s.rows.flatMap(r => r.cells.flatMap(c => c.visits))));
  readonly selected = computed(() => this.shown().find(v => v.id === this.f.param('visitId')) ?? null);
  readonly summary = computed(() => {
    const b = this.board();
    if (b.closed) return '';
    if (!b.past) return `${b.booked} booked, ${b.free} ${b.free === 1 ? 'hour' : 'hours'} open.`;
    return `${b.attended} attended, ${b.noShow} ${b.noShow === 1 ? 'no-show' : 'no-shows'}, ${b.cancelled} cancelled. ${b.free} open hours were not used.`;
  });

  siteNote(rows: BoardRow[]) { const n = rows.reduce((a, r) => a + (this.board().past ? r.booked : r.free), 0); return this.board().past ? `${n} ${n === 1 ? 'visit' : 'visits'}` : `${n} open`; }
  kind(v: Visit) { return v.status === 'No-show' ? 'missed' : v.status === 'Cancelled' ? 'cancelled' : v.purpose === 'Assessment' ? 'first' : 'visit'; }
  tag(v: Visit) { return v.status === 'No-show' ? 'No-show' : v.status === 'Cancelled' ? 'Cancelled' : v.purpose === 'Assessment' ? 'Assessment' : ''; }
  label(v: Visit) { return `${v.name}, ${v.startHour}:00, ${v.status}`; }
  clashWith(v: Visit) { return v.status !== 'Booked' ? null : this.shown().find(x => x.id !== v.id && x.startHour === v.startHour && (x.staffId === v.staffId || x.roomId === v.roomId))?.name ?? null; }

  pick(date: string) { if (date) this.f.setLocal({ date, visitId: null }); }
  go(n: number) { this.pick(shift(this.date(), n)); }
  close() { this.f.setLocal({ visitId: null }); }
  book(r: BoardRow, startHour: number) {
    const staffId = this.by() === 'staff' ? r.id : r.id.replace(/^ROOM-/, 'S-');
    this.store.draft.set({ departmentId: r.departmentId, staffId, date: this.date(), startHour });
  }
  again(v: Visit) {
    if (this.selected()) this.close();
    this.store.draft.set({ date: FIRST_BOOKING_DAY, name: v.name, clientId: v.clientId, departmentId: v.departmentId, staffId: v.staffId, purpose: DATA.x.services.find(s => s.departmentId === v.departmentId && s.kind === 'Session')?.name });
  }
  moveVisit(v: Visit) { this.close(); this.store.draft.set({ move: v }); }
  async cancel(v: Visit) {
    const ok = await this.ui.ask({ title: 'Cancel this visit?', message: `${v.name}, ${formatDay(v.date)} at ${v.startHour}:00. The hour opens again${v.leadId ? ' and the enquiry goes back to Contacted' : ''}. Nobody is notified.`, confirmLabel: 'Cancel visit', danger: true });
    if (!ok) return;
    const all = this.f.scopeWith({ period: '2026-10..2026-11', location: 'all', department: 'all' });
    this.store.cancelVisit(v, v.leadId ? leadRows(DATA, all, this.store.state()).find(l => l.id === v.leadId) ?? null : null);
    this.close();
  }

  day(iso: string) { return formatDay(iso); }
  dn(id: string) { return DATA.departmentById.get(id as DepartmentId)?.name ?? id; }
  ln(id: string) { return DATA.locationById.get(id)?.name ?? id; }
  staff(id: string) { return DATA.staffById.get(id)?.name ?? id; }
  room(id: string) { return roomName(DATA, id); }
}
