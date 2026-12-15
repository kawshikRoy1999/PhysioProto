import { Dataset } from '../data/dataset';
import { DepartmentId } from '../data/models';
import { finance, referralSummary, staffUtilTotals } from './analytics';
import { Scope, withScope } from './scope';

/** Scenario-based planning. Plain arithmetic on editable assumptions: not a statistical forecast. */

export interface ConversionInput {
  /** Open referrals the plan starts from. */
  eligible: number;
  /** 0–1 */
  conversion: number;
  programmeValue: number;
  /** New programmes the team can start in the delivery period. */
  slots: number;
  /** Extra cost to deliver one programme. */
  deliveryCost: number;
  /** Delivery period in weeks. */
  weeks: number;
  sessionsPerProgramme: number;
  /** Free staff hours a month in the department. */
  freeHoursPerMonth: number;
  /** Current gap to target (target − billed). */
  targetGap: number;
}

export interface ConversionResult {
  interested: number; starts: number; waiting: number;
  sales: number; cost: number; contribution: number;
  gapLeft: number; gapClosed: number | null;
  hoursNeeded: number; hoursFree: number;
  warnings: string[];
}

const clampInt = (n: number) => Math.max(0, Math.round(Number.isFinite(n) ? n : 0));
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));

export function conversionScenario(i: ConversionInput): ConversionResult {
  const interested = clampInt(i.eligible * clamp(i.conversion, 0, 1));
  const starts = Math.min(interested, clampInt(i.slots));
  const sales = starts * Math.max(0, i.programmeValue || 0), cost = starts * Math.max(0, i.deliveryCost || 0);
  const hoursNeeded = starts * i.sessionsPerProgramme, hoursFree = Math.round(i.freeHoursPerMonth * (i.weeks / (30 / 7)));
  const warnings: string[] = [];
  if (interested > starts) warnings.push(`${interested - starts} interested patient${interested - starts === 1 ? '' : 's'} would have to wait: only ${starts} of ${interested} can start.`);
  if (hoursNeeded > hoursFree) warnings.push(`The plan needs ${hoursNeeded} staff hours but only about ${hoursFree} are free in ${i.weeks} weeks.`);
  if (i.deliveryCost > i.programmeValue) warnings.push('Each programme would cost more to deliver than it brings in.');
  const gap = Math.max(0, i.targetGap);
  return { interested, starts, waiting: interested - starts, sales, cost, contribution: sales - cost, gapLeft: Math.max(0, gap - sales), gapClosed: gap > 0 ? Math.min(1, sales / gap) : null, hoursNeeded, hoursFree, warnings };
}

export interface CapacityInput {
  /** Available staff hours in the month. */
  availableHours: number;
  /** 0–1 */
  currentUtilisation: number;
  targetUtilisation: number;
  /** Minutes per appointment. */
  duration: number;
  valuePerVisit: number;
  /** Extra appointments patients are expected to ask for. */
  demand: number;
  targetGap: number;
}
export interface CapacityResult {
  extraHours: number; extraVisits: number; filled: number; unfilled: number; unmet: number; sales: number; reachedUtilisation: number; gapLeft: number; warnings: string[];
}

export function capacityScenario(i: CapacityInput): CapacityResult {
  const extraHours = Math.max(0, i.availableHours * (clamp(i.targetUtilisation, 0, 1) - i.currentUtilisation));
  const perVisit = Math.max(15, i.duration || 60) / 60;
  // Tiny tolerance so 162 h + 48 h = 210 h counts as 48 whole hours, not 47.99.
  const extraVisits = Math.floor(extraHours / perVisit + 1e-6);
  const filled = Math.min(extraVisits, clampInt(i.demand));
  const warnings: string[] = [];
  if (i.targetUtilisation <= i.currentUtilisation) warnings.push('The target is not above today’s use, so there is no extra time to fill.');
  if (filled < extraVisits) warnings.push(`Expected demand fills ${filled} of ${extraVisits} extra visits. The rest of the time stays free.`);
  if (clampInt(i.demand) > extraVisits && extraVisits > 0) warnings.push(`${clampInt(i.demand) - extraVisits} expected visits do not fit at this target.`);
  if (i.targetUtilisation > 0.85) warnings.push('Above 85% leaves little time for notes, breaks and late changes.');
  const sales = filled * Math.max(0, i.valuePerVisit || 0);
  return {
    extraHours, extraVisits, filled, unfilled: extraVisits - filled, unmet: Math.max(0, clampInt(i.demand) - extraVisits), sales,
    reachedUtilisation: i.availableHours > 0 ? i.currentUtilisation + (filled * perVisit) / i.availableHours : i.currentUtilisation,
    gapLeft: Math.max(0, Math.max(0, i.targetGap) - sales), warnings,
  };
}

/** Starting assumptions for a department, taken from its own records. */
export function planningDefaults(d: Dataset, s: Scope, departmentId: DepartmentId) {
  const ds = withScope(d, s, { department: departmentId });
  const f = finance(d, ds), u = staffUtilTotals(d, ds), r = referralSummary(d, ds), p = d.x.rules.planning;
  const months = ds.months.length || 1;
  const prog = d.x.services.find(x => x.departmentId === departmentId && x.kind === 'Programme');
  const visit = d.x.services.find(x => x.departmentId === departmentId && x.kind === 'Session');
  const freeHoursPerMonth = Math.round((u.availableMinutes - u.attendedMinutes) / 60 / months);
  return {
    scope: ds, eligible: r.open, targetGap: Math.max(0, f.gap), revenue: f.revenue, target: f.target, utilisation: u.utilisation ?? 0,
    availableHours: u.availableMinutes / 60 / months, freeHoursPerMonth,
    conversion: p.conversion, programmeValue: prog?.listPrice ?? p.programmeValue, slots: p.slots, deliveryCost: Math.round((prog?.listPrice ?? 0) * 0.4) || p.deliveryCost,
    weeks: p.weeks, sessionsPerProgramme: p.sessionsPerProgramme,
    targetUtilisation: Math.min(0.95, Math.max(0.7, Math.round(((u.utilisation ?? 0) + 0.1) * 20) / 20)), duration: 60, valuePerVisit: visit?.listPrice ?? 0, demand: Math.max(5, Math.round(freeHoursPerMonth * 0.2)),
  };
}
export type PlanningDefaults = ReturnType<typeof planningDefaults>;

/** Conservative / expected / optimistic: the same plan with a lower and a higher conversion. */
export const SCENARIO_CASES = [
  { id: 'conservative', label: 'Conservative', shift: -0.25 },
  { id: 'expected', label: 'Expected', shift: 0 },
  { id: 'optimistic', label: 'Optimistic', shift: 0.25 },
] as const;

export function conversionCases(i: ConversionInput) {
  return SCENARIO_CASES.map(c => {
    const conversion = clamp(i.conversion + c.shift, 0, 1);
    return { ...c, conversion, result: conversionScenario({ ...i, conversion }) };
  });
}
/** Demand at 60%, 100% and 140% of the expected number of visits. */
export function capacityCases(i: CapacityInput) {
  return SCENARIO_CASES.map((c, n) => {
    const demand = Math.round(i.demand * [0.6, 1, 1.4][n]);
    return { ...c, demand, result: capacityScenario({ ...i, demand }) };
  });
}
