import { computed, inject, Injectable, signal } from '@angular/core';
import { NavigationEnd, Params, Router } from '@angular/router';
import { filter } from 'rxjs';
import { DATA } from '../data/dataset';
import { buildScope, DEFAULT_PERIOD, Scope, withScope } from '../selectors/scope';

export interface GlobalFilters { period: string; location: string; department: string; }
export const DEFAULT_FILTERS: GlobalFilters = { period: DEFAULT_PERIOD, location: 'all', department: 'all' };

/**
 * Shared filter / query-state layer. The URL is the single source of truth
 * (`?period=2026-11&location=all&department=all` plus report-specific params),
 * so drill-downs, browser back and refresh all restore the same scope.
 */
@Injectable({ providedIn: 'root' })
export class FilterService {
  private router = inject(Router);

  /** Current query params and path, refreshed after each navigation. */
  readonly query = signal<Params>({});
  readonly path = signal<string>('/dashboard');

  constructor() {
    this.sync();
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.sync());
  }

  private sync() {
    const tree = this.router.parseUrl(this.router.url);
    this.query.set({ ...tree.queryParams });
    this.path.set(this.router.url.split('?')[0] || '/dashboard');
  }

  private readonly built = computed(() => {
    const q = this.query();
    return buildScope(DATA, { period: q['period'], location: q['location'], department: q['department'] });
  });

  /** Global analytics scope (period/location/department) from the URL. */
  readonly scope = computed<Scope>(() => this.built().scope);
  /** Unrecognised filter values that were safely reset to defaults. */
  readonly invalid = computed(() => this.built().invalid);

  readonly filters = computed<GlobalFilters>(() => {
    const s = this.scope();
    return { period: s.period, location: s.location, department: s.department };
  });

  readonly isDefault = computed(() => {
    const f = this.filters();
    return f.period === DEFAULT_FILTERS.period && f.location === 'all' && f.department === 'all';
  });

  param(name: string): string | null {
    const v = this.query()[name];
    return typeof v === 'string' && v.length ? v : null;
  }

  /** Global params merged with extras — use for every contextual drill-down link. */
  params(extra: Record<string, string | null | undefined> = {}): Params {
    const out: Params = { ...this.filters() };
    for (const [k, v] of Object.entries(extra)) if (v !== undefined) out[k] = v;
    return out;
  }

  scopeWith(override: Partial<GlobalFilters>): Scope {
    return withScope(DATA, this.scope(), override);
  }

  /** Apply filter changes immediately, preserving other params on the current route. */
  set(patch: Partial<GlobalFilters> & Record<string, string | null>): void {
    this.router.navigate([], { queryParams: patch, queryParamsHandling: 'merge' });
  }

  /** Set route-local params (status, tab, search…) without touching global scope. */
  setLocal(patch: Record<string, string | null>, replaceUrl = true): void {
    this.router.navigate([], { queryParams: patch, queryParamsHandling: 'merge', replaceUrl });
  }

  /** Clear all filters (including report-local params) and return to November / all. */
  reset(): void {
    // Keep the selected in-page tab (it is navigation, not a filter).
    const tab = this.param('tab');
    this.router.navigate([], { queryParams: { ...DEFAULT_FILTERS, ...(tab ? { tab } : {}) } });
  }
}
