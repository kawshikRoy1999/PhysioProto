import { Dataset } from '../data/dataset';
import { DepartmentId, ManagementAction } from '../data/models';
import { formatINR, formatLakh, formatPct } from '../utils/format';
import { departmentRows, finance, locationRows, referralSummary, staffUtilisation, THRESHOLDS } from './analytics';
import { comparison, isActive } from './brief';
import { conversionScenario, planningDefaults } from './growth';
import { retention } from './lifecycle';
import { managementOpportunities, opportunityRecords, summariseOpportunities } from './opportunities';
import { DAYS, hoursByDay, quietSlots } from './people';
import { Scope, withScope } from './scope';

/**
 * Business Lens: prepared management questions answered by fixed rules over the demo data.
 * There is no language model, prediction or outside service behind it. It describes conditions seen
 * in the data and never claims that one condition caused another.
 */
export type LensQuestionId = 'attention' | 'why' | 'priorities' | 'location' | 'capacity' | 'retention' | 'whatif' | 'collections';
export type LensPage = 'dashboard' | 'department' | 'reports' | 'opportunities' | 'planning' | 'other';

export interface LensLink { label: string; link: string[]; query: Record<string, string>; }
export interface LensAnswer {
  question: string;
  canAnswer: boolean;
  summary: string;
  metrics: { label: string; value: string }[];
  observed: string[];
  actions: LensLink[];
  references: LensLink[];
  note: string | null;
}

/** The department a "why" question is about: the selected one, else the one furthest below target. */
export function focusDepartment(d: Dataset, s: Scope): DepartmentId | null {
  if (s.departmentIds.length === 1) return s.departmentIds[0];
  const r = departmentRows(d, s).filter(x => x.achievement !== null).sort((a, b) => a.achievement! - b.achievement!)[0];
  return r?.departmentId ?? null;
}

export function lensQuestion(d: Dataset, s: Scope, id: LensQuestionId): string {
  const dep = focusDepartment(d, s), name = dep ? d.departmentById.get(dep)!.name : 'this department';
  switch (id) {
    case 'attention': return 'Which department is furthest behind its target?';
    case 'why': return `Why is ${name} below target?`;
    case 'priorities': return 'Which opportunities should I prioritise?';
    case 'location': return 'Which location performs best?';
    case 'capacity': return 'Where is staff time underused?';
    case 'retention': return 'How can we improve retention?';
    case 'whatif': return 'What happens if we convert more referrals?';
    case 'collections': return 'How much billed money is still unpaid?';
  }
}

export const PAGE_QUESTIONS: Record<LensPage, LensQuestionId[]> = {
  dashboard: ['attention', 'why', 'priorities', 'location'],
  department: ['why', 'capacity', 'whatif', 'retention'],
  reports: ['location', 'collections', 'attention', 'capacity'],
  opportunities: ['priorities', 'whatif', 'collections', 'retention'],
  planning: ['whatif', 'capacity', 'priorities', 'why'],
  other: ['attention', 'priorities', 'capacity', 'retention'],
};

const KEYWORDS: [LensQuestionId, RegExp][] = [
  ['whatif', /what if|what happens|convert more|more referral|conversion.*(increase|improve|rise)/i],
  ['collections', /unpaid|outstanding|collect|overdue|past due|owed|balance|payment/i],
  ['retention', /retention|retain|keep patients|drop ?out|discontinu|stopp?ed|renew|come back|return/i],
  ['capacity', /capacity|underus|utili[sz]|free (time|hours)|idle|busy|timetable|staff time/i],
  ['location', /\b(location|site|unit|branch|centre)|clinic perform/i],
  ['priorities', /opportunit|priorit|focus on|referral|growth|sell/i],
  ['why', /^why|below target|short(fall)?|behind|underperform/i],
  ['attention', /attention|behind|department|worst|problem|wrong|concern/i],
];
/** Matches a typed question to a prepared one. Null when nothing fits. */
export function matchQuestion(text: string): LensQuestionId | null {
  const t = text.trim();
  if (t.length < 3) return null;
  // Questions about the future, people's pay or clinical matters are outside the demo data.
  if (/forecast|predict|next (month|year|quarter)|salary|payroll|diagnos|injur|treatment|medicine|weather|competitor/i.test(t)) return null;
  return KEYWORDS.find(([, r]) => r.test(t))?.[0] ?? null;
}

export function unanswered(question: string): LensAnswer {
  return {
    question, canAnswer: false, metrics: [], observed: [], actions: [], references: [],
    summary: 'I cannot answer this from the demo data. I can answer questions about targets, locations, staff time, opportunities, retention, unpaid balances and referral plans.',
    note: null,
  };
}

const none = (question: string, reason: string): LensAnswer => ({ question, canAnswer: false, summary: reason, metrics: [], observed: [], actions: [], references: [], note: null });

