import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DEFAULT_FILTERS } from '../../core/state/filter.service';
import { IconComponent } from '../../shared';

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-not-found',
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto mt-10 max-w-md text-center card p-8">
      <span class="mx-auto grid size-12 place-items-center rounded-full bg-amber-50 text-amber-ink"><pq-icon name="alert" [size]="24" /></span>
      <h1 class="mt-3 text-[20px] font-semibold text-coal">This page isn’t part of the demo</h1>
      <p class="mt-1 text-muted text-[13px]">The link may be mistyped or refer to a screen that doesn’t exist in this prototype.</p>
      <a class="btn-primary mt-5" routerLink="/dashboard" [queryParams]="defaults"><pq-icon name="dashboard" [size]="16" /> Back to Executive Dashboard</a>
    </div>
  `,
})
export class NotFoundPage {
  readonly defaults = DEFAULT_FILTERS;
}
