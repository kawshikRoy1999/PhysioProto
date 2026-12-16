/** Indian-locale formatting helpers (lakh notation for summaries, exact INR in tables/tooltips). */

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const num = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Exact rupees with Indian grouping: ₹1,38,033 */
export function formatINR(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return inr.format(n);
}

/** Lakh notation for summary cards: ₹13.80L. Values below one lakh show exact rupees. */
export function formatLakh(n: number | null | undefined, opts: { forceLakh?: boolean } = {}): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  if (!opts.forceLakh && Math.abs(n) < 100000) return formatINR(n);
  const sign = n < 0 ? '−' : '';
  return `${sign}₹${(Math.abs(n) / 100000).toFixed(2)}L`;
}

/** Percentage from a 0–1 ratio. One decimal if non-integer; “—” when not available. */
export function formatPct(r: number | null | undefined, digits = 1): string {
  if (r === null || r === undefined || !Number.isFinite(r)) return '—';
  const v = r * 100;
  const rounded = Number(v.toFixed(digits));
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(digits)}%`;
}

/** Signed relative change (%), e.g. +11.1% */
export function formatChangePct(r: number | null | undefined): string {
  if (r === null || r === undefined || !Number.isFinite(r)) return '—';
  const s = formatPct(Math.abs(r));
  return `${r > 0 ? '+' : r < 0 ? '−' : '±'}${s}`;
}

/** Signed percentage-point change, e.g. +3.2 pp */
export function formatPp(diff: number | null | undefined): string {
  if (diff === null || diff === undefined || !Number.isFinite(diff)) return '—';
  const v = Number((diff * 100).toFixed(1));
  return `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v)} pp`;
}

export function formatNumber(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return num.format(n);
}

export function formatHours(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return '—';
  return `${num.format(minutes / 60)} h`;
}

/** ISO date → “6 Nov 2026” without timezone conversion. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return iso;
  const rest = iso.length > 10 ? ` · ${iso.slice(11, 16)}` : '';
  return `${d} ${MONTHS[m - 1]} ${y}${rest}`;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** ISO date → “Tue, 1 Dec”. */
export function formatDay(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** Days between two ISO dates (b − a). */
export function daysBetween(a: string, b: string): number {
  const pa = a.slice(0, 10).split('-').map(Number);
  const pb = b.slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
}

/** Relative to the fixed demo reference date, e.g. “2 days before reference date”. */
export function relativeToReference(iso: string, reference: string): string {
  const diff = daysBetween(reference, iso);
  if (diff === 0) return 'on demo reference date';
  const n = Math.abs(diff);
  return `${n} day${n === 1 ? '' : 's'} ${diff < 0 ? 'before' : 'after'} reference date`;
}
