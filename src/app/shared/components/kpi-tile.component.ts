import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Params, RouterLink } from '@angular/router';
import { StatusComponent } from './status.component';
import { IconComponent } from './icon.component';
import { InfoPopoverComponent } from './info-popover.component';

export type KpiKind = 'revenue' | 'profit' | 'cost' | 'cash' | 'paid' | 'risk' | 'target' | 'trend' | 'clients' | 'visits' | 'leads' | 'capacity' | 'outcome' | 'pending' | 'cancelled' | 'clinical' | 'neutral';
/** Colour + icon per metric kind (colours live in styles.css as .kpi-<kind>; cost matches the charts' cost colour). */
const KPI_KINDS: Record<KpiKind, { key: KpiKind; icon: string }> = {
  revenue: { key: 'revenue', icon: 'wallet' },        // brand — money billed / coming in
  profit: { key: 'profit', icon: 'trending' },         // green — what is left after costs
  cost: { key: 'cost', icon: 'money' },                // blue-slate — allocated costs (same as chart series)
  cash: { key: 'cash', icon: 'clock' },                // amber — money still owed
  paid: { key: 'paid', icon: 'check-circle' },         // green — money received
  risk: { key: 'risk', icon: 'alert' },                // red — losses / problems
  target: { key: 'target', icon: 'target' },           // brand — plan and progress against it
  trend: { key: 'trend', icon: 'trending' },           // slate — change over time
  clients: { key: 'clients', icon: 'user' },           // blue — people
  visits: { key: 'visits', icon: 'calendar' },         // blue — appointments / visits
  leads: { key: 'leads', icon: 'funnel' },             // violet — pipeline / conversion
  capacity: { key: 'capacity', icon: 'gauge' },        // slate — utilisation / hours
  outcome: { key: 'outcome', icon: 'check-circle' },   // green — completed outcomes
  pending: { key: 'pending', icon: 'clock' },          // amber — still open / waiting
  cancelled: { key: 'cancelled', icon: 'x' },          // amber — cancelled
  clinical: { key: 'clinical', icon: 'heart' },        // rose — assessments and test results
  neutral: { key: 'neutral', icon: 'activity' },
};
/** Infer the kind from the label (most specific matches first). */
export function kindFor(label: string): KpiKind {
  const l = label.toLowerCase();
  if (/not fully paid|unpaid|still to be paid|outstanding|balance|owed/.test(l)) return 'cash';
  if (/paid so far|collected|received/.test(l)) return 'paid';
  if (/missed|no-show/.test(l)) return 'risk';
  if (/cancel/.test(l)) return 'cancelled';
  if (/still open|open reason|pending|waiting/.test(l)) return 'pending';
  if (/assess|test result|metric|source/.test(l)) return 'clinical';
  if (/^attended$|completion|completed/.test(l)) return 'outcome';
  if (/loss|overdue|at risk/.test(l)) return 'risk';
  if (/cost|expense/.test(l)) return 'cost';
  if (/profit|margin/.test(l)) return 'profit';
  if (/target|achieve/.test(l)) return 'target';
  if (/change|vs last|growth/.test(l)) return 'trend';
  if (/revenue|billed|invoice|income/.test(l)) return 'revenue';
  if (/lead|conver/.test(l)) return 'leads';
  if (/utilisation|hours|capacity/.test(l)) return 'capacity';
  if (/completion|completed/.test(l)) return 'outcome';
  if (/appointment|visit|session/.test(l)) return 'visits';
  if (/client|referr|patient/.test(l)) return 'clients';
  return 'neutral';
}

