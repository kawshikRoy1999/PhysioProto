import { ChangeDetectionStrategy, Component, computed, input, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { IconComponent } from './icon.component';
import { statusKind } from './status.component';

export type Tone = 'critical' | 'warning' | 'ok' | 'info' | 'neutral' | 'brand' | 'coal';

const TONES: Record<Tone, string> = {
  critical: 'bg-critical-50 text-critical border-transparent',
  warning: 'bg-amber-50 text-amber-ink border-transparent',
  ok: 'bg-ok-50 text-ok border-transparent',
  info: 'bg-[#eaf1fb] text-[#1f4f8f] border-transparent',
  brand: 'bg-brand text-white border-brand',
  coal: 'bg-coal text-white border-coal',
  neutral: 'bg-[#f1f1f1] text-muted border-transparent',
};
const FL: Record<Tone, { appearance: string; color: string }> = {
  critical: { appearance: 'tint', color: 'danger' }, warning: { appearance: 'tint', color: 'warning' },
  ok: { appearance: 'tint', color: 'success' }, info: { appearance: 'tint', color: 'brand' },
  brand: { appearance: 'filled', color: 'brand' }, coal: { appearance: 'filled', color: 'important' },
  neutral: { appearance: 'outline', color: 'informative' },
};
const ICON: Partial<Record<Tone, string>> = { critical: 'critical', warning: 'alert', ok: 'check-circle', info: 'info' };

/** Status pill — always text + icon, never colour alone. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-badge',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex' },
  template: `
    <fluent-badge [attr.appearance]="fl().appearance" [attr.color]="fl().color" shape="rounded" size="medium">
      @if (iconName()) { <pq-icon slot="start" [name]="iconName()!" [size]="13" /> }
      <ng-content />
    </fluent-badge>
  `,
})
export class BadgeComponent {
  readonly tone = input<Tone>('neutral');
  readonly icon = input<string | null | false>(null);
  readonly cls = computed(() => TONES[this.tone()]);
  readonly fl = computed(() => FL[this.tone()]);
  readonly iconName = computed(() => (this.icon() === false ? null : this.icon() || ICON[this.tone()] || null));
}

/** Map a status to a badge tone — derived from the single status registry in status.component.ts. */
export function toneFor(status: string | null | undefined): Tone {
  return ({ positive: 'ok', attention: 'warning', negative: 'critical', progress: 'info', neutral: 'neutral', open: 'info' } as const)[statusKind(status)];
}
