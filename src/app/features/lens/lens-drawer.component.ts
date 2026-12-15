import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { answerQuestion, LensAnswer, LensLink, LensPage, LensQuestionId, lensQuestion, matchQuestion, PAGE_QUESTIONS, unanswered } from '../../core/selectors/lens';
import { ActionStore } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { UiService } from '../../core/state/ui.service';
import { scopeLabel } from '../../core/utils/scope-label';
import { IconComponent } from '../../shared/components/icon.component';
import { DrawerComponent } from '../../shared/components/overlay.components';

/**
 * Business Lens: a guided investigation in a side drawer. Every answer comes from fixed rules over the demo data
 * in the current selection (see core/selectors/lens.ts). Nothing is sent anywhere.
 */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-lens-drawer',
  imports: [DrawerComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-drawer [open]="!!ui.lens()" title="Business Lens" eyebrow="Simulated intelligence experience" [subtitle]="scopeText()" [focusField]="false" (closed)="ui.closeLens()">
      <form class="flex gap-2" (submit)="ask($event)" role="search" aria-label="Ask Business Lens">
        <input #box type="text" class="input min-w-0 flex-1" maxlength="120" placeholder="Type a question about this business" aria-label="Your question" autocomplete="off" data-testid="lens-input" />
        <fluent-button type="submit" appearance="primary" (click)="ask($event)" data-testid="lens-ask">Ask</fluent-button>
      </form>
      <p class="mt-2 text-[12px] leading-[17px] text-muted">Prepared answers, worked out from the demo data by fixed rules. Not a live AI model: no predictions and no clinical judgements.</p>

      @if (answer(); as a) {
        <article class="lens-answer" aria-live="polite" data-testid="lens-answer">
          <h3 class="lens-question">{{ a.question }}</h3>
          <p class="lens-summary" [class.is-unanswered]="!a.canAnswer">{{ a.summary }}</p>

          @if (a.metrics.length) {
            <dl class="lens-metrics">
              @for (m of a.metrics; track m.label) { <div><dt>{{ m.label }}</dt><dd>{{ m.value }}</dd></div> }
            </dl>
          }
          @if (a.observed.length) {
            <h4 class="lens-h">What the data shows</h4>
            <ul class="lens-list">@for (o of a.observed; track $index) { <li>{{ o }}</li> }</ul>
          }
          @if (a.actions.length) {
            <h4 class="lens-h">Recommended next steps</h4>
            <div class="lens-links">
              @for (l of a.actions; track $index) {
                <button type="button" class="lens-step" (click)="go(l)"><span>{{ l.label }}</span><pq-icon name="arrow-right" [size]="15" /></button>
              }
            </div>
          }
          @if (a.references.length) {
            <p class="mt-3 text-[12.5px] text-muted">Source:
              @for (l of a.references; track $index; let last = $last) { <button type="button" class="link" (click)="go(l)">{{ l.label }}</button>{{ last ? '' : ' · ' }} }
            </p>
          }
          @if (a.note) { <p class="lens-note">{{ a.note }}</p> }
        </article>
      }

      <h4 class="lens-h">{{ answer() ? 'Ask next' : 'Suggested for this screen' }}</h4>
      <ul class="lens-questions">
        @for (q of questions(); track q.id) {
          <li><button type="button" (click)="open(q.id)" [attr.data-question]="q.id"><span>{{ q.text }}</span><pq-icon name="chevron-right" [size]="15" /></button></li>
        }
      </ul>
    </pq-drawer>
  `,
})
export class LensDrawerComponent {
  readonly ui = inject(UiService);
  private f = inject(FilterService);
  private store = inject(ActionStore);
  private router = inject(Router);

  private readonly picked = signal<{ id: LensQuestionId } | { text: string } | null>(null);

  /** On a department page the open department is the selection, whatever the filter says. */
  readonly scope = computed(() => {
    const dep = this.ui.routeDeptId();
    return dep ? this.f.scopeWith({ department: dep }) : this.f.scope();
  });
  readonly scopeText = computed(() => scopeLabel(this.scope()));
  readonly page = computed<LensPage>(() => {
    const p = this.f.path();
    if (p.startsWith('/dashboard') || p.startsWith('/brief')) return 'dashboard';
    if (p.startsWith('/departments/')) return 'department';
    if (p.startsWith('/reports')) return 'reports';
    if (p.startsWith('/opportunities')) return 'opportunities';
    if (p.startsWith('/planning')) return 'planning';
    return 'other';
  });
  readonly answer = computed<LensAnswer | null>(() => {
    const p = this.picked();
    if (!p || !this.ui.lens()) return null;
    return 'id' in p ? answerQuestion(DATA, this.scope(), p.id, this.store.actions()) : unanswered(p.text);
  });
  readonly questions = computed(() => {
    const p = this.picked(), current = p && 'id' in p ? p.id : null;
    return PAGE_QUESTIONS[this.page()].filter(id => id !== current).map(id => ({ id, text: lensQuestion(DATA, this.scope(), id) }));
  });

  constructor() {
    effect(() => {
      const l = this.ui.lens();
      untracked(() => { if (l) this.picked.set(l.question ? { id: l.question } : null); });
    });
    // Browser Back or Forward to another screen closes the drawer; a filter change only refreshes the answer.
    let path = this.f.path();
    effect(() => { const next = this.f.path(); if (next !== path) { path = next; untracked(() => this.ui.closeLens()); } });
  }

  open(id: LensQuestionId) {
    this.picked.set({ id });
    document.querySelector('[data-testid="lens-input"]')?.scrollIntoView({ block: 'nearest' });
  }
  ask(e: Event) {
    e.preventDefault();
    const box = document.querySelector<HTMLInputElement>('[data-testid="lens-input"]')!, text = box.value.trim();
    if (!text) return;
    const id = matchQuestion(text);
    this.picked.set(id ? { id } : { text });
    box.value = '';
  }
  go(l: LensLink) {
    this.ui.closeLens();
    this.router.navigate(l.link, { queryParams: l.query });
  }
}
