import { Dataset } from '../data/dataset';
import { finance, referralSummary, scopedAppointments, scopedCapacity, scopedInvoices, staffUtilisation, staffUtilTotals } from './analytics';
import { opportunityRecords, summariseOpportunities } from './opportunities';
import { hoursByDay } from './people';
import { costBreakdown, revenueMix } from './revenue';
import { Scope } from './scope';

/** Two independent ways to reach the same number. A difference means the screens could disagree. */
export interface ReconciliationRow { id: string; check: string; left: string; leftValue: number; right: string; rightValue: number; unit: 'inr' | 'number' | 'hours'; diff: number; ok: boolean; }

export function reconciliation(d: Dataset, s: Scope): ReconciliationRow[] {
  const f = finance(d, s), u = staffUtilTotals(d, s), sums = summariseOpportunities(opportunityRecords(d, s)), cost = costBreakdown(d, s);
  const get = (t: string) => sums.find(x => x.type === t)!;
  const attended = scopedAppointments(d, s).filter(a => a.status === 'Attended');
  const cells = hoursByDay(d, s, 'staff');
  const row = (id: string, check: string, left: string, leftValue: number, right: string, rightValue: number, unit: ReconciliationRow['unit']): ReconciliationRow => ({ id, check, left, leftValue, right, rightValue, unit, diff: leftValue - rightValue, ok: Math.abs(leftValue - rightValue) < 0.5 });
  return [
    row('lines', 'Billed revenue', 'Dashboard', f.revenue, 'Invoice lines by service', revenueMix(d, s, 'service').reduce((a, r) => a + r.revenue, 0), 'inr'),
    row('staff', 'Revenue by employee', 'Billed revenue', f.revenue, 'Employee totals', staffUtilisation(d, s).reduce((a, r) => a + r.revenue, 0), 'inr'),
    row('balance', 'Outstanding', 'Billed minus collected', f.revenue - f.collected, 'Past due plus not due yet', (get('overdue').value ?? 0) + (get('notdue').value ?? 0), 'inr'),
    row('cost', 'Allocated costs', 'Profit report', f.expenses, 'Direct plus shared costs', cost.direct + cost.shared, 'inr'),
    row('hours', 'Available staff hours', 'Monthly capacity', scopedCapacity(d, s).reduce((a, c) => a + c.staffAvailableMinutes, 0) / 60, 'Hour-by-hour roster', cells.reduce((a, c) => a + c.available, 0), 'hours'),
    row('used', 'Attended hours', 'Utilisation', u.attendedMinutes / 60, 'Busy and free hours', cells.reduce((a, c) => a + c.used, 0), 'hours'),
    row('referrals', 'Open referrals', 'Patient Journey', referralSummary(d, s).open, 'Opportunity list', get('referral').count, 'number'),
    row('billing', 'Completed visits', 'Appointments', attended.length, 'With a billing basis, plus visits without an invoice', attended.filter(a => !!d.billingByVisit.get(a.id)).length + get('unbilled').count, 'number'),
  ];
}

export const invoicesChecked = (d: Dataset, s: Scope) => scopedInvoices(d, s).length;
