/**
 * Descriptive metadata for the simulated source cards (S08).
 * Conceptual ownership only — NOT confirmed interfaces. Status/freshness come from `sources` in the dataset.
 */
export interface SourceMeta {
  purpose: string;
  direction: string;
  feasibility: string;
  /** Why it matters today, what it cannot show alone, and what has to be answered before choosing how to treat it. */
  works: string;
  missing: string;
  first: string;
  categories: string[];
  ownership: string;
  questions: string[];
  demoCollections: string[];
}

export const SOURCE_META: Record<string, SourceMeta> = {
  'GritUp': {
    purpose: 'Patient management: visits, appointments and programme records.',
    direction: 'Read only, from GritUp into the central platform',
    feasibility: 'Not confirmed. Depends on the export or connection in the current subscription.',
    works: 'Visits, appointments and programmes are already recorded here.',
    missing: 'How a patient moves between departments, and the money side of a visit.',
    first: 'Run a test export, then ask the people who use it every day what slows them down.',
    categories: ['Appointments (date, time, staff, room, status)', 'Programme records (end date, status)', 'Source patient reference'],
    ownership: 'GritUp stays the main record for scheduling and clinical work. The central platform reads a copy.',
    questions: ['Is an API or scheduled export available on the current subscription?', 'Which fields identify a patient uniquely across units?', 'Can exports run per unit and per collaboration site?', 'Does it suit Performance Lab and strength sessions?'],
    demoCollections: ['appointments', 'programmes', 'patient references'],
  },
  'Tally': {
    purpose: 'Accounting: invoices, payments and expenses.',
    direction: 'Read only, from Tally into the central platform',
    feasibility: 'Likely. Tally can export data; how to reach it depends on where it is installed.',
    works: 'Invoices, payments and expenses. It is the financial record.',
    missing: 'Which visit, programme or device test an invoice belongs to.',
    first: 'Find out where Tally is installed, then compare a live link with a daily file.',
    categories: ['Invoices (net amount, department, site, staff)', 'Payments received by period end', 'Allocated operating expenses'],
    ownership: 'Tally stays the financial record. The central platform never writes invoices or payments.',
    questions: ['Is Tally on a desktop, a server or in the cloud?', 'How are department, site and practitioner marked on vouchers?', 'How often are accounts reconciled and closed?', 'Which rule splits shared costs between departments?'],
    demoCollections: ['invoices', 'expenses'],
  },
  'HRMS': {
    purpose: 'Staff identity and available hours.',
    direction: 'Read only, from the HRMS into the central platform',
    feasibility: 'Not confirmed. The product and its export options still have to be named.',
    works: 'Who works here, in which role, and their monthly hours.',
    missing: 'An hour-by-hour roster, so free time can be seen by day.',
    first: 'Confirm the product name and whether it can hold a roster.',
    categories: ['Staff identity, role, department, home site', 'Planned available hours'],
    ownership: 'The HRMS owns people records. Only planned hours are used here: no payroll and no timesheets.',
    questions: ['Which HRMS is in use, and what can it export?', 'Is planned capacity recorded, or only attendance?', 'How are staff who work at several sites recorded?'],
    demoCollections: ['staff', 'capacity'],
  },
  'VALD': {
    purpose: 'Strength and force test results.',
    direction: 'Read only, from VALD into the central platform',
    feasibility: 'To check with the vendor: access rights and data-sharing terms.',
    works: 'Strength and force tests, with the device’s own reports.',
    missing: 'Results beside the patient’s programme and other devices.',
    first: 'Ask the vendor about access rights and data-sharing terms.',
    categories: ['Test records by patient, date, metric, unit and value'],
    ownership: 'VALD owns the raw test data. The platform shows a summary with source and date.',
    questions: ['What does the vendor allow, and on which terms?', 'Which fields are exported and how is each metric defined?', 'Which sites have devices?'],
    demoCollections: ['test results from VALD'],
  },
  'VO2 Master': {
    purpose: 'Aerobic capacity test results.',
    direction: 'Read only, from VO2 Master into the central platform',
    feasibility: 'To check with the vendor. A file export is the fallback.',
    works: 'Aerobic tests, in the device’s own app.',
    missing: 'A regular way for results to reach the patient profile. The sample is late.',
    first: 'Request one sample export and check its fields.',
    categories: ['Test records by patient, date, metric, unit and value'],
    ownership: 'The device software owns the raw data. The platform imports summary records.',
    questions: ['Is there a connection, or only a file export?', 'How long does a sync take? The sample is shown as delayed.', 'Which sites own devices?'],
    demoCollections: ['test results from VO2 Master'],
  },
  'OVR': {
    purpose: 'Speed and power results from strength training.',
    direction: 'Read only, from OVR files into the central platform',
    feasibility: 'Likely as a file. Patient IDs must be present in every row.',
    works: 'Bar speed and power during strength training.',
    missing: 'A patient ID in every row, so results find the right person.',
    first: 'Try one exported file before asking for a live link.',
    categories: ['Test records by patient, date, metric, unit and value'],
    ownership: 'The OVR app owns the raw data. The platform imports its files.',
    questions: ['Is the export format stable?', 'Does each row carry a patient ID?', 'How often can the team export?'],
    demoCollections: ['test results from OVR'],
  },
  'Sheets / Excel': {
    purpose: 'Targets and small trackers kept in spreadsheets.',
    direction: 'Read only, from a fixed template into the central platform',
    feasibility: 'Simple, as long as the template and its owner are fixed.',
    works: 'Targets and small trackers that people can change quickly.',
    missing: 'One agreed version when several people edit a copy.',
    first: 'List the sheets in use and name one owner for each.',
    categories: ['Monthly revenue targets by department and site', 'Enquiry and follow-up trackers'],
    ownership: 'The named owner of each sheet. This demo uses sample targets and opens no real file.',
    questions: ['Which sheets are the official ones today?', 'Who updates targets, and how often?', 'Which trackers should move into the platform?'],
    demoCollections: ['targets'],
  },
};
