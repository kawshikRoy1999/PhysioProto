import { ChangeDetectionStrategy, Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { DATA } from '../../core/data/dataset';
import { FilterService } from '../../core/state/filter.service';
import { formatDate, formatNumber } from '../../core/utils/format';
import { SHARED } from '../../shared';
import { SOURCE_META, SourceMeta } from './source-catalogue';

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-integrations',
  imports: [...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header title="Connected Systems" subtitle="Where the data comes from. Keep what works, connect what we can, build what is missing. All connections here are simulated."
      [crumbs]="[{ label: 'Overview', link: ['/dashboard'], query: f.params() }, { label: 'Connected Systems' }]">
      <span class="inline-flex items-center gap-1.5 text-[13px] text-muted"><pq-icon name="clock" [size]="15" /> Fixed source snapshot · {{ snapshot }}</span>
    </pq-page-header>

    <div class="grid gap-3 sm:grid-cols-3 mb-4">
      @for (s of strategy; track s.title) {
        <div class="card p-4">
          <p class="eyebrow">{{ s.title }}</p>
          <p class="mt-1 text-[13px] text-ink">{{ s.text }}</p>
        </div>
      }
    </div>

    <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      @for (s of sources(); track s.id) {
        <button type="button" (click)="open(s.id)" [attr.aria-label]="'Open details for ' + s.name"
          class="card p-4 text-left flex flex-col gap-2 transition-colors hover:border-brand/60 hover:bg-[#fdfdfd]">
          <div class="flex items-center gap-3">
            <pq-source-logo [name]="s.name" [size]="40" />
            <div class="min-w-0 flex-1">
              <p class="truncate text-[15px] font-semibold leading-tight text-coal">{{ s.name }}</p>
              <pq-status class="mt-1" size="sm" [status]="s.status" />
            </div>
          </div>
          <p class="text-[13px] text-muted min-h-[38px]">{{ s.meta?.purpose }}</p>
          <dl class="grid grid-cols-[110px_1fr] gap-y-1 text-[12.5px]">
            <dt class="text-muted">Proposed method</dt><dd class="font-medium">{{ s.method }}</dd>
            <dt class="text-muted">Mock freshness</dt><dd class="font-medium">{{ s.delayed ? 'Delayed sample' : 'Current sample' }}</dd>
            <dt class="text-muted">Last sample sync</dt><dd class="tnum">{{ fmt(s.lastSampleSync) }}</dd>
            <dt class="text-muted">Demo records</dt><dd class="tnum">{{ s.records }}</dd>
          </dl>
          <p class="mt-auto flex items-center gap-1.5 border-t border-line pt-2.5 text-[12.5px] text-muted"><pq-icon name="plug" [size]="14" /> Not connected — simulated</p>
        </button>
      }
      <div class="card p-4 flex flex-col gap-2 border-dashed border-line-strong shadow-none">
        <div class="flex items-center gap-3">
          <pq-source-logo name="Central platform" [size]="40" />
          <span class="text-[15px] font-semibold text-coal">Central platform</span>
        </div>
        <p class="text-[13px] text-muted">Proposed build: unified patient IDs, cross-service referrals, lead tracking, analytics and management actions.</p>
        <p class="text-[12.5px]">In this demo: referrals, leads and the local Action Centre ({{ actionsCount }} sample action).</p>
        <p class="mt-auto flex items-center gap-1.5 border-t border-line pt-2.5 text-[12.5px] text-muted"><pq-icon name="info" [size]="14" /> Prototype only — not a production system</p>
      </div>
    </div>

    <p class="mt-4 text-[12.5px] text-muted max-w-4xl">
      Source labels describe conceptual ownership, not confirmed interfaces. Data consolidation can use batch imports; transactional writes would need supported APIs and explicit ownership.
      Nothing here implies that a file export supports live booking. No credentials, sync or connection controls exist in this prototype.
    </p>

    <pq-drawer [open]="!!selected()" [title]="selected()?.name ?? ''" eyebrow="Simulated source" (closed)="close()"
      [subtitle]="selected() ? selected()!.method + ' · ' + selected()!.status : null">
      @if (selected(); as s) {
        <div class="flex flex-wrap items-center gap-1.5">
          <pq-source-logo class="mr-1.5" [name]="s.name" [size]="40" />
          <pq-status [status]="s.status" />
          <pq-status status="Not connected" label="Not connected — simulated" />
          <pq-badge tone="neutral" [icon]="false">verified = {{ s.verified }}</pq-badge>
        </div>
        @if (s.delayed) {
          <div class="mt-3 rounded-lg border border-amber/30 bg-amber-50 p-3 text-[13px]" role="alert">
            <p class="font-semibold text-amber-ink flex items-center gap-1.5"><pq-icon name="alert" [size]="15" /> Delayed sample input</p>
            <p class="mt-1">Last sample sync <strong>{{ fmt(s.lastSampleSync) }}</strong>, behind the 30 Nov snapshot. Delayed inputs may affect management visibility — assessment summaries from this source may be incomplete.</p>
          </div>
        }
        <dl class="mt-4 grid grid-cols-[150px_1fr] gap-y-2 text-[13px]">
          <dt class="text-muted">Purpose</dt><dd>{{ s.meta?.purpose }}</dd>
          <dt class="text-muted">Approach</dt><dd class="font-medium">{{ s.meta?.approach }}</dd>
          <dt class="text-muted">Proposed method</dt><dd>{{ s.method }}</dd>
          <dt class="text-muted">Last sample sync</dt><dd class="tnum">{{ fmt(s.lastSampleSync) }}</dd>
          <dt class="text-muted">Demo collections</dt><dd>{{ s.meta?.demoCollections?.join(', ') }} · {{ s.records }} records</dd>
        </dl>
        <h3 class="section-title mt-5 mb-1.5">Example data categories</h3>
        <ul class="list-disc pl-5 text-[13px] space-y-1">@for (c of s.meta?.categories ?? []; track c) { <li>{{ c }}</li> }</ul>
        <h3 class="section-title mt-5 mb-1.5">Proposed system ownership</h3>
        <p class="text-[13px]">{{ s.meta?.ownership }}</p>
        <h3 class="section-title mt-5 mb-1.5">Technical validation questions</h3>
        <ol class="list-decimal pl-5 text-[13px] space-y-1">@for (q of s.meta?.questions ?? []; track q) { <li>{{ q }}</li> }</ol>
        <p class="mt-5 rounded-lg bg-canvas p-3 text-[12px] text-muted">This prototype makes no network requests, stores no credentials and does not replace {{ s.name }}. To be confirmed in discovery.</p>
      }
    </pq-drawer>
  `,
})
export class IntegrationsPage {
  readonly f = inject(FilterService);
  readonly snapshot = formatDate(DATA.meta.referenceDate);
  readonly actionsCount = DATA.actions.length;
  readonly strategy = [
    { title: 'Retain', text: 'Keep GritUp for patient management and Tally for accounting where they work today.' },
    { title: 'Integrate', text: 'Consolidate HRMS, VALD, VO2 Master and OVR outputs through batch import or APIs, subject to vendor validation.' },
    { title: 'Build', text: 'Central platform for unified IDs, cross-referrals, lead tracking, analytics and management actions.' },
  ];

  private recordCount(name: string) {
    switch (name) {
      case 'GritUp': return DATA.appointments.length + DATA.programmes.length;
      case 'Tally': return DATA.invoices.length + DATA.expenses.length;
      case 'HRMS': return DATA.staff.length + DATA.capacity.length;
      case 'Sheets / Excel': return DATA.targets.length;
      default: return DATA.assessments.filter(a => a.source === name).length;
    }
  }

  readonly sources = computed(() => DATA.sources.map(s => ({
    ...s, meta: SOURCE_META[s.name] as SourceMeta | undefined, delayed: s.status.toLowerCase().includes('delayed'), records: formatNumber(this.recordCount(s.name)),
  })));
  readonly selected = computed(() => this.sources().find(s => s.id === this.f.param('source')) ?? null);

  open(id: string) { this.f.setLocal({ source: id }, false); }
  close() { this.f.setLocal({ source: null }); }
  fmt(s: string) { return formatDate(s.replace(' ', 'T')); }
}
