import { Dataset } from '../data/dataset';
import { Appointment, AppointmentStatus, DepartmentId } from '../data/models';
import { Scope } from './scope';

/** Front desk: the lead board and the appointment board. Pure functions over the demo records and what was changed in this browser. */

export const HOURS = [9, 10, 11, 12, 13];
/** 30 Nov, the demo date, has no clinic hours, so the first day that can be booked is the next one. */
export const FIRST_BOOKING_DAY = '2026-12-01';
export const LAST_BOOKING_DAY = '2026-12-31';
export const FIRST_RECORDED_DAY = '2026-10-01';

export type LeadStage = 'new' | 'contacted' | 'assessment' | 'sold' | 'lost';
export const LEAD_STAGES: { id: LeadStage; label: string }[] = [
  { id: 'new', label: 'New enquiry' }, { id: 'contacted', label: 'Contacted' }, { id: 'assessment', label: 'Assessment booked' },
  { id: 'sold', label: 'Package sold' }, { id: 'lost', label: 'Not now' },
];
export const LOST_REASONS = ['Price', 'Too far to travel', 'Chose another clinic', 'Will call back next month', 'No answer after three calls', 'Other'];
/** Seven places an enquiry can arrive (four phone lines, three inboxes), then in person and by recommendation. */
export const ENQUIRY_SOURCES = ['Main building phone', 'Charai phone', 'Nerul phone', 'Academy phone', 'WhatsApp', 'Email', 'Instagram messages', 'Walk-in', 'Referral'];

export interface LocalEnquiry { id: string; date: string; time: string | null; name: string; phone: string; departmentId: DepartmentId; locationId: string; source: string; note: string; nextDate: string | null; }
export interface LeadChange { stage: LeadStage; nextDate: string | null; reason: string | null; visitId: string | null; log: string[]; }
export interface Booking { id: string; name: string; clientId: string | null; leadId: string | null; date: string; startHour: number; departmentId: DepartmentId; locationId: string; staffId: string; roomId: string; purpose: string; }
export interface VisitChange { cancelled: boolean; date: string; startHour: number; departmentId: DepartmentId; locationId: string; staffId: string; roomId: string; }
export interface FrontDeskState { enquiries: LocalEnquiry[]; leads: Record<string, LeadChange>; bookings: Booking[]; visits: Record<string, VisitChange>; }
export const emptyState = (): FrontDeskState => ({ enquiries: [], leads: {}, bookings: [], visits: {} });

export type VisitStatus = AppointmentStatus | 'Booked';
export interface Visit extends Booking { status: VisitStatus; changedHere: boolean; }

export interface LeadRow {
  id: string; name: string; phone: string | null; clientId: string | null; departmentId: DepartmentId; locationId: string;
  source: string; date: string; time: string | null; note: string; stage: LeadStage; nextDate: string | null; reason: string | null;
  visit: Visit | null; late: boolean; log: string[];
  /** Converted in the source records: the board shows it but cannot change it. */
  recorded: boolean;
  /** Counted in the reports. Enquiries of the demo morning and those added here are not. */
  inReports: boolean;
}

const inScope = (s: Scope, r: { departmentId: DepartmentId; locationId: string }) => s.departmentIds.includes(r.departmentId) && s.locationIds.includes(r.locationId);
export const ownRoom = (staffId: string) => staffId.replace(/^S-/, 'ROOM-');
const roomPlace = (d: Dataset, roomId: string) => { const s = d.staff.find(x => ownRoom(x.id) === roomId); return s ? { departmentId: s.departmentId, locationId: s.locationId } : null; };
export const roomName = (d: Dataset, roomId: string) => { const p = roomPlace(d, roomId); return p ? `${d.departmentById.get(p.departmentId)?.name} room` : roomId; };
/** Rooms at a site. Every department room can be lent to another department there. */
export const roomsAt = (d: Dataset, locationId: string) => d.staff.filter(s => s.locationId === locationId).map(s => ownRoom(s.id));

/** Planned visits from today on: the demo records with local moves applied, then bookings made here. */
export function plannedVisits(d: Dataset, st: FrontDeskState): Visit[] {
  const leadByVisit = new Map(d.x.leadFollowUps.filter(l => l.visitId).map(l => [l.visitId!, l.leadId]));
  const base: Booking[] = [
    ...d.x.upcoming.map(u => ({
      id: u.id, name: d.clientById.get(u.clientId)?.name ?? u.clientId, clientId: u.clientId, leadId: leadByVisit.get(u.id) ?? null, date: u.date, startHour: u.startHour,
      departmentId: u.departmentId, locationId: u.locationId, staffId: u.staffId, roomId: ownRoom(u.staffId), purpose: u.purpose,
    })), ...st.bookings];
  return base.map(b => {
    const c = st.visits[b.id];
    if (!c) return { ...b, status: 'Booked' as const, changedHere: !b.id.startsWith('UPC-') };
    const { cancelled, ...place } = c;
    return { ...b, ...place, status: cancelled ? 'Cancelled' as const : 'Booked' as const, changedHere: true };
  });
}

