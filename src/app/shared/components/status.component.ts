import { ChangeDetectionStrategy, Component, computed, input, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { IconComponent } from './icon.component';

/**
 * One colour = one meaning, everywhere in the app.
 *  - positive  (green) done, good, current
 *  - attention (amber) needs watching or a follow-up
 *  - negative  (red)   a problem: below target, missed, stopped
 *  - progress  (blue)  under way
 *  - open      (blue)  waiting to be picked up — not a warning
 *  - neutral   (slate) inactive, not started, not applicable
 */
export type StatusKind = 'positive' | 'attention' | 'negative' | 'progress' | 'neutral' | 'open';

/** Single registry of every status the prototype shows. Add new statuses here, not in templates. */
const STATUS_KIND: Record<string, StatusKind> = {
  // Department / target performance
  'On track': 'positive', 'Watch': 'attention', 'Below target': 'negative', 'No target': 'neutral',
  // Management actions
  'Open': 'open', 'In progress': 'progress', 'Completed': 'positive', 'Overdue': 'negative',
  // Priority
  'High': 'negative', 'Medium': 'attention', 'Low': 'neutral',
  // Referrals and leads
  'Converted': 'positive', 'Not converted': 'neutral', 'All referrals converted': 'positive', 'No referrals': 'neutral',
  // Programmes and appointments
  'Discontinued': 'negative', 'Attended': 'positive', 'Cancelled': 'attention', 'No-show': 'negative', 'Missed': 'negative', 'Scheduled': 'progress', 'Booked': 'progress',
  // Invoices
  'Paid': 'positive', 'Part-paid': 'attention', 'Unpaid': 'negative', 'Balance': 'attention', 'Past due': 'negative', 'Not due yet': 'neutral',
  // Scorecards, reassessments and reviews
  'Met': 'positive', 'Close': 'attention', 'Below': 'negative', 'No data': 'neutral', 'Due soon': 'attention', 'Planned': 'progress',
  'Practitioner approved': 'positive', 'Awaiting practitioner review': 'attention', 'Not assigned': 'neutral', 'Running': 'progress',
  // Data quality
  'In review': 'progress', 'Resolved': 'positive', 'Matches': 'positive', 'Differs': 'negative',
  // Data sources
  'Simulated current': 'positive', 'Simulated delayed': 'attention', 'Not connected': 'neutral', 'Prototype only': 'progress',
  // Alert severities
  'Critical': 'negative', 'Attention': 'attention', 'Info': 'progress',
};

export function statusKind(status: string | null | undefined): StatusKind {
  return (status && STATUS_KIND[status]) || 'neutral';
}

const STYLE: Record<StatusKind, { pill: string; dot: string }> = {
  positive: { pill: 'bg-[#e9f5ee] text-[#17663a] ring-[#1d7a46]/20', dot: 'bg-[#1d7a46]' },
  attention: { pill: 'bg-[#fdf6e0] text-[#775000] ring-[#b98200]/25', dot: 'bg-[#b98200]' },
  negative: { pill: 'bg-[#fdecea] text-[#a11f15] ring-[#b42318]/20', dot: 'bg-[#b42318]' },
  progress: { pill: 'bg-[#eaf1fb] text-[#1f4f8f] ring-[#2f6fb5]/20', dot: 'bg-[#2f6fb5]' },
  neutral: { pill: 'bg-[#f1f1f1] text-[#525050] ring-[#626060]/20', dot: 'bg-[#949292]' },
  open: { pill: 'bg-[#eaf1fb] text-[#1f4f8f] ring-[#2f6fb5]/20', dot: 'bg-[#2f6fb5]' },
};

/**
 * Status badge: status icon + text on a soft tint with a hairline edge (Fluent 4px corners). The text always names the status,
 * so colour is never the only signal (WCAG 1.4.1).
 *   <pq-status status="Below target" />
 *   <pq-status status="Open" label="2 open referrals → Performance Lab" />   (custom text, same colour)
 */
/** Each kind has its own Fluent status icon (filled), so the badge reads by shape as well as colour. */
const KIND_ICON: Record<StatusKind, string> = {
  positive: 'check-circle', attention: 'alert', negative: 'critical', progress: 'sync', neutral: 'info', open: 'circle',
};

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-status',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex align-middle' },
  template: `
    @if (plain()) {
      <span class="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] text-ink"><span [class]="'size-2 shrink-0 rounded-full ' + style().dot" aria-hidden="true"></span>{{ label() || status() }}</span>
    } @else {
      <span [class]="'pq-badge pq-badge-' + resolved() + (size() === 'sm' ? ' pq-badge-sm' : '')">
        <pq-icon [name]="icon()" [filled]="true" [size]="size() === 'sm' ? 12 : 14" />{{ label() || status() }}
      </span>
    }
  `,
})
export class StatusComponent {
  /** The status value; decides the colour through the registry. */
  readonly status = input<string>('');
  /** Optional display text when it should differ from the status value. */
  readonly label = input<string>('');
  /** Override the registry (for one-off composite labels). */
  readonly kind = input<StatusKind | null>(null);
  readonly size = input<'sm' | 'md'>('md');
  /** Dot + text without a badge (priority, secondary facts). */
  readonly plain = input(false);
  readonly resolved = computed(() => this.kind() ?? statusKind(this.status()));
  readonly style = computed(() => STYLE[this.kind() ?? statusKind(this.status())]);
  /** Status icon: colour is never the only cue. */
  readonly icon = computed(() => KIND_ICON[this.resolved()]);
}
