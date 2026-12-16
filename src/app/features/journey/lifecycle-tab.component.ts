import { ChangeDetectionStrategy, Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { DepartmentId } from '../../core/data/models';
import { acquisition, AcquisitionRow, acquisitionTotals, CHANNELS, firstChannel, lifecycleStages, PatientOpportunityRow, patientOpportunities, retention } from '../../core/selectors/lifecycle';
import { ActionStore, DEFAULT_DUE_DATE } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { UiService } from '../../core/state/ui.service';
import { formatINR, formatPct } from '../../core/utils/format';
import { ChartSeries, Column, PALETTE, SHARED } from '../../shared';

const KIND_GROUP: Record<PatientOpportunityRow['kind'], string> = { Referral: 'referral', Renewal: 'renewal', 'Other service': 'crossservice' };

/** Patient Journey → Lifecycle and retention. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-lifecycle-tab',
  imports: [RouterLink, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card overflow-hidden" aria-labelledby="lc-h">
      <header class="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <div><h2 id="lc-h" class="section-title">Where patients are now</h2><p class="text-[12.5px] text-muted">A patient can be in several stages at once and can start at any of them, so this is not a funnel. Select a stage to list its patients.</p></div>
        <div class="pq-seg max-w-full overflow-x-auto" role="group" aria-label="First enquiry channel">
          @for (c of channels; track c) {
            <fluent-button type="button" size="small" [attr.appearance]="channel() === c ? 'primary' : 'subtle'" [attr.aria-pressed]="channel() === c" (click)="f.setLocal({ channel: c })">{{ c ?? 'All channels' }}</fluent-button>
          }
        </div>
      </header>
      <div class="grid grid-cols-2 gap-px border-t border-line bg-white sm:grid-cols-4 xl:grid-cols-7" role="group" aria-label="Lifecycle stages">
        @for (s of stages(); track s.id) {
          <button type="button" class="flex flex-col items-start justify-start bg-white px-4 py-3 shadow-[0_0_0_1px_var(--color-line)] text-left transition-colors hover:bg-canvas" [class.!bg-brand-50]="stage() === s.id" [attr.aria-pressed]="stage() === s.id" [attr.data-stage]="s.id" (click)="f.setLocal({ stage: stage() === s.id ? null : s.id })">
            <span class="block text-[12.5px] font-medium leading-[17px] text-coal">{{ s.label }}</span>
            <span class="mt-1 block font-[family-name:var(--font-heading)] text-[22px] font-bold leading-7 tnum text-coal">{{ s.clientIds.length }}</span>
            <span class="block text-[12px] leading-[16px] text-muted">{{ s.note }}</span>
          </button>
        }
      </div>
      @if (stageRows(); as rows) {
        <div class="border-t border-line p-4 sm:p-5">
          <pq-data-table [rows]="rows" [columns]="stageCols" [clickable]="true" [dense]="true" [pageSize]="8" [searchable]="true" [searchText]="stageSearch" searchPlaceholder="Search patient…" [heading]="stageLabel()"
            caption="Patients in this stage" countNoun="patients" [rowLabel]="openLabel" (rowClick)="open($event.clientId)" emptyTitle="No patients in this stage" emptyText="Choose another channel or widen the filters." />
        </div>
      }
    </section>

    <div class="mt-4 grid gap-4 xl:grid-cols-12">
      <pq-panel class="xl:col-span-7" title="Retention" subtitle="For the selected period, locations and departments">
        <dl class="metric-strip grid-cols-2 sm:grid-cols-3">
          @for (k of retentionKpis(); track k.label) {
            <div class="drawer-stat"><dt class="drawer-stat-label">{{ k.label }}</dt><dd class="drawer-stat-value">{{ k.value }}</dd><dd class="drawer-stat-sub">{{ k.sub }}</dd></div>
          }
        </dl>
      </pq-panel>
      <pq-panel class="xl:col-span-5" title="Reasons for leaving early" [subtitle]="ret().discontinued + ' of ' + ret().total + ' programmes that ended were stopped early'">
        @if (ret().reasons.length) {
          <pq-chart [labels]="reasonLabels()" [series]="reasonSeries()" [horizontal]="true" [legend]="false" format="number" [clickable]="false" [height]="ret().reasons.length * 38 + 40" ariaLabel="Reasons recorded for stopped programmes" />
          <p class="mt-2 text-[12px] text-muted">Recorded reasons only. Small numbers: one case changes the picture.</p>
        } @else { <pq-empty icon="check-circle" title="No programme stopped early" message="No stopped programme was recorded in this selection." /> }
      </pq-panel>
    </div>

    <pq-panel class="mt-4 block" title="Where new patients come from" subtitle="Cost per new patient uses recorded marketing spend. Billed so far is history, not a predicted lifetime value.">
      <pq-data-table [rows]="acq()" [columns]="acqCols" [dense]="true" caption="Acquisition by channel" exportName="acquisition-by-channel" countNoun="channels" />
    </pq-panel>

    <pq-panel class="mt-4 block" title="Patients to follow up" subtitle="Referrals, renewals and recommended services. A practitioner decides whether another service suits the patient.">
      <pq-data-table [rows]="opps()" [columns]="oppCols" [dense]="true" [pageSize]="10" [clickable]="true" [searchable]="true" [search]="f.param('q') ?? ''" (searchChange)="f.setLocal({ q: $event || null })" [searchText]="oppSearch"
        searchPlaceholder="Search patient or ID…" caption="Patients to follow up" countNoun="rows" exportName="patients-to-follow-up" [rowLabel]="openLabel" (rowClick)="open($event.clientId, $event.referralId)"
        emptyTitle="Nobody to follow up" emptyText="Clear the search or widen the filters.">
        <ng-template pqCell="client" let-r><span class="font-medium text-coal">{{ r.clientName }}</span> <span class="block text-[12px] text-muted id-mono">{{ r.clientId }}</span></ng-template>
        <ng-template pqCell="programme" let-r><span class="block">{{ r.programme }}</span><span class="block text-[12px] text-muted">{{ r.programmeStatus }}</span></ng-template>
        <ng-template pqCell="review" let-r>@if (r.review === 'Not needed') { <span class="text-muted">Not needed</span> } @else { <pq-status size="sm" [status]="r.review" /> }</ng-template>
        <ng-template pqCell="assignee" let-r>
          @if (r.actionId) { <a class="link" [routerLink]="['/actions']" [queryParams]="f.params({ actionId: r.actionId })" (click)="$event.stopPropagation()">{{ staff(r.assigneeId) }}</a> }
          @else { <button type="button" class="pq-more !px-1" (click)="$event.stopPropagation(); assign(r)" [attr.aria-label]="'Assign a follow-up for ' + r.clientName"><pq-icon name="plus" [size]="14" /> Assign</button> }
        </ng-template>
      </pq-data-table>
    </pq-panel>
  `,
})
export class LifecycleTabComponent {
  readonly f = inject(FilterService);
  private store = inject(ActionStore);
  private ui = inject(UiService);
  private router = inject(Router);

  readonly channels: (string | null)[] = [null, ...CHANNELS];
  readonly channel = computed(() => CHANNELS.find(c => c === this.f.param('channel')) ?? null);
  readonly stages = computed(() => lifecycleStages(DATA, this.f.scope(), this.channel()));
  readonly stage = computed(() => this.stages().find(s => s.id === this.f.param('stage'))?.id ?? null);
  readonly stageLabel = computed(() => this.stages().find(s => s.id === this.stage())?.label ?? '');
  readonly stageRows = computed(() => this.stages().find(s => s.id === this.stage())?.clientIds.map(id => ({ clientId: id, name: DATA.clientById.get(id)?.name ?? id, channel: firstChannel(DATA).get(id) ?? 'Not recorded' })) ?? null);
  readonly ret = computed(() => retention(DATA, this.f.scope()));
  readonly retentionKpis = computed(() => {
    const r = this.ret();
    return [
      { label: 'Programmes completed', value: formatPct(r.completionRate), sub: r.total ? `${r.completed} of ${r.total} that ended` : 'None ended in this period' },
      { label: 'Returning patients', value: formatPct(r.returningRate), sub: r.returning === null ? 'Needs an earlier month' : `${r.returning} of ${r.priorActive} from the month before` },
      { label: 'Moved to another service', value: formatPct(r.crossServiceRate), sub: r.crossServiceEligible ? `${r.crossServiceConverted} of ${r.crossServiceEligible} referrals` : 'No referrals' },
      { label: 'Sessions used', value: formatPct(r.packageUse), sub: `${r.sessionsUsed} of ${r.sessionsTotal} in ${r.packages} packages` },
      { label: 'Awaiting a call', value: String(r.awaitingFollowUp), sub: `of ${r.openReferrals} open referrals` },
      { label: 'Feedback', value: r.feedback === null ? '—' : `${r.feedback.toFixed(1)} / 5`, sub: `${r.feedbackCount} replies, ${r.lowFeedback} scored 3 or lower` },
    ];
  });
  readonly reasonLabels = computed(() => this.ret().reasons.map(r => r.reason));
  readonly reasonSeries = computed<ChartSeries[]>(() => [{ label: 'Programmes', data: this.ret().reasons.map(r => r.count), color: PALETTE.critical }]);
  readonly acq = computed(() => acquisition(DATA, this.f.scope()));
  readonly opps = computed(() => patientOpportunities(DATA, this.f.scope(), this.store.actions()));

  readonly stageCols: Column<{ clientId: string; name: string; channel: string }>[] = [
    { key: 'name', label: 'Patient', value: r => r.name }, { key: 'id', label: 'Patient ID', value: r => r.clientId }, { key: 'channel', label: 'First enquiry channel', value: r => r.channel },
  ];
  readonly stageSearch = (r: { clientId: string; name: string }) => `${r.name} ${r.clientId}`;
  readonly acqCols: Column<AcquisitionRow>[] = [
    { key: 'channel', label: 'Channel', value: r => r.channel },
    { key: 'enquiries', label: 'Enquiries', align: 'right', value: r => r.enquiries, total: rows => String(acquisitionTotals(rows).enquiries) },
    { key: 'converted', label: 'Became patients', align: 'right', value: r => r.converted, total: rows => String(acquisitionTotals(rows).converted) },
    { key: 'rate', label: 'Conversion', align: 'right', value: r => r.rate, display: r => formatPct(r.rate), total: rows => formatPct(acquisitionTotals(rows).rate) },
    { key: 'spend', label: 'Marketing spend', align: 'right', value: r => r.spend, display: r => formatINR(r.spend), total: rows => formatINR(acquisitionTotals(rows).spend), hideSm: true },
    { key: 'cost', label: 'Cost per new patient', align: 'right', value: r => r.cost, display: r => formatINR(r.cost), total: rows => formatINR(acquisitionTotals(rows).cost) },
    { key: 'realised', label: 'Billed so far', align: 'right', value: r => r.realised, display: r => formatINR(r.realised), total: rows => formatINR(acquisitionTotals(rows).realised), hideSm: true },
  ];
  readonly oppCols: Column<PatientOpportunityRow>[] = [
    { key: 'client', label: 'Patient', value: r => r.clientName },
    { key: 'kind', label: 'Opportunity', value: r => `${r.kind} · ${this.dn(r.toDepartmentId)}`, wrap: true },
    { key: 'programme', label: 'Programme', value: r => r.programme, hideSm: true, wrap: true },
    { key: 'services', label: 'Services used', value: r => r.services.map(s => this.dn(s)).join(', ') || '—', hideSm: true, wrap: true },
    { key: 'review', label: 'Practitioner review', value: r => r.review, hideSm: true },
    { key: 'follow', label: 'Follow-up', value: r => r.followUp, hideSm: true, wrap: true },
    { key: 'assignee', label: 'Assigned to', value: r => this.staff(r.assigneeId) },
    { key: 'record', label: 'Record ID', value: r => r.recordId, csvOnly: true },
  ];
  readonly oppSearch = (r: PatientOpportunityRow) => `${r.clientName} ${r.clientId} ${r.recordId} ${r.kind}`;
  readonly openLabel = (r: { clientId: string }) => `Open profile of ${DATA.clientById.get(r.clientId)?.name ?? r.clientId}`;

  open(id: string, referralId: string | null = null) { this.router.navigate(['/patients', id], { queryParams: { ...this.f.query(), ...(referralId ? { referralId } : {}) } }); }
  assign(r: PatientOpportunityRow) {
    const owner = DATA.staff.find(s => s.departmentId === r.toDepartmentId && s.locationId === r.locationId);
    this.ui.openActionDialog({
      departmentId: r.toDepartmentId, locationId: r.locationId, clientId: r.clientId, referralId: r.referralId, lockReferral: !!r.referralId,
      opportunityId: `${KIND_GROUP[r.kind]}:${r.toDepartmentId}`, opportunityLabel: `${r.kind} · ${r.clientName}`,
      title: r.kind === 'Renewal' ? `Discuss the next package with ${r.clientName}` : `Arrange ${this.dn(r.toDepartmentId)} consultation for ${r.clientName}`,
      priority: r.review === 'Awaiting practitioner review' ? 'Low' : 'Medium', assigneeId: owner?.id, dueDate: DEFAULT_DUE_DATE,
      notes: `${r.recordId}. ${r.review === 'Not needed' ? '' : r.review + '. '}${r.followUp}.`,
    });
  }
  dn(id: string) { return DATA.departmentById.get(id as DepartmentId)?.name ?? id; }
  staff(id: string | null) { return id ? DATA.staffById.get(id)?.name ?? id : ''; }
}
