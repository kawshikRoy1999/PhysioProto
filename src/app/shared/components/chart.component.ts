import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, effect, input, output, signal, viewChild, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ActiveElement, Chart, ChartConfiguration, ChartEvent, registerables, TooltipItem } from 'chart.js';
import { formatHours, formatINR, formatLakh, formatNumber, formatPct } from '../../core/utils/format';

Chart.register(...registerables);
Chart.defaults.font.family = '"Inter Variable", Inter, "Segoe UI", "Helvetica Neue", Arial, system-ui, sans-serif';
Chart.defaults.font.size = 12;
Chart.defaults.color = '#566b77';

export type ValueFormat = 'inr' | 'lakh' | 'pct' | 'number' | 'hours';
export interface ChartSeries {
  label: string;
  data: (number | null)[];
  color: string | string[];
  borderColor?: string | string[];
  /** Line series overlaid on a bar chart. */
  asLine?: boolean;
  /** Legend swatch when bars are coloured per item (status colours). Defaults to the most common full-strength colour. */
  legendColor?: string;
  dashed?: boolean;
}
export interface ChartSelection { index: number; datasetIndex: number; label: string; }

function legendSwatch(c: string | string[]): string {
  if (!Array.isArray(c)) return c;
  const full = c.map(x => (x.length === 9 ? x.slice(0, 7) : x));
  const n = new Map<string, number>();
  full.forEach(x => n.set(x, (n.get(x) ?? 0) + 1));
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '#087F83';
}

/** Compact axis tick: ₹0, ₹50K, ₹2L, ₹1.5L, 40%, 120 h. */
export function fmtTick(v: number, f: ValueFormat): string {
  if (f === 'inr' || f === 'lakh') {
    if (v === 0) return '₹0';
    const a = Math.abs(v), sign = v < 0 ? '−' : '';
    if (a >= 100000) return sign + '₹' + Number((a / 100000).toFixed(1)) + 'L';
    if (a >= 1000) return sign + '₹' + Number((a / 1000).toFixed(1)) + 'K';
    return sign + '₹' + a;
  }
  if (f === 'pct') return Math.round(v * 100) + '%';
  return fmtValue(v, f);
}

export function fmtValue(v: number | null | undefined, f: ValueFormat, exact = false): string {
  if (v === null || v === undefined) return '—';
  switch (f) {
    case 'inr': return formatINR(v);
    case 'lakh': return exact ? formatINR(v) : formatLakh(v, { forceLakh: true });
    case 'pct': return formatPct(v);
    case 'hours': return formatHours(v);
    default: return formatNumber(v);
  }
}

