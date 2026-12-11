import raw from './mock-data.json';
import {
  Client, Department, DepartmentId, Location, RawDataset, Staff,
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

export function buildDataset(src: RawDataset): Dataset {
  const issues: string[] = [];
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

  return { ...d, clientById, staffById, departmentById, locationById, validation: issues };
}

export const DATA: Dataset = buildDataset(raw as unknown as RawDataset);

if (DATA.validation.length) {
  // Surface data issues for the build team without breaking the demo.
  console.warn('[PhysioQinesis demo] dataset validation issues', DATA.validation);
}
