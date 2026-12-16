/**
 * Builds src/app/core/data/mock-data-v2.json from the original synthetic dataset (mock-data.json).
 *   npm run data
 * The original file is read, checked against its own expected totals and NEVER changed.
 * Everything here is synthetic, deterministic (no randomness, no clock) and linked by existing IDs.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const SRC = 'src/app/core/data/mock-data.json', OUT = 'src/app/core/data/mock-data-v2.json';
const d = JSON.parse(readFileSync(SRC, 'utf8'));
const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
const pad = (n, l = 4) => String(n).padStart(l, '0');
const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const REF = d.meta.referenceDate;

/* ---------- 1. Check the original before extending it ---------- */
const nov = x => x.startsWith('2026-11');
const check = (label, got, want) => {
  if (got !== want) { console.error(`Original dataset check failed: ${label} is ${got}, expected ${want}`); process.exit(1); }
};
const E = d.expectedDefault, novInv = d.invoices.filter(i => nov(i.date));
check('revenue', sum(novInv, i => i.netAmount), E.revenue);
check('outstanding', sum(novInv, i => i.netAmount - i.paidByPeriodEnd), E.outstanding);
check('target', sum(d.targets.filter(t => nov(t.month)), t => t.amount), E.target);
check('expenses', sum(d.expenses.filter(t => nov(t.month)), t => t.amount), E.expenses);
check('attended', d.appointments.filter(a => nov(a.date) && a.status === 'Attended').length, E.attended);
check('open referrals', d.referrals.filter(r => nov(r.eligibleDate) && !r.convertedDate).length, E.openReferrals);

/* ---------- 2. Service catalogue (illustrative list prices) ---------- */
const svc = (id, departmentId, name, kind, listPrice, deviceSource = null) => ({ id, departmentId, name, kind, listPrice, deviceSource });
const services = [
  svc('PHY-SES', 'PHY', 'Physiotherapy session', 'Session', 1200),
  svc('PHY-ASM', 'PHY', 'Initial physiotherapy assessment', 'Assessment', 1500),
  svc('PHY-PRG', 'PHY', 'Rehabilitation programme', 'Programme', 12000),
  svc('PER-SES', 'PER', 'Performance consultation', 'Session', 2000),
  svc('PER-VALD', 'PER', 'Strength and force testing', 'Assessment', 2500, 'VALD'),
  svc('PER-VO2', 'PER', 'Aerobic capacity testing', 'Assessment', 3500, 'VO2 Master'),
  svc('PER-OVR', 'PER', 'Velocity and power testing', 'Assessment', 2000, 'OVR'),
  svc('PER-PRG', 'PER', 'Performance programme', 'Programme', 10000),
  svc('SNC-SES', 'SNC', 'Strength coaching session', 'Session', 900),
  svc('SNC-PRG', 'SNC', 'Strength & conditioning block', 'Programme', 9000),
  svc('REC-SES', 'REC', 'Recovery session', 'Session', 1000),
  svc('REC-PRG', 'REC', 'Recovery pack', 'Programme', 8000),
  svc('BIO-SES', 'BIO', 'Movement review session', 'Session', 1800),
  svc('BIO-ASM', 'BIO', 'Gait analysis', 'Assessment', 3000),
  svc('BIO-PRG', 'BIO', 'Gait retraining programme', 'Programme', 9500),
  svc('REH-SES', 'REH', 'Specialised rehabilitation session', 'Session', 1400),
  svc('REH-PRG', 'REH', 'Specialised rehabilitation programme', 'Programme', 12000),
];
const svcById = Object.fromEntries(services.map(s => [s.id, s]));

