/** Chart colours derived from the brand tokens (navy, teal, amber, red — spec §02). */
export const PALETTE = {
  navy: '#103342',
  teal: '#087F83',
  tealLight: '#7cc3c5',
  target: '#b9c8cf',
  amber: '#B86E16',
  critical: '#B42318',
  ok: '#1D7A46',
  slate: '#566b77',
  /** Allocated costs: steel blue, clearly distinct from the grey target bars. */
  cost: '#5B7FA3',
  /** Categorical, colour-blind-aware set for departments. */
  series: ['#087F83', '#103342', '#B86E16', '#5B7FA3', '#7A5C99', '#4F8A5B'],
};

/** Colour for a utilisation value vs the 65% threshold. */
export function utilColor(r: number | null): string {
  if (r === null) return PALETTE.target;
  return r < 0.65 ? PALETTE.amber : PALETTE.teal;
}

/** Colour for target achievement. */
export function achievementColor(r: number | null): string {
  if (r === null) return PALETTE.target;
  return r < 0.7 ? PALETTE.critical : r < 0.9 ? PALETTE.amber : PALETTE.teal;
}
