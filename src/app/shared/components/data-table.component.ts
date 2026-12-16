import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, computed, contentChildren, Directive, effect, input, model, output, signal, TemplateRef,
  inject, untracked, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { CsvColumn, downloadCsv, toCsv } from '../../core/utils/csv';
import { formatNumber } from '../../core/utils/format';
import { IconComponent } from './icon.component';

export interface Column<T> {
  key: string;
  label: string;
  /** Raw value — used for sort, search and CSV. */
  value: (row: T) => string | number | boolean | null | undefined;
  /** Formatted display text (defaults to value). */
  display?: (row: T) => string;
  align?: 'left' | 'right' | 'center';
  sortable?: boolean;
  /** Footer total text computed over ALL filtered rows. */
  total?: (rows: T[]) => string;
  /** CSV value override (e.g. ratio → percentage). Defaults to value. */
  csv?: (row: T) => string | number | boolean | null | undefined;
  /** CSV only (hidden in UI). */
  csvOnly?: boolean;
  /** Hide in UI on small screens. */
  hideSm?: boolean;
  /** In dense tables cells stay on one line; set to let this column wrap (long names). */
  wrap?: boolean;
  headerTitle?: string;
}

/** `<ng-template pqCell="key" let-row>` custom cell renderer. */
@Directive({ selector: 'ng-template[pqCell]' })
export class CellDirective {
  readonly pqCell = input.required<string>();
  readonly tpl = inject(TemplateRef);
}

type SortDir = 'asc' | 'desc';