/* ---------- 3. Invoice lines: what each invoice was for (lines add up to the invoice) ---------- */
const MIX = {
  PHY: [['PHY-PRG', 55], ['PHY-SES', 35], ['PHY-ASM', 10]],
  PER: [['PER-PRG', 36], ['PER-VALD', 26], ['PER-VO2', 22], ['PER-OVR', 16]],
  SNC: [['SNC-PRG', 65], ['SNC-SES', 35]],
  REC: [['REC-PRG', 45], ['REC-SES', 55]],
  BIO: [['BIO-ASM', 50], ['BIO-PRG', 30], ['BIO-SES', 20]],
  REH: [['REH-PRG', 70], ['REH-SES', 30]],
};
const HAS_EQUIPMENT = new Set(['PER', 'BIO']);
const invoiceLines = [];
d.invoices.forEach((inv, n) => {
  const mix = MIX[inv.departmentId].map(([s, w], i) => [s, w + ((n + i) % 3 - 1) * 4]);
  const total = sum(mix, m => m[1]);
  let left = inv.netAmount;
  mix.forEach(([serviceId, w], i) => {
    const amount = i === mix.length - 1 ? left : Math.round((inv.netAmount * w) / total / 10) * 10;
    left -= amount;
    invoiceLines.push({
      id: `LIN-${pad(invoiceLines.length + 1)}`, invoiceId: inv.id, serviceId, amount,
      equipmentId: svcById[serviceId].kind === 'Assessment' && HAS_EQUIPMENT.has(inv.departmentId) ? `EQ-${inv.departmentId}-${inv.locationId}` : null,
    });
  });
});

/* ---------- 4. Shared-cost split: every unit has 120 room hours a month, so each carries the same share ---------- */
const costSplits = d.expenses.map(e => {
  const shared = e.month === '2026-11' ? 8000 : 7200;
  const staff = Math.round((e.amount - shared) * 0.82);
  return { expenseId: e.id, shared, staff, consumables: e.amount - shared - staff };
});

/* ---------- 5. Enrolments (packages) and the billing basis of every attended visit ---------- */
const attended = d.appointments.filter(a => a.status === 'Attended');
const key = r => `${r.clientId}|${r.departmentId}|${r.locationId}`;
const combos = new Map();
attended.forEach(a => combos.set(key(a), [...(combos.get(key(a)) ?? []), a]));
const stopped = new Set(d.programmes.filter(p => p.status === 'Discontinued').map(key));
const SIZES = [20, 24, 30, 36, 40];
const enrolments = [];
const enrolByKey = new Map();
let dueTurn = 0;
for (const [k, visits] of combos) {
  if (visits.length < 10 || stopped.has(k)) continue;
  const [clientId, departmentId, locationId] = k.split('|');
  const used = visits.length;
  const tight = SIZES.find(s => s >= used);
  const due = tight - used <= 2 && dueTurn++ % 4 === 0;
  const e = {
    id: `ENR-${pad(enrolments.length + 1)}`, clientId, departmentId, locationId,
    serviceId: services.find(s => s.departmentId === departmentId && s.kind === 'Programme').id,
    startDate: addDays(visits.map(v => v.date).sort()[0], -2),
    sessionsTotal: due ? tight : SIZES.find(s => s - used >= 4) ?? used + 6,
    expiryDate: due && enrolments.length % 2 ? '2026-12-09' : addDays('2027-01-12', (enrolments.length * 3) % 40),
    source: 'GritUp',
  };
  enrolments.push(e);
  enrolByKey.set(k, e.id);
}
const invBy = new Map(d.invoices.map(i => [`${key(i)}|${i.date.slice(0, 7)}`, i.id]));
const progBy = new Map(d.programmes.map(p => [key(p), p.id]));
const convertedRef = new Set(d.referrals.filter(r => r.convertedDate).map(key));
/** [appointmentId, basis]: enrolment, invoice or programme ID, "FREE" (agreed free consultation), or null = no invoice or package found. */
let refVisit = 0, packVisit = 0;
const visitBilling = attended.map(a => {
  const k = key(a);
  let basis = enrolByKey.get(k) ?? invBy.get(`${k}|${a.date.slice(0, 7)}`) ?? progBy.get(k) ?? null;
  if (!basis && convertedRef.has(k)) basis = refVisit++ % 3 === 2 ? 'FREE' : null; // first Performance Lab visit after a referral
  if (basis?.startsWith('ENR') && ++packVisit % 377 === 0) basis = null;            // a few visits the package register missed
  return [a.id, basis];
});

