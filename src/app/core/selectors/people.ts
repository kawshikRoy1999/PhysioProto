import { Dataset } from '../data/dataset';
import { Appointment, DepartmentId, ManagementAction, RoleTarget } from '../data/models';
import {
  appointmentSummary, assessmentRows, finance, referralRows, scopedAppointments, scopedCapacity, scopedLeads, staffUtilisation, staffUtilTotals,
  summariseAppointments,
} from './analytics';
import { PERIODS, ratio, Scope, scoped, withScope } from './scope';

/* ------------------------------------------------------------------ */
/* Role-specific scorecards                                             */
/* ------------------------------------------------------------------ */

export type RoleId = RoleTarget['role'];
export const ROLES: { id: RoleId; label: string; note: string }[] = [
  { id: 'Physiotherapist', label: 'Therapists', note: 'Physiotherapy, rehabilitation, recovery and biomechanics' },
  { id: 'Performance coach', label: 'Performance coaches', note: 'Performance Lab and strength & conditioning' },
  { id: 'Reception', label: 'Reception', note: 'Enquiries, follow-ups and record quality' },
  { id: 'Manager', label: 'Department managers', note: 'Results of the whole department' },
];
export const roleOf = (dep: DepartmentId): RoleId => (dep === 'PER' || dep === 'SNC' ? 'Performance coach' : 'Physiotherapist');

export type KpiState = 'Met' | 'Close' | 'Below' | 'No data';
export interface ScoreKpi { key: string; label: string; value: number | null; target: number; unit: RoleTarget['unit']; state: KpiState; basis: string; }
export interface Scorecard { id: string; name: string; role: RoleId; departmentId: DepartmentId | null; place: string; staffId: string | null; kpis: ScoreKpi[]; met: number; measured: number; context: string; }

/** Met = at or beyond the target. Close = within 10% of it. */
export function kpiState(value: number | null, t: Pick<RoleTarget, 'target' | 'better'>): KpiState {
  if (value === null) return 'No data';
  if (t.better === 'higher') return value >= t.target ? 'Met' : value >= t.target * 0.9 ? 'Close' : 'Below';
  return value <= t.target ? 'Met' : value <= t.target * 1.1 ? 'Close' : 'Below';
}

const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