/**
 * Reusable table: search, sort, pagination, totals over the full filtered set,
 * keyboard-accessible clickable rows and CSV export of all filtered rows (not just the page).
 */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-data-table',
  imports: [NgTemplateOutlet, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    @if (heading() || searchable() || exportName() || toolbarNote()) {
      <div [class]="'flex flex-wrap items-center gap-2 ' + (dense() ? 'mb-2' : 'mb-3')">
        @if (heading()) { <h3 class="section-title">{{ heading() }}</h3> }
        @if (searchable()) {
          <fluent-text-input type="search" size="small" class="min-w-[200px] max-w-sm flex-1" [attr.aria-label]="'Search ' + caption()"
            [attr.placeholder]="searchPlaceholder()" [value]="search()" (input)="onSearch($any($event.target).value)">
            <pq-icon slot="start" name="search" [size]="16" />
          </fluent-text-input>
        }
        <span [class]="heading() ? 'pq-count-pill' : 'text-[13px] text-muted tnum'" aria-live="polite">
          {{ countText() }}
        </span>
        <span class="flex-1"></span>
        @if (toolbarNote()) { <span class="text-[12px] text-muted">{{ toolbarNote() }}</span> }
        @if (exportName()) {
          <fluent-button type="button" appearance="secondary" size="small" (click)="exportCsv()" [disabled]="!filtered().length"
            [attr.title]="filtered().length ? 'Download all ' + filtered().length + ' filtered rows as CSV' : 'No rows to export'">
            <pq-icon slot="start" name="download" [size]="15" /> Export CSV
          </fluent-button>
        }
      </div>
    }
    <div class="relative overflow-x-auto rounded-xl border border-line bg-white">
      <table class="tbl min-w-full" [class.tbl-dense]="dense()">
        @if (caption()) { <caption class="sr-only">{{ caption() }}</caption> }
        <thead>
          <tr>
            @for (c of visibleColumns(); track c.key) {
              <th scope="col" [class]="(c.align === 'right' ? 'text-right ' : c.align === 'center' ? 'text-center ' : '') + (c.hideSm ? 'hidden md:table-cell' : '')"
                [attr.aria-sort]="sortKey() === c.key ? (sortDir() === 'asc' ? 'ascending' : 'descending') : null" [attr.title]="c.headerTitle ?? null">
                @if (c.sortable !== false) {
                  <button type="button" class="inline-flex items-center gap-1 hover:text-coal" (click)="toggleSort(c.key)">
                    {{ c.label }}
                    <span [class]="sortKey() === c.key ? 'text-brand' : 'opacity-40'">
                      <pq-icon [name]="sortKey() === c.key ? (sortDir() === 'asc' ? 'arrow-up' : 'arrow-down') : 'sort'" [size]="12" />
                    </span>
                  </button>
                } @else { {{ c.label }} }
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of pageRows(); track rowId(row)) {
            <tr [class.clickable]="clickable()" [class.bg-amber-50]="highlight()(row)"
              [attr.tabindex]="clickable() ? 0 : null" [attr.aria-label]="clickable() ? rowLabel()(row) : null"
              (click)="clickable() && rowClick.emit(row)" (keydown.enter)="clickable() && rowClick.emit(row)">
              @for (c of visibleColumns(); track c.key) {
                <td [class]="(c.align === 'right' ? 'text-right tnum ' : c.align === 'center' ? 'text-center ' : '') + (c.hideSm ? 'hidden md:table-cell ' : '') + (c.wrap ? 'td-wrap' : '')">
                  @if (cellTpl(c.key); as t) {
                    <ng-container [ngTemplateOutlet]="t" [ngTemplateOutletContext]="{ $implicit: row }" />
                  } @else {
                    {{ c.display ? c.display(row) : (c.value(row) ?? '—') }}
                  }
                </td>
              }
            </tr>
          } @empty {
            <tr>
              <td [attr.colspan]="visibleColumns().length" class="text-center py-10 text-muted">
                <div class="flex flex-col items-center gap-1">
                  <pq-icon name="search" [size]="22" />
                  <span class="font-medium text-ink">{{ emptyTitle() }}</span>
                  <span class="text-[13px]">{{ emptyText() }}</span>
                </div>
              </td>
            </tr>
          }
        </tbody>
        @if (hasTotals() && filtered().length) {
          <tfoot>
            <tr>
              @for (c of visibleColumns(); track c.key; let first = $first) {
                <td [class]="(c.align === 'right' ? 'text-right tnum ' : '') + (c.hideSm ? 'hidden md:table-cell' : '')">
                  {{ c.total ? c.total(filtered()) : (first ? totalLabel() : '') }}
                </td>
              }
            </tr>
          </tfoot>
        }
      </table>
    </div>
    @if (pageCount() > 1) {
      <nav class="flex flex-wrap items-center justify-between gap-2 mt-3 text-[13px]" aria-label="Pagination">
        <span class="text-muted tnum">Showing {{ rangeStart() }}–{{ rangeEnd() }} of {{ filtered().length }}</span>
        <div class="flex items-center gap-1">
          <fluent-button type="button" appearance="secondary" size="small" [disabled]="page() === 0" (click)="page.set(page() - 1)" aria-label="Previous page" icon-only>
            <pq-icon name="chevron-left" [size]="16" />
          </fluent-button>
          <span class="px-2 tnum">Page {{ page() + 1 }} of {{ pageCount() }}</span>
          <fluent-button type="button" appearance="secondary" size="small" [disabled]="page() >= pageCount() - 1" (click)="page.set(page() + 1)" aria-label="Next page" icon-only>
            <pq-icon name="chevron-right" [size]="16" />
          </fluent-button>
        </div>
      </nav>
    }
  `,
})
export class DataTableComponent<T> {
  readonly rows = input.required<T[]>();
  readonly columns = input.required<Column<T>[]>();
  readonly rowKey = input<(row: T) => string>((r: T) => String((r as { id?: string }).id ?? JSON.stringify(r)));
  readonly pageSize = input(10);
  readonly searchable = input(false);
  readonly searchPlaceholder = input('Search…');
  readonly searchText = input<(row: T) => string>((r: T) => JSON.stringify(r));
  readonly search = model('');
  readonly clickable = input(false);
  readonly rowLabel = input<(row: T) => string>(() => 'Open details');
  readonly highlight = input<(row: T) => boolean>(() => false);
  readonly defaultSort = input<{ key: string; dir: SortDir } | null>(null);
  readonly exportName = input<string | null>(null);
  readonly exportColumns = input<CsvColumn<T>[] | null>(null);
  readonly caption = input('');
  readonly emptyTitle = input('No matching records');
  readonly emptyText = input('Try clearing the search or widening the filters.');
  readonly totalLabel = input('Total');
  readonly toolbarNote = input('');
  /** Section heading shown at the start of the toolbar (count becomes a pill beside it). */
  readonly heading = input<string | null>(null);
  /** Tighter rows; cells stay on one line unless the column sets `wrap`. */
  readonly dense = input(false);
  readonly countNoun = input('rows');

  readonly rowClick = output<T>();

  private cells = contentChildren(CellDirective);
  readonly page = signal(0);
  readonly sortKey = signal<string | null>(null);
  readonly sortDir = signal<SortDir>('asc');

  constructor() {
    effect(() => {
      const d = this.defaultSort();
      untracked(() => { if (d) { this.sortKey.set(d.key); this.sortDir.set(d.dir); } });
    });
    // Reset to first page whenever the data set or search changes.
    effect(() => { this.rows(); this.search(); untracked(() => this.page.set(0)); });
  }

  readonly visibleColumns = computed(() => this.columns().filter(c => !c.csvOnly));
  readonly hasTotals = computed(() => this.columns().some(c => c.total));

  cellTpl(key: string): TemplateRef<unknown> | null {
    return this.cells().find(c => c.pqCell() === key)?.tpl ?? null;
  }
  rowId(row: T) { return this.rowKey()(row); }

  readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    let rows = this.rows();
    if (q) {
      const txt = this.searchText();
      rows = rows.filter(r => txt(r).toLowerCase().includes(q));
    }
    const key = this.sortKey();
    const col = this.columns().find(c => c.key === key);
    if (col) {
      const dir = this.sortDir() === 'asc' ? 1 : -1;
      rows = [...rows].sort((a, b) => {
        const va = col.value(a), vb = col.value(b);
        if (va === vb) return 0;
        if (va === null || va === undefined) return 1;
        if (vb === null || vb === undefined) return -1;
        return (typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'en', { numeric: true })) * dir;
      });
    }
    return rows;
  });

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.pageSize())));
  readonly pageRows = computed(() => {
    const p = Math.min(this.page(), this.pageCount() - 1);
    return this.filtered().slice(p * this.pageSize(), (p + 1) * this.pageSize());
  });
  readonly rangeStart = computed(() => (this.filtered().length ? this.page() * this.pageSize() + 1 : 0));
  readonly rangeEnd = computed(() => Math.min(this.filtered().length, (this.page() + 1) * this.pageSize()));
  readonly countText = computed(() => {
    const total = this.rows().length, shown = this.filtered().length;
    return shown === total ? `${formatNumber(total)} ${total === 1 ? this.countNoun().replace(/s$/, '') : this.countNoun()}` : `${formatNumber(shown)} of ${formatNumber(total)} ${this.countNoun()} match search`;
  });

  onSearch(v: string) { this.search.set(v); }

  toggleSort(key: string) {
    if (this.sortKey() === key) this.sortDir.set(this.sortDir() === 'asc' ? 'desc' : 'asc');
    else { this.sortKey.set(key); this.sortDir.set('asc'); }
    this.page.set(0);
  }

  exportCsv() {
    const cols: CsvColumn<T>[] = this.exportColumns() ?? this.columns().map(c => ({ header: c.csv ? `${c.label} (%)` : c.label, value: c.csv ?? c.value }));
    downloadCsv(`${this.exportName()}.csv`, toCsv(this.filtered(), cols));
  }
}
