import { ChangeDetectionStrategy, Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { ROLES, Scorecard, scorecards, ScoreKpi } from '../../core/selectors/people';
import { ActionStore } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { formatPct } from '../../core/utils/format';
import { SHARED } from '../../shared';

export function kpiText(k: Pick<ScoreKpi, 'unit'>, v: number | null): string {
  if (v === null) return '—';
  return k.unit === 'pct' ? formatPct(v) : k.unit === 'score' ? v.toFixed(1) : k.unit === 'minutes' ? `${Math.round(v)} min` : String(v);
}

/** Staff & Resources → Scorecards. Each role is measured only on what that role can influence. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-scorecards-tab',
  imports: [RouterLink, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card overflow-hidden" aria-labelledby="sc-h">
      <header class="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <div><h2 id="sc-h" class="section-title">{{ role().label }}</h2><p class="text-[12.5px] text-muted">{{ role().note }}. Targets are illustrative and would be agreed with the team.</p></div>
        <div class="pq-seg max-w-full overflow-x-auto" role="group" aria-label="Role">
          @for (r of roles; track r.id) {
            <fluent-button type="button" size="small" [attr.appearance]="role().id === r.id ? 'primary' : 'subtle'" [attr.aria-pressed]="role().id === r.id" (click)="f.setLocal({ role: r.id })">{{ r.label }}</fluent-button>
          }
        </div>
      </header>
      @if (cards().length) {
        <div class="overflow-x-auto">
          <table class="tbl min-w-full" data-testid="scorecard">
            <caption class="sr-only">Scorecard, {{ role().label }}</caption>
            <thead><tr><th scope="col">Name</th>@for (k of cards()[0].kpis; track k.key) { <th scope="col" class="!text-right">{{ k.label }}<span class="block text-[11.5px] font-normal text-muted">Target {{ lower(k) ? 'up to ' : '' }}{{ text(k, k.target) }}</span></th> }<th scope="col" class="!text-right">Met</th></tr></thead>
            <tbody>
              @for (c of cards(); track c.id) {
                <tr>
                  <td>
                    @if (c.staffId) { <a class="link whitespace-nowrap font-medium" [routerLink]="[]" [queryParams]="{ staffId: c.staffId }" queryParamsHandling="merge">{{ c.name }}</a> } @else { <span class="whitespace-nowrap font-medium text-coal">{{ c.name }}</span> }
                    <span class="block text-[12px] text-muted">{{ c.place }}</span>
                  </td>
                  @for (k of c.kpis; track k.key) {
                    <td class="!text-right">
                      <span class="inline-flex items-center justify-end gap-1.5 font-semibold tnum text-coal"><span [class]="'size-2 rounded-full ' + dot(k)" aria-hidden="true"></span>{{ text(k, k.value) }}<span class="sr-only">{{ k.state }}</span></span>
                      <span class="block text-[11.5px] leading-[15px] text-muted">{{ k.basis }}</span>
                    </td>
                  }
                  <td class="whitespace-nowrap !text-right font-semibold tnum">{{ c.met }} of {{ c.measured }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <footer class="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line px-5 py-2.5 text-[12.5px] text-muted">
          <pq-status [plain]="true" status="Met" /><pq-status [plain]="true" status="Close" label="Within 10% of target" /><pq-status [plain]="true" status="Below" label="Below target" /><pq-status [plain]="true" status="No data" />
          <span class="sm:ml-auto">{{ cards()[0].context }}</span>
        </footer>
      } @else { <div class="p-5"><pq-empty title="Nobody in this role for the selection" message="Choose another location or department." /></div> }
    </section>
  `,
})
export class ScorecardsTabComponent {
  readonly f = inject(FilterService);
  private store = inject(ActionStore);
  readonly roles = ROLES;
  readonly role = computed(() => ROLES.find(r => r.id === this.f.param('role')) ?? ROLES[0]);
  readonly cards = computed<Scorecard[]>(() => scorecards(DATA, this.f.scope(), this.store.actions()).filter(c => c.role === this.role().id));
  text(k: ScoreKpi, v: number | null) { return kpiText(k, v); }
  lower(k: ScoreKpi) { return DATA.x.roleTargets.find(t => t.role === this.role().id && t.key === k.key)?.better === 'lower'; }
  dot(k: ScoreKpi) { return { Met: 'bg-ok', Close: 'bg-amber', Below: 'bg-critical', 'No data': 'bg-line-strong' }[k.state]; }
}
