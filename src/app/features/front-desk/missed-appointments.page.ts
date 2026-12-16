import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { Router } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { DepartmentId } from '../../core/data/models';
import { isDate, missedAppointments, NoShow, TODAY } from '../../core/selectors/front-desk';
import { FilterService } from '../../core/state/filter.service';
import { FrontDeskStore } from '../../core/state/front-desk.service';
import { formatDate, formatDay } from '../../core/utils/format';
import { Column, SHARED } from '../../shared';

type View = 'all' | 'none' | 'booked' | 'came';
const daysAgo = (n: number) => new Date(Date.parse(TODAY + 'T00:00:00Z') - n * 864e5).toISOString().slice(0, 10);
const viewOf = (m: NoShow): View => (!m.next ? 'none' : m.next.came ? 'came' : 'booked');

/** Every appointment the patient did not come to, and what happened next. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-missed-appointments',
  imports: [...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header title="Missed appointments" subtitle="Every appointment the patient did not come to, on all dates. Cancelled appointments are not listed."
      [crumbs]="[{ label: 'Appointments', link: ['/appointments'], query: f.params() }, { label: 'Missed appointments' }]" [backTo]="{ link: ['/appointments'], query: f.params() }" />

    <section class="card" aria-labelledby="ma-h">
      <header class="px-5 pb-3 pt-4">
        <h2 id="ma-h" class="section-title" aria-live="polite">{{ ranged().length }} missed{{ rangeText() }}</h2>
        <div class="mt-3 flex flex-wrap items-end gap-x-3 gap-y-3" data-testid="date-range">
          <div class="w-[calc(50%-6px)] sm:w-[164px]"><label class="field-label" for="ma-from">From</label>
            <pq-date-picker inputId="ma-from" placeholder="First record" [value]="start() ?? ''" (valueChange)="range($event || null, end())" [max]="end() ?? today" [today]="today" /></div>
          <div class="w-[calc(50%-6px)] sm:w-[164px]"><label class="field-label" for="ma-to">To</label>
            <pq-date-picker inputId="ma-to" placeholder="Today" [value]="end() ?? ''" (valueChange)="range(start(), $event || null)" [min]="start()" [max]="today" [today]="today" /></div>
          <p class="fd-quick" role="group" aria-label="Quick date ranges">
            @for (q of quick; track q.label) { <button type="button" [attr.aria-pressed]="start() === q.start && !end()" (click)="range(q.start, null)">{{ q.label }}</button> }
          </p>
          <div class="pq-seg max-w-full overflow-x-auto xl:ml-auto" role="group" aria-label="What happened next">
            @for (v of views(); track v.id) { <fluent-button type="button" size="small" [attr.appearance]="view() === v.id ? 'primary' : 'subtle'" [attr.aria-pressed]="view() === v.id" (click)="f.setLocal({ view: v.id === 'all' ? null : v.id })">{{ v.label }} {{ v.n }}</fluent-button> }
          </div>
        </div>
      </header>
      @if (picked(); as m) {
        <p class="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-5 py-2.5 text-[13px] text-ink" data-testid="picked">
          <span>You opened <strong class="font-semibold text-coal">{{ m.visit.name }}</strong>, missed on {{ day(m.visit.date) }} at {{ m.visit.startHour }}:00.</span>
          <button type="button" class="link" (click)="open(m.visit.id)">Open this appointment</button>
        </p>
      }
      <div class="fd-missed-table border-t border-line p-4 sm:p-5">
        <pq-data-table [rows]="rows()" [columns]="cols" [rowKey]="key" [clickable]="true" [searchable]="true" [dense]="true" [pageSize]="12" [searchText]="searchText" searchPlaceholder="Search patient or therapist…"
          [rowLabel]="rowLabel" (rowClick)="open($event.visit.id)" [highlight]="isPicked" caption="Missed appointments" countNoun="appointments" exportName="missed-appointments"
          emptyTitle="No missed appointments here" emptyText="Choose other dates or another view, or widen the location and department.">
          <ng-template pqCell="next" let-r><span [class.text-critical]="!r.next" [class.font-medium]="!r.next">{{ nextText(r) }}</span></ng-template>
        </pq-data-table>
      </div>
    </section>
  `,
})
export class MissedAppointmentsPage {
  readonly f = inject(FilterService);
  private store = inject(FrontDeskStore);
  private router = inject(Router);

  readonly all = computed(() => missedAppointments(DATA, this.f.scope(), this.store.state()));
  readonly today = TODAY;
  readonly quick: { label: string; start: string | null }[] = [{ label: 'Last 7 days', start: daysAgo(7) }, { label: 'Last 30 days', start: daysAgo(30) }, { label: 'All dates', start: null }];
  /** Both ends are included. An empty end is open: from the first record, up to today. */
  readonly start = computed(() => { const d = this.f.param('start'); return d && isDate(d) ? d : null; });
  readonly end = computed(() => { const d = this.f.param('end'); return d && isDate(d) && (!this.start() || d >= this.start()!) ? d : null; });
  readonly ranged = computed(() => { const a = this.start(), b = this.end(); return this.all().filter(m => (!a || m.visit.date >= a) && (!b || m.visit.date <= b)); });
  readonly rangeText = computed(() => {
    const a = this.start(), b = this.end();
    return a && b ? (a === b ? ` on ${formatDate(a)}` : ` from ${formatDate(a)} to ${formatDate(b)}`) : a ? ` since ${formatDate(a)}` : b ? ` up to ${formatDate(b)}` : ', all dates';
  });
  range(start: string | null, end: string | null) { this.f.setLocal({ start, end }); }
  readonly view = computed<View>(() => { const v = this.f.param('view'); return v === 'none' || v === 'booked' || v === 'came' ? v : 'all'; });
  readonly views = computed(() => ([['all', 'All'], ['none', 'No new date'], ['booked', 'New date booked'], ['came', 'Came later']] as [View, string][])
    .map(([id, label]) => ({ id, label, n: id === 'all' ? this.ranged().length : this.ranged().filter(m => viewOf(m) === id).length })));
  readonly rows = computed(() => (this.view() === 'all' ? this.ranged() : this.ranged().filter(m => viewOf(m) === this.view())));
  /** The red appointment that was clicked on the day board. */
  readonly picked = computed(() => this.all().find(m => m.visit.id === this.f.param('visitId')) ?? null);

  readonly cols: Column<NoShow>[] = [
    { key: 'date', label: 'Missed', value: r => `${r.visit.date} ${String(r.visit.startHour).padStart(2, '0')}`, display: r => `${this.day(r.visit.date)}, ${r.visit.startHour}:00`, csv: r => r.visit.date, wrap: true },
    { key: 'name', label: 'Patient', value: r => r.visit.name, wrap: true },
    { key: 'staff', label: 'Therapist', value: r => this.staff(r.visit.staffId), hideSm: true },
    { key: 'place', label: 'Department and site', value: r => `${this.dn(r.visit.departmentId)}, ${DATA.locationById.get(r.visit.locationId)?.name}`, hideSm: true, wrap: true },
    { key: 'next', label: 'Next visit', value: r => r.next?.date ?? '', csv: r => this.nextText(r), wrap: true },
  ];
  readonly key = (r: NoShow) => r.visit.id;
  readonly searchText = (r: NoShow) => `${r.visit.name} ${r.visit.clientId} ${this.staff(r.visit.staffId)}`;
  readonly rowLabel = (r: NoShow) => `Open ${r.visit.name}, ${this.day(r.visit.date)}`;
  readonly isPicked = (r: NoShow) => r.visit.id === this.picked()?.visit.id;

  nextText(m: NoShow) { return !m.next ? 'No new date yet' : `${m.next.came ? 'Came on' : 'Booked for'} ${this.day(m.next.date)}`; }
  open(id: string) { this.router.navigate(['/appointments', id], { queryParams: this.f.params({ from: 'missed', start: this.start(), end: this.end(), view: this.view() === 'all' ? null : this.view() }) }); }
  day(iso: string) { return formatDay(iso); }
  dn(id: string) { return DATA.departmentById.get(id as DepartmentId)?.name ?? id; }
  staff(id: string) { return DATA.staffById.get(id)?.name ?? id; }
}
