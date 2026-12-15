/**
 * Descriptive metadata for the simulated source cards (S08).
 * Conceptual ownership only — NOT confirmed interfaces. Status/freshness come from `sources` in the dataset.
 */
export interface SourceMeta {
  purpose: string;
  approach: 'Retain & integrate' | 'Integrate' | 'Migrate / replace candidate';
  categories: string[];
  ownership: string;
  questions: string[];
  demoCollections: string[];
}

export const SOURCE_META: Record<string, SourceMeta> = {
  'GritUp': {
    purpose: 'Patient management — clinical visits, appointments and programme records.',
    approach: 'Retain & integrate',
    categories: ['Appointments (date, time, staff, room, status)', 'Programme records (end date, status)', 'Source patient reference'],
    ownership: 'GritUp remains system of record for scheduling and clinical workflow; central platform reads a consolidated copy.',
    questions: ['Is an API or scheduled export available on the current subscription?', 'Which fields identify a patient uniquely across units?', 'Can exports run per unit and per collaboration site?', 'Is workflow suitable for Performance Lab / S&C sessions?'],
    demoCollections: ['appointments', 'programmes', 'patients.sourcePatientId'],
  },
  'Tally': {
    purpose: 'Accounting — invoice, payment and expense snapshot.',
    approach: 'Retain & integrate',
    categories: ['Invoices (net amount, department, site, staff)', 'Payments received by period end', 'Allocated operating expenses'],
    ownership: 'Tally remains the financial system of record; no invoices or payments are written from the central platform.',
    questions: ['Tally deployment (desktop / server / cloud) and XML/HTTP access?', 'How are department, site and practitioner tagged on vouchers?', 'Reconciliation frequency and month-end close process?', 'Cost allocation rules across verticals?'],
    demoCollections: ['invoices', 'expenses'],
  },
  'HRMS': {
    purpose: 'Staff identity and capacity inputs.',
    approach: 'Integrate',
    categories: ['Staff identity, role, department, home site', 'Planned available hours (capacity)'],
    ownership: 'HRMS owns people records; utilisation uses capacity as a planning input only (no payroll, KRA or timesheets).',
    questions: ['Which HRMS vendor is in use, and what export/API options exist?', 'Is planned capacity tracked, or only attendance?', 'How are shared staff across sites represented?'],
    demoCollections: ['staff', 'capacity'],
  },
  'VALD': {
    purpose: 'Strength / force testing results.',
    approach: 'Integrate',
    categories: ['Test records by patient, date, metric, unit and value'],
    ownership: 'VALD remains source of truth for raw test data; platform shows summary records with source and date.',
    questions: ['Vendor API permissions and data-sharing terms?', 'Export fields and metric definitions?', 'Device coverage across sites?'],
    demoCollections: ['assessments (source = VALD)'],
  },
  'VO2 Master': {
    purpose: 'Aerobic capacity testing results.',
    approach: 'Integrate',
    categories: ['Test records by patient, date, metric, unit and value'],
    ownership: 'Device platform owns raw data; platform ingests summary records.',
    questions: ['API vs file export availability?', 'Expected sync latency (sample shown as delayed)?', 'Which sites own devices?'],
    demoCollections: ['assessments (source = VO2 Master)'],
  },
  'OVR': {
    purpose: 'Movement / velocity-based training results.',
    approach: 'Integrate',
    categories: ['Test records by patient, date, metric, unit and value'],
    ownership: 'OVR app owns raw data; platform ingests file exports.',
    questions: ['Export format and field stability?', 'Patient identifier available in exports?', 'Frequency of manual exports?'],
    demoCollections: ['assessments (source = OVR)'],
  },
  'Sheets / Excel': {
    purpose: 'Migration and reporting input candidate — e.g. central targets.',
    approach: 'Migrate / replace candidate',
    categories: ['Monthly revenue targets by department and site', 'Ad-hoc trackers to migrate'],
    ownership: 'Fixture uses central sample targets; no live file access. Candidate to migrate into the central platform.',
    questions: ['Which sheets are authoritative today?', 'Who maintains targets and how often do they change?', 'Which trackers should move into the platform?'],
    demoCollections: ['targets'],
  },
};
