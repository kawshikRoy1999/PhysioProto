import { ChangeDetectionStrategy, Component, computed, inject, input, signal, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { Appointment, DepartmentId, Invoice } from '../../core/data/models';
import * as A from '../../core/selectors/analytics';
import { ActionStore } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { FrontDeskStore } from '../../core/state/front-desk.service';
import { plannedVisits } from '../../core/selectors/front-desk';
import { UiService } from '../../core/state/ui.service';
import { formatDate, formatINR } from '../../core/utils/format';
import { Column, HOW, SHARED, TabDef, toneFor } from '../../shared';
import { packageRows } from '../../core/selectors/opportunities';
import { AthleteProgressComponent } from '../departments/athlete-progress.component';

type Section = 'overview' | 'visits' | 'assessments' | 'finance' | 'referrals';

function addDays(iso: string, n: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-client-360',
  imports: [RouterLink, AthleteProgressComponent, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!p()) {
      <pq-page-header title="Patient not found" [crumbs]="[{ label: 'Patient Journey', link: ['/journey'], query: back() }, { label: 'Not found' }]" />
      <pq-empty icon="alert" title="No patient “{{ id() }}” in the demo dataset">
        <a class="btn-primary mt-3" [routerLink]="['/journey']" [queryParams]="back()">Back to Patient Journey</a>
      </pq-empty>
    } @else {
      <pq-page-header [title]="p()!.client.name" subtitle="Fictional demo patient · All demo history across locations and departments (read-only)"
        [crumbs]="[{ label: 'Patient Journey', link: ['/journey'], query: back() }, { label: p()!.client.name + ' (' + p()!.client.id + ')' }]"
        [backTo]="{ link: ['/journey'], query: back() }">
        @if (activeAction(); as a) {
          <pq-status [status]="a.status" [label]="'Follow-up ' + a.id + ' · ' + a.status + ' · ' + staff(a.assigneeId)" />
          <a class="btn-primary" [routerLink]="['/actions']" [queryParams]="actionLink(a.id)"><pq-icon name="tasks" [size]="16" /> View existing action</a>
        } @else {
          <fluent-button type="button" appearance="primary" (click)="assign()"><pq-icon slot="start" name="plus" [size]="16" /> Assign follow-up</fluent-button>
        }
      </pq-page-header>

      <!-- Identity strip -->
      <div class="card card-pad flex flex-wrap items-center gap-x-8 gap-y-3">
        <div class="flex items-center gap-3">
          <span class="grid size-12 place-items-center rounded-full bg-brand-50 text-brand-600 text-[15px] font-semibold">{{ initials() }}</span>
          <div><p class="eyebrow">Patient ID</p><p class="font-semibold text-coal tnum">{{ p()!.client.id }}</p></div>
        </div>
        <div><p class="eyebrow">Home unit</p><p class="font-medium">{{ ln(p()!.client.homeLocationId) }}</p></div>
        <div><p class="eyebrow">Source patient ref.</p><p class="font-medium tnum flex items-center gap-1.5">{{ p()!.client.sourcePatientId }} <pq-source name="GritUp" /></p></div>
        <div>
          <p class="eyebrow">Referral status</p>
          @if (openRefs().length) {
            <pq-status status="Open" [label]="openRefs().length + ' open referral' + (openRefs().length > 1 ? 's' : '') + ' → ' + dn(openRefs()[0].departmentId)" />
          } @else if (p()!.referrals.length) { <pq-status status="All referrals converted" /> } @else { <pq-status status="No referrals" /> }
        </div>
      </div>

      @if (highlightRef(); as hr) {
        <div class="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-amber/30 bg-amber-50 px-3 py-2 text-[13px]" role="note">
          <pq-icon name="flag" [size]="15" class="text-amber-ink" />
          Opened from referral <strong>{{ hr.id }}</strong> ({{ dn(hr.originDepartmentId) }} · {{ ln(hr.originLocationId) }} → {{ dn(hr.departmentId) }} · {{ ln(hr.locationId) }}),
          eligible {{ d(hr.eligibleDate) }} — originating period {{ d(hr.eligibleDate).split(' ').slice(1).join(' ') }}. Highlighted below.
        </div>
      }

      <pq-tabs class="mt-4" [tabs]="tabs()" [active]="section()" (activeChange)="setSection($event)" label="Patient profile sections" />

      <div class="mt-4" role="tabpanel" [attr.aria-labelledby]="'tab-' + section()">
        @switch (section()) {
          @case ('overview') {
            <div class="grid grid-cols-1 gap-4">
              <div class="metric-strip grid-cols-2 sm:grid-cols-3 xl:grid-cols-5">
                <button type="button" class="px-4 py-3 text-left hover:bg-canvas/70 focus-visible:outline-offset-[-2px]" (click)="setSection('visits')">
                  <span class="eyebrow">Attended visits</span><span class="block text-[21px] font-semibold text-coal tnum">{{ attended().length }}</span>
                  <span class="text-[12px] text-muted">{{ visitDepts() }}</span>
                </button>
                <button type="button" class="px-4 py-3 text-left hover:bg-canvas/70 focus-visible:outline-offset-[-2px]" (click)="setSection('visits')">
                  <span class="eyebrow">Programmes</span><span class="block text-[21px] font-semibold text-coal tnum">{{ p()!.programmes.length }}</span>
                  <span class="text-[12px] text-muted">{{ progText() }}</span>
                </button>
                <button type="button" class="px-4 py-3 text-left hover:bg-canvas/70 focus-visible:outline-offset-[-2px]" (click)="setSection('assessments')">
                  <span class="eyebrow">Assessments</span><span class="block text-[21px] font-semibold text-coal tnum">{{ p()!.assessments.length }}</span>
                  <span class="text-[12px] text-muted">{{ assessSources() || 'None recorded' }}</span>
                </button>
                <button type="button" class="px-4 py-3 text-left hover:bg-canvas/70 focus-visible:outline-offset-[-2px]" (click)="setSection('finance')">
                  <span class="eyebrow">Outstanding</span><span class="block text-[21px] font-semibold text-coal tnum">{{ inr(fin().outstanding) }}</span>
                  <span class="text-[12px] text-muted">of {{ inr(fin().billed) }} billed</span>
                </button>
                <button type="button" class="px-4 py-3 text-left hover:bg-canvas/70 focus-visible:outline-offset-[-2px]" (click)="setSection('referrals')">
                  <span class="eyebrow">Referrals</span><span class="block text-[21px] font-semibold text-coal tnum">{{ p()!.referrals.length }}</span>
                  <span class="text-[12px] text-muted">{{ p()!.linkedActions.length }} linked action{{ p()!.linkedActions.length === 1 ? '' : 's' }}</span>
                </button>
              </div>
              <section class="card overflow-hidden" aria-label="Care and next steps" data-testid="care-strip">
                <div class="grid gap-px bg-line md:grid-cols-3">
                  <div class="bg-white px-5 py-3.5"><p class="eyebrow">Package</p>
                    @if (pack(); as k) {
                      <p class="mt-0.5 text-[13.5px] font-medium text-coal">{{ k.name }}</p>
                      <p class="text-[12.5px] text-muted">{{ k.used }} of {{ k.sessionsTotal }} sessions used, ends {{ d(k.expiryDate) }}</p>
                      <pq-target-bar class="mt-2 max-w-[220px]" [ratio]="k.utilisation" [label]="k.used + ' of ' + k.sessionsTotal" />
                    } @else { <p class="mt-0.5 text-[13px] text-muted">No running package</p> }
                  </div>
                  <div class="bg-white px-5 py-3.5"><p class="eyebrow">Other service</p>
                    @for (s of suitability(); track s.id) {
                      <p class="mt-0.5 text-[13.5px] font-medium text-coal">{{ dn(s.to) }}</p>
                      <p class="mt-1"><pq-status size="sm" [status]="s.review" /></p>
                      <p class="mt-1 text-[12.5px] text-muted">{{ s.by }}</p>
                    } @empty { <p class="mt-0.5 text-[13px] text-muted">Nothing recommended</p> }
                  </div>
                  <div class="bg-white px-5 py-3.5"><p class="eyebrow">Next visits</p>
                    @for (v of next(); track v.id) { <p class="mt-0.5 text-[13px]"><span class="font-medium text-coal tnum">{{ d(v.date) }}, {{ v.startHour }}:00</span> <span class="text-muted">· {{ dn(v.departmentId) }}</span></p> }
                    @empty { <p class="mt-0.5 text-[13px] text-muted">None booked</p> }
                  </div>
                </div>
              </section>
              <pq-panel title="Event timeline" subtitle="Newest first, grouped by month. Badges show which system each record comes from. Facts only — no diagnosis or clinical interpretation.">
                @for (g of timelineGroups(); track g.key; let gi = $index) {
                <div [class]="gi ? 'mt-5' : ''">
                  <button type="button" class="mb-2 flex w-full items-center gap-2 text-left text-[13px] font-semibold text-coal" (click)="toggleMonth(g.key)" [attr.aria-expanded]="monthOpen(g.key, gi)">
                    <span [class]="'text-muted transition-transform ' + (monthOpen(g.key, gi) ? '' : '-rotate-90')"><pq-icon name="chevron-down" [size]="14" /></span>
                    {{ g.label }} <span class="font-normal text-muted">· {{ g.items.length }} event{{ g.items.length === 1 ? '' : 's' }}</span>
                  </button>
                  @if (monthOpen(g.key, gi)) {
                <ol class="relative border-l-2 border-line ml-2 space-y-3">
                  @for (e of g.items; track e.refId + e.title) {
                    <li [class]="'relative pl-5 ' + (e.highlight ? 'rounded-lg bg-amber-50 py-2 pr-2 ring-1 ring-amber/40' : '')">
                      <span [class]="'absolute -left-[7px] top-1.5 size-3 rounded-full ring-2 ring-white ' + dot(e.kind)"></span>
                      <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span class="text-[12px] font-medium text-muted tnum w-24">{{ d(e.date) }}</span>
                        <span class="text-[11px] font-semibold uppercase tracking-wide text-muted">{{ e.kind }}</span>
                        <pq-source [name]="e.source" />
                        @if (e.highlight) { <pq-badge tone="warning" icon="flag">Selected referral</pq-badge> }
                      </div>
                      <p class="text-[13px] font-medium text-coal mt-0.5">{{ e.title }}</p>
                      <p class="text-[12.5px] text-muted">{{ e.detail }}</p>
                    </li>
                  }
                </ol>
                  }
                </div>
                }
              </pq-panel>
            </div>
          }

          @case ('visits') {
            <pq-panel title="Visits" subtitle="All appointments in demo history (any status)">
              <pq-data-table [rows]="p()!.appointments" [columns]="visitCols" caption="Patient visits" [defaultSort]="{ key: 'date', dir: 'desc' }" countNoun="appointments">
                <ng-template pqCell="status" let-r><pq-status [status]="r.status" /></ng-template>
                <ng-template pqCell="source" let-r><pq-source [name]="r.source" /></ng-template>
              </pq-data-table>
            </pq-panel>
            <pq-panel class="mt-4 block" title="Programmes">
              @for (pr of p()!.programmes; track pr.id) {
                <div class="flex flex-wrap items-center gap-3 rounded-lg border border-line p-3 mb-2">
                  <div class="flex-1 min-w-0"><p class="font-medium text-coal">{{ pr.name }} <span class="text-muted font-normal">· {{ pr.id }}</span></p>
                    <p class="text-[12.5px] text-muted">{{ dn(pr.departmentId) }} · {{ ln(pr.locationId) }} · ended {{ d(pr.endDate) }}</p></div>
                  <pq-status [status]="pr.status" /><pq-source [name]="pr.source" />
                </div>
              } @empty { <pq-empty title="No programme records" /> }
            </pq-panel>
          }

          @case ('assessments') {
            <div class="mb-3 flex items-start gap-2 rounded-lg border border-line bg-white p-3 text-[12.5px] text-muted">
              <pq-icon name="info" [size]="15" class="text-brand mt-0.5" />
              Illustrative indices / measurements in the demo data — not real device output, and no medical conclusion is drawn. Only the same metric, source and unit are compared.
            </div>
            @if (hasDevice()) { <pq-athlete-progress class="mb-4 block" [clientId]="id()" /> }
            @if (p()!.comparisons.length) {
              <div class="grid gap-3 md:grid-cols-3">
                @for (c of p()!.comparisons; track c.source + c.metric) {
                  <div class="card p-4">
                    <div class="flex items-center justify-between gap-2"><pq-source [name]="c.source" />
                      @if (c.source === delayedSource()) { <pq-status status="Simulated delayed" label="Source sample delayed" /> }
                    </div>
                    <p class="mt-2 text-[13px] font-semibold text-coal">{{ c.metric }}</p>
                    <div class="mt-2 grid grid-cols-2 gap-2 text-center">
                      <div class="rounded-lg bg-canvas p-2">
                        <p class="text-[11.5px] text-muted">{{ c.prior ? d(c.prior.date) : '—' }}</p>
                        <p class="text-[18px] font-semibold tnum text-ink">{{ c.prior?.value ?? '—' }}</p>
                      </div>
                      <div class="rounded-lg bg-brand-50 p-2">
                        <p class="text-[11.5px] text-muted">{{ d(c.latest.date) }}</p>
                        <p class="text-[18px] font-semibold tnum text-coal">{{ c.latest.value }}</p>
                      </div>
                    </div>
                    <p class="mt-2 text-[12.5px] tnum">Absolute change: <strong>{{ c.change === null ? '—' : (c.change > 0 ? '+' : '') + c.change }}</strong> {{ c.unit }}</p>
                  </div>
                }
              </div>
            } @else { <pq-empty title="No assessment records for this patient" /> }
            <pq-panel class="mt-4 block" title="Assessment records">
              <pq-info panel-actions title="Assessment comparison" [text]="HOW.assessments" />
              <pq-data-table [rows]="p()!.assessments" [columns]="assessCols" caption="Assessment records" [defaultSort]="{ key: 'date', dir: 'desc' }" countNoun="records">
                <ng-template pqCell="source" let-r><pq-source [name]="r.source" /></ng-template>
              </pq-data-table>
            </pq-panel>
          }

          @case ('finance') {
            <div class="grid grid-cols-3 gap-3 mb-4">
              <div class="card p-4"><p class="eyebrow">Billed (net)</p><p class="text-[20px] font-semibold text-coal tnum">{{ inr(fin().billed) }}</p></div>
              <div class="card p-4"><p class="eyebrow">Collected by period end</p><p class="text-[20px] font-semibold text-ok tnum">{{ inr(fin().paid) }}</p></div>
              <div class="card p-4"><p class="eyebrow">Outstanding</p><p class="text-[20px] font-semibold text-amber-ink tnum">{{ inr(fin().outstanding) }}</p></div>
            </div>
            <pq-panel title="Linked invoices" subtitle="Sample Tally snapshot · read-only — no payment or invoice editing">
              <pq-data-table [rows]="p()!.invoices" [columns]="invCols" caption="Patient invoices" countNoun="invoices">
                <ng-template pqCell="source" let-r><pq-source [name]="r.source" /></ng-template>
              </pq-data-table>
            </pq-panel>
          }

          @case ('referrals') {
            <div class="grid gap-4 lg:grid-cols-2">
              <pq-panel title="Referrals" subtitle="Supported facts from referral records only">
                @for (r of p()!.referrals; track r.id) {
                  <div [class]="'rounded-lg border p-3 mb-2 ' + (r.id === highlightRef()?.id ? 'border-amber/50 bg-amber-50' : 'border-line')">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="font-semibold text-coal"><span class="id-mono">{{ r.id }}</span></span>
                      <pq-status [status]="r.status" />
                      <pq-source [name]="r.source" />
                    </div>
                    <dl class="mt-2 grid grid-cols-[110px_1fr] gap-y-1 text-[13px]">
                      <dt class="text-muted">Originating</dt><dd>{{ dn(r.originDepartmentId) }} · {{ ln(r.originLocationId) }}</dd>
                      <dt class="text-muted">Destination</dt><dd class="font-medium">{{ dn(r.departmentId) }} · {{ ln(r.locationId) }}</dd>
                      <dt class="text-muted">Eligible</dt><dd>{{ d(r.eligibleDate) }}</dd>
                      <dt class="text-muted">Converted</dt><dd>{{ r.convertedDate ? d(r.convertedDate) : 'Not recorded' }}</dd>
                      <dt class="text-muted">Reason</dt><dd>{{ r.reason ?? '—' }}</dd>
                    </dl>
                  </div>
                } @empty { <pq-empty title="No referrals for this patient" /> }
              </pq-panel>
              <pq-panel title="Linked management actions" subtitle="Local Action Centre records · a completed follow-up is not a conversion">
                @for (a of p()!.linkedActions; track a.id) {
                  <a class="flex flex-wrap items-center gap-2 rounded-lg border border-line p-3 mb-2 hover:border-brand" [routerLink]="['/actions']" [queryParams]="actionLink(a.id)">
                    <span class="font-semibold text-coal"><span class="id-mono">{{ a.id }}</span></span>
                    <span class="flex-1 min-w-0 truncate text-[13px]">{{ a.title }}</span>
                    <pq-status [status]="a.status" />
                    <span class="w-full text-[12px] text-muted">{{ staff(a.assigneeId) }} · due {{ d(a.dueDate) }} · {{ a.priority }} priority</span>
                  </a>
                } @empty {
                  <pq-empty title="No actions linked yet" message="Use “Assign follow-up” to create a local management action.">
                    <fluent-button type="button" appearance="primary" class="mt-2" (click)="assign()"><pq-icon slot="start" name="plus" [size]="15" /> Assign follow-up</fluent-button>
                  </pq-empty>
                }
              </pq-panel>
            </div>
          }
        }
      </div>
    }
  `,
})
export class Client360Page {
  readonly HOW = HOW;
  readonly id = input.required<string>();
  private f = inject(FilterService);
  private ui = inject(UiService);
  private store = inject(ActionStore);
  private router = inject(Router);

  readonly p = computed(() => A.clientProfile(DATA, this.id(), this.store.actions()));
  readonly highlightRef = computed(() => {
    const rid = this.f.param('referralId');
    return this.p()?.referrals.find(r => r.id === rid) ?? null;
  });
  readonly timeline = computed(() => (this.p() ? A.clientTimeline(DATA, this.p()!, this.highlightRef()?.id) : []));
  readonly openRefs = computed(() => this.p()?.referrals.filter(r => r.status === 'Open') ?? []);
  /** Referral the follow-up is for: the highlighted one if open, else the first open one. */
  readonly targetRef = computed(() => {
    const h = this.highlightRef();
    return h && h.status === 'Open' ? h : this.openRefs()[0] ?? null;
  });
  readonly activeAction = computed(() => this.store.activeForReferral(this.targetRef()?.id));
  readonly attended = computed(() => this.p()?.appointments.filter(a => a.status === 'Attended') ?? []);
  readonly visitDepts = computed(() => [...new Set(this.attended().map(a => this.dn(a.departmentId)))].join(', ') || 'None');
  readonly progText = computed(() => this.p()!.programmes.map(x => `${x.status} ${formatDate(x.endDate)}`).join(', ') || 'None');
  readonly assessSources = computed(() => [...new Set(this.p()!.assessments.map(a => a.source))].join(' · '));
  readonly delayedSource = computed(() => DATA.sources.find(s => s.status.includes('delayed'))?.name ?? null);
  readonly fin = computed(() => {
    const inv = this.p()?.invoices ?? [];
    const billed = inv.reduce((a, i) => a + i.netAmount, 0), paid = inv.reduce((a, i) => a + i.paidByPeriodEnd, 0);
    return { billed, paid, outstanding: billed - paid };
  });
  readonly pack = computed(() => packageRows(DATA, this.f.scopeWith({ period: '2026-11', location: 'all', department: 'all' })).find(x => x.clientId === this.id()) ?? null);
  /** Suitability is only ever "approved" or "awaiting review". The app never decides it. */
  readonly suitability = computed(() => {
    const line = (id: string, to: string, review: string, reviewer: string | null) => ({ id, to, review, by: reviewer ? `Reviewed by ${this.staff(reviewer)}` : 'A practitioner has to decide first' });
    const refs = this.openRefs().map(r => { const v = DATA.reviewByReferral.get(r.id); return line(r.id, r.departmentId, v?.review ?? 'Awaiting practitioner review', v?.reviewerId ?? null); });
    return refs.length ? refs : DATA.x.recommendations.filter(r => r.clientId === this.id()).map(r => line(r.id, r.departmentId, r.review, r.reviewerId));
  });
  private desk = inject(FrontDeskStore);
  /** Planned visits, with bookings and changes made on the appointment board. */
  readonly next = computed(() => plannedVisits(DATA, this.desk.state()).filter(v => v.clientId === this.id() && v.status === 'Booked').sort((a, b) => a.date.localeCompare(b.date)).slice(0, 2));
  readonly hasDevice = computed(() => DATA.x.deviceTests.some(t => t.clientId === this.id()));
  readonly initials = computed(() => this.p()!.client.name.split(' ').map(x => x[0]).join('').slice(0, 2));

  readonly section = computed<Section>(() => {
    const s = this.f.param('section');
    return (['visits', 'assessments', 'finance', 'referrals'] as const).includes(s as never) ? (s as Section) : 'overview';
  });
  readonly tabs = computed<TabDef[]>(() => [
    { id: 'overview', label: 'Overview' },
    { id: 'visits', label: 'Visits & programmes', count: this.p()?.appointments.length ?? 0 },
    { id: 'assessments', label: 'Assessments', count: this.p()?.assessments.length ?? 0 },
    { id: 'finance', label: 'Financial summary', count: this.p()?.invoices.length ?? 0 },
    { id: 'referrals', label: 'Referrals & actions', count: (this.p()?.referrals.length ?? 0) + (this.p()?.linkedActions.length ?? 0) },
  ]);

  readonly visitCols: Column<Appointment>[] = [
    { key: 'date', label: 'Date', value: r => r.date, display: r => formatDate(r.date) },
    { key: 'time', label: 'Time', value: r => r.startHour, display: r => `${String(r.startHour).padStart(2, '0')}:00` },
    { key: 'dept', label: 'Department', value: r => this.dn(r.departmentId) },
    { key: 'site', label: 'Site', value: r => this.ln(r.locationId) },
    { key: 'staff', label: 'Staff', value: r => this.staff(r.staffId), hideSm: true },
    { key: 'duration', label: 'Duration', align: 'right', value: r => r.durationMinutes, display: r => `${r.durationMinutes} min` },
    { key: 'status', label: 'Status', value: r => r.status },
    { key: 'source', label: 'Source', value: r => r.source, sortable: false },
  ];
  readonly assessCols: Column<A.AssessmentRow | (typeof DATA.assessments)[number]>[] = [
    { key: 'date', label: 'Date', value: r => r.date, display: r => formatDate(r.date) },
    { key: 'source', label: 'Source', value: r => r.source },
    { key: 'metric', label: 'Metric', value: r => r.metric },
    { key: 'value', label: 'Value', align: 'right', value: r => r.value, display: r => `${r.value} ${r.unit}` },
    { key: 'context', label: 'Recorded at', value: r => `${this.dn(r.departmentId)} · ${this.ln(r.locationId)}`, hideSm: true },
  ];
  readonly invCols: Column<Invoice>[] = [
    { key: 'id', label: 'Invoice', value: r => r.id },
    { key: 'date', label: 'Date', value: r => r.date, display: r => formatDate(r.date) },
    { key: 'dept', label: 'Department / site', value: r => `${this.dn(r.departmentId)} · ${this.ln(r.locationId)}` },
    { key: 'net', label: 'Net billed', align: 'right', value: r => r.netAmount, display: r => formatINR(r.netAmount), total: rows => formatINR(rows.reduce((a, r) => a + r.netAmount, 0)) },
    { key: 'paid', label: 'Paid by period end', align: 'right', value: r => r.paidByPeriodEnd, display: r => formatINR(r.paidByPeriodEnd), total: rows => formatINR(rows.reduce((a, r) => a + r.paidByPeriodEnd, 0)) },
    { key: 'out', label: 'Outstanding', align: 'right', value: r => r.netAmount - r.paidByPeriodEnd, display: r => formatINR(r.netAmount - r.paidByPeriodEnd), total: rows => formatINR(rows.reduce((a, r) => a + r.netAmount - r.paidByPeriodEnd, 0)) },
    { key: 'source', label: 'Source', value: r => r.source, sortable: false },
  ];

  /** Return path: Patient Journey with the same filters/tab/status/search the user came from. */
  back() {
    const q = { ...this.f.query() };
    delete q['referralId']; delete q['section'];
    return q;
  }
  actionLink(id: string) { return { ...this.f.params({ department: 'all', location: 'all' }), actionId: id }; }
  setSection(s: string) { this.f.setLocal({ section: s === 'overview' ? null : s }); }

  assign() {
    const existing = this.activeAction();
    if (existing) { this.router.navigate(['/actions'], { queryParams: this.actionLink(existing.id) }); return; }
    const ref = this.targetRef();
    const c = this.p()!.client;
    const due = addDays(DATA.meta.referenceDate, 3);
    if (ref) {
      const assignee = DATA.staff.find(s => s.departmentId === ref.departmentId && s.locationId === ref.locationId)
        ?? DATA.staff.find(s => s.departmentId === ref.departmentId);
      this.ui.openActionDialog({
        clientId: c.id, referralId: ref.id, departmentId: ref.departmentId, locationId: ref.locationId,
        assigneeId: assignee?.id, title: `Arrange ${this.dn(ref.departmentId)} consultation`, priority: 'High', dueDate: due,
        lockReferral: true, opportunityId: `referral:${ref.departmentId}`, context: `Follow-up for ${c.name} on referral ${ref.id}. Assignment does not change the referral’s conversion status.`,
      });
    } else {
      const last = this.p()!.appointments[0];
      this.ui.openActionDialog({
        clientId: c.id, departmentId: (last?.departmentId ?? 'PHY') as DepartmentId, locationId: last?.locationId ?? null,
        priority: 'Medium', dueDate: due, title: `Follow up with ${c.name}`,
        context: `Patient-level action for ${c.name}. No open referral is linked.`,
      });
    }
  }

  /** Timeline grouped by month; the newest month is open, older ones collapse. */
  readonly timelineGroups = computed(() => {
    const out: { key: string; label: string; items: ReturnType<typeof A.clientTimeline> }[] = [];
    for (const e of this.timeline()) {
      const key = e.date.slice(0, 7);
      let g = out.find(x => x.key === key);
      if (!g) { g = { key, label: new Date(key + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }), items: [] }; out.push(g); }
      g.items.push(e);
    }
    return out;
  });
  private readonly monthToggles = signal<Record<string, boolean>>({});
  monthOpen(key: string, index: number) { return this.monthToggles()[key] ?? (index === 0 || this.timelineGroups()[index]?.items.some(e => e.highlight)); }
  toggleMonth(key: string) { const i = this.timelineGroups().findIndex(g => g.key === key); this.monthToggles.update(x => ({ ...x, [key]: !this.monthOpen(key, i) })); }
  dot(kind: string) {
    return ({ Visit: 'bg-[#12a5a0]', Programme: 'bg-coal', Referral: 'bg-amber', Invoice: 'bg-[#2f80ed]', Assessment: 'bg-[#d6336c]', Lead: 'bg-line-strong', Action: 'bg-critical' } as Record<string, string>)[kind] ?? 'bg-muted';
  }
  dn(id: string) { return DATA.departmentById.get(id as DepartmentId)?.name ?? id; }
  ln(id: string | null) { return id ? DATA.locationById.get(id)?.name ?? id : '—'; }
  staff(id: string) { return DATA.staffById.get(id)?.name ?? id; }
  d(iso: string) { return formatDate(iso); }
  inr(n: number) { return formatINR(n); }
  tone(s: string) { return toneFor(s); }
}
