import { Dataset } from '../data/dataset';
import {
  Appointment, Assessment, DepartmentId, Lead, ManagementAction,
  Programme, Referral,
} from '../data/models';
import { inSite, PERIODS, ratio, Scope, scoped, withScope } from './scope';

/* ------------------------------------------------------------------ */
/* Base scoped collections                                              */
/* ------------------------------------------------------------------ */

export const scopedInvoices = (d: Dataset, s: Scope) => scoped(d.invoices, s, r => r.date);
export const scopedTargets = (d: Dataset, s: Scope) => d.targets.filter(r => inSite(r, s) && s.months.includes(r.month));
export const scopedExpenses = (d: Dataset, s: Scope) => d.expenses.filter(r => inSite(r, s) && s.months.includes(r.month));
export const scopedCapacity = (d: Dataset, s: Scope) => d.capacity.filter(r => inSite(r, s) && s.months.includes(r.month));
export const scopedAppointments = (d: Dataset, s: Scope) => scoped(d.appointments, s, r => r.date);
export const scopedLeads = (d: Dataset, s: Scope) => scoped(d.leads, s, r => r.date);
export const scopedProgrammes = (d: Dataset, s: Scope) => scoped(d.programmes, s, r => r.endDate);
export const scopedAssessments = (d: Dataset, s: Scope) => scoped(d.assessments, s, r => r.date);

const sum = <T>(rows: T[], f: (r: T) => number) => rows.reduce((a, r) => a + f(r), 0);

/* ------------------------------------------------------------------ */
/* Finance                                                              */
/* ------------------------------------------------------------------ */

export interface FinanceSummary {
  revenue: number; target: number; expenses: number; profit: number;
  margin: number | null; achievement: number | null; gap: number;
  collected: number; outstanding: number; invoiceCount: number;
}

export function finance(d: Dataset, s: Scope): FinanceSummary {
  const inv = scopedInvoices(d, s);
  const revenue = sum(inv, i => i.netAmount);
  const collected = sum(inv, i => i.paidByPeriodEnd);
  const target = sum(scopedTargets(d, s), t => t.amount);
  const expenses = sum(scopedExpenses(d, s), e => e.amount);
  const profit = revenue - expenses;
  return {
    revenue, target, expenses, profit,
    margin: ratio(profit, revenue), achievement: ratio(revenue, target), gap: target - revenue,
    collected, outstanding: revenue - collected, invoiceCount: inv.length,
  };
}

/** Prior-month comparison: only exists for November (October is the first month in the fixture). */
export function priorPeriodKey(s: Scope): string | null {
  return s.period === '2026-11' ? '2026-10' : null;
}

/* ------------------------------------------------------------------ */
/* Appointments & clients                                               */
/* ------------------------------------------------------------------ */

export interface AppointmentSummary {
  total: number; attended: number; cancelled: number; noShow: number;
  attendedMinutes: number; noShowRate: number | null; attendanceRate: number | null;
}

export function summariseAppointments(rows: Appointment[]): AppointmentSummary {
  let attended = 0, cancelled = 0, noShow = 0, attendedMinutes = 0;
  for (const a of rows) {
    if (a.status === 'Attended') { attended++; attendedMinutes += a.durationMinutes; }
    else if (a.status === 'Cancelled') cancelled++;
    else noShow++;
  }
  return {
    total: rows.length, attended, cancelled, noShow, attendedMinutes,
    noShowRate: ratio(noShow, rows.length), attendanceRate: ratio(attended, rows.length),
  };
}

export const appointmentSummary = (d: Dataset, s: Scope) => summariseAppointments(scopedAppointments(d, s));

export interface ActiveClientRow {
  clientId: string; name: string; homeLocationId: string; visits: number;
  departments: DepartmentId[]; locations: string[]; lastVisit: string;
}

