import { ChangeDetectionStrategy, Component, computed, inject, signal, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { ManagementAction } from '../../core/data/models';
import { briefText, dailyBrief } from '../../core/selectors/brief';
import { answerQuestion } from '../../core/selectors/lens';
import { ActionStore } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { UiService } from '../../core/state/ui.service';
import { formatChangePct, formatDate, formatINR, formatLakh, formatPct, formatPp } from '../../core/utils/format';
import { scopeLabel } from '../../core/utils/scope-label';
import { SHARED } from '../../shared';
import { OpportunityFeedComponent } from '../opportunities/opportunity-feed.component';

/** Founder Daily Brief. Designed for a 390 px phone first; on a wide screen the message text sits beside it. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-brief',
  imports: [RouterLink, OpportunityFeedComponent, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto grid max-w-[1040px] items-start gap-4 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:gap-6">
      <div class="space-y-4">
        <header>
          <p class="text-[12.5px] text-muted">{{ today }} · {{ scopeText() }}</p>
          <h1 class="mt-0.5 text-[22px] font-semibold leading-tight text-coal">Good morning, Founder</h1>
          <p class="mt-1 text-[15px] leading-[21px] text-ink" data-testid="brief-headline">{{ b().summary.headline }} {{ b().finance.target ? lakh(b().finance.revenue) + ' billed, ' + pct(b().finance.achievement) + ' of target.' : '' }}</p>
        </header>

        <section class="metric-strip grid-cols-2" aria-label="Business snapshot">
          @for (k of snapshot(); track k.label) {
            <a class="drawer-stat block min-h-[68px] hover:bg-canvas" [routerLink]="k.link" [queryParams]="f.params(k.query)">
              <span class="drawer-stat-label">{{ k.label }}</span><span class="drawer-stat-value block !text-[19px] !leading-6">{{ k.value }}</span><span class="drawer-stat-sub block">{{ k.sub }}</span>
            </a>
          }
        </section>

        @if (b().summary.changes.length) {
          <section class="card" aria-labelledby="b-ch">
            <h2 id="b-ch" class="section-title border-b border-line px-4 py-3">What changed</h2>
            <ul class="divide-y divide-line">
              @for (l of b().summary.changes; track l.id) {
                <li><a class="flex min-h-[44px] items-center justify-between gap-3 px-4 py-2.5 text-[13.5px] leading-[19px] text-ink hover:bg-canvas" [routerLink]="l.link" [queryParams]="l.query">{{ l.text }} <pq-icon class="shrink-0 text-muted" name="chevron-right" [size]="16" /></a></li>
              }
            </ul>
          </section>
        }

        <section class="card overflow-hidden" aria-labelledby="b-op">
          <header class="flex items-center justify-between border-b border-line px-4 py-2.5"><h2 id="b-op" class="section-title">Opportunities</h2><a class="pq-more" [routerLink]="['/opportunities']" [queryParams]="f.params()">See all</a></header>
          <pq-opportunity-feed [items]="b().opportunities.slice(0, 3)" [compact]="true" />
        </section>

        <section class="card" aria-labelledby="b-ac">
          <header class="flex items-center justify-between border-b border-line px-4 py-2.5"><h2 id="b-ac" class="section-title">Urgent actions</h2><a class="pq-more" [routerLink]="['/actions']" [queryParams]="f.params()">See all</a></header>
          <ul class="divide-y divide-line">
            @for (a of b().urgent.slice(0, 4); track a.id) {
              <li><a class="flex min-h-[52px] items-center justify-between gap-3 px-4 py-2.5 hover:bg-canvas" [routerLink]="['/actions']" [queryParams]="f.params({ actionId: a.id })">
                <span class="min-w-0"><span class="block text-[13.5px] font-medium leading-[19px] text-coal">{{ a.title }}</span><span class="block text-[12.5px] text-muted">{{ staff(a) }} · due {{ date(a.dueDate) }}</span></span>
                <pq-status class="shrink-0" size="sm" [status]="store.isOverdue(a) ? 'Overdue' : a.status" /></a></li>
            } @empty { <li class="px-4 py-5 text-[13px] text-muted">Nothing urgent in this selection.</li> }
          </ul>
        </section>

        <section class="card" aria-labelledby="b-de">
          <h2 id="b-de" class="section-title border-b border-line px-4 py-3">Departments against target</h2>
          <ul class="divide-y divide-line">
            @for (r of b().departments; track r.departmentId) {
              <li><a class="grid min-h-[44px] grid-cols-[minmax(0,1fr)_72px_52px] items-center gap-3 px-4 py-2 text-[13px] hover:bg-canvas" [routerLink]="['/departments', r.departmentId]" [queryParams]="f.params()">
                <span class="truncate text-ink">{{ r.name }}</span><pq-target-bar [ratio]="r.achievement" [label]="pct(r.achievement)" /><span class="text-right font-semibold tnum text-coal">{{ pct(r.achievement) }}</span></a></li>
            }
          </ul>
        </section>

        <section class="lens-answer !mt-0" aria-labelledby="b-le">
          <h2 id="b-le" class="lens-question">Business Lens · {{ lens().question }}</h2>
          <p class="lens-summary">{{ lens().summary }}</p>
          <button type="button" class="pq-more mt-2 !px-0" (click)="ui.openLens('attention')">See the evidence <pq-icon name="arrow-right" [size]="14" /></button>
        </section>

        <nav class="grid grid-cols-4 gap-2" aria-label="Quick links">
          @for (n of quick; track n.label) {
            <a class="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-md border border-line bg-white px-1 text-center text-[12px] font-medium text-ink hover:border-brand" [routerLink]="n.link" [queryParams]="f.params()"><pq-icon [name]="n.icon" [size]="20" />{{ n.label }}</a>
          }
        </nav>
      </div>

      <aside class="card lg:sticky lg:top-[68px]" aria-labelledby="b-tx">
        <header class="flex items-center justify-between gap-2 border-b border-line px-4 py-3"><h2 id="b-tx" class="section-title">Briefing to share</h2>
          <div class="pq-seg" role="group" aria-label="Briefing format">
            <fluent-button type="button" size="small" [attr.appearance]="!chat() ? 'primary' : 'subtle'" [attr.aria-pressed]="!chat()" (click)="chat.set(false)">Text</fluent-button>
            <fluent-button type="button" size="small" [attr.appearance]="chat() ? 'primary' : 'subtle'" [attr.aria-pressed]="chat()" (click)="chat.set(true)" data-testid="brief-chat">WhatsApp preview</fluent-button>
          </div></header>
        <div class="p-4">
          @if (chat()) {
            <div class="rounded-lg bg-[#ece5dd] p-3" data-testid="chat-preview">
              <p class="mx-auto mb-2 w-fit rounded bg-white/80 px-2 py-0.5 text-[11.5px] text-muted">Preview only. Nothing is sent.</p>
              <div class="ml-auto max-w-[92%] whitespace-pre-line rounded-lg rounded-tr-none bg-[#e3fbd2] px-3 py-2 text-[13px] leading-[19px] text-[#1f2c24]">{{ text() }}</div>
            </div>
          } @else {
            <pre class="whitespace-pre-wrap rounded-md bg-canvas p-3 font-[family-name:inherit] text-[13px] leading-[20px] text-ink" data-testid="brief-text">{{ text() }}</pre>
          }
          <button type="button" class="btn-primary mt-3 w-full" (click)="copy()" data-testid="brief-copy"><pq-icon [name]="copied() ? 'check' : 'copy'" [size]="16" /> {{ copied() ? 'Copied' : failed() ? 'Select the text above and copy it' : 'Copy briefing' }}</button>
          <span class="sr-only" role="status">{{ copied() ? 'Briefing copied' : '' }}</span>
          <p class="mt-3 border-t border-line pt-3 text-[12px] leading-[17px] text-muted"><strong class="font-semibold text-ink">Proposed future integration:</strong> automatic delivery by WhatsApp or email every morning. It is not connected in this prototype.</p>
        </div>
      </aside>
    </div>
  `,
})
export class BriefPage {
  readonly f = inject(FilterService);
  readonly ui = inject(UiService);
  readonly store = inject(ActionStore);
  readonly today = new Date(DATA.meta.referenceDate + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  readonly quick = [
    { label: 'Dashboard', icon: 'nav-overview', link: ['/dashboard'] }, { label: 'Opportunities', icon: 'nav-opportunities', link: ['/opportunities'] },
    { label: 'Actions', icon: 'nav-actions', link: ['/actions'] }, { label: 'Planning', icon: 'nav-planning', link: ['/planning'] },
  ];

  readonly b = computed(() => dailyBrief(DATA, this.f.scope(), this.store.actions()));
  readonly scopeText = computed(() => scopeLabel(this.f.scope()));
  readonly text = computed(() => briefText(DATA, this.f.scope(), this.store.actions(), this.scopeText()));
  readonly lens = computed(() => answerQuestion(DATA, this.f.scope(), 'attention', this.store.actions()));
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

  readonly chat = signal(false);
  readonly copied = signal(false);
  readonly failed = signal(false);
  async copy() {
    try {
      await navigator.clipboard.writeText(this.text());
      this.copied.set(true); this.failed.set(false);
      setTimeout(() => this.copied.set(false), 2500);
    } catch { this.failed.set(true); this.chat.set(false); }
  }
  staff(a: ManagementAction) { return DATA.staffById.get(a.assigneeId)?.name ?? a.assigneeId; }
  lakh(n: number) { return formatLakh(n); }
  pct(n: number | null) { return formatPct(n); }
  date(iso: string) { return formatDate(iso); }
}
