/** Typed models for the synthetic PhysioQinesis demo dataset (mock-data.json). */

export type DepartmentId = 'PHY' | 'PER' | 'SNC' | 'REC' | 'BIO' | 'REH';
export type LocationType = 'Owned' | 'Collaboration';
export type AppointmentStatus = 'Attended' | 'Cancelled' | 'No-show';
export type ProgrammeStatus = 'Completed' | 'Discontinued';
export type ActionStatus = 'Open' | 'In progress' | 'Completed' | 'Cancelled';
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
  /** Employee the action is about (not the person responsible). */
  staffId?: string | null;
  /** Opportunity this action was created from, e.g. "referral:PER". */
  opportunityId?: string | null;
  /** What was done, or why it was cancelled. */
  completionNotes?: string;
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

/* ------------------------------------------------------------------ */
/* V2 extension (mock-data-v2.json, built by scripts/extend-data.mjs)   */
/* ------------------------------------------------------------------ */

export type ServiceKind = 'Session' | 'Assessment' | 'Programme';
export interface Service { id: string; departmentId: DepartmentId; name: string; kind: ServiceKind; listPrice: number; deviceSource: string | null; }
export interface InvoiceLine { id: string; invoiceId: string; serviceId: string; amount: number; equipmentId: string | null; }
export interface CostSplit { expenseId: string; shared: number; staff: number; consumables: number; }
/** A package of sessions a patient has bought. Sessions used are counted from visits, never stored. */
export interface Enrolment extends Scoped { id: string; clientId: string; serviceId: string; startDate: string; sessionsTotal: number; expiryDate: string; source: string; }
export interface RosterRow { capacityId: string; staffId: string; month: string; staffHours: string; roomHours: string; }
export interface MarketingSpend extends Scoped { id: string; month: string; channel: string; amount: number; }
export interface TeamMember { id: string; name: string; role: 'Reception' | 'Manager'; locationIds: string[]; departmentId: DepartmentId | null; staffId: string | null; }
export interface Enquiry { leadId: string; handledBy: string; responseMinutes: number; followUpDue: boolean; followUpDone: boolean; recordComplete: boolean; }
export interface Feedback extends Scoped { id: string; clientId: string; staffId: string; date: string; score: number; theme: string; }
export type ReviewStatus = 'Practitioner approved' | 'Awaiting practitioner review';
export interface ReferralReview { referralId: string; review: ReviewStatus; reviewerId: string | null; reviewDate: string | null; followUp: string; lastContactDate: string | null; }
export interface Recommendation extends Scoped { id: string; clientId: string; originDepartmentId: DepartmentId; originLocationId: string; date: string; review: ReviewStatus; reviewerId: string | null; }
export interface DeviceMetric { source: string; metric: string; unit: string; typicalVariation: number; }
export interface DeviceTest extends Scoped { id: string; clientId: string; assessmentId: string | null; date: string; source: string; metric: string; unit: string; value: number; }
export interface UpcomingVisit extends Scoped { id: string; clientId: string; date: string; startHour: number; staffId: string; purpose: string; }
/** Where a lead that has not converted stands. Converted leads are "Package sold" by definition. */
export interface LeadFollowUp { leadId: string; stage: 'contacted' | 'assessment' | 'lost'; nextDate: string | null; reason: string | null; visitId: string | null; }
/** An enquiry of the demo morning, not in the reports yet. */
export interface NewEnquiry extends Scoped { id: string; date: string; time: string; name: string; phone: string; source: string; note: string; }
export interface PartnerConsent { clientId: string; partnerLocationId: string; consent: boolean; date: string; }
export interface CareNote { clientId: string; staffId: string; date: string; text: string; }
export interface RoleTarget { role: 'Physiotherapist' | 'Performance coach' | 'Reception' | 'Manager'; key: string; label: string; target: number; unit: 'pct' | 'score' | 'count' | 'minutes'; better: 'higher' | 'lower'; }
export interface DataIssue { id: string; source: string; type: string; detail: string; recordIds: string[]; status: 'Open' | 'In review' | 'Resolved'; owner: string; }
export interface DemoRules {
  paymentTermsDays: Record<LocationType, number>; reassessmentIntervalDays: number;
  renewalSessionsLeft: number; renewalExpiryDays: number; renewalSessions: number; recoveredWithinDays: number; sharedCostBasis: string;
  planning: { conversion: number; programmeValue: number; slots: number; deliveryCost: number; sessionsPerProgramme: number; weeks: number };
}

export interface RawExtension {
  meta: { version: number; builtFrom: string; notice: string };
  rules: DemoRules;
  services: Service[]; invoiceLines: InvoiceLine[]; costSplits: CostSplit[]; enrolments: Enrolment[];
  /** [appointmentId, basis]: enrolment / invoice / programme ID, "FREE", or null when no invoice or package was found. */
  visitBilling: [string, string | null][];
  roster: RosterRow[]; marketingSpend: MarketingSpend[]; teamMembers: TeamMember[]; enquiries: Enquiry[]; feedback: Feedback[];
  discontinuations: { programmeId: string; reason: string | null }[];
  referralReviews: ReferralReview[]; recommendations: Recommendation[]; assessments: Assessment[];
  deviceMetrics: DeviceMetric[]; deviceTests: DeviceTest[]; upcoming: UpcomingVisit[]; partnerConsents: PartnerConsent[]; careNotes: CareNote[];
  leadFollowUps: LeadFollowUp[]; newEnquiries: NewEnquiry[]; todayVisits: (UpcomingVisit & { attended: boolean })[];
  previewPersonas: { transition: string; rehab: string; sport: string };
  roleTargets: RoleTarget[]; dataIssues: DataIssue[]; actions: ManagementAction[];
}