const recorded = (d: Dataset, a: Appointment): Visit => ({
  id: a.id, name: d.clientById.get(a.clientId)?.name ?? a.clientId, clientId: a.clientId, leadId: null, date: a.date, startHour: a.startHour, departmentId: a.departmentId, locationId: a.locationId,
  staffId: a.staffId, roomId: a.roomId, purpose: 'Visit', status: a.status, changedHere: false,
});

/* ------------------------------------------------------------------ */
/* Lead board                                                           */
/* ------------------------------------------------------------------ */

export function leadRows(d: Dataset, s: Scope, st: FrontDeskState): LeadRow[] {
  const ref = d.meta.referenceDate, visits = new Map(plannedVisits(d, st).map(v => [v.id, v]));
  const followUp = new Map(d.x.leadFollowUps.map(l => [l.leadId, l]));
  const finish = (r: Omit<LeadRow, 'late' | 'visit' | 'log'>, visitId: string | null): LeadRow => {
    const c = r.recorded ? undefined : st.leads[r.id];
    const x = c ? { ...r, stage: c.stage, nextDate: c.nextDate, reason: c.reason } : r, vid = c ? c.visitId : visitId;
    return { ...x, visit: vid ? visits.get(vid) ?? null : null, late: x.stage === 'contacted' && !!x.nextDate && x.nextDate < ref, log: c?.log ?? [] };
  };
  const records = d.leads.map(l => {
    const f = followUp.get(l.id);
    return finish({
      id: l.id, name: d.clientById.get(l.clientId)?.name ?? l.clientId, phone: null, clientId: l.clientId, departmentId: l.departmentId, locationId: l.locationId, source: l.channel, date: l.date, time: null, note: '',
      stage: l.converted ? 'sold' : f?.stage ?? 'contacted', nextDate: f?.nextDate ?? null, reason: f?.reason ?? null, recorded: l.converted, inReports: true,
    }, f?.visitId ?? null);
  });
  const today = d.x.newEnquiries.map(e => ({ ...e, nextDate: null as string | null }));
  const added = [...today, ...st.enquiries].map(e => finish({ ...e, clientId: null, stage: 'new', reason: null, recorded: false, inReports: false }, null));
  return [...records, ...added].filter(r => inScope(s, r) && r.date >= s.periodDef.start && r.date <= s.periodDef.end);
}

/** Earliest first where somebody has to act; latest first where the work is done. */
export function leadsByStage(rows: LeadRow[]): Record<LeadStage, LeadRow[]> {
  const pick = (id: LeadStage) => rows.filter(r => r.stage === id);
  const by = (f: (r: LeadRow) => string, desc = false) => (a: LeadRow, b: LeadRow) => (desc ? -1 : 1) * f(a).localeCompare(f(b)) || a.id.localeCompare(b.id);
  const clock = (t: string | null) => (t ?? '23:59').padStart(5, '0');
  return {
    new: pick('new').sort(by(r => r.date + clock(r.time))), contacted: pick('contacted').sort(by(r => r.nextDate ?? '9')),
    assessment: pick('assessment').sort(by(r => (r.visit ? r.visit.date + String(r.visit.startHour).padStart(2, '0') : '9'))),
    sold: pick('sold').sort(by(r => r.date, true)), lost: pick('lost').sort(by(r => r.date, true)),
  };
}

/* ------------------------------------------------------------------ */
/* Appointment board                                                    */
/* ------------------------------------------------------------------ */

export type BoardBy = 'staff' | 'room';
export interface BoardCell { hour: number; open: boolean; visits: Visit[]; clash: boolean; }
export interface BoardRow { id: string; name: string; departmentId: DepartmentId; locationId: string; cells: BoardCell[]; booked: number; free: number; }
export interface DayBoard { date: string; past: boolean; closed: boolean; sites: { id: string; name: string; rows: BoardRow[] }[]; booked: number; free: number; attended: number; noShow: number; cancelled: number; clashes: number; }

/** Hours a person or room is open on a date. Past days follow the recorded rota; from 1 December every demo hour is open. */
function openHours(d: Dataset, date: string, staffId: string, by: BoardBy): number[] {
  if (date >= FIRST_BOOKING_DAY) return HOURS;
  const r = d.x.roster.find(x => x.staffId === staffId && x.month === date.slice(0, 7));
  const mask = r ? (by === 'room' ? r.roomHours : r.staffHours).split(' ')[+date.slice(8) - 1] ?? '' : '';
  return HOURS.filter((_, i) => mask[i] === '1');
}

const visitsOn = (d: Dataset, st: FrontDeskState, date: string): Visit[] =>
  date >= FIRST_BOOKING_DAY ? plannedVisits(d, st).filter(v => v.date === date) : d.appointments.filter(a => a.date === date).map(a => recorded(d, a));

