/**
 * V2 data checks: opportunity rules, planning arithmetic, lifecycle, people, Performance Lab, Business Lens,
 * actions and reconciliation in every filter combination. Run: npm run test:data
 */
import { DATA } from '../src/app/core/data/dataset';
import { buildScope, PERIODS, Scope } from '../src/app/core/selectors/scope';
import * as A from '../src/app/core/selectors/analytics';
import * as O from '../src/app/core/selectors/opportunities';
import * as G from '../src/app/core/selectors/growth';
import * as L from '../src/app/core/selectors/lifecycle';
import * as P from '../src/app/core/selectors/people';
import * as R from '../src/app/core/selectors/revenue';
import * as B from '../src/app/core/selectors/brief';
import * as LAB from '../src/app/core/selectors/performance-lab';
import { partnerSummary } from '../src/app/core/selectors/partner';
import { reconciliation } from '../src/app/core/selectors/trust';
import { answerQuestion, LensQuestionId, matchQuestion, unanswered } from '../src/app/core/selectors/lens';
import * as F from '../src/app/core/selectors/front-desk';
import { FrontDeskStore } from '../src/app/core/state/front-desk.service';
import { ActionStore } from '../src/app/core/state/action-store.service';

let pass = 0, fail = 0;
function eq(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) pass++; else fail++;
  console.log(`${ok ? '  ✔' : '  ✘'} ${label}${ok ? '' : `: ${JSON.stringify(actual)}  (expected ${JSON.stringify(expected)})`}`);
}
const ok = (label: string, cond: boolean) => eq(label, cond, true);
const S = (period = '2026-11', location = 'all', department = 'all') => buildScope(DATA, { period, location, department }).scope;
const sum = <T>(a: T[], f: (x: T) => number) => a.reduce((t, x) => t + f(x), 0);
const nov = S(), per = S('2026-11', 'all', 'PER');

/** Every period × location × department combination the filters allow. */
const ALL: Scope[] = PERIODS.flatMap(p => ['all', 'owned', 'collab', ...DATA.locations.map(l => l.id)].flatMap(l => ['all', ...DATA.departments.map(d => d.id)].map(dep => S(p.key, l, dep))));

console.log(`\nDataset extension (${ALL.length} filter combinations are checked below)`);
eq('no broken links or totals', DATA.validation, []);
eq('invoice lines add up to billed revenue', sum(DATA.x.invoiceLines, l => l.amount), sum(DATA.invoices, i => i.netAmount));
eq('cost split adds up to allocated costs', sum(DATA.x.costSplits, c => c.shared + c.staff + c.consumables), sum(DATA.expenses, e => e.amount));
ok('shared cost is the same for every unit in a month', new Set(DATA.x.costSplits.filter(c => DATA.expenses.find(e => e.id === c.expenseId)!.month === '2026-11').map(c => c.shared)).size === 1);
ok('packages never have more visits than sessions', O.packageRows(DATA, nov).every(p => p.left >= 0 && p.used <= p.sessionsTotal));
ok('recommended services never repeat a referral or a service already used', DATA.x.recommendations.every(r => !DATA.referrals.some(x => x.clientId === r.clientId && x.departmentId === r.departmentId) && !DATA.appointments.some(a => a.clientId === r.clientId && a.departmentId === r.departmentId)));
ok('every open referral has a review record', DATA.referrals.every(r => DATA.reviewByReferral.has(r.id)));

console.log('\nReconciliation in every filter combination');
const broken = ALL.flatMap(s => reconciliation(DATA, s).filter(r => !r.ok).map(r => `${s.period}/${s.location}/${s.department}: ${r.id} ${r.leftValue} vs ${r.rightValue}`));
eq('all checks agree', broken.slice(0, 5), []);
ok('no invalid numbers anywhere', ALL.every(s => !/NaN|Infinity/.test(JSON.stringify([B.executiveSummary(DATA, s), B.businessOutlook(DATA, s, []), B.briefText(DATA, s, [], ''), L.retention(DATA, s), L.acquisition(DATA, s), P.scorecards(DATA, s, [])]))));

