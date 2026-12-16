import { ChangeDetectionStrategy, Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import * as A from '../../core/selectors/analytics';
import { FilterService } from '../../core/state/filter.service';
import { formatINR, formatLakh, formatNumber, formatPct } from '../../core/utils/format';
import { scopeLabel } from '../../core/utils/scope-label';
import { ChartSelection, ChartSeries, DEPT_SHORT, HOW, PALETTE, SHARED, groupColor, toneFor } from '../../shared';

type SortKey = 'achievement' | 'revenue' | 'utilisation';

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-department-overview',
  imports: [RouterLink, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header title="Department Overview" [subtitle]="'Compare how each department is doing · ' + scopeText()"
      [crumbs]="[{ label: 'Business Overview', link: ['/dashboard'], query: q() }, { label: 'Departments' }]">
      <div class="flex items-center gap-2">
        <span class="text-[12.5px] text-muted">Sort by</span>
        <div class="pq-seg" role="group" aria-label="Sort departments">
          <fluent-button type="button" size="small" [attr.appearance]="(sort() === 'achievement') ? 'primary' : 'subtle'" [attr.aria-pressed]="sort() === 'achievement'" (click)="setSort('achievement')">Target achievement</fluent-button>
          <fluent-button type="button" size="small" [attr.appearance]="(sort() === 'revenue') ? 'primary' : 'subtle'" [attr.aria-pressed]="sort() === 'revenue'" (click)="setSort('revenue')">Revenue</fluent-button>
          <fluent-button type="button" size="small" [attr.appearance]="(sort() === 'utilisation') ? 'primary' : 'subtle'" [attr.aria-pressed]="sort() === 'utilisation'" (click)="setSort('utilisation')">Utilisation</fluent-button>
        </div>
      </div>
    </pq-page-header>

    <!-- Ranked comparison -->
    <div class="card overflow-hidden">
      <div class="relative overflow-x-auto">
        <table class="tbl min-w-[960px]">
          <caption class="sr-only">Department comparison ranked by {{ sortLabel() }}</caption>
          <thead>
            <tr>
              <th scope="col" class="w-10">#</th>
              <th scope="col">Department</th>
              <th scope="col" class="text-right"><a class="hover:text-brand" [routerLink]="['/reports', 'revenue']" [queryParams]="q()">Billed revenue ↗</a></th>
              <th scope="col" class="text-right">Target</th>
              <th scope="col" class="min-w-[170px]">Achievement</th>
              <th scope="col" class="text-right"><a class="hover:text-brand" [routerLink]="['/reports', 'profitability']" [queryParams]="q()">Op. margin ↗</a></th>
              <th scope="col" class="text-right"><a class="hover:text-brand" [routerLink]="['/journey']" [queryParams]="q({ tab: 'active' })">Active patients ↗</a></th>
              <th scope="col" class="text-right"><a class="hover:text-brand" [routerLink]="['/utilisation']" [queryParams]="q()">Staff util. ↗</a></th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            @for (d of rows(); track d.departmentId; let i = $index) {
              <tr class="clickable" tabindex="0" [attr.aria-label]="'Open ' + d.name + ' detail'" (click)="open(d.departmentId)" (keydown.enter)="open(d.departmentId)">
                <td class="text-muted tnum">{{ i + 1 }}</td>
                <td>
                  <span class="font-semibold text-coal">{{ d.name }}</span>
                  <span class="block whitespace-nowrap text-[12.5px] text-muted" [title]="siteText(d.locationIds)">{{ d.locationIds.length > 1 ? d.locationIds.length + ' sites' : siteText(d.locationIds) }}</span>
                </td>
                <td class="text-right tnum" [title]="inr(d.revenue)">{{ lakh(d.revenue) }}</td>
                <td class="text-right tnum text-muted" [title]="inr(d.target)">{{ lakh(d.target) }}</td>
                <td>
                  <div class="flex items-center gap-2">
                    <pq-target-bar class="flex-1" [ratio]="d.achievement" [label]="pct(d.achievement)" />
                    <span class="w-12 text-right tnum font-medium">{{ pct(d.achievement) }}</span>
                  </div>
                </td>
                <td class="text-right tnum">{{ pct(d.margin) }}</td>
                <td class="text-right tnum">{{ d.activeClients }}</td>
                <td class="text-right tnum">
                  <a class="link" [routerLink]="['/utilisation']" [queryParams]="q({ department: d.departmentId })" (click)="$event.stopPropagation()">{{ pct(d.utilisation) }}</a>
                </td>
                <td><pq-status [status]="d.status" /></td>
              </tr>
            } @empty {
              <tr><td colspan="9"><pq-empty title="No departments in this selection" /></td></tr>
            }
          </tbody>
          @if (rows().length > 1) {
            <tfoot>
              <tr>
                <td></td><td>Total ({{ rows().length }} departments)</td>
                <td class="text-right tnum">{{ lakh(total().revenue) }}</td>
                <td class="text-right tnum">{{ lakh(total().target) }}</td>
                <td><span class="tnum">{{ pct(total().achievement) }}</span></td>
                <td class="text-right tnum">{{ pct(total().margin) }}</td>
                <td class="text-right tnum" title="Distinct patients — recomputed, not summed">{{ totalActive() }}</td>
                <td class="text-right tnum">{{ pct(totalUtil()) }}</td>
                <td></td>
              </tr>
            </tfoot>
          }
        </table>
      </div>
      <p class="px-4 py-2.5 text-[12px] text-muted border-t border-line">
        Status: On track ≥ 90% of target · Watch 70–90% · Below target &lt; 70% (demo thresholds). Totals recompute distinct patients and weighted utilisation.
      </p>
    </div>

    <div class="mt-4 grid grid-cols-1 gap-4">
      <pq-panel title="Actual vs target" subtitle="Click a bar to open the department">
        <pq-chart [labels]="chart().labels" [series]="chart().series" [horizontal]="true" format="lakh" [height]="Math.max(160, rows().length * 40 + 50)"
          ariaLabel="Department revenue versus target" (select)="openIdx($event)" />
      </pq-panel>

      <pq-panel title="Departments by location" subtitle="Revenue and target achieved for each department at each location. Click a cell for details.">
        <div class="relative overflow-x-auto">
          <table class="tbl min-w-[720px]">
            <caption class="sr-only">Revenue by department and location</caption>
            <thead>
              <tr>
                <th scope="col">Department</th>
                @for (l of locs(); track l.id) {
                  <th scope="col" class="text-right">
                    <span class="block normal-case tracking-normal text-[12px] text-ink">{{ l.name }}</span>
                    <span [class]="'text-[10.5px] ' + (l.type === 'Owned' ? 'text-muted' : 'text-brand')">{{ l.type }}</span>
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (m of matrix(); track m.departmentId) {
                <tr>
                  <th scope="row" class="!bg-white !normal-case !tracking-normal !text-[13px] !font-medium !text-coal text-left">{{ short(m.departmentId) }}</th>
                  @for (c of m.cells; track c.locationId) {
                    <td class="text-right p-1.5">
                      @if (c.hasData) {
                        <a [routerLink]="['/reports', 'revenue']" [queryParams]="q({ department: m.departmentId, location: c.locationId })"
                          class="block rounded-md px-2 py-1.5 hover:ring-2 hover:ring-brand/40" [style.background]="cellBg(c.achievement)"
                          [attr.aria-label]="short(m.departmentId) + ' at ' + locName(c.locationId) + ': ' + lakh(c.revenue) + ', ' + pct(c.achievement) + ' of target'">
                          <span class="block tnum font-medium">{{ lakh(c.revenue) }}</span>
                          <span class="block text-[11.5px] tnum text-muted">{{ pct(c.achievement) }}</span>
                        </a>
                      } @else {
                        <span class="block px-2 py-1.5 text-muted/60" title="No activity data for this department at this site" aria-label="No activity data">—</span>
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      </pq-panel>
    </div>
  `,
})
export class DepartmentOverviewPage {
  readonly Math = Math;
  readonly HOW = HOW;
  private f = inject(FilterService);
  private router = inject(Router);
  readonly scope = this.f.scope;
  readonly scopeText = computed(() => scopeLabel(this.scope()));

  readonly sort = computed<SortKey>(() => {
    const s = this.f.param('sort');
    return s === 'revenue' || s === 'utilisation' ? s : 'achievement';
  });
  readonly sortLabel = computed(() => ({ achievement: 'target achievement (lowest first)', revenue: 'revenue (highest first)', utilisation: 'utilisation (lowest first)' })[this.sort()]);

  readonly rows = computed(() => {
    const rows = A.departmentRows(DATA, this.scope());
    const k = this.sort();
    const nv = (v: number | null, hi: boolean) => (v === null ? (hi ? -Infinity : Infinity) : v);
    return [...rows].sort((a, b) => k === 'revenue' ? b.revenue - a.revenue
      : k === 'utilisation' ? nv(a.utilisation, false) - nv(b.utilisation, false)
      : nv(a.achievement, false) - nv(b.achievement, false));
  });
  readonly total = computed(() => A.finance(DATA, this.scope()));
  readonly totalActive = computed(() => A.activeClients(DATA, this.scope()).length);
  readonly totalUtil = computed(() => A.staffUtilTotals(DATA, this.scope()).utilisation);
  readonly locs = computed(() => this.scope().locationIds.map(id => DATA.locationById.get(id)!));
  readonly matrix = computed(() => {
    const order = this.rows().map(r => r.departmentId);
    return A.deptLocationMatrix(DATA, this.scope()).sort((a, b) => order.indexOf(a.departmentId) - order.indexOf(b.departmentId));
  });

  readonly chart = computed(() => {
    const r = this.rows();
    return {
      labels: r.map(x => DEPT_SHORT[x.departmentId]),
      series: [
        { label: 'Billed revenue', data: r.map(x => x.revenue), color: r.map(x => groupColor(x.departmentId)), legendColor: PALETTE.brand },
        { label: 'Target', data: r.map(x => x.target), color: PALETTE.target },
      ] as ChartSeries[],
    };
  });

  q(extra: Record<string, string> = {}) { return this.f.params(extra); }
  setSort(s: SortKey) { this.f.setLocal({ sort: s === 'achievement' ? null : s }); }
  open(id: string) { this.router.navigate(['/departments', id], { queryParams: this.q({ department: id }) }); }
  openIdx(e: ChartSelection) { const d = this.rows()[e.index]; if (d) this.open(d.departmentId); }

  siteText(ids: string[]) {
    if (!ids.length) return 'No site activity in scope';
    return ids.map(id => DATA.locationById.get(id)?.name ?? id).join(' · ');
  }
  cellBg(r: number | null) {
    if (r === null) return '#f6f6f6';
    return r < 0.7 ? '#fdecea' : r < 0.9 ? '#fdf6e0' : '#e8f5ed';
  }
  short(id: string) { return DEPT_SHORT[id] ?? id; }
  locName(id: string) { return DATA.locationById.get(id)?.name ?? id; }
  lakh(n: number) { return formatLakh(n); }
  inr(n: number) { return formatINR(n); }
  pct(n: number | null) { return formatPct(n); }
  num(n: number) { return formatNumber(n); }
  tone(s: string) { return toneFor(s); }
}
