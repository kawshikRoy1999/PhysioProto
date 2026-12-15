/**
 * Descriptive metadata for the simulated source cards (S08).
 * Conceptual ownership only — NOT confirmed interfaces. Status/freshness come from `sources` in the dataset.
 */
export type Option = 'connect' | 'file' | 'extend' | 'replace';

/** The four ways to treat a system. Which one fits is decided in discovery, not here. */
export const OPTIONS: { id: Option; label: string; when: string }[] = [
  { id: 'connect', label: 'Keep and connect', when: 'The team is happy with it and the vendor offers a supported connection.' },
  { id: 'file', label: 'Keep and import files', when: 'It works well, but data can only leave it as a regular export.' },
  { id: 'extend', label: 'Keep and add to it', when: 'It covers the core job; the missing part is built in the central platform.' },
  { id: 'replace', label: 'Evaluate a replacement', when: 'It blocks important work, and a trial shows that something else does it better.' },
];

export interface SourceMeta {
  purpose: string;
  /** Options worth checking for this system. Several can be open: nothing is decided. */
  options: Option[];
  direction: string;
  feasibility: string;
  decide: string;
  categories: string[];
  ownership: string;
  questions: string[];
  demoCollections: string[];
}

export const SOURCE_META: Record<string, SourceMeta> = {
  'GritUp': {
    purpose: 'Patient management: visits, appointments and programme records.',
    options: ['connect', 'file', 'extend', 'replace'],
    direction: 'Read only, from GritUp into the central platform',
    feasibility: 'Not confirmed. Depends on the export or connection in the current subscription.',
    decide: 'No decision has been made about GritUp. Compare the four options after a test export and a talk with the people who use it every day.',
    categories: ['Appointments (date, time, staff, room, status)', 'Programme records (end date, status)', 'Source patient reference'],
    ownership: 'GritUp stays the main record for scheduling and clinical work. The central platform reads a copy.',
    questions: ['Is an API or scheduled export available on the current subscription?', 'Which fields identify a patient uniquely across units?', 'Can exports run per unit and per collaboration site?', 'Does it suit Performance Lab and strength sessions?'],
    demoCollections: ['appointments', 'programmes', 'patient references'],
  },
  'Tally': {
    purpose: 'Accounting: invoices, payments and expenses.',
    options: ['connect', 'file'],
    direction: 'Read only, from Tally into the central platform',
    feasibility: 'Likely. Tally can export data; how to reach it depends on where it is installed.',
    decide: 'Tally stays the financial record. The open point is a live connection or a daily file.',
    categories: ['Invoices (net amount, department, site, staff)', 'Payments received by period end', 'Allocated operating expenses'],
    ownership: 'Tally stays the financial record. The central platform never writes invoices or payments.',
    questions: ['Is Tally on a desktop, a server or in the cloud?', 'How are department, site and practitioner marked on vouchers?', 'How often are accounts reconciled and closed?', 'Which rule splits shared costs between departments?'],
    demoCollections: ['invoices', 'expenses'],
  },
  'HRMS': {
    purpose: 'Staff identity and available hours.',
    options: ['connect', 'file', 'extend'],
    direction: 'Read only, from the HRMS into the central platform',
    feasibility: 'Not confirmed. The product and its export options still have to be named.',
    decide: 'Keep the current HRMS. If it holds no hour-by-hour roster, add the roster in the central platform.',
    categories: ['Staff identity, role, department, home site', 'Planned available hours'],
    ownership: 'The HRMS owns people records. Only planned hours are used here: no payroll and no timesheets.',
    questions: ['Which HRMS is in use, and what can it export?', 'Is planned capacity recorded, or only attendance?', 'How are staff who work at several sites recorded?'],
    demoCollections: ['staff', 'capacity'],
  },
  'VALD': {
    purpose: 'Strength and force test results.',
    options: ['connect', 'file'],
    direction: 'Read only, from VALD into the central platform',
    feasibility: 'To check with the vendor: access rights and data-sharing terms.',
    decide: 'Keep the device and its software. Choose a connection or a file after the vendor replies.',
    categories: ['Test records by patient, date, metric, unit and value'],
    ownership: 'VALD owns the raw test data. The platform shows a summary with source and date.',
    questions: ['What does the vendor allow, and on which terms?', 'Which fields are exported and how is each metric defined?', 'Which sites have devices?'],
    demoCollections: ['test results from VALD'],
  },
  'VO2 Master': {
    purpose: 'Aerobic capacity test results.',
    options: ['connect', 'file'],
    direction: 'Read only, from VO2 Master into the central platform',
    feasibility: 'To check with the vendor. A file export is the fallback.',
    decide: 'Keep the device. Choose a connection or a file after a sample export.',
    categories: ['Test records by patient, date, metric, unit and value'],
    ownership: 'The device software owns the raw data. The platform imports summary records.',
    questions: ['Is there a connection, or only a file export?', 'How long does a sync take? The sample is shown as delayed.', 'Which sites own devices?'],
    demoCollections: ['test results from VO2 Master'],
  },
  'OVR': {
    purpose: 'Speed and power results from strength training.',
    options: ['file', 'connect'],
    direction: 'Read only, from OVR files into the central platform',
    feasibility: 'Likely as a file. Patient IDs must be present in every row.',
    decide: 'Start with files. Ask for a connection only if files become a burden.',
    categories: ['Test records by patient, date, metric, unit and value'],
    ownership: 'The OVR app owns the raw data. The platform imports its files.',
    questions: ['Is the export format stable?', 'Does each row carry a patient ID?', 'How often can the team export?'],
    demoCollections: ['test results from OVR'],
  },
  'Sheets / Excel': {
    purpose: 'Targets and small trackers kept in spreadsheets.',
    options: ['file', 'extend', 'replace'],
    direction: 'Read only, from a fixed template into the central platform',
    feasibility: 'Simple, as long as the template and its owner are fixed.',
    decide: 'Keep sheets that one person owns. Move shared trackers into the platform when two versions start to differ.',
    categories: ['Monthly revenue targets by department and site', 'Enquiry and follow-up trackers'],
    ownership: 'The named owner of each sheet. This demo uses sample targets and opens no real file.',
    questions: ['Which sheets are the official ones today?', 'Who updates targets, and how often?', 'Which trackers should move into the platform?'],
    demoCollections: ['targets'],
  },
};
