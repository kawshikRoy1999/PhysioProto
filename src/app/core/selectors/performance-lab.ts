import { Dataset } from '../data/dataset';
import { DeviceTest } from '../data/models';
import { resourceUtilisation, scopedAssessments, scopedInvoices, staffUtilisation } from './analytics';
import { daysBetween } from '../utils/format';
import { inSite, ratio, Scope, withScope } from './scope';

export const DEVICE_SOURCES = ['VALD', 'VO2 Master', 'OVR'] as const;
export const DEVICE_LABEL: Record<string, string> = { VALD: 'Strength and force (VALD)', 'VO2 Master': 'Aerobic capacity (VO2 Master)', OVR: 'Speed and power (OVR)' };

/** The lab's own scope: always the Performance Lab, whatever the department filter says. */
export const labScope = (d: Dataset, s: Scope) => withScope(d, s, { department: 'PER' });

export function labSummary(d: Dataset, base: Scope) {
  const s = labScope(d, base);
  const tests = scopedAssessments(d, s);
  const revenue = new Map<string, number>(), equipment = new Map<string, number>();
  let billed = 0, linked = 0;
  for (const i of scopedInvoices(d, s)) for (const l of d.linesByInvoice.get(i.id) ?? []) {
    billed += l.amount;
    const src = d.serviceById.get(l.serviceId)?.deviceSource;
    if (src) { revenue.set(src, (revenue.get(src) ?? 0) + l.amount); linked += l.amount; }
    if (l.equipmentId) equipment.set(l.equipmentId, (equipment.get(l.equipmentId) ?? 0) + l.amount);
  }
  const athletes = [...new Set(tests.map(t => t.clientId))];
  const repeated = athletes.filter(c => new Set(d.assessments.filter(a => a.clientId === c && a.departmentId === 'PER' && a.date <= s.periodEnd).map(a => a.date)).size > 1).length;
  return {
    scope: s, tests: tests.length, athletes: athletes.length, repeated, repeatRate: ratio(repeated, athletes.length),
    billed, assessmentRevenue: linked, otherRevenue: billed - linked,
    bySource: DEVICE_SOURCES.map(source => {
      const n = tests.filter(t => t.source === source);
      return { source, label: DEVICE_LABEL[source], tests: n.length, athletes: new Set(n.map(t => t.clientId)).size, revenue: revenue.get(source) ?? 0 };
    }),
    equipment: resourceUtilisation(d, s, 'equipment').map(e => ({ ...e, revenue: equipment.get(e.resourceId) ?? 0 })),
    coaches: staffUtilisation(d, s).filter(u => u.availableMinutes > 0),
  };
}

export interface ReassessmentRow { clientId: string; clientName: string; source: string; locationId: string; lastDate: string; dueDate: string; days: number; state: 'Overdue' | 'Due soon' | 'Planned'; }

/** Next test = last test + 42 days, counted from the demo reference date. Not limited to the report period. */
export function reassessments(d: Dataset, base: Scope): ReassessmentRow[] {
  const s = labScope(d, base), last = new Map<string, { clientId: string; source: string; date: string; locationId: string }>();
  for (const a of d.assessments) if (inSite(a, s)) {
    const k = `${a.clientId}|${a.source}`, cur = last.get(k);
    if (!cur || a.date > cur.date) last.set(k, a);
  }
  return [...last.values()].map((a): ReassessmentRow => {
    const dueDate = new Date(Date.parse(a.date + 'T00:00:00Z') + d.x.rules.reassessmentIntervalDays * 864e5).toISOString().slice(0, 10);
    const days = daysBetween(d.meta.referenceDate, dueDate);
    return { clientId: a.clientId, clientName: d.clientById.get(a.clientId)?.name ?? a.clientId, source: a.source, locationId: a.locationId, lastDate: a.date, dueDate, days, state: days < 0 ? 'Overdue' : days <= 21 ? 'Due soon' : 'Planned' };
  }).sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.clientId.localeCompare(b.clientId));
}

export interface AthleteSeries { source: string; metric: string; unit: string; typicalVariation: number; points: DeviceTest[]; change: number | null; beyondVariation: boolean; }

/** All device results of one athlete, one series per metric in the device's own unit. There is no combined score. */
export function athleteSeries(d: Dataset, clientId: string): AthleteSeries[] {
  return d.x.deviceMetrics.map(m => {
    const points = d.x.deviceTests.filter(t => t.clientId === clientId && t.source === m.source && t.metric === m.metric).sort((a, b) => a.date.localeCompare(b.date));
    const change = points.length > 1 ? Number((points[points.length - 1].value - points[0].value).toFixed(2)) : null;
    return { ...m, points, change, beyondVariation: change !== null && Math.abs(change) > m.typicalVariation };
  }).filter(x => x.points.length);
}

export function labAthletes(d: Dataset, base: Scope) {
  const s = labScope(d, base);
  const ids = new Set(d.x.deviceTests.filter(t => inSite(t, s) && t.date <= s.periodEnd).map(t => t.clientId));
  return [...ids].sort().map(id => {
    const rows = d.x.deviceTests.filter(t => t.clientId === id);
    return { clientId: id, name: d.clientById.get(id)?.name ?? id, locationId: rows[0].locationId, sources: [...new Set(rows.map(r => r.source))], dates: new Set(rows.map(r => r.date)).size, last: rows.map(r => r.date).sort().pop()! };
  });
}
