import {
  afterNextRender, afterRenderEffect, ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, ElementRef, computed, forwardRef, input, model, signal, viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { IconComponent } from './icon.component';

export interface SelectOption<T = unknown> {
  value: T;
  label: string;
  /** Options sharing a group are listed under that heading, in the order given. */
  group?: string;
  /** Secondary text shown under the label in the list (e.g. role · site). */
  hint?: string;
  disabled?: boolean;
}

let nextId = 0;
type FluentOption = HTMLElement & { selected: boolean; disabled: boolean };
type FluentDropdown = HTMLElement & { value: string | null; disabled?: boolean; open?: boolean; activeIndex: number };

/** A list this long gets a search field. Shorter lists can be read at a glance. */
const SEARCH_FROM = 7;
/** Lower case and without accents, so "jose" finds "José". */
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Dropdown used everywhere — Fluent UI `<fluent-dropdown>` + `<fluent-listbox>` + `<fluent-option>`.
 * Fluent supplies the keyboard model (arrows, Home/End, typeahead, Enter, Esc), the popover and the styling.
 * Lists of seven or more options get a search field on top: it looks in the label, the hint and the group, in any word order.
 * Values can be any type: options carry their index, and the component maps back to the real value.
 * Works with `[(value)]` / `(valueChange)` or with `ngModel` / reactive forms.
 */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-select',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelectComponent), multi: true }],
  host: { class: 'relative block min-w-0' },
  template: `
    <fluent-dropdown #dd [id]="inputId() || baseId" class="pq-dropdown w-full" [attr.size]="size() === 'sm' ? 'small' : 'medium'"
      [attr.placeholder]="placeholder()" [attr.aria-label]="ariaLabel() || null" [attr.title]="title() || null"
      [attr.aria-describedby]="describedBy() || null" [attr.aria-invalid]="invalid() ? 'true' : null"
      [class.pq-invalid]="invalid()" [attr.disabled]="isDisabled() ? '' : null"
      (change)="onPick()" (focusout)="onTouched()" (pointerover)="tipIfCut()" (focusin)="tipIfCut()">
      @if (icon()) { <pq-icon slot="control-start" class="hidden" [name]="icon()!" [size]="16" /> }
      <fluent-listbox #list class="menu-scroll pq-listbox" [class.has-search]="searchable()" (toggle)="onToggle($event)">
        @if (searchable()) {
          <div class="pq-search" role="presentation" (mousedown)="$event.stopPropagation()" (click)="$event.stopPropagation()">
            <pq-icon name="search" [size]="16" />
            <input #search type="text" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-autocomplete="list" [attr.aria-controls]="list.id || null"
              [attr.aria-label]="'Search ' + (ariaLabel() || 'this list')" placeholder="Search" [value]="query()"
              (input)="onSearch($event)" (change)="$event.stopPropagation()" (keydown)="onSearchKey($event)" />
            @if (query()) { <button type="button" tabindex="-1" aria-label="Clear search" (click)="query.set(''); search.focus()"><pq-icon name="x" [size]="14" /></button> }
          </div>
          <p class="pq-nomatch" [class.is-on]="!found()" role="status">{{ found() ? '' : 'Nothing matches “' + query().trim() + '”.' }}</p>
        }
        @for (o of options(); track $index; let i = $index) {
          @if (o.group && (i === 0 || options()[i - 1].group !== o.group)) {
            <div class="pq-optgroup" role="presentation" [class.pq-off]="!groupHit(o.group)">{{ o.group }}</div>
          }
          <fluent-option [class.pq-off]="!hits()[i]" [attr.value]="'o' + i" [selected]="isSelected(o)" [attr.disabled]="o.disabled ? '' : null">
            {{ o.label }}
            @if (o.hint) { <span slot="description">{{ o.hint }}</span> }
          </fluent-option>
        }
      </fluent-listbox>
    </fluent-dropdown>
  `,
})
export class SelectComponent<T = unknown> implements ControlValueAccessor {
  readonly options = input<SelectOption<T>[]>([]);
  readonly value = model<T | null>(null);
  readonly placeholder = input('Select…');
  readonly icon = input<string | null>(null);
  readonly ariaLabel = input<string>('');
  readonly inputId = input<string>('');
  readonly describedBy = input<string | null>('');
  readonly title = input<string | null>('');
  readonly invalid = input(false);
  readonly disabled = input(false);
  readonly size = input<'sm' | 'md'>('md');

  readonly baseId = `pq-select-${nextId++}`;
  private readonly formDisabled = signal(false);
  readonly isDisabled = computed(() => this.disabled() || this.formDisabled());
  /** Selection is driven declaratively through each option's `selected` property. */
  readonly selected = computed(() => this.options().find(o => this.same(o.value, this.value())) ?? null);
  private dd = viewChild.required<ElementRef<FluentDropdown>>('dd');
  private onChange: (v: T | null) => void = () => {};
  onTouched: () => void = () => {};

  /* ---------- Search ---------- */
  readonly searchable = computed(() => this.options().length >= SEARCH_FROM);
  readonly query = signal('');
  private readonly haystack = computed(() => this.options().map(o => plain(`${o.label} ${o.hint ?? ''} ${o.group ?? ''}`)));
  readonly hits = computed(() => { const words = plain(this.query()).split(/\s+/).filter(Boolean); return this.haystack().map(h => words.every(w => h.includes(w))); });
  readonly found = computed(() => this.hits().some(Boolean));
  groupHit(g: string) { return this.options().some((o, i) => o.group === g && this.hits()[i]); }
  private list = viewChild.required<ElementRef<HTMLElement>>('list');
  private search = viewChild<ElementRef<HTMLInputElement>>('search');