export function answerQuestion(d: Dataset, s: Scope, id: LensQuestionId, actions: ManagementAction[]): LensAnswer {
  const q = lensQuestion(d, s, id);
  const base = { period: s.period, location: s.location, department: s.department };
  const to = (label: string, link: string[], query: Record<string, string> = {}): LensLink => ({ label, link, query: { ...base, ...query } });
  const rows = departmentRows(d, s).filter(r => r.target > 0 || r.revenue > 0);
  if (!rows.length) return none(q, 'There are no records for this selection. Choose another location or department.');
  const opps = managementOpportunities(d, s);
  const active = actions.filter(isActive);
  const where = s.location === 'all' ? '' : ' in the selected locations';

  switch (id) {
    case 'attention': {
      if (rows.length === 1) return none(q, `Only ${rows[0].name} is selected${where}. Choose all departments to compare them.`);
      const ranked = [...rows].filter(r => r.achievement !== null).sort((a, b) => a.achievement! - b.achievement!), r = ranked[0], next = ranked[1];
      const mine = opps.filter(o => o.departmentId === r.departmentId);
      return {
        question: q, canAnswer: true, note: null,
        summary: `${r.name} is furthest behind. It reached ${formatPct(r.achievement)} of its target and is ${formatLakh(r.gap)} short.`,
        metrics: [{ label: 'Billed', value: formatLakh(r.revenue) }, { label: 'Target', value: formatLakh(r.target) }, { label: 'Margin', value: formatPct(r.margin) }, { label: 'Staff time used', value: formatPct(r.utilisation) }],
        observed: [
          `It is the lowest of ${ranked.length} departments. The next lowest is ${next.name} at ${formatPct(next.achievement)}.`,
          ...(r.utilisation !== null && r.utilisation < THRESHOLDS.staffUtilisation ? [`Staff used ${formatPct(r.utilisation)} of available time, below the ${formatPct(THRESHOLDS.staffUtilisation)} threshold.`] : []),
          ...mine.slice(0, 2).map(o => `${o.title}.`),
        ],
        actions: [to(`Open ${r.name}`, ['/departments', r.departmentId], { department: 'all' }), ...(mine[0] ? [to(mine[0].nextStep, ['/opportunities'], { department: r.departmentId, type: mine[0].type })] : [])],
        references: [to('Revenue against target', ['/reports', 'revenue']), to('Staff time', ['/utilisation'], { department: r.departmentId })],
      };
    }
    case 'why': {
      const dep = focusDepartment(d, s)!, ds = withScope(d, s, { department: dep }), r = rows.find(x => x.departmentId === dep);
      if (!r || r.achievement === null) return none(q, 'There is no target for this department in the selected period.');
      if (r.gap <= 0) return { ...none(q, `${r.name} is not below target. It billed ${formatLakh(r.revenue)} against ${formatLakh(r.target)}.`), canAnswer: true };
      const ref = referralSummary(d, ds), prev = comparison(d, ds), sites = locationRows(d, ds).filter(l => l.target > 0).sort((a, b) => a.achievement! - b.achievement!), un = summariseOpportunities(opportunityRecords(d, ds)).find(x => x.type === 'unbilled')!;
      return {
        question: q, canAnswer: true,
        summary: `${r.name} billed ${formatLakh(r.revenue)} of ${formatLakh(r.target)}, so it is ${formatLakh(r.gap)} short. Several conditions appear at the same time. The data does not show which of them caused the gap.`,
        metrics: [{ label: 'Target reached', value: formatPct(r.achievement) }, { label: 'Staff time used', value: formatPct(r.utilisation) }, { label: 'Open referrals', value: String(ref.open) }, { label: 'Referrals converted', value: formatPct(ref.rate) }],
        observed: [
          `Staff had ${Math.round(r.availableMinutes / 60)} hours available and used ${Math.round(r.attendedMinutes / 60)}.`,
          ...(ref.eligible ? [`${ref.open} of ${ref.eligible} referrals to this department are still open.`] : ['No referrals to this department were recorded in the period.']),
          ...(un.count ? [`${un.count} completed visits have no invoice or package.`] : []),
          ...(sites.length > 1 && sites[sites.length - 1].achievement! - sites[0].achievement! >= 0.02 ? [`${sites[0].name} is furthest from its target at ${formatPct(sites[0].achievement)}.`] : []),
          ...(prev?.finance.achievement != null ? [`In ${prev.label} the department reached ${formatPct(prev.finance.achievement)} of target.`] : []),
        ],
        actions: [...(ref.open ? [to(`Follow up ${ref.open} open referrals`, ['/opportunities'], { department: dep, type: 'referral' })] : []), to('Plan how to close the gap', ['/planning'], { department: dep })],
        references: [to(`Open ${r.name}`, ['/departments', dep], { department: 'all' }), to('Invoices', ['/reports', 'revenue'], { department: dep, g: dep }), to('Staff time', ['/utilisation'], { department: dep })],
        note: 'These conditions were seen in the same period. That does not prove they caused the shortfall.',
      };
    }
    case 'priorities': {
      if (!opps.length) return none(q, 'No open opportunities were found for this selection.');
      const top = opps.slice(0, 3), assigned = top.filter(o => active.some(a => a.opportunityId === o.id)).length;
      return {
        question: q, canAnswer: true,
        summary: `Start with “${top[0].title}”. ${top[0].priority} priority${top[0].value ? `, ${formatLakh(top[0].value)} (${top[0].type === 'overdue' ? 'already billed' : 'at list price'})` : ''}.`,
        metrics: top.map(o => ({ label: o.title, value: o.value !== null ? formatLakh(o.value) : `${Math.round(o.hours ?? 0)} h` })),
        observed: [...top.map(o => `${o.title}: ${o.evidence}.`), assigned ? `${assigned} of these ${top.length} already ha${assigned === 1 ? 's' : 've'} an action.` : 'None of these has an action yet.'],
        actions: top.map(o => to(o.nextStep, ['/opportunities'], { type: o.type, department: o.departmentId })),
        references: [to('All opportunities', ['/opportunities']), to('Action Centre', ['/actions'])],
        note: 'Order: priority first, then value. Collection, operational and growth values are different things, so they are not added together.',
      };
    }
    case 'location': {
      const l = locationRows(d, s).filter(x => x.target > 0).sort((a, b) => b.achievement! - a.achievement!);
      if (l.length < 2) return none(q, 'Only one location is in this selection. Choose all locations to compare them.');
      const same = l[0].achievement! - l[l.length - 1].achievement! < 0.0005;
      const best = l[0], last = l[l.length - 1], byRev = [...l].sort((a, b) => b.revenue - a.revenue)[0];
      return {
        question: q, canAnswer: true,
        summary: same ? `All ${l.length} locations are at the same level: ${formatPct(best.achievement)} of target.` : `${best.name} is closest to its target at ${formatPct(best.achievement)}.${byRev.locationId !== best.locationId ? ` ${byRev.name} billed the most, ${formatLakh(byRev.revenue)}.` : ' It also billed the most.'}`,
        metrics: l.slice(0, 4).map(x => ({ label: x.name, value: `${formatPct(x.achievement)} · ${formatLakh(x.revenue)}` })),
        observed: [...(same ? [] : [`${last.name} is furthest from its target at ${formatPct(last.achievement)}.`]), 'Locations offer different departments, so a direct comparison of billed revenue favours units with more services.'],
        actions: same ? [] : [to(`Look at ${last.name}`, ['/dashboard'], { location: last.locationId })],
        references: [to('Revenue by location', ['/reports', 'revenue'], { group: 'location' })], note: null,
      };
    }
    case 'capacity': {
      const staff = staffUtilisation(d, s).filter(x => x.availableMinutes > 0).sort((a, b) => a.utilisation! - b.utilisation!), low = staff.filter(x => x.utilisation! < THRESHOLDS.staffUtilisation);
      const quiet = quietSlots(hoursByDay(d, s, 'staff'));
      const deps = [...rows].filter(r => r.utilisation !== null).sort((a, b) => a.utilisation! - b.utilisation!);
      return {
        question: q, canAnswer: true,
        summary: low.length ? `${deps[0].name} has the most free time: ${formatPct(deps[0].utilisation)} used, ${Math.round((deps[0].availableMinutes - deps[0].attendedMinutes) / 60)} hours free.` : `No employee is below ${formatPct(THRESHOLDS.staffUtilisation)}. The lowest is ${staff[0].name} at ${formatPct(staff[0].utilisation)}.`,
        metrics: deps.slice(0, 4).map(r => ({ label: r.name, value: formatPct(r.utilisation) })),
        observed: [`${low.length} of ${staff.length} employees are below ${formatPct(THRESHOLDS.staffUtilisation)} of available time.`, ...(quiet.length ? [`Quietest times: ${quiet.map(c => `${DAYS[c.day]} ${c.hour}:00 (${formatPct(c.rate)})`).join(', ')}.`] : [])],
        actions: [to('See busy and free hours', ['/utilisation'], { tab: 'hours', department: deps.length > 1 ? deps[0].departmentId : s.department }), to('Test a better-filled timetable', ['/planning'], { department: deps[0].departmentId, plan: 'capacity' })],
        references: [to('Staff and resources', ['/utilisation'])], note: 'Free time is not lost revenue. It only becomes sales if patients want the extra visits.',
      };
    }
    case 'retention': {
      const r = retention(d, s), top = r.reasons[0];
      return {
        question: q, canAnswer: true,
        summary: r.total ? `${formatPct(r.completionRate)} of the programmes that ended were completed. ${r.discontinued ? `${r.discontinued} stopped early${top && top.count > 1 && top.reason !== 'Reason not recorded' ? `; the most common recorded reason is “${top.reason.toLowerCase()}”` : ''}.` : 'None stopped early.'}` : 'No programmes ended in this selection, so completion cannot be measured here.',
        metrics: [{ label: 'Returning patients', value: r.returningRate === null ? '—' : formatPct(r.returningRate) }, { label: 'Sessions used', value: formatPct(r.packageUse) }, { label: 'Packages to renew', value: String(r.renewalsDue) }, { label: 'Feedback', value: r.feedback === null ? '—' : `${r.feedback.toFixed(1)} / 5` }],
        observed: [...(r.awaitingFollowUp ? [`${r.awaitingFollowUp} of ${r.openReferrals} open referrals are waiting for a first or next call.`] : []), ...(r.renewalsDue ? [`${r.renewalsDue} packages are almost used up or about to end.`] : []), ...(r.lowFeedback ? [`${r.lowFeedback} of ${r.feedbackCount} feedback scores were 3 or lower.`] : [])],
        actions: [...(r.renewalsDue ? [to('Talk to patients before their package ends', ['/opportunities'], { type: 'renewal' })] : []), ...(r.discontinued ? [to('Look at the programmes that stopped', ['/journey'], { tab: 'programmes', status: 'Discontinued' })] : [])],
        references: [to('Lifecycle and retention', ['/journey'], { tab: 'lifecycle' })],
        note: r.total && r.total < 30 ? `Only ${r.total} programmes ended, so one case changes the rate noticeably.` : null,
      };
    }
    case 'whatif': {
      const refs = referralSummary(d, s), target = s.departmentIds.length === 1 ? s.departmentIds[0] : [...new Set(refs.flows.filter(x => x.open).map(x => x.departmentId))][0];
      const p = target ? planningDefaults(d, s, target) : null;
      if (!p || !p.eligible) return none(q, 'There are no open referrals in this selection, so there is nothing to convert.');
      const r = conversionScenario(p), name = d.departmentById.get(target)!.name;
      return {
        question: q, canAnswer: true,
        summary: `If ${formatPct(p.conversion)} of the ${p.eligible} open referrals to ${name} start a programme at ${formatINR(p.programmeValue)}, that is ${r.starts} new programmes and ${formatINR(r.sales)} in sales.`,
        metrics: [{ label: 'New programmes', value: String(r.starts) }, { label: 'Extra sales', value: formatINR(r.sales) }, { label: 'After delivery cost', value: formatINR(r.contribution) }, { label: 'Gap left to target', value: formatLakh(r.gapLeft) }],
        observed: [`It would close ${formatPct(r.gapClosed)} of the current ${formatLakh(p.targetGap)} gap.`, `The plan needs ${r.hoursNeeded} staff hours. About ${r.hoursFree} are free.`, ...r.warnings],
        actions: [to('Change the assumptions', ['/planning'], { department: target }), to('Open the referrals', ['/opportunities'], { department: target, type: 'referral' })],
        references: [to('Referral list', ['/journey'], { department: target, tab: 'referrals', status: 'open' })], note: 'This is arithmetic on assumptions you can change, not a forecast.',
      };
    }
    case 'collections': {
      const f = finance(d, s), sums = summariseOpportunities(opportunityRecords(d, s)), late = sums.find(x => x.type === 'overdue')!, soon = sums.find(x => x.type === 'notdue')!;
      if (!f.outstanding) return { ...none(q, 'Every invoice in this selection is paid.'), canAnswer: true };
      return {
        question: q, canAnswer: true,
        summary: `${formatINR(f.outstanding)} is unpaid, ${formatPct(f.outstanding / f.revenue)} of what was billed. ${formatINR(late.value)} of it is past due.`,
        metrics: [{ label: 'Billed', value: formatLakh(f.revenue) }, { label: 'Collected', value: formatLakh(f.collected) }, { label: 'Past due', value: formatINR(late.value) }, { label: 'Not due yet', value: formatINR(soon.value) }],
        observed: [`${late.count} invoices are past due and ${soon.count} are still inside the payment term.`, `Terms in this demo: ${d.x.rules.paymentTermsDays.Owned} days at owned units, ${d.x.rules.paymentTermsDays.Collaboration} days at collaborations.`],
        actions: [to('Call patients with balances past due', ['/opportunities'], { type: 'overdue' })], references: [to('Unpaid invoices', ['/reports', 'outstanding'], { status: 'outstanding' })], note: null,
      };
    }
  }
}
