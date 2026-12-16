import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The Business Lens mark: an open lens ring with a spark in the gap. */
@Component({
  selector: 'pq-lens-mark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" [attr.width]="size()" [attr.height]="size()" fill="none">
    <path d="M10.2 4.1A6.6 6.6 0 1 0 15.9 9.8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" />
    <circle cx="9.3" cy="10.7" r="2" fill="currentColor" />
    <path d="M15.6 1.2c.35 1.95 1.25 2.85 3.2 3.2-1.95.35-2.85 1.25-3.2 3.2-.35-1.95-1.25-2.85-3.2-3.2 1.95-.35 2.85-1.25 3.2-3.2Z" fill="currentColor" />
  </svg>`,
})
export class LensMarkComponent { readonly size = input(18); }