/* ---------- 6. Roster: the exact hours behind the monthly capacity (100 staff hours, 120 room hours) ---------- */
const HOURS = [9, 10, 11, 12, 13];
const roster = d.capacity.map(c => {
  const y = +c.month.slice(0, 4), m = +c.month.slice(5);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mask = Array.from({ length: days }, () => HOURS.map(() => 0));
  d.appointments.filter(a => a.staffId === c.staffId && a.date.startsWith(c.month)).forEach(a => { mask[+a.date.slice(8) - 1][a.startHour - 9] = 1; });
  const weekend = i => [0, 6].includes(new Date(Date.UTC(y, m - 1, i + 1)).getUTCDay());
  // Booked hours are always open. The rest open on weekdays first, late morning before early morning, then weekends.
  const order = [];
  for (const we of [false, true]) for (const h of [3, 2, 4, 1, 0]) for (let i = 0; i < days; i++) if (weekend(i) === we) order.push([i, h]);
  const fill = want => {
    let have = sum(mask, r => sum(r, x => x));
    for (const [i, h] of order) { if (have >= want) break; if (!mask[i][h]) { mask[i][h] = 1; have++; } }
    if (have !== want) throw new Error(`roster ${c.id}: ${have} of ${want}`);
    return mask.map(r => r.join('')).join(' ');
  };
  return { capacityId: c.id, staffId: c.staffId, month: c.month, staffHours: fill(c.staffAvailableMinutes / 60), roomHours: fill(c.roomAvailableMinutes / 60) };
});

/* ---------- 7. Marketing spend ---------- */
const SPEND = { Website: 2400, 'Walk-in': 900, Referral: 800 };
const WEIGHT = { PHY: 1.1, PER: 1.6, SNC: 1, REC: 0.8, BIO: 0.7, REH: 0.8 };
const marketingSpend = [];
for (const c of d.capacity) for (const channel of Object.keys(SPEND)) marketingSpend.push({
  id: `MKT-${pad(marketingSpend.length + 1)}`, month: c.month, departmentId: c.departmentId, locationId: c.locationId, channel,
  amount: Math.round((SPEND[channel] * WEIGHT[c.departmentId] * (c.month === '2026-10' ? 0.9 : 1)) / 10) * 10,
});

/* ---------- 8. Reception team, managers and enquiry handling (one row per lead) ---------- */
const reception = (n, locationIds) => ({ id: `T-REC-${n}`, name: `Demo Reception ${n}`, role: 'Reception', locationIds, departmentId: null, staffId: null });
const teamMembers = [
  reception(1, ['L1', 'L2', 'L3']), reception(2, ['L4']), reception(3, ['L5', 'L6']),
  ...d.departments.map((x, i) => x.id === 'PER'
    ? { id: 'T-MGR-PER', name: d.staff.find(s => s.id === 'S-PER-L2').name, role: 'Manager', locationIds: [], departmentId: 'PER', staffId: 'S-PER-L2' }
    : { id: `T-MGR-${x.id}`, name: `Demo Manager ${i + 1}`, role: 'Manager', locationIds: [], departmentId: x.id, staffId: null }),
];
const enquiries = d.leads.map((l, i) => ({
  leadId: l.id,
  handledBy: teamMembers.find(t => t.locationIds.includes(l.locationId)).id,
  responseMinutes: (l.locationId === 'L4' ? 34 : 12) + ((i * 37) % 48) + (l.converted ? 0 : 35 + ((i * 29) % 70)),
  followUpDue: i % 3 !== 0,
  followUpDone: i % 3 !== 0 && (l.converted || i % 4 !== 0),
  recordComplete: i % 11 !== 5,
}));

/* ---------- 9. Patient feedback ---------- */
const GOOD = ['Friendly and clear', 'Clear progress updates', 'Easy to book', 'Good coaching'];
const feedback = [];
for (const month of ['2026-10', '2026-11']) for (const s of d.staff) {
  const mine = [...new Set(attended.filter(a => a.staffId === s.id && a.date.startsWith(month)).map(a => a.clientId))];
  mine.slice(0, 5).forEach((clientId, i) => {
    const n = feedback.length;
    const score = Math.min(5, (s.departmentId === 'REC' ? 3 : 4) + (n % 3 === 0 ? 0 : 1) - (n % 11 === 4 ? 1 : 0));
    feedback.push({
      id: `FBK-${pad(n + 1)}`, clientId, staffId: s.id, departmentId: s.departmentId, locationId: s.locationId,
      date: `${month}-${pad(18 + i * 2, 2)}`, score, theme: score <= 3 ? ['Timings did not suit', 'Waiting time'][n % 2] : GOOD[n % 4],
    });
  });
}

