import { Directive, ElementRef, forwardRef, inject } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

/**
 * ngModel / reactive-forms bridge for Fluent UI Web Components.
 * Text input, textarea, dropdown and radio group expose `.value` and fire `input` / `change`;
 * switch exposes `.checked`.
 */
@Directive({
  selector: 'fluent-text-input[ngModel],fluent-textarea[ngModel],fluent-dropdown[ngModel],fluent-radio-group[ngModel],fluent-switch[ngModel]',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => FluentValueAccessor), multi: true }],
  host: { '(input)': 'emit()', '(change)': 'emit()', '(focusout)': 'touched()' },
})
export class FluentValueAccessor implements ControlValueAccessor {
  private readonly el = inject<ElementRef<HTMLElement & { value?: string; checked?: boolean; disabled?: boolean }>>(ElementRef).nativeElement;
  private onChange: (v: unknown) => void = () => {};
  private onTouched: () => void = () => {};
  private get isSwitch() { return this.el.tagName === 'FLUENT-SWITCH'; }

  writeValue(v: unknown): void {
    const apply = () => {
      if (this.isSwitch) this.el.checked = !!v;
      else if (this.el.tagName === 'FLUENT-DROPDOWN') this.selectOption(v == null ? '' : String(v));
      else this.el.value = v == null ? '' : String(v);
    };
    apply();
    // Dropdown options may render after the first write; apply again once they exist.
    queueMicrotask(apply);
    setTimeout(apply);
  }
  private selectOption(v: string) {
    const opts = Array.from(this.el.querySelectorAll('fluent-option')) as (HTMLElement & { selected: boolean; value: string })[];
    for (const o of opts) o.selected = o.value === v;
  }
  registerOnChange(fn: (v: unknown) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(d: boolean): void { this.el.disabled = d; d ? this.el.setAttribute('disabled', '') : this.el.removeAttribute('disabled'); }
  emit() { this.onChange(this.isSwitch ? !!this.el.checked : this.el.value ?? ''); }
  touched() { this.onTouched(); }
}
