import { DATA } from '../data/dataset';
import { DepartmentId } from '../data/models';
import { LOCATION_GROUPS, Scope } from '../selectors/scope';

export function locationLabel(key: string): string {
  return LOCATION_GROUPS.find(g => g.key === key)?.label ?? DATA.locationById.get(key)?.name ?? key;
}
export function departmentLabel(key: string): string {
  return key === 'all' ? 'All departments' : DATA.departmentById.get(key as DepartmentId)?.name ?? key;
}
/** “November 2026 · All locations · All departments” */
export function scopeLabel(s: Scope): string {
  return `${s.periodDef.label} · ${locationLabel(s.location)} · ${departmentLabel(s.department)}`;
}
