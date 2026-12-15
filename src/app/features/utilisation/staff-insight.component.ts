import { ChangeDetectionStrategy, Component, computed, inject, input, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { roleOf, scorecards, staffTrend } from '../../core/selectors/people';
import { ActionStore, DEFAULT_DUE_DATE } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { UiService } from '../../core/state/ui.service';
import { formatDate, formatINR, formatPct } from '../../core/utils/format';
import { SHARED } from '../../shared';
import { kpiText } from './scorecards-tab.component';

/** Employee drawer: role measures, month-by-month values and the actions that concern this person. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-staff-insight',
  imports: [RouterLink, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (card(); as c) {
      <h3 class="section-title mb-2 mt-5">Role measures <span class="text-[12px] font-normal text-muted">illustrative targets</span></h3>
      <ul class="divide-y divide-line rounded-md border border-line">
        @for (k of c.kpis; track k.key) {
          <li class="grid grid-cols-[minmax(0,1fr)_auto_88px] items-center gap-3 px-3 py-2 text-[13px]">
            <span class="min-w-0"><span class="text-ink">{{ k.label }}</span><span class="block text-[12px] text-muted">{{ k.basis }}</span></span>
            <span class="text-right tnum"><strong class="font-semibold text-coal">{{ text(k, k.value) }}</strong><span class="block text-[12px] text-muted">target {{ text(k, k.target) }}</span></span>
            <pq-status class="justify-self-end" size="sm" [status]="k.state" />
          </li>
        }
      </ul>
      <p class="mt-1.5 text-[12px] text-muted">{{ c.context }}</p>
    }
    <h3 class="section-title mb-2 mt-5">Month by month</h3>
    <div class="overflow-x-auto rounded-md border border-line">
      <table class="w-full text-[13px]">
        <thead><tr class="bg-canvas text-left text-[12px] text-muted"><th class="px-3 py-1.5 font-medium">Month</th><th class="px-3 py-1.5 text-right font-medium">Time used</th><th class="px-3 py-1.5 text-right font-medium">Attendance</th><th class="px-3 py-1.5 text-right font-medium">Feedback</th><th class="px-3 py-1.5 text-right font-medium">Billed</th></tr></thead>
        <tbody class="tnum">@for (t of trend(); track t.period) { <tr class="border-t border-line"><td class="whitespace-nowrap px-3 py-1.5 text-coal">{{ t.label }}</td><td class="px-3 text-right">{{ pct(t.utilisation) }}</td><td class="px-3 text-right">{{ pct(t.attendance) }}</td><td class="px-3 text-right">{{ t.feedback === null ? '—' : t.feedback.toFixed(1) }}</td><td class="px-3 text-right">{{ inr(t.revenue) }}</td></tr> }</tbody>
      </table>
    </div>
    <div class="mb-2 mt-5 flex items-center justify-between"><h3 class="section-title">Actions</h3><button type="button" class="pq-more" (click)="assign()"><pq-icon name="plus" [size]="14" /> New action</button></div>
    <ul class="divide-y divide-line rounded-md border border-line">
      @for (a of actions(); track a.id) {
        <li><a class="flex items-center justify-between gap-3 px-3 py-2 text-[13px] hover:bg-canvas" [routerLink]="['/actions']" [queryParams]="f.params({ actionId: a.id })"><span class="min-w-0"><span class="block truncate text-ink">{{ a.title }}</span><span class="text-[12px] text-muted">{{ a.id }} · due {{ date(a.dueDate) }}</span></span><pq-status size="sm" [status]="store.isOverdue(a) ? 'Overdue' : a.status" /></a></li>
      } @empty { <li class="px-3 py-3 text-[13px] text-muted">No actions for this employee.</li> }
    </ul>
  `,
})
export class StaffInsightComponent {
  readonly staffId = input.required<string>();
  readonly f = inject(FilterService);
  readonly store = inject(ActionStore);
  private ui = inject(UiService);
  readonly card = computed(() => scorecards(DATA, this.f.scope(), this.store.actions()).find(c => c.id === this.staffId() && c.role !== 'Manager') ?? null);
  readonly trend = computed(() => staffTrend(DATA, this.staffId()));
  readonly actions = computed(() => this.store.actions().filter(a => a.assigneeId === this.staffId() || a.staffId === this.staffId()));
  readonly text = kpiText;
  assign() {
    const s = DATA.staffById.get(this.staffId())!;
    this.ui.openActionDialog({
      departmentId: s.departmentId, locationId: s.locationId, staffId: s.id, assigneeId: s.id, title: `Review the timetable of ${s.name}`, priority: 'Medium', dueDate: DEFAULT_DUE_DATE,
      context: `Action about ${s.name}, ${roleOf(s.departmentId).toLowerCase()}.`,
    });
  }
  pct(n: number | null) { return formatPct(n); }
  inr(n: number) { return formatINR(n); }
  date(iso: string) { return formatDate(iso); }
}
