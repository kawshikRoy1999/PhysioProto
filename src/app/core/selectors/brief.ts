import { Dataset } from '../data/dataset';
import { DepartmentId, ManagementAction } from '../data/models';
import { formatChangePct, formatDate, formatINR, formatLakh, formatPct, formatPp, formatNumber } from '../utils/format';
import { departmentRows, DepartmentRow, finance, leadSummary, priorPeriodKey, programmeSummary, referralSummary, staffUtilTotals, THRESHOLDS } from './analytics';
import { actionsForOpportunity, managementOpportunities, ManagementOpportunity, OPPORTUNITY_TYPES, opportunityRecords, summariseOpportunities } from './opportunities';
import { Scope, withScope } from './scope';

/** Every sentence below is written from the selected data. No figure is typed in by hand. */

export interface SummaryLine { id: string; text: string; link: string[]; query: Record<string, string>; linkLabel: string; }
export type Overall = 'On track' | 'Watch' | 'Below target' | 'No target';
export interface ExecutiveSummary {
  overall: Overall; headline: string; detail: string;
  changes: SummaryLine[]; strengths: SummaryLine[]; attention: SummaryLine[]; opportunities: SummaryLine[];
}

const overallOf = (a: number | null): Overall => (a === null ? 'No target' : a >= 0.9 ? 'On track' : a >= 0.7 ? 'Watch' : 'Below target');
export const OVERALL_TEXT: Record<Overall, string> = { 'On track': 'on track', Watch: 'a little below plan', 'Below target': 'well below plan', 'No target': 'without a target in this selection' };

export const isLate = (a: ManagementAction, reference: string) => (a.status === 'Open' || a.status === 'In progress') && a.dueDate < reference;
export const isActive = (a: ManagementAction) => a.status === 'Open' || a.status === 'In progress';

export function comparison(d: Dataset, s: Scope) {
  const key = priorPeriodKey(s);
  if (!key) return null;
  const p = withScope(d, s, { period: key });
  return { label: p.periodDef.short, scope: p, finance: finance(d, p), util: staffUtilTotals(d, p), leads: leadSummary(d, p), referrals: referralSummary(d, p) };
}

export function executiveSummary(d: Dataset, s: Scope): ExecutiveSummary {
  const f = finance(d, s), u = staffUtilTotals(d, s), prev = comparison(d, s);
  const base = { period: s.period, location: s.location, department: s.department };
  const rows = departmentRows(d, s).filter(r => r.target > 0 || r.revenue > 0);
  const overall = overallOf(f.achievement);
  const line = (id: string, text: string, link: string[], query: Record<string, string>, linkLabel: string): SummaryLine => ({ id, text, link, query: { ...base, ...query }, linkLabel });

  const changes: SummaryLine[] = [];
  if (prev && prev.finance.revenue) {
    const diff = f.revenue - prev.finance.revenue;
    changes.push(line('rev', diff === 0 ? `Billed revenue is the same as in ${prev.label}.` : `Billed revenue ${diff > 0 ? 'rose' : 'fell'} ${formatLakh(Math.abs(diff))} (${formatChangePct(diff / prev.finance.revenue)}) from ${prev.label}.`, ['/reports', 'revenue'], {}, 'Open the revenue report'));
    const movers = rows.map(r => ({ r, before: finance(d, withScope(d, prev.scope, { department: r.departmentId })).revenue })).map(x => ({ ...x, diff: x.r.revenue - x.before })).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
    const m = movers[0];
    if (rows.length > 1 && m && m.diff) changes.push(line('mover', `${m.r.name} moved the most: ${m.diff > 0 ? '+' : '−'}${formatLakh(Math.abs(m.diff))}.`, ['/departments', m.r.departmentId], { department: 'all' }, `Open ${m.r.name}`));
    if (u.utilisation !== null && prev.util.utilisation !== null && Math.abs(u.utilisation - prev.util.utilisation) >= 0.005)
      changes.push(line('util', `Staff time used went from ${formatPct(prev.util.utilisation)} to ${formatPct(u.utilisation)} (${formatPp(u.utilisation - prev.util.utilisation)}).`, ['/utilisation'], {}, 'Open staff and resources'));
  }

  const strengths: SummaryLine[] = [];
  const ranked = [...rows].filter(r => r.achievement !== null).sort((a, b) => b.achievement! - a.achievement!);
  const top = ranked[0];
  if (top && rows.length > 1) strengths.push(line('best', `${top.name} is closest to its target at ${formatPct(top.achievement)}.`, ['/departments', top.departmentId], { department: 'all' }, `Open ${top.name}`));
  const leads = leadSummary(d, s);
  if (leads.total) strengths.push(line('leads', `${leads.converted} of ${leads.total} enquiries became patients (${formatPct(leads.rate)}).`, ['/journey'], { tab: 'leads' }, 'Open enquiries'));

  const attention: SummaryLine[] = [];
  const low = ranked.filter(r => r.achievement! < THRESHOLDS.revenueAchievement).reverse();
  for (const r of low.slice(0, 2)) attention.push(line(`low-${r.departmentId}`, `${r.name} billed ${formatLakh(r.revenue)} against ${formatLakh(r.target)}, ${formatLakh(r.gap)} short.`, ['/departments', r.departmentId], { department: 'all' }, `Investigate ${r.name}`));
  const idle = rows.filter(r => r.utilisation !== null && r.utilisation < THRESHOLDS.staffUtilisation).sort((a, b) => a.utilisation! - b.utilisation!);
  if (idle.length) attention.push(line('idle', `${idle.map(r => r.name).join(' and ')} used less than ${formatPct(THRESHOLDS.staffUtilisation)} of available staff time.`, ['/utilisation'], idle.length === 1 ? { department: idle[0].departmentId } : {}, 'Review staff time'));
  if (f.outstanding > 0) attention.push(line('due', `${formatINR(f.outstanding)} of billed revenue is still unpaid.`, ['/reports', 'outstanding'], { status: 'outstanding' }, 'Open unpaid invoices'));

  const opportunities = managementOpportunities(d, s).filter(o => o.category === 'Growth').slice(0, 2)
    .map(o => line(o.id, `${o.title}${o.value ? `, up to ${formatLakh(o.value)} at list price` : ''}.`, ['/opportunities'], { type: o.type, department: o.departmentId }, 'Open the records'));

  return {
    overall,
    headline: f.target ? `Business is ${OVERALL_TEXT[overall]}.` : 'There is no target for this selection.',
    detail: `${formatLakh(f.revenue)} billed${f.target ? `, ${formatPct(f.achievement)} of the ${formatLakh(f.target)} target` : ''}. Operating margin ${formatPct(f.margin)}. Staff used ${formatPct(u.utilisation)} of available time.`,
    changes, strengths, attention, opportunities,
  };
}

