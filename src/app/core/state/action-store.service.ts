import { computed, Injectable, signal } from '@angular/core';
import { DATA } from '../data/dataset';
import { ActionPriority, ActionStatus, DepartmentId, ManagementAction } from '../data/models';

const STORAGE_KEY = 'pq-founder-demo.actions.v1';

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
}

export interface ValidationResult { ok: boolean; errors: Partial<Record<keyof NewActionInput | 'form', string>>; }

const NEXT: Record<ActionStatus, ActionStatus | null> = { 'Open': 'In progress', 'In progress': 'Completed', 'Completed': null };

function seed(): ManagementAction[] {
  return structuredClone(DATA.actions);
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
      total: a.length,
    };
  });

  private load(): ManagementAction[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ManagementAction[];
        if (Array.isArray(parsed) && parsed.every(a => typeof a?.id === 'string')) return parsed;
      }
    } catch { /* storage blocked or corrupt → fall back to seed */ }
    return seed();
  }

  private persist(next: ManagementAction[]) {
    this._actions.set(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* demo keeps working in memory */ }
  }

  byId(id: string | null | undefined) { return this._actions().find(a => a.id === id) ?? null; }

  /** Non-completed action already linked to this referral (duplicate guard). */
  activeForReferral(referralId: string | null | undefined): ManagementAction | null {
    if (!referralId) return null;
    return this._actions().find(a => a.referralId === referralId && a.status !== 'Completed') ?? null;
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
      createdDate: this.referenceDate,
      history: [{ date: this.referenceDate, event: `Created by Founder · assigned to ${assignee.name}`, seq: 1 }],
    };
    this.persist([...this._actions(), action]);
    return action;
  }

  advance(id: string): ManagementAction | null {
    const a = this.byId(id);
    if (!a) return null;
    const next = NEXT[a.status];
    if (!next) return a;
    const seq = (a.history.length || 0) + 1;
    const updated: ManagementAction = {
      ...a, status: next,
      history: [...a.history, { date: this.referenceDate, event: `Status changed: ${a.status} → ${next}`, seq }],
    };
    this.persist(this._actions().map(x => (x.id === id ? updated : x)));
    return updated;
  }

  /** Restore the original seed (one sample recovery action). */
  reset() {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    this._actions.set(seed());
  }
}
