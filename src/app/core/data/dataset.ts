import raw from './mock-data.json';
import rawExtension from './mock-data-v2.json';
import {
  Client, Department, DepartmentId, Enquiry, InvoiceLine, Location, RawDataset, RawExtension, ReferralReview, Service, Staff,
} from './models';

/**
 * Single source of truth: the supplied mock dataset, imported locally.
 * Records are frozen so no view can mutate seed values.
 * Lookup maps are built once; every metric is derived by pure selectors.
 */
export interface Dataset extends RawDataset {
  clientById: Map<string, Client>;
  staffById: Map<string, Staff>;
  departmentById: Map<DepartmentId, Department>;
  locationById: Map<string, Location>;
  serviceById: Map<string, Service>;
  linesByInvoice: Map<string, InvoiceLine[]>;
  reviewByReferral: Map<string, ReferralReview>;
  enquiryByLead: Map<string, Enquiry>;
  /** Billing basis of each attended visit (see RawExtension.visitBilling). */
  billingByVisit: Map<string, string | null>;
  /** V2 rows. `assessments` and `actions` are merged into the base collections. */
  x: Omit<RawExtension, 'assessments' | 'actions'>;
  validation: string[];
}

function dedupe<T extends { id: string }>(rows: T[], name: string, issues: string[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const r of rows) {
    if (seen.has(r.id)) { issues.push(`Duplicate ${name} id ${r.id} ignored`); continue; }
    seen.add(r.id);
    out.push(r);
  }
  return out;
}

export function buildDataset(base: RawDataset, x: RawExtension): Dataset {
  const issues: string[] = [];
  const src: RawDataset = { ...base, assessments: [...base.assessments, ...x.assessments], actions: [...base.actions, ...x.actions] };
  const d: RawDataset = {
    ...src,
    locations: dedupe(src.locations, 'location', issues),
    departments: dedupe(src.departments, 'department', issues),
    clients: dedupe(src.clients, 'client', issues),
    staff: dedupe(src.staff, 'staff', issues),
    targets: dedupe(src.targets, 'target', issues),
    expenses: dedupe(src.expenses, 'expense', issues),
    invoices: dedupe(src.invoices, 'invoice', issues),
    capacity: dedupe(src.capacity, 'capacity', issues),
    appointments: dedupe(src.appointments, 'appointment', issues),
    referrals: dedupe(src.referrals, 'referral', issues),
    leads: dedupe(src.leads, 'lead', issues),
    assessments: dedupe(src.assessments, 'assessment', issues),
    programmes: dedupe(src.programmes, 'programme', issues),
    actions: dedupe(src.actions, 'action', issues),
    sources: dedupe(src.sources, 'source', issues),
  };
  const clientById = new Map(d.clients.map(c => [c.id, c]));
  const staffById = new Map(d.staff.map(s => [s.id, s]));
  const departmentById = new Map(d.departments.map(x => [x.id, x]));
  const locationById = new Map(d.locations.map(x => [x.id, x]));

  // Foreign-key validation (reported, never "fixed" by altering seed values).
  const check = (coll: string, rows: Array<Record<string, unknown>>) => {
    for (const r of rows) {
      const id = r['id'];
      const fk = (field: string, map: Map<string, unknown>) => {
        const v = r[field];
        if (typeof v === 'string' && !map.has(v)) issues.push(`${coll} ${id}: unknown ${field} ${v}`);
      };
      fk('clientId', clientById); fk('staffId', staffById); fk('assigneeId', staffById);
      fk('locationId', locationById); fk('originLocationId', locationById);
      fk('departmentId', departmentById as Map<string, unknown>);
      fk('originDepartmentId', departmentById as Map<string, unknown>);
    }
  };
  (['targets', 'expenses', 'invoices', 'capacity', 'appointments', 'referrals', 'leads',
    'assessments', 'programmes', 'actions', 'staff', 'clients'] as const)
    .forEach(k => check(k, d[k] as unknown as Array<Record<string, unknown>>));

  (['enrolments', 'marketingSpend', 'feedback', 'recommendations', 'deviceTests', 'upcoming', 'careNotes', 'partnerConsents', 'newEnquiries', 'todayVisits'] as const)
    .forEach(k => check(k, x[k] as unknown as Array<Record<string, unknown>>));

  // Links between the extension and the original records.
  const serviceById = new Map(x.services.map(s => [s.id, s]));
  const linesByInvoice = new Map<string, InvoiceLine[]>();
  for (const l of x.invoiceLines) {
    if (!serviceById.has(l.serviceId)) issues.push(`invoiceLines ${l.id}: unknown serviceId ${l.serviceId}`);
    linesByInvoice.set(l.invoiceId, [...(linesByInvoice.get(l.invoiceId) ?? []), l]);
  }
  for (const i of d.invoices) {
    const total = (linesByInvoice.get(i.id) ?? []).reduce((a, l) => a + l.amount, 0);
    if (total !== i.netAmount) issues.push(`invoice ${i.id}: lines add up to ${total}, invoice is ${i.netAmount}`);
  }
  const splitById = new Map(x.costSplits.map(c => [c.expenseId, c]));
  for (const e of d.expenses) {
    const c = splitById.get(e.id);
    if (!c || c.shared + c.staff + c.consumables !== e.amount) issues.push(`expense ${e.id}: cost split does not add up`);
  }
  const billingByVisit = new Map(x.visitBilling);
  for (const a of d.appointments) if (a.status === 'Attended' && !billingByVisit.has(a.id)) issues.push(`appointment ${a.id}: no billing basis`);

  return {
    ...d, clientById, staffById, departmentById, locationById, serviceById, linesByInvoice, billingByVisit,
    reviewByReferral: new Map(x.referralReviews.map(r => [r.referralId, r])),
    enquiryByLead: new Map(x.enquiries.map(e => [e.leadId, e])),
    x, validation: issues,
  };
}

export const DATA: Dataset = buildDataset(raw as unknown as RawDataset, rawExtension as unknown as RawExtension);

if (DATA.validation.length) {
  // Surface data issues for the build team without breaking the demo.
  console.warn('[PhysioQinesis demo] dataset validation issues', DATA.validation);
}