/* ---------- 10. Discontinuation reasons, referral reviews, cross-service recommendations ---------- */
const REASONS = ['Moved away', 'Cost', 'Timings did not suit', null, 'Timings did not suit', 'Timings did not suit', null, 'Cost'];
const discontinuations = d.programmes.filter(p => p.status === 'Discontinued').map((p, i) => ({ programmeId: p.id, reason: REASONS[i % 8] }));
const staffAt = (dep, loc) => d.staff.find(s => s.departmentId === dep && s.locationId === loc)?.id ?? null;
const APPROVED = 'Practitioner approved', WAITING = 'Awaiting practitioner review';
const referralReviews = d.referrals.map((r, i) => {
  const open = !r.convertedDate, waiting = open && i % 4 === 2;
  return {
    referralId: r.id, review: waiting ? WAITING : APPROVED,
    reviewerId: waiting ? null : staffAt(r.originDepartmentId, r.originLocationId), reviewDate: waiting ? null : r.eligibleDate,
    followUp: !open ? 'Closed' : r.reason === 'Awaiting patient response' ? 'Contacted, waiting for reply' : r.reason === 'Follow-up overdue' ? 'Follow-up overdue' : 'Not contacted yet',
    lastContactDate: !open || r.reason === 'Consultation not scheduled' ? null : addDays(r.eligibleDate, r.reason === 'Follow-up overdue' ? 2 : 18),
  };
});
const PAIRS = [['SNC', 'PER'], ['PHY', 'REC'], ['BIO', 'SNC'], ['REH', 'SNC'], ['REC', 'PHY']];
const visited = new Set([...combos.keys()].map(k => k.split('|').slice(0, 2).join('|')));
const referred = new Set(d.referrals.map(r => `${r.clientId}|${r.departmentId}`));
const picked = new Set();
const recommendations = [];
for (let i = 0; i < 16; i++) {
  const [from, to] = PAIRS[i % PAIRS.length];
  const e = enrolments.find(x => x.departmentId === from && !picked.has(x.clientId) && !visited.has(`${x.clientId}|${to}`) && !referred.has(`${x.clientId}|${to}`));
  if (!e) continue;
  picked.add(e.clientId);
  const approved = i % 3 !== 1;
  recommendations.push({
    id: `RCM-${pad(recommendations.length + 1)}`, clientId: e.clientId, originDepartmentId: from, originLocationId: e.locationId, departmentId: to,
    locationId: staffAt(to, e.locationId) ? e.locationId : d.staff.find(s => s.departmentId === to).locationId,
    date: i % 4 === 3 ? `2026-10-${pad(12 + i, 2)}` : `2026-11-${pad(9 + i, 2)}`,
    review: approved ? APPROVED : WAITING, reviewerId: approved ? staffAt(from, e.locationId) : null,
  });
}

