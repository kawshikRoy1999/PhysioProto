import { Dataset } from '../data/dataset';
import { Appointment, AppointmentStatus, DepartmentId } from '../data/models';
import { HOURS as RECORDED_HOURS } from './people';
import { Scope } from './scope';

/** Front desk: the lead board and the appointment board. Pure functions over the demo records and what was changed in this browser. */

/** Bookings start from 8:00 to 19:00, so the last visit ends at 20:00. The clinic still has to confirm its hours. */
export const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
/** The demo date. It is about 9:30 in the morning, so the 9:00 hour can no longer be booked. */
export const TODAY = '2026-11-30';
const NOW_HOUR = 9;
/** The sample records start here. Earlier days can be opened, and are empty in the demo. */
export const FIRST_RECORDED_DAY = '2026-10-01';
export const isDate = (s: string) => { const t = /^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(s + 'T00:00:00Z') : NaN; return !Number.isNaN(t) && new Date(t).toISOString().startsWith(s); };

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
export interface FrontDeskState { enquiries: LocalEnquiry[]; leads: Record<string, LeadChange>; bookings: Booking[]; visits: Record<string, VisitChange>; /** Marked on the appointment screen: did the patient come? */ outcomes: Record<string, 'Attended' | 'No-show'>; }
export const emptyState = (): FrontDeskState => ({ enquiries: [], leads: {}, bookings: [], visits: {}, outcomes: {} });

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

/** Visits from today on: the demo records with local moves and outcomes applied, then bookings made here. */
export function plannedVisits(d: Dataset, st: FrontDeskState): Visit[] {
  const leadByVisit = new Map(d.x.leadFollowUps.filter(l => l.visitId).map(l => [l.visitId!, l.leadId]));
  const base: Booking[] = [
    ...[...d.x.todayVisits, ...d.x.upcoming].map(u => ({
      id: u.id, name: d.clientById.get(u.clientId)?.name ?? u.clientId, clientId: u.clientId, leadId: leadByVisit.get(u.id) ?? null, date: u.date, startHour: u.startHour,
      departmentId: u.departmentId, locationId: u.locationId, staffId: u.staffId, roomId: ownRoom(u.staffId), purpose: u.purpose,
    })), ...st.bookings];
  const came = new Set(d.x.todayVisits.filter(v => v.attended).map(v => v.id));
  return base.map(b => {
    const c = st.visits[b.id], done: VisitStatus = st.outcomes[b.id] ?? (came.has(b.id) ? 'Attended' : 'Booked');
    if (!c) return { ...b, status: done, changedHere: b.id.startsWith('BKG-') || b.id in st.outcomes };
    const { cancelled, ...place } = c;
    return { ...b, ...place, status: cancelled ? 'Cancelled' as const : done, changedHere: true };
  });
}

const recorded = (d: Dataset, st: FrontDeskState, a: Appointment): Visit => ({
  id: a.id, name: d.clientById.get(a.clientId)?.name ?? a.clientId, clientId: a.clientId, leadId: null, date: a.date, startHour: a.startHour, departmentId: a.departmentId, locationId: a.locationId,
  staffId: a.staffId, roomId: a.roomId, purpose: 'Visit', status: st.outcomes[a.id] ?? a.status, changedHere: a.id in st.outcomes,
});
export function findVisit(d: Dataset, st: FrontDeskState, id: string): Visit | null {
  const a = d.appointments.find(x => x.id === id);
  return a ? recorded(d, st, a) : plannedVisits(d, st).find(v => v.id === id) ?? null;
}
/** The visits of one patient in one department, oldest first. */
export function visitsOfPatient(d: Dataset, st: FrontDeskState, clientId: string, departmentId: DepartmentId): Visit[] {
  return [...d.appointments.filter(a => a.clientId === clientId && a.departmentId === departmentId).map(a => recorded(d, st, a)), ...plannedVisits(d, st).filter(v => v.clientId === clientId && v.departmentId === departmentId)]
    .sort((a, b) => a.date.localeCompare(b.date) || a.startHour - b.startHour);
}
/** What can be done with a visit. Only a visit that has started can be marked; one that GritUp has as attended or cancelled stays as it is. */
export function visitOptions(v: Visit) {
  const started = v.date < TODAY || (v.date === TODAY && v.startHour <= NOW_HOUR), source = v.id.startsWith('APP-');
  return {
    attend: v.status === 'No-show' || (v.status === 'Booked' && v.date <= TODAY),
    miss: v.status === 'Booked' && started,
    undo: v.changedHere && (v.status === 'Attended' || (v.status === 'No-show' && !source)),
    change: v.status === 'Booked', again: v.status === 'No-show' || v.status === 'Cancelled',
  };
}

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

