import { Dataset } from '../data/dataset';
import { Appointment, DepartmentId, Enrolment, ManagementAction } from '../data/models';
import { daysBetween, formatDate, formatINR, formatPct } from '../utils/format';
import { referralRows, scopedAppointments, scopedInvoices, staffUtilisation, THRESHOLDS } from './analytics';
import { inSite, Scope, scoped } from './scope';

/**
 * Opportunity intelligence. Three categories that are never added together:
 *  - Collection: money already billed. "Past due" and "not due yet" are separate parts of the outstanding balance.
 *  - Operational: work or time that did not turn into billing (visits without an invoice, missed visits, free hours).
 *  - Growth: possible new sales (open referrals, package renewals, recommended services).
 * One record belongs to exactly one type, so nothing is counted twice.
 */
export type OpportunityCategory = 'Collection' | 'Operational' | 'Growth';
export type OpportunityType = 'overdue' | 'notdue' | 'unbilled' | 'missed' | 'capacity' | 'referral' | 'renewal' | 'crossservice';
export type Priority = 'High' | 'Medium' | 'Low';

export interface OpportunityTypeDef {
  category: OpportunityCategory;
  label: string;
  /** One record / several records, for counts. */
  unit: [string, string];
  /** What the rupee value means. Null = deliberately not valued. */
  valueBasis: string | null;
  how: string;
  nextStep: string;
  actionTitle: string;
  icon: string;
}

export const OPPORTUNITY_TYPES: Record<OpportunityType, OpportunityTypeDef> = {
  overdue: {
    category: 'Collection', label: 'Balances past due', unit: ['invoice', 'invoices'], valueBasis: 'Unpaid balance', icon: 'clock',
    how: 'Invoices dated in the period with an unpaid balance after the payment term (14 days at owned units, 30 days at collaborations).',
    nextStep: 'Call the patient and agree a payment date', actionTitle: 'Collect balances past due',
  },
  notdue: {
    category: 'Collection', label: 'Balances not due yet', unit: ['invoice', 'invoices'], valueBasis: 'Unpaid balance', icon: 'wallet',
    how: 'Unpaid balances still inside the payment term. Past due + not due yet = outstanding.',
    nextStep: 'Send a reminder before the due date', actionTitle: 'Remind patients before balances fall due',
  },
  unbilled: {
    category: 'Operational', label: 'Visits without an invoice', unit: ['visit', 'visits'], valueBasis: 'List price of the visit', icon: 'report',
    how: 'Completed visits with no linked invoice, package or programme. Agreed free consultations are left out.',
    nextStep: 'Check the visit and raise the invoice if it is missing', actionTitle: 'Check visits without an invoice',
  },
  missed: {
    category: 'Operational', label: 'Missed visits not made up', unit: ['visit', 'visits'], valueBasis: 'List price of the slot', icon: 'calendar',
    how: 'Cancelled or no-show visits where the patient did not attend the same department again within 7 days.',
    nextStep: 'Offer a new time', actionTitle: 'Rebook missed visits',
  },
  capacity: {
    category: 'Operational', label: 'Free staff hours', unit: ['employee', 'employees'], valueBasis: null, icon: 'gauge',
    how: 'Available minus attended hours for employees below the 65% threshold. Shown in hours only: free time has no sales value without demand.',
    nextStep: 'Review the timetable and fill the quiet hours', actionTitle: 'Review the timetable for free hours',
  },
  referral: {
    category: 'Growth', label: 'Referrals not converted', unit: ['referral', 'referrals'], valueBasis: 'First programme at list price', icon: 'route',
    how: 'Open referrals by destination department. Value = list price of the first programme there. It is potential, not expected, income.',
    nextStep: 'Call the patient and book the consultation', actionTitle: 'Follow up open referrals',
  },
  renewal: {
    category: 'Growth', label: 'Packages ready to renew', unit: ['package', 'packages'], valueBasis: '10 more sessions at list price', icon: 'refresh',
    how: 'Active packages with 2 or fewer sessions left, or ending within 14 days. Value = 10 further sessions at list price.',
    nextStep: 'Discuss the next package before the last session', actionTitle: 'Offer package renewals',
  },
  crossservice: {
    category: 'Growth', label: 'Recommended other services', unit: ['patient', 'patients'], valueBasis: 'First programme at list price', icon: 'layers',
    how: 'Current patients who do not use a service that suits their programme and have no referral to it yet. A practitioner approves suitability.',
    nextStep: 'Ask the practitioner to review, then make the offer', actionTitle: 'Introduce the recommended service',
  },
};
export const CATEGORY_ORDER: OpportunityCategory[] = ['Collection', 'Operational', 'Growth'];
export const CATEGORY_LABEL: Record<OpportunityCategory, string> = { Collection: 'Collection', Operational: 'Operational inefficiency', Growth: 'Growth' };
export const CATEGORY_NOTE: Record<OpportunityCategory, string> = {
  Collection: 'Already billed, not yet received.',
  Operational: 'Work or time that did not become billing.',
  Growth: 'Possible new sales. Not expected income.',
};

