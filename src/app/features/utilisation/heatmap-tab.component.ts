import { ChangeDetectionStrategy, Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { Appointment, DepartmentId } from '../../core/data/models';
import { DAYS, HeatCell, heatmap, heatmapCell, HOURS, quietSlots, ResourceKind } from '../../core/selectors/people';
import { FilterService } from '../../core/state/filter.service';
import { formatDate, formatNumber, formatPct } from '../../core/utils/format';
import { Column, SHARED } from '../../shared';

const KINDS: { id: ResourceKind; label: string }[] = [{ id: 'staff', label: 'Staff' }, { id: 'room', label: 'Rooms' }, { id: 'equipment', label: 'Equipment' }];

/** Staff & Resources → Week by hour. Darker = more of the open time was used. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-heatmap-tab',
  imports: [RouterLink, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card" aria-labelledby="hm-h">
      <header class="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <div><h2 id="hm-h" class="section-title">Use of time, by day and hour</h2><p class="text-[12.5px] text-muted">Attended hours as a share of open hours. The demo timetable runs from 9:00 to 14:00. Select a cell for the visits behind it.</p></div>
        <div class="pq-seg" role="group" aria-label="Resource">
          @for (k of kinds; track k.id) { <fluent-button type="button" size="small" [attr.appearance]="kind() === k.id ? 'primary' : 'subtle'" [attr.aria-pressed]="kind() === k.id" (click)="f.setLocal({ kind: k.id, cell: null })">{{ k.label }}</fluent-button> }
        </div>
      </header>
      @if (hasData()) {
        <div class="overflow-x-auto p-4 sm:p-5">
          <div class="heat min-w-[300px]" [style.grid-template-columns]="'minmax(70px, 84px) repeat(' + hours.length + ', minmax(40px, 1fr))'" role="table" aria-label="Use of time by day and hour" data-testid="heatmap">
            <div role="row" class="contents"><span role="columnheader" class="heat-head"><span class="sr-only">Day</span></span>@for (h of hours; track h) { <span role="columnheader" class="heat-head text-center">{{ h }}:00</span> }</div>
            @for (r of rows(); track r.day) {
              <div role="row" class="contents">
                <span role="rowheader" class="heat-head self-center !text-[12.5px] !text-ink">{{ r.day }}</span>
                @for (c of r.cells; track c.hour) {
                  <span role="cell" class="flex">
                    @if (c.available) { <button type="button" class="heat-cell w-full" [style.background]="shade(c.rate)" [style.color]="(c.rate ?? 0) >= 0.571 ? '#fff' : '#231f20'" (click)="f.setLocal({ cell: c.day + '-' + c.hour }, false)" [attr.aria-label]="r.day + ' ' + c.hour + ':00, ' + pct(c.rate) + ' used, ' + num(c.used) + ' of ' + num(c.available) + ' hours'">{{ pct0(c.rate) }}</button> }
                    @else { <span class="heat-cell grid w-full place-items-center bg-canvas text-[12px] !font-normal text-muted">Closed</span> }
                  </span>
                }
              </div>
            }
          </div>
          <div class="mt-4 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-muted">
            <span class="inline-flex items-center gap-2">Little used <span class="inline-flex overflow-hidden rounded">@for (x of [0.1, 0.2, 0.3, 0.5, 0.6, 0.8, 0.9]; track x) { <span class="h-3.5 w-6" [style.background]="shade(x)"></span> }</span> Fully used</span>
            @if (quiet().length) { <span>Quietest: @for (q of quiet(); track $index; let last = $last) { <button type="button" class="link" (click)="f.setLocal({ cell: q.day + '-' + q.hour }, false)">{{ days[q.day] }} {{ q.hour }}:00 ({{ pct0(q.rate) }})</button>{{ last ? '' : ', ' }} }</span> }
          </div>
        </div>
        <footer class="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-2.5 text-[12.5px] text-muted">
          <span>All cells together: {{ num(total().used) }} of {{ num(total().available) }} hours, {{ pct(total().available ? total().used / total().available : null) }}. Free time is not lost revenue: it needs demand.</span>
          <a class="pq-more" [routerLink]="['/planning']" [queryParams]="f.params({ plan: 'capacity' })">Plan fuller days <pq-icon name="arrow-right" [size]="14" /></a>
        </footer>
      } @else { <div class="p-5"><pq-empty icon="activity" title="No open hours recorded for this selection" message="Only some departments have equipment hours in the demo. This is missing data, not 0% use." /></div> }
    </section>

    <pq-drawer [open]="!!cell()" [title]="cell() ? days[cell()!.day] + ', ' + cell()!.hour + ':00 to ' + (cell()!.hour + 1) + ':00' : ''" eyebrow="Week by hour" [wide]="true" [focusField]="false"
      [subtitle]="cell() ? pct(cell()!.rate) + ' used · ' + num(cell()!.used) + ' of ' + num(cell()!.available) + ' hours · ' + f.scope().periodDef.label : null" (closed)="f.setLocal({ cell: null })">
      @if (detail(); as d) {
        <h3 class="section-title mb-2">Availability</h3>
        <pq-data-table [rows]="d.resources" [columns]="resCols" [dense]="true" [pageSize]="8" caption="Availability" />
        <h3 class="section-title mb-2 mt-5">Attended visits ({{ d.visits.length }})</h3>
        <pq-data-table [rows]="d.visits" [columns]="visitCols" [dense]="true" [pageSize]="8" [clickable]="true" [rowLabel]="visitLabel" (rowClick)="open($event.clientId)" caption="Attended visits" countNoun="visits" emptyTitle="No visits at this time" />
      }
    </pq-drawer>
  `,
})
export class HeatmapTabComponent {
  readonly f = inject(FilterService);
  private router = inject(Router);
  readonly kinds = KINDS;
  readonly hours = HOURS;
  readonly days = DAYS;
  readonly kind = computed<ResourceKind>(() => KINDS.find(k => k.id === this.f.param('kind'))?.id ?? 'staff');
  readonly cells = computed(() => heatmap(DATA, this.f.scope(), this.kind()));
  readonly rows = computed(() => DAYS.map((day, i) => ({ day, cells: this.cells().filter(c => c.day === i) })).filter(r => r.cells.some(c => c.available)));
  readonly hasData = computed(() => this.rows().length > 0);
  readonly quiet = computed(() => quietSlots(this.cells()));
  readonly total = computed(() => this.cells().reduce((a, c) => ({ used: a.used + c.used, available: a.available + c.available }), { used: 0, available: 0 }));
  readonly cell = computed<HeatCell | null>(() => { const p = this.f.param('cell')?.split('-').map(Number); return p ? this.cells().find(c => c.day === p[0] && c.hour === p[1] && c.available) ?? null : null; });
  readonly detail = computed(() => { const c = this.cell(); return c ? heatmapCell(DATA, this.f.scope(), this.kind(), c.day, c.hour) : null; });

  readonly resCols: Column<ReturnType<typeof heatmapCell>['resources'][number]>[] = [
    { key: 'name', label: 'Name', value: r => (this.kind() === 'staff' ? DATA.staffById.get(r.resourceId)?.name ?? r.resourceId : r.resourceId) },
    { key: 'place', label: 'Department and location', value: r => `${this.dn(r.departmentId)} · ${DATA.locationById.get(r.locationId)?.name}`, hideSm: true, wrap: true },
    { key: 'open', label: 'Open', align: 'right', value: r => r.available, display: r => `${r.available} h` },
    { key: 'used', label: 'Used', align: 'right', value: r => r.used, display: r => `${formatNumber(r.used)} h` },
    { key: 'rate', label: 'Share', align: 'right', value: r => r.used / r.available, display: r => formatPct(r.used / r.available) },
  ];
  readonly visitCols: Column<Appointment>[] = [
    { key: 'date', label: 'Date', value: r => r.date, display: r => formatDate(r.date) },
    { key: 'client', label: 'Patient', value: r => DATA.clientById.get(r.clientId)?.name ?? r.clientId },
    { key: 'staff', label: 'With', value: r => DATA.staffById.get(r.staffId)?.name ?? r.staffId },
    { key: 'dep', label: 'Department', value: r => this.dn(r.departmentId), hideSm: true },
  ];
  readonly visitLabel = (r: Appointment) => `Open profile of ${DATA.clientById.get(r.clientId)?.name ?? r.clientId}`;
  open(id: string) { this.router.navigate(['/patients', id], { queryParams: this.f.query() }); }

  /** Single-hue scale from near-white to dark orange, so more use always looks darker. White text starts at the fifth step. */
  shade(rate: number | null) { return ['#fdf1ea', '#fbdac8', '#f8b794', '#f39a6b', '#c24a10', '#a33c08', '#7d2c03'][Math.min(6, Math.floor((rate ?? 0) * 7 + 1e-9))]; }
  dn(id: string) { return DATA.departmentById.get(id as DepartmentId)?.name ?? id; }
  pct(n: number | null) { return formatPct(n); }
  pct0(n: number | null) { return n === null ? '—' : `${Math.round(n * 100)}%`; }
  num(n: number) { return formatNumber(Math.round(n)); }
}
