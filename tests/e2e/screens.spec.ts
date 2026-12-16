import { expect, open, test } from './helpers';

const ROUTES = ['dashboard', 'priorities', 'departments', 'departments/PER', 'departments/PHY', 'journey', 'journey?tab=leads', 'journey?tab=lifecycle&stage=active', 'patients/PQ-1001', 'patients/PQ-1130?section=assessments',
  'utilisation', 'utilisation?tab=goals', 'utilisation?tab=hours', 'utilisation?tab=hours&day=5&hour=13', 'utilisation?staffId=S-PER-L2', 'reports/revenue', 'reports/mix?by=staff', 'reports/mix?by=equipment', 'reports/profitability', 'reports/outstanding', 'reports/referrals', 'reports/staff', 'reports/appointments', 'reports/assessments',
  'opportunities', 'opportunities?view=records', 'planning', 'planning?plan=capacity', 'actions', 'actions?view=all&by=department', 'actions?actionId=ACT-0002', 'integrations', 'integrations?tab=options', 'integrations?tab=quality', 'integrations?tab=checks', 'later-phases', 'later-phases?view=patient', 'later-phases?view=academy'];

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

test('AC19 priorities on a phone: decisions, copy text and share preview', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8091' });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'priorities');
  await expect(page.locator('[data-decision]')).toHaveCount(3);
  await page.getByTestId('share-copy').click();
  await expect(page.getByTestId('share-copy')).toContainText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('13.80L');
  for (const c of ['email', 'whatsapp']) { await page.getByTestId(`share-${c}`).click(); await expect(page.getByTestId('share-text')).toContainText('nothing is sent'); await expect(page.getByTestId('share-text')).toContainText('To decide:'); }
});

test('earlier addresses still open', async ({ page }) => {
  for (const [old, now] of [['brief', 'priorities'], ['experiences', 'later-phases'], ['clients/PQ-1001', 'patients/PQ-1001']]) { await open(page, `${old}?location=L4`); await expect(page).toHaveURL(new RegExp(now)); expect(page.url()).toContain('location=L4'); }
});

test('earlier screen names do not appear', async ({ page }) => {
  for (const r of ['dashboard', 'priorities', 'departments/PER', 'utilisation?tab=goals', 'utilisation?tab=hours', 'journey?tab=lifecycle', 'patients/PQ-1001', 'integrations?tab=options', 'later-phases']) {
    await open(page, r);
    const seen = `${await page.title()} ${await page.locator('body').innerText()}`;
    expect(seen, r).not.toMatch(/command centre|daily brief|good morning|needs attention|360|heatmap|scorecard|keep (and|&) |replace|leakage/i);
  }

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

test('info popups are never cut off or off screen, and only one is open', async ({ page }) => {
  test.setTimeout(120_000);
  const bad: string[] = [];
  for (const width of [390, 1366]) {
    await page.setViewportSize({ width, height: 800 });
    for (const r of ['dashboard', 'departments/PER', 'opportunities', 'utilisation', 'actions', 'planning', 'reports/revenue']) {
      await open(page, r);
      await page.waitForTimeout(600);
      const icons = page.locator('main pq-info > button');
      for (let i = 0; i < await icons.count(); i++) {
        if (!await icons.nth(i).isVisible()) continue;
        await icons.nth(i).scrollIntoViewIfNeeded();
        await icons.nth(i).click();
        await page.waitForTimeout(200);
        const ok = await page.evaluate(() => {
          const open = [...document.querySelectorAll('pq-info .pq-pop')].filter(e => e.getClientRects().length), q = open[0]?.getBoundingClientRect();
          return open.length === 1 && q.left >= 0 && q.top >= 0 && q.right <= innerWidth && q.bottom <= innerHeight && [q.left + 8, q.right - 8].every(x => [q.top + 8, q.bottom - 8].every(y => open[0].contains(document.elementFromPoint(x, y))));
        });
        if (!ok) bad.push(`${width} ${r} #${i}`);
      }
    }
  }
  expect(bad).toEqual([]);
});

test('choosing a tab never moves the tabs', async ({ page }) => {
  test.setTimeout(120_000);
  const bad: string[] = [];
  for (const r of ['actions', 'utilisation?tab=goals', 'opportunities', 'journey?tab=lifecycle', 'reports/mix']) {
    await open(page, r);
    const group = page.locator('main .pq-seg').first();
    for (const width of [390, 768, 1024, 1100, 1140, 1280, 1366, 1440, 1536, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      const seen: { x: number; y: number }[] = [];
      for (const b of await group.locator('fluent-button').all()) {
        await b.evaluate(e => (e as HTMLElement).click());
        await page.waitForTimeout(60);
        seen.push(await group.evaluate(e => { const q = e.getBoundingClientRect(); return { x: q.left, y: q.top + scrollY }; }));
      }
      if (seen.some(p => Math.abs(p.x - seen[0].x) > 1 || Math.abs(p.y - seen[0].y) > 1)) bad.push(`${r} at ${width}`);
    }
  }
  expect(bad).toEqual([]);
});

test('Business Lens keeps the conversation, and its title and question box stay in view', async ({ page }) => {
  for (const width of [390, 1366]) {
    await page.setViewportSize({ width, height: 700 });
    await open(page, 'dashboard');
    await page.getByRole('button', { name: 'Open Business Lens' }).click();
    await page.locator('[data-question]').first().click();
    await expect(page.getByTestId('lens-answer')).toBeVisible();
    await page.getByTestId('lens-input').fill('which opportunity should we do first');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('lens-answer')).toContainText('Which opportunities should I prioritise?');
    await expect(page.locator('.lens-turn')).toHaveCount(2);
    await page.locator('.lens-next').scrollIntoViewIfNeeded();
    await expect(page.getByTestId('lens-ask')).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('heading', { name: 'Business Lens' })).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Start again' }).click();
    await expect(page.locator('.lens-turn')).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
});
