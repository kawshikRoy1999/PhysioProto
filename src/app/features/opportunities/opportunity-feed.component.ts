import { ChangeDetectionStrategy, Component, inject, input, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { actionsForOpportunity, ManagementOpportunity, OPPORTUNITY_TYPES } from '../../core/selectors/opportunities';
import { ActionStore, DEFAULT_DUE_DATE } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { UiService } from '../../core/state/ui.service';
import { formatLakh, formatNumber } from '../../core/utils/format';
import { IconComponent } from '../../shared/components/icon.component';
import { StatusComponent } from '../../shared/components/status.component';

/** Management opportunities: what was found, where, what it is worth, who should act and whether somebody already does. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-opportunity-feed',
  imports: [RouterLink, IconComponent, StatusComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @for (o of items(); track o.id) {
      @let st = state(o);
      <div [class]="'opp-row opp-' + o.priority" [attr.data-opportunity]="o.id">
        <a class="opp-title" [routerLink]="['/opportunities']" [queryParams]="q(o)">{{ o.title }}</a>
        <span class="opp-value">{{ o.value !== null ? lakh(o.value) : num(o.hours ?? 0) + ' h' }}</span>
        <span class="opp-meta">{{ o.evidence }}. <span class="whitespace-nowrap">{{ places(o) }}</span></span>
        <span class="opp-basis">{{ def(o).valueBasis ?? 'Free hours, not valued' }}</span>
        <div class="opp-foot">
          <pq-status [plain]="true" [status]="o.priority" [label]="o.priority + ' priority'" />
          @if (!compact()) { <span class="min-w-0"><span class="text-muted">Next:</span> {{ o.nextStep }}</span> }
          <span class="whitespace-nowrap"><span class="text-muted">{{ st.whole ? 'Assigned to' : 'Suggested:' }}</span> {{ staff(st.whole?.assigneeId ?? o.ownerId) }}</span>
          <span class="ml-auto inline-flex items-center gap-2">
            @if (st.whole; as a) {
              <pq-status size="sm" [status]="store.isOverdue(a) ? 'Overdue' : a.status" />
              <button type="button" class="pq-more" (click)="openAction(a.id)">Open {{ a.id }}</button>
            } @else {
              @if (st.single.length) { <span class="text-muted">{{ st.single.length }} of {{ o.count }} assigned</span> }
              <button type="button" class="pq-more" (click)="assign(o)" [attr.aria-label]="'Assign: ' + o.title"><pq-icon name="plus" [size]="14" /> Assign</button>
            }
          </span>
        </div>
      </div>
    } @empty {
      <p class="px-5 py-8 text-center text-[13px] text-muted">No open opportunities in this selection. Try another period, location or department.</p>
    }
  `,
})
export class OpportunityFeedComponent {
  readonly items = input.required<ManagementOpportunity[]>();
  readonly compact = input(false);
  readonly store = inject(ActionStore);
  private f = inject(FilterService);
  private ui = inject(UiService);
  private router = inject(Router);

  def(o: ManagementOpportunity) { return OPPORTUNITY_TYPES[o.type]; }
  state(o: ManagementOpportunity) { return actionsForOpportunity(o, this.store.actions()); }
  q(o: ManagementOpportunity) { return this.f.params({ type: o.type, department: o.departmentId }); }
  places(o: ManagementOpportunity) {
    const n = o.locationIds.map(l => DATA.locationById.get(l)?.name ?? l);
    return n.length > 2 ? `${n.length} locations` : n.join(' and ');
  }
  staff(id: string) { return DATA.staffById.get(id)?.name ?? id; }
  lakh(n: number) { return formatLakh(n); }
  num(n: number) { return formatNumber(Math.round(n)); }

  assign(o: ManagementOpportunity) {
    this.ui.openActionDialog({
      departmentId: o.departmentId, locationId: o.locationIds.length === 1 ? o.locationIds[0] : null, opportunityId: o.id, opportunityLabel: o.title,
      title: this.def(o).actionTitle, priority: o.priority, assigneeId: o.ownerId, dueDate: DEFAULT_DUE_DATE, notes: `${o.evidence}. ${o.nextStep}.`,
    });
  }
  openAction(id: string) { this.router.navigate(['/actions'], { queryParams: this.f.params({ actionId: id }) }); }
}