console.log('\nOpportunities');
const recs = O.opportunityRecords(DATA, nov), sums = O.summariseOpportunities(recs), get = (t: string) => sums.find(x => x.type === t)!;
eq('each record appears once', new Set(recs.map(r => r.id)).size, recs.length);
eq('past due + not due yet = outstanding', get('overdue').value! + get('notdue').value!, 138033);
eq('12 open Performance Lab referrals', O.opportunityRecords(DATA, per).filter(r => r.type === 'referral').length, 12);
eq('referral list = Patient Journey list', O.opportunityRecords(DATA, per).filter(r => r.type === 'referral').map(r => r.refId).sort(), A.referralRows(DATA, per).filter(r => r.status === 'Open').map(r => r.id).sort());
eq('referral potential = 12 × ₹10,000', O.summariseOpportunities(O.opportunityRecords(DATA, per)).find(x => x.type === 'referral')!.value, 120000);
eq('free hours carry no rupee value', get('capacity').value, null);
ok('visits without an invoice really have none', recs.filter(r => r.type === 'unbilled').every(r => DATA.billingByVisit.get(r.refId) === null && DATA.appointments.find(a => a.id === r.refId)!.status === 'Attended'));
ok('missed visits made up within 7 days are left out', recs.filter(r => r.type === 'missed').length < A.appointmentSummary(DATA, nov).cancelled + A.appointmentSummary(DATA, nov).noShow);
ok('feed: one line per issue and department, with owner from that department', (() => { const m = O.managementOpportunities(DATA, nov); return new Set(m.map(x => x.id)).size === m.length && m.every(x => DATA.staffById.get(x.ownerId)!.departmentId === x.departmentId); })());
ok('feed records equal the report records', sum(O.managementOpportunities(DATA, nov), m => m.count) === recs.filter(r => r.type !== 'notdue').length);

console.log('\nGrowth planning');
const base = G.planningDefaults(DATA, nov, 'PER');
eq('defaults come from the data', [base.eligible, base.targetGap, base.programmeValue, base.slots, base.freeHoursPerMonth], [12, 170000, 10000, 10, 138]);
const c = G.conversionScenario(base);
eq('12 × 50% × ₹10,000 with 10 slots', [c.interested, c.starts, c.sales, c.contribution, c.gapLeft], [6, 6, 60000, 36000, 110000]);
const full = G.conversionScenario({ ...base, conversion: 1 });
eq('capacity limits the starts', [full.interested, full.starts, full.waiting, full.sales], [12, 10, 2, 100000]);
ok('capacity limit gives a warning', full.warnings.length === 1 && full.warnings[0].includes('2 interested patients'));
ok('too few staff hours gives a warning', G.conversionScenario({ ...base, conversion: 1, slots: 12, sessionsPerProgramme: 20 }).warnings.some(w => w.includes('staff hours')));
eq('zero and bad input are safe', [G.conversionScenario({ ...base, eligible: 0 }).sales, G.conversionScenario({ ...base, programmeValue: NaN, conversion: NaN }).sales, G.conversionScenario({ ...base, slots: -3 }).starts], [0, 0, 0]);
eq('gap never goes below zero', G.conversionScenario({ ...base, targetGap: 5000 }).gapLeft, 0);
eq('three cases use 25%, 50% and 75%', G.conversionCases(base).map(x => [x.conversion, x.result.starts]), [[0.25, 3], [0.5, 6], [0.75, 9]]);
const cap = { availableHours: 300, currentUtilisation: 0.54, targetUtilisation: 0.7, duration: 60, valuePerVisit: 2000, demand: 30, targetGap: 170000 };
const cr = G.capacityScenario(cap);
eq('300 h from 54% to 70% = 48 extra visits, 30 filled', [cr.extraVisits, cr.filled, cr.unfilled, cr.sales, cr.reachedUtilisation], [48, 30, 18, 60000, 0.64]);
eq('demand above capacity is limited', [G.capacityScenario({ ...cap, demand: 60 }).filled, G.capacityScenario({ ...cap, demand: 60 }).unmet], [48, 12]);
eq('target below current gives nothing', G.capacityScenario({ ...cap, targetUtilisation: 0.5 }).extraVisits, 0);

console.log('\nRevenue, costs and collection');
eq('average per patient', R.revenuePerPatient(DATA, nov), { patients: new Set(A.scopedInvoices(DATA, nov).map(i => i.clientId)).size, value: 1380000 / new Set(A.scopedInvoices(DATA, nov).map(i => i.clientId)).size });
for (const dim of ['service', 'staff'] as const) eq(`revenue by ${dim} totals ₹13.80L`, sum(R.revenueMix(DATA, nov, dim), r => r.revenue), 1380000);
ok('row detail adds up to the row', (['service', 'staff', 'test', 'equipment'] as const).every(dim => R.revenueMix(DATA, nov, dim).every(r => sum(R.revenueMixInvoices(DATA, nov, dim, r.key), i => i.part) === r.revenue)));
eq('direct + shared = allocated costs', (() => { const x = R.costBreakdown(DATA, per); return [x.direct + x.shared, x.total]; })(), [260000, 260000]);
eq('collection states add up', sum(R.collectionRows(DATA, nov), r => r.balance), 138033);

