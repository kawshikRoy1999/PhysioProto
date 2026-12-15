import { Dataset } from '../data/dataset';
import { DepartmentId, ManagementAction } from '../data/models';
import { activeClients, priorPeriodKey, programmeSummary, referralRows, scopedAssessments, scopedInvoices, scopedLeads, scopedProgrammes } from './analytics';
import { packageRows } from './opportunities';
import { ratio, Scope, scoped, withScope } from './scope';

export const CHANNELS = ['Referral', 'Website', 'Walk-in'] as const;

/** First recorded enquiry channel of each patient. Patients without an enquiry are not listed. */
const channelCache = new WeakMap<Dataset, Map<string, string>>();
export function firstChannel(d: Dataset): Map<string, string> {
  let m = channelCache.get(d);
  if (!m) {
    m = new Map();
    for (const l of [...d.leads].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) if (!m.has(l.clientId)) m.set(l.clientId, l.channel);
    channelCache.set(d, m);
  }
  return m;
}

/* ------------------------------------------------------------------ */
/* Lifecycle stages (not a strict funnel)                               */
/* ------------------------------------------------------------------ */

export type StageId = 'enquiry' | 'assessment' | 'enrolled' | 'active' | 'completed' | 'continued' | 'transition';
export interface LifecycleStage { id: StageId; label: string; note: string; clientIds: string[]; }

/**
 * Distinct patients seen in each stage during the period. A patient can be in several stages at once and can
 * enter at any stage, so the numbers are not expected to fall from left to right.
 */
export function lifecycleStages(d: Dataset, s: Scope, channel: string | null = null): LifecycleStage[] {
  const ch = firstChannel(d);
  const uniq = (ids: string[]) => [...new Set(ids)].filter(id => !channel || ch.get(id) === channel).sort();
  const completed = scopedProgrammes(d, s).filter(p => p.status === 'Completed');
  // Continued: visited, enrolled or moved to another service after finishing a programme (any department or site).
  const continued = completed.filter(p =>
    d.appointments.some(a => a.clientId === p.clientId && a.status === 'Attended' && a.date > p.endDate && a.date <= s.periodEnd)
    || d.x.enrolments.some(e => e.clientId === p.clientId && e.expiryDate > p.endDate && e.startDate <= s.periodEnd));
  return [
    { id: 'enquiry', label: 'Enquiry', note: 'Asked about a service', clientIds: uniq(scopedLeads(d, s).map(l => l.clientId)) },
    { id: 'assessment', label: 'Assessment', note: 'Had a recorded test', clientIds: uniq(scopedAssessments(d, s).map(a => a.clientId)) },
    { id: 'enrolled', label: 'Programme running', note: 'Has a package of sessions', clientIds: uniq(packageRows(d, s).map(p => p.clientId)) },
    { id: 'active', label: 'Active', note: 'Attended at least one visit', clientIds: uniq(activeClients(d, s).map(c => c.clientId)) },
    { id: 'completed', label: 'Programme finished', note: 'Completed in the period', clientIds: uniq(completed.map(p => p.clientId)) },
    { id: 'continued', label: 'Continued', note: 'Came back after finishing', clientIds: uniq(continued.map(p => p.clientId)) },
    { id: 'transition', label: 'Moved to another service', note: 'Referral converted', clientIds: uniq(referralRows(d, s).filter(r => r.status === 'Converted').map(r => r.clientId)) },
  ];
}

/* ------------------------------------------------------------------ */
/* Retention                                                            */
/* ------------------------------------------------------------------ */

export function retention(d: Dataset, s: Scope) {
  const prog = programmeSummary(d, s);
  const reasons = new Map<string, string[]>();
  const reasonOf = new Map(d.x.discontinuations.map(x => [x.programmeId, x.reason]));
  for (const p of scopedProgrammes(d, s)) if (p.status === 'Discontinued') {
    const r = reasonOf.get(p.id) ?? 'Reason not recorded';
    reasons.set(r, [...(reasons.get(r) ?? []), p.clientId]);
  }
  const prior = priorPeriodKey(s);
  const now = new Set(activeClients(d, s).map(c => c.clientId));
  const before = prior ? activeClients(d, withScope(d, s, { period: prior })).map(c => c.clientId) : [];
  const returning = before.filter(id => now.has(id));
  const refs = referralRows(d, s);
  const open = refs.filter(r => r.status === 'Open');
  const awaiting = open.filter(r => d.reviewByReferral.get(r.id)?.followUp !== 'Contacted, waiting for reply');
  const packs = packageRows(d, s);
  const used = packs.reduce((a, p) => a + p.used, 0), total = packs.reduce((a, p) => a + p.sessionsTotal, 0);
  const fb = scoped(d.x.feedback, s, f => f.date);
  return {
    ...prog,
    reasons: [...reasons.entries()].map(([reason, clientIds]) => ({ reason, count: clientIds.length, clientIds })).sort((a, b) => b.count - a.count),
    /** Null when there is no earlier month to compare with. */
    returning: prior ? returning.length : null, priorActive: before.length, returningRate: prior ? ratio(returning.length, before.length) : null,
    awaitingFollowUp: awaiting.length, openReferrals: open.length,
    crossServiceRate: ratio(refs.length - open.length, refs.length), crossServiceConverted: refs.length - open.length, crossServiceEligible: refs.length,
    packages: packs.length, sessionsUsed: used, sessionsTotal: total, packageUse: ratio(used, total), renewalsDue: packs.filter(p => p.renewalDue).length,
    feedbackCount: fb.length, feedback: fb.length ? fb.reduce((a, f) => a + f.score, 0) / fb.length : null, lowFeedback: fb.filter(f => f.score <= 3).length,
  };
}

