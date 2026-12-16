import { ChangeDetectionStrategy, Component, computed, inject, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { DepartmentId } from '../../core/data/models';
import { referralSummary } from '../../core/selectors/analytics';
import { capacityCases, CapacityInput, capacityScenario, conversionCases, ConversionInput, conversionScenario, planningDefaults } from '../../core/selectors/growth';
import { DEFAULT_DUE_DATE } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { UiService } from '../../core/state/ui.service';
import { formatINR, formatLakh, formatNumber, formatPct } from '../../core/utils/format';
import { locationLabel } from '../../core/utils/scope-label';
import { ChartSeries, PALETTE, SHARED, groupColor } from '../../shared';

interface Field { key: string; label: string; hint: string; value: number; initial: number; min: number; max: number; step: number; unit: string; before?: boolean; }

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-planning',
  imports: [RouterLink, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header title="Growth planning"
      subtitle="Change the assumptions and see the result at once. This is scenario-based planning: plain arithmetic on your assumptions, not a statistical forecast."
      [crumbs]="[{ label: 'Business Overview', link: ['/dashboard'], query: f.params() }, { label: 'Growth Planning' }]">
      <button type="button" class="btn-secondary" (click)="reset()" [disabled]="!changed()" data-testid="plan-reset"><pq-icon name="refresh" [size]="16" /> Reset assumptions</button>
      <button type="button" class="btn-primary" (click)="assign()"><pq-icon name="plus" [size]="16" /> Assign the next step</button>
    </pq-page-header>

    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div class="pq-seg max-w-full overflow-x-auto" role="group" aria-label="Scenario">
        <fluent-button type="button" size="small" [attr.appearance]="!capacity() ? 'primary' : 'subtle'" [attr.aria-pressed]="!capacity()" (click)="setPlan(null)">Convert more referrals</fluent-button>
        <fluent-button type="button" size="small" [attr.appearance]="capacity() ? 'primary' : 'subtle'" [attr.aria-pressed]="capacity()" (click)="setPlan('capacity')">Fill free staff time</fluent-button>
      </div>
      <p class="text-[13px] text-muted">Planning for <strong class="font-semibold text-coal">{{ deptName() }}</strong> · {{ place() }} · {{ f.scope().periodDef.short }}
        @if (f.scope().department === 'all') { <span>(the department with the most open referrals; choose another in the filter)</span> }</p>
    </div>

    <div class="grid gap-4 xl:grid-cols-12">
      <!-- Assumptions -->
      <section class="card xl:col-span-5" aria-labelledby="as-h">
        <header class="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <h2 id="as-h" class="section-title">Assumptions</h2>
          <span class="text-[12.5px] text-muted">{{ changed() ? 'Changed by you' : 'From this department’s records' }}</span>
        </header>
        <div class="px-5 pb-3">
          @if (!capacity()) {
            <div class="flex items-center justify-between gap-3 border-b border-line py-3 text-[13px]">
              <span><span class="font-medium text-coal">Open referrals to start from</span><span class="block text-[12px] text-muted">Counted from the records, so it cannot be changed here.</span></span>
              <a class="link whitespace-nowrap text-[15px] font-semibold tnum" [routerLink]="['/journey']" [queryParams]="f.params({ department: dep(), tab: 'referrals', status: 'open' })">{{ base().eligible }}</a>
            </div>
          }
          @for (x of fields(); track x.key) {
            <div class="plan-field">
              <label [attr.for]="'p-' + x.key">{{ x.label }}</label>
              <span class="plan-num">@if (x.before) { <span>{{ x.unit }}</span> }
                <input [id]="'p-' + x.key" type="number" inputmode="decimal" [min]="x.min" [max]="x.max" [step]="x.step" [value]="x.value" (change)="setField(x, $any($event.target))" />
                @if (!x.before) { <span>{{ x.unit }}</span> }</span>
              <input type="range" class="pq-range col-span-2" [style.--fill.%]="(x.value - x.min) / (x.max - x.min) * 100" [min]="x.min" [max]="x.max" [step]="x.step" [value]="x.value" (input)="setField(x, $any($event.target))" [attr.aria-label]="x.label + ', slider'" />
              <p class="field-hint">{{ x.hint }}</p>
            </div>
          }
        </div>
      </section>

      <div class="space-y-4 xl:col-span-7">
        <!-- Result -->
        <section class="card" aria-labelledby="re-h" data-testid="plan-result">
          <header class="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
            <h2 id="re-h" class="section-title">Result of this plan</h2>
            <pq-info title="How it is calculated" [text]="how()" />
          </header>
          <p class="px-5 pt-4 text-[15px] leading-[22px] text-coal" aria-live="polite" data-testid="plan-sentence">{{ sentence() }}</p>
          <dl class="metric-strip mx-5 my-4 grid-cols-2 sm:grid-cols-4">
            @for (r of results(); track r.label) {
              <div class="drawer-stat"><dt class="drawer-stat-label">{{ r.label }}</dt><dd class="drawer-stat-value" [attr.data-result]="r.id">{{ r.value }}</dd><dd class="drawer-stat-sub">{{ r.sub }}</dd></div>
            }
          </dl>
          @if (warnings().length) {
            <ul class="mx-5 mb-4 space-y-1.5" aria-label="Warnings">
              @for (w of warnings(); track w) { <li class="pq-msgbar pq-msgbar-warning"><pq-icon class="pq-msgbar-icon" name="alert" [filled]="true" [size]="16" /><span>{{ w }}</span></li> }
            </ul>
          }
        </section>

        <div class="grid gap-4 lg:grid-cols-2">
          <pq-panel title="Three cases" [subtitle]="capacity() ? 'Demand at 60%, 100% and 140% of your figure' : 'Your conversion, 25 points lower and 25 points higher'">
            <pq-chart [labels]="caseLabels" [series]="caseChart()" format="inr" [height]="168" [legend]="false" [clickable]="false" ariaLabel="Extra sales in the conservative, expected and optimistic case" />
            <table class="mt-3 w-full text-[12.5px]">
              <thead><tr class="text-left text-muted"><th class="pb-1 font-medium">Case</th><th class="pb-1 text-right font-medium">{{ capacity() ? 'Demand' : 'Conversion' }}</th><th class="pb-1 text-right font-medium">{{ capacity() ? 'Visits' : 'Starts' }}</th><th class="pb-1 text-right font-medium">Sales</th></tr></thead>
              <tbody class="tnum">
                @for (c of cases(); track c.id) { <tr class="border-t border-line" [class.font-semibold]="c.id === 'expected'" [attr.data-case]="c.id"><td class="py-1.5 text-coal">{{ c.label }}</td><td class="text-right">{{ c.input }}</td><td class="text-right">{{ c.units }}</td><td class="text-right">{{ inr(c.sales) }}</td></tr> }
              </tbody>
            </table>
          </pq-panel>

          <pq-panel title="Effect on the target gap" [subtitle]="deptName() + ', ' + f.scope().periodDef.short">
            @if (base().targetGap > 0) {
              <pq-chart [labels]="['Target']" [series]="gapChart()" [horizontal]="true" [stacked]="true" format="lakh" [height]="112" [suggestedMax]="base().target" [clickable]="false" ariaLabel="Billed revenue, extra sales from the plan and the gap that is left" />
              <dl class="mt-2 divide-y divide-line border-t border-line text-[13px] tnum">
                <div class="flex justify-between py-2"><dt class="text-muted">Gap today</dt><dd class="font-medium text-coal">{{ inr(base().targetGap) }}</dd></div>
                <div class="flex justify-between py-2"><dt class="text-muted">Closed by this plan</dt><dd class="font-medium text-coal">{{ inr(sales()) }} ({{ pct(gapShare()) }})</dd></div>
                <div class="flex justify-between py-2"><dt class="text-muted">Gap left</dt><dd class="font-semibold text-coal" data-result="gap">{{ inr(gapLeft()) }}</dd></div>
              </dl>
            } @else { <pq-empty icon="check-circle" title="The target is already reached" message="This plan would add sales on top of it." /> }
          </pq-panel>
        </div>

        <details class="card group">
          <summary class="flex cursor-pointer items-center justify-between px-5 py-3 text-[13.5px] font-semibold text-coal">Calculation, step by step <pq-icon class="transition-transform group-open:rotate-180" name="chevron-down" [size]="16" /></summary>
          <ol class="divide-y divide-line border-t border-line px-5 text-[13px]">
            @for (s of steps(); track s.label) { <li class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2"><span class="text-muted">{{ s.label }}</span><span class="tnum"><span class="text-muted">{{ s.sum }} = </span><strong class="font-semibold text-coal">{{ s.result }}</strong></span></li> }
          </ol>
        </details>
      </div>
    </div>
  `,
})
export class PlanningPage {
  readonly f = inject(FilterService);
  private ui = inject(UiService);

  readonly capacity = computed(() => this.f.param('plan') === 'capacity');
  readonly dep = computed<DepartmentId>(() => {
    const s = this.f.scope();
    if (s.department !== 'all') return s.department as DepartmentId;
    const flows = referralSummary(DATA, s).flows, count = new Map<DepartmentId, number>();
    flows.forEach(x => count.set(x.departmentId as DepartmentId, (count.get(x.departmentId as DepartmentId) ?? 0) + x.open));
    return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'PER';
  });
  readonly deptName = computed(() => DATA.departmentById.get(this.dep())!.name);
  readonly place = computed(() => locationLabel(this.f.scope().location));
  readonly base = computed(() => planningDefaults(DATA, this.f.scope(), this.dep()));

  private read(key: string, initial: number, min: number, max: number) {
    const raw = this.f.param(key), n = raw === null ? NaN : Number(raw);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : initial;
  }
  readonly fields = computed<Field[]>(() => {
    const b = this.base();
    const x = (key: string, label: string, initial: number, min: number, max: number, step: number, unit: string, hint: string, before = false): Field => ({ key, label, hint, initial, min, max, step, unit, before, value: this.read(key, initial, min, max) });
    return this.capacity() ? [
      x('use', 'Staff time used, target', Math.round(b.targetUtilisation * 100), 0, 100, 1, '%', `Now ${formatPct(b.utilisation)} of ${formatNumber(Math.round(b.availableHours))} hours a month.`),
      x('len', 'Length of one visit', b.duration, 15, 120, 15, 'min', 'Including preparation.'),
      x('visit', 'Average value of one visit', b.valuePerVisit, 0, 10000, 100, '₹', 'List price of a session in this department.', true),
      x('demand', 'Extra visits patients would book', b.demand, 0, 300, 1, 'visits', 'Your estimate for one month. Free time only brings sales if patients want it.'),
    ] : [
      x('conv', 'Referrals that start', Math.round(b.conversion * 100), 0, 100, 5, '%', 'Share of the open referrals that start a programme.'),
      x('value', 'Average programme value', b.programmeValue, 0, 50000, 500, '₹', 'Starts at the list price.', true),
      x('slots', 'Starting slots available', b.slots, 0, 60, 1, 'slots', 'New patients the team can take in the delivery period.'),
      x('weeks', 'Delivery period', b.weeks, 1, 26, 1, 'weeks', 'Used to check whether staff have enough free hours.'),
      x('cost', 'Delivery cost per programme', b.deliveryCost, 0, 50000, 500, '₹', 'Extra cost only. An illustrative 40% of the list price to begin with.', true),
    ];
  });
  readonly changed = computed(() => this.fields().some(x => x.value !== x.initial));
  private val(key: string) { return this.fields().find(x => x.key === key)!.value; }

  readonly conv = computed(() => {
    if (this.capacity()) return null;
    const b = this.base();
    const i: ConversionInput = { eligible: b.eligible, conversion: this.val('conv') / 100, programmeValue: this.val('value'), slots: this.val('slots'), deliveryCost: this.val('cost'), weeks: this.val('weeks'), sessionsPerProgramme: b.sessionsPerProgramme, freeHoursPerMonth: b.freeHoursPerMonth, targetGap: b.targetGap };
    return { i, r: conversionScenario(i), cases: conversionCases(i) };
  });
  readonly cap = computed(() => {
    if (!this.capacity()) return null;
    const b = this.base();
    const i: CapacityInput = { availableHours: b.availableHours, currentUtilisation: b.utilisation, targetUtilisation: this.val('use') / 100, duration: this.val('len'), valuePerVisit: this.val('visit'), demand: this.val('demand'), targetGap: b.targetGap };
    return { i, r: capacityScenario(i), cases: capacityCases(i) };
  });

  readonly sales = computed(() => (this.conv()?.r ?? this.cap()!.r).sales);
  readonly gapLeft = computed(() => (this.conv()?.r ?? this.cap()!.r).gapLeft);
  readonly gapShare = computed(() => (this.base().targetGap > 0 ? Math.min(1, this.sales() / this.base().targetGap) : null));
  readonly warnings = computed(() => {
    const c = this.conv();
    if (c && !c.i.eligible) return ['There are no open referrals to this department in the selection, so there is nothing to convert.'];
    return (c?.r ?? this.cap()!.r).warnings;
  });

  readonly sentence = computed(() => {
    const c = this.conv(), k = this.cap();
    if (c) return `${c.r.interested} of ${c.i.eligible} open referrals would want to start. ${c.r.starts} can start in ${c.i.weeks} week${c.i.weeks === 1 ? '' : 's'}, adding ${formatINR(c.r.sales)} in sales.`;
    return `Using ${formatPct(k!.i.targetUtilisation)} of staff time makes room for ${k!.r.extraVisits} more visits a month. Expected demand fills ${k!.r.filled} of them, adding ${formatINR(k!.r.sales)} in sales.`;
  });
  readonly results = computed(() => {
    const c = this.conv(), k = this.cap();
    if (c) return [
      { id: 'starts', label: 'New programmes', value: String(c.r.starts), sub: c.r.waiting ? `${c.r.waiting} would wait` : `${c.i.slots} slots available` },
      { id: 'sales', label: 'Extra sales', value: formatINR(c.r.sales), sub: `${formatINR(c.i.programmeValue)} each` },
      { id: 'contribution', label: 'After delivery cost', value: formatINR(c.r.contribution), sub: `${formatINR(c.r.cost)} cost` },
      { id: 'hours', label: 'Staff hours needed', value: `${c.r.hoursNeeded} h`, sub: `about ${c.r.hoursFree} h free` },
    ];
    return [
      { id: 'hours', label: 'Extra staff hours', value: `${Math.round(k!.r.extraHours)} h`, sub: 'a month' },
      { id: 'visits', label: 'Extra visits filled', value: `${k!.r.filled}`, sub: `of ${k!.r.extraVisits} possible` },
      { id: 'sales', label: 'Extra sales', value: formatINR(k!.r.sales), sub: `${formatINR(k!.i.valuePerVisit)} each` },
      { id: 'reached', label: 'Staff time used', value: formatPct(k!.r.reachedUtilisation), sub: `now ${formatPct(k!.i.currentUtilisation)}` },
    ];
  });
  readonly caseLabels = ['Conservative', 'Expected', 'Optimistic'];
  readonly cases = computed(() => this.conv()
    ? this.conv()!.cases.map(c => ({ id: c.id, label: c.label, input: formatPct(c.conversion), units: c.result.starts, sales: c.result.sales }))
    : this.cap()!.cases.map(c => ({ id: c.id, label: c.label, input: String(c.demand), units: c.result.filled, sales: c.result.sales })));
  readonly caseChart = computed<ChartSeries[]>(() => [{ label: 'Extra sales', data: this.cases().map(c => c.sales), color: ['#f7b593', PALETTE.brand, '#b8430a'] }]);
  readonly gapChart = computed<ChartSeries[]>(() => [
    { label: 'Billed', data: [this.base().revenue], color: groupColor(this.dep()) },
    { label: 'Added by this plan', data: [Math.min(this.sales(), this.base().targetGap)], color: PALETTE.brand },
    { label: 'Gap left', data: [this.gapLeft()], color: PALETTE.target },
  ]);

  readonly how = computed(() => this.capacity()
    ? 'Extra hours = available hours × (target − today’s use). Extra visits = extra hours ÷ visit length. Visits filled = the smaller of extra visits and expected demand. Sales = visits filled × value of one visit.'
    : 'Interested = open referrals × conversion. Starts = the smaller of interested patients and slots. Sales = starts × programme value. After delivery cost = sales − starts × cost.');
  readonly steps = computed(() => {
    const c = this.conv(), k = this.cap(), gap = this.base().targetGap;
    const last = { label: 'Gap left to target', sum: `${formatINR(gap)} − ${formatINR(this.sales())}`, result: formatINR(this.gapLeft()) };
    return c ? [
      { label: 'Patients who want to start', sum: `${c.i.eligible} × ${formatPct(c.i.conversion)}`, result: String(c.r.interested) },
      { label: 'Programmes that can start', sum: `smaller of ${c.r.interested} and ${c.i.slots} slots`, result: String(c.r.starts) },
      { label: 'Extra sales', sum: `${c.r.starts} × ${formatINR(c.i.programmeValue)}`, result: formatINR(c.r.sales) },
      { label: 'After delivery cost', sum: `${formatINR(c.r.sales)} − ${c.r.starts} × ${formatINR(c.i.deliveryCost)}`, result: formatINR(c.r.contribution) },
      { label: 'Staff hours needed', sum: `${c.r.starts} × ${c.i.sessionsPerProgramme} sessions of one hour`, result: `${c.r.hoursNeeded} h` }, last,
    ] : [
      { label: 'Extra hours a month', sum: `${formatNumber(Math.round(k!.i.availableHours))} h × (${formatPct(k!.i.targetUtilisation)} − ${formatPct(k!.i.currentUtilisation)})`, result: `${Math.round(k!.r.extraHours)} h` },
      { label: 'Extra visits possible', sum: `${Math.round(k!.r.extraHours)} h ÷ ${k!.i.duration} min`, result: String(k!.r.extraVisits) },
      { label: 'Visits filled', sum: `smaller of ${k!.r.extraVisits} and ${k!.i.demand} expected`, result: String(k!.r.filled) },
      { label: 'Extra sales', sum: `${k!.r.filled} × ${formatINR(k!.i.valuePerVisit)}`, result: formatINR(k!.r.sales) }, last,
    ];
  });

  setPlan(p: string | null) { this.f.setLocal({ plan: p }); }
  setField(x: Field, el: HTMLInputElement) {
    const n = Number(el.value), v = el.value.trim() === '' || !Number.isFinite(n) ? x.initial : Math.min(x.max, Math.max(x.min, n));
    if (String(v) !== el.value) el.value = String(v);
    this.f.setLocal({ [x.key]: v === x.initial ? null : String(v) });
  }
  reset() { this.f.setLocal(Object.fromEntries(this.fields().map(x => [x.key, null]))); }
  assign() {
    const cap = this.capacity(), dep = this.dep();
    this.ui.openActionDialog({
      departmentId: dep, locationId: this.f.scope().locationIds.length === 1 ? this.f.scope().locationIds[0] : null, opportunityId: `${cap ? 'capacity' : 'referral'}:${dep}`,
      opportunityLabel: `${cap ? 'Fill free staff time' : 'Convert more referrals'} · ${this.deptName()}`, title: cap ? `Review the ${this.deptName()} timetable` : `Follow up open referrals to ${this.deptName()}`,
      priority: 'High', dueDate: DEFAULT_DUE_DATE, notes: `Plan: ${this.sentence()}`,
    });
  }

  inr(n: number) { return formatINR(n); }
  lakh(n: number) { return formatLakh(n); }
  pct(n: number | null) { return formatPct(n); }
}
