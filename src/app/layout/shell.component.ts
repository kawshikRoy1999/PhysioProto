import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ActivatedRoute, ActivatedRouteSnapshot, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { DATA } from '../core/data/dataset';
import { ActionStore } from '../core/state/action-store.service';
import { FrontDeskStore } from '../core/state/front-desk.service';
import { DEFAULT_FILTERS, FilterService } from '../core/state/filter.service';
import { ScreenData, UiService } from '../core/state/ui.service';
import { formatDate } from '../core/utils/format';
import { REPORTS } from '../features/reports/report-defs';
import { IconComponent } from '../shared/components/icon.component';
import { FilterBarComponent } from '../shared/components/filter-bar.component';
import { ActionDialogComponent, ConfirmDialogComponent } from '../shared/components/action-dialog.component';
import { TooltipHostComponent } from '../shared/components/tooltip.component';
import { LensDrawerComponent } from '../features/lens/lens-drawer.component';
import { LensMarkComponent } from '../features/lens/lens-mark.component';

export type { ScreenData } from '../core/state/ui.service';

interface NavChild { label: string; link: string[]; query: Record<string, string | null>; active: () => boolean; }
interface NavItem { label: string; icon: string; link: string; match: string[]; children?: NavChild[]; }
interface NavGroup { label: string; items: NavItem[]; }

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-shell',
  imports: [RouterOutlet, RouterLink, IconComponent, FilterBarComponent, ActionDialogComponent, ConfirmDialogComponent, TooltipHostComponent, LensDrawerComponent, LensMarkComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a href="#main" (click)="skip($event)" class="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:shadow">Skip to content</a>
    <div [class]="'min-h-screen overflow-x-clip transition-[padding] duration-200 ' + (rail() ? 'lg:pl-[64px]' : 'lg:pl-[232px]')">
      @if (ui.mobileNavOpen()) { <div class="fixed inset-0 z-40 bg-coal-900/30 backdrop-blur-[1px] lg:hidden" (click)="ui.mobileNavOpen.set(false)"></div> }

      <!-- Sidebar: near-black surface, like the site's navigation, compact Fluent nav rhythm (36px rows, 32px sub-items, 20px icons) -->
      <aside [class]="'side-nav fixed inset-y-0 left-0 z-50 flex flex-col transition-[width,transform] duration-200 lg:translate-x-0 ' + (rail() ? 'w-[64px] ' : 'w-[232px] ') + (ui.mobileNavOpen() ? 'translate-x-0 shadow-[0_16px_40px_rgb(11_11_12/0.35)]' : '-translate-x-full max-lg:invisible')"
        aria-label="Primary">
        <div [class]="'flex h-[56px] shrink-0 items-center gap-2.5 ' + (rail() ? 'justify-center px-2' : 'px-4')">
          <a routerLink="/dashboard" [queryParams]="filters.params()" class="side-focus flex min-w-0 items-center gap-3 rounded-md" aria-label="PhysioQinesis — Connected Business Intelligence, home"
            [attr.data-tip]="rail() ? 'PhysioQinesis · Connected Business Intelligence' : null" data-tip-placement="right">
            <span class="relative grid size-8 shrink-0 place-items-center" aria-hidden="true">
              <span class="absolute left-0 top-1 h-7 w-3 rounded-[5px] bg-[#f26522]"></span>
              <span class="absolute left-[12px] top-0 h-8 w-3 rounded-[5px] bg-white/90"></span>
              <span class="absolute right-0 top-2 h-6 w-3 rounded-[5px] bg-[#f7a279]"></span>
            </span>
            @if (!rail()) {<span class="min-w-0 leading-tight">
              <span class="block font-[family-name:var(--font-heading)] text-[16px] font-bold tracking-tight text-white">Physio<span class="text-white">Qinesis</span></span>
              <span class="block text-[10.5px] leading-[13px] text-white/60">Connected Business Intelligence</span>
            </span>}
          </a>
          <button type="button" class="side-focus ml-auto grid size-9 shrink-0 place-items-center rounded-md text-white/70 hover:bg-white/10 hover:text-white lg:hidden" (click)="ui.mobileNavOpen.set(false)" aria-label="Close navigation">
            <pq-icon name="x" [size]="18" />
          </button>
        </div>

        <nav [class]="'side-scroll flex-1 overflow-y-auto overflow-x-hidden pb-3 pt-1 ' + (rail() ? 'px-2.5' : 'px-3')">
          @for (g of nav; track g.label) {
            @if (g.label) {
              @if (rail()) { <div class="mx-2 my-2 border-t border-white/10" role="presentation"></div> }
              @else { <p class="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/55">{{ g.label }}</p> }
            }
            <ul class="space-y-0.5">
              @for (n of g.items; track n.link) {
                <li>
                  @if (n.children && !rail()) {
                    <button type="button" [class]="'nav-row w-full ' + rowCls(n, false)" (click)="toggle(n)"
                      [attr.aria-expanded]="isOpen(n)" [attr.aria-controls]="'sub-' + n.link.slice(1)">
                      <span class="nav-icon"><pq-icon [name]="n.icon" [size]="20" [filled]="isActive(n)" /></span>
                      <span class="flex-1 truncate text-left">{{ n.label }}</span>
                      <span [class]="'nav-chevron transition-transform duration-150 ' + (isOpen(n) ? 'rotate-180' : '')"><pq-icon name="chevron-down" [size]="16" /></span>
                    </button>
                    @if (isOpen(n)) {
                      <ul [id]="'sub-' + n.link.slice(1)" class="nav-tree mb-1 mt-0.5 space-y-px">
                        @for (c of n.children; track c.label) {
                          <li>
                            <a [routerLink]="c.link" [queryParams]="filters.params(c.query)" [class]="'nav-row nav-child ' + (c.active() ? 'is-active' : '')"
                              [attr.aria-current]="c.active() ? 'page' : null">{{ c.label }}</a>
                          </li>
                        }
                      </ul>
                    }
                  } @else {
                    <a [routerLink]="n.link" [queryParams]="filters.params()" [class]="'nav-row ' + rowCls(n, true) + (rail() ? ' justify-center !px-0' : '')"
                      [attr.aria-current]="isActive(n) ? 'page' : null" [attr.aria-label]="rail() ? n.label : null"
                      [attr.data-tip]="rail() ? n.label + (n.link === '/actions' && openActions() > 0 ? ' · ' + openActions() + ' open' : '') : null" data-tip-placement="right">
                      <span class="nav-icon"><pq-icon [name]="n.icon" [size]="20" [filled]="isActive(n)" /></span>
                      @if (!rail()) { <span class="flex-1 truncate">{{ n.label }}</span> }
                      @if (n.link === '/actions' && openActions() > 0) {
                        <span [class]="(rail() ? 'absolute right-1.5 top-1 ' : '') + 'nav-count'" [attr.aria-label]="openActions() + ' open or in progress'">{{ openActions() }}</span>
                      }
                    </a>
                  }
                </li>
              }
            </ul>
          }
        </nav>

        <div class="hidden border-t border-white/10 px-3 py-2 lg:block">
          <button type="button" [class]="'nav-row w-full ' + (rail() ? 'justify-center !px-0' : '')" (click)="toggleRail()"
            [attr.aria-label]="rail() ? 'Expand navigation' : 'Collapse navigation'" [attr.data-tip]="rail() ? 'Expand menu (Ctrl+B)' : 'Collapse menu (Ctrl+B)'"
            data-tip-placement="right" aria-keyshortcuts="Control+B">
            <span class="nav-icon"><pq-icon [name]="rail() ? 'panel-right' : 'panel-left'" [size]="20" /></span>@if (!rail()) { <span>Collapse menu</span> }
          </button>
        </div>
      </aside>

      <!-- Sticky top bar (spec §02): one row — filters, simulated data timestamp, founder avatar. The page title is the page heading below. -->
      <header class="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
        <div class="flex min-h-[52px] items-center gap-3 px-4 py-1.5 sm:px-6">
          <button type="button" class="-ml-1 grid size-9 shrink-0 place-items-center rounded-md text-coal hover:bg-canvas lg:hidden" (click)="ui.mobileNavOpen.set(true)" aria-label="Open navigation">
            <pq-icon name="menu" [size]="22" />
          </button>
          <span class="sr-only">{{ ui.screen().title }}</span>
          <pq-filter-bar class="min-w-0 flex-1" />
          <span class="hidden min-[1760px]:inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px] text-muted" data-tip="Fixed demo snapshot — not live data">
            <pq-icon name="clock" [size]="14" /> Data as of {{ snapshot }}
          </span>
          <button type="button" class="lens-btn" (click)="ui.openLens()" aria-haspopup="dialog" aria-label="Open Business Lens" data-tip="Ask a question about this screen">
            <pq-lens-mark [size]="18" /> <span class="hidden lg:inline">Business Lens</span>
          </button>
          <div class="relative shrink-0">
            <button type="button" class="group flex items-center gap-2 rounded-full py-0.5 pl-0.5 pr-2 hover:bg-canvas" [class.bg-canvas]="menuOpen()" (click)="menuOpen.set(!menuOpen())"
              [attr.aria-expanded]="menuOpen()" aria-haspopup="menu" aria-controls="founder-menu" aria-label="Founder menu">
              <span class="pq-avatar size-8 text-[12px]" aria-hidden="true">FD</span>
              <span class="hidden 2xl:block text-left leading-tight">
                <span class="block text-[13px] font-semibold text-coal">Founder</span>
                <span class="block text-[11.5px] text-muted">Business Administrator</span>
              </span>
              <pq-icon [class]="'hidden text-muted transition-transform duration-200 sm:inline-flex ' + (menuOpen() ? 'rotate-180' : '')" name="chevron-down" [size]="14" />
            </button>
            @if (menuOpen()) {
              <div id="founder-menu" role="menu" class="pq-pop absolute right-0 top-[calc(100%+6px)] z-50 w-64 rounded-lg border border-line bg-white p-1.5 shadow-[0_8px_24px_rgb(20_20_20/0.16)]"
                (keydown.escape)="menuOpen.set(false)">
                <div class="flex items-center gap-3 px-3 py-2.5">
                  <span class="pq-avatar size-10 text-[14px]" aria-hidden="true">FD</span>
                  <div class="min-w-0">
                    <p class="text-[13px] font-semibold text-coal">Founder</p>
                    <p class="text-[12px] text-muted">Business Administrator</p>
                  </div>
                </div>
                <div class="mx-3 mb-1.5 rounded-md bg-canvas px-2.5 py-1.5 text-[11.5px] leading-snug text-muted">
                  Simulated user · synthetic demo data<br />Data as of {{ snapshot }}
                </div>
                <div class="my-1 border-t border-line" role="presentation"></div>
                <button type="button" role="menuitem" class="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[13px] text-critical hover:bg-critical-50" (click)="menuOpen.set(false); resetDemo()">
                  <pq-icon name="refresh" [size]="16" /> Reset demo…
                </button>
              </div>
            }
          </div>
        </div>
      </header>

      <main id="main" tabindex="-1" class="px-4 py-4 sm:px-6 lg:py-5 outline-none max-w-[1680px]">
        <router-outlet />
      </main>

      <footer class="mx-4 mb-6 mt-2 border-t border-line pt-4 text-[12px] text-muted sm:mx-8 flex flex-wrap items-center gap-x-4 gap-y-1">
        <span class="inline-flex items-center gap-1.5 font-semibold text-amber-ink">
          <pq-icon name="info" [size]="13" /> Illustrative demo · synthetic data · integrations simulated
        </span>
        <span class="text-ink">Understand your business. Act with confidence. Grow with clarity.</span>
        <span>No real patient, staff, payment or clinical records. Figures are illustrative and not medical, financial or clinical advice.</span>
      </footer>
    </div>

    <pq-action-dialog />
    <pq-confirm-dialog />
    <pq-tooltip-host />
    <pq-lens-drawer />
  `,
})
export class ShellComponent {
  readonly filters = inject(FilterService);
  readonly ui = inject(UiService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private store = inject(ActionStore);
  private desk = inject(FrontDeskStore);

  readonly snapshot = formatDate(DATA.meta.referenceDate);
  readonly openActions = computed(() => this.store.counts().open + this.store.counts().inProgress);

  /** The missed list, or an appointment opened from it. */
  private onMissed() { return this.filters.path() === '/appointments/missed' || (this.filters.path().startsWith('/appointments/') && this.filters.param('from') === 'missed'); }

  readonly nav: NavGroup[] = [
    { label: 'Monitor', items: [
      { label: 'Business Overview', icon: 'nav-overview', link: '/dashboard', match: ['/dashboard'] },
      { label: 'Today’s Priorities', icon: 'nav-brief', link: '/priorities', match: ['/priorities'] },
    ] },
    { label: 'Investigate', items: [
      { label: 'Departments', icon: 'nav-departments', link: '/departments', match: ['/departments'] },
      { label: 'Patient Journey', icon: 'nav-journey', link: '/journey', match: ['/journey', '/patients'], children: [
        this.tabChild('Referrals', '/journey', null, 'referrals'),
        this.tabChild('New leads', '/journey', 'leads'),
        this.tabChild('Active patients', '/journey', 'active'),
        this.tabChild('Programmes', '/journey', 'programmes'),
        this.tabChild('Lifecycle and retention', '/journey', 'lifecycle'),
      ] },
      { label: 'Staff & Resources', icon: 'nav-staff', link: '/utilisation', match: ['/utilisation'], children: [
        this.tabChild('Staff', '/utilisation', null, 'staff'),
        this.tabChild('Rooms', '/utilisation', 'rooms'),
        this.tabChild('Equipment', '/utilisation', 'equipment'),
        this.tabChild('Goals by role', '/utilisation', 'goals'),
        this.tabChild('Busy and free hours', '/utilisation', 'hours'),
      ] },
      { label: 'Reports', icon: 'nav-reports', link: '/reports', match: ['/reports'], children: REPORTS.map(r => ({
        label: r.menuLabel, link: ['/reports', r.type], query: {}, active: () => this.filters.path() === '/reports/' + r.type,
      })) },
    ] },
    { label: 'Front desk', items: [
      { label: 'Lead board', icon: 'nav-leads', link: '/leads', match: ['/leads'] },
      { label: 'Appointments', icon: 'nav-appointments', link: '/appointments', match: ['/appointments'], children: [
        { label: 'Day board', link: ['/appointments'], query: {}, active: () => this.filters.path().startsWith('/appointments') && !this.onMissed() },
        { label: 'Missed appointments', link: ['/appointments/missed'], query: {}, active: () => this.onMissed() },
      ] },
    ] },
    { label: 'Act', items: [
      { label: 'Opportunities', icon: 'nav-opportunities', link: '/opportunities', match: ['/opportunities'] },
      { label: 'Action Centre', icon: 'nav-actions', link: '/actions', match: ['/actions'] },
    ] },
    { label: 'Plan', items: [
      { label: 'Growth Planning', icon: 'nav-planning', link: '/planning', match: ['/planning'] },
    ] },
    { label: 'Connect', items: [
      { label: 'Connected Systems', icon: 'nav-systems', link: '/integrations', match: ['/integrations'] },
      { label: 'Later phases', icon: 'nav-experiences', link: '/later-phases', match: ['/later-phases'] },
    ] },
  ];

  constructor() {
    const update = () => {
      let snap: ActivatedRouteSnapshot = this.route.snapshot;
      while (snap.firstChild) snap = snap.firstChild;
      this.ui.screen.set((snap.data as ScreenData)?.title ? (snap.data as ScreenData) : { title: 'Not found', screen: '404' });
      this.ui.routeDeptId.set(snap.paramMap.get('id') && snap.routeConfig?.path === 'departments/:id' ? snap.paramMap.get('id') : null);
    };
    update();
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(update);
  }

  isActive(n: NavItem) { return n.match.some(m => this.filters.path().startsWith(m)); }
  /** One selected style everywhere: tint + 3px brand bar + bold (leaf); a parent holding the current page is bold only. */
  rowCls(n: NavItem, leaf: boolean) {
    if (!this.isActive(n)) return '';
    return leaf ? 'is-active' : 'is-parent-active';
  }
  readonly menuOpen = signal(false);
  @HostListener('document:click', ['$event'])
  onDocClick(e: MouseEvent) { if (this.menuOpen() && !(e.target as HTMLElement).closest('[aria-controls="founder-menu"], #founder-menu')) this.menuOpen.set(false); }

  /** Submenu child that selects an in-page tab (null = the page default). */
  private tabChild(label: string, path: string, tab: string | null, defaultTab?: string): NavChild {
    return {
      label, link: [path], query: { tab },
      active: () => this.filters.path() === path && (this.filters.query()['tab'] ?? defaultTab ?? null) === (tab ?? defaultTab),
    };
  }

  /** Expanded submenus: the active section is always open; others toggle on demand. */
  private readonly expanded = signal<Record<string, boolean>>({});

  /** Collapsible navigation rail (desktop only; the phone menu is always full width). Stored per browser. */
  readonly collapsed = signal(localStorage.getItem('pq-nav') === 'rail');
  readonly rail = computed(() => this.collapsed() && !this.ui.mobileNavOpen());
  toggleRail() {
    const v = !this.collapsed();
    this.collapsed.set(v);
    localStorage.setItem('pq-nav', v ? 'rail' : 'full');
  }

  /** Ctrl/Cmd+B collapses or expands the navigation rail. */
  @HostListener('document:keydown', ['$event'])
  onGlobalKey(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b' && !document.querySelector('[aria-modal="true"]')) {
      e.preventDefault();
      this.toggleRail();
    }
  }
  isOpen(n: NavItem) { const e = this.expanded()[n.link]; return e ?? this.isActive(n); }
  toggle(n: NavItem) {
    const open = !this.isOpen(n);
    const next: Record<string, boolean> = {};
    for (const g of this.nav) for (const i of g.items) if (i.children) next[i.link] = false;
    next[n.link] = open;
    this.expanded.set(next);
  }

  async resetDemo() {
    const ok = await this.ui.ask({
      title: 'Reset demo?',
      message: 'This removes the actions, enquiries and bookings made in this browser, restores the sample records, clears filters and returns to the dashboard.',
      confirmLabel: 'Reset demo', danger: true,
    });
    if (!ok) return;
    this.ui.closeActionDialog();
    this.store.reset();
    this.desk.reset();
    this.router.navigate(['/dashboard'], { queryParams: { ...DEFAULT_FILTERS } });
  }

  skip(e: Event) { e.preventDefault(); document.getElementById('main')?.focus(); }
}