export interface OpportunityRecord {
  id: string;
  type: OpportunityType;
  category: OpportunityCategory;
  departmentId: DepartmentId;
  locationId: string;
  clientId: string | null;
  staffId: string | null;
  date: string;
  /** Rupee value on the basis named in the type definition; null when not valued. */
  value: number | null;
  /** Free hours (capacity only). */
  hours: number | null;
  priority: Priority;
  detail: string;
  /** ID of the source record (invoice, appointment, referral, package …). */
  refId: string;
}

const RANK: Record<Priority, number> = { High: 0, Medium: 1, Low: 2 };
export const priorityRank = (p: Priority) => RANK[p];

export const paymentTerm = (d: Dataset, locationId: string) => d.x.rules.paymentTermsDays[d.locationById.get(locationId)?.type ?? 'Owned'];

const price = (d: Dataset, dep: DepartmentId, kind: 'Session' | 'Programme') => d.x.services.find(s => s.departmentId === dep && s.kind === kind)?.listPrice ?? 0;

/* ------------------------------------------------------------------ */
/* Packages                                                             */
/* ------------------------------------------------------------------ */

export interface PackageRow extends Enrolment {
  name: string; clientName: string; used: number; left: number; utilisation: number; daysLeft: number; renewalDue: boolean; lastVisit: string | null;
}

/** Visits charged to each package, by date. Built once per dataset. */
const packageVisits = new WeakMap<Dataset, Map<string, string[]>>();
function visitsByPackage(d: Dataset) {
  let m = packageVisits.get(d);
  if (!m) {
    m = new Map();
    for (const a of d.appointments) {
      const basis = d.billingByVisit.get(a.id);
      if (basis?.startsWith('ENR')) m.set(basis, [...(m.get(basis) ?? []), a.date]);
    }
    packageVisits.set(d, m);
  }
  return m;
}