export function scorecards(d: Dataset, s: Scope, actions: ManagementAction[]): Scorecard[] {
  const out: Scorecard[] = [];
  const build = (base: Omit<Scorecard, 'kpis' | 'met' | 'measured'>, values: Record<string, [number | null, string]>) => {
    const kpis = d.x.roleTargets.filter(t => t.role === base.role).map(t => {
      const [value, basis] = values[t.key] ?? [null, 'Not measured for this role'];
      return { key: t.key, label: t.label, value, target: t.target, unit: t.unit, state: kpiState(value, t), basis };
    });
    out.push({ ...base, kpis, met: kpis.filter(k => k.state === 'Met').length, measured: kpis.filter(k => k.state !== 'No data').length });
  };
  const fb = scoped(d.x.feedback, s, f => f.date), refs = referralRows(d, s);
  const ass = assessmentRows(d, s);
  const ln = (id: string) => d.locationById.get(id)?.name ?? id, dn = (id: string) => d.departmentById.get(id as DepartmentId)?.name ?? id;

  for (const u of staffUtilisation(d, s)) {
    if (!u.availableMinutes) continue;
    const mine = fb.filter(f => f.staffId === u.staffId);
    const site = (r: { departmentId: string; locationId: string }) => r.departmentId === u.departmentId && r.locationId === u.locationId;
    const ended = d.programmes.filter(p => site(p) && s.months.includes(p.endDate.slice(0, 7)));
    const done = ended.filter(p => p.status === 'Completed').length;
    const made = refs.filter(r => r.originDepartmentId === u.departmentId && r.originLocationId === u.locationId).length;
    const incoming = refs.filter(site), won = incoming.filter(r => r.status === 'Converted').length;
    const athletes = [...new Set(ass.filter(site).map(a => a.clientId))];
    const again = athletes.filter(c => new Set(d.assessments.filter(a => a.clientId === c && a.date <= s.periodEnd).map(a => a.date)).size > 1).length;
    build({ id: u.staffId, staffId: u.staffId, name: u.name, role: roleOf(u.departmentId), departmentId: u.departmentId, place: `${dn(u.departmentId)} · ${ln(u.locationId)}`, context: 'Revenue is shown for information only. It does not measure the quality of care.' }, {
      utilisation: [u.utilisation, `${u.attendedMinutes / 60} of ${u.availableMinutes / 60} hours`],
      attendance: [ratio(u.attended, u.appointments), `${u.attended} of ${u.appointments} appointments`],
      completion: [ratio(done, ended.length), ended.length ? `${done} of ${ended.length} programmes that ended here` : 'No programmes ended here'],
      feedback: [avg(mine.map(f => f.score)), `${mine.length} responses`],
      referrals: [refs.some(r => r.originDepartmentId === u.departmentId) ? made : null, `${made} referrals from this unit`],
      repeat: [ratio(again, athletes.length), athletes.length ? `${again} of ${athletes.length} athletes tested here` : 'No tests recorded here'],
      referralConversion: [ratio(won, incoming.length), incoming.length ? `${won} of ${incoming.length} referrals to this unit` : 'No referrals to this unit'],
    });
  }

  const leads = scopedLeads(d, s);
  for (const t of d.x.teamMembers.filter(x => x.role === 'Reception')) {
    const mine = leads.filter(l => d.enquiryByLead.get(l.id)?.handledBy === t.id).map(l => ({ l, e: d.enquiryByLead.get(l.id)! }));
    if (!mine.length) continue;
    const due = mine.filter(x => x.e.followUpDue), done = due.filter(x => x.e.followUpDone).length, conv = mine.filter(x => x.l.converted).length, ok = mine.filter(x => x.e.recordComplete).length;
    build({ id: t.id, staffId: null, name: t.name, role: 'Reception', departmentId: null, place: t.locationIds.map(ln).join(', '), context: 'Conversion also depends on price, timing and service fit.' }, {
      response: [avg(mine.map(x => x.e.responseMinutes)), `${mine.length} enquiries`],
      enquiryConversion: [ratio(conv, mine.length), `${conv} of ${mine.length} enquiries`],
      followUp: [ratio(done, due.length), `${done} of ${due.length} due`],
      recordComplete: [ratio(ok, mine.length), `${ok} of ${mine.length} records`],
    });
  }

  for (const t of d.x.teamMembers.filter(x => x.role === 'Manager' && s.departmentIds.includes(x.departmentId!))) {
    const dep = t.departmentId!, ds = withScope(d, s, { department: dep });
    const f = finance(d, ds), u = staffUtilTotals(d, ds), mine = fb.filter(x => x.departmentId === dep);
    if (!f.target && !u.availableMinutes) continue;
    const late = actions.filter(a => a.departmentId === dep && (a.status === 'Open' || a.status === 'In progress') && a.dueDate < d.meta.referenceDate).length;
    build({ id: t.id, staffId: t.staffId, name: t.name, role: 'Manager', departmentId: dep, place: dn(dep), context: 'Results of the department in the selected period and locations.' }, {
      achievement: [f.achievement, 'Billed ÷ target'], utilisation: [u.utilisation, `${u.attendedMinutes / 60} of ${u.availableMinutes / 60} hours`],
      margin: [f.margin, 'Profit ÷ billed'], feedback: [avg(mine.map(x => x.score)), `${mine.length} responses`], overdueActions: [late, 'Action Centre, today'],
    });
  }
  return out;
}

/** Month-by-month values of one employee. */
export function staffTrend(d: Dataset, staffId: string) {
  return PERIODS.filter(p => p.months.length === 1).slice().reverse().map(p => {
    const rows = d.appointments.filter(a => a.staffId === staffId && p.months.includes(a.date.slice(0, 7)));
    const a = summariseAppointments(rows);
    const available = d.capacity.filter(c => c.staffId === staffId && p.months.includes(c.month)).reduce((t, c) => t + c.staffAvailableMinutes, 0);
    const score = avg(d.x.feedback.filter(f => f.staffId === staffId && p.months.includes(f.date.slice(0, 7))).map(f => f.score));
    const revenue = d.invoices.filter(i => i.staffId === staffId && p.months.includes(i.date.slice(0, 7))).reduce((t, i) => t + i.netAmount, 0);
    return { period: p.key, label: p.short, utilisation: ratio(a.attendedMinutes, available), attendance: a.attendanceRate, feedback: score, revenue };
  });
}

/* ------------------------------------------------------------------ */
/* Day × hour capacity                                                  */
/* ------------------------------------------------------------------ */

export type ResourceKind = 'staff' | 'room' | 'equipment';
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const HOURS = [9, 10, 11, 12, 13];
export interface HourCell { day: number; hour: number; available: number; used: number; rate: number | null; }