/* ------------------------------------------------------------------ */
/* Business outlook                                                     */
/* ------------------------------------------------------------------ */

export interface OutlookItem { title: string; text: string; link: string[]; query: Record<string, string>; }
export interface Outlook { growth: OutlookItem[]; limits: OutlookItem[]; risks: OutlookItem[]; commitments: OutlookItem[]; }

export function businessOutlook(d: Dataset, s: Scope, actions: ManagementAction[]): Outlook {
  const base = { period: s.period, location: s.location, department: s.department };
  const sums = summariseOpportunities(opportunityRecords(d, s));
  const get = (t: string) => sums.find(x => x.type === t)!;
  const growth: OutlookItem[] = ([['referral', 'Open referrals'], ['renewal', 'Packages to renew'], ['crossservice', 'Recommended services']] as const)
    .filter(([t]) => get(t).count).map(([t, title]) => ({ title, text: `${get(t).count} · up to ${formatLakh(get(t).value)} at list price`, link: ['/opportunities'], query: { ...base, type: t } }));

  // Departments that patients are being referred to, and the free time there.
  const ref = referralSummary(d, s), limits: OutlookItem[] = [];
  const destinations = [...new Set(ref.flows.filter(x => x.open).map(x => x.departmentId))];
  for (const dep of destinations) {
    const u = staffUtilTotals(d, withScope(d, s, { department: dep })), free = Math.round((u.availableMinutes - u.attendedMinutes) / 60);
    limits.push({ title: d.departmentById.get(dep)!.name, text: `${free} staff hours free, against ${ref.flows.filter(x => x.departmentId === dep).reduce((a, x) => a + x.open, 0)} open referrals`, link: ['/utilisation'], query: { ...base, department: dep } });
  }
  const busy = departmentRows(d, s).filter(r => (r.utilisation ?? 0) >= 0.8).sort((a, b) => b.utilisation! - a.utilisation!);
  if (busy.length) limits.push({ title: 'Little room to grow', text: busy.slice(0, 2).map(r => `${r.name} ${formatPct(r.utilisation)} used`).join(' · '), link: ['/utilisation'], query: base });
  if (!limits.length) limits.push({ title: 'Staff time', text: 'No department is above 80% of available time', link: ['/utilisation'], query: base });

  const risks: OutlookItem[] = [];
  const late = get('overdue');
  if (late.count) risks.push({ title: 'Payments past due', text: `${late.count} invoices · ${formatINR(late.value)}`, link: ['/opportunities'], query: { ...base, type: 'overdue' } });
  const prog = programmeSummary(d, s);
  if (prog.discontinued) risks.push({ title: 'Programmes stopped', text: `${prog.discontinued} of ${prog.total} that ended`, link: ['/journey'], query: { ...base, tab: 'programmes', status: 'Discontinued' } });
  const delayed = d.sources.filter(x => x.status.includes('delayed'));
  if (delayed.length) risks.push({ title: 'Late data', text: `${delayed.map(x => x.name).join(', ')} sample is behind the snapshot`, link: ['/integrations'], query: base });

  const mine = actions.filter(a => isActive(a) && s.departmentIds.includes(a.departmentId) && (a.locationId === null || s.locationIds.includes(a.locationId)));
  const overdue = mine.filter(a => isLate(a, d.meta.referenceDate)).length;
  const visits = [...d.x.todayVisits.filter(v => !v.attended), ...d.x.upcoming].filter(v => s.departmentIds.includes(v.departmentId) && s.locationIds.includes(v.locationId));
  const commitments: OutlookItem[] = [
    { title: 'Actions in progress', text: `${mine.length} active${overdue ? ` · ${overdue} overdue` : ''}`, link: ['/actions'], query: base },
    { title: 'Booked visits', text: visits.length ? `${visits.length} planned up to ${formatDate(visits.map(v => v.date).sort().pop()!)}` : 'None planned in this selection', link: ['/appointments'], query: base },
  ];
  return { growth, limits, risks, commitments };
}

