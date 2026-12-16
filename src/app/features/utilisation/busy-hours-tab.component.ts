import { ChangeDetectionStrategy, Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { Appointment, DepartmentId } from '../../core/data/models';
import { byWeekday, HourCell, hoursByDay, hoursDetail, ResourceKind } from '../../core/selectors/people';
import { FilterService } from '../../core/state/filter.service';
import { formatDate, formatNumber, formatPct } from '../../core/utils/format';
import { Column, SHARED } from '../../shared';

const KINDS: { id: ResourceKind; label: string }[] = [{ id: 'staff', label: 'Staff' }, { id: 'room', label: 'Rooms' }, { id: 'equipment', label: 'Equipment' }];

/** Staff & Resources → Busy and free hours. One bar per weekday; a day opens its hours and visits. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-busy-hours-tab',
  imports: [RouterLink, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card overflow-hidden" aria-labelledby="bh-h">
      <header class="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <div><h2 id="bh-h" class="section-title">Busy and free hours by weekday</h2><p class="text-[12.5px] text-muted">All open hours in the period, 9:00 to 14:00 in the demo timetable. Select a day to see its hours and visits.</p></div>
        <div class="pq-seg" role="group" aria-label="Resource">
          @for (k of kinds; track k.id) { <fluent-button type="button" size="small" [attr.appearance]="kind() === k.id ? 'primary' : 'subtle'" [attr.aria-pressed]="kind() === k.id" (click)="f.setLocal({ kind: k.id, day: null, hour: null })">{{ k.label }}</fluent-button> }
        </div>
      </header>
      @if (rows().length) {
        <p class="flex gap-5 px-5 pt-3.5 text-[12.5px] text-ink"><span class="inline-flex items-center gap-1.5"><span class="size-2.5 rounded-sm bg-brand"></span>Used</span><span class="inline-flex items-center gap-1.5"><span class="size-2.5 rounded-sm bg-[#dcdad9]"></span>Free</span></p>
        <ul class="px-2 py-2" data-testid="busy-hours">
          @for (r of rows(); track r.day) {
            <li><button type="button" class="grid w-full grid-cols-[84px_minmax(0,1fr)_74px] items-center gap-x-3 gap-y-0.5 rounded-md px-3 py-2 text-left hover:bg-canvas sm:grid-cols-[92px_minmax(0,1fr)_150px_16px]" [attr.data-day]="r.day" [attr.aria-label]="r.name + ': ' + num(r.used) + ' hours used, ' + num(r.free) + ' hours free'" (click)="f.setLocal({ day: r.day + '', hour: null }, false)">
              <span class="text-[13.5px] font-medium text-coal">{{ r.name }}</span>
              <span class="flex h-5 gap-0.5" [style.width.%]="r.available / longest() * 100"><span class="rounded-sm bg-brand" [style.flex-grow]="r.used"></span><span class="rounded-sm bg-[#dcdad9]" [style.flex-grow]="r.free"></span></span>
              <span class="whitespace-nowrap text-right text-[12.5px] tnum text-muted"><strong class="font-semibold text-coal">{{ num(r.free) }} h free</strong><span class="hidden sm:inline"> of {{ num(r.available) }} h</span></span>
              <span class="hidden text-muted sm:block"><pq-icon name="chevron-right" [size]="16" /></span>
            </button></li>
          }
        </ul>
        <footer class="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-2.5 text-[12.5px] text-muted">
          <span>{{ num(total().used) }} of {{ num(total().available) }} hours used, {{ pct(total().used / total().available) }}. {{ most().name }} has the most free time. Free time is not lost revenue: it needs demand.</span>
          <a class="pq-more" [routerLink]="['/planning']" [queryParams]="f.params({ plan: 'capacity' })">Plan fuller days <pq-icon name="arrow-right" [size]="14" /></a>
        </footer>
      } @else { <div class="p-5"><pq-empty icon="activity" title="No open hours recorded for this selection" message="Only some departments have equipment hours in the demo. This is missing data, not 0% use." /></div> }
    </section>

    <pq-drawer [open]="!!day()" [title]="day()?.name ?? ''" eyebrow="Busy and free hours" [wide]="true" [focusField]="false"
      [subtitle]="day() ? num(day()!.used) + ' of ' + num(day()!.available) + ' hours used · ' + f.scope().periodDef.label : null" (closed)="f.setLocal({ day: null, hour: null })">
      @if (day(); as d) {
        <h3 class="section-title mb-1.5">Hours of the day</h3>
        <ul class="divide-y divide-line rounded-md border border-line">
          @for (h of d.hours; track h.hour) {
            <li><button type="button" [class]="'grid w-full grid-cols-[100px_minmax(0,1fr)_112px] items-center gap-3 px-3 py-2 text-left text-[13px] hover:bg-canvas ' + (hour() === h.hour ? 'bg-brand-50' : '')" [attr.aria-pressed]="hour() === h.hour" [attr.data-hour]="h.hour" (click)="f.setLocal({ hour: hour() === h.hour ? null : h.hour + '' })">
              <span class="tnum text-ink">{{ h.hour }}:00 to {{ h.hour + 1 }}:00</span>
              <span class="flex h-2.5 gap-0.5"><span class="rounded-sm bg-brand" [style.flex-grow]="h.used"></span><span class="rounded-sm bg-[#dcdad9]" [style.flex-grow]="h.available - h.used"></span></span>
              <span class="text-right tnum text-coal">{{ num(h.used) }} of {{ num(h.available) }} hours</span>
            </button></li>
          }
        </ul>
        @if (detail(); as x) {
          <h3 class="section-title mb-2 mt-5">{{ kindLabel() }}{{ hourText() }}</h3>
          <pq-data-table [rows]="x.resources" [columns]="resCols" [dense]="true" [pageSize]="6" caption="Open and used hours" />
          <h3 class="section-title mb-2 mt-5">Attended visits{{ hourText() }} ({{ x.visits.length }})</h3>
          <pq-data-table [rows]="x.visits" [columns]="visitCols" [dense]="true" [pageSize]="8" [clickable]="true" [rowLabel]="visitLabel" (rowClick)="open($event.clientId)" caption="Attended visits" countNoun="visits" emptyTitle="No visits at this time" />
        }
      }
    </pq-drawer>
  `,
})
export class BusyHoursTabComponent {
  readonly f = inject(FilterService);
  private router = inject(Router);
  readonly kinds = KINDS;
  readonly kind = computed<ResourceKind>(() => KINDS.find(k => k.id === this.f.param('kind'))?.id ?? 'staff');
  readonly kindLabel = computed(() => KINDS.find(k => k.id === this.kind())!.label);
  readonly rows = computed(() => byWeekday(hoursByDay(DATA, this.f.scope(), this.kind())));
  readonly longest = computed(() => Math.max(1, ...this.rows().map(r => r.available)));
  readonly most = computed(() => [...this.rows()].sort((a, b) => b.free - a.free)[0]);
  readonly total = computed(() => this.rows().reduce((a, r) => ({ used: a.used + r.used, available: a.available + r.available }), { used: 0, available: 0 }));
  readonly day = computed(() => this.rows().find(r => String(r.day) === this.f.param('day')) ?? null);
  readonly hour = computed<HourCell['hour'] | null>(() => this.day()?.hours.find(h => String(h.hour) === this.f.param('hour'))?.hour ?? null);
  readonly hourText = computed(() => (this.hour() === null ? '' : `, ${this.hour()}:00 to ${this.hour()! + 1}:00`));
  readonly detail = computed(() => { const d = this.day(); return d ? hoursDetail(DATA, this.f.scope(), this.kind(), d.day, this.hour()) : null; });

  readonly resCols: Column<ReturnType<typeof hoursDetail>['resources'][number]>[] = [
    { key: 'name', label: 'Name', value: r => (this.kind() === 'staff' ? DATA.staffById.get(r.resourceId)?.name ?? r.resourceId : r.resourceId) },
    { key: 'place', label: 'Department and location', value: r => `${this.dn(r.departmentId)} · ${DATA.locationById.get(r.locationId)?.name}`, hideSm: true, wrap: true },
    { key: 'open', label: 'Open', align: 'right', value: r => r.available, display: r => `${r.available} h` },
    { key: 'used', label: 'Used', align: 'right', value: r => r.used, display: r => `${formatNumber(r.used)} h` },
    { key: 'free', label: 'Free', align: 'right', value: r => r.available - r.used, display: r => `${formatNumber(r.available - r.used)} h` },
  ];
  readonly visitCols: Column<Appointment>[] = [
    { key: 'date', label: 'Date', value: r => r.date, display: r => `${formatDate(r.date)}, ${r.startHour}:00` },
    { key: 'client', label: 'Patient', value: r => DATA.clientById.get(r.clientId)?.name ?? r.clientId },
    { key: 'staff', label: 'With', value: r => DATA.staffById.get(r.staffId)?.name ?? r.staffId },
    { key: 'dep', label: 'Department', value: r => this.dn(r.departmentId), hideSm: true },
  ];
  readonly visitLabel = (r: Appointment) => `Open profile of ${DATA.clientById.get(r.clientId)?.name ?? r.clientId}`;
  open(id: string) { this.router.navigate(['/patients', id], { queryParams: this.f.query() }); }
  dn(id: string) { return DATA.departmentById.get(id as DepartmentId)?.name ?? id; }
  pct(n: number | null) { return formatPct(n); }
  num(n: number) { return formatNumber(Math.round(n)); }
}
