/** “How calculated” texts (brief §10). Simplified demo rules, documented in popovers. */
export const HOW = {
  revenue: 'Sum of invoice netAmount where the invoice date falls in the selected months and the invoice department/site match the filters. Billed revenue, net of tax — not cash received.',
  target: 'Sum of scoped monthly targets. Achievement = revenue ÷ target × 100. Gap = target − revenue (negative means above target).',
  profit: 'Billed revenue − allocated operating expenses for the same months and department/site. Margin = profit ÷ revenue. Illustrative only.',
  outstanding: 'Sum of (netAmount − paidByPeriodEnd) for invoices dated in the period. Not organisation-wide debtor ageing; there is no dated payment ledger.',
  activeClients: 'Distinct clientId across Attended appointments in scope. Recomputed for each scope — never a sum of department or monthly counts.',
  leadConversion: 'Converted lead rows ÷ all lead rows dated in scope (event grain, not unique patients). Kept separate from referral conversion.',
  referral: 'Cohort by eligibleDate, filtered by DESTINATION department/site. Converted if convertedDate exists on/before the selected period end; otherwise open.',
  programmes: 'Completed ÷ (Completed + Discontinued), grouped by programme endDate and the programme’s recorded department/site. No clinical outcome inferred.',
  staffUtil: 'Sum of Attended appointment durationMinutes ÷ sum of staffAvailableMinutes from capacity rows, with identical month/site/department scope. Capacity is a planning input; attended time is a usage proxy.',
  roomUtil: 'Attended appointment minutes grouped by roomId ÷ matching room available minutes (capacity rows used once per resource/month).',
  equipmentUtil: 'Attended appointment minutes on rows with an equipmentId ÷ equipment available minutes. Null equipment excluded; departments without equipment show “No equipment capacity data”.',
  appointments: 'Count of scoped appointment rows by status. No-show rate = no-shows ÷ all appointments. No scheduling or demand forecasting logic.',
  staffRevenue: 'Sum of scoped invoice netAmount by the invoice staffId. No attribution via appointment joins.',
  assessments: 'Same patient + source + metric + unit: latest value minus prior value, with both dates. Illustrative indices only — no clinical judgement.',
  actions: 'Count of locally saved management actions by status, scoped by destination department/site. Report period is ignored.',
};

/** Department labels for charts — full names (no abbreviations). */
export const DEPT_SHORT: Record<string, string> = {
  PHY: 'Physiotherapy', PER: 'Performance Lab', SNC: 'Strength & conditioning', REC: 'Recovery & massage', BIO: 'Biomechanics & gait', REH: 'Specialised rehabilitation',
};
