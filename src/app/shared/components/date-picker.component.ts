import {
  ChangeDetectionStrategy, Component, ElementRef, HostListener, Injector, afterNextRender, computed, forwardRef, inject, input, model, signal, viewChild, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { formatDate } from '../../core/utils/format';
import { IconComponent } from './icon.component';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = [['Mo', 'Monday'], ['Tu', 'Tuesday'], ['We', 'Wednesday'], ['Th', 'Thursday'], ['Fr', 'Friday'], ['Sa', 'Saturday'], ['Su', 'Sunday']];

/** ISO yyyy-mm-dd helpers on UTC dates, so no time zone can shift a day. */
const toIso = (d: Date) => d.toISOString().slice(0, 10);
const fromIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const addDays = (s: string, n: number) => { const d = fromIso(s); d.setUTCDate(d.getUTCDate() + n); return toIso(d); };
const addMonths = (s: string, n: number) => {
  const d = fromIso(s), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return toIso(d);
};
const isIso = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

let nextId = 0;

/**
 * Theme-matched date picker used instead of <input type="date">.
 * Value is an ISO date string (yyyy-mm-dd) or '' — the same shape the native input produced.
 * Keyboard (in the calendar): ←/→ day, ↑/↓ week, Home/End start/end of week, PageUp/PageDown month
 * (+Shift: year), Enter/Space pick, Esc close. Works with `[(value)]` or `ngModel`.
 */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-date-picker',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DatePickerComponent), multi: true }],
  host: { class: 'relative block min-w-0' },
  template: `
    <button #trigger type="button" [id]="inputId() || baseId + '-btn'"
      class="control flex h-9 items-center gap-2 px-3 text-left text-[13px]"
      aria-haspopup="dialog" [attr.aria-expanded]="open()" [attr.aria-controls]="baseId + '-cal'"
      [attr.aria-invalid]="invalid() || null" [attr.aria-describedby]="describedBy() || null" [disabled]="isDisabled()"
      (click)="toggle()" (keydown)="onTriggerKey($event)">
      <span class="shrink-0 text-muted"><pq-icon name="calendar" [size]="15" /></span>
      <span [class]="'min-w-0 flex-1 truncate ' + (value() ? 'font-medium tnum' : 'text-muted')">{{ value() ? label(value()!) : placeholder() }}</span>
      <span [class]="'shrink-0 text-muted transition-transform ' + (open() ? 'rotate-180' : '')"><pq-icon name="chevron-down" [size]="16" /></span>
    </button>

    @if (open()) {
      <div #pop popover="manual" [id]="baseId + '-cal'" role="dialog" aria-modal="false" [attr.aria-label]="'Choose date, ' + monthLabel()"
        class="pq-pop fixed inset-auto m-0 overflow-visible z-[70] w-[300px] rounded-[8px] border border-[#e5e5e5] bg-white p-3 shadow-[0_8px_16px_rgb(11_11_12/0.14),0_0_2px_rgb(11_11_12/0.12)]"
        [style.top.px]="pos().top" [style.bottom.px]="pos().bottom" [style.left.px]="pos().left" (focusout)="onFocusOut($event)">
        <div class="mb-2 flex items-center justify-between">
          <button type="button" class="grid size-8 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-coal disabled:opacity-40 disabled:hover:bg-transparent"
            (click)="shiftMonth(-1)" [disabled]="!canPrev()" aria-label="Previous month"><pq-icon name="chevron-left" [size]="16" /></button>
          <p class="text-[13px] font-semibold text-coal" aria-live="polite">{{ monthLabel() }}</p>
          <button type="button" class="grid size-8 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-coal disabled:opacity-40 disabled:hover:bg-transparent"
            (click)="shiftMonth(1)" [disabled]="!canNext()" aria-label="Next month"><pq-icon name="chevron-right" [size]="16" /></button>
        </div>

        <table role="grid" class="w-full border-collapse text-center" [attr.aria-label]="monthLabel()" (keydown)="onGridKey($event)">
          <thead>
            <tr>@for (w of weekdays; track w[0]) { <th scope="col" class="pb-1 text-[11.5px] font-semibold text-muted" [attr.abbr]="w[1]">{{ w[0] }}</th> }</tr>
          </thead>
          <tbody>
            @for (week of weeks(); track $index) {
              <tr>
                @for (d of week; track d.iso) {
                  <td class="p-0.5" role="gridcell" [attr.aria-selected]="d.iso === value()">
                    <button type="button" [attr.data-iso]="d.iso" [attr.tabindex]="d.iso === focused() ? 0 : -1"
                      [disabled]="d.disabled" [attr.aria-label]="ariaDay(d.iso)" [attr.aria-current]="d.iso === today() ? 'date' : null"
                      [class]="'grid size-8 w-full place-items-center rounded-[4px] text-[13px] tnum transition-colors ' + dayCls(d)"
                      (click)="pick(d.iso)">{{ d.day }}</button>
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>

        <div class="mt-2 flex items-center justify-between border-t border-line pt-2.5">
          <button type="button" class="text-[12.5px] font-medium text-brand-600 hover:underline underline-offset-2 disabled:text-muted disabled:no-underline"
            (click)="pick(today())" [disabled]="!allowed(today())">Today ({{ short(today()) }})</button>
          @if (value() && !required()) {
            <button type="button" class="text-[12.5px] font-medium text-muted hover:text-coal" (click)="clear()">Clear</button>
          }
        </div>
      </div>
    }
  `,
})
export class DatePickerComponent implements ControlValueAccessor {
  readonly value = model<string>('');
  /** Earliest / latest selectable ISO date (inclusive). */
  readonly min = input<string | null>(null);
  readonly max = input<string | null>(null);
  /** "Today" for the Today shortcut and highlight — the demo's snapshot date, not the machine clock. */
  readonly today = input<string>(toIso(new Date()));
  readonly placeholder = input('Choose a date');
  readonly inputId = input<string>('');
  readonly describedBy = input<string | null>('');
  readonly invalid = input(false);
  readonly disabled = input(false);
  readonly required = input(false);

