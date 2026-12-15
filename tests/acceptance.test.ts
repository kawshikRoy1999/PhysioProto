/**
 * Data-level acceptance checks (AC01–AC10 numeric oracles, action workflow, CSV).
 * Run: npm run test:data   (bundled with esbuild, executed in Node — no browser needed)
 * `expectedDefault` / `expectedPerformanceLab` are used here only, never for rendering.
 */
import { DATA } from '../src/app/core/data/dataset';
import { buildScope } from '../src/app/core/selectors/scope';
import * as A from '../src/app/core/selectors/analytics';
import { ActionStore } from '../src/app/core/state/action-store.service';
import { toCsv } from '../src/app/core/utils/csv';
import { formatLakh, formatPct, formatINR } from '../src/app/core/utils/format';

let pass = 0, fail = 0;
function eq(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) pass++; else fail++;
  console.log(`${ok ? '  ✔' : '  ✘'} ${label}: ${JSON.stringify(actual)}${ok ? '' : `  (expected ${JSON.stringify(expected)})`}`);
}
const S = (period: string, location = 'all', department = 'all') => buildScope(DATA, { period, location, department }).scope;

function oracle(name: string, s: ReturnType<typeof S>, e: typeof DATA.expectedDefault) {
  console.log(`\n${name}`);
  const f = A.finance(DATA, s), ap = A.appointmentSummary(DATA, s), u = A.staffUtilTotals(DATA, s);
  const r = A.referralSummary(DATA, s), l = A.leadSummary(DATA, s), p = A.programmeSummary(DATA, s);
  eq('revenue', f.revenue, e.revenue); eq('target', f.target, e.target); eq('expenses', f.expenses, e.expenses);
  eq('outstanding', f.outstanding, e.outstanding); eq('activeClients', A.activeClients(DATA, s).length, e.activeClients);
  eq('attendedMinutes', u.attendedMinutes, e.attendedMinutes); eq('availableMinutes', u.availableMinutes, e.availableMinutes);
  eq('appointments', ap.total, e.appointments); eq('attended', ap.attended, e.attended); eq('cancelled', ap.cancelled, e.cancelled); eq('noShow', ap.noShow, e.noShow);
  eq('eligible', r.eligible, e.eligible); eq('convertedReferrals', r.converted, e.convertedReferrals); eq('openReferrals', r.open, e.openReferrals);
  eq('leads', l.total, e.leads); eq('convertedLeads', l.converted, e.convertedLeads);
  eq('completedProgrammes', p.completed, e.completedProgrammes); eq('discontinuedProgrammes', p.discontinued, e.discontinuedProgrammes);
}

console.log(`Dataset validation issues: ${DATA.validation.length}`);
eq('no FK / duplicate issues', DATA.validation, []);

// AC01 — default scope
const nov = S('2026-11');
oracle('AC01 expectedDefault (Nov, all)', nov, DATA.expectedDefault);
const f = A.finance(DATA, nov);
eq('AC01 revenue card', formatLakh(f.revenue), '₹13.80L');
eq('AC01 profit card', `${formatLakh(f.profit)} / ${formatPct(f.margin)}`, '₹3.45L / 25%');
eq('AC01 outstanding', formatINR(f.outstanding), '₹1,38,033');
eq('AC01 target achievement', formatPct(f.achievement), '81.2%');
eq('AC01 lead conversion', formatPct(A.leadSummary(DATA, nov).rate), '66.7%');
eq('AC01 staff utilisation', formatPct(A.staffUtilTotals(DATA, nov).utilisation), '72%');

// AC02 — revenue report reconciles; October switch
const invTotal = A.scopedInvoices(DATA, nov).reduce((a, i) => a + i.netAmount, 0);
const deptTotal = A.departmentRows(DATA, nov).reduce((a, d) => a + d.revenue, 0);
const locTotal = A.locationRows(DATA, nov).reduce((a, d) => a + d.revenue, 0);
console.log('\nAC02 revenue report');
eq('invoice rows sum', invTotal, 1380000); eq('department groups sum', deptTotal, 1380000); eq('location groups sum', locTotal, 1380000);
eq('October revenue', formatLakh(A.finance(DATA, S('2026-10')).revenue), '₹12.42L');
eq('back to November', formatLakh(A.finance(DATA, S('2026-11')).revenue), '₹13.80L');