console.log('\nLifecycle, retention and acquisition');
const st = (s: Scope, ch: string | null = null) => Object.fromEntries(L.lifecycleStages(DATA, s, ch).map(x => [x.id, x.clientIds.length]));
eq('active and finished match the main report', [st(nov)['active'], st(nov)['completed'], st(per)['transition']], [128, 20, 8]);
ok('channel filter only shows patients of that channel', L.lifecycleStages(DATA, nov, 'Website').every(x => x.clientIds.every(id => L.firstChannel(DATA).get(id) === 'Website')));
const ret = L.retention(DATA, nov);
eq('stop reasons add up to stopped programmes', sum(ret.reasons, r => r.count), ret.discontinued);
eq('returning is unknown in the first month', L.retention(DATA, S('2026-10')).returningRate, null);
const acq = L.acquisition(DATA, nov), at = L.acquisitionTotals(acq);
eq('enquiries and converted match the main report', [at.enquiries, at.converted], [108, 72]);
eq('cost per new patient = spend ÷ converted', at.cost, at.spend / 72);
ok('realised value is never more than billed', at.realised <= 1380000);
eq('patient list holds the same 12 referrals', L.patientOpportunities(DATA, per, []).filter(r => r.kind === 'Referral').length, 12);

console.log('\nPeople and capacity');
const cards = P.scorecards(DATA, nov, DATA.actions);
eq('four roles with their own measures', P.ROLES.map(r => new Set(cards.filter(x => x.role === r.id).map(x => x.kpis.map(k => k.key).join())).size), [1, 1, 1, 1]);
eq('18 employees, 3 reception, 6 managers', [cards.filter(x => x.role === 'Physiotherapist' || x.role === 'Performance coach').length, cards.filter(x => x.role === 'Reception').length, cards.filter(x => x.role === 'Manager').length], [18, 3, 6]);
for (const kind of ['staff', 'room', 'equipment'] as const) {
  const cells = P.hoursByDay(DATA, nov, kind), t = kind === 'staff' ? A.staffUtilTotals(DATA, nov) : A.utilisationTotals(A.resourceUtilisation(DATA, nov, kind));
  eq(`${kind} weekday hours match the monthly totals`, [sum(cells, x => x.available) * 60, sum(cells, x => x.used) * 60], [t.availableMinutes, t.attendedMinutes]);
  ok(`${kind} use never exceeds open hours`, cells.every(x => x.used <= x.available));
}
const busy = P.hoursByDay(DATA, nov, 'staff')[1], cell = P.hoursDetail(DATA, nov, 'staff', busy.day, busy.hour);
eq('cell detail matches the cell', [cell.visits.length, sum(cell.resources, r => r.available)], [busy.used, busy.available]);

for (const x of P.byWeekday(P.hoursByDay(DATA, nov, 'staff'))) { const all = P.hoursDetail(DATA, nov, 'staff', x.day, null); eq(`${x.name}: visits and hours behind the bar match`, [sum(all.visits, v => v.durationMinutes / 60), sum(all.resources, r => r.available), x.used + x.free], [x.used, x.available, x.available]); }

console.log('\nToday’s Priorities');
const dec = B.todaysDecisions(DATA, nov, DATA.actions);
eq('three decisions, the late action first', [dec.length, dec[0].action?.id], [3, 'ACT-0002']);
ok('each decision has a person', dec.every(x => DATA.staffById.has(x.personId)));
ok('opportunities shown are not assigned yet', dec.every(x => x.action || !O.actionsForOpportunity(x.opportunity!, DATA.actions).whole));
ok('no more than three decisions in any selection', ALL.every(s => B.todaysDecisions(DATA, s, DATA.actions).length <= 3));

