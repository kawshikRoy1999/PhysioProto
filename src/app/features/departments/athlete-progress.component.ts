import { ChangeDetectionStrategy, Component, computed, input, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { DATA } from '../../core/data/dataset';
import { AthleteSeries, athleteSeries } from '../../core/selectors/performance-lab';
import { formatDate } from '../../core/utils/format';
import { ChartSeries, SHARED } from '../../shared';

const COLOR: Record<string, string> = { VALD: '#f26522', 'VO2 Master': '#2f80ed', OVR: '#8e44c9' };

/** Device results of one person over time. One chart per measure, in the device's own unit. There is no combined score. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-athlete-progress',
  imports: [...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (series().length) {
      <div class="grid overflow-hidden rounded-md border border-line bg-white sm:grid-cols-2 xl:grid-cols-3">
        @for (s of series(); track s.source + s.metric) {
          <figure class="min-w-0 px-3.5 pb-2 pt-3 shadow-[0_0_0_1px_var(--color-line)]" [attr.data-metric]="s.metric">
            <figcaption>
              <span class="flex items-center justify-between gap-2"><span class="truncate text-[13px] font-semibold text-coal">{{ s.metric }}</span><pq-source [name]="s.source" /></span>
              <span class="mt-0.5 block text-[12.5px] text-muted tnum">{{ last(s) }} {{ s.unit }}@if (s.change !== null) { <span> · {{ s.change > 0 ? '+' : '' }}{{ s.change }} since {{ month(s) }}</span> }</span>
            </figcaption>
            <pq-chart type="line" [labels]="labels(s)" [series]="chart(s)" format="number" [legend]="false" [clickable]="false" [fitAxis]="true" [height]="118" [ariaLabel]="s.metric + ' in ' + s.unit + ' over time'" />
            <p class="text-[11.5px] leading-[16px] text-muted">{{ s.change === null ? 'One test so far. A second test is needed to compare.' : s.beyondVariation ? 'The change is larger than the usual variation between tests (±' + s.typicalVariation + ' ' + s.unit + ').' : 'The change is within the usual variation between tests (±' + s.typicalVariation + ' ' + s.unit + ').' }}</p>
          </figure>
        }
      </div>
      <p class="mt-2 text-[12px] text-muted">Each measure keeps its device’s unit and is compared only with itself. The scale of each chart starts near the lowest result. Variation limits are illustrative. This is not a diagnosis, an injury prediction or a clearance to play. A practitioner interprets the results.</p>
    } @else { <pq-empty icon="activity" title="No device results" message="No VALD, VO2 Master or OVR tests are linked to this person." /> }
  `,
})
export class AthleteProgressComponent {
  readonly clientId = input.required<string>();
  readonly source = input<string | null>(null);
  readonly series = computed(() => athleteSeries(DATA, this.clientId()).filter(s => !this.source() || s.source === this.source()));
  labels(s: AthleteSeries) { return s.points.map(p => formatDate(p.date).split(' ').slice(0, 2).join(' ')); }
  chart(s: AthleteSeries): ChartSeries[] { return [{ label: `${s.metric} (${s.unit})`, data: s.points.map(p => p.value), color: COLOR[s.source] ?? '#f26522', asLine: true }]; }
  last(s: AthleteSeries) { return s.points[s.points.length - 1].value; }
  month(s: AthleteSeries) { return formatDate(s.points[0].date); }
}
