import {
  ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, ElementRef, computed, forwardRef, input, model, signal, viewChild,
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
type FluentDropdown = HTMLElement & { value: string | null; disabled?: boolean };

/**
 * Dropdown used everywhere — Fluent UI `<fluent-dropdown>` + `<fluent-listbox>` + `<fluent-option>`.
 * Fluent supplies the keyboard model (arrows, Home/End, typeahead, Enter, Esc), the popover and the styling.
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
      <fluent-listbox class="menu-scroll pq-listbox">
        @for (o of options(); track $index; let i = $index) {
          @if (o.group && (i === 0 || options()[i - 1].group !== o.group)) {
            <div class="pq-optgroup" role="presentation">{{ o.group }}</div>
          }
          <fluent-option [attr.value]="'o' + i" [selected]="isSelected(o)" [attr.disabled]="o.disabled ? '' : null">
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

  isSelected(o: SelectOption<T>) { return this.same(o.value, this.value()); }
  private same(a: unknown, b: unknown) { return a === b || ((a === null || a === undefined || a === '') && (b === null || b === undefined || b === '')); }

  onPick() {
    const v = this.dd().nativeElement.value;
    const o = v ? this.options()[+v.slice(1)] : undefined;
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