// AC03 — Performance Lab
const per = S('2026-11', 'all', 'PER');
oracle('AC03 expectedPerformanceLab (Nov, all, PER)', per, DATA.expectedPerformanceLab);
const pf = A.finance(DATA, per);
eq('PER revenue/target', [formatLakh(pf.revenue), formatLakh(pf.target)], ['₹2.80L', '₹4.50L']);
eq('PER shortfall', formatLakh(pf.gap), '₹1.70L'); eq('PER profit', formatINR(pf.profit), '₹20,000');
eq('PER achievement', formatPct(pf.achievement), '62.2%'); eq('PER utilisation', formatPct(A.staffUtilTotals(DATA, per).utilisation), '54%');
const dashAlerts = A.alerts(DATA, nov, { lakh: n => formatLakh(n), pct: formatPct }).map(a => a.id);
eq('dashboard alerts', dashAlerts, ['rev-PER', 'util-PER', 'util-REC', 'ref-open', 'prog-disc']);

// AC04 — referral table
console.log('\nAC04 referrals');
const perRows = A.referralRows(DATA, per);
const open = perRows.filter(r => r.status === 'Open').sort((a, b) => a.clientId.localeCompare(b.clientId));
eq('open rows', open.length, 12); eq('distinct open clients', new Set(open.map(r => r.clientId)).size, 12);
eq('first row is hero', open[0].clientId, 'PQ-1001');
eq('converted rows', perRows.filter(r => r.status === 'Converted').length, 8); eq('all eligible', perRows.length, 20);
eq('search "rahul"', open.filter(r => `${r.clientId} ${r.clientName}`.toLowerCase().includes('rahul')).length, 1);

