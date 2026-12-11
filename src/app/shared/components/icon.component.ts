import { ChangeDetectionStrategy, Component, computed, inject, input, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { FLUENT_ICONS } from './fluent-icons';

/**
 * Microsoft Fluent UI System Icons (20px grid), bundled locally — no network or icon font.
 * `filled` shows the filled variant, used for the selected navigation item as Fluent recommends.
 * To add an icon: map it in scripts-gen-icons.cjs and run `node scripts-gen-icons.cjs`.
 */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `<svg xmlns="http://www.w3.org/2000/svg" [attr.width]="size()" [attr.height]="size()" viewBox="0 0 20 20" fill="currentColor" [innerHTML]="svg()"></svg>`,
})
export class IconComponent {
  readonly name = input.required<string>();
  readonly size = input(18);
  readonly filled = input(false);
  /** Kept for API compatibility with the old stroke set; Fluent icons are filled shapes. */
  readonly stroke = input(1.9);
  private sanitizer = inject(DomSanitizer);
  // Static, local icon markup only — safe to trust.
  readonly svg = computed(() => {
    const n = this.name();
    const markup = (this.filled() && FLUENT_ICONS[n + ':f']) || FLUENT_ICONS[n] || FLUENT_ICONS['info'];
    return this.sanitizer.bypassSecurityTrustHtml(markup);
  });
}