/* ------------------------------------------------------------------ */
/* Today's Priorities                                                   */
/* ------------------------------------------------------------------ */

export function dailyBrief(d: Dataset, s: Scope, actions: ManagementAction[]) {
  const sum = executiveSummary(d, s), f = finance(d, s), u = staffUtilTotals(d, s), prev = comparison(d, s);
  const opps = managementOpportunities(d, s);
  const inScope = actions.filter(a => isActive(a) && s.departmentIds.includes(a.departmentId) && (a.locationId === null || s.locationIds.includes(a.locationId)));
  const urgent = [...inScope].sort((a, b) => a.dueDate.localeCompare(b.dueDate)).filter(a => isLate(a, d.meta.referenceDate) || a.priority === 'High' || a.dueDate <= '2026-12-03');
  return { summary: sum, finance: f, utilisation: u, previous: prev, departments: departmentRows(d, s).filter(r => r.target > 0), opportunities: opps.slice(0, 4), urgent };
}

/** One thing to decide: a late action to settle, or an opportunity that nobody has yet. */
export interface Decision { id: string; title: string; why: string; value: number | null; valueNote: string; personId: string; action: ManagementAction | null; opportunity: ManagementOpportunity | null; }

/** At most three decisions: the oldest late action first, then the most important unassigned opportunities, each of a different type. */
export function todaysDecisions(d: Dataset, s: Scope, actions: ManagementAction[], max = 3): Decision[] {
  const opps = managementOpportunities(d, s), out: Decision[] = [], types = new Set<string>();
  const late = dailyBrief(d, s, actions).urgent.filter(a => isLate(a, d.meta.referenceDate))[0];
  if (late) {
    const o = opps.find(x => x.id === late.opportunityId) ?? null;
    if (o) types.add(o.type);
    out.push({ id: late.id, title: late.title, why: `Was due ${formatDate(late.dueDate)} and is not finished.`, value: o?.value ?? null, valueNote: o ? OPPORTUNITY_TYPES[o.type].valueBasis ?? '' : '', personId: late.assigneeId, action: late, opportunity: o });
  }
  for (const o of opps) {
    if (out.length >= max) break;
    if (types.has(o.type) || actionsForOpportunity(o, actions).whole) continue;
    types.add(o.type);
    out.push({ id: o.id, title: o.title, why: `${o.evidence}. ${o.nextStep}.`, value: o.value, valueNote: OPPORTUNITY_TYPES[o.type].valueBasis ?? 'Free hours, not valued', personId: o.ownerId, action: null, opportunity: o });
  }
  return out;
}

/** Plain text for sharing. */
export function briefText(d: Dataset, s: Scope, actions: ManagementAction[], scopeText: string): string {
  const b = dailyBrief(d, s, actions), decisions = todaysDecisions(d, s, actions);
  const change = b.previous?.finance.revenue ? ` (${formatChangePct((b.finance.revenue - b.previous.finance.revenue) / b.previous.finance.revenue)} vs ${b.previous.label})` : '';
  const low = [...b.departments].sort((x: DepartmentRow, y: DepartmentRow) => (x.achievement ?? 1) - (y.achievement ?? 1))[0];
  return [
    `PhysioQinesis priorities · ${formatDate(d.meta.referenceDate)}`, scopeText,
    ...(decisions.length ? ['', 'To decide:', ...decisions.map((x, i) => `${i + 1}. ${x.title}${x.value ? ` (${formatLakh(x.value)})` : ''}, ${d.staffById.get(x.personId)?.name ?? x.personId}`)] : []),
    '', b.summary.headline,
    `Billed: ${formatLakh(b.finance.revenue)}${change}`, `Target: ${formatPct(b.finance.achievement)} of ${formatLakh(b.finance.target)}`,
    `Still unpaid: ${formatINR(b.finance.outstanding)}`, `Staff time used: ${formatPct(b.utilisation.utilisation)}`,
    ...(low ? ['', `Look at: ${low.name}, ${formatPct(low.achievement)} of target`] : []),
    '', 'Demo data. Not a live report.',
  ].join('\n');
}

export const deptName = (d: Dataset, id: string) => d.departmentById.get(id as DepartmentId)?.name ?? id;
export { formatNumber };
