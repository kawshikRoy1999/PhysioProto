import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { IconComponent } from './icon.component';

/**
 * Logos of the proposed source systems, bundled locally in /public/logos (no runtime network requests).
 * Taken from each vendor's own website or its official app-store listing; trademarks belong to their owners.
 * `fill` = the file is a full-bleed app icon (its own background), shown edge to edge.
 */
interface LogoFile { src: string; fill?: boolean }
const LOGOS: Record<string, LogoFile[]> = {
  'GritUp': [{ src: 'logos/gritup.png' }],
  'Tally': [{ src: 'logos/tally.png' }],
  'VALD': [{ src: 'logos/vald.png' }],
  'VO2 Master': [{ src: 'logos/vo2master.png' }],
  'OVR': [{ src: 'logos/ovr.png', fill: true }],
  'Sheets / Excel': [{ src: 'logos/google-sheets.png' }, { src: 'logos/excel.svg' }],
};

export function hasSourceLogo(name: string | null | undefined): boolean {
  return !!name && !!LOGOS[name];
}

/** Square logo tile for a source system; unknown sources (e.g. HRMS, vendor not chosen) get a neutral icon tile. */
@Component({
  selector: 'pq-source-logo',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `
    @if (files().length > 1) {
      <!-- Two products (e.g. Google Sheets / Microsoft Excel): two overlapping mini tiles. -->
      <span class="pq-logo-pair" [style.width.px]="size()" [style.height.px]="size()">
        @for (f of files(); track f.src) {
          <span class="pq-logo-tile" [style.width.px]="size() * 0.68" [style.height.px]="size() * 0.68">
            <img [src]="f.src" alt="" loading="lazy" decoding="async" />
          </span>
        }
      </span>
    } @else if (files().length === 1) {
      <span [class]="'pq-logo-tile' + (files()[0].fill ? ' pq-logo-fill' : '')" [style.width.px]="size()" [style.height.px]="size()">
        <img [src]="files()[0].src" alt="" loading="lazy" decoding="async" />
      </span>
    } @else {
      <span class="pq-logo-tile pq-logo-generic" [style.width.px]="size()" [style.height.px]="size()">
        <pq-icon [name]="genericIcon()" [size]="Math.round(size() * 0.55)" />
      </span>
    }
  `,
})
export class SourceLogoComponent {
  protected readonly Math = Math;
  readonly name = input.required<string>();
  readonly size = input(32);
  readonly files = computed(() => LOGOS[this.name()] ?? []);
  readonly genericIcon = computed(() => (this.name() === 'HRMS' ? 'users' : this.name() === 'Central platform' ? 'dashboard' : 'database'));
}