  constructor() {
    // Capture phase, before Fluent's own typeahead sees the key. Angular templates cannot ask for that.
    afterNextRender(() => this.dd().nativeElement.addEventListener('keydown', e => this.onType(e), true));
    // Fluent moves through the enabled options only, so a filtered-out option is switched off as well as hidden.
    afterRenderEffect(() => {
      const hits = this.hits(), opts = this.options(), off = this.isDisabled();
      if (!this.searchable()) return;
      const dd = this.dd().nativeElement;
      this.optionEls().forEach((el, i) => { el.disabled = off || !hits[i] || !!opts[i]?.disabled; el.removeAttribute('active'); });
      if (!dd.open || !this.query()) return;
      dd.activeIndex = -1;
      dd.activeIndex = this.found() ? 0 : -1; // Enter takes the first match
      this.pointAtActive();
    });
  }
  private optionEls() { return [...this.list().nativeElement.querySelectorAll<FluentOption>('fluent-option')]; }
  private pointAtActive() {
    const el = this.optionEls().find(x => x.hasAttribute('active')), box = this.search()?.nativeElement;
    if (el?.id) box?.setAttribute('aria-activedescendant', el.id); else box?.removeAttribute('aria-activedescendant');
  }

  onToggle(e: Event) {
    const list = this.list().nativeElement;
    if (e.target !== list || !this.searchable()) return;
    if (list.matches(':popover-open')) { // the event comes late: by now the list may be open again
      // On a touch screen the keyboard would cover the list, so there the field waits for a tap.
      if (matchMedia('(pointer: fine)').matches || this.query()) this.search()?.nativeElement.focus({ preventScroll: true });
    } else { this.query.set(''); list.style.width = list.style.height = ''; }
  }
  /** Typing on the closed (or just opened) dropdown starts a search. */
  onType(k: KeyboardEvent) {
    if (!this.searchable() || this.isDisabled() || k.target === this.search()?.nativeElement) return;
    if (k.key.length !== 1 || k.key === ' ' || k.ctrlKey || k.metaKey || k.altKey) return;
    k.preventDefault(); k.stopImmediatePropagation();
    this.hold();
    this.query.set(this.query() + k.key);
    const list = this.list().nativeElement, box = this.search()!.nativeElement;
    if (!list.matches(':popover-open')) list.showPopover();
    box.value = this.query(); // now, not at the next render: the next key goes straight into the field
    box.focus({ preventScroll: true });
  }
  onSearch(e: Event) { e.stopPropagation(); this.hold(); this.query.set((e.target as HTMLInputElement).value); }
  /** Keep the size of the list while it is filtered, so it does not shrink or jump to the other side of the field. */
  private hold() {
    const list = this.list().nativeElement;
    if (!list.matches(':popover-open') || list.style.width) return;
    list.style.width = `${list.offsetWidth}px`;
    if (list.getBoundingClientRect().top < this.dd().nativeElement.getBoundingClientRect().top) list.style.height = `${list.offsetHeight}px`;
  }
  onSearchKey(e: KeyboardEvent) {
    const dd = this.dd().nativeElement, list = this.list().nativeElement;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (this.found()) setTimeout(() => this.pointAtActive()); else e.stopPropagation(); return; } // Fluent moves the highlight
    if (e.key === 'Enter' && this.found() && dd.activeIndex >= 0) { dd.focus(); return; } // Fluent picks the highlighted option
    e.stopPropagation();
    if (e.key === 'Enter') e.preventDefault();
    if (e.key === 'Escape') { e.preventDefault(); if (this.query()) this.query.set(''); else { dd.focus(); list.hidePopover(); } }
    if (e.key === 'Tab') { dd.focus(); list.hidePopover(); }
  }

  isSelected(o: SelectOption<T>) { return this.same(o.value, this.value()); }
  private same(a: unknown, b: unknown) { return a === b || ((a === null || a === undefined || a === '') && (b === null || b === undefined || b === '')); }

  onPick() {
    const v = this.dd().nativeElement.value;
    const o = v ? this.options()[+v.slice(1)] : undefined;
    if (this.searchable() && o) this.optionEls().forEach((el, i) => (el.selected = this.options()[i] === o)); // also clears a choice that the search had hidden
    if (!o || this.same(o.value, this.value())) return;
    this.value.set(o.value);
    this.onChange(o.value);
  }

  /** The chosen value stays on one line (ellipsis); when it is cut off, show the full label as a tooltip.
   *  Runs before the global tooltip host's document listener, so the tip is in place when it looks. */
  tipIfCut() {
    const dd = this.dd().nativeElement;
    const btn = dd.querySelector<HTMLElement>('[slot="control"]');
    const label = this.selected()?.label;
    const cut = !!btn && !!label && btn.scrollWidth > btn.clientWidth + 1;
    const tip = cut ? (this.title() ? this.title() + ': ' : '') + label : this.title();
    if (tip) dd.setAttribute('data-tip', tip); else dd.removeAttribute('data-tip');
  }

  writeValue(v: T | null) { this.value.set(v); }
  registerOnChange(fn: (v: T | null) => void) { this.onChange = fn; }
  registerOnTouched(fn: () => void) { this.onTouched = fn; }
  setDisabledState(d: boolean) { this.formDisabled.set(d); }
}
