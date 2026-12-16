import { Injectable, signal } from '@angular/core';
import { DATA } from '../data/dataset';
import { DepartmentId } from '../data/models';
import { Booking, BookingInput, checkBooking, emptyState, FrontDeskState, LeadRow, LeadStage, LocalEnquiry, plannedVisits, Visit } from '../selectors/front-desk';
import { formatDate } from '../utils/format';

const KEY = 'pq-founder-demo.frontdesk.v1';

/** What the booking form opens with. `move` is the planned visit that gets a new time. */
export interface BookingDraft { name?: string; clientId?: string | null; leadId?: string | null; departmentId?: DepartmentId; staffId?: string; roomId?: string; date?: string; startHour?: number | null; purpose?: string; move?: Visit; }
export interface EnquiryInput { name: string; phone: string; departmentId: DepartmentId; locationId: string; source: string; nextDate: string | null; note: string; }
export type EnquiryErrors = Partial<Record<'name' | 'phone' | 'source', string>>;

const digits = (s: string) => s.replace(/\D/g, '');

/**
 * Enquiries, stages and bookings made on the front-desk boards. Saved in this browser only:
 * no message is sent, GritUp is not written to, and the reports keep following the source records.
 */
@Injectable({ providedIn: 'root' })
export class FrontDeskStore {
  private readonly _state = signal<FrontDeskState>(this.load());
  readonly state = this._state.asReadonly();
  /** The booking form on the two boards. */
  readonly draft = signal<BookingDraft | null>(null);

  private load(): FrontDeskState {
    try {
      const x = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      if (x && Array.isArray(x.enquiries) && Array.isArray(x.bookings) && x.leads && x.visits) return { ...emptyState(), ...x }; // states saved before outcomes existed
    } catch { /* storage blocked or corrupt → start empty */ }
    return emptyState();
  }
  private save(patch: Partial<FrontDeskState>) {
    this._state.set({ ...this._state(), ...patch });
    try { localStorage.setItem(KEY, JSON.stringify(this._state())); } catch { /* demo keeps working in memory */ }
  }
  private nextId(prefix: string, ids: string[]) { return `${prefix}-${String(Math.max(0, ...ids.map(i => +digits(i))) + 1).padStart(4, '0')}`; }

  checkEnquiry(i: EnquiryInput): EnquiryErrors {
    const e: EnquiryErrors = {}, phone = digits(i.phone);
    if (!i.name.trim()) e.name = 'Enter the person’s name.';
    if (phone.length !== 10) e.phone = 'Enter a 10-digit mobile number.';
    else { const same = [...DATA.x.newEnquiries, ...this._state().enquiries].find(x => digits(x.phone) === phone); if (same) e.phone = `${same.name} already has an enquiry with this number.`; }
    if (!i.source) e.source = 'Choose where the enquiry came from.';
    return e;
  }

  addEnquiry(i: EnquiryInput): LocalEnquiry {
    if (Object.keys(this.checkEnquiry(i)).length) throw new Error('The enquiry is not complete.');
    const p = digits(i.phone);
    const e: LocalEnquiry = { ...i, id: this.nextId('ENQ', [...DATA.x.newEnquiries, ...this._state().enquiries].map(x => x.id)), name: i.name.trim(), note: i.note.trim(), phone: `${p.slice(0, 5)} ${p.slice(5)}`, date: DATA.meta.referenceDate, time: null };
    this.save({ enquiries: [...this._state().enquiries, e] });
    return e;
  }

  /** Change the stage or the follow-up of a lead. A lead converted in the records cannot change here. */
  setLead(l: LeadRow, to: { stage: LeadStage; nextDate?: string | null; reason?: string | null; visitId?: string | null }) {
    if (l.recorded) return;
    const label = { new: 'Moved back to new enquiry', contacted: l.stage === 'contacted' ? 'Follow-up changed' : l.stage === 'new' ? 'Contacted' : 'Opened again', assessment: 'Assessment booked', sold: 'Package sold', lost: 'Not now' }[to.stage];
    const detail = to.stage === 'contacted' && to.nextDate ? `, next follow-up ${formatDate(to.nextDate)}` : to.stage === 'lost' && to.reason ? `: ${to.reason}` : '';
    // A planned first assessment makes no sense for somebody who is no longer coming for it.
    if (l.visit?.status === 'Booked' && (to.stage === 'contacted' || to.stage === 'lost')) this.dropVisit(l.visit);
    this.save({ leads: { ...this._state().leads, [l.id]: { stage: to.stage, nextDate: to.nextDate ?? null, reason: to.reason ?? null, visitId: to.visitId ?? null, log: [...l.log, label + detail] } } });
  }

  /** Save a booking, or the new time of a planned visit. Throws when the time is taken: the form checks first. */
  book(i: BookingInput, lead: LeadRow | null, move: Visit | null = null): Visit {
    const st = this._state();
    if (Object.keys(checkBooking(DATA, st, i, move?.id ?? null)).length) throw new Error('This time cannot be booked.');
    const locationId = DATA.staffById.get(i.staffId)!.locationId, place = { date: i.date, startHour: i.startHour!, departmentId: i.departmentId, locationId, staffId: i.staffId, roomId: i.roomId };
    let id = move?.id;
    if (id) this.save({ visits: { ...st.visits, [id]: { cancelled: false, ...place } } });
    else {
      const b: Booking = { id: id = this.nextId('BKG', st.bookings.map(x => x.id)), name: i.name.trim(), clientId: i.clientId, leadId: i.leadId, purpose: i.purpose, ...place };
      this.save({ bookings: [...st.bookings, b] });
      if (lead) this.setLead(lead, { stage: 'assessment', visitId: id });
    }
    return plannedVisits(DATA, this._state()).find(v => v.id === id)!;
  }

  /** Mark whether the patient came. `null` takes the mark back. GritUp and the reports are not changed. */
  mark(v: Visit, outcome: 'Attended' | 'No-show' | null) {
    const { [v.id]: _, ...rest } = this._state().outcomes;
    this.save({ outcomes: outcome ? { ...rest, [v.id]: outcome } : rest });
  }

  /** Cancel a planned visit. Its lead goes back to "Contacted", due today, so it is not forgotten. */
  cancelVisit(v: Visit, lead: LeadRow | null) {
    this.dropVisit(v);
    if (lead) this.setLead(lead, { stage: 'contacted', nextDate: DATA.meta.referenceDate });
  }
  private dropVisit(v: Visit) {
    const { date, startHour, departmentId, locationId, staffId, roomId } = v;
    this.save({ visits: { ...this._state().visits, [v.id]: { cancelled: true, date, startHour, departmentId, locationId, staffId, roomId } } });
  }

  reset() {
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    this._state.set(emptyState());
    this.draft.set(null);
  }
}