/**
 * Headline metric: label, value, comparison, optional progress, drill-down link and “How calculated”.
 * Stat tile inside a `.metric-strip`: tinted icon panel, figure, note, optional progress ring and a status wash.
 */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-kpi',
  imports: [RouterLink, NgTemplateOutlet, IconComponent, InfoPopoverComponent, StatusComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    <div [class]="'kpi-tile group relative h-full flex flex-col kpi-tone-' + tone()">
      @if (link()) {
        <a [routerLink]="link()" [queryParams]="query()" class="flex-1 flex flex-col p-3.5 sm:p-4 focus-visible:outline-offset-[-2px]"
          [attr.aria-label]="label() + ': ' + value() + '. ' + (sub() ?? '') + '. ' + linkLabel()">
          <ng-container *ngTemplateOutlet="body" />
        </a>
      } @else {
        <div class="flex-1 flex flex-col p-3.5 sm:p-4"><ng-container *ngTemplateOutlet="body" /></div>
      }
      @if (link()) {
        <!-- Drill-down affordance: arrow-only round button, bottom-right; the footer/last line reserve room for it. -->
        <span class="kpi-go" aria-hidden="true"><pq-icon name="arrow-right" [size]="14" /></span>
      }
      @if (how()) {
        <div class="absolute right-2 top-2.5"><pq-info [title]="label()" [text]="how()!" /></div>
      }
    </div>
    <ng-template #body>
      <!-- Stat tile laid out by its OWN width (container query in styles.css, .kpi-body):
           narrow  → [icon · label] on top, figure/ring/note full width below;
           wide    → icon panel on the left, label / figure / note / badges beside it. -->
      <div class="kpi-body">
        <span [class]="'kpi-icon kpi-' + kind().key" aria-hidden="true"><pq-icon [name]="icon() ?? kind().icon" [size]="20" /></span>
        <p class="kpi-label">{{ label() }}</p>
        <div class="kpi-main">
          <div class="flex items-center gap-2">
            <div class="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
              <span [class]="'figure ' + figureCls()">{{ value() }}</span>
              @if (valueSuffix()) { <span class="whitespace-nowrap text-[12.5px] font-medium text-muted">{{ valueSuffix() }}</span> }
            </div>
            @if (progress() !== null) {
              <svg [class]="'kpi-ring ml-auto shrink-0 kpi-ring-' + tone()" width="34" height="34" viewBox="0 0 36 36" aria-hidden="true">
                <circle cx="18" cy="18" r="15" class="kpi-ring-track" />
                <circle cx="18" cy="18" r="15" class="kpi-ring-value" [attr.stroke-dasharray]="ringDash()" />
              </svg>
            }
          </div>
          @if (sub()) { <p class="mt-0.5 text-[12.5px] leading-snug text-muted tnum" [class.sm:pr-7]="link() && !delta() && !statusText()">{{ sub() }}</p> }
        </div>
        @if (delta() || statusText()) {
          <div class="kpi-foot" [class.sm:pr-7]="link()">
            @if (statusText()) {
              <pq-status size="sm" [status]="statusText()!" [kind]="tone() === 'critical' ? 'negative' : 'attention'" />
            }
            @if (delta()) {
              <span [class]="'kpi-delta kpi-delta-' + deltaTone()">
                @if (deltaTone() !== 'neutral') { <pq-icon [name]="deltaTone() === 'up' ? 'arrow-up' : 'arrow-down'" [size]="12" /> }
                {{ delta() }}
              </span>
            }
          </div>
        }
      </div>
    </ng-template>
  `,
})
export class KpiTileComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly valueSuffix = input<string | null>(null);
  readonly sub = input<string | null>(null);
  readonly delta = input<string | null>(null);
  readonly deltaTone = input<'up' | 'down' | 'neutral'>('neutral');
  /** Overrides the icon chosen from the metric's kind. */
  readonly icon = input<string | null>(null);
  /** Overrides the colour kind inferred from the label. */
  readonly accent = input<KpiKind | null>(null);
  readonly tone = input<'normal' | 'warning' | 'critical'>('normal');
  readonly link = input<string[] | null>(null);
  readonly query = input<Params>({});
  readonly linkLabel = input('View details');
  readonly how = input<string | null>(null);
  /** 0–1 progress (e.g. target achievement). */
  readonly progress = input<number | null>(null);
  /** Optional status text shown as a pill when tone is warning/critical. */
  readonly status = input<string | null>(null);

  /** Ring arc length: circumference of r=15 is 94.25. */
  readonly ringDash = computed(() => `${(this.progressPct() / 100) * 94.25} 94.25`);
  readonly progressPct = computed(() => Math.min(100, Math.max(0, (this.progress() ?? 0) * 100)));
  readonly statusText = computed(() => (this.tone() === 'normal' ? null : this.status() ?? (this.tone() === 'critical' ? 'Needs attention' : 'Watch')));
  readonly statusCls = computed(() => ({ normal: '', warning: 'text-amber-ink', critical: 'text-critical' })[this.tone()]);
  readonly barCls = computed(() => ({ normal: 'bg-brand', warning: 'bg-amber', critical: 'bg-critical' })[this.tone()]);
  /** What the metric is about → chip colour + icon, so colour tells the user the kind of number at a glance. */
  readonly kind = computed(() => KPI_KINDS[this.accent() ?? kindFor(this.label())]);
  /** Status colour on the figure itself: amber when below threshold, red when critical. */
  readonly figureCls = computed(() => ({ normal: '', warning: '!text-amber-ink', critical: '!text-critical' })[this.tone()]);
  readonly deltaCls = computed(() => ({ up: 'text-ok', down: 'text-critical', neutral: 'text-muted' })[this.deltaTone()]);
}
