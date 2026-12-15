import { computed, Injectable, signal } from '@angular/core';
import { DATA } from '../data/dataset';
import { ActionPriority, ActionStatus, DepartmentId, ManagementAction } from '../data/models';

const STORAGE_KEY = 'pq-founder-demo.actions.v2';
/** Actions saved by the first version of the prototype. Read once, never written. */
const OLD_KEY = 'pq-founder-demo.actions.v1';

/** Suggested due date in prefilled forms: one week after the fixed demo date. */
export const DEFAULT_DUE_DATE = '2026-12-07';

export interface NewActionInput {
  title: string;
  departmentId: DepartmentId;
  locationId: string | null;
  assigneeId: string;
  dueDate: string;
  priority: ActionPriority;
  clientId: string | null;
  referralId: string | null;
  notes: string;
  /** Employee the action is about. */
  staffId?: string | null;
  opportunityId?: string | null;
}

export interface ValidationResult { ok: boolean; errors: Partial<Record<keyof NewActionInput | 'form', string>>; }

const NEXT: Record<ActionStatus, ActionStatus | null> = { 'Open': 'In progress', 'In progress': 'Completed', 'Completed': null, 'Cancelled': null };
const live = (a: ManagementAction) => a.status === 'Open' || a.status === 'In progress';

function seed(): ManagementAction[] {
  return structuredClone(DATA.actions);
}

const isActionList = (x: unknown): x is ManagementAction[] => Array.isArray(x) && x.every(a => typeof a?.id === 'string' && Array.isArray(a?.history));

/** Keep what the visitor created in the first version: its actions follow the new samples with fresh numbers. */
function migrate(old: ManagementAction[]): ManagementAction[] {
  const out = seed();
  const first = old.find(a => a.id === 'ACT-0001');
  if (first) out[out.findIndex(a => a.id === 'ACT-0001')] = first;
  let n = out.length;
  for (const a of old) if (a.id !== 'ACT-0001') out.push({ ...a, id: `ACT-${String(++n).padStart(4, '0')}` });
  return out;
}

/**
 * Local management-action workflow. Persisted in localStorage only.
 * Never writes to source records: referral conversion, invoices etc. stay immutable.
 */
@Injectable({ providedIn: 'root' })
export class ActionStore {
  readonly referenceDate = DATA.meta.referenceDate;
  private readonly _actions = signal<ManagementAction[]>(this.load());
  readonly actions = this._actions.asReadonly();

  readonly counts = computed(() => {
    const a = this._actions();
    return {
      open: a.filter(x => x.status === 'Open').length,
      inProgress: a.filter(x => x.status === 'In progress').length,
      completed: a.filter(x => x.status === 'Completed').length,
      cancelled: a.filter(x => x.status === 'Cancelled').length,
      overdue: a.filter(x => this.isOverdue(x)).length,
      active: a.filter(live).length,
      total: a.length,
    };
  });