/** Distinct clients with ≥1 attended appointment in scope (recomputed, never summed). */
export function activeClients(d: Dataset, s: Scope): ActiveClientRow[] {
  const map = new Map<string, ActiveClientRow>();
  for (const a of scopedAppointments(d, s)) {
    if (a.status !== 'Attended') continue;
    let r = map.get(a.clientId);
    if (!r) {
      const c = d.clientById.get(a.clientId);
      r = { clientId: a.clientId, name: c?.name ?? a.clientId, homeLocationId: c?.homeLocationId ?? '', visits: 0, departments: [], locations: [], lastVisit: a.date };
      map.set(a.clientId, r);
    }
    r.visits++;
    if (!r.departments.includes(a.departmentId)) r.departments.push(a.departmentId);
    if (!r.locations.includes(a.locationId)) r.locations.push(a.locationId);
    if (a.date > r.lastVisit) r.lastVisit = a.date;
  }
  return [...map.values()].sort((a, b) => a.clientId.localeCompare(b.clientId));
}

/* ------------------------------------------------------------------ */
/* Leads                                                                */
/* ------------------------------------------------------------------ */

export interface LeadSummary { total: number; converted: number; unconverted: number; rate: number | null; byChannel: { channel: string; total: number; converted: number }[]; }

export function leadSummary(d: Dataset, s: Scope): LeadSummary {
  const rows = scopedLeads(d, s);
  const converted = rows.filter(l => l.converted).length;
  const ch = new Map<string, { channel: string; total: number; converted: number }>();
  for (const l of rows) {
    const c = ch.get(l.channel) ?? { channel: l.channel, total: 0, converted: 0 };
    c.total++; if (l.converted) c.converted++;
    ch.set(l.channel, c);
  }
  return { total: rows.length, converted, unconverted: rows.length - converted, rate: ratio(converted, rows.length), byChannel: [...ch.values()].sort((a, b) => b.total - a.total) };
}

export interface LeadRow extends Lead { clientName: string; }
export const leadRows = (d: Dataset, s: Scope): LeadRow[] =>
  scopedLeads(d, s).map(l => ({ ...l, clientName: d.clientById.get(l.clientId)?.name ?? l.clientId }));

/* ------------------------------------------------------------------ */
/* Referrals (cohort by eligibleDate, scoped by DESTINATION dept/site)  */
/* ------------------------------------------------------------------ */

export type ReferralStatus = 'Converted' | 'Open';
export interface ReferralRow extends Referral { clientName: string; status: ReferralStatus; }

export function referralRows(d: Dataset, s: Scope): ReferralRow[] {
  return scoped(d.referrals, s, r => r.eligibleDate).map(r => ({
    ...r,
    clientName: d.clientById.get(r.clientId)?.name ?? r.clientId,
    status: r.convertedDate && r.convertedDate <= s.periodEnd ? 'Converted' : 'Open',
  }));
}

export interface ReferralSummary {
  eligible: number; converted: number; open: number; rate: number | null; uniqueClients: number;
  byReason: { reason: string; count: number }[];
  flows: { originDepartmentId: DepartmentId; originLocationId: string; departmentId: DepartmentId; locationId: string; eligible: number; converted: number; open: number }[];
}

