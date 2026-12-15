import { Dataset } from '../data/dataset';
import { ratio } from './scope';

/** Averages over fewer athletes than this could point at one person, so they are not shown. */
export const MIN_GROUP = 5;

/**
 * What a partner academy could see about its registered athletes: counts and group averages only.
 * Test results are used only for athletes who agreed to share them.
 */
export function partnerSummary(d: Dataset) {
  const links = d.x.partnerConsents, location = links[0]?.partnerLocationId ?? '';
  const registered = new Set(links.map(l => l.clientId)), consented = new Set(links.filter(l => l.consent).map(l => l.clientId));
  const tests = d.x.deviceTests.filter(t => consented.has(t.clientId));
  const dates = new Map<string, Set<string>>();
  for (const t of tests) dates.set(t.clientId, (dates.get(t.clientId) ?? new Set()).add(t.date));
  const visits = d.appointments.filter(a => registered.has(a.clientId) && a.locationId === location);
  const attended = visits.filter(a => a.status === 'Attended');
  const avg = (n: number[], unit: string) => (n.reduce((a, x) => a + x, 0) / n.length).toFixed(unit === 'm/s' ? 2 : unit === 'N' || unit === 'W' || unit === 'bpm' ? 0 : 1);
  const progress = d.x.deviceMetrics.flatMap(m => {
    const pairs = [...consented].flatMap(c => {
      const p = tests.filter(t => t.clientId === c && t.source === m.source && t.metric === m.metric).sort((a, b) => a.date.localeCompare(b.date));
      return p.length > 1 ? [[p[0].value, p[p.length - 1].value]] : [];
    });
    return pairs.length >= MIN_GROUP ? [{ metric: m.metric, unit: m.unit, first: avg(pairs.map(p => p[0]), m.unit), latest: avg(pairs.map(p => p[1]), m.unit), athletes: pairs.length }] : [];
  });
  return {
    name: d.locationById.get(location)?.name ?? location, registered: registered.size, consented: consented.size,
    screened: dates.size, retested: [...dates.values()].filter(s => s.size > 1).length,
    active: new Set(attended.filter(a => a.date.startsWith('2026-11')).map(a => a.clientId)).size,
    attendance: ratio(attended.length, visits.length), progress,
    months: ['Oct 2026', 'Nov 2026'], visits: ['2026-10', '2026-11'].map(m => attended.filter(a => a.date.startsWith(m)).length),
  };
}