  private load(): ManagementAction[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isActionList(parsed)) return parsed;
      }
      const before = localStorage.getItem(OLD_KEY);
      if (before) {
        const parsed: unknown = JSON.parse(before);
        if (isActionList(parsed)) return migrate(parsed);
      }
    } catch { /* storage blocked or corrupt → fall back to seed */ }
    return seed();
  }

  private persist(next: ManagementAction[]) {
    this._actions.set(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* demo keeps working in memory */ }
  }

  byId(id: string | null | undefined) { return this._actions().find(a => a.id === id) ?? null; }

  /** Overdue is worked out from the due date and the fixed demo date. It is not a stored status. */
  isOverdue(a: ManagementAction) { return live(a) && a.dueDate < this.referenceDate; }
  isActive(a: ManagementAction) { return live(a); }

  /** Running action already linked to this referral (duplicate guard). */
  activeForReferral(referralId: string | null | undefined): ManagementAction | null {
    if (!referralId) return null;
    return this._actions().find(a => a.referralId === referralId && live(a)) ?? null;
  }

  /** Running action for the same opportunity and the same patient / employee (or the whole opportunity). */
  duplicateOf(i: Partial<Pick<NewActionInput, 'opportunityId' | 'clientId' | 'staffId' | 'referralId'>>): ManagementAction | null {
    if (!i.opportunityId) return null;
    return this._actions().find(a => live(a) && a.opportunityId === i.opportunityId && (a.clientId ?? null) === (i.clientId ?? null) && (a.staffId ?? null) === (i.staffId ?? null) && (a.referralId ?? null) === (i.referralId ?? null)) ?? null;
  }

  forReferral(referralId: string) { return this._actions().filter(a => a.referralId === referralId); }

  nextStatus(s: ActionStatus) { return NEXT[s]; }

  validate(input: NewActionInput): ValidationResult {
    const errors: ValidationResult['errors'] = {};
    if (!input.title.trim()) errors.title = 'Enter a title.';
    else if (input.title.trim().length > 120) errors.title = 'Keep the title under 120 characters.';
    if (!DATA.departmentById.has(input.departmentId)) errors.departmentId = 'Choose a department.';
    const staff = DATA.staffById.get(input.assigneeId);
    if (!staff) errors.assigneeId = 'Choose an assignee.';
    else if (staff.departmentId !== input.departmentId) errors.assigneeId = 'Assignee must belong to the selected department.';
    if (input.locationId && !DATA.locationById.has(input.locationId)) errors.locationId = 'Unknown site.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate)) errors.dueDate = 'Choose a due date.';
    else if (input.dueDate < this.referenceDate) errors.dueDate = 'Due date must be on or after the demo reference date (30 Nov 2026).';
    if (!['High', 'Medium', 'Low'].includes(input.priority)) errors.priority = 'Choose a priority.';
    if (input.clientId && !DATA.clientById.has(input.clientId)) errors.clientId = 'Unknown patient.';
    if (input.referralId) {
      if (!DATA.referrals.some(r => r.id === input.referralId)) errors.referralId = 'Unknown referral.';
      else if (this.activeForReferral(input.referralId)) errors.form = 'An open action already exists for this referral.';
    }
    if (input.staffId && !DATA.staffById.has(input.staffId)) errors.staffId = 'Unknown employee.';
    if (!errors.form && this.duplicateOf(input)) errors.form = `This already has a running action (${this.duplicateOf(input)!.id}).`;
    return { ok: Object.keys(errors).length === 0, errors };
  }

  private nextId(): string {
    const max = this._actions().reduce((m, a) => Math.max(m, Number(a.id.replace(/\D/g, '')) || 0), 0);
    return `ACT-${String(max + 1).padStart(4, '0')}`;
  }

  create(input: NewActionInput): ManagementAction {
    const v = this.validate(input);
    if (!v.ok) throw new Error(Object.values(v.errors).join(' '));
    const assignee = DATA.staffById.get(input.assigneeId)!;
    const action: ManagementAction = {
      id: this.nextId(),
      clientId: input.clientId,
      referralId: input.referralId,
      departmentId: input.departmentId,
      locationId: input.locationId,
      assigneeId: input.assigneeId,
      title: input.title.trim(),
      dueDate: input.dueDate,
      priority: input.priority,
      status: 'Open',
      notes: input.notes.trim(),
      staffId: input.staffId ?? null,
      opportunityId: input.opportunityId ?? null,
      completionNotes: '',
      createdDate: this.referenceDate,
      history: [{ date: this.referenceDate, event: `Created by Founder · assigned to ${assignee.name}`, seq: 1 }],
    };
    this.persist([...this._actions(), action]);
    return action;
  }

  /** Open → In progress → Completed. `note` is saved as the completion note. */
  advance(id: string, note = ''): ManagementAction | null {
    const a = this.byId(id);
    if (!a) return null;
    const next = NEXT[a.status];
    return next ? this.change(a, next, note) : a;
  }

  /** Stop an action without finishing it. The record and its history stay. */
  cancel(id: string, reason = ''): ManagementAction | null {
    const a = this.byId(id);
    return a && live(a) ? this.change(a, 'Cancelled', reason) : a;
  }

  private change(a: ManagementAction, status: ActionStatus, note: string): ManagementAction {
    const updated: ManagementAction = {
      ...a, status, completionNotes: note.trim() || a.completionNotes || '',
      history: [...a.history, { date: this.referenceDate, event: `Status changed: ${a.status} → ${status}`, seq: a.history.length + 1 }],
    };
    this.persist(this._actions().map(x => (x.id === a.id ? updated : x)));
    return updated;
  }

  /** Restore the sample actions. */
  reset() {
    try { localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(OLD_KEY); } catch { /* ignore */ }
    this._actions.set(seed());
  }
}