export function dayBoard(d: Dataset, s: Scope, st: FrontDeskState, date: string, by: BoardBy): DayBoard {
  const past = date < FIRST_BOOKING_DAY, visits = visitsOn(d, st, date).filter(v => past || v.status !== 'Cancelled');
  const rows: BoardRow[] = d.staff.filter(x => inScope(s, x)).map(x => {
    const id = by === 'room' ? ownRoom(x.id) : x.id, open = openHours(d, date, x.id, by);
    const cells = HOURS.map(hour => {
      const mine = visits.filter(v => v.startHour === hour && (by === 'room' ? v.roomId : v.staffId) === id);
      return { hour, open: open.includes(hour), visits: mine, clash: !past && mine.length > 1 };
    });
    return {
      id, name: by === 'room' ? roomName(d, id) : x.name, departmentId: x.departmentId, locationId: x.locationId, cells,
      booked: cells.reduce((a, c) => a + c.visits.length, 0), free: cells.filter(c => c.open && !c.visits.some(v => v.status !== 'Cancelled')).length,
    };
  });
  const shown = rows.flatMap(r => r.cells.flatMap(c => c.visits)), n = (x: VisitStatus) => shown.filter(v => v.status === x).length;
  return {
    date, past, closed: !rows.some(r => r.cells.some(c => c.open || c.visits.length)),
    sites: d.locations.map(l => ({ id: l.id, name: l.name, rows: rows.filter(r => r.locationId === l.id) })).filter(x => x.rows.length),
    booked: shown.length, free: rows.reduce((a, r) => a + r.free, 0), attended: n('Attended'), noShow: n('No-show'), cancelled: n('Cancelled'),
    clashes: rows.reduce((a, r) => a + r.cells.filter(c => c.clash).length, 0),
  };
}

export interface NoShow { visit: Visit; next: { date: string; came: boolean } | null; }
/** No-shows of the last seven days, and the next visit in the same department: one that took place, one that is planned, or none yet. Those with none come first. */
export function recentNoShows(d: Dataset, s: Scope, st: FrontDeskState): NoShow[] {
  const from = new Date(Date.parse(d.meta.referenceDate + 'T00:00:00Z') - 7 * 864e5).toISOString().slice(0, 10);
  const planned = plannedVisits(d, st).filter(v => v.status === 'Booked'), rank = (n: NoShow) => (!n.next ? 0 : n.next.came ? 2 : 1);
  return d.appointments.filter(a => a.status === 'No-show' && a.date >= from && inScope(s, a)).map(a => {
    const same = (v: { clientId: string | null; departmentId: DepartmentId }) => v.clientId === a.clientId && v.departmentId === a.departmentId;
    const first = (dates: string[]) => dates.sort()[0];
    const came = first(d.appointments.filter(v => v.status === 'Attended' && v.date > a.date && same(v)).map(v => v.date)), plan = first(planned.filter(same).map(v => v.date));
    return { visit: recorded(d, a), next: came ? { date: came, came: true } : plan ? { date: plan, came: false } : null };
  }).sort((a, b) => rank(a) - rank(b) || b.visit.date.localeCompare(a.visit.date) || a.visit.id.localeCompare(b.visit.id));
}

export interface BookingInput { name: string; clientId: string | null; leadId: string | null; departmentId: DepartmentId; staffId: string; roomId: string; date: string; startHour: number | null; purpose: string; }
export type BookingErrors = Partial<Record<'name' | 'staffId' | 'roomId' | 'date' | 'startHour', string>>;

/** What stands in the way of an hour, or null when it can be booked. `ignore` is the visit being moved. */
export function hourTaken(d: Dataset, st: FrontDeskState, i: Pick<BookingInput, 'staffId' | 'roomId' | 'clientId'>, date: string, hour: number, ignore: string | null = null): string | null {
  const there = plannedVisits(d, st).filter(v => v.status === 'Booked' && v.id !== ignore && v.date === date && v.startHour === hour);
  if (i.staffId && there.some(v => v.staffId === i.staffId)) return `${d.staffById.get(i.staffId)?.name} already has a visit`;
  if (i.roomId && there.some(v => v.roomId === i.roomId)) return 'The room is taken';
  if (i.clientId && there.some(v => v.clientId === i.clientId)) return 'The patient has another visit';
  return null;
}

export function checkBooking(d: Dataset, st: FrontDeskState, i: BookingInput, ignore: string | null = null): BookingErrors {
  const e: BookingErrors = {}, staff = d.staffById.get(i.staffId);
  if (!i.name.trim()) e.name = 'Enter the patient’s name.';
  if (!staff || staff.departmentId !== i.departmentId) e.staffId = 'Choose who will see the patient.';
  else if (!roomsAt(d, staff.locationId).includes(i.roomId)) e.roomId = 'Choose a room at this site.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.date) || i.date < FIRST_BOOKING_DAY || i.date > LAST_BOOKING_DAY) e.date = 'Choose a date from 1 to 31 December 2026.';
  if (i.startHour === null || !HOURS.includes(i.startHour)) e.startHour = 'Choose a time.';
  else if (!e.date) { const t = hourTaken(d, st, i, i.date, i.startHour, ignore); if (t) e.startHour = `${t} at ${i.startHour}:00. Choose another time.`; }
  return e;
}
