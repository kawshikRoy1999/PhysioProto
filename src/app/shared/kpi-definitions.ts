/** “How calculated” texts (brief §10). Simplified demo rules, documented in popovers. */
export const HOW = {
  revenue: 'All invoices dated in the period, for the chosen location and department, before tax. This is what was billed, not what was paid.',
  target: 'Billed revenue divided by the target for the same period, location and department. The gap is the target minus billed revenue.',
  profit: 'Billed revenue minus the costs of the same period, location and department. Margin is profit divided by revenue.',
  outstanding: 'Billed in this period and not paid by the end of it. Older unpaid invoices are not included.',
  activeClients: 'Patients who attended at least one visit in the period. Each patient is counted once, even when they used several departments.',
  leadConversion: 'Enquiries that became patients, divided by all enquiries in the period. Referrals between departments are counted separately.',
  referral: 'Patients referred to this department who started there, divided by all who were referred. Those who have not started by the end of the period are open.',
  programmes: 'Programmes completed, divided by all programmes that ended (completed or stopped early). It says nothing about the medical result.',
  staffUtil: 'Hours spent in attended visits, divided by the hours staff were available.',
  roomUtil: 'Hours of attended visits in the rooms, divided by the hours the rooms were open.',
  equipmentUtil: 'Hours the equipment was used in attended visits, divided by the hours it was available. Departments without equipment are left out.',
  appointments: 'Appointments in the period, by result. The no-show rate is no-shows divided by all appointments.',
  staffRevenue: 'Invoices that name this employee, added up for the period.',
  assessments: 'The latest result minus the one before it, for the same test and device. It is not a medical judgement.',
  actions: 'Actions saved in this browser, for the chosen location and department. All dates are counted, whatever the period.',
};

/** Department labels for charts — full names (no abbreviations). */
export const DEPT_SHORT: Record<string, string> = {
  PHY: 'Physiotherapy', PER: 'Performance Lab', SNC: 'Strength & conditioning', REC: 'Recovery & massage', BIO: 'Biomechanics & gait', REH: 'Specialised rehabilitation',
};
