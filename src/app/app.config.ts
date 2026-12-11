import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners, provideZoneChangeDetection } from '@angular/core';
import { ViewportScroller } from '@angular/common';
import { NavigationEnd, Router, Scroll, provideRouter, withComponentInputBinding, withHashLocation, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';

/**
 * Scroll handling. Filters, tabs and table searches live in the URL query, so they navigate on every
 * change (a search navigates on every keystroke). Angular's built-in restoration scrolls to the top on
 * each of those, so instead: back/forward restores the saved position, a move to a different page
 * starts at the top, and a query-only change (same page) leaves the scroll position alone.
 */
function pageScrolling() {
  const router = inject(Router);
  const scroller = inject(ViewportScroller);
  const path = (url: string) => url.split(/[?#]/)[0];
  let lastPath: string | null = null;
  router.events.subscribe(e => {
    if (!(e instanceof Scroll)) return;
    const ev = e.routerEvent;
    const url = path(ev instanceof NavigationEnd ? ev.urlAfterRedirects : ev.url);
    const changedPage = url !== lastPath;
    lastPath = url;
    if (e.position) scroller.scrollToPosition(e.position);
    else if (changedPage) scroller.scrollToPosition([0, 0]);
  });
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    // Hash routing → works on any static host without SPA fallback config.
    // withInMemoryScrolling is still needed (scrollPositionRestoration 'disabled') so the router emits
    // Scroll events carrying the saved back/forward positions; pageScrolling() acts on them.
    provideRouter(routes, withHashLocation(), withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'disabled' })),
    provideAppInitializer(pageScrolling),
  ],
};
