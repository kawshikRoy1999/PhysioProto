import {
  ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, ElementRef, effect, input, output, viewChild,
} from '@angular/core';
import { IconComponent } from './icon.component';

type FluentOverlay = HTMLElement & { show(): void; hide(): void };

/** Open/close a Fluent overlay element from an `open` input, and report user dismissal (Esc, backdrop, close button). */
function bindOverlay(host: () => FluentOverlay | undefined, open: () => boolean, focusFirst: () => boolean) {
  effect(() => {
    const el = host();
    if (!el) return;
    const want = open();
    // Fluent elements upgrade asynchronously; wait until show()/hide() exist.
    customElements.whenDefined(el.localName).then(() => {
      if (want) {
        el.show();
        if (focusFirst()) setTimeout(() => {
          const f = el.querySelector<HTMLElement>('fluent-text-input:not([disabled]), input:not([disabled]), fluent-textarea, textarea, fluent-dropdown:not([disabled])');
          f?.focus();
        }, 150);
      } else el.hide();
    });
  });
}

/**
 * Side drawer — Fluent UI `<fluent-drawer>` (OverlayDrawer, modal, from the end edge) with `<fluent-drawer-body>`:
 * title slot, close button, scrolling body, sticky footer `[drawer-footer]` for actions.
 * The native <dialog> underneath traps focus, closes on Esc, and restores focus on close.
 */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-drawer',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fluent-drawer #el type="modal" position="end" [attr.size]="wide() ? 'large' : 'medium'" [attr.aria-labelledby]="id + '-t'"
      (toggle)="onToggle($event)" class="pq-drawer">
      <fluent-drawer-body>
        <div slot="title" class="flex min-w-0 gap-3">
          <ng-content select="[drawer-mark]" />
          <div class="min-w-0">
            @if (eyebrow()) { <p class="pq-eyebrow">{{ eyebrow() }}</p> }
            <h2 [id]="id + '-t'" class="pq-overlay-title">{{ title() }}</h2>
            @if (subtitle()) { <p class="pq-overlay-desc">{{ subtitle() }}</p> }
          </div>
        </div>
        <fluent-button slot="close" appearance="transparent" icon-only aria-label="Close panel" (click)="closed.emit()"><pq-icon name="x" [size]="20" /></fluent-button>
        <ng-content />
        <div slot="footer" class="w-full"><ng-content select="[drawer-footer]" /></div>
      </fluent-drawer-body>
    </fluent-drawer>
  `,
})
export class DrawerComponent {
  readonly open = input(false);
  readonly title = input('');
  readonly subtitle = input<string | null>(null);
  readonly eyebrow = input<string | null>(null);
  readonly wide = input(false);
  /** Move focus to the first field when the drawer opens. */
  readonly focusField = input(true);
  readonly closed = output<void>();
  readonly id = `pq-drawer-${Math.random().toString(36).slice(2, 8)}`;
  private el = viewChild<ElementRef<FluentOverlay>>('el');

  constructor() { bindOverlay(() => this.el()?.nativeElement, this.open, this.focusField); }
  onToggle(e: Event) { if ((e as ToggleEvent).newState === 'closed' && this.open()) this.closed.emit(); }
}

/**
 * Dialog — Fluent UI `<fluent-dialog type="modal">` with `<fluent-dialog-body>`:
 * title + description, close button, scrolling content, actions slot `[dialog-actions]` (primary rightmost).
 * Used for short, blocking decisions; multi-field creation uses the drawer.
 */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-modal',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fluent-dialog #el type="modal" [attr.aria-labelledby]="id + '-t'" (toggle)="onToggle($event)"
      [class]="'pq-dialog ' + (size() === 'sm' ? 'pq-dialog-sm' : '')">
      <fluent-dialog-body>
        <div slot="title" class="min-w-0">
          <h2 [id]="id + '-t'" class="pq-overlay-title">{{ title() }}</h2>
          @if (description()) { <p class="pq-overlay-desc">{{ description() }}</p> }
        </div>
        <fluent-button slot="close" appearance="transparent" icon-only aria-label="Close dialog" (click)="closed.emit()"><pq-icon name="x" [size]="20" /></fluent-button>
        <ng-content />
        <div slot="action" class="w-full"><ng-content select="[dialog-actions]" /></div>
      </fluent-dialog-body>
    </fluent-dialog>
  `,
})
export class ModalComponent {
  readonly open = input(false);
  readonly title = input('');
  readonly description = input<string | null>(null);
  readonly size = input<'sm' | 'md'>('md');
  readonly closed = output<void>();
  readonly id = `pq-dialog-${Math.random().toString(36).slice(2, 8)}`;
  private el = viewChild<ElementRef<FluentOverlay>>('el');

  constructor() { bindOverlay(() => this.el()?.nativeElement, this.open, () => true); }
  onToggle(e: Event) { if ((e as ToggleEvent).newState === 'closed' && this.open()) this.closed.emit(); }
}
