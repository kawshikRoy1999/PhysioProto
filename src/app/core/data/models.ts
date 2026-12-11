/** Typed models for the synthetic PhysioQinesis demo dataset (mock-data.json). */

export type DepartmentId = 'PHY' | 'PER' | 'SNC' | 'REC' | 'BIO' | 'REH';
export type LocationType = 'Owned' | 'Collaboration';
export type AppointmentStatus = 'Attended' | 'Cancelled' | 'No-show';
export type ProgrammeStatus = 'Completed' | 'Discontinued';
export type ActionStatus = 'Open' | 'In progress' | 'Completed';
export type ActionPriority = 'High' | 'Medium' | 'Low';

export interface Meta {
  referenceDate: string;
  defaultPeriod: string;
  currency: string;
  notice: string;
  heroClientId: string;
  heroReferralId: string;
  heroAssigneeId: string;
}

export interface Location { id: string; name: string; type: LocationType; }
export interface Department { id: DepartmentId; name: string; }
export interface Client { id: string; name: string; homeLocationId: string; sourcePatientId: string; }
export interface Staff { id: string; name: string; departmentId: DepartmentId; locationId: string; role: string; source: string; }

/** Common shape of fact rows scoped by department and site. */
export interface Scoped { departmentId: DepartmentId; locationId: string; }

export interface Target extends Scoped { id: string; month: string; amount: number; }
export interface Expense extends Scoped { id: string; month: string; amount: number; source: string; category: string; }
export interface Invoice extends Scoped {
  id: string; date: string; staffId: string; clientId: string;
  netAmount: number; paidByPeriodEnd: number; source: string;
}
export interface Capacity extends Scoped {
  id: string; month: string; staffId: string; staffAvailableMinutes: number;
  roomId: string; roomAvailableMinutes: number;
  equipmentId: string | null; equipmentAvailableMinutes: number;
}
export interface Appointment extends Scoped {
  id: string; date: string; startHour: number; durationMinutes: number;
  clientId: string; staffId: string; roomId: string; equipmentId: string | null;
  status: AppointmentStatus; source: string;
}
export interface Referral extends Scoped {
  id: string; clientId: string; eligibleDate: string;
  originDepartmentId: DepartmentId; originLocationId: string;
  convertedDate: string | null; reason: string | null; source: string;
}
export interface Lead extends Scoped { id: string; date: string; clientId: string; channel: string; converted: boolean; source: string; }
export interface Assessment extends Scoped { id: string; clientId: string; date: string; source: string; metric: string; unit: string; value: number; }
export interface Programme extends Scoped { id: string; clientId: string; endDate: string; status: ProgrammeStatus; name: string; source: string; }

export interface ActionHistoryEntry { date: string; event: string; seq?: number; }
export interface ManagementAction {
  id: string;
  clientId: string | null;
  referralId: string | null;
  departmentId: DepartmentId;
  locationId: string | null;
  assigneeId: string;
  title: string;
  dueDate: string;
  priority: ActionPriority;
  status: ActionStatus;
  notes: string;
  createdDate: string;
  history: ActionHistoryEntry[];
}

export interface Source { id: string; name: string; method: string; status: string; lastSampleSync: string; verified: boolean; }

export interface ExpectedValues {
  revenue: number; target: number; expenses: number; outstanding: number; activeClients: number;
  attendedMinutes: number; availableMinutes: number; appointments: number; attended: number;
  cancelled: number; noShow: number; eligible: number; convertedReferrals: number; openReferrals: number;
  leads: number; convertedLeads: number; completedProgrammes: number; discontinuedProgrammes: number;
}

export interface RawDataset {
  meta: Meta;
  locations: Location[];
  departments: Department[];
  clients: Client[];
  staff: Staff[];
  targets: Target[];
  expenses: Expense[];
  invoices: Invoice[];
  capacity: Capacity[];
  appointments: Appointment[];
  referrals: Referral[];
  leads: Lead[];
  assessments: Assessment[];
  programmes: Programme[];
  actions: ManagementAction[];
  sources: Source[];
  /** Test oracles only — never rendered. */
  expectedDefault: ExpectedValues;
  expectedPerformanceLab: ExpectedValues;
}