  readonly baseId = `pq-date-${nextId++}`;
  readonly weekdays = WEEKDAYS;
  readonly open = signal(false);
  /** First day of the month on screen. */
  readonly view = signal(toIso(new Date()).slice(0, 8) + '01');
  /** Day that holds keyboard focus inside the grid. */
  readonly focused = signal('');
  readonly pos = signal<{ top: number | null; bottom: number | null; left: number }>({ top: 0, bottom: null, left: 0 });
  private readonly formDisabled = signal(false);
  readonly isDisabled = computed(() => this.disabled() || this.formDisabled());

  readonly monthLabel = computed(() => { const d = fromIso(this.view()); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; });
  readonly canPrev = computed(() => !this.min() || addDays(this.view(), -1) >= this.min()!);
  readonly canNext = computed(() => !this.max() || addMonths(this.view(), 1) <= this.max()!);

  /** Six Monday-first weeks covering the month on screen. */
  readonly weeks = computed(() => {
    const first = fromIso(this.view());
    const offset = (first.getUTCDay() + 6) % 7;
    const start = addDays(this.view(), -offset);
    const month = first.getUTCMonth();
    return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, i) => {
      const iso = addDays(start, w * 7 + i), d = fromIso(iso);
      return { iso, day: d.getUTCDate(), inMonth: d.getUTCMonth() === month, disabled: !this.allowed(iso) };
    }));
  });

  private trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private pop = viewChild<ElementRef<HTMLElement>>('pop');
  private onChange: (v: string) => void = () => {};
  private onTouched: () => void = () => {};

  constructor(private host: ElementRef<HTMLElement>) {}

  label(iso: string) { return formatDate(iso); }
  short(iso: string) { return formatDate(iso).split(' ').slice(0, 2).join(' '); }
  ariaDay(iso: string) {
    const d = fromIso(iso);
    return `${WEEKDAYS[(d.getUTCDay() + 6) % 7][1]}, ${formatDate(iso)}` + (iso === this.today() ? ' (today)' : '') + (this.allowed(iso) ? '' : ', not available');
  }
  allowed(iso: string) { return (!this.min() || iso >= this.min()!) && (!this.max() || iso <= this.max()!); }

  dayCls(d: { iso: string; inMonth: boolean; disabled: boolean }) {
    if (d.iso === this.value()) return 'bg-brand font-semibold text-white hover:bg-brand-600';
    if (d.disabled) return 'cursor-not-allowed text-muted/40 line-through decoration-muted/30';
    const today = d.iso === this.today() ? ' font-semibold text-brand-600 shadow-[inset_0_0_0_1.5px_var(--color-brand)]' : '';
    return (d.inMonth ? 'text-ink' : 'text-muted/60') + ' hover:bg-brand-50 hover:text-coal' + today;
  }

  toggle() { this.open() ? this.close(true) : this.show(); }

  show() {
    if (this.isDisabled()) return;
    const start = isIso(this.value()) ? this.value() : this.clamp(this.today());
    this.view.set(start.slice(0, 8) + '01');
    this.focused.set(start);
    this.trigger().nativeElement.scrollIntoView({ block: 'nearest' });
    this.place();
    this.open.set(true);
    document.addEventListener('scroll', this.onAnyScroll, true);
    this.correctPlacement();
    this.focusDay();
  }

  /**
   * Show the calendar in the browser top layer (Popover API). Inside the Fluent drawer/dialog a transformed,
   * scrolling ancestor would otherwise become the reference box for position: fixed — the popup then lands
   * in the wrong place, gets clipped, and scrolls the panel. In the top layer it is always viewport-positioned.
   */
  private correctPlacement() {
    afterNextRender(() => {
      const el = this.pop()?.nativeElement as (HTMLElement & { showPopover?: () => void }) | undefined;
      try { el?.showPopover?.(); } catch { /* already open or unsupported: stays inline, still fixed */ }
    }, { injector: this.injector });
  }

  close(refocus = false) {
    if (!this.open()) return;
    document.removeEventListener('scroll', this.onAnyScroll, true);
    this.open.set(false);
    this.onTouched();
    if (refocus) this.trigger().nativeElement.focus({ preventScroll: true });
  }

  pick(iso: string) {
    if (!this.allowed(iso)) return;
    if (iso !== this.value()) { this.value.set(iso); this.onChange(iso); }
    this.close(true);
  }

  clear() { this.value.set(''); this.onChange(''); this.close(true); }

  shiftMonth(n: number) {
    const v = addMonths(this.view(), n);
    this.view.set(v);
    this.focused.set(this.clamp(addMonths(this.focused() || v, n)));
  }

  private clamp(iso: string) {
    if (this.min() && iso < this.min()!) return this.min()!;
    if (this.max() && iso > this.max()!) return this.max()!;
    return iso;
  }

  onTriggerKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); this.show(); }
    else if (e.key === 'Escape' && this.open()) { e.preventDefault(); e.stopPropagation(); this.close(); }
  }

  onGridKey(e: KeyboardEvent) {
    const f = this.focused() || this.today();
    const dow = (fromIso(f).getUTCDay() + 6) % 7;
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(f, -1), ArrowRight: () => addDays(f, 1),
      ArrowUp: () => addDays(f, -7), ArrowDown: () => addDays(f, 7),
      Home: () => addDays(f, -dow), End: () => addDays(f, 6 - dow),
      PageUp: () => addMonths(f, e.shiftKey ? -12 : -1), PageDown: () => addMonths(f, e.shiftKey ? 12 : 1),
    };
    if (moves[e.key]) {
      e.preventDefault();
      const next = this.clamp(moves[e.key]());
      this.focused.set(next);
      this.view.set(next.slice(0, 8) + '01');
      this.focusDay();
    } else if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation(); this.close(true);
    }
  }

  /** Move DOM focus to the focused day once the grid has re-rendered. */
  private injector = inject(Injector);
  private focusDay() {
    const go = () => this.pop()?.nativeElement.querySelector<HTMLElement>(`[data-iso="${this.focused()}"]`)?.focus({ preventScroll: true });
    afterNextRender(go, { injector: this.injector });
  }

  /** The popup is viewport-positioned; if the page or panel scrolls under it, close rather than float detached. */
  private onAnyScroll = (e: Event) => {
    if (this.pop()?.nativeElement.contains(e.target as Node)) return;
    this.close();
  };

  onFocusOut(e: FocusEvent) {
    const to = e.relatedTarget as Node | null;
    if (to && !this.host.nativeElement.contains(to)) this.close();
  }

  private place() {
    const r = this.trigger().nativeElement.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight, h = 380;
    const up = vh - r.bottom < h && r.top > vh - r.bottom;
    this.pos.set({ top: up ? null : r.bottom + 6, bottom: up ? vh - r.top + 6 : null, left: Math.max(8, Math.min(r.left, vw - 300 - 8)) });
  }

  @HostListener('document:pointerdown', ['$event'])
  onDocPointer(e: PointerEvent) { if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.close(); }

  @HostListener('window:resize')
  onResize() { if (this.open()) this.close(); }

  // ControlValueAccessor
  writeValue(v: string | null) { this.value.set(isIso(v) ? v : ''); }
  registerOnChange(fn: (v: string) => void) { this.onChange = fn; }
  registerOnTouched(fn: () => void) { this.onTouched = fn; }
  setDisabledState(d: boolean) { this.formDisabled.set(d); }
}
