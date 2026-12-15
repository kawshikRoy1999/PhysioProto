import { Dataset } from '../data/dataset';
import { Invoice } from '../data/models';
import { scopedExpenses, scopedInvoices } from './analytics';
import { DEVICE_LABEL } from './performance-lab';
import { paymentTerm } from './opportunities';
import { daysBetween } from '../utils/format';
import { ratio, Scope } from './scope';

/* ------------------------------------------------------------------ */
/* Revenue by service, employee, test type and equipment                */
/* ------------------------------------------------------------------ */

export type RevenueDimension = 'service' | 'staff' | 'test' | 'equipment';
export interface RevenueMixRow {
  key: string; label: string; sub: string; departmentId: string;
  revenue: number; share: number | null; patients: number; perPatient: number | null; invoices: number;
  /** Payments are recorded per invoice, not per service line, so these exist for employees only. */
  collected: number | null; outstanding: number | null;
}

/** Invoice lines add up to the invoice, so "service" always totals the billed revenue of the same scope. */
export function revenueMix(d: Dataset, s: Scope, dim: RevenueDimension): RevenueMixRow[] {
  const map = new Map<string, { label: string; sub: string; departmentId: string; revenue: number; patients: Set<string>; invoices: Set<string>; collected: number }>();
  const add = (key: string, label: string, sub: string, i: Invoice, amount: number, paid: number) => {
    const r = map.get(key) ?? { label, sub, departmentId: i.departmentId, revenue: 0, patients: new Set<string>(), invoices: new Set<string>(), collected: 0 };
    r.revenue += amount; r.patients.add(i.clientId); r.invoices.add(i.id); r.collected += paid;
    map.set(key, r);
  };
  for (const i of scopedInvoices(d, s)) {
    const dep = d.departmentById.get(i.departmentId)!.name, loc = d.locationById.get(i.locationId)?.name ?? i.locationId;
    if (dim === 'staff') { add(i.staffId, d.staffById.get(i.staffId)?.name ?? i.staffId, `${dep} · ${loc}`, i, i.netAmount, i.paidByPeriodEnd); continue; }
    for (const l of d.linesByInvoice.get(i.id) ?? []) {
      const sv = d.serviceById.get(l.serviceId)!;
      if (dim === 'service') add(sv.id, sv.name, `${dep} · ${sv.kind}`, i, l.amount, 0);
      else if (dim === 'test' && sv.deviceSource) add(sv.deviceSource, DEVICE_LABEL[sv.deviceSource] ?? sv.deviceSource, sv.name, i, l.amount, 0);
      else if (dim === 'equipment' && l.equipmentId) add(l.equipmentId, `${dep} equipment`, loc, i, l.amount, 0);
    }
  }
  const total = [...map.values()].reduce((a, r) => a + r.revenue, 0);
  return [...map.entries()].map(([key, r]) => ({
    key, label: r.label, sub: r.sub, departmentId: r.departmentId, revenue: r.revenue, share: ratio(r.revenue, total), patients: r.patients.size, perPatient: ratio(r.revenue, r.patients.size), invoices: r.invoices.size,
    collected: dim === 'staff' ? r.collected : null, outstanding: dim === 'staff' ? r.revenue - r.collected : null,
  })).sort((a, b) => b.revenue - a.revenue);
}

/** Invoices behind one row, with the part of each invoice that belongs to it. */
export function revenueMixInvoices(d: Dataset, s: Scope, dim: RevenueDimension, key: string): (Invoice & { part: number })[] {
  return scopedInvoices(d, s).map(i => ({
    ...i,
    part: dim === 'staff' ? (i.staffId === key ? i.netAmount : 0)
      : (d.linesByInvoice.get(i.id) ?? []).filter(l => (dim === 'service' ? l.serviceId === key : dim === 'test' ? d.serviceById.get(l.serviceId)?.deviceSource === key : l.equipmentId === key)).reduce((a, l) => a + l.amount, 0),
  })).filter(i => i.part > 0);
}

/** Average billed per distinct patient with an invoice in scope. */
export function revenuePerPatient(d: Dataset, s: Scope) {
  const inv = scopedInvoices(d, s), patients = new Set(inv.map(i => i.clientId)).size;
  return { patients, value: ratio(inv.reduce((a, i) => a + i.netAmount, 0), patients) };
}

/* ------------------------------------------------------------------ */
/* Costs                                                                */
/* ------------------------------------------------------------------ */

export interface CostBreakdown { staff: number; consumables: number; direct: number; shared: number; total: number; }
const splits = new WeakMap<Dataset, Map<string, Dataset['x']['costSplits'][number]>>();

/** Direct = staff + consumables of the unit. Shared = rent, reception and software, split by room hours. Direct + shared = allocated costs. */
export function costBreakdown(d: Dataset, s: Scope): CostBreakdown {
  let m = splits.get(d);
  if (!m) { m = new Map(d.x.costSplits.map(c => [c.expenseId, c])); splits.set(d, m); }
  const out = { staff: 0, consumables: 0, direct: 0, shared: 0, total: 0 };
  for (const e of scopedExpenses(d, s)) {
    const c = m.get(e.id)!;
    out.staff += c.staff; out.consumables += c.consumables; out.shared += c.shared; out.direct += c.staff + c.consumables; out.total += e.amount;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Collection status                                                    */
/* ------------------------------------------------------------------ */

export type CollectionState = 'Paid' | 'Past due' | 'Not due yet';
export interface CollectionRow extends Invoice { balance: number; dueDate: string; daysLate: number; state: CollectionState; }

export function collectionRows(d: Dataset, s: Scope): CollectionRow[] {
  return scopedInvoices(d, s).map((i): CollectionRow => {
    const term = paymentTerm(d, i.locationId), balance = i.netAmount - i.paidByPeriodEnd, daysLate = daysBetween(i.date, s.periodEnd) - term;
    return { ...i, balance, daysLate, dueDate: new Date(Date.parse(i.date + 'T00:00:00Z') + term * 864e5).toISOString().slice(0, 10), state: balance <= 0 ? 'Paid' : daysLate > 0 ? 'Past due' : 'Not due yet' };
  });
}
