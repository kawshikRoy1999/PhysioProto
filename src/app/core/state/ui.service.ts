import { inject, Injectable, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { ActionPriority, DepartmentId } from '../data/models';
import type { LensQuestionId } from '../selectors/lens';

/** Prefill for the shared action form (S03 / S05 / S09). */
export interface ActionDialogConfig {
  departmentId?: DepartmentId;
  locationId?: string | null;
  clientId?: string | null;
  referralId?: string | null;
  /** Employee the action is about. */
  staffId?: string | null;
  opportunityId?: string | null;
  /** Shown in the form, e.g. "Referrals not converted · Performance Lab". */
  opportunityLabel?: string;
  assigneeId?: string;
  title?: string;
  priority?: ActionPriority;
  dueDate?: string;
  notes?: string;
  /** Lock patient / referral / destination scope for referral-linked actions. */
  lockReferral?: boolean;
  context?: string;
}

/** Route-level screen metadata (set by the shell from route data). */
export interface ScreenData { title: string; screen: string; filters?: 'all' | 'no-period' | 'none' | 'profile'; filterNote?: string; }

export interface ConfirmConfig { title: string; message: string; confirmLabel: string; danger?: boolean; }

/** App-wide UI hosts: action dialog, confirmation dialog, mobile nav, in-app history. */
@Injectable({ providedIn: 'root' })
export class UiService {
  private router = inject(Router);

  readonly actionDialog = signal<ActionDialogConfig | null>(null);
  readonly confirm = signal<(ConfirmConfig & { resolve: (ok: boolean) => void }) | null>(null);
  readonly mobileNavOpen = signal(false);
  /** Business Lens drawer. A question id opens that answer straight away. */
  readonly lens = signal<{ question: LensQuestionId | null } | null>(null);
  /** Current screen metadata and, on department detail, the route department id. */
  readonly screen = signal<ScreenData>({ title: 'Executive Dashboard', screen: 'S01' });
  readonly routeDeptId = signal<string | null>(null);

  /** Number of in-app navigations, so a Back control knows if history.back() stays inside the app. */
  private navCount = 0;
  constructor() {
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      this.navCount++;
      this.mobileNavOpen.set(false);
    });
  }
  get canGoBack() { return this.navCount > 1; }

  openLens(question: LensQuestionId | null = null) { this.lens.set({ question }); }
  closeLens() { this.lens.set(null); }

  openActionDialog(cfg: ActionDialogConfig) { this.actionDialog.set(cfg); }
  closeActionDialog() { this.actionDialog.set(null); }

  ask(cfg: ConfirmConfig): Promise<boolean> {
    return new Promise(resolve => this.confirm.set({ ...cfg, resolve }));
  }
  answer(ok: boolean) {
    const c = this.confirm();
    this.confirm.set(null);
    c?.resolve(ok);
  }
}
