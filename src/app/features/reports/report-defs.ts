/** Report catalogue for the S07 shared report shell. */
export type ReportType = 'revenue' | 'mix' | 'profitability' | 'outstanding' | 'referrals' | 'staff' | 'appointments' | 'assessments';
export type ReportCategory = 'Financial' | 'Patient' | 'People' | 'Operations' | 'Clinical & performance';

export interface ReportDef {
  type: ReportType; category: ReportCategory;
  /** Page title. */ label: string;
  /** Short name in the sidebar submenu. */ menuLabel: string;
  /** One plain-language sentence: what question the report answers. */ description: string;
  icon: string;
}

export const REPORTS: ReportDef[] = [
  { type: 'revenue', category: 'Financial', label: 'Revenue', menuLabel: 'Revenue', icon: 'wallet',
    description: 'How much each department or location billed, compared with its target.' },
  { type: 'mix', category: 'Financial', label: 'Revenue detail', menuLabel: 'Revenue detail', icon: 'activity',
    description: 'What the billed revenue is made of: services, employees, types of test and equipment.' },
  { type: 'profitability', category: 'Financial', label: 'Profit & costs', menuLabel: 'Profit & costs', icon: 'trending',
    description: 'Revenue minus direct and shared costs for each department or location (illustrative figures).' },
  { type: 'outstanding', category: 'Financial', label: 'Unpaid invoices', menuLabel: 'Unpaid invoices', icon: 'clock',
    description: 'Invoices from this period when payment is due, and how much is still to be paid.' },
  { type: 'referrals', category: 'Patient', label: 'Referrals', menuLabel: 'Referrals', icon: 'route',
    description: 'Patients referred between departments, and whether they started the new service.' },
  { type: 'staff', category: 'People', label: 'Staff workload', menuLabel: 'Staff workload', icon: 'users',
    description: 'Hours available vs hours used for each team member, and the revenue linked to them.' },
  { type: 'appointments', category: 'Operations', label: 'Appointments', menuLabel: 'Appointments', icon: 'calendar',
    description: 'Every appointment in the period: attended, cancelled or missed.' },
  { type: 'assessments', category: 'Clinical & performance', label: 'Assessments', menuLabel: 'Assessments', icon: 'activity',
    description: 'Individual test results by source and metric. Results are only compared within the same metric.' },
];

export const CATEGORIES: ReportCategory[] = ['Financial', 'Patient', 'People', 'Operations', 'Clinical & performance'];

export const isReportType = (t: string | null | undefined): t is ReportType => REPORTS.some(r => r.type === t);