/* ---------- 11. Testing history: academy screenings and device detail ---------- */
const athletes = [...new Set(d.appointments.filter(a => a.locationId === 'L6').map(a => a.clientId))].sort();
const partnerConsents = athletes.map((clientId, i) => ({ clientId, partnerLocationId: 'L6', consent: i % 6 !== 5, date: '2026-09-28' }));
const assessments = [];
let an = Math.max(...d.assessments.map(a => +a.id.slice(4)));
athletes.filter(c => d.appointments.some(a => a.clientId === c && a.departmentId === 'PER')).forEach((clientId, i) => {
  for (const [date, t] of [['2026-10-13', 0], ['2026-11-10', 1]]) for (const [source, metric, v] of [['VALD', 'Illustrative strength index', 60 + i + t * (3 + (i % 3))], ['OVR', 'Illustrative movement index', 57 + i + t * 3]])
    assessments.push({ id: `ASS-${pad(++an)}`, clientId, date, source, metric, unit: 'points', value: v, departmentId: 'PER', locationId: 'L6' });
});
const deviceMetrics = [
  { source: 'VALD', metric: 'Countermovement jump height', unit: 'cm', typicalVariation: 1.5 },
  { source: 'VALD', metric: 'Mid-thigh pull peak force', unit: 'N', typicalVariation: 90 },
  { source: 'VALD', metric: 'Left–right force difference', unit: '%', typicalVariation: 2 },
  { source: 'VO2 Master', metric: 'Aerobic capacity (VO₂)', unit: 'mL/kg/min', typicalVariation: 1.5 },
  { source: 'VO2 Master', metric: 'Heart rate at threshold', unit: 'bpm', typicalVariation: 4 },
  { source: 'OVR', metric: 'Bar speed at 60 kg', unit: 'm/s', typicalVariation: 0.04 },
  { source: 'OVR', metric: 'Peak power', unit: 'W', typicalVariation: 60 },
];
const START = { 'Countermovement jump height': [29, 1, 0.9], 'Mid-thigh pull peak force': [1950, 85, 55], 'Left–right force difference': [12, -0.8, -0.9], 'Heart rate at threshold': [152, 2, 1], 'Bar speed at 60 kg': [0.62, 0.02, 0.015], 'Peak power': [2450, 110, 38] };
const DIGITS = { 'm/s': 2, N: 0, W: 0, bpm: 0 };
const allAssessments = [...d.assessments, ...assessments];
const deviceTests = [];
[...new Set(allAssessments.map(a => a.clientId))].sort().forEach((clientId, i) => deviceMetrics.forEach((m, mi) => {
  const parents = allAssessments.filter(a => a.clientId === clientId && a.source === m.source).sort((a, b) => a.date.localeCompare(b.date));
  if (!parents.length) return;
  const g = (i * 7 + mi * 3) % 5;
  [{ date: '2026-08-11' }, { date: '2026-09-08' }, ...parents].forEach((p, t) => {
    const s = START[m.metric];
    // Aerobic capacity repeats the value of the linked assessment; the other metrics are the detail behind it.
    const value = s ? s[0] + s[1] * g + s[2] * t + (((i + t * 2) % 3) - 1) * m.typicalVariation * 0.35 : p.value ?? parents[0].value - (2 - t) - (i % 2);
    deviceTests.push({
      id: `TST-${pad(deviceTests.length + 1)}`, clientId, assessmentId: p.id ?? null, date: p.date, source: m.source, metric: m.metric, unit: m.unit,
      value: Number(value.toFixed(DIGITS[m.unit] ?? 1)), departmentId: parents[0].departmentId, locationId: parents[0].locationId,
    });
  });
}));

/* ---------- 12. Planned visits after the reference date ---------- */
const upcoming = [];
const plan = (e, step, hour) => upcoming.push({ id: `UPC-${pad(upcoming.length + 1)}`, clientId: e.clientId, date: addDays(REF, step), startHour: hour, departmentId: e.departmentId, locationId: e.locationId, staffId: staffAt(e.departmentId, e.locationId), purpose: 'Programme session' });
const rehab = enrolments.find(e => e.departmentId === 'REH');
const sport = enrolments.find(e => e.departmentId === 'PER' && partnerConsents.some(p => p.clientId === e.clientId && p.consent));
enrolments.forEach((e, i) => {
  if (i % 3 !== 0 && e !== rehab && e !== sport) return;
  plan(e, 1 + (i % 6), HOURS[i % 5]);
  plan(e, 4 + (i % 6), HOURS[(i + 2) % 5]);
});

