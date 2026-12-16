import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, signal, untracked, viewChild, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { answerQuestion, LensLink, LensPage, LensQuestionId, lensQuestion, matchQuestion, PAGE_QUESTIONS, unanswered } from '../../core/selectors/lens';
import { ActionStore } from '../../core/state/action-store.service';
import { FilterService } from '../../core/state/filter.service';
import { UiService } from '../../core/state/ui.service';
import { scopeLabel } from '../../core/utils/scope-label';
import { IconComponent } from '../../shared/components/icon.component';
import { DrawerComponent } from '../../shared/components/overlay.components';
import { LensMarkComponent } from './lens-mark.component';

/** One question in the conversation: a prepared one, a typed one matched to a prepared one, or one with no match. */
interface Turn { key: number; id: LensQuestionId | null; asked: string | null; }
const ICONS: Record<LensQuestionId, string> = {
  attention: 'target', why: 'search', priorities: 'nav-opportunities', location: 'building', capacity: 'clock', retention: 'heart', whatif: 'calculator', collections: 'wallet',
};
const ALL_QUESTIONS = Object.keys(ICONS) as LensQuestionId[];

/**
 * Business Lens: a guided conversation in a side drawer. Every answer comes from fixed rules over the demo data
 * in the current selection (see core/selectors/lens.ts). Nothing is sent anywhere.
 */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-lens-drawer',
  imports: [DrawerComponent, IconComponent, LensMarkComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-drawer [open]="!!ui.lens()" title="Business Lens" [subtitle]="scopeText()" [focusField]="false" (closed)="ui.closeLens()">
      <span drawer-mark class="lens-mark is-large"><pq-lens-mark [size]="22" /></span>

      @if (!turns().length) {
        <div class="lens-start">
          <p class="lens-hello">What would you like to know?</p>
          <p class="mt-1 text-[13.5px] text-muted">Pick a question, or type your own below.</p>
          <div class="lens-cards">
            @for (q of questions(); track q.id) {
              <button type="button" (click)="open(q.id)" [attr.data-question]="q.id"><pq-icon [name]="icons[q.id]" [size]="20" /><span>{{ q.text }}</span></button>
            }
          </div>
        </div>
      }

      <div class="lens-thread" aria-live="polite">
        @for (t of turns(); track t.key; let last = $last) {
          <section class="lens-turn" [class.is-last]="last">
            <p class="lens-ask-bubble">{{ t.asked ?? t.answer.question }}</p>
            <div class="lens-reply">
              <span class="lens-mark" [class.is-busy]="last && busy()"><pq-lens-mark [size]="16" /></span>
              @if (last && busy()) {
                <p class="lens-busy">Checking the numbers<i></i><i></i><i></i></p>
              } @else {
                <article class="min-w-0 flex-1" [attr.data-testid]="last ? 'lens-answer' : null">
                  @if (t.asked && t.answer.canAnswer) { <p class="lens-matched">Answering: {{ t.answer.question }}</p> }
                  <p class="lens-summary" [class.is-unanswered]="!t.answer.canAnswer">{{ t.answer.summary }}</p>

                  @if (t.metrics.length) {
                    <dl class="lens-metrics">
                      @for (m of t.metrics; track m.label) {
                        <div><dt>{{ m.label }}</dt><dd>{{ m.value }}</dd>@if (m.bar !== null) { <span class="lens-bar" aria-hidden="true"><span [style.width.%]="m.bar"></span></span> }</div>
                      }
                    </dl>
                  }
                  @if (t.answer.observed.length) {
                    <h3 class="lens-h">What the data shows</h3>
                    <ul class="lens-list">@for (o of t.answer.observed; track $index) { <li>{{ o }}</li> }</ul>
                  }
                  @if (t.answer.actions.length) {
                    <h3 class="lens-h">Next steps</h3>
                    <div class="lens-links">
                      @for (l of t.answer.actions; track $index) {
                        <button type="button" class="lens-step" (click)="go(l)"><span>{{ l.label }}</span><pq-icon name="arrow-right" [size]="16" /></button>
                      }
                    </div>
                  }
                  @if (t.answer.note) { <p class="lens-note">{{ t.answer.note }}</p> }
                  @if (t.answer.references.length) {
                    <p class="lens-sources"><span>Sources</span>
                      @for (l of t.answer.references; track $index) { <button type="button" (click)="go(l)">{{ l.label }}</button> }
                    </p>
                  }
                </article>
              }
            </div>
          </section>
        }
      </div>

      @if (turns().length && !busy()) {
        <div class="lens-next" role="group" aria-label="Ask next">
          @for (q of questions(); track q.id) { <button type="button" (click)="open(q.id)" [attr.data-question]="q.id">{{ q.text }}</button> }
        </div>
      }

      <div drawer-footer>
        <form class="lens-composer" (submit)="ask($event)" role="search" aria-label="Ask Business Lens">
          <input #box type="text" maxlength="120" [placeholder]="turns().length ? 'Ask another question' : 'Ask about this business'" aria-label="Your question" autocomplete="off" data-testid="lens-input" />
          <button type="submit" aria-label="Ask" data-testid="lens-ask"><pq-icon name="arrow-up" [size]="18" /></button>
        </form>
        <div class="lens-foot">
          <p>Simulated intelligence experience. Fixed rules on demo data, not a live AI model.</p>
          @if (turns().length) { <button type="button" class="link shrink-0" (click)="restart()">Start again</button> }
        </div>
      </div>
    </pq-drawer>
  `,
})
export class LensDrawerComponent {
  readonly ui = inject(UiService);
  private f = inject(FilterService);
  private store = inject(ActionStore);
  private router = inject(Router);

  readonly icons = ICONS;
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly asked = signal<Turn[]>([]);
  /** True for a moment while the newest answer is on its way in. */
  readonly busy = signal(false);
  private timer?: ReturnType<typeof setTimeout>;
  private nextKey = 1;

  /** On a department page the open department is the selection, whatever the filter says. */
  readonly scope = computed(() => {
    const dep = this.ui.routeDeptId();
    return dep ? this.f.scopeWith({ department: dep }) : this.f.scope();
  });
  readonly scopeText = computed(() => scopeLabel(this.scope()));
  readonly page = computed<LensPage>(() => {
    const p = this.f.path();
    if (p.startsWith('/dashboard') || p.startsWith('/priorities')) return 'dashboard';
    if (p.startsWith('/departments/')) return 'department';
    if (p.startsWith('/reports')) return 'reports';
    if (p.startsWith('/opportunities')) return 'opportunities';
    if (p.startsWith('/planning')) return 'planning';
    return 'other';
  });
  /** Every answer is worked out from the current selection, so a filter change refreshes the whole conversation. */
  readonly turns = computed(() => {
    if (!this.ui.lens()) return [];
    return this.asked().map(t => {
      const answer = t.id ? answerQuestion(DATA, this.scope(), t.id, this.store.actions()) : unanswered(t.asked!);
      const metrics = answer.metrics.map(m => { const pct = /^([\d.]+)%/.exec(m.value); return { ...m, bar: pct ? Math.min(100, +pct[1]) : null }; });
      return { ...t, answer, metrics };
    });
  });
  /** Four to start with, then three that have not been asked yet. Questions for this screen come first. */
  readonly questions = computed(() => {
    const done = new Set(this.asked().map(t => t.id));
    const ids = [...new Set([...PAGE_QUESTIONS[this.page()], ...ALL_QUESTIONS])].filter(id => !done.has(id));
    return ids.slice(0, done.size ? 3 : 4).map(id => ({ id, text: lensQuestion(DATA, this.scope(), id) }));
  });

  constructor() {
    effect(() => {
      const l = this.ui.lens();
      untracked(() => { if (!l) return; this.restart(); if (l.question) this.open(l.question); });
    });
    // Browser Back or Forward to another screen closes the drawer; a filter change only refreshes the answer.
    let path = this.f.path();
    effect(() => { const next = this.f.path(); if (next !== path) { path = next; untracked(() => this.ui.closeLens()); } });
  }

  open(id: LensQuestionId) { this.add({ id, asked: null }); }
  ask(e: Event) {
    e.preventDefault();
    const box = this.box().nativeElement, text = box.value.trim();
    if (!text) return;
    this.add({ id: matchQuestion(text), asked: text });
    box.value = '';
  }
  restart() {
    clearTimeout(this.timer);
    this.busy.set(false);
    this.asked.set([]);
  }
  private add(t: Omit<Turn, 'key'>) {
    clearTimeout(this.timer);
    this.asked.update(all => [...all, { ...t, key: this.nextKey++ }]);
    this.busy.set(true);
    this.showLatest();
    this.timer = setTimeout(() => { this.busy.set(false); this.showLatest(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 550);
  }
  /** Puts the newest question at the top, so its answer reads downwards. */
  private showLatest() {
    setTimeout(() => this.host.nativeElement.querySelector('.lens-turn.is-last')?.scrollIntoView({ block: 'start' }));
  }
  go(l: LensLink) {
    this.ui.closeLens();
    this.router.navigate(l.link, { queryParams: l.query });
  }
}
