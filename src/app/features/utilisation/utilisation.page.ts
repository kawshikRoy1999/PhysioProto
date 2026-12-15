import { ChangeDetectionStrategy, Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { Appointment, DepartmentId, Invoice } from '../../core/data/models';
import * as A from '../../core/selectors/analytics';
import { FilterService } from '../../core/state/filter.service';
import { formatDate, formatHours, formatINR, formatNumber, formatPct } from '../../core/utils/format';
import { scopeLabel } from '../../core/utils/scope-label';
import { ChartSelection, ChartSeries, Column, HOW, SHARED, TabDef, groupColor, toneFor } from '../../shared';
import { HeatmapTabComponent } from './heatmap-tab.component';
import { ScorecardsTabComponent } from './scorecards-tab.component';
import { StaffInsightComponent } from './staff-insight.component';

type Tab = 'staff' | 'rooms' | 'equipment' | 'scorecards' | 'heatmap';

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-utilisation',
  imports: [RouterLink, HeatmapTabComponent, ScorecardsTabComponent, StaffInsightComponent, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header title="Staff & Resources" [subtitle]="'How much available staff, room and equipment time was used · ' + scopeText()"
      [crumbs]="crumbs()">
      <a class="btn-secondary" [routerLink]="['/reports', 'staff']" [queryParams]="q()"><pq-icon name="report" [size]="16" /> Staff report</a>
    </pq-page-header>

    <div class="metric-strip grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
      <pq-kpi label="Staff utilisation" icon="gauge" [value]="pct(staffTot().utilisation)" [progress]="staffTot().utilisation"
        [tone]="(staffTot().utilisation ?? 1) < 0.65 ? 'warning' : 'normal'" [sub]="'Attended ÷ available · ' + staffRows().length + ' staff'" [how]="HOW.staffUtil" />
      <pq-kpi label="Attended hours" icon="clock" [value]="hrs(staffTot().attendedMinutes)" sub="Sum of attended appointment durations" />
      <pq-kpi label="Available hours" icon="calendar" [value]="hrs(staffTot().availableMinutes)" sub="Staff capacity (planning input)" />
      <pq-kpi label="Room utilisation" icon="building" [value]="pct(roomTot().utilisation)" [sub]="hrs(roomTot().attendedMinutes) + ' of ' + hrs(roomTot().availableMinutes) + ' · ' + roomRows().length + ' rooms'"
        [link]="null" [how]="HOW.roomUtil" />
      <pq-kpi label="Equipment utilisation" icon="activity" [value]="equipRows().length ? pct(equipTot().utilisation) : '—'"
        [sub]="equipRows().length ? hrs(equipTot().attendedMinutes) + ' of ' + hrs(equipTot().availableMinutes) + ' · ' + equipRows().length + ' items' : 'No equipment capacity data in this scope'" [how]="HOW.equipmentUtil" />
    </div>

    <pq-tabs class="mt-5" [tabs]="tabs()" [active]="tab()" (activeChange)="setTab($event)" label="Resource type" />

    <div class="mt-4" role="tabpanel" [attr.aria-labelledby]="'tab-' + tab()">
      @switch (tab()) {
        @case ('scorecards') { <pq-scorecards-tab /> }
        @case ('heatmap') { <pq-heatmap-tab /> }
        @case ('staff') {
          <div class="grid grid-cols-1 gap-4">
            <pq-panel title="How busy each team member was" subtitle="Colour = department. Line = 65%. Click a bar.">
              @if (staffRows().length) {
                <pq-chart [labels]="staffChart().labels" [series]="staffChart().series" [horizontal]="true" format="pct" [legend]="false" [threshold]="0.65" [suggestedMax]="1"
                  [height]="Math.max(120, staffRows().length * 28 + 40)" ariaLabel="Staff utilisation by employee" (select)="openStaffIdx($event)" />
              } @else { <pq-empty title="No staff capacity in this scope" /> }
            </pq-panel>
            <pq-panel title="Team members" [subtitle]="staffRows().length + ' people. Click a row for their appointments and invoices.'">
              <pq-data-table [rows]="staffRows()" [columns]="staffCols" [rowKey]="staffKey" [clickable]="true" [pageSize]="12" caption="Staff utilisation" [rowLabel]="staffLabel"
                (rowClick)="openStaff($event.staffId)" [defaultSort]="{ key: 'util', dir: 'asc' }" [exportName]="'staff-utilisation-' + scope().period" countNoun="staff">
                <ng-template pqCell="name" let-r><span class="block sm:whitespace-nowrap font-medium text-coal">{{ r.name }}</span><span class="block sm:whitespace-nowrap text-[12.5px] text-muted">{{ r.role }}</span></ng-template>
                <ng-template pqCell="scope" let-r><span class="block sm:whitespace-nowrap text-[13px]">{{ dn(r.departmentId) }}</span><span class="block sm:whitespace-nowrap text-[12.5px] text-muted">{{ ln(r.locationId) }}</span></ng-template>
                <ng-template pqCell="util" let-r>
                  <span [class]="'inline-flex items-center gap-1.5 tnum font-semibold ' + ((r.utilisation ?? 1) < 0.65 ? 'text-amber-ink' : 'text-ink')">
                    @if ((r.utilisation ?? 1) < 0.65) { <span class="size-2 rounded-full bg-amber" aria-hidden="true"></span><span class="sr-only">Below 65% threshold</span> }
                    {{ pct(r.utilisation) }}
                  </span>
                </ng-template>
                <ng-template pqCell="appts" let-r>
                  <span class="inline-flex gap-1.5 text-[12.5px] tnum">
                    <a class="link" [routerLink]="['/reports', 'appointments']" [queryParams]="apptQ(r, 'Attended')" (click)="$event.stopPropagation()" [attr.aria-label]="r.attended + ' attended appointments'">{{ r.attended }}</a>
                    <span class="text-muted">/</span>
                    <a class="text-amber-ink hover:underline" [routerLink]="['/reports', 'appointments']" [queryParams]="apptQ(r, 'Cancelled')" (click)="$event.stopPropagation()" [attr.aria-label]="r.cancelled + ' cancelled'">{{ r.cancelled }}</a>
                    <span class="text-muted">/</span>
                    <a class="text-critical hover:underline" [routerLink]="['/reports', 'appointments']" [queryParams]="apptQ(r, 'No-show')" (click)="$event.stopPropagation()" [attr.aria-label]="r.noShow + ' no-shows'">{{ r.noShow }}</a>
                  </span>
                </ng-template>
              </pq-data-table>
              <p class="mt-2 text-[12px] text-muted">Appointments column: attended / cancelled / no-show — each opens the Operations report.</p>
            </pq-panel>
          </div>
        }
        @case ('rooms') {
          <pq-panel title="Rooms" subtitle="Demo room list (not a confirmed inventory). Click a room for its appointments.">
            <pq-data-table [rows]="roomRows()" [columns]="resCols" [rowKey]="resKey" [clickable]="true" caption="Room utilisation" [rowLabel]="resLabel"
              (rowClick)="openRes($event.resourceId)" [defaultSort]="{ key: 'util', dir: 'asc' }" [exportName]="'room-utilisation-' + scope().period" countNoun="rooms"
              emptyTitle="No room capacity data in this scope" />
          </pq-panel>
        }
        @case ('equipment') {
          <pq-panel title="Equipment" subtitle="Equipment with booking data in the demo. Click an item for its appointments.">
            @if (equipRows().length) {
              <pq-data-table [rows]="equipRows()" [columns]="resCols" [rowKey]="resKey" [clickable]="true" caption="Equipment utilisation" [rowLabel]="resLabel"
                (rowClick)="openRes($event.resourceId)" [defaultSort]="{ key: 'util', dir: 'asc' }" [exportName]="'equipment-utilisation-' + scope().period" countNoun="items" />
            } @else {
              <pq-empty icon="activity" title="No equipment capacity data in this demo" message="The selected departments/sites have no equipment IDs in the demo data — this is not 0% utilisation." />
            }
          </pq-panel>
        }
      }
    </div>

    <div class="mt-4 rounded-xl border border-line bg-white p-4 text-[12.5px] text-muted leading-relaxed">
      <p class="font-semibold text-coal mb-1 flex items-center gap-1.5"><pq-icon name="info" [size]="15" /> How to read this screen</p>
      Available hours are a planning figure in the demo data. Used hours are the length of attended appointments. Revenue uses the employee named on each invoice.
      It does not measure clinical quality, compensation, profit by employee, KRA completion or actual timesheets. HRMS and GritUp are proposed source labels only.
      Location and department filters apply to used and available hours alike.
    </div>

    <!-- Staff drawer -->
    <pq-drawer [focusField]="false" [open]="!!staffDetail()" [title]="staffDetail()?.name ?? ''" eyebrow="Staff detail" [wide]="true"
      [subtitle]="staffDetail() ? staffDetail()!.role + ' · ' + dn(staffDetail()!.departmentId) + ' · ' + ln(staffDetail()!.locationId) + ' · ' + scope().periodDef.label : null"
      (closed)="close()">
      @if (staffDetail(); as s) {
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div class="rounded-lg bg-canvas p-3"><p class="text-[12px] text-muted">Utilisation</p><p class="text-[18px] font-semibold tnum" [class.text-amber-ink]="(s.utilisation ?? 1) < 0.65">{{ pct(s.utilisation) }}</p></div>
          <div class="rounded-lg bg-canvas p-3"><p class="text-[12px] text-muted">Attended / available</p><p class="text-[14px] font-semibold tnum">{{ hrs(s.attendedMinutes) }} / {{ hrs(s.availableMinutes) }}</p></div>
          <div class="rounded-lg bg-canvas p-3"><p class="text-[12px] text-muted">Attributed revenue</p><p class="text-[14px] font-semibold tnum">{{ inr(s.revenue) }}</p></div>
          <div class="rounded-lg bg-canvas p-3"><p class="text-[12px] text-muted">Appointments</p><p class="text-[14px] font-semibold tnum">{{ s.attended }} · {{ s.cancelled }} · {{ s.noShow }}</p><p class="text-[11px] text-muted">att. · canc. · no-show</p></div>
        </div>
        <div class="mt-3 flex flex-wrap gap-2">
          <a class="btn-secondary btn-sm" [routerLink]="['/reports', 'staff']" [queryParams]="q({ q: s.name })">Staff report</a>
          <a class="btn-secondary btn-sm" [routerLink]="['/reports', 'appointments']" [queryParams]="q({ staffId: s.staffId, department: s.departmentId })">All appointments</a>
        </div>
        <pq-staff-insight [staffId]="s.staffId" />
        <h3 class="section-title mt-5 mb-2">Invoices attributed ({{ staffInvoices().length }})</h3>
        <pq-data-table [rows]="staffInvoices()" [columns]="invCols" [clickable]="true" [pageSize]="6" caption="Staff invoices" [rowLabel]="clientRowLabel"
          (rowClick)="openClient($event.clientId)" countNoun="invoices" emptyTitle="No invoices for this staff member in scope" />
        <h3 class="section-title mt-5 mb-2">Appointments in scope ({{ staffAppts().length }})</h3>
        <pq-data-table [rows]="staffAppts()" [columns]="apptCols" [clickable]="true" [pageSize]="8" [searchable]="true" [searchText]="apptSearch" searchPlaceholder="Search patient…"
          caption="Staff appointments" [rowLabel]="clientRowLabel" (rowClick)="openClient($event.clientId)" countNoun="appointments" [defaultSort]="{ key: 'date', dir: 'asc' }">
          <ng-template pqCell="status" let-r><pq-status [status]="r.status" /></ng-template>
        </pq-data-table>
      }
    </pq-drawer>

    <!-- Resource drawer -->
    <pq-drawer [open]="!!resDetail()" [title]="resDetail()?.label ?? ''" [eyebrow]="tab() === 'equipment' ? 'Equipment detail' : 'Room detail'" [wide]="true"
      [subtitle]="resDetail() ? resDetail()!.resourceId + ' · ' + scope().periodDef.label + ' · read-only, no booking edits' : null" (closed)="close()">
      @if (resDetail(); as r) {
        <div class="grid grid-cols-3 gap-2">
          <div class="rounded-lg bg-canvas p-3"><p class="text-[12px] text-muted">Utilisation</p><p class="text-[18px] font-semibold tnum">{{ pct(r.utilisation) }}</p></div>
          <div class="rounded-lg bg-canvas p-3"><p class="text-[12px] text-muted">Used hours</p><p class="text-[15px] font-semibold tnum">{{ hrs(r.attendedMinutes) }}</p></div>
          <div class="rounded-lg bg-canvas p-3"><p class="text-[12px] text-muted">Available hours</p><p class="text-[15px] font-semibold tnum">{{ hrs(r.availableMinutes) }}</p></div>
        </div>
        <h3 class="section-title mt-5 mb-2">Matched attended appointments ({{ resAppts().length }})</h3>
        <pq-data-table [rows]="resAppts()" [columns]="apptCols" [clickable]="true" [pageSize]="10" caption="Resource appointments" [rowLabel]="clientRowLabel"
          (rowClick)="openClient($event.clientId)" countNoun="appointments" [defaultSort]="{ key: 'date', dir: 'asc' }">
          <ng-template pqCell="status" let-r><pq-status [status]="r.status" /></ng-template>
        </pq-data-table>
      }
    </pq-drawer>
  `,
})
export class UtilisationPage {
  readonly HOW = HOW;
  readonly Math = Math;
  private f = inject(FilterService);
  private router = inject(Router);
  readonly scope = this.f.scope;
  readonly scopeText = computed(() => scopeLabel(this.scope()));

  readonly tab = computed<Tab>(() => { const t = this.f.param('tab'); return t === 'rooms' || t === 'equipment' || t === 'scorecards' || t === 'heatmap' ? t : 'staff'; });
  readonly staffRows = computed(() => A.staffUtilisation(DATA, this.scope()).filter(r => r.availableMinutes > 0 || r.appointments > 0));
  readonly roomRows = computed(() => A.resourceUtilisation(DATA, this.scope(), 'room'));
  readonly equipRows = computed(() => A.resourceUtilisation(DATA, this.scope(), 'equipment'));
  readonly staffTot = computed(() => A.staffUtilTotals(DATA, this.scope()));
  readonly roomTot = computed(() => A.utilisationTotals(this.roomRows()));
  readonly equipTot = computed(() => A.utilisationTotals(this.equipRows()));
  readonly tabs = computed<TabDef[]>(() => [
    { id: 'staff', label: 'Staff', count: this.staffRows().length },
    { id: 'rooms', label: 'Rooms', count: this.roomRows().length },
    { id: 'equipment', label: 'Equipment', count: this.equipRows().length },
    { id: 'scorecards', label: 'Scorecards' },
    { id: 'heatmap', label: 'Week by hour' },
  ]);
  readonly crumbs = computed(() => {
    const s = this.scope();
    const c: { label: string; link?: string[]; query?: Record<string, string> }[] = [{ label: 'Command Centre', link: ['/dashboard'], query: this.q() }];
    if (s.department !== 'all') c.push({ label: this.dn(s.department), link: ['/departments', s.department], query: this.q() });
    c.push({ label: 'Staff & Resources' });
    return c;
  });

  readonly staffChart = computed(() => {
    const rows = [...this.staffRows()].sort((a, b) => (a.utilisation ?? 0) - (b.utilisation ?? 0));
    return {
      ids: rows.map(r => r.staffId),
      labels: rows.map(r => `${r.name} (${r.locationId})`),
      series: [{ label: 'Utilisation', data: rows.map(r => r.utilisation), color: rows.map(r => groupColor(r.departmentId)) }] as ChartSeries[],
    };
  });

  // Drawer state from URL (staffId / resourceId) so it survives refresh and back.
  readonly staffDetail = computed(() => {
    const id = this.f.param('staffId');
    return id ? A.staffUtilisation(DATA, this.scope()).find(r => r.staffId === id) ?? null : null;
  });
  readonly staffAppts = computed(() => {
    const s = this.staffDetail();
    return s ? A.scopedAppointments(DATA, this.scope()).filter(a => a.staffId === s.staffId) : [];
  });
  readonly staffInvoices = computed(() => {
    const s = this.staffDetail();
    return s ? A.scopedInvoices(DATA, this.scope()).filter(i => i.staffId === s.staffId) : [];
  });
  readonly resDetail = computed(() => {
    const id = this.f.param('resourceId');
    if (!id) return null;
    return [...this.roomRows(), ...this.equipRows()].find(r => r.resourceId === id) ?? null;
  });
  readonly resAppts = computed(() => {
    const r = this.resDetail();
    if (!r) return [];
    return A.scopedAppointments(DATA, this.scope()).filter(a => a.status === 'Attended' && (a.roomId === r.resourceId || a.equipmentId === r.resourceId));
  });

  readonly staffCols: Column<A.StaffUtilRow>[] = [
    { key: 'name', label: 'Employee', value: r => r.name },
    { key: 'scope', label: 'Department / site', value: r => `${this.dn(r.departmentId)} ${this.ln(r.locationId)}`, hideSm: true },
    { key: 'avail', label: 'Available', align: 'right', value: r => r.availableMinutes / 60, display: r => formatHours(r.availableMinutes), total: rows => formatHours(rows.reduce((a, r) => a + r.availableMinutes, 0)) },
    { key: 'att', label: 'Attended', align: 'right', value: r => r.attendedMinutes / 60, display: r => formatHours(r.attendedMinutes), total: rows => formatHours(rows.reduce((a, r) => a + r.attendedMinutes, 0)) },
    { key: 'util', label: 'Util.', align: 'right', value: r => r.utilisation, csv: r => (r.utilisation === null ? '' : (r.utilisation * 100).toFixed(1)), display: r => formatPct(r.utilisation), total: rows => formatPct(A.utilisationTotals(rows).utilisation) },
    { key: 'rev', label: 'Billed revenue', align: 'right', value: r => r.revenue, display: r => formatINR(r.revenue), total: rows => formatINR(rows.reduce((a, r) => a + r.revenue, 0)), hideSm: true },
    { key: 'appts', label: 'Appts (A/C/N)', align: 'right', value: r => r.attended, total: rows => `${formatNumber(rows.reduce((a, r) => a + r.attended, 0))}` },
    { key: 'cancelled', label: 'Cancelled', value: r => r.cancelled, csvOnly: true },
    { key: 'noShow', label: 'No-show', value: r => r.noShow, csvOnly: true },
    { key: 'staffId', label: 'Staff ID', value: r => r.staffId, csvOnly: true },
  ];
  readonly resCols: Column<A.ResourceUtilRow>[] = [
    { key: 'label', label: 'Resource', value: r => r.label },
    { key: 'id', label: 'ID', value: r => r.resourceId, hideSm: true },
    { key: 'avail', label: 'Available', align: 'right', value: r => r.availableMinutes / 60, display: r => formatHours(r.availableMinutes), total: rows => formatHours(rows.reduce((a, r) => a + r.availableMinutes, 0)) },
    { key: 'used', label: 'Attended appt. hours', align: 'right', value: r => r.attendedMinutes / 60, display: r => formatHours(r.attendedMinutes), total: rows => formatHours(rows.reduce((a, r) => a + r.attendedMinutes, 0)) },
    { key: 'util', label: 'Utilisation', align: 'right', value: r => r.utilisation, csv: r => (r.utilisation === null ? '' : (r.utilisation * 100).toFixed(1)), display: r => formatPct(r.utilisation), total: rows => formatPct(A.utilisationTotals(rows).utilisation) },
  ];
  readonly invCols: Column<Invoice>[] = [
    { key: 'id', label: 'Invoice', value: r => r.id },
    { key: 'date', label: 'Date', value: r => r.date, display: r => formatDate(r.date) },
    { key: 'client', label: 'Patient', value: r => `${DATA.clientById.get(r.clientId)?.name} (${r.clientId})` },
    { key: 'net', label: 'Net billed', align: 'right', value: r => r.netAmount, display: r => formatINR(r.netAmount), total: rows => formatINR(rows.reduce((a, r) => a + r.netAmount, 0)) },
    { key: 'paid', label: 'Paid', align: 'right', value: r => r.paidByPeriodEnd, display: r => formatINR(r.paidByPeriodEnd), total: rows => formatINR(rows.reduce((a, r) => a + r.paidByPeriodEnd, 0)) },
    { key: 'status', label: 'Status', value: r => (r.paidByPeriodEnd >= r.netAmount ? 'Paid' : r.paidByPeriodEnd > 0 ? 'Part-paid' : 'Unpaid') },
  ];
  readonly apptCols: Column<Appointment>[] = [
    { key: 'date', label: 'Date', value: r => r.date, display: r => `${formatDate(r.date)} · ${String(r.startHour).padStart(2, '0')}:00` },
    { key: 'client', label: 'Patient', value: r => `${DATA.clientById.get(r.clientId)?.name} (${r.clientId})` },
    { key: 'site', label: 'Site', value: r => this.ln(r.locationId), hideSm: true },
    { key: 'dur', label: 'Duration', align: 'right', value: r => r.durationMinutes, display: r => `${r.durationMinutes} min` },
    { key: 'status', label: 'Status', value: r => r.status },
  ];
  readonly staffKey = (r: A.StaffUtilRow) => r.staffId;
  readonly resKey = (r: A.ResourceUtilRow) => r.resourceId;
  readonly staffLabel = (r: A.StaffUtilRow) => `Open detail for ${r.name}`;
  readonly resLabel = (r: A.ResourceUtilRow) => `Open detail for ${r.label}`;
  readonly clientRowLabel = (r: { clientId: string }) => `Open patient profile ${r.clientId}`;
  readonly apptSearch = (r: Appointment) => `${r.clientId} ${DATA.clientById.get(r.clientId)?.name ?? ''}`;

  q(extra: Record<string, string | null> = {}) { return this.f.params(extra); }
  apptQ(r: A.StaffUtilRow, status: string) { return this.q({ status, staffId: r.staffId }); }
  setTab(t: string) { this.f.setLocal({ tab: t === 'staff' ? null : t, staffId: null, resourceId: null, role: null, kind: null, cell: null }, false); }
  openStaff(id: string) { this.f.setLocal({ staffId: id, resourceId: null }, false); }
  openStaffIdx(e: ChartSelection) { const id = this.staffChart().ids[e.index]; if (id) this.openStaff(id); }
  openRes(id: string) { this.f.setLocal({ resourceId: id, staffId: null }, false); }
  close() { this.f.setLocal({ staffId: null, resourceId: null }); }
  openClient(id: string) { this.router.navigate(['/patients', id], { queryParams: this.f.query() }); }

  dn(id: string) { return DATA.departmentById.get(id as DepartmentId)?.name ?? id; }
  ln(id: string) { return DATA.locationById.get(id)?.name ?? id; }
  pct(n: number | null) { return formatPct(n); }
  hrs(n: number) { return formatHours(n); }
  inr(n: number) { return formatINR(n); }
  tone(s: string) { return toneFor(s); }
}