/** Hours a person or room is open on a date. Past days follow the recorded rota, which covers 9:00 to 14:00 only; from today on every demo hour is open. */
function openHours(d: Dataset, date: string, staffId: string, by: BoardBy): number[] {
  if (date >= TODAY) return date === TODAY ? HOURS.filter(h => h > NOW_HOUR) : HOURS;
  const r = d.x.roster.find(x => x.staffId === staffId && x.month === date.slice(0, 7));
  const mask = r ? (by === 'room' ? r.roomHours : r.staffHours).split(' ')[+date.slice(8) - 1] ?? '' : '';
  return RECORDED_HOURS.filter((_, i) => mask[i] === '1');
}

const visitsOn = (d: Dataset, st: FrontDeskState, date: string): Visit[] =>
  date >= TODAY ? plannedVisits(d, st).filter(v => v.date === date) : d.appointments.filter(a => a.date === date).map(a => recorded(d, st, a));

export function dayBoard(d: Dataset, s: Scope, st: FrontDeskState, date: string, by: BoardBy): DayBoard {
  const past = date < TODAY, visits = visitsOn(d, st, date).filter(v => past || v.status !== 'Cancelled');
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
/**
 * Every visit the patient did not come to, latest first, with the next visit in the same department: one that took place, one that is planned, or none yet.
 * A visit marked as attended here is no longer missed. A cancelled visit was not missed: somebody called.
 */
export function missedAppointments(d: Dataset, s: Scope, st: FrontDeskState): NoShow[] {
  const all = [...d.appointments.map(a => recorded(d, st, a)), ...plannedVisits(d, st)];
  const later = new Map<string, Visit[]>();
  for (const v of all) if (v.clientId && (v.status === 'Attended' || v.status === 'Booked')) { const k = `${v.clientId}|${v.departmentId}`; later.set(k, [...(later.get(k) ?? []), v]); }
  return all.filter(v => v.status === 'No-show' && inScope(s, v)).map(visit => {
    const rest = (later.get(`${visit.clientId}|${visit.departmentId}`) ?? []).filter(v => v.date > visit.date).sort((a, b) => a.date.localeCompare(b.date));
    const next = rest.find(v => v.status === 'Attended') ?? rest[0];
    return { visit, next: next ? { date: next.date, came: next.status === 'Attended' } : null };
  }).sort((a, b) => b.visit.date.localeCompare(a.visit.date) || a.visit.startHour - b.visit.startHour || a.visit.id.localeCompare(b.visit.id));
}

export interface BookingInput { name: string; clientId: string | null; leadId: string | null; departmentId: DepartmentId; staffId: string; roomId: string; date: string; startHour: number | null; purpose: string; }
export type BookingErrors = Partial<Record<'name' | 'staffId' | 'roomId' | 'date' | 'startHour', string>>;

/** What stands in the way of an hour, or null when it can be booked. `ignore` is the visit being moved. */
export function hourTaken(d: Dataset, st: FrontDeskState, i: Pick<BookingInput, 'staffId' | 'roomId' | 'clientId'>, date: string, hour: number, ignore: string | null = null): string | null {
  if (date === TODAY && hour <= NOW_HOUR) return 'This hour has passed';
  const there = plannedVisits(d, st).filter(v => v.status !== 'Cancelled' && v.id !== ignore && v.date === date && v.startHour === hour);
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
  if (!isDate(i.date) || i.date < TODAY) e.date = 'Choose today or a later date.';
  if (i.startHour === null || !HOURS.includes(i.startHour)) e.startHour = 'Choose a time.';
  else if (!e.date) { const t = hourTaken(d, st, i, i.date, i.startHour, ignore); if (t) e.startHour = `${t} at ${i.startHour}:00. Choose another time.`; }
  return e;
}
