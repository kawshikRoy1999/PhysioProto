import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, inject, input, signal, viewChild, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { IconComponent } from './icon.component';

/**
 * “How calculated” popover — documents the simplified demo KPI rule.
 * It opens in the browser's top layer, so no card can cut it off, and is placed to stay inside the window.
 */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-info',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative inline-flex' },
  template: `
    <button #btn type="button" class="rounded-full p-1 text-muted hover:text-brand hover:bg-brand-50" [attr.aria-expanded]="open()"
      [attr.aria-label]="'How calculated: ' + title()" (click)="toggle($event)">
      <pq-icon name="info" [size]="15" />
    </button>
    <div #pop popover="manual" role="dialog" [attr.aria-label]="title()" class="pq-pop fixed inset-auto m-0 w-72 max-w-[calc(100vw-16px)] cursor-default rounded-lg border border-line bg-white p-3 text-left text-[12.5px] leading-relaxed text-ink shadow-[var(--shadow-pop)]">
      <p class="font-semibold text-coal mb-1">How calculated · {{ title() }}</p>
      <p class="text-muted">{{ text() }}</p>
      <p class="mt-2 text-[11px] text-muted/90">Simplified demo rule on synthetic data — not a final accounting or clinical KPI definition.</p>
    </div>
  `,
})
export class InfoPopoverComponent {
  readonly title = input.required<string>();
  readonly text = input.required<string>();
  readonly open = signal(false);
  private btn = viewChild.required<ElementRef<HTMLElement>>('btn');
  private pop = viewChild.required<ElementRef<HTMLElement>>('pop');

  constructor() { inject(DestroyRef).onDestroy(() => this.unlisten()); }

  toggle(e: Event) { e.stopPropagation(); e.preventDefault(); if (this.open()) this.close(); else this.show(); }

  private show() {
    const pop = this.pop().nativeElement, b = this.btn().nativeElement.getBoundingClientRect(), gap = 6, edge = 8;
    this.at = { top: b.top, left: b.left };
    pop.showPopover();
    const w = pop.offsetWidth, h = pop.offsetHeight, vw = document.documentElement.clientWidth, vh = window.innerHeight;
    // Lined up with the icon's right edge, below it. Above it when there is no room below.
    const top = b.bottom + gap + h <= vh - edge ? b.bottom + gap : b.top - gap - h;
    pop.style.left = `${Math.max(edge, Math.min(b.right - w, vw - w - edge))}px`;
    pop.style.top = `${Math.max(edge, Math.min(top, vh - h - edge))}px`;
    this.open.set(true);
    document.addEventListener('click', this.outside, true);
    document.addEventListener('scroll', this.away, true);
    window.addEventListener('resize', this.away);
  }
  private close() {
    if (!this.open()) return;
    this.pop().nativeElement.hidePopover();
    this.open.set(false);
    this.unlisten();
  }
  private unlisten() {
    document.removeEventListener('click', this.outside, true);
    document.removeEventListener('scroll', this.away, true);
    window.removeEventListener('resize', this.away);
  }
  /** Capture phase: also closes when another control stops the click, such as a second info button. */
  private outside = (e: Event) => { const t = e.target as Node; if (!this.btn().nativeElement.contains(t) && !this.pop().nativeElement.contains(t)) this.close(); };
  /** Closes once the icon has really moved. A late scroll event from before the click must not close it. */
  private away = () => { const b = this.btn().nativeElement.getBoundingClientRect(); if (Math.abs(b.top - this.at.top) > 2 || Math.abs(b.left - this.at.left) > 2) this.close(); };
  private at = { top: 0, left: 0 };

  @HostListener('document:keydown.escape')
  onEsc() { this.close(); }
}
