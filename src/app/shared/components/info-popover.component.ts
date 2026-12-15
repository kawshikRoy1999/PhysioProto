import { ChangeDetectionStrategy, Component, ElementRef, HostListener, inject, input, signal, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { IconComponent } from './icon.component';

/** “How calculated” popover — documents the simplified demo KPI rule. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-info',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative inline-flex' },
  template: `
    <button type="button" class="rounded-full p-1 text-muted hover:text-brand hover:bg-brand-50" [attr.aria-expanded]="open()"
      [attr.aria-label]="'How calculated: ' + title()" (click)="toggle($event)">
      <pq-icon name="info" [size]="15" />
    </button>
    @if (open()) {
      <div role="dialog" [attr.aria-label]="title()"
        class="pq-pop absolute right-0 top-7 z-30 w-72 rounded-lg border border-line bg-white p-3 text-left text-[12.5px] leading-relaxed text-ink shadow-[var(--shadow-pop)]">
        <p class="font-semibold text-coal mb-1">How calculated · {{ title() }}</p>
        <p class="text-muted">{{ text() }}</p>
        <p class="mt-2 text-[11px] text-muted/90">Simplified demo rule on synthetic data — not a final accounting or clinical KPI definition.</p>
      </div>
    }
  `,
})
export class InfoPopoverComponent {
  readonly title = input.required<string>();
  readonly text = input.required<string>();
  readonly open = signal(false);
  private el = inject(ElementRef);

  toggle(e: Event) { e.stopPropagation(); e.preventDefault(); this.open.set(!this.open()); }

  @HostListener('document:click', ['$event'])
  onDoc(e: Event) { if (this.open() && !this.el.nativeElement.contains(e.target)) this.open.set(false); }

  @HostListener('document:keydown.escape')
  onEsc() { this.open.set(false); }
}