console.log('\nPerformance Lab');
const lab = LAB.labSummary(DATA, nov);
eq('lab revenue = department revenue', lab.assessmentRevenue + lab.otherRevenue, 280000);
eq('tests match the assessment report', lab.tests, A.assessmentRows(DATA, per).length);
ok('every series keeps one unit', LAB.labAthletes(DATA, nov).every(a => LAB.athleteSeries(DATA, a.clientId).every(x => new Set(x.points.map(p => p.unit)).size === 1)));
ok('device tests linked to an assessment share patient, date and source', DATA.x.deviceTests.filter(t => t.assessmentId).every(t => { const a = DATA.assessments.find(x => x.id === t.assessmentId)!; return a.clientId === t.clientId && a.date === t.date && a.source === t.source; }));

console.log('\nBusiness Lens');
const IDS: LensQuestionId[] = ['attention', 'why', 'priorities', 'location', 'capacity', 'retention', 'whatif', 'collections'];
const answers = ALL.flatMap(s => IDS.map(id => answerQuestion(DATA, s, id, [])));
ok(`${answers.length} answers: no invalid values`, answers.every(a => !/NaN|undefined|Infinity/.test(JSON.stringify(a))));
ok('an answer always has evidence links; otherwise it says it cannot answer', answers.every(a => (a.canAnswer ? a.summary.length > 10 : a.metrics.length === 0 && a.summary.length > 10)));
ok('the lens follows the filters', answerQuestion(DATA, nov, 'attention', []).summary.includes('Performance Lab') && !answerQuestion(DATA, per, 'attention', []).canAnswer);
ok('it does not claim a cause', !answers.some(a => /\b(because of|caused by|due to|led to)\b/i.test(JSON.stringify(a))));
eq('typed questions', ['Why is Performance Lab below target?', 'where do we have spare capacity', 'what if we convert more referrals', 'who owes us money, unpaid bills?', 'forecast next month', 'diagnose this injury', 'hi', 'which opportunity should we do first', 'best unit'].map(matchQuestion), ['why', 'capacity', 'whatif', 'collections', null, null, null, 'priorities', 'location']);
eq('unknown question is refused', unanswered('x').canAnswer, false);

console.log('\nActions');
const store = new ActionStore();
eq('sample actions', store.counts(), { open: 2, inProgress: 1, completed: 1, cancelled: 1, overdue: 1, active: 3, total: 5 });
const input = { title: 'Follow up open referrals', departmentId: 'PER' as const, locationId: 'L4', assigneeId: 'S-PER-L4', dueDate: '2026-12-03', priority: 'High' as const, clientId: null, referralId: null, notes: '', opportunityId: 'referral:PER' };
const a1 = store.create(input);
eq('same opportunity cannot be assigned twice', store.validate(input).ok, false);
eq('one patient inside it can still have an own action', store.validate({ ...input, clientId: 'PQ-1002', referralId: 'REF-0002' }).ok, true);
eq('feed finds the action', O.actionsForOpportunity({ id: 'referral:PER' }, store.actions()).whole?.id, a1.id);
store.advance(a1.id); store.advance(a1.id, 'Called all 12 patients');
eq('completion note is saved', [store.byId(a1.id)!.status, store.byId(a1.id)!.completionNotes], ['Completed', 'Called all 12 patients']);
eq('completing changes no source record', [A.referralSummary(DATA, per).open, A.finance(DATA, nov).outstanding], [12, 138033]);
const a2 = store.create(input); store.cancel(a2.id, 'Not needed');
eq('cancelled keeps its history', [store.byId(a2.id)!.status, store.byId(a2.id)!.history.length], ['Cancelled', 2]);
eq('a finished or cancelled action cannot move again', [store.advance(a2.id)!.status, store.cancel(a1.id)!.status], ['Cancelled', 'Completed']);
store.reset();
eq('reset restores the samples', store.actions().length, 5);