/** Monday = 0. Calculated in UTC so the visitor's time zone cannot move a day. */
export const weekday = (iso: string) => (new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7;

interface Slot { date: string; hour: number; resourceId: string; staffId: string; departmentId: DepartmentId; locationId: string; }
function openSlots(d: Dataset, s: Scope, kind: ResourceKind): Slot[] {
  const rosterById = new Map(d.x.roster.map(r => [r.capacityId, r]));
  const out: Slot[] = [];
  for (const c of scopedCapacity(d, s)) {
    if (kind === 'equipment' && !c.equipmentId) continue;
    const r = rosterById.get(c.id);
    if (!r) continue;
    const id = kind === 'staff' ? c.staffId : kind === 'room' ? c.roomId : c.equipmentId!;
    (kind === 'room' ? r.roomHours : r.staffHours).split(' ').forEach((mask, i) => [...mask].forEach((x, h) => {
      if (x === '1') out.push({ date: `${c.month}-${String(i + 1).padStart(2, '0')}`, hour: HOURS[h], resourceId: id, staffId: c.staffId, departmentId: c.departmentId, locationId: c.locationId });
    }));
  }
  return out;
}
const usedVisits = (d: Dataset, s: Scope, kind: ResourceKind) => scopedAppointments(d, s).filter(a => a.status === 'Attended' && (kind !== 'equipment' || a.equipmentId));

/** Attended hours ÷ open hours for each weekday and hour. The cells add up to the monthly totals on the same screen. */
export function hoursByDay(d: Dataset, s: Scope, kind: ResourceKind): HourCell[] {
  const cells = DAYS.flatMap((_, day) => HOURS.map(hour => ({ day, hour, available: 0, used: 0, rate: null as number | null })));
  const at = (iso: string, hour: number) => cells[weekday(iso) * HOURS.length + HOURS.indexOf(hour)];
  openSlots(d, s, kind).forEach(o => at(o.date, o.hour).available++);
  usedVisits(d, s, kind).forEach(a => { at(a.date, a.startHour).used += a.durationMinutes / 60; });
  cells.forEach(c => c.rate = ratio(c.used, c.available));
  return cells;
}

/** What is behind one weekday, or one hour of it: attended visits and open hours per resource. */
export function hoursDetail(d: Dataset, s: Scope, kind: ResourceKind, day: number, hour: number | null) {
  const visits: Appointment[] = usedVisits(d, s, kind).filter(a => weekday(a.date) === day && (hour === null || a.startHour === hour)).sort((a, b) => a.date.localeCompare(b.date) || a.startHour - b.startHour);
  const map = new Map<string, { resourceId: string; departmentId: DepartmentId; locationId: string; staffId: string; available: number; used: number }>();
  for (const o of openSlots(d, s, kind)) if (weekday(o.date) === day && (hour === null || o.hour === hour)) {
    const r = map.get(o.resourceId) ?? { resourceId: o.resourceId, departmentId: o.departmentId, locationId: o.locationId, staffId: o.staffId, available: 0, used: 0 };
    r.available++; map.set(o.resourceId, r);
  }
  for (const a of visits) { const r = map.get(kind === 'staff' ? a.staffId : kind === 'room' ? a.roomId : a.equipmentId!); if (r) r.used += a.durationMinutes / 60; }
  return { visits, resources: [...map.values()].sort((a, b) => a.used / a.available - b.used / b.available) };
}

/** The same hours added up per weekday. */
export interface DayHours { day: number; name: string; available: number; used: number; free: number; rate: number | null; hours: HourCell[]; }
export const byWeekday = (cells: HourCell[]): DayHours[] => DAYS.map((name, day) => {
  const hours = cells.filter(c => c.day === day && c.available), available = hours.reduce((a, c) => a + c.available, 0), used = hours.reduce((a, c) => a + c.used, 0);
  return { day, name, available, used, free: available - used, rate: ratio(used, available), hours };
}).filter(x => x.available);

/** Quietest weekday-and-hour combinations with at least 10 open hours. */
export const quietSlots = (cells: HourCell[], n = 3) => cells.filter(c => c.available >= 10).sort((a, b) => a.rate! - b.rate! || b.available - a.available).slice(0, n);

/** Kept here so the page and the tests use one definition. */
export const attendance = (d: Dataset, s: Scope) => appointmentSummary(d, s).attendanceRate;
