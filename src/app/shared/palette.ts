/**
 * Chart colours, built around physioqinesis.com (orange #F26522, near-black #231F20, greys).
 * Each department and each site keeps one colour in every chart. Red, amber and green only ever mean status.
 */
export const PALETTE = {
  /** The site's orange. */
  brand: '#f26522',
  target: '#d0d0d0',
  amber: '#b98200',
  critical: '#b42318',
  /** Good outcome: attended, converted. */
  ok: '#1d7a46',
  /** Everything that entered a pipeline (all leads, all eligible referrals). */
  total: '#2f80ed',
  cost: '#2f80ed',
  profit: '#8e44c9',
  assessments: '#d6336c',
  assessmentsPrevious: '#efabc4',
};

const GROUP_COLOR: Record<string, string> = {
  // Departments
  PHY: '#f26522', PER: '#231f20', SNC: '#2f80ed', REC: '#12a5a0', BIO: '#8e44c9', REH: '#f0ad1e',
  // Sites
  L1: '#f26522', L2: '#231f20', L3: '#2f80ed', L4: '#12a5a0', L5: '#8e44c9', L6: '#f0ad1e',
};

/** Colour of a department or site. "PHY-L1" (department at a site) takes the department's colour. */
export function groupColor(key: string): string {
  return GROUP_COLOR[key.split('-')[0]] ?? PALETTE.brand;
}
