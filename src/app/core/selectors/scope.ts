import { Dataset } from '../data/dataset';
import { DepartmentId, Scoped } from '../data/models';

/** Fixed demo periods — not today's date. */
export interface PeriodDef { key: string; label: string; short: string; months: string[]; start: string; end: string; }

export const PERIODS: PeriodDef[] = [
  { key: '2026-11', label: 'November 2026', short: 'Nov 2026', months: ['2026-11'], start: '2026-11-01', end: '2026-11-30' },
  { key: '2026-10', label: 'October 2026', short: 'Oct 2026', months: ['2026-10'], start: '2026-10-01', end: '2026-10-31' },
  { key: '2026-10..2026-11', label: 'Oct–Nov 2026', short: 'Oct–Nov 2026', months: ['2026-10', '2026-11'], start: '2026-10-01', end: '2026-11-30' },
];
export const DEFAULT_PERIOD = '2026-11';

/** Location filter options: all, owned group, collaboration group, or one site. */
export const LOCATION_GROUPS = [
  { key: 'all', label: 'All locations' },
  { key: 'owned', label: 'Owned locations' },
  { key: 'collab', label: 'Collaborations' },
];

export interface Scope {
  period: string;
  periodDef: PeriodDef;
  months: string[];
  periodEnd: string;
  location: string;           // filter key: all | owned | collab | L1..L6
  locationIds: string[];      // expanded ids
  department: string;         // all | dept id
  departmentIds: DepartmentId[];
}

export interface ScopeInput { period?: string | null; location?: string | null; department?: string | null; }

export function periodDef(key: string): PeriodDef | undefined {
  return PERIODS.find(p => p.key === key);
}

/** Build a fully expanded scope; invalid values fall back to defaults (reported in `invalid`). */
export function buildScope(data: Dataset, input: ScopeInput): { scope: Scope; invalid: string[] } {
  const invalid: string[] = [];
  let pd = periodDef(input.period ?? DEFAULT_PERIOD);
  if (!pd) { invalid.push(`period “${input.period}”`); pd = periodDef(DEFAULT_PERIOD)!; }

  let location = input.location ?? 'all';
  let locationIds: string[];
  if (location === 'all') locationIds = data.locations.map(l => l.id);
  else if (location === 'owned') locationIds = data.locations.filter(l => l.type === 'Owned').map(l => l.id);
  else if (location === 'collab') locationIds = data.locations.filter(l => l.type === 'Collaboration').map(l => l.id);
  else if (data.locationById.has(location)) locationIds = [location];
  else { invalid.push(`location “${location}”`); location = 'all'; locationIds = data.locations.map(l => l.id); }

  let department = input.department ?? 'all';
  let departmentIds: DepartmentId[];
  if (department === 'all') departmentIds = data.departments.map(d => d.id);
  else if (data.departmentById.has(department as DepartmentId)) departmentIds = [department as DepartmentId];
  else { invalid.push(`department “${department}”`); department = 'all'; departmentIds = data.departments.map(d => d.id); }

  return {
    scope: {
      period: pd.key, periodDef: pd, months: pd.months, periodEnd: pd.end,
      location, locationIds, department, departmentIds,
    },
    invalid,
  };
}

export function withScope(data: Dataset, base: Scope, override: ScopeInput): Scope {
  return buildScope(data, {
    period: override.period ?? base.period,
    location: override.location ?? base.location,
    department: override.department ?? base.department,
  }).scope;
}

export const monthOf = (isoDate: string) => isoDate.slice(0, 7);

export function inMonths(isoDate: string, s: Scope): boolean {
  return s.months.includes(monthOf(isoDate));
}

export function inSite(r: Scoped, s: Scope): boolean {
  return s.locationIds.includes(r.locationId) && s.departmentIds.includes(r.departmentId);
}

/** Generic fact filter: record dept/site (never client home site) + month of a date field. */
export function scoped<T extends Scoped>(rows: T[], s: Scope, dateOf: (r: T) => string): T[] {
  return rows.filter(r => inSite(r, s) && inMonths(dateOf(r), s));
}

/** Ratio helper: null when the denominator is zero (render as “—”). */
export function ratio(num: number, den: number): number | null {
  return den > 0 ? num / den : null;
}