if (process.argv.includes('--show')) {
  console.log('\n--- sample text ---');
  console.log(JSON.stringify(sums.map(x => [x.type, x.count, x.value, x.hours])));
  console.log(O.managementOpportunities(DATA, nov).map(m => `${m.priority} | ${m.title} | ${m.evidence} | ${m.value}`).join('\n'));
  console.log(JSON.stringify(B.executiveSummary(DATA, nov), (k, v) => (k === 'query' || k === 'link' || k === 'linkLabel' ? undefined : v), 1));
  console.log(JSON.stringify(B.businessOutlook(DATA, nov, DATA.actions), (k, v) => (k === 'query' || k === 'link' ? undefined : v), 1));
  console.log(JSON.stringify([st(nov), ret, acq], null, 0));
  console.log(cards.map(x => `${x.name}: ${x.kpis.map(k => `${k.key} ${k.value === null ? '-' : Math.round(k.value * 100) / 100} ${k.state}`).join(', ')}`).join('\n'));
  console.log(P.hoursByDay(DATA, per, 'staff').map(x => `${P.DAYS[x.day].slice(0, 3)}${x.hour} ${x.used}/${x.available}`).join(' '));
  for (const id of IDS) console.log(JSON.stringify(answerQuestion(DATA, nov, id, DATA.actions), (k, v) => (k === 'query' || k === 'link' ? undefined : v)));
  console.log(B.briefText(DATA, nov, DATA.actions, 'All locations'));
}
console.log('\nPartner preview');
const partner = partnerSummary(DATA);
eq('registered athletes', partner.registered, DATA.x.partnerConsents.length);
ok('only athletes who agreed are counted as screened', partner.screened <= partner.consented);
ok('no average from fewer than five athletes', partner.progress.every(m => m.athletes >= 5));
ok('no patient is named', !/PQ-\d|Demo Patient/.test(JSON.stringify(partner)));

console.log('\nRevenue detail');
for (const dim of ['service', 'staff'] as const) eq(`by ${dim} adds up to billed revenue`, R.revenueMix(DATA, nov, dim).reduce((a, x) => a + x.revenue, 0), A.finance(DATA, nov).revenue);

console.log('\nLead board');
const E0 = F.emptyState(), both = S('2026-10..2026-11'), leads = F.leadRows(DATA, nov, E0), stages = F.leadsByStage(leads);
eq('November leads in the reports match the lead report', leads.filter(l => l.inReports).length, A.leadSummary(DATA, nov).total);
eq('package sold is the converted leads', stages.sold.length, A.leadSummary(DATA, nov).converted);
eq('people by stage', F.LEAD_STAGES.map(s => stages[s.id].length), [7, 18, 9, 72, 9]);
ok('every booked assessment has a planned visit', stages.assessment.every(l => l.visit?.status === 'Booked'));
ok('late follow-ups come first', stages.contacted.slice(0, 9).every(l => l.late) && !stages.contacted[9].late);
eq('enquiries of 30 Nov are not in October', F.leadRows(DATA, S('2026-10'), E0).filter(l => !l.inReports).length, 0);
const desk = new FrontDeskStore();
const find = (id: string) => F.leadRows(DATA, both, desk.state()).find(l => l.id === id)!;
eq('an empty enquiry is refused', Object.keys(desk.checkEnquiry({ name: ' ', phone: '123', departmentId: 'PHY', locationId: 'L1', source: '', nextDate: null, note: '' })), ['name', 'phone', 'source']);
const fresh = desk.addEnquiry({ name: 'Test Person', phone: '00000 99999', departmentId: 'PHY', locationId: 'L1', source: 'Email', nextDate: null, note: '' });
eq('a new enquiry gets the next number and the first stage', [fresh.id, find(fresh.id).stage], ['ENQ-0008', 'new']);
ok('the same mobile is not added twice', !!desk.checkEnquiry({ name: 'Again', phone: '0000099999', departmentId: 'PHY', locationId: 'L1', source: 'Email', nextDate: null, note: '' }).phone);

