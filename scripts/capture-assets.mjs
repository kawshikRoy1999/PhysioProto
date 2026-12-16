// Takes the presentation screenshots from the production build. Run "npm run build" first, then "npm run screens".
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const port = 8092, out = 'presentation-assets';
const desk = { width: 1600, height: 900 }, phone = { width: 390, height: 844 };
const lens = async p => { await p.getByRole('button', { name: 'Open Business Lens' }).click(); await p.locator('[data-question]').first().click(); };
const shots = [
  ['01-business-overview', 'dashboard', desk], ['02-performance-lab', 'departments/PER', desk, async p => p.getByTestId('performance-lab').scrollIntoViewIfNeeded()], ['02b-performance-lab-overview', 'departments/PER', desk],
  ['02c-athlete-progress', 'departments/PER', desk, async p => p.getByTestId('athlete-progress').evaluate(e => { e.scrollIntoView({ block: 'start' }); scrollBy(0, -70); })],
  ['03-business-lens', 'departments/PER', desk, lens], ['04-opportunity-investigation', 'journey?tab=referrals&department=PER&status=open', desk], ['05-patient-profile', 'patients/PQ-1001?referralId=REF-0001', desk],
  ['06-action-centre', 'actions', desk], ['06b-action-detail', 'actions?actionId=ACT-0002', desk], ['07-growth-planning', 'planning', desk], ['08-revenue-and-opportunities', 'opportunities', desk], ['08b-revenue-detail', 'reports/mix', desk],
  ['09-todays-priorities-phone', 'priorities', phone], ['09a-todays-priorities', 'priorities', desk], ['09b-business-overview-phone', 'dashboard', phone], ['10-connected-systems', 'integrations', desk], ['10b-options-for-each-system', 'integrations?tab=options', desk],
  ['11-later-phases', 'later-phases', desk], ['11b-patient-idea', 'later-phases?view=patient', desk], ['11c-academy-idea', 'later-phases?view=academy', desk], ['12-busy-and-free-hours', 'utilisation?tab=hours', desk], ['12b-one-day', 'utilisation?tab=hours&day=1', desk], ['13-goals-by-role', 'utilisation?tab=goals', desk], ['14-lifecycle-and-retention', 'journey?tab=lifecycle', desk],
  ['15-lead-board', 'leads', desk], ['15b-book-assessment', 'leads', desk, async p => p.locator('.fd-book').first().click()], ['16-appointment-board', 'appointments?date=2026-12-04', desk], ['16b-past-day-with-missed', 'appointments?date=2026-11-27', desk], ['16c-missed-appointments', 'appointments/missed', desk], ['16d-mark-as-attended', 'appointments/TDY-0002', desk],
];

mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['scripts/serve-dist.mjs'], { env: { ...process.env, PORT: String(port) } });
await new Promise(r => server.stdout.once('data', r));
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });
try {
  for (const [name, route, viewport, act] of shots) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: viewport === phone ? 3 : 2, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(`http://localhost:${port}/#/${route}`);
    await page.locator('h1').waitFor();
    await page.waitForTimeout(1200);
    if (act) { await act(page); await page.waitForTimeout(700); }
    await page.screenshot({ path: `${out}/${name}.png` });
    await context.close();
    console.log(name);
  }
} finally { await browser.close(); server.kill(); }