export function summariseReferrals(rows: ReferralRow[]): ReferralSummary {
  const converted = rows.filter(r => r.status === 'Converted').length;
  const reasons = new Map<string, number>();
  for (const r of rows) if (r.status === 'Open') reasons.set(r.reason ?? 'Reason not recorded', (reasons.get(r.reason ?? 'Reason not recorded') ?? 0) + 1);
  const flows = new Map<string, ReferralSummary['flows'][number]>();
  for (const r of rows) {
    const k = `${r.originDepartmentId}|${r.originLocationId}|${r.departmentId}|${r.locationId}`;
    const f = flows.get(k) ?? { originDepartmentId: r.originDepartmentId, originLocationId: r.originLocationId, departmentId: r.departmentId, locationId: r.locationId, eligible: 0, converted: 0, open: 0 };
    f.eligible++; if (r.status === 'Converted') f.converted++; else f.open++;
    flows.set(k, f);
  }
  return {
    eligible: rows.length, converted, open: rows.length - converted, rate: ratio(converted, rows.length),
    uniqueClients: new Set(rows.map(r => r.clientId)).size,
    byReason: [...reasons.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    flows: [...flows.values()].sort((a, b) => b.eligible - a.eligible),
  };
}

export const referralSummary = (d: Dataset, s: Scope) => summariseReferrals(referralRows(d, s));

/* ------------------------------------------------------------------ */
/* Programmes                                                           */
/* ------------------------------------------------------------------ */

export interface ProgrammeRow extends Programme { clientName: string; }
export const programmeRows = (d: Dataset, s: Scope): ProgrammeRow[] =>
  scopedProgrammes(d, s).map(p => ({ ...p, clientName: d.clientById.get(p.clientId)?.name ?? p.clientId }));

export function programmeSummary(d: Dataset, s: Scope) {
  const rows = scopedProgrammes(d, s);
  const completed = rows.filter(p => p.status === 'Completed').length;
  const discontinued = rows.length - completed;
  return { total: rows.length, completed, discontinued, completionRate: ratio(completed, rows.length) };
}

/* ------------------------------------------------------------------ */
/* Utilisation                                                          */
/* ------------------------------------------------------------------ */

export interface StaffUtilRow {
  staffId: string; name: string; role: string; departmentId: DepartmentId; locationId: string;
  availableMinutes: number; attendedMinutes: number; utilisation: number | null;
  revenue: number; attended: number; cancelled: number; noShow: number; appointments: number;
}

export function staffUtilisation(d: Dataset, s: Scope): StaffUtilRow[] {
  const map = new Map<string, StaffUtilRow>();
  const get = (staffId: string) => {
    let r = map.get(staffId);
    if (!r) {
      const st = d.staffById.get(staffId);
      r = {
        staffId, name: st?.name ?? staffId, role: st?.role ?? '', departmentId: st?.departmentId ?? 'PHY', locationId: st?.locationId ?? '',
        availableMinutes: 0, attendedMinutes: 0, utilisation: null, revenue: 0, attended: 0, cancelled: 0, noShow: 0, appointments: 0,
      };
      map.set(staffId, r);
    }
    return r;
  };
  for (const c of scopedCapacity(d, s)) get(c.staffId).availableMinutes += c.staffAvailableMinutes;
  for (const a of scopedAppointments(d, s)) {
    const r = get(a.staffId);
    r.appointments++;
    if (a.status === 'Attended') { r.attended++; r.attendedMinutes += a.durationMinutes; }
    else if (a.status === 'Cancelled') r.cancelled++; else r.noShow++;
  }
  // Revenue contribution: invoice staffId only — never via appointment joins.
  for (const i of scopedInvoices(d, s)) get(i.staffId).revenue += i.netAmount;
  const rows = [...map.values()];
  rows.forEach(r => r.utilisation = ratio(r.attendedMinutes, r.availableMinutes));
  return rows.sort((a, b) => a.staffId.localeCompare(b.staffId));
}

export interface ResourceUtilRow {
  resourceId: string; label: string; departmentId: DepartmentId; locationId: string;
  availableMinutes: number; attendedMinutes: number; utilisation: number | null; attended: number;
}

export function resourceUtilisation(d: Dataset, s: Scope, kind: 'room' | 'equipment'): ResourceUtilRow[] {
  const map = new Map<string, ResourceUtilRow>();
  const label = (dep: DepartmentId, loc: string) =>
    `${kind === 'room' ? 'Room' : 'Equipment'} · ${d.departmentById.get(dep)?.name ?? dep} · ${d.locationById.get(loc)?.name ?? loc}`;
  // Capacity rows are counted once per resource/month.
  const seen = new Set<string>();
  for (const c of scopedCapacity(d, s)) {
    const id = kind === 'room' ? c.roomId : c.equipmentId;
    if (!id) continue;
    const key = `${id}|${c.month}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const r = map.get(id) ?? { resourceId: id, label: label(c.departmentId, c.locationId), departmentId: c.departmentId, locationId: c.locationId, availableMinutes: 0, attendedMinutes: 0, utilisation: null, attended: 0 };
    r.availableMinutes += kind === 'room' ? c.roomAvailableMinutes : c.equipmentAvailableMinutes;
    map.set(id, r);
  }
  for (const a of scopedAppointments(d, s)) {
    if (a.status !== 'Attended') continue;
    const id = kind === 'room' ? a.roomId : a.equipmentId;
    if (!id) continue; // exclude null equipment
    const r = map.get(id);
    if (!r) continue; // no capacity data for this resource → not shown as 0%
    r.attendedMinutes += a.durationMinutes; r.attended++;
  }
  const rows = [...map.values()];
  rows.forEach(r => r.utilisation = ratio(r.attendedMinutes, r.availableMinutes));
  return rows.sort((a, b) => a.resourceId.localeCompare(b.resourceId));
}

export function utilisationTotals(rows: { availableMinutes: number; attendedMinutes: number }[]) {
  const available = sum(rows, r => r.availableMinutes);
  const attended = sum(rows, r => r.attendedMinutes);
  return { availableMinutes: available, attendedMinutes: attended, utilisation: ratio(attended, available) };
}

export function staffUtilTotals(d: Dataset, s: Scope) {
  const available = sum(scopedCapacity(d, s), c => c.staffAvailableMinutes);
  const attended = appointmentSummary(d, s).attendedMinutes;
  return { availableMinutes: available, attendedMinutes: attended, utilisation: ratio(attended, available) };
}

/* ------------------------------------------------------------------ */
/* Department / location aggregates                                     */
/* ------------------------------------------------------------------ */

export type PerformanceStatus = 'On track' | 'Watch' | 'Below target' | 'No target';
export function performanceStatus(achievement: number | null): PerformanceStatus {
  if (achievement === null) return 'No target';
  if (achievement >= 0.9) return 'On track';
  if (achievement >= 0.7) return 'Watch';
  return 'Below target';
}

export interface DepartmentRow extends FinanceSummary {
  departmentId: DepartmentId; name: string; activeClients: number;
  utilisation: number | null; attendedMinutes: number; availableMinutes: number; status: PerformanceStatus;
  locationIds: string[];
}

export function departmentRows(d: Dataset, s: Scope): DepartmentRow[] {
  return s.departmentIds.map(id => {
    const ds = withScope(d, s, { department: id });
    const f = finance(d, ds);
    const u = staffUtilTotals(d, ds);
    const locs = new Set(scopedCapacity(d, ds).map(c => c.locationId));
    scopedInvoices(d, ds).forEach(i => locs.add(i.locationId));
    return {
      ...f, departmentId: id, name: d.departmentById.get(id)?.name ?? id,
      activeClients: activeClients(d, ds).length,
      utilisation: u.utilisation, attendedMinutes: u.attendedMinutes, availableMinutes: u.availableMinutes,
      status: performanceStatus(f.achievement), locationIds: [...locs].sort(),
    };
  });
}

export interface LocationRow extends FinanceSummary {
  locationId: string; name: string; type: string; attended: number; appointments: number;
  utilisation: number | null; activeClients: number;
}

export function locationRows(d: Dataset, s: Scope): LocationRow[] {
  return s.locationIds.map(id => {
    const ls = withScope(d, s, { location: id });
    const f = finance(d, ls);
    const a = appointmentSummary(d, ls);
    const u = staffUtilTotals(d, ls);
    const loc = d.locationById.get(id)!;
    return { ...f, locationId: id, name: loc.name, type: loc.type, attended: a.attended, appointments: a.total, utilisation: u.utilisation, activeClients: activeClients(d, ls).length };
  });
}

/** Department × location revenue matrix for comparison by site. */
export function deptLocationMatrix(d: Dataset, s: Scope) {
  return s.departmentIds.map(dep => ({
    departmentId: dep,
    cells: s.locationIds.map(loc => {
      const cs = { ...s, departmentIds: [dep], locationIds: [loc] };
      const f = finance(d, cs);
      const hasData = f.invoiceCount > 0 || f.target > 0;
      return { locationId: loc, revenue: f.revenue, target: f.target, achievement: f.achievement, hasData };
    }),
  }));
}

/** Month-by-month financial trend for the months available in the fixture. */
export function monthlyTrend(d: Dataset, s: Scope) {
  return PERIODS.filter(p => p.months.length === 1).reverse().map(p => {
    const ms = withScope(d, s, { period: p.key });
    return { period: p.key, label: p.short, selected: s.months.includes(p.months[0]), ...finance(d, ms) };
  });
}

/* ------------------------------------------------------------------ */
/* Assessments                                                          */
/* ------------------------------------------------------------------ */

export interface AssessmentRow extends Assessment { clientName: string; }
export const assessmentRows = (d: Dataset, s: Scope): AssessmentRow[] =>
  scopedAssessments(d, s).map(a => ({ ...a, clientName: d.clientById.get(a.clientId)?.name ?? a.clientId }));

/** Same client + source + metric + unit; latest minus prior. */
export function assessmentComparisons(rows: Assessment[]) {
  const groups = new Map<string, Assessment[]>();
  for (const a of rows) {
    const k = `${a.clientId}|${a.source}|${a.metric}|${a.unit}`;
    groups.set(k, [...(groups.get(k) ?? []), a]);
  }
  return [...groups.values()].map(g => {
    const sorted = [...g].sort((a, b) => a.date.localeCompare(b.date));
    const latest = sorted[sorted.length - 1];
    const prior = sorted.length > 1 ? sorted[sorted.length - 2] : null;
    return { clientId: latest.clientId, source: latest.source, metric: latest.metric, unit: latest.unit, latest, prior, change: prior ? latest.value - prior.value : null };
  });
}

/* ------------------------------------------------------------------ */
/* Alerts                                                               */
/* ------------------------------------------------------------------ */

export type AlertSeverity = 'critical' | 'warning' | 'info';
export interface Alert {
  id: string; severity: AlertSeverity; title: string; explanation: string; evidence: string;
  linkLabel: string; link: string[]; query: Record<string, string>;
}

export const THRESHOLDS = { revenueAchievement: 0.7, staffUtilisation: 0.65 };

export function alerts(d: Dataset, s: Scope, fmt: { lakh: (n: number) => string; pct: (n: number | null) => string }): Alert[] {
  const out: Alert[] = [];
  const base = { period: s.period, location: s.location };
  for (const r of departmentRows(d, s)) {
    if (r.target > 0 && r.achievement !== null && r.achievement < THRESHOLDS.revenueAchievement) {
      out.push({
        id: `rev-${r.departmentId}`, severity: 'critical',
        title: `${r.name} below 70% of revenue target`,
        explanation: `Billed revenue is ${fmt.pct(r.achievement)} of target — a ${fmt.lakh(r.gap)} shortfall against plan (not lost revenue).`,
        evidence: `${fmt.lakh(r.revenue)} billed vs ${fmt.lakh(r.target)} target`,
        linkLabel: `Investigate ${r.name}`, link: ['/departments', r.departmentId], query: { ...base },
      });
    }
  }
  for (const r of departmentRows(d, s)) {
    if (r.availableMinutes > 0 && r.utilisation !== null && r.utilisation < THRESHOLDS.staffUtilisation) {
      out.push({
        id: `util-${r.departmentId}`, severity: 'warning',
        title: `${r.name} staff utilisation ${fmt.pct(r.utilisation)}`,
        explanation: `Below the 65% demo threshold — available capacity is not being used.`,
        evidence: `${Math.round(r.attendedMinutes / 60).toLocaleString('en-IN')} of ${Math.round(r.availableMinutes / 60).toLocaleString('en-IN')} available staff hours attended`,
        linkLabel: 'Review utilisation', link: ['/utilisation'], query: { ...base, department: r.departmentId },
      });
    }
  }
  const ref = referralSummary(d, s);
  if (ref.open > 0) {
    out.push({
      id: 'ref-open', severity: 'warning',
      title: `${ref.open} open cross-referral opportunit${ref.open === 1 ? 'y' : 'ies'}`,
      explanation: `Eligible referrals without a recorded conversion. A possible opportunity — not proof of a revenue cause.`,
      evidence: `${ref.eligible} eligible · ${ref.converted} converted (${fmt.pct(ref.rate)})`,
      linkLabel: 'View open opportunities', link: ['/journey'], query: { ...base, department: s.department, tab: 'referrals', status: 'open' },
    });
  }
  const prog = programmeSummary(d, s);
  if (prog.discontinued > 0) {
    out.push({
      id: 'prog-disc', severity: 'info',
      title: `${prog.discontinued} discontinued programme${prog.discontinued === 1 ? '' : 's'}`,
      explanation: `Programmes ending with status Discontinued. No dropout cause is inferred.`,
      evidence: `${prog.completed} completed · ${prog.discontinued} discontinued (completion ${fmt.pct(prog.completionRate)})`,
      linkLabel: 'View programmes', link: ['/journey'], query: { ...base, department: s.department, tab: 'programmes', status: 'Discontinued' },
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Client 360                                                           */
/* ------------------------------------------------------------------ */

export interface TimelineEvent { date: string; kind: string; title: string; detail: string; source: string; refId: string; highlight?: boolean; }

export function clientProfile(d: Dataset, clientId: string, actions: ManagementAction[]) {
  const client = d.clientById.get(clientId);
  if (!client) return null;
  const appointments = d.appointments.filter(a => a.clientId === clientId).sort((a, b) => b.date.localeCompare(a.date));
  const programmes = d.programmes.filter(p => p.clientId === clientId);
  const referrals = d.referrals.filter(r => r.clientId === clientId).map(r => ({
    ...r, clientName: client.name, status: (r.convertedDate ? 'Converted' : 'Open') as ReferralStatus,
  }));
  const invoices = d.invoices.filter(i => i.clientId === clientId);
  const assessments = d.assessments.filter(a => a.clientId === clientId);
  const leads = d.leads.filter(l => l.clientId === clientId);
  const linkedActions = actions.filter(a => a.clientId === clientId);
  return { client, appointments, programmes, referrals, invoices, assessments, leads, linkedActions, comparisons: assessmentComparisons(assessments) };
}

export function clientTimeline(d: Dataset, p: NonNullable<ReturnType<typeof clientProfile>>, highlightReferralId?: string | null): TimelineEvent[] {
  const dn = (id: string) => d.departmentById.get(id as DepartmentId)?.name ?? id;
  const ln = (id: string | null) => (id ? d.locationById.get(id)?.name ?? id : '—');
  const ev: TimelineEvent[] = [];
  p.appointments.forEach(a => ev.push({ date: a.date, kind: 'Visit', title: `${dn(a.departmentId)} appointment · ${a.status}`, detail: `${ln(a.locationId)} · ${String(a.startHour).padStart(2, '0')}:00 · ${a.durationMinutes} min · ${d.staffById.get(a.staffId)?.name ?? a.staffId}`, source: a.source, refId: a.id }));
  p.programmes.forEach(x => ev.push({ date: x.endDate, kind: 'Programme', title: `${x.name} · ${x.status}`, detail: `${dn(x.departmentId)} · ${ln(x.locationId)}`, source: x.source, refId: x.id }));
  p.referrals.forEach(r => {
    ev.push({ date: r.eligibleDate, kind: 'Referral', title: `Referral eligible → ${dn(r.departmentId)}`, detail: `From ${dn(r.originDepartmentId)} · ${ln(r.originLocationId)} to ${ln(r.locationId)}${r.reason ? ` · ${r.reason}` : ''}`, source: r.source, refId: r.id, highlight: r.id === highlightReferralId });
    if (r.convertedDate) ev.push({ date: r.convertedDate, kind: 'Referral', title: `Referral converted → ${dn(r.departmentId)}`, detail: ln(r.locationId), source: r.source, refId: r.id });
  });
  p.invoices.forEach(i => ev.push({ date: i.date, kind: 'Invoice', title: `Invoice ${i.id}`, detail: `${dn(i.departmentId)} · ${ln(i.locationId)}`, source: i.source, refId: i.id }));
  p.assessments.forEach(a => ev.push({ date: a.date, kind: 'Assessment', title: `${a.metric}: ${a.value} ${a.unit}`, detail: `${dn(a.departmentId)} · ${ln(a.locationId)}`, source: a.source, refId: a.id }));
  p.leads.forEach(l => ev.push({ date: l.date, kind: 'Lead', title: `Lead · ${l.channel} · ${l.converted ? 'Converted' : 'Not converted'}`, detail: `${dn(l.departmentId)} · ${ln(l.locationId)}`, source: l.source, refId: l.id }));
  p.linkedActions.forEach(a => ev.push({ date: a.createdDate, kind: 'Action', title: `Management action ${a.id} · ${a.status}`, detail: a.title, source: 'Central platform (local demo)', refId: a.id }));
  return ev.sort((a, b) => b.date.localeCompare(a.date) || b.refId.localeCompare(a.refId));
}

/* ------------------------------------------------------------------ */
/* Actions                                                              */
/* ------------------------------------------------------------------ */

/** Action counts by destination dept/site; report period deliberately ignored. */
export function actionsInScope(actions: ManagementAction[], s: Scope): ManagementAction[] {
  return actions.filter(a => s.departmentIds.includes(a.departmentId) && (a.locationId === null || s.locationIds.includes(a.locationId)));
}

