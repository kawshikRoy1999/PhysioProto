import { ChangeDetectionStrategy, Component, computed, inject, signal, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { ManagementAction } from '../../core/data/models';
import { briefText, dailyBrief, Decision, todaysDecisions } from '../../core/selectors/brief';
import { OPPORTUNITY_TYPES } from '../../core/selectors/opportunities';
import { ActionStore, DEFAULT_DUE_DATE } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { UiService } from '../../core/state/ui.service';
import { formatChangePct, formatDate, formatINR, formatLakh, formatPct, formatPp } from '../../core/utils/format';
import { scopeLabel } from '../../core/utils/scope-label';
import { SHARED } from '../../shared';

type Channel = 'whatsapp' | 'email';

/** S10: what the founder has to decide today, each with its value, the person responsible and one button. Built for a phone first. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-priorities',
  imports: [RouterLink, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header title="Today’s Priorities" [subtitle]="'The three things that most need a decision. ' + scopeText()" />

    <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-5">
      <div class="space-y-4">
        <section class="card overflow-hidden" aria-labelledby="p-de" data-testid="decisions">
          <header class="border-b border-line px-4 py-3 sm:px-5"><h2 id="p-de" class="section-title">Decide today</h2><p class="text-[12.5px] text-muted">Late work first, then the most important opportunities that nobody has yet.</p></header>
          <ol class="divide-y divide-line">
            @for (x of decisions(); track x.id; let i = $index) {
              <li class="grid grid-cols-[26px_minmax(0,1fr)] gap-x-3 gap-y-2.5 px-4 py-4 sm:grid-cols-[26px_minmax(0,1fr)_auto] sm:px-5" [attr.data-decision]="x.id">
                <span class="font-[family-name:var(--font-heading)] text-[20px] font-bold leading-6 text-brand-600" aria-hidden="true">{{ i + 1 }}</span>
                <div class="min-w-0">
                  <h3 class="text-[15px] leading-[21px] text-coal">{{ x.title }}</h3>
                  <p class="mt-0.5 text-[13px] leading-[19px] text-muted">{{ x.why }}</p>
                  <dl class="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-[13px]">
                    @if (x.value !== null) { <div class="flex gap-1.5"><dt class="text-muted">Value</dt><dd class="font-semibold tnum text-coal">{{ lakh(x.value) }}</dd><dd class="text-muted">({{ x.valueNote.toLowerCase() }})</dd></div> }
                    <div class="flex gap-1.5"><dt class="text-muted">{{ x.action ? 'Responsible' : 'Suggested' }}</dt><dd class="font-medium text-coal">{{ staff(x.personId) }}</dd></div>
                  </dl>
                </div>
                <div class="col-start-2 flex flex-wrap items-center gap-2 sm:col-start-3 sm:flex-col sm:items-stretch">
                  @if (x.action) { <button type="button" class="btn-primary" (click)="openAction(x.action.id)">Review action</button> }
                  @else { <button type="button" class="btn-primary" (click)="assign(x)" [attr.aria-label]="'Assign: ' + x.title">Assign</button> }
                  @if (x.opportunity; as o) { <a class="pq-more justify-center" [routerLink]="['/opportunities']" [queryParams]="f.params({ type: o.type, department: o.departmentId })">See the records</a> }
                </div>
              </li>
            } @empty { <li class="px-5 py-8 text-center text-[13px] text-muted">Nothing is waiting for a decision in this selection.</li> }
          </ol>
        </section>

        <section class="card overflow-hidden" aria-labelledby="p-kf">
          <header class="border-b border-line px-4 py-3 sm:px-5"><h2 id="p-kf" class="section-title">Key figures</h2><p class="text-[13px] leading-[19px] text-ink" data-testid="priorities-headline">{{ b().summary.headline }} {{ b().finance.target ? lakh(b().finance.revenue) + ' billed, ' + pct(b().finance.achievement) + ' of target.' : '' }}</p></header>
          <div class="grid grid-cols-2 xl:grid-cols-4">
            @for (k of snapshot(); track k.label) {
              <a class="drawer-stat block !px-4 shadow-[0_0_0_1px_var(--color-line)] hover:bg-canvas sm:!px-5" [routerLink]="k.link" [queryParams]="f.params(k.query)">
                <span class="drawer-stat-label">{{ k.label }}</span><span class="drawer-stat-value block">{{ k.value }}</span><span class="drawer-stat-sub block">{{ k.sub }}</span>
              </a>
            }
          </div>
        </section>

        @if (b().summary.changes.length) {
          <section class="card" aria-labelledby="p-ch">
            <h2 id="p-ch" class="section-title border-b border-line px-4 py-3 sm:px-5">What changed</h2>
            <ul class="divide-y divide-line">
              @for (l of b().summary.changes; track l.id) {
                <li><a class="flex min-h-[44px] items-center justify-between gap-3 px-4 py-2.5 text-[13.5px] leading-[19px] text-ink hover:bg-canvas sm:px-5" [routerLink]="l.link" [queryParams]="l.query">{{ l.text }} <pq-icon class="shrink-0 text-muted" name="chevron-right" [size]="16" /></a></li>
              }
            </ul>
          </section>
        }

        <section class="card" aria-labelledby="p-dp">
          <h2 id="p-dp" class="section-title border-b border-line px-4 py-3 sm:px-5">Departments against target</h2>
          <ul class="divide-y divide-line">
            @for (r of b().departments; track r.departmentId) {
              <li><a class="grid min-h-[40px] grid-cols-[minmax(0,1fr)_64px_50px] items-center gap-3 px-4 py-1.5 sm:grid-cols-[minmax(0,1fr)_200px_50px] sm:px-5 text-[13px] hover:bg-canvas" [routerLink]="['/departments', r.departmentId]" [queryParams]="f.params()">
                <span class="truncate text-ink">{{ r.name }}</span><pq-target-bar [ratio]="r.achievement" [label]="pct(r.achievement)" /><span class="text-right font-semibold tnum text-coal">{{ pct(r.achievement) }}</span></a></li>
            }
          </ul>
          <button type="button" class="flex w-full items-center justify-between border-t border-line px-4 py-2.5 text-left text-[13px] font-medium sm:px-5 text-brand-600 hover:bg-canvas" (click)="ui.openLens('why')">Ask Business Lens why <pq-icon name="arrow-right" [size]="14" /></button>
        </section>
      </div>

      <aside class="space-y-4">
        <section class="card overflow-hidden" aria-labelledby="p-sh" data-testid="share">
          <header class="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5"><h2 id="p-sh" class="section-title">Share this</h2>
            <div class="pq-seg" role="group" aria-label="Preview">
              @for (c of channels; track c.id) { <fluent-button type="button" size="small" [attr.appearance]="channel() === c.id ? 'primary' : 'subtle'" [attr.aria-pressed]="channel() === c.id" [attr.data-testid]="'share-' + c.id" (click)="channel.set(c.id)">{{ c.label }}</fluent-button> }
            </div></header>
          @if (channel() === 'whatsapp') {
            <div class="bg-[#ece5dd] p-3" data-testid="share-text">
              <p class="mx-auto mb-2 w-fit rounded bg-white/80 px-2 py-0.5 text-[11.5px] text-muted">Preview only, nothing is sent</p>
              <div class="ml-auto max-w-[94%] whitespace-pre-line rounded-lg rounded-tr-none bg-[#e3fbd2] px-3 py-2 text-[13px] leading-[19px] text-[#1f2c24] shadow-sm">{{ text() }}</div>
            </div>
          } @else {
            <div class="p-4" data-testid="share-text">
              <p class="mb-2 text-[12px] text-muted">Preview only, nothing is sent</p>
              <p class="whitespace-pre-line text-[13px] leading-[20px] text-ink">{{ text() }}</p>
            </div>
          }
          <div class="border-t border-line p-3">
            <button type="button" class="btn-primary w-full" (click)="copy()" data-testid="share-copy"><pq-icon [name]="copied() ? 'check' : 'copy'" [size]="16" /> {{ copied() ? 'Copied' : failed() ? 'Select the text above and copy it' : 'Copy text' }}</button>
            <span class="sr-only" role="status">{{ copied() ? 'Text copied' : '' }}</span>
          </div>
        </section>

        <section class="card" aria-labelledby="p-ac">
          <header class="flex items-center justify-between border-b border-line px-4 py-2.5"><h2 id="p-ac" class="section-title">Also due soon</h2><a class="pq-more" [routerLink]="['/actions']" [queryParams]="f.params()">All actions</a></header>
          <ul class="divide-y divide-line">
            @for (a of otherActions(); track a.id) {
              <li><a class="flex min-h-[52px] items-center justify-between gap-3 px-4 py-2.5 hover:bg-canvas" [routerLink]="['/actions']" [queryParams]="f.params({ actionId: a.id })">
                <span class="min-w-0"><span class="block text-[13.5px] font-medium leading-[19px] text-coal">{{ a.title }}</span><span class="block text-[12.5px] text-muted">{{ staff(a.assigneeId) }} · due {{ date(a.dueDate) }}</span></span>
                <pq-status class="shrink-0" size="sm" [status]="store.isOverdue(a) ? 'Overdue' : a.status" /></a></li>
            } @empty { <li class="px-4 py-5 text-[13px] text-muted">Nothing else is due soon.</li> }
          </ul>
        </section>

      </aside>
    </div>
  `,
})
export class PrioritiesPage {
  readonly f = inject(FilterService);
  readonly ui = inject(UiService);
  readonly store = inject(ActionStore);
  private router = inject(Router);

  readonly b = computed(() => dailyBrief(DATA, this.f.scope(), this.store.actions()));
  readonly decisions = computed(() => todaysDecisions(DATA, this.f.scope(), this.store.actions()));
  readonly otherActions = computed(() => { const shown = this.decisions().map(x => x.id); return this.b().urgent.filter(a => !shown.includes(a.id)).slice(0, 4); });
  readonly scopeText = computed(() => scopeLabel(this.f.scope()));
  readonly text = computed(() => briefText(DATA, this.f.scope(), this.store.actions(), this.scopeText()));
  readonly snapshot = computed(() => {
    const { finance: n, utilisation: u, previous: p } = this.b();
    const change = p?.finance.revenue ? `${formatChangePct((n.revenue - p.finance.revenue) / p.finance.revenue)} vs ${p.label}` : 'No earlier month to compare';
    const used = p && p.util.utilisation !== null && u.utilisation !== null ? `${formatPp(u.utilisation - p.util.utilisation)} vs ${p.label}` : 'of available time';
    return [
      { label: 'Billed', value: formatLakh(n.revenue), sub: change, link: ['/reports', 'revenue'], query: {} },
      { label: 'Target reached', value: formatPct(n.achievement), sub: `of ${formatLakh(n.target)}`, link: ['/departments'], query: {} },
      { label: 'Still unpaid', value: formatINR(n.outstanding), sub: `${formatPct(n.revenue ? n.outstanding / n.revenue : null)} of billed`, link: ['/reports', 'outstanding'], query: { status: 'outstanding' } },
      { label: 'Staff time used', value: formatPct(u.utilisation), sub: used, link: ['/utilisation'], query: {} },
    ];
  });

  readonly channel = signal<Channel>('whatsapp');
  readonly channels: { id: Channel; label: string }[] = [{ id: 'whatsapp', label: 'WhatsApp' }, { id: 'email', label: 'Email' }];
  readonly copied = signal(false);
  readonly failed = signal(false);
  async copy() {
    try {
      await navigator.clipboard.writeText(this.text());
      this.copied.set(true); this.failed.set(false);
      setTimeout(() => this.copied.set(false), 2500);
    } catch { this.failed.set(true); }
  }

  openAction(id: string) { this.router.navigate(['/actions'], { queryParams: this.f.params({ actionId: id }) }); }
  assign(x: Decision) {
    const o = x.opportunity!;
    this.ui.openActionDialog({
      departmentId: o.departmentId, locationId: o.locationIds.length === 1 ? o.locationIds[0] : null, opportunityId: o.id, opportunityLabel: o.title,
      title: OPPORTUNITY_TYPES[o.type].actionTitle, priority: o.priority, assigneeId: o.ownerId, dueDate: DEFAULT_DUE_DATE, notes: `${o.evidence}. ${o.nextStep}.`,
    });
  }
  staff(id: ManagementAction['assigneeId']) { return DATA.staffById.get(id)?.name ?? id; }
  lakh(n: number) { return formatLakh(n); }
  pct(n: number | null) { return formatPct(n); }
  date(iso: string) { return formatDate(iso); }
}