/* ---------- 12b. Lead board: stage of each lead that has not converted, and the enquiries of the demo morning ---------- */
const LOST = ['Too far to travel', 'Chose another clinic', 'Price', 'Will call back next month', 'No answer after three calls'];
const leadFollowUps = [];
d.leads.forEach((l, i) => {
  if (l.converted) return;
  const e = enquiries[i], n = leadFollowUps.length, row = { leadId: l.id, stage: 'contacted', nextDate: null, reason: null, visitId: null };
  leadFollowUps.push(row);
  if (e.followUpDue && !e.followUpDone) { row.nextDate = addDays(l.date, 14 + (n % 5)); return; } // missed follow-up: the date has passed
  const turn = nov(l.date) ? n % 3 : 2;
  if (turn === 1) row.nextDate = addDays(REF, 1 + (n % 5));
  else if (turn === 2) { row.stage = 'lost'; row.reason = LOST[n % LOST.length]; }
  else {
    const staffId = staffAt(l.departmentId, l.locationId);
    for (let step = 1 + (n % 4); !row.visitId; step++) {
      const date = addDays(REF, step);
      if (upcoming.some(u => u.clientId === l.clientId && u.date === date)) continue;
      const startHour = HOURS.find((_, h) => !upcoming.some(u => u.staffId === staffId && u.date === date && u.startHour === HOURS[(h + n) % 5]));
      if (startHour === undefined) continue;
      const hour = HOURS[(HOURS.indexOf(startHour) + n) % 5];
      row.stage = 'assessment'; row.visitId = `UPC-${pad(upcoming.length + 1)}`;
      upcoming.push({ id: row.visitId, clientId: l.clientId, date, startHour: hour, departmentId: l.departmentId, locationId: l.locationId, staffId, purpose: 'Assessment' });
    }
  }
});
/** The diary of the demo date itself. It is about 9:30, so the 9:00 visits have started and most are marked as attended. Not in the reports yet. */
const todayVisits = [];
d.staff.forEach((s, i) => {
  const theirs = [...new Set([...enrolments.filter(e => e.departmentId === s.departmentId && e.locationId === s.locationId).map(e => e.clientId), ...attended.filter(a => a.staffId === s.id).map(a => a.clientId)])];
  [...new Set([HOURS[i % 5], HOURS[(i + 2) % 5]])].slice(0, i % 4 === 3 ? 1 : 2).forEach((startHour, n) => {
    const clientId = theirs.filter(c => !todayVisits.some(v => v.clientId === c))[n + (i % 2)];
    if (clientId) todayVisits.push({ id: `TDY-${pad(todayVisits.length + 1)}`, clientId, date: REF, startHour, departmentId: s.departmentId, locationId: s.locationId, staffId: s.id, purpose: 'Programme session', attended: startHour === 9 && i % 3 !== 2 });
  });
});
/**
 * The records use five start hours, but bookings run from 8:00 to 20:00, so planned visits are spread over the day.
 * Each set gives five different hours: visits of one therapist on one day stay apart, and the one intended double booking stays.
 */
const SPREAD = [[8, 10, 12, 15, 17], [9, 11, 14, 16, 18], [10, 13, 15, 17, 19]];
for (const u of upcoming) u.startHour = SPREAD[(+u.date.slice(8) + d.staff.findIndex(s => s.id === u.staffId)) % 3][HOURS.indexOf(u.startHour)];
todayVisits.forEach((v, i) => { v.startHour = v.attended ? 8 + (i % 2) : v.startHour === 9 ? 9 : SPREAD[2][HOURS.indexOf(v.startHour)]; });
/** Arrived on the demo date, after the last report. Invented people; the numbers start with 00000 so they can never be called. */
const enq = (n, time, name, departmentId, locationId, source, note) => ({ id: `ENQ-${pad(n)}`, date: REF, time, name, phone: `00000 ${pad(10400 + n * 37, 5)}`, departmentId, locationId, source, note });
const newEnquiries = [
  enq(1, '8:40', 'Sanjana Kulkarni', 'PHY', 'L1', 'Main building phone', 'Lower back pain for three weeks. Prefers the first slot of the day.'),
  enq(2, '8:55', 'Omkar Patil', 'PER', 'L2', 'Instagram messages', 'Runs half marathons. Asked what the aerobic capacity test includes.'),
  enq(3, '9:05', 'Farah Shaikh', 'REH', 'L4', 'Charai phone', 'Knee surgery in October. Has the surgeon’s letter.'),
  enq(4, '9:10', 'Vivaan Nair', 'SNC', 'L5', 'Nerul phone', 'Wants strength sessions twice a week alongside badminton.'),
  enq(5, '9:20', 'Leela Thomas', 'BIO', 'L3', 'WhatsApp', 'Heel pain when running. Asked about gait analysis.'),
  enq(6, '9:25', 'Rohan Gaikwad', 'PER', 'L6', 'Academy phone', 'Coach suggested a stability test before the state trials.'),
  enq(7, '9:30', 'Ishita Rane', 'PHY', 'L1', 'Email', 'Neck stiffness from desk work. Asked for prices.'),
];

/* ---------- 13. Preview personas and practitioner-approved next steps ---------- */
const careNotes = [
  { clientId: d.meta.heroClientId, staffId: 'S-PHY-L1', date: '2026-11-06', text: 'Rehabilitation programme finished. Your physiotherapist has approved a Performance Lab consultation as the next step.' },
  { clientId: rehab.clientId, staffId: staffAt('REH', rehab.locationId), date: '2026-11-24', text: 'Continue the current programme. Your progress review is planned for the next visit.' },
  { clientId: sport.clientId, staffId: 'S-PER-L6', date: '2026-11-10', text: 'Keep the current training block. Reassessment is planned six weeks after the November tests.' },
];