/** Packages running at the end of the selected period. Sessions used are counted from visits up to that date. */
export function packageRows(d: Dataset, s: Scope): PackageRow[] {
  const visits = visitsByPackage(d), r = d.x.rules;
  return d.x.enrolments.filter(e => inSite(e, s) && e.startDate <= s.periodEnd && e.expiryDate >= s.periodEnd).map(e => {
    const dates = (visits.get(e.id) ?? []).filter(x => x <= s.periodEnd).sort();
    const left = e.sessionsTotal - dates.length, daysLeft = daysBetween(s.periodEnd, e.expiryDate);
    return {
      ...e, name: d.serviceById.get(e.serviceId)?.name ?? e.serviceId, clientName: d.clientById.get(e.clientId)?.name ?? e.clientId,
      used: dates.length, left, utilisation: dates.length / e.sessionsTotal, daysLeft, lastVisit: dates[dates.length - 1] ?? null,
      renewalDue: left <= r.renewalSessionsLeft || daysLeft <= r.renewalExpiryDays,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Records                                                              */
/* ------------------------------------------------------------------ */

/** Missed visits in scope, with the visit that made up for it (same patient and department, within 7 days). */
export function missedVisits(d: Dataset, s: Scope): (Appointment & { madeUpBy: string | null })[] {
  const attended = new Map<string, Appointment[]>();
  for (const a of d.appointments) if (a.status === 'Attended') {
    const k = `${a.clientId}|${a.departmentId}`;
    const list = attended.get(k);
    if (list) list.push(a); else attended.set(k, [a]);
  }
  return scopedAppointments(d, s).filter(a => a.status !== 'Attended').map(a => ({
    ...a,
    madeUpBy: (attended.get(`${a.clientId}|${a.departmentId}`) ?? []).find(b => { const n = daysBetween(a.date, b.date); return n > 0 && n <= d.x.rules.recoveredWithinDays; })?.id ?? null,
  }));
}

export function opportunityRecords(d: Dataset, s: Scope): OpportunityRecord[] {
  const out: OpportunityRecord[] = [];
  const add = (type: OpportunityType, r: Omit<OpportunityRecord, 'id' | 'type' | 'category'>) => out.push({ id: `${type}:${r.refId}`, type, category: OPPORTUNITY_TYPES[type].category, ...r });

  for (const i of scopedInvoices(d, s)) {
    const balance = i.netAmount - i.paidByPeriodEnd;
    if (balance <= 0) continue;
    const late = daysBetween(i.date, s.periodEnd) - paymentTerm(d, i.locationId);
    add(late > 0 ? 'overdue' : 'notdue', {
      departmentId: i.departmentId, locationId: i.locationId, clientId: i.clientId, staffId: i.staffId, date: i.date, value: balance, hours: null, refId: i.id,
      priority: late <= 0 ? 'Low' : late > 30 || balance >= 5000 ? 'High' : balance >= 1500 ? 'Medium' : 'Low',
      detail: late > 0 ? `${late} days past due · ${formatINR(i.paidByPeriodEnd)} of ${formatINR(i.netAmount)} paid` : `Due in ${-late} days · ${formatINR(i.paidByPeriodEnd)} of ${formatINR(i.netAmount)} paid`,
    });
  }

  for (const a of scopedAppointments(d, s)) if (a.status === 'Attended' && d.billingByVisit.get(a.id) === null) {
    const age = daysBetween(a.date, s.periodEnd);
    add('unbilled', { departmentId: a.departmentId, locationId: a.locationId, clientId: a.clientId, staffId: a.staffId, date: a.date, value: price(d, a.departmentId, 'Session'), hours: null, refId: a.id, priority: age >= 14 ? 'High' : 'Medium', detail: `Completed ${age} days ago · no invoice or package found` });
  }

  for (const a of missedVisits(d, s)) if (!a.madeUpBy)
    add('missed', { departmentId: a.departmentId, locationId: a.locationId, clientId: a.clientId, staffId: a.staffId, date: a.date, value: price(d, a.departmentId, 'Session'), hours: null, refId: a.id, priority: a.status === 'No-show' ? 'Medium' : 'Low', detail: `${a.status} · no visit in the next ${d.x.rules.recoveredWithinDays} days` });

  for (const u of staffUtilisation(d, s)) if (u.availableMinutes > 0 && u.utilisation !== null && u.utilisation < THRESHOLDS.staffUtilisation)
    add('capacity', { departmentId: u.departmentId, locationId: u.locationId, clientId: null, staffId: u.staffId, date: s.periodEnd, value: null, hours: (u.availableMinutes - u.attendedMinutes) / 60, refId: u.staffId, priority: u.utilisation < 0.55 ? 'High' : 'Medium', detail: `${formatPct(u.utilisation)} of ${u.availableMinutes / 60} available hours used` });

  for (const r of referralRows(d, s)) if (r.status === 'Open') {
    const v = d.reviewByReferral.get(r.id);
    const approved = v?.review === 'Practitioner approved';
    add('referral', { departmentId: r.departmentId, locationId: r.locationId, clientId: r.clientId, staffId: null, date: r.eligibleDate, value: price(d, r.departmentId, 'Programme'), hours: null, refId: r.id, priority: !approved ? 'Low' : v?.followUp === 'Follow-up overdue' ? 'High' : 'Medium', detail: `${v?.review ?? 'Review not recorded'} · ${v?.followUp ?? 'No follow-up recorded'}` });
  }

  for (const p of packageRows(d, s)) if (p.renewalDue)
    add('renewal', { departmentId: p.departmentId, locationId: p.locationId, clientId: p.clientId, staffId: null, date: p.expiryDate, value: price(d, p.departmentId, 'Session') * d.x.rules.renewalSessions, hours: null, refId: p.id, priority: p.left <= 1 ? 'High' : 'Medium', detail: `${p.left} of ${p.sessionsTotal} sessions left · ends ${formatDate(p.expiryDate)}` });

  for (const r of scoped(d.x.recommendations, s, x => x.date))
    add('crossservice', { departmentId: r.departmentId, locationId: r.locationId, clientId: r.clientId, staffId: null, date: r.date, value: price(d, r.departmentId, 'Programme'), hours: null, refId: r.id, priority: r.review === 'Practitioner approved' ? 'Medium' : 'Low', detail: `${r.review} · now in ${d.departmentById.get(r.originDepartmentId)?.name}` });

  return out;
}

/* ------------------------------------------------------------------ */
/* Summaries                                                            */
/* ------------------------------------------------------------------ */

export interface OpportunityTypeSummary { type: OpportunityType; category: OpportunityCategory; count: number; value: number | null; hours: number | null; }

/** Count and value per type. There is deliberately no total across types or categories. */
export function summariseOpportunities(rows: OpportunityRecord[]): OpportunityTypeSummary[] {
  return (Object.keys(OPPORTUNITY_TYPES) as OpportunityType[]).map(type => {
    const r = rows.filter(x => x.type === type);
    return {
      type, category: OPPORTUNITY_TYPES[type].category, count: r.length,
      value: OPPORTUNITY_TYPES[type].valueBasis ? r.reduce((a, x) => a + (x.value ?? 0), 0) : null,
      hours: type === 'capacity' ? r.reduce((a, x) => a + (x.hours ?? 0), 0) : null,
    };
  });
}

export interface ManagementOpportunity {
  /** Stable across periods and sites, e.g. "referral:PER". Actions link to it. */
  id: string;
  type: OpportunityType;
  category: OpportunityCategory;
  departmentId: DepartmentId;
  locationIds: string[];
  count: number;
  value: number | null;
  hours: number | null;
  priority: Priority;
  title: string;
  evidence: string;
  nextStep: string;
  actionTitle: string;
  /** Suggested person responsible: the employee at the site with the most records. */
  ownerId: string;
  ownerLocationId: string;
  records: OpportunityRecord[];
}

/** One line per issue and department, most urgent first. Balances that are not due yet are not an issue. */
export function managementOpportunities(d: Dataset, s: Scope): ManagementOpportunity[] {
  const groups = new Map<string, OpportunityRecord[]>();
  for (const r of opportunityRecords(d, s)) {
    if (r.type === 'notdue') continue;
    const k = `${r.type}:${r.departmentId}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const out = [...groups.entries()].map(([id, records]): ManagementOpportunity => {
    const type = records[0].type, def = OPPORTUNITY_TYPES[type], departmentId = records[0].departmentId;
    const perSite = new Map<string, number>();
    records.forEach(r => perSite.set(r.locationId, (perSite.get(r.locationId) ?? 0) + 1));
    const sites = [...perSite.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const owner = d.staff.find(x => x.departmentId === departmentId && x.locationId === sites[0][0]) ?? d.staff.find(x => x.departmentId === departmentId)!;
    const high = records.filter(r => r.priority === 'High').length;
    const n = records.length, unit = def.unit[n === 1 ? 0 : 1];
    const hours = type === 'capacity' ? records.reduce((a, r) => a + (r.hours ?? 0), 0) : null;
    return {
      id, type, category: def.category, departmentId, locationIds: sites.map(x => x[0]).sort(), count: n, hours,
      value: def.valueBasis ? records.reduce((a, r) => a + (r.value ?? 0), 0) : null,
      priority: high ? 'High' : records.some(r => r.priority === 'Medium') ? 'Medium' : 'Low',
      title: titleFor(type, n, unit, d.departmentById.get(departmentId)!.name, hours),
      evidence: evidenceFor(d, type, records), nextStep: def.nextStep, actionTitle: def.actionTitle, ownerId: owner.id, ownerLocationId: owner.locationId, records,
    };
  });
  return out.sort((a, b) => RANK[a.priority] - RANK[b.priority] || (b.value ?? 0) - (a.value ?? 0) || b.count - a.count || a.id.localeCompare(b.id));
}

function titleFor(type: OpportunityType, n: number, unit: string, dep: string, hours: number | null): string {
  switch (type) {
    case 'capacity': return `${Math.round(hours ?? 0)} free staff hours in ${dep}`;
    case 'referral': return `${n} open ${unit} to ${dep}`;
    case 'crossservice': return `${n} ${unit} recommended for ${dep}`;
    case 'renewal': return `${n} ${dep} ${unit} ready to renew`;
    case 'unbilled': return `${n} ${dep} ${unit} without an invoice`;
    case 'missed': return `${n} missed ${dep} ${unit} not made up`;
    default: return `${n} ${dep} ${unit} past due`;
  }
}

function evidenceFor(d: Dataset, type: OpportunityType, rows: OpportunityRecord[]): string {
  const n = rows.length;
  const count = (f: (r: OpportunityRecord) => boolean) => rows.filter(f).length;
  switch (type) {
    case 'overdue': return `Oldest invoice ${formatDate(rows.map(r => r.date).sort()[0])}`;
    case 'referral': {
      const ok = count(r => d.reviewByReferral.get(r.refId)?.review === 'Practitioner approved');
      return `${ok} of ${n} approved by a practitioner, ${count(r => d.reviewByReferral.get(r.refId)?.followUp === 'Follow-up overdue')} with follow-up overdue`;
    }
    case 'crossservice': return `${count(r => r.priority === 'Medium')} of ${n} approved by a practitioner`;
    case 'renewal': return `${count(r => r.priority === 'High')} of ${n} with one session or none left`;
    case 'missed': return `${count(r => r.detail.startsWith('No-show'))} no-show, ${count(r => r.detail.startsWith('Cancelled'))} cancelled`;
    case 'capacity': return `${n} employee${n === 1 ? '' : 's'} below 65% of available time`;
    case 'unbilled': return `${count(r => r.priority === 'High')} of ${n} completed 14 or more days ago`;
    default: return `${n} invoices`;
  }
}

/** Actions linked to this opportunity that are still running. `whole` covers all its records; `single` covers one patient or employee each. */
export function actionsForOpportunity(o: Pick<ManagementOpportunity, 'id'>, actions: ManagementAction[]): { whole: ManagementAction | null; single: ManagementAction[] } {
  const live = actions.filter(a => a.opportunityId === o.id && (a.status === 'Open' || a.status === 'In progress'));
  const one = (a: ManagementAction) => !!(a.clientId || a.referralId || a.staffId);
  return { whole: live.find(a => !one(a)) ?? null, single: live.filter(one) };
}

/** Active action for a single record: by referral, or by patient within the same opportunity. */
export function activeActionForRecord(r: OpportunityRecord, actions: ManagementAction[]): ManagementAction | null {
  const live = actions.filter(a => a.status === 'Open' || a.status === 'In progress');
  if (r.type === 'referral') { const a = live.find(x => x.referralId === r.refId); if (a) return a; }
  const group = `${r.type}:${r.departmentId}`;
  return live.find(a => a.opportunityId === group && ((!!a.clientId && a.clientId === r.clientId) || (!a.clientId && !!a.staffId && a.staffId === r.staffId))) ?? null;
}
