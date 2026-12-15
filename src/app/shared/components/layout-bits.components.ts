import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, HostListener, afterRenderEffect, computed, inject, input, output, signal, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Params, Router, RouterLink } from '@angular/router';
import { UiService } from '../../core/state/ui.service';
import { IconComponent } from './icon.component';

export interface Crumb { label: string; link?: string[]; query?: Params; }

/**
 * Compact page header: breadcrumbs, then one row with the title, an ⓘ button holding the page description
 * (themed tooltip on hover/keyboard focus, click/tap opens it as a small card), and projected actions.
 */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-page-header',
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block mb-4' },
  template: `
    @if (crumbs().length) {
      <nav aria-label="Breadcrumb" class="mb-1 flex flex-wrap items-center gap-1 text-[12.5px] text-muted">
        @if (backTo()) {
          <button type="button" class="mr-1 inline-flex size-6 items-center justify-center rounded-md text-coal hover:bg-white" (click)="back()" aria-label="Back" title="Back">
            <pq-icon name="arrow-left" [size]="16" />
          </button>
        }
        @for (c of crumbs(); track c.label; let last = $last) {
          @if (c.link && !last) {
            <a class="hover:text-brand hover:underline" [routerLink]="c.link" [queryParams]="c.query ?? {}">{{ c.label }}</a>
            <pq-icon name="chevron-right" [size]="12" />
          } @else {
            <span [attr.aria-current]="last ? 'page' : null" class="text-ink font-medium">{{ c.label }}</span>
          }
        }
      </nav>
    }
    <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div class="relative flex min-w-0 items-center gap-1.5">
        <h1 class="truncate text-[20px] font-semibold leading-tight tracking-tight text-coal sm:text-[21px]">{{ title() }}</h1>
        @if (subtitle()) {
          <p class="sr-only">{{ subtitle() }}</p>
          <button type="button" class="grid size-7 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-brand-50 hover:text-brand"
            [class.!text-brand-600]="aboutOpen()" [class.!bg-brand-50]="aboutOpen()"
            aria-label="About this page" [attr.aria-expanded]="aboutOpen()" aria-controls="page-about"
            [attr.data-tip]="aboutOpen() ? null : subtitle()" data-tip-placement="bottom" (click)="toggleAbout($event)">
            <pq-icon name="info" [size]="17" />
          </button>
          @if (aboutOpen()) {
            <div id="page-about" role="note"
              class="pq-pop absolute left-0 top-full z-30 mt-1.5 w-[min(420px,calc(100vw-2rem))] rounded-lg border border-line bg-white px-3.5 py-2.5 text-[13px] leading-relaxed text-ink shadow-[var(--shadow-pop)]">
              {{ subtitle() }}
            </div>
          }
        }
      </div>
      <div class="flex flex-wrap items-center gap-2"><ng-content /></div>
    </div>
  `,
})
export class PageHeaderComponent {
  /** Coal brand band for a screen’s focal summary (used on the dashboard). */
  readonly hero = input(false);
  readonly eyebrow = input<string | null>(null);
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
  readonly crumbs = input<Crumb[]>([]);
  /** Fallback destination when there's no in-app history to go back to. */
  readonly backTo = input<{ link: string[]; query?: Params } | null>(null);
  /** Show the global filter toolbar under the title (default on). */

  private ui = inject(UiService);
  private location = inject(Location);
  private router = inject(Router);

  readonly aboutOpen = signal(false);
  private host = inject(ElementRef<HTMLElement>);
  toggleAbout(e: Event) { e.stopPropagation(); this.aboutOpen.update(v => !v); }
  @HostListener('document:click', ['$event'])
  onDocClick(e: Event) { if (this.aboutOpen() && !this.host.nativeElement.contains(e.target as Node)) this.aboutOpen.set(false); }
  @HostListener('document:keydown.escape')
  onEsc() { this.aboutOpen.set(false); }

  back() {
    if (this.ui.canGoBack) this.location.back();
    else { const b = this.backTo()!; this.router.navigate(b.link, { queryParams: b.query ?? {} }); }
  }
}