/* ---------- 14. Role targets, rules and data-quality register ---------- */
const rt = (role, key, label, target, unit, better = 'higher') => ({ role, key, label, target, unit, better });
const roleTargets = [
  rt('Physiotherapist', 'utilisation', 'Available time used', 0.75, 'pct'),
  rt('Physiotherapist', 'attendance', 'Appointments attended', 0.92, 'pct'),
  rt('Physiotherapist', 'completion', 'Programmes completed', 0.85, 'pct'),
  rt('Physiotherapist', 'feedback', 'Patient feedback', 4.3, 'score'),
  rt('Physiotherapist', 'referrals', 'Referrals suggested', 4, 'count'),
  rt('Performance coach', 'utilisation', 'Available time used', 0.7, 'pct'),
  rt('Performance coach', 'attendance', 'Appointments attended', 0.92, 'pct'),
  rt('Performance coach', 'repeat', 'Athletes retested', 0.8, 'pct'),
  rt('Performance coach', 'feedback', 'Athlete feedback', 4.3, 'score'),
  rt('Performance coach', 'referralConversion', 'Referrals converted', 0.5, 'pct'),
  rt('Reception', 'response', 'Average first reply', 60, 'minutes', 'lower'),
  rt('Reception', 'enquiryConversion', 'Enquiries converted', 0.65, 'pct'),
  rt('Reception', 'followUp', 'Follow-ups done', 0.9, 'pct'),
  rt('Reception', 'recordComplete', 'Records complete', 0.95, 'pct'),
  rt('Manager', 'achievement', 'Revenue against target', 0.9, 'pct'),
  rt('Manager', 'utilisation', 'Team time used', 0.7, 'pct'),
  rt('Manager', 'margin', 'Operating margin', 0.2, 'pct'),
  rt('Manager', 'feedback', 'Patient feedback', 4.3, 'score'),
  rt('Manager', 'overdueActions', 'Actions overdue', 0, 'count', 'lower'),
];
const rules = {
  paymentTermsDays: { Owned: 14, Collaboration: 30 }, reassessmentIntervalDays: 42,
  renewalSessionsLeft: 2, renewalExpiryDays: 14, renewalSessions: 10, recoveredWithinDays: 7,
  sharedCostBasis: 'Shared costs (rent, reception, software) are split by available room hours. Every unit has the same room hours, so each carries the same share.',
  planning: { conversion: 0.5, programmeValue: 10000, slots: 10, deliveryCost: 4000, sessionsPerProgramme: 8, weeks: 4 },
};
const dataIssues = [
  ['Tally', 'Visits without an invoice', 'Completed visits with no matching invoice or package.', visitBilling.filter(v => !v[1]).map(v => v[0]), 'Open', 'Finance'],
  ['GritUp', 'Missing stop reason', 'Programmes stopped without a recorded reason.', discontinuations.filter(x => !x.reason).map(x => x.programmeId), 'Open', 'Physiotherapy'],
  ['GritUp', 'Possible duplicate patient', 'Two patient records share the same home unit and first visit date.', ['PQ-1104', 'PQ-1105'], 'In review', 'Reception'],
  ['VO2 Master', 'Late data', 'The last sample sync is two days behind the snapshot.', ['SOU-0005'], 'Open', 'Performance Lab'],
  ['OVR', 'Rows without a patient ID', 'Two rows in the 29 November file had no patient ID and were left out.', ['OVR-2911-07', 'OVR-2911-12'], 'In review', 'Performance Lab'],
  ['HRMS', 'Monthly hours only', 'Capacity arrives as monthly totals. The hour-by-hour roster in this demo is an assumption.', roster.filter(r => r.month === '2026-11').map(r => r.capacityId), 'Open', 'HR'],
  ['Sheets / Excel', 'Incomplete enquiry records', 'Enquiries with a missing phone number or email.', enquiries.filter(e => !e.recordComplete).map(e => e.leadId), 'Open', 'Reception'],
].map(([source, type, detail, recordIds, status, owner], i) => ({ id: `DQI-${pad(i + 1)}`, source, type, detail, recordIds, status, owner }));

