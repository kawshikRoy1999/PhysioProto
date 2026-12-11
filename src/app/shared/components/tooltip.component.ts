import { ChangeDetectionStrategy, Component, DestroyRef, NgZone, inject } from '@angular/core';

type Placement = 'top' | 'bottom' | 'right';

/**
 * App-wide themed tooltip (Fluent 2 inverted tooltip: navy surface, white 12px text, 4px radius, arrow).
 *
 * Mount once (in the shell). Any element with `data-tip="…"` gets the tooltip; plain `title="…"` attributes
 * are upgraded automatically on first hover/focus (the native title is removed so the browser's grey tooltip
 * never doubles up). Optional `data-tip-placement="right|bottom|top"`.
 *
 * - Shows after a short hover delay, or immediately on keyboard focus (:focus-visible).
 * - Hides on pointer leave, blur, scroll, click or Escape.
 * - While visible the target gets `aria-describedby` → the tooltip (role="tooltip"). An icon-only control
 *   with no accessible name receives the tip text as its aria-label.
 * - Rendered with the Popover API (top layer), so it also appears above open drawers and dialogs.
 */
@Component({
  selector: 'pq-tooltip-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
})
export class TooltipHostComponent {
  private zone = inject(NgZone);
  private el = document.createElement('div');
  private textEl = document.createElement('span');
  private arrow = document.createElement('span');
  private target: HTMLElement | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private addedDescribedBy = false;

  constructor() {
    this.el.id = 'pq-tooltip';
    this.el.className = 'pq-tooltip';
    this.el.setAttribute('role', 'tooltip');
    this.el.setAttribute('popover', 'manual');
    this.arrow.className = 'pq-tooltip-arrow';
    this.el.append(this.textEl, this.arrow);
    document.body.appendChild(this.el);

    const on = <K extends keyof DocumentEventMap>(type: K, fn: (e: DocumentEventMap[K]) => void, capture = false) => {
      document.addEventListener(type, fn as EventListener, { capture, passive: true });
      return () => document.removeEventListener(type, fn as EventListener, { capture } as EventListenerOptions);
    };
    const offs: (() => void)[] = [];
    this.zone.runOutsideAngular(() => {
      offs.push(
        on('pointerover', e => this.enter(e.target, false)),
        on('pointerout', e => { if (this.target && !this.target.contains(e.relatedTarget as Node)) this.hide(); }),
        on('focusin', e => this.enter(e.target, true)),
        on('focusout', () => this.hide()),
        on('pointerdown', () => this.hide(), true),
        on('scroll', () => this.hide(), true),
        on('keydown', e => { if (e.key === 'Escape') this.hide(); }),
      );
    });
    inject(DestroyRef).onDestroy(() => { offs.forEach(f => f()); this.hide(); this.el.remove(); });
  }

  private find(node: EventTarget | null): HTMLElement | null {
    if (!(node instanceof Element)) return null;
    const el = node.closest<HTMLElement>('[data-tip], [title]');
    if (!el || el === document.documentElement || el === document.body || el.closest('#pq-tooltip')) return null;
    // Upgrade a native title to a themed tip once.
    const title = el.getAttribute('title');
    if (title !== null) {
      el.removeAttribute('title');
      if (title.trim()) {
        el.setAttribute('data-tip', title);
        const hasName = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || (el.textContent ?? '').trim();
        if (!hasName) el.setAttribute('aria-label', title);
      }
    }
    return el.getAttribute('data-tip')?.trim() ? el : null;
  }

  private enter(node: EventTarget | null, viaFocus: boolean) {
    const el = this.find(node);
    if (!el) return;
    if (viaFocus && !el.matches(':focus-visible')) return;
    if (el === this.target && this.el.matches(':popover-open')) return;
    this.hide();
    this.target = el;
    this.timer = setTimeout(() => this.show(el), viaFocus ? 0 : 380);
  }

  private show(el: HTMLElement) {
    if (!el.isConnected || this.target !== el) return;
    const text = el.getAttribute('data-tip') ?? '';
    if (!text.trim()) return;
    this.textEl.textContent = text;
    try { this.el.showPopover(); } catch { this.el.style.display = 'block'; }

    const r = el.getBoundingClientRect();
    const t = this.el.getBoundingClientRect();
    const gap = 8, vw = window.innerWidth, vh = window.innerHeight;
    let place = (el.getAttribute('data-tip-placement') as Placement) || 'top';
    if (place === 'right' && r.right + gap + t.width > vw - 8) place = 'top';
    if (place === 'top' && r.top - gap - t.height < 8) place = 'bottom';
    if (place === 'bottom' && r.bottom + gap + t.height > vh - 8) place = 'top';

    let left: number, top: number;
    if (place === 'right') {
      left = r.right + gap;
      top = Math.min(Math.max(8, r.top + r.height / 2 - t.height / 2), vh - t.height - 8);
    } else {
      left = Math.min(Math.max(8, r.left + r.width / 2 - t.width / 2), vw - t.width - 8);
      top = place === 'top' ? r.top - gap - t.height : r.bottom + gap;
    }
    this.el.dataset['placement'] = place;
    this.el.style.left = `${Math.round(left)}px`;
    this.el.style.top = `${Math.round(top)}px`;
    // Arrow points at the target's centre even when the bubble is clamped to the viewport edge.
    if (place === 'right') this.arrow.style.cssText = `top:${Math.round(r.top + r.height / 2 - top)}px`;
    else this.arrow.style.cssText = `left:${Math.round(Math.min(Math.max(10, r.left + r.width / 2 - left), t.width - 10))}px`;
    this.el.classList.add('is-visible');

    const ids = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
    if (!ids.includes('pq-tooltip')) { el.setAttribute('aria-describedby', [...ids, 'pq-tooltip'].join(' ')); this.addedDescribedBy = true; }
  }

  private hide() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (this.target && this.addedDescribedBy) {
      const ids = (this.target.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(i => i && i !== 'pq-tooltip');
      if (ids.length) this.target.setAttribute('aria-describedby', ids.join(' ')); else this.target.removeAttribute('aria-describedby');
    }
    this.addedDescribedBy = false;
    this.target = null;
    this.el.classList.remove('is-visible');
    try { if (this.el.matches(':popover-open')) this.el.hidePopover(); } catch { this.el.style.display = 'none'; }
  }
}