/** Card/section container with title, subtitle and header actions slot. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    <section class="card h-full flex flex-col" [attr.aria-label]="title()">
      @if (title()) {
        <header class="flex flex-wrap items-start justify-between gap-2 px-5 sm:flex-nowrap sm:px-6 pt-5 pb-1">
          <div class="min-w-0 flex-1">
            <h2 class="section-title">{{ title() }}</h2>
            @if (subtitle()) { <p class="text-[13px] text-muted mt-0.5">{{ subtitle() }}</p> }
          </div>
          <div class="flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-1.5"><ng-content select="[panel-actions]" /></div>
        </header>
      }
      <div [class]="'flex-1 ' + (flush() ? '' : 'px-5 sm:px-6 pb-5 pt-3')"><ng-content /></div>
    </section>
  `,
})
export class PanelComponent {
  readonly title = input('');
  readonly subtitle = input<string | null>(null);
  readonly flush = input(false);
}

/** Neutral empty state — never implies missing data is zero activity. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-empty',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong bg-canvas/50 px-4 py-8 text-center">
      <span class="text-muted"><pq-icon [name]="icon()" [size]="24" /></span>
      <p class="font-medium text-ink">{{ title() }}</p>
      @if (message()) { <p class="text-[13px] text-muted max-w-sm">{{ message() }}</p> }
      <ng-content />
    </div>
  `,
})
export class EmptyStateComponent {
  readonly title = input.required<string>();
  readonly message = input<string | null>(null);
  readonly icon = input('info');
}

export interface TabDef { id: string; label: string; count?: number | string | null; }

/** Accessible tabs (roving arrow-key focus). */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-tabs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <fluent-tablist class="pq-tabs" [attr.activeid]="'tab-' + active()" [attr.aria-label]="label()" (change)="onChange($event)">
      @for (t of tabs(); track t.id) {
        <fluent-tab [id]="'tab-' + t.id">
          {{ t.label }}
          @if (t.count !== undefined && t.count !== null) {
            <fluent-counter-badge slot="end" class="ml-1" [attr.count]="t.count" [attr.appearance]="t.id === active() ? 'filled' : 'ghost'" [attr.color]="t.id === active() ? 'brand' : 'informative'" size="small" show-zero overflow-count="999"></fluent-counter-badge>
          }
        </fluent-tab>
      }
    </fluent-tablist>
  `,
})
export class TabsComponent {
  readonly tabs = input.required<TabDef[]>();
  readonly active = input.required<string>();
  readonly label = input('Sections');
  readonly activeChange = output<string>();
  readonly ids = computed(() => this.tabs().map(t => t.id));
  private host = inject(ElementRef<HTMLElement>);

  constructor() {
    // On a phone the tabs scroll sideways: bring the selected one into view without moving the page.
    afterRenderEffect(() => {
      const list = this.host.nativeElement.querySelector('fluent-tablist') as HTMLElement | null, tab = list?.querySelector(`#tab-${this.active()}`) as HTMLElement | null;
      if (list && tab && list.scrollWidth > list.clientWidth) list.scrollLeft += tab.getBoundingClientRect().left - list.getBoundingClientRect().left - 16;
    });
  }

  /** Fluent tablist handles arrow keys and selection; we mirror its active id back to the page (URL-driven). */
  onChange(e: Event) {
    const id = ((e.target as HTMLElement & { activeid?: string }).activeid ?? '').replace(/^tab-/, '');
    if (id && id !== this.active() && this.ids().includes(id)) this.activeChange.emit(id);
  }
}

/** Actual vs target bar with target marker. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-target-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="relative h-1.5 w-full overflow-hidden rounded-full bg-[#e9e9e9]" role="img" [attr.aria-label]="'Achievement ' + label()">
      <div [class]="'absolute inset-y-0 left-0 rounded-full ' + cls()" data-bar [style.width.%]="width()"></div>
    </div>
  `,
})
export class TargetBarComponent {
  readonly ratio = input<number | null>(null);
  readonly label = input('');
  /** Full bar = target reached. */
  readonly max = input(1);
  readonly width = computed(() => Math.min(100, ((this.ratio() ?? 0) / this.max()) * 100));
  readonly markerPos = computed(() => (1 / this.max()) * 100);
  readonly cls = computed(() => {
    const r = this.ratio();
    if (r === null) return 'bg-line-strong';
    return r < 0.7 ? 'bg-critical' : r < 0.9 ? 'bg-amber' : 'bg-ok';
  });
}