// AC05 — hero client
console.log('\nAC05 client 360');
const prof = A.clientProfile(DATA, 'PQ-1001', DATA.actions)!;
eq('attended visits', prof.appointments.filter(a => a.status === 'Attended').map(a => a.date).sort(), ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04']);
eq('programme', prof.programmes.map(p => `${p.status} ${p.endDate}`), ['Completed 2026-11-06']);
eq('referral', prof.referrals.map(r => `${r.id} ${r.originDepartmentId}/${r.originLocationId}→${r.departmentId}/${r.locationId} ${r.status}`), ['REF-0001 PHY/L1→PER/L2 Open']);
eq('invoice', prof.invoices.map(i => [i.id, i.netAmount, i.paidByPeriodEnd, i.netAmount - i.paidByPeriodEnd]), [['INV-0055', 68889, 62000, 6889]]);
eq('assessment changes', prof.comparisons.map(c => `${c.source}:${c.change}`).sort(), ['OVR:7', 'VALD:9', 'VO2 Master:3']);

// AC06/AC07 — action workflow
console.log('\nAC06/AC07 actions');
const store = new ActionStore();
const SEED = ['ACT-0001', 'ACT-0002', 'ACT-0003', 'ACT-0004', 'ACT-0005'];
eq('seed actions (one original + four V2 samples)', store.actions().map(a => a.id), SEED);
const hero = { title: 'Arrange Performance Lab consultation', departmentId: 'PER' as const, locationId: 'L2', assigneeId: 'S-PER-L2', dueDate: '2026-12-03', priority: 'High' as const, clientId: 'PQ-1001', referralId: 'REF-0001', notes: '' };
eq('validation rejects past due date', store.validate({ ...hero, dueDate: '2026-11-01' }).ok, false);
eq('validation rejects wrong-dept assignee', store.validate({ ...hero, assigneeId: 'S-PHY-L1' }).ok, false);
eq('validation rejects blank title', store.validate({ ...hero, title: '   ' }).ok, false);
const created = store.create(hero);
eq('created id / assignee', [created.id, DATA.staffById.get(created.assigneeId)!.name, created.status], ['ACT-0006', 'Priya Mehta', 'Open']);
eq('duplicate blocked', store.validate(hero).ok, false);
eq('existing action offered', store.activeForReferral('REF-0001')?.id, 'ACT-0006');
store.advance(created.id); eq('→ In progress', store.byId(created.id)!.status, 'In progress');
store.advance(created.id); eq('→ Completed', store.byId(created.id)!.status, 'Completed');
eq('history entries', store.byId(created.id)!.history.length, 3);
eq('12 open referrals unchanged', A.referralSummary(DATA, per).open, 12);
store.reset(); eq('reset restores seed', store.actions().map(a => a.id), SEED);

// AC08 — utilisation
console.log('\nAC08 utilisation (PER)');
const st = A.utilisationTotals(A.staffUtilisation(DATA, per));
const rm = A.utilisationTotals(A.resourceUtilisation(DATA, per, 'room'));
const eqp = A.utilisationTotals(A.resourceUtilisation(DATA, per, 'equipment'));
eq('staff hours', [st.attendedMinutes / 60, st.availableMinutes / 60, formatPct(st.utilisation)], [162, 300, '54%']);
eq('room hours', [rm.attendedMinutes / 60, rm.availableMinutes / 60, formatPct(rm.utilisation)], [162, 360, '45%']);
eq('equipment hours', [eqp.attendedMinutes / 60, eqp.availableMinutes / 60, formatPct(eqp.utilisation)], [162, 300, '54%']);
const staffRows = A.staffUtilisation(DATA, per);
eq('three PER staff 100/54 h', staffRows.map(r => [r.staffId, r.availableMinutes / 60, r.attendedMinutes / 60]), [['S-PER-L2', 100, 54], ['S-PER-L4', 100, 54], ['S-PER-L6', 100, 54]]);
eq('staff revenue sums to PER revenue', staffRows.reduce((a, r) => a + r.revenue, 0), 280000);
eq('equipment-free dept has no equipment rows', A.resourceUtilisation(DATA, S('2026-11', 'all', 'PHY'), 'equipment').length, 0);

// AC09 — L2 + PER
console.log('\nAC09 L2 + PER');
const l2 = A.referralRows(DATA, S('2026-11', 'L2', 'PER'));
eq('eligible/converted/open', [l2.length, l2.filter(r => r.status === 'Converted').length, l2.filter(r => r.status === 'Open').length], [7, 3, 4]);
eq('no L4 rows', l2.some(r => r.locationId !== 'L2'), false);

// AC10 — Oct–Nov
console.log('\nAC10 Oct–Nov combined');
const both = S('2026-10..2026-11');
const rb = A.referralSummary(DATA, both);
eq('eligible/converted/open', [rb.eligible, rb.converted, rb.open], [32, 14, 18]);
const oct = S('2026-10');
eq('October referrals', [A.referralSummary(DATA, oct).eligible, A.referralSummary(DATA, oct).converted, A.referralSummary(DATA, oct).open], [12, 6, 6]);
const acBoth = A.activeClients(DATA, both).length, acSum = A.activeClients(DATA, oct).length + A.activeClients(DATA, nov).length;
eq('active clients recomputed (distinct ≤ monthly sum)', acBoth <= acSum && acBoth > 0, true);
const ub = A.staffUtilTotals(DATA, both);
const uo = A.staffUtilTotals(DATA, oct), un = A.staffUtilTotals(DATA, nov);
eq('weighted utilisation', ub.utilisation, (uo.attendedMinutes + un.attendedMinutes) / (uo.availableMinutes + un.availableMinutes));
eq('combined revenue', A.finance(DATA, both).revenue, A.finance(DATA, oct).revenue + A.finance(DATA, nov).revenue);

// Scope safety
console.log('\nAC12 invalid scope');
const bad = buildScope(DATA, { period: '2031-01', location: 'ZZ', department: 'XYZ' });
eq('falls back to defaults', [bad.scope.period, bad.scope.location, bad.scope.department], ['2026-11', 'all', 'all']);
eq('reports invalid values', bad.invalid.length, 3);
eq('collaboration expands', buildScope(DATA, { location: 'collab' }).scope.locationIds, ['L5', 'L6']);

// CSV
console.log('\nAC11 CSV');
const csv = toCsv(A.scopedInvoices(DATA, nov), [{ header: 'Invoice', value: r => r.id }, { header: 'Net amount (INR)', value: r => r.netAmount }]);
const lines = csv.trim().split('\r\n');
eq('header + all filtered rows', lines.length, A.scopedInvoices(DATA, nov).length + 1);
eq('exported total reconciles', lines.slice(1).reduce((a, l) => a + Number(l.split(',')[1]), 0), 1380000);
eq('escaping', toCsv([{ a: 'x, "y"' }], [{ header: 'A', value: r => r.a }]).split('\r\n')[1], '"x, ""y"""');

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