/**
 * Accessible Chart.js wrapper.
 * - Click a bar/point → (select)
 * - Keyboard: focus the chart, ←/→ (or ↑/↓) move between categories with tooltip, Enter/Space selects.
 * - aria-label summarises the chart; tooltips show exact values (INR exact for money).
 */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    <div class="relative w-full min-w-0 overflow-hidden" [style.height.px]="height()">
      <canvas #canvas [attr.tabindex]="clickable() || keyboardTooltips() ? 0 : null" role="img"
        [attr.aria-label]="ariaLabel() + (clickable() ? '. Use arrow keys to move between items and Enter to open details.' : '')"
        (keydown)="onKey($event)" (blur)="clearActive()"></canvas>
    </div>
    @if (clickable() && hint()) {
      <p class="mt-1.5 text-[11.5px] text-muted">{{ hint() }}</p>
    }
  `,
})
export class ChartComponent implements AfterViewInit, OnDestroy {
  readonly type = input<'bar' | 'line' | 'doughnut'>('bar');
  readonly labels = input<string[]>([]);
  readonly series = input<ChartSeries[]>([]);
  readonly horizontal = input(false);
  readonly stacked = input(false);
  readonly format = input<ValueFormat>('number');
  readonly height = input(260);
  readonly ariaLabel = input('Chart');
  readonly clickable = input(true);
  readonly keyboardTooltips = input(true);
  readonly legend = input(true);
  readonly suggestedMax = input<number | null>(null);
  readonly hint = input<string>('');
  /** Optional reference line value (e.g. 0.65 threshold). */
  readonly threshold = input<number | null>(null);

  readonly select = output<ChartSelection>();

  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart: Chart | null = null;
  private active = signal(-1);

  constructor() {
    effect(() => {
      // Track inputs and rebuild on change.
      const cfg = this.buildConfig();
      if (this.chart) {
        this.chart.data = cfg.data;
        this.chart.options = cfg.options!;
        this.chart.update();
      }
    });
  }

  ngAfterViewInit() {
    this.chart = new Chart(this.canvas().nativeElement, this.buildConfig());
    // Re-measure once the page layout has settled (grids/sidebars can change the box after creation),
    // and redraw canvas text when the bundled Inter font has finished loading.
    requestAnimationFrame(() => this.refit());
    document.fonts?.ready.then(() => this.refit());
  }

  private destroyed = false;
  private refit() {
    if (this.destroyed || !this.chart) return;
    this.chart.resize();
    this.chart.update('none');
  }

  ngOnDestroy() { this.destroyed = true; this.chart?.destroy(); this.chart = null; }

  private buildConfig(): ChartConfiguration {
    const f = this.format();
    const horizontal = this.horizontal();
    const isDoughnut = this.type() === 'doughnut';
    const threshold = this.threshold();
    const datasets = this.series().map(s => ({
      type: (s.asLine ? 'line' : this.type()) as 'bar',
      label: s.label,
      data: s.data,
      backgroundColor: s.color,
      borderColor: s.borderColor ?? s.color,
      borderWidth: s.asLine || this.type() === 'line' ? 2 : 0,
      borderDash: s.dashed ? [5, 4] : undefined,
      borderRadius: this.type() === 'bar' ? 4 : 0,
      borderSkipped: false,
      maxBarThickness: 18,
      categoryPercentage: 0.7,
      barPercentage: 0.82,
      pointRadius: 3.5,
      pointHoverRadius: 6,
      pointBackgroundColor: '#ffffff',
      pointBorderWidth: 2,
      tension: 0.4,
    }));
    if (threshold !== null && !isDoughnut) {
      datasets.push({
        type: 'line' as 'bar', label: `Threshold ${fmtValue(threshold, f)}`,
        data: this.labels().map(() => threshold) as number[],
        backgroundColor: '#8a520f', borderColor: '#8a520f', borderWidth: 2, borderDash: [6, 4],
        borderRadius: 0, borderSkipped: false, maxBarThickness: 0, categoryPercentage: 1, barPercentage: 1, pointRadius: 0, pointHoverRadius: 0, pointBackgroundColor: '#b86e16', pointBorderWidth: 0, tension: 0,
      });
    }
    const valueAxis = {
      stacked: this.stacked(),
      beginAtZero: true,
      suggestedMax: this.suggestedMax() ?? undefined,
      grid: { color: '#edf1f3' },
      border: { display: false, dash: [4, 4] },
      ticks: { callback: (v: string | number) => fmtTick(Number(v), f), maxTicksLimit: 6, color: '#566b77' },
    };
    const catAxis = { stacked: this.stacked(), grid: { display: false }, border: { display: false }, ticks: { autoSkip: false, color: '#203643', padding: 6, maxRotation: 0, minRotation: 0 } };
    return {
      type: this.type(),
      data: { labels: this.labels(), datasets: datasets as ChartConfiguration['data']['datasets'] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        // Bars/lines ease in on first draw and morph smoothly when filters change; off for reduced motion.
        animation: { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 650, easing: 'easeOutQuart' },
        indexAxis: horizontal ? 'y' : 'x',
        interaction: { mode: isDoughnut ? 'nearest' : 'index', intersect: isDoughnut },
        cutout: isDoughnut ? '62%' : undefined,
        scales: isDoughnut ? {} : (horizontal ? { x: valueAxis, y: catAxis } : { x: catAxis, y: valueAxis }),
        plugins: {
          legend: {
            display: this.legend(),
            position: 'top',
            align: 'end',
            labels: {
              usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 16, color: '#566b77',
              generateLabels: (chart: Chart) => Chart.defaults.plugins.legend.labels.generateLabels(chart).map((l, i) => {
                const src = this.series()[i];
                if (!src) return l;
                const c = src.legendColor ?? legendSwatch(src.color);
                return { ...l, fillStyle: c, strokeStyle: c };
              }),
            },
          },
          tooltip: {
            backgroundColor: '#ffffff', titleColor: '#103342', bodyColor: '#203643', borderColor: '#dde5e9', borderWidth: 1,
            padding: 12, cornerRadius: 12, titleFont: { weight: 600 }, usePointStyle: true, boxPadding: 4, caretSize: 6,
            callbacks: {
              label: (item: TooltipItem<'bar'>) => {
                const v = (horizontal ? item.parsed.x : item.parsed.y) as number;
                const raw = isDoughnut ? (item.raw as number) : v;
                return ` ${item.dataset.label}: ${fmtValue(raw, f, true)}`;
              },
            },
          },
        },
        onHover: (e: ChartEvent, els: ActiveElement[]) => {
          const t = e.native?.target as HTMLElement | undefined;
          if (t) t.style.cursor = this.clickable() && els.length ? 'pointer' : 'default';
        },
        onClick: (_e: ChartEvent, els: ActiveElement[]) => {
          if (!this.clickable() || !els.length) return;
          const el = els[0];
          this.emit(el.index, el.datasetIndex);
        },
      } as ChartConfiguration['options'],
    };
  }

  private emit(index: number, datasetIndex: number) {
    this.select.emit({ index, datasetIndex, label: this.labels()[index] ?? '' });
  }

  onKey(e: KeyboardEvent) {
    const n = this.labels().length;
    if (!n || !this.chart) return;
    let i = this.active();
    if (['ArrowRight', 'ArrowDown'].includes(e.key)) i = (i + 1) % n;
    else if (['ArrowLeft', 'ArrowUp'].includes(e.key)) i = (i - 1 + n) % n;
    else if ((e.key === 'Enter' || e.key === ' ') && i >= 0 && this.clickable()) { e.preventDefault(); this.emit(i, 0); return; }
    else return;
    e.preventDefault();
    this.active.set(i);
    const els = this.chart.data.datasets.map((_, di) => ({ datasetIndex: di, index: i }))
      .filter(x => this.chart!.getDatasetMeta(x.datasetIndex).data[i]);
    this.chart.setActiveElements(els);
    const p = this.chart.getDatasetMeta(0).data[i];
    this.chart.tooltip?.setActiveElements(els, { x: p?.x ?? 0, y: p?.y ?? 0 });
    this.chart.update();
  }

  clearActive() {
    if (!this.chart) return;
    this.active.set(-1);
    this.chart.setActiveElements([]);
    this.chart.tooltip?.setActiveElements([], { x: 0, y: 0 });
    this.chart.update();
  }
}
