import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DATA } from '../../core/data/dataset';
import { DepartmentId } from '../../core/data/models';
import { LEAD_STAGES, LeadRow, leadRows, leadsByStage, LeadStage, LOST_REASONS } from '../../core/selectors/front-desk';
import { FilterService } from '../../core/state/filter.service';
import { FrontDeskStore } from '../../core/state/front-desk.service';
import { formatDate, formatDay } from '../../core/utils/format';
import { SelectOption, SHARED } from '../../shared';
import { BookingFormComponent } from './booking-form.component';
import { EnquiryFormComponent } from './enquiry-form.component';

const SHORT = 8;

/** Enquiries by stage, from the first call to a package sold. */
@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: 'pq-lead-board',
  imports: [RouterLink, BookingFormComponent, EnquiryFormComponent, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pq-page-header title="Lead board" subtitle="Every enquiry of the period, from the first call to a package sold. Changes are saved in this browser only."
      [crumbs]="[{ label: 'Business Overview', link: ['/dashboard'], query: f.params() }, { label: 'Lead board' }]">
      <fluent-button type="button" appearance="primary" (click)="adding.set(true)"><pq-icon slot="start" name="plus" [size]="16" /> New enquiry</fluent-button>
    </pq-page-header>

    <section class="card fd-board" aria-labelledby="lb-h">
      <header class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-3.5">
        <div class="min-w-0">
          <h2 id="lb-h" class="section-title" data-testid="lead-headline">{{ headline() }}</h2>
          <p class="text-[12.5px] text-muted">{{ subline() }}</p>
        </div>
        <pq-select class="w-full sm:w-[210px]" ariaLabel="Where the enquiry came from" [options]="sources()" [value]="source()" (valueChange)="f.setLocal({ source: $event })" />
      </header>

      <div class="fd-stage-tabs" role="group" aria-label="Stage">
        @for (c of columns(); track c.id) { <button type="button" [attr.aria-pressed]="stage() === c.id" (click)="f.setLocal({ stage: c.id })">{{ c.label }} <b>{{ c.rows.length }}</b></button> }
      </div>

      <div class="fd-stages">
        @for (c of columns(); track c.id) {
          <section class="fd-stage" [class.is-shown]="stage() === c.id" [class.is-over]="over() === c.id" [attr.data-stage]="c.id" [attr.aria-label]="c.label"
            (dragover)="dragOver($event, c.id)" (dragleave)="over.set(null)" (drop)="drop($event, c.id)">
            <h3 class="fd-stage-head"><span>{{ c.label }}</span><b>{{ c.rows.length }}</b></h3>
            <ul>
              @for (l of c.shown; track l.id) {
                <li class="fd-lead" [attr.data-lead]="l.id" [class.is-fresh]="fresh() === l.id" [attr.draggable]="!l.recorded" (dragstart)="dragStart($event, l)" (dragend)="over.set(null)">
                  <button type="button" class="fd-lead-open" (click)="open(l.id)">
                    <span class="flex items-baseline justify-between gap-2"><span class="truncate text-[13.5px] font-medium text-coal">{{ l.name }}</span>
                      <span [class]="'shrink-0 text-[12px] tnum ' + (l.late ? 'font-semibold text-critical' : 'text-muted')">{{ when(l) }}</span></span>
                    <span class="block truncate text-[12.5px] text-ink">{{ dn(l.departmentId) }}</span>
                    <span class="block truncate text-[12px] text-muted">{{ l.stage === 'lost' && l.reason ? l.reason : l.source + ', ' + shortSite(l.locationId) }}</span>
                  </button>
                  @if (l.stage === 'new') { <button type="button" class="fd-book" (click)="book(l)" [attr.aria-label]="'Book an assessment for ' + l.name">Book assessment</button> }
                </li>
              } @empty { <li class="px-4 py-3 text-[12.5px] text-muted">{{ c.id === 'new' ? 'Everyone has had a reply.' : 'Nobody at this stage.' }}</li> }
            </ul>
            @if (c.rows.length > short) {
              <button type="button" class="pq-more m-1.5" [attr.aria-expanded]="more() === c.id" (click)="f.setLocal({ more: more() === c.id ? null : c.id })">{{ more() === c.id ? 'Show fewer' : 'Show all ' + c.rows.length }}</button>
            }
          </section>
        }
      </div>
      <footer class="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-2.5 text-[12.5px] text-muted">
        <span>{{ note() }}</span>
        <a class="pq-more" [routerLink]="['/journey']" [queryParams]="f.params({ tab: 'leads' })">Conversion by channel <pq-icon name="arrow-right" [size]="14" /></a>
      </footer>
    </section>

    <pq-drawer [open]="!!selected()" [title]="selected()?.name ?? ''" [subtitle]="selected() ? asked(selected()!) : null" [focusField]="false" (closed)="close()">
      @if (selected(); as l) {
        <dl class="grid grid-cols-[120px_1fr] gap-x-4 gap-y-2.5 text-[13px]" data-testid="lead-details">
          <dt class="text-muted">Stage</dt><dd class="font-semibold text-coal">{{ stageLabel(l.stage) }}@if (l.late) { <span class="font-medium text-critical">, follow-up is late</span> }</dd>
          <dt class="text-muted">Came in by</dt><dd>{{ l.source }}</dd>
          <dt class="text-muted">Mobile</dt><dd>@if (l.phone) { <span class="tnum">{{ l.phone }}</span> } @else { <span class="text-muted">Held in the source records</span> }</dd>
          @if (l.note) { <dt class="text-muted">Asked about</dt><dd class="whitespace-pre-line">{{ l.note }}</dd> }
          @if (l.stage === 'contacted' && l.nextDate) { <dt class="text-muted">Next follow-up</dt><dd [class.text-critical]="l.late">{{ day(l.nextDate) }}</dd> }
          @if (l.stage === 'lost') { <dt class="text-muted">Reason</dt><dd>{{ l.reason ?? 'Not recorded' }}</dd> }
          @if (l.visit; as v) {
            @if (v.status === 'Booked') {
              <dt class="text-muted">Assessment</dt><dd>{{ day(v.date) }}, {{ v.startHour }}:00 with {{ staff(v.staffId) }}<br />
                <a class="link" [routerLink]="['/appointments']" [queryParams]="f.params({ date: v.date, visitId: v.id, location: 'all', department: 'all' })">Show on the day board</a></dd>
            }
          }
        </dl>

        @if (l.recorded) {
          <p class="field-hint mt-5">Recorded as converted in the source records, so the stage cannot be changed here.</p>
        } @else if (losing()) {
          <fieldset class="field mt-6">
            <legend class="field-label">Why not now?</legend>
            <div class="fd-reasons">@for (r of reasons; track r) { <button type="button" [attr.aria-pressed]="reason() === r" (click)="reason.set(r)">{{ r }}</button> }</div>
          </fieldset>
        } @else if (l.stage === 'new' || l.stage === 'contacted') {
          <div class="field mt-6 sm:max-w-[260px]">
            <label class="field-label" for="lb-next">{{ l.stage === 'new' ? 'After the call, follow up on' : 'Change the follow-up to' }}</label>
            <pq-date-picker inputId="lb-next" [(value)]="next" [min]="ref" [max]="'2026-12-31'" [today]="ref" />
          </div>
        }

        @if (l.log.length) {
          <h3 class="form-section-title mb-2 mt-6">Changed in this browser</h3>
          <ol class="space-y-1 text-[13px] text-ink">@for (x of l.log; track $index) { <li>{{ x }}</li> }</ol>
        }
      }
      @if (selected(); as l) {
        <div drawer-footer class="dialog-actions border-t border-line">
          @if (l.recorded) { <fluent-button type="button" appearance="secondary" (click)="close()">Close</fluent-button> }
          @else if (losing()) {
            <fluent-button type="button" appearance="secondary" (click)="losing.set(false)">Back</fluent-button>
            <fluent-button type="button" appearance="primary" [attr.disabled]="reason() ? null : ''" (click)="lose(l)">Move to Not now</fluent-button>
          } @else if (l.stage === 'lost') {
            <fluent-button type="button" appearance="secondary" (click)="close()">Close</fluent-button>
            <fluent-button type="button" appearance="primary" (click)="move(l, 'contacted')">Open again</fluent-button>
          } @else if (l.stage === 'sold') {
            <fluent-button type="button" appearance="secondary" (click)="close()">Close</fluent-button>
            <fluent-button type="button" appearance="secondary" (click)="move(l, 'contacted')">Undo, back to Contacted</fluent-button>
          } @else {
            <button type="button" class="pq-more mr-auto !text-critical" (click)="losing.set(true)">Not now</button>
            @if (l.stage === 'assessment') {
              @if (l.visit) { <fluent-button type="button" appearance="secondary" (click)="reschedule(l)">Change time</fluent-button> }
              <fluent-button type="button" appearance="primary" (click)="move(l, 'sold')">Package sold</fluent-button>
            } @else {
              <fluent-button type="button" appearance="secondary" (click)="move(l, 'contacted')">{{ l.stage === 'new' ? 'Mark as contacted' : 'Save follow-up' }}</fluent-button>
              <fluent-button type="button" appearance="primary" (click)="book(l)">Book assessment</fluent-button>
            }
          }
        </div>
      }
    </pq-drawer>

    <pq-enquiry-form [open]="adding()" (closed)="adding.set(false)" (saved)="added($event)" />
    <pq-booking-form />
  `,
})
export class LeadBoardPage {
  readonly f = inject(FilterService);
  private store = inject(FrontDeskStore);
  readonly ref = DATA.meta.referenceDate;
  readonly reasons = LOST_REASONS;
  readonly short = SHORT;
  readonly adding = signal(false);
  readonly losing = signal(false);
  readonly reason = signal('');
  readonly next = signal('2026-12-02');
  readonly over = signal<LeadStage | null>(null);
  readonly fresh = signal<string | null>(null);

  readonly all = computed(() => leadRows(DATA, this.f.scope(), this.store.state()));
  readonly sources = computed<SelectOption<string | null>[]>(() => [{ value: null, label: 'Any source' }, ...[...new Set(this.all().map(l => l.source))].sort().map(s => ({ value: s, label: s }))]);
  readonly source = computed(() => { const s = this.f.param('source'); return this.all().some(l => l.source === s) ? s : null; });
  readonly rows = computed(() => { const s = this.source(); return s ? this.all().filter(l => l.source === s) : this.all(); });
  readonly more = computed(() => this.f.param('more'));
  readonly stage = computed<LeadStage>(() => LEAD_STAGES.find(s => s.id === this.f.param('stage'))?.id ?? 'new');
  readonly columns = computed(() => { const by = leadsByStage(this.rows()); return LEAD_STAGES.map(s => ({ ...s, rows: by[s.id], shown: this.more() === s.id ? by[s.id] : by[s.id].slice(0, SHORT) })); });
  readonly selected = computed(() => { const id = this.f.param('leadId'); return id ? this.all().find(l => l.id === id) ?? null : null; });

  private count(s: LeadStage) { return this.rows().filter(l => l.stage === s).length; }
  readonly headline = computed(() => {
    const n = this.count('new'), late = this.rows().filter(l => l.late).length;
    if (n) return `${n} ${n === 1 ? 'person is' : 'people are'} waiting for a first reply`;
    return late ? `${late} ${late === 1 ? 'follow-up is' : 'follow-ups are'} late` : 'Nobody is waiting for a reply';
  });
  readonly subline = computed(() => {
    const late = this.rows().filter(l => l.late).length;
    return `${this.count('new') && late ? `${late} ${late === 1 ? 'follow-up is' : 'follow-ups are'} late. ` : ''}${this.count('sold')} of ${this.rows().length} enquiries became a package.`;
  });
  readonly note = computed(() => { const n = this.all().filter(l => !l.inReports).length; return n ? `${n} ${n === 1 ? 'enquiry' : 'enquiries'} from 30 Nov arrived after the last report, so other screens do not count ${n === 1 ? 'it' : 'them'} yet.` : 'The same enquiries as in the reports.'; });

  /** The one date that matters at each stage. */
  when(l: LeadRow) {
    if (l.stage === 'new') return l.time ?? 'Just added';
    if (l.stage === 'contacted') return !l.nextDate ? '' : l.late ? `Due ${this.dayMonth(l.nextDate)}` : l.nextDate === this.ref ? 'Today' : this.dayMonth(l.nextDate);
    if (l.stage === 'assessment') return l.visit ? `${this.dayMonth(l.visit.date)}, ${l.visit.startHour}:00` : '';
    return this.dayMonth(l.date);
  }
  asked(l: LeadRow) { return `${this.dn(l.departmentId)}, ${this.ln(l.locationId)}. Asked on ${formatDate(l.date)}${l.time ? ' at ' + l.time : ''}.`; }

  open(id: string) { this.prepare(); this.f.setLocal({ leadId: id }, false); }
  close() { this.prepare(); this.f.setLocal({ leadId: null }); }
  private prepare() { this.losing.set(false); this.reason.set(''); this.next.set('2026-12-02'); }
  move(l: LeadRow, stage: LeadStage) {
    this.store.setLead(l, { stage, nextDate: stage === 'contacted' ? this.next() || null : null, visitId: stage === 'sold' ? l.visit?.id ?? null : null });
    this.fresh.set(l.id);
    this.close();
  }
  lose(l: LeadRow) { if (!this.reason()) return; this.store.setLead(l, { stage: 'lost', reason: this.reason() }); this.close(); }
  book(l: LeadRow) {
    if (this.selected()) this.close();
    const s = DATA.staff.find(x => x.departmentId === l.departmentId && x.locationId === l.locationId);
    this.store.draft.set({ name: l.name, clientId: l.clientId, leadId: l.id, departmentId: l.departmentId, staffId: s?.id });
  }
  reschedule(l: LeadRow) { if (l.visit) { this.close(); this.store.draft.set({ move: l.visit, leadId: l.id }); } }
  added(id: string) { this.adding.set(false); this.fresh.set(id); this.f.setLocal({ stage: 'new', source: null }); }

  /* Dragging is a shortcut: every move is also a button in the lead's panel. */
  private dragged: LeadRow | null = null;
  dragStart(e: DragEvent, l: LeadRow) { this.dragged = l; e.dataTransfer?.setData('text/plain', l.id); }
  private allowed(to: LeadStage) { return !!this.dragged && to !== 'new' && to !== this.dragged.stage; }
  dragOver(e: DragEvent, to: LeadStage) { if (this.allowed(to)) { e.preventDefault(); this.over.set(to); } }
  drop(e: DragEvent, to: LeadStage) {
    e.preventDefault();
    this.over.set(null);
    const l = this.dragged;
    if (!l || !this.allowed(to)) return;
    this.dragged = null;
    if (to === 'assessment') this.book(l);
    else if (to === 'lost') { this.open(l.id); this.losing.set(true); }
    else this.move(l, to);
  }

  private dayMonth(iso: string) { return formatDate(iso).replace(/ \d{4}$/, ''); }
  day(iso: string) { return formatDay(iso); }
  stageLabel(s: LeadStage) { return LEAD_STAGES.find(x => x.id === s)!.label; }
  dn(id: string) { return DATA.departmentById.get(id as DepartmentId)?.name ?? id; }
  /** "Main building · Unit 1" → "Unit 1": the column is narrow, and the panel has the full name. */
  shortSite(id: string) { return this.ln(id).split(' · ').pop()!; }
  ln(id: string) { return DATA.locationById.get(id)?.name ?? id; }
  staff(id: string) { return DATA.staffById.get(id)?.name ?? id; }
}