/* ---------- 15. Sample actions that show the whole workflow ---------- */
const act = (id, o, history) => ({
  id, clientId: null, referralId: null, staffId: null, opportunityId: null, notes: '', completionNotes: '', createdDate: history[0][0], ...o,
  history: history.map(([date, event], i) => ({ date, event, seq: i + 1 })),
});
const actions = [
  act('ACT-0002', { departmentId: 'PHY', locationId: 'L4', assigneeId: 'S-PHY-L4', title: 'Call patients with balances past due at Charai', dueDate: '2026-11-27', priority: 'High', status: 'In progress', opportunityId: 'overdue:PHY', notes: 'Start with the three largest balances.' },
    [['2026-11-25', 'Created by Founder · assigned to Demo Physiotherapy 2'], ['2026-11-26', 'Status changed: Open → In progress']]),
  act('ACT-0003', { departmentId: 'PER', locationId: 'L4', assigneeId: 'S-PER-L4', title: 'Confirm the VO2 Master export format', dueDate: '2026-11-28', priority: 'Medium', status: 'Completed', notes: 'Needed for the connected data plan.', completionNotes: 'Sample file received. Patient ID column confirmed.' },
    [['2026-11-23', 'Created by Founder · assigned to Demo Performance 2'], ['2026-11-24', 'Status changed: Open → In progress'], ['2026-11-27', 'Status changed: In progress → Completed']]),
  act('ACT-0004', { departmentId: 'SNC', locationId: 'L2', assigneeId: 'S-SNC-L2', title: 'Plan the December strength timetable', dueDate: '2026-12-02', priority: 'Medium', status: 'Open' },
    [['2026-11-28', 'Created by Founder · assigned to Demo Strength 1']]),
  act('ACT-0005', { departmentId: 'BIO', locationId: 'L3', assigneeId: 'S-BIO-L3', title: 'Trial weekend gait analysis slots', dueDate: '2026-12-05', priority: 'Low', status: 'Cancelled', completionNotes: 'Room needed for maintenance in December.' },
    [['2026-11-20', 'Created by Founder · assigned to Demo Biomechanics 2'], ['2026-11-25', 'Status changed: Open → Cancelled']]),
];

const out = {
  meta: { version: 2, builtFrom: 'mock-data.json', notice: 'Synthetic extension for the prototype. Every row links to the original demo records by ID. Targets, prices and thresholds are illustrative.' },
  rules, services, invoiceLines, costSplits, enrolments, visitBilling, roster, marketingSpend, teamMembers, enquiries, feedback, discontinuations,
  referralReviews, recommendations, assessments, deviceMetrics, deviceTests, upcoming, partnerConsents, careNotes, leadFollowUps, newEnquiries, todayVisits,
  previewPersonas: { transition: d.meta.heroClientId, rehab: rehab.clientId, sport: sport.clientId }, roleTargets, dataIssues, actions,
};
// One record per line: small file, readable diffs.
const body = Object.entries(out).map(([k, v]) => `${JSON.stringify(k)}: ${Array.isArray(v) ? `[\n${v.map(x => JSON.stringify(x)).join(',\n')}\n]` : JSON.stringify(v)}`).join(',\n');
writeFileSync(OUT, `{\n${body}\n}\n`);

console.log(Object.entries(out).filter(([, v]) => Array.isArray(v)).map(([k, v]) => `${k} ${v.length}`).join(' · '));
if (process.argv.includes('--debug')) {
  console.log('unbilled', visitBilling.filter(v => !v[1]).map(v => { const a = d.appointments.find(x => x.id === v[0]); return a.date.slice(5) + a.departmentId + a.locationId; }).join(' '));
  const left = enrolments.map(e => e.sessionsTotal - visitBilling.filter(v => v[1] === e.id).length);
  console.log('sessions left <=2:', left.filter(x => x <= 2).length, 'min', Math.min(...left), 'max', Math.max(...left), '| personas', rehab.clientId, sport.clientId);
  console.log('recs', recommendations.map(r => `${r.originDepartmentId}>${r.departmentId}${r.locationId} ${r.date.slice(5)}`).join(' | '));
  console.log('roster sample', roster.find(r => r.staffId === 'S-PER-L2' && r.month === '2026-11').staffHours);
}
