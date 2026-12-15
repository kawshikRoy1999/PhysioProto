// Takes the presentation screenshots from the production build. Run "npm run build" first, then "npm run screens".
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const port = 8092, out = 'presentation-assets';
const desk = { width: 1600, height: 900 }, phone = { width: 390, height: 844 };
const lens = async p => { await p.getByRole('button', { name: 'Open Business Lens' }).click(); await p.locator('[data-question]').first().click(); };
const shots = [
  ['01-executive-command-centre', 'dashboard', desk], ['02-performance-lab', 'departments/PER', desk, async p => p.getByTestId('performance-lab').scrollIntoViewIfNeeded()], ['02b-performance-lab-overview', 'departments/PER', desk],
  ['02c-athlete-progress', 'departments/PER', desk, async p => p.getByTestId('athlete-progress').evaluate(e => { e.scrollIntoView({ block: 'start' }); scrollBy(0, -70); })],
  ['03-business-lens', 'departments/PER', desk, lens], ['04-opportunity-investigation', 'journey?tab=referrals&department=PER&status=open', desk], ['05-patient-profile', 'patients/PQ-1001?referralId=REF-0001', desk],
  ['06-action-centre', 'actions', desk], ['06b-action-detail', 'actions?actionId=ACT-0002', desk], ['07-growth-planning', 'planning', desk], ['08-revenue-and-opportunities', 'opportunities', desk], ['08b-revenue-detail', 'reports/mix', desk],
  ['09-daily-brief-phone', 'brief', phone], ['09b-command-centre-phone', 'dashboard', phone], ['10-connected-systems', 'integrations', desk], ['10b-keep-connect-or-replace', 'integrations?tab=options', desk],
  ['11-future-patient-view', 'experiences?persona=sport', desk], ['11b-future-partner-view', 'experiences?tab=partner', desk], ['12-week-by-hour', 'utilisation?tab=heatmap', desk], ['13-scorecards', 'utilisation?tab=scorecards', desk], ['14-lifecycle-and-retention', 'journey?tab=lifecycle', desk],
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
