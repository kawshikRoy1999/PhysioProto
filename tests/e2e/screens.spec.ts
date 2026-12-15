import { expect, open, test } from './helpers';

const ROUTES = ['dashboard', 'brief', 'departments', 'departments/PER', 'departments/PHY', 'journey', 'journey?tab=leads', 'journey?tab=lifecycle&stage=active', 'patients/PQ-1001', 'patients/PQ-1130?section=assessments',
  'utilisation', 'utilisation?tab=scorecards', 'utilisation?tab=heatmap', 'utilisation?staffId=S-PER-L2', 'reports/revenue', 'reports/mix?by=staff', 'reports/mix?by=equipment', 'reports/profitability', 'reports/outstanding', 'reports/referrals', 'reports/staff', 'reports/appointments', 'reports/assessments',
  'opportunities', 'opportunities?view=records', 'planning', 'planning?plan=capacity', 'actions', 'actions?view=all&by=department', 'actions?actionId=ACT-0002', 'integrations', 'integrations?tab=options', 'integrations?tab=quality', 'integrations?tab=checks', 'experiences', 'experiences?tab=partner'];

for (const [name, width, height] of [['phone', 390, 844], ['small phone', 360, 740], ['tablet', 768, 1024], ['laptop', 1366, 768], ['full HD', 1920, 1080]] as const) {
  test(`AC01 AC19 AC23 every route opens directly without sideways scrolling: ${name} ${width}`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width, height });
    const bad: string[] = [];
    for (const r of ROUTES) {
      await page.goto('about:blank');
      await open(page, r);
      await page.waitForTimeout(250);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 0) bad.push(`${r}: ${over}px too wide`);
      const text = await page.locator('main').innerText();
      if (/\bundefined\b|\bNaN\b|\[object |[Ll]orem ipsum|\bTODO\b/.test(text)) bad.push(`${r}: placeholder text`);
    }
    expect(bad).toEqual([]);
  });
}

test('AC23 every menu link opens a screen', async ({ page }) => {
  test.setTimeout(90_000);
  await open(page, 'dashboard');
  const links: string[] = [];
  const hrefs = () => page.locator('aside a[href], nav a[href]').evaluateAll(a => a.map(x => (x as HTMLAnchorElement).getAttribute('href')!));
  for (const g of ['Patient Journey', 'Staff & Resources', 'Reports']) { await open(page, { 'Patient Journey': 'journey', 'Staff & Resources': 'utilisation', Reports: 'reports/revenue' }[g]!); links.push(...await hrefs()); }
  expect(new Set(links).size).toBeGreaterThan(19);
  for (const l of new Set(links)) { await page.goto('/' + l.replace(/^\.?\//, '')); await expect(page.locator('h1')).toBeVisible(); await expect(page.locator('h1')).not.toHaveText(/not found/i); }
});

test('unknown address and unknown patient recover', async ({ page }) => {
  await open(page, 'nothing-here'); await expect(page.locator('h1')).toHaveText(/part of the demo/);
  await open(page, 'patients/PQ-9999'); await expect(page.locator('h1')).toHaveText(/not found/i);
});

test('AC19 daily brief on a phone: copy text and chat preview', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8091' });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'brief');
  await page.getByTestId('brief-copy').click();
  await expect(page.getByTestId('brief-copy')).toContainText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('13.80L');
});

test('keyboard: open and close Business Lens, focus returns', async ({ page }) => {
  await open(page, 'dashboard');
  const b = page.getByRole('button', { name: 'Open Business Lens' });
  await b.focus(); await page.keyboard.press('Enter');
  await expect(page.getByTestId('lens-input')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('lens-input')).toBeHidden();
  await expect(b).toBeFocused();
});

test('empty results explain what to do', async ({ page }) => {
  await open(page, 'opportunities?view=records&q=zzzz');
  await expect(page.getByText('No records match')).toBeVisible();
});
