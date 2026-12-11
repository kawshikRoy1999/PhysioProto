import { ChangeDetectionStrategy, Component, computed, input, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { IconComponent } from './icon.component';
import { SourceLogoComponent, hasSourceLogo } from './source-logo.component';

/** Proposed source-system label (conceptual ownership; never implies a live connection). */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-source',
  imports: [IconComponent, SourceLogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex' },
  template: `
    <span class="inline-flex items-center gap-1 rounded-md border border-dashed border-line-strong bg-white px-1.5 py-0.5 text-[11.5px] font-medium text-muted whitespace-nowrap"
      [attr.title]="'Proposed source: ' + name() + ' (simulated, not connected)'">
      @if (logo()) { <pq-source-logo [name]="name()" [size]="14" /> } @else { <pq-icon name="database" [size]="11" /> } {{ name() }}
    </span>
  `,
})
export class SourceBadgeComponent {
  readonly name = input.required<string>();
  readonly logo = computed(() => hasSourceLogo(this.name()));
}