console.log('\nAppointment board');
const board = (date: string, by: F.BoardBy = 'staff', s = nov) => F.dayBoard(DATA, s, desk.state(), date, by);
for (const day of ['2026-11-27', '2026-11-29', '2026-10-07']) for (const by of ['staff', 'room'] as const) {
  const b = board(day, by), real = DATA.appointments.filter(a => a.date === day);
  eq(`${day} by ${by}: every recorded visit is shown once`, [b.attended, b.noShow, b.cancelled], ['Attended', 'No-show', 'Cancelled'].map(x => real.filter(a => a.status === x).length));
}
const today = board(F.TODAY);
eq('today: every visit of the diary is shown', today.booked, DATA.x.todayVisits.length);
ok('today: the 9:00 hour can no longer be booked', !!F.hourTaken(DATA, desk.state(), { staffId: '', roomId: '', clientId: null }, F.TODAY, 9) && today.sites.every(x => x.rows.every(y => y.cells.every(c => !c.open || c.hour > 9))));
ok('a day before the records is empty, not an error', board('2019-03-05').closed && board('2026-09-30').closed);
eq('a day years ahead is open for booking', board('2028-02-29').free, DATA.staff.length * 12);
ok('bookings start from 8:00 to 19:00', F.HOURS[0] === 8 && F.HOURS.at(-1) === 19 && F.plannedVisits(DATA, desk.state()).every(v => F.HOURS.includes(v.startHour)) && new Set(F.plannedVisits(DATA, desk.state()).map(v => v.startHour)).size === 12);
eq('past days keep the recorded hours', [...new Set(board('2026-11-27').sites.flatMap(x => x.rows.flatMap(y => y.cells.filter(c => c.visits.length).map(c => c.hour))))].sort((a, b) => a - b), [9, 10, 11, 12]);
eq('dates are checked', ['2028-02-29', '2027-02-29', '2026-13-01', '', 'x'].map(F.isDate), [true, false, false, false, false]);
eq('4 Dec shows the hour booked twice', board('2026-12-04').clashes, 1);
const free0 = board('2026-12-01').free, want = { name: 'Test Person', clientId: null, leadId: fresh.id, departmentId: 'PHY' as const, staffId: 'S-PHY-L1', roomId: 'ROOM-PHY-L1', date: '2026-12-01', startHour: 11, purpose: 'Assessment' };
ok('a taken hour is refused', !!F.checkBooking(DATA, desk.state(), { ...want, startHour: 9 }).startHour);
ok('a past date is refused', !!F.checkBooking(DATA, desk.state(), { ...want, date: '2026-11-27' }).date);
eq('a date next year is accepted', F.checkBooking(DATA, desk.state(), { ...want, date: '2027-06-15' }), {});
ok('a room at another site is refused', !!F.checkBooking(DATA, desk.state(), { ...want, roomId: 'ROOM-PHY-L4' }).roomId);
const visit = desk.book(want, find(fresh.id));
eq('booking moves the lead and fills one hour', [find(fresh.id).stage, find(fresh.id).visit?.id, free0 - board('2026-12-01').free], ['assessment', visit.id, 1]);
ok('the same hour cannot be booked again', !!F.checkBooking(DATA, desk.state(), { ...want, leadId: null }).startHour);
const moved = desk.book({ ...want, date: '2026-12-02', startHour: 13 }, null, visit);
eq('moving keeps the visit and frees the old hour', [moved.id, moved.date, moved.startHour, board('2026-12-01').free], [visit.id, '2026-12-02', 13, free0]);
desk.cancelVisit(moved, find(fresh.id));
eq('cancelling sends the lead back to contacted', [find(fresh.id).stage, find(fresh.id).nextDate], ['contacted', '2026-11-30']);
const sold = stages.sold[0];
desk.setLead(sold, { stage: 'lost' });
eq('a lead converted in the records cannot be changed', find(sold.id).stage, 'sold');
const missed = () => F.missedAppointments(DATA, nov, desk.state()), all0 = missed();
eq('every recorded no-show is on the missed list', all0.length, DATA.appointments.filter(x => x.status === 'No-show').length);
ok('latest first, and cancelled visits are not on it', all0.every((m, i) => !i || m.visit.date <= all0[i - 1].visit.date) && all0.every(m => m.visit.status === 'No-show'));
const one = all0[0].visit, red = () => board(one.date).noShow, red0 = red();
desk.mark(one, 'Attended');
eq('marking as attended takes it off the list and off the red on the board', [missed().length, red(), F.findVisit(DATA, desk.state(), one.id)?.status], [all0.length - 1, red0 - 1, 'Attended']);
eq('the report still follows the record', DATA.appointments.find(x => x.id === one.id)?.status, 'No-show');
desk.mark(one, null);
eq('undo brings it back', [missed().length, red()], [all0.length, red0]);
const now = F.plannedVisits(DATA, desk.state()).filter(v => v.date === F.TODAY && v.status === 'Booked'), soon = F.plannedVisits(DATA, desk.state()).find(v => v.date > F.TODAY)!;
ok('a visit of today can be marked, a later one cannot', now.length > 0 && now.every(v => F.visitOptions(v).attend) && !F.visitOptions(soon).attend && !F.visitOptions(soon).miss);
desk.mark(now[0], 'No-show');
eq('"did not come" puts a visit of today on the missed list', missed()[0].visit.id, now[0].id);
eq('reports do not change', A.leadSummary(DATA, nov).total, leads.filter(l => l.inReports).length);
desk.reset();
eq('reset removes everything', desk.state(), F.emptyState());

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