/* ------------------------------------------------------------------ */
/* Acquisition                                                          */
/* ------------------------------------------------------------------ */

export interface AcquisitionRow { channel: string; enquiries: number; converted: number; rate: number | null; spend: number; cost: number | null; realised: number; patients: number; }

/**
 * By channel. Cost per new patient = spend ÷ converted enquiries in the same months and units.
 * Realised value = amounts already billed in the period to those patients, each counted once under the first
 * channel that converted. It is history, not a prediction of lifetime value.
 */
export function acquisition(d: Dataset, s: Scope): AcquisitionRow[] {
  const leads = [...scopedLeads(d, s)].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const owner = new Map<string, string>();
  for (const l of leads) if (l.converted && !owner.has(l.clientId)) owner.set(l.clientId, l.channel);
  const billed = new Map<string, number>();
  for (const i of scopedInvoices(d, s)) billed.set(i.clientId, (billed.get(i.clientId) ?? 0) + i.netAmount);
  const spendRows = d.x.marketingSpend.filter(m => s.months.includes(m.month) && s.locationIds.includes(m.locationId) && s.departmentIds.includes(m.departmentId));
  return CHANNELS.map(channel => {
    const l = leads.filter(x => x.channel === channel), converted = l.filter(x => x.converted).length;
    const spend = spendRows.filter(m => m.channel === channel).reduce((a, m) => a + m.amount, 0);
    const mine = [...owner.entries()].filter(([, c]) => c === channel).map(([id]) => id);
    return { channel, enquiries: l.length, converted, rate: ratio(converted, l.length), spend, cost: ratio(spend, converted), patients: mine.length, realised: mine.reduce((a, id) => a + (billed.get(id) ?? 0), 0) };
  });
}

export function acquisitionTotals(rows: AcquisitionRow[]) {
  const t = (f: (r: AcquisitionRow) => number) => rows.reduce((a, r) => a + f(r), 0);
  const enquiries = t(r => r.enquiries), converted = t(r => r.converted), spend = t(r => r.spend);
  return { enquiries, converted, rate: ratio(converted, enquiries), spend, cost: ratio(spend, converted), realised: t(r => r.realised), patients: t(r => r.patients) };
}

/* ------------------------------------------------------------------ */
/* Patient opportunity list                                             */
/* ------------------------------------------------------------------ */

export interface PatientOpportunityRow {
  id: string; kind: 'Referral' | 'Renewal' | 'Other service'; clientId: string; clientName: string;
  programme: string; programmeStatus: string; services: DepartmentId[]; toDepartmentId: DepartmentId; locationId: string;
  review: string; followUp: string; assigneeId: string | null; actionId: string | null; referralId: string | null; recordId: string;
}

export function patientOpportunities(d: Dataset, s: Scope, actions: ManagementAction[]): PatientOpportunityRow[] {
  const live = actions.filter(a => a.status === 'Open' || a.status === 'In progress');
  const services = (id: string) => [...new Set(d.appointments.filter(a => a.clientId === id && a.status === 'Attended' && a.date <= s.periodEnd).map(a => a.departmentId))];
  const programme = (id: string): [string, string] => {
    const e = d.x.enrolments.find(x => x.clientId === id && x.startDate <= s.periodEnd && x.expiryDate >= s.periodEnd);
    if (e) return [d.serviceById.get(e.serviceId)!.name, 'Running'];
    const p = d.programmes.filter(x => x.clientId === id && x.endDate <= s.periodEnd).sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
    return p ? [p.name, p.status] : ['None recorded', '—'];
  };
  const row = (o: { recordId: string; kind: PatientOpportunityRow['kind']; clientId: string; to: DepartmentId; locationId: string; review: string; followUp: string; referralId?: string; group: string }): PatientOpportunityRow => {
    const a = live.find(x => (o.referralId && x.referralId === o.referralId) || (x.clientId === o.clientId && x.opportunityId?.startsWith(o.group))) ?? null;
    const [name, status] = programme(o.clientId);
    return { id: `${o.kind}:${o.recordId}`, kind: o.kind, recordId: o.recordId, clientId: o.clientId, clientName: d.clientById.get(o.clientId)?.name ?? o.clientId, programme: name, programmeStatus: status, services: services(o.clientId), toDepartmentId: o.to, locationId: o.locationId, review: o.review, followUp: a ? `Assigned · ${a.status}` : o.followUp, assigneeId: a?.assigneeId ?? null, actionId: a?.id ?? null, referralId: o.referralId ?? null };
  };
  return [
    ...referralRows(d, s).filter(r => r.status === 'Open').map(r => {
      const v = d.reviewByReferral.get(r.id);
      return row({ recordId: r.id, kind: 'Referral', clientId: r.clientId, to: r.departmentId, locationId: r.locationId, review: v?.review ?? 'Not recorded', followUp: v?.followUp ?? 'Not recorded', referralId: r.id, group: 'referral' });
    }),
    ...packageRows(d, s).filter(p => p.renewalDue).map(p => row({ recordId: p.id, kind: 'Renewal', clientId: p.clientId, to: p.departmentId, locationId: p.locationId, review: 'Not needed', followUp: `${p.left} session${p.left === 1 ? '' : 's'} left`, group: 'renewal' })),
    ...scoped(d.x.recommendations, s, r => r.date).map(r => row({ recordId: r.id, kind: 'Other service', clientId: r.clientId, to: r.departmentId, locationId: r.locationId, review: r.review, followUp: 'Not contacted yet', group: 'crossservice' })),
  ];
}
