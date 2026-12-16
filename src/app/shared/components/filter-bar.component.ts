import { ChangeDetectionStrategy, Component, computed, inject, signal, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { LOCATION_GROUPS, PERIODS } from '../../core/selectors/scope';
import { FilterService } from '../../core/state/filter.service';
import { UiService } from '../../core/state/ui.service';
import { SelectComponent, SelectOption } from './select.component';
import { IconComponent } from './icon.component';

/**
 * Global filter toolbar (period pills + location + department), rendered under each page title.
 * State lives in the URL via FilterService, so filters survive navigation, reloads and shared links.
 */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-filter-bar',
  imports: [IconComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (showControls()) {
      <!-- Phone: one compact button that opens the filter panel -->
      <button type="button" class="flex h-9 max-w-full items-center gap-2 rounded-md border border-line bg-white px-3 text-[13px] font-medium text-coal md:hidden"
        (click)="panelOpen.set(!panelOpen())" [attr.aria-expanded]="panelOpen()" aria-controls="filter-panel">
        <pq-icon name="filter" [size]="16" /> <span class="truncate">{{ summary() }}</span>
        @if (activeCount()) { <span class="min-w-5 rounded-full bg-brand px-1.5 text-center text-[11.5px] font-semibold leading-5 text-white">{{ activeCount() }}</span> }
        <pq-icon class="text-muted" name="chevron-down" [size]="14" />
      </button>

      <div id="filter-panel" role="group" aria-label="Global filters"
        [class]="(panelOpen() ? 'flex ' : 'hidden ') + 'items-center gap-2 max-md:absolute max-md:inset-x-0 max-md:top-full max-md:flex-col max-md:items-stretch max-md:gap-3 max-md:border-b max-md:border-line max-md:bg-white max-md:p-4 max-md:shadow-[0_8px_16px_rgb(20_20_20/0.08)] md:flex'">
        @if (periodApplies()) {
          <div class="pq-seg max-w-full overflow-x-auto md:shrink-0" role="group" aria-label="Period">
            @for (p of periods; track p.key) {
              <fluent-button type="button" size="small" [attr.appearance]="(p.key === f().period) ? 'primary' : 'subtle'" [attr.aria-pressed]="p.key === f().period"
                (click)="filters.set({ period: p.key })" [attr.aria-label]="p.short"><span class="xl:hidden">{{ noYear(p.short) }}</span><span class="hidden xl:inline">{{ p.short }}</span></fluent-button>
            }
          </div>
        } @else {
          <span class="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-canvas px-3 text-[13px] font-medium text-ink" [attr.title]="note()">
            <pq-icon name="calendar" [size]="15" /> All dates
            <pq-icon class="text-muted" name="info" [size]="14" />
          </span>
        }

        <pq-select class="md:w-[176px] md:min-w-0 lg:w-[184px] xl:w-[216px]" inputId="f-location" icon="building" ariaLabel="Location"
          [options]="locationOptions" [value]="f().location" (valueChange)="filters.set({ location: $any($event) })"
          title="Location — where the visit, invoice or referral happened" />
        <pq-select class="md:w-[176px] md:min-w-0 lg:w-[184px] xl:w-[200px]" inputId="f-dept" icon="layers" ariaLabel="Department"
          [options]="departmentOptions" [value]="deptValue()" (valueChange)="setDepartment($any($event))" title="Department" />

        @if (!filters.isDefault() || hasLocalParams()) {
          <button type="button" class="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-semibold text-brand-600 hover:bg-brand-50"
            (click)="filters.reset(); panelOpen.set(false)" title="Reset to November 2026, all locations, all departments" aria-label="Reset filters">
            <pq-icon name="refresh" [size]="15" /> <span class="max-md:inline md:hidden xl:inline">Reset</span>
          </button>
        }
      </div>
    } @else if (note()) {
      <p class="flex min-w-0 items-center gap-1.5 text-[13px] text-muted"><pq-icon class="shrink-0" name="info" [size]="15" /> <span class="truncate" [attr.title]="note()">{{ note() }}</span></p>
    }
    @if (filters.invalid().length) {
      <p class="mt-2 flex items-center gap-1.5 rounded-md bg-amber-50 px-3 py-1.5 text-[12.5px] text-amber-ink" role="status">
        <pq-icon name="alert" [size]="14" /> Unrecognised {{ filters.invalid().join(', ') }} in the link — showing the default scope instead.
      </p>
    }
  `,
})
export class FilterBarComponent {
  /** Compact period label for narrower top bars (the page title still states the full period). */
  noYear(label: string) { return label.replace(/\s*\d{4}/g, '').trim(); }
  readonly filters = inject(FilterService);
  private ui = inject(UiService);
  private router = inject(Router);

  readonly periods = PERIODS;
  readonly locationGroups = LOCATION_GROUPS;
  readonly owned = DATA.locations.filter(l => l.type === 'Owned');
  readonly collab = DATA.locations.filter(l => l.type === 'Collaboration');
  readonly departments = DATA.departments;
  readonly locationOptions: SelectOption<string>[] = [
    ...this.locationGroups.map(g => ({ value: g.key as string, label: g.label })),
    ...this.owned.map(l => ({ value: l.id, label: l.name, group: 'Owned' })),
    ...this.collab.map(l => ({ value: l.id, label: l.name, group: 'Collaborations' })),
  ];
  readonly departmentOptions: SelectOption<string>[] = [
    { value: 'all', label: 'All departments' }, ...this.departments.map(d => ({ value: d.id, label: d.name })),
  ];
  readonly f = this.filters.filters;

  readonly mode = computed(() => this.ui.screen().filters ?? 'all');
  readonly showControls = computed(() => this.mode() !== 'none' && this.mode() !== 'profile');
  readonly periodApplies = computed(() => this.mode() === 'all');
  readonly scopeApplies = computed(() => this.mode() === 'all' || this.mode() === 'no-period');
  readonly note = computed(() => this.ui.screen().filterNote ?? null);
  readonly deptValue = computed(() => this.ui.routeDeptId() ?? this.f().department);
  readonly hasLocalParams = computed(() => Object.keys(this.filters.query()).some(k => !['period', 'location', 'department', 'tab'].includes(k)));

  /** Phone only: the filter panel is collapsed behind one button. */
  readonly panelOpen = signal(false);
  readonly summary = computed(() => {
    const parts = [this.periodApplies() ? (PERIODS.find(p => p.key === this.f().period)?.short ?? '') : 'All dates'];
    const loc = this.locationOptions.find(o => o.value === this.f().location)?.label;
    const dep = this.departmentOptions.find(o => o.value === this.deptValue())?.label;
    if (this.f().location !== 'all' && loc) parts.push(loc);
    if (this.deptValue() !== 'all' && dep) parts.push(dep);
    return parts.join(' · ');
  });
  readonly activeCount = computed(() => (this.f().location !== 'all' ? 1 : 0) + (this.deptValue() !== 'all' ? 1 : 0));

  setDepartment(v: string) {
    if (this.ui.routeDeptId()) {
      // On department detail the route defines scope — switch detail page (or go to the overview for "all").
      if (v === 'all') this.router.navigate(['/departments'], { queryParams: this.filters.params({ department: 'all' }) });
      else this.router.navigate(['/departments', v], { queryParams: this.filters.params({ department: v }) });
      return;
    }
    this.filters.set({ department: v });
  }
}
