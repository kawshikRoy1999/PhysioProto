import { readFileSync } from 'node:fs';
import { expect, open, rupees, test } from './helpers';

test('AC02 AC03 dashboard figures open the report behind them', async ({ page }) => {
  await open(page, 'dashboard');
  await page.locator('pq-kpi', { hasText: 'Billed revenue' }).locator('a, button').first().click();
  await expect(page).toHaveURL(/reports|departments/);
  await page.goto('/#/reports/revenue');
  await expect(page.locator('tfoot')).toContainText('₹13,80,000');
});

test('AC05 AC06 Business Lens follows the filters, refuses unknown questions and links to records', async ({ page }) => {
  await open(page, 'departments/PER?location=L2');
  await page.getByRole('button', { name: 'Open Business Lens' }).click();
  const first = page.locator('[data-question]').first(), id = await first.getAttribute('data-question');
  await first.click();
  const one = await page.getByTestId('lens-answer').innerText();
  // A filter change while the drawer is open refreshes the same answer.
  await page.goto('/#/departments/PER?location=all');
  await expect.poll(() => page.getByTestId('lens-answer').innerText()).not.toBe(one);
  // Another screen (for example with browser Back) closes it.
  await page.goto('/#/reports/revenue');
  await expect(page.getByTestId('lens-input')).toBeHidden();
  await page.goto('/#/departments/PER?location=all');
  await expect(page.locator('h1')).toHaveText(/Performance Lab/);
  await page.getByRole('button', { name: 'Open Business Lens' }).click();
  await page.getByTestId('lens-input').fill('What will the weather be in Paris?');
  await page.getByTestId('lens-ask').click();
  await expect(page.locator('.lens-summary.is-unanswered')).toBeVisible();
  await page.locator(`[data-question="${id}"]`).click();
  const before = page.url();
  await page.locator('.lens-step').first().click();
  await expect.poll(() => page.url()).not.toBe(before);
});

test('AC07 opportunity categories are separate and have no grand total', async ({ page }) => {
  await open(page, 'opportunities');
  await expect(page.locator('[data-category]')).toHaveCount(3);
  await expect(page.locator('[data-category=Collection]')).toContainText('₹1,38,033');
  await expect(page.locator('main')).not.toContainText(/revenue loss|total opportunity/i);
});

test('AC08 AC09 planning reacts at once, respects capacity and resets', async ({ page }) => {
  await open(page, 'planning');
  const starts = page.locator('[data-result=starts]'), sales = page.locator('[data-result=sales]');
  await expect(starts).toHaveText('6');
  const set = async (id: string, v: string) => { await page.locator(id).fill(v); await page.locator(id).press('Tab'); };
  await set('#p-conv', '75'); await expect(starts).toHaveText('9');
  expect(rupees(await sales.innerText())).toBe(90000);
  await set('#p-slots', '4'); await expect(starts).toHaveText('4');
  await expect(page.getByTestId('plan-result')).toContainText('5 would wait');
  await page.reload(); await expect(starts).toHaveText('4');
  await page.getByTestId('plan-reset').click(); await expect(starts).toHaveText('6');
  await page.goto('/#/planning?plan=capacity'); await expect(page.locator('[data-result=visits]')).toBeVisible();
  await expect(page.locator('[data-case]')).toHaveCount(3);
});

test('AC10 AC11 referral count equals the list, and the patient agrees', async ({ page }) => {
  await open(page, 'opportunities?department=PER&type=referral&view=records');
  await expect(page.getByText('12 records')).toBeVisible();
  await page.goto('/#/journey?tab=referrals&department=PER&status=open');
  await expect(page.locator('main')).toContainText('12 ');
  await page.goto('/#/patients/PQ-1001?section=finance');
  await expect(page.locator('main')).toContainText('₹6,889');
});

test('AC12 AC13 AC14 AC22 action workflow: save, refresh, finish, cancel, no duplicates, reset', async ({ page }) => {
  await open(page, 'patients/PQ-1002');
  await page.getByText('Assign follow-up', { exact: true }).first().click();
  await page.getByText('Create action', { exact: true }).click();
  await page.getByText('View action', { exact: true }).click();
  const state = page.getByTestId('action-state');
  await expect(state).toContainText('Open');
  await page.reload();
  await expect(state).toContainText('Open');
  await page.getByText('Start work', { exact: true }).click();
  await expect(state).toContainText('In progress');
  await page.locator('#ac-note textarea').fill('Consultation agreed by phone.');
  await page.getByText('Mark as completed', { exact: true }).click();
  await expect(state).toContainText('Completed');
  await expect(page.getByText('Consultation agreed by phone.').first()).toBeVisible();
  // The referral is still open: finishing a task is not a conversion.
  await page.goto('/#/patients/PQ-1002');
  await expect(page.locator('main')).toContainText('1 open referral');

  await page.goto('/#/patients/PQ-1003');
  await page.getByText('Assign follow-up', { exact: true }).first().click();
  await page.getByText('Create action', { exact: true }).click();
  await page.getByText('Close', { exact: true }).last().click();
  await expect(page.getByText('View existing action')).toBeVisible();
  await page.getByText('View existing action').click();
  await page.getByText('Cancel this action').click();
  await page.locator('#ac-note textarea').fill('Patient moved away.');
  await page.getByText('Cancel action', { exact: true }).click();
  await expect(state).toContainText('Cancelled');
  await expect(page.getByText('Patient moved away.').first()).toBeVisible();

  await page.goto('/#/actions?view=all');
  await expect(page.locator('tbody tr')).toHaveCount(7);
  await page.locator('[aria-haspopup=menu]').first().click();
  await page.getByRole('menuitem', { name: /Reset demo/ }).click();
  await page.getByText('Reset demo', { exact: true }).last().click();
  await page.goto('/#/actions?view=all');
  await expect(page.locator('tbody tr')).toHaveCount(5);
});

test('AC12 overdue is derived and actions group by employee', async ({ page }) => {
  await open(page, 'actions?view=overdue');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByText('By employee', { exact: true }).click();
  await expect(page.getByTestId('action-groups').locator('button')).toHaveCount(1);
});

test('AC15 goals change with the role', async ({ page }) => {
  await open(page, 'utilisation?tab=goals');
  const head = page.getByTestId('scorecard').locator('thead');
  const therapist = await head.innerText();
  await page.locator('fluent-button', { hasText: 'Reception' }).click();
  await expect.poll(() => head.innerText()).not.toBe(therapist);
});

test('AC16 a weekday opens its hours and visits', async ({ page }) => {
  await open(page, 'utilisation?tab=hours');
  await page.locator('[data-day="5"]').click();
  await expect(page.locator('[data-hour="13"]')).toContainText('3 of 3 hours');
  await page.locator('[data-hour="13"]').click();
  await expect(page.getByText('Attended visits, 13:00 to 14:00 (3)')).toBeVisible();
});

test('AC17 each device measure has one unit', async ({ page }) => {
  await open(page, 'patients/PQ-1001?section=assessments');
  await expect(page.locator('[data-metric]')).toHaveCount(7);
  await expect(page.locator('[data-metric="Peak power"]')).toContainText(' W');
  await expect(page.locator('pq-athlete-progress')).toContainText('not a diagnosis');
});

test('AC18 systems are marked simulated, no replacement is decided and the checks match', async ({ page }) => {
  await open(page, 'integrations');
  await expect(page.locator('[data-source]')).toHaveCount(7);
  await page.goto('/#/integrations?tab=options');
  await expect(page.getByTestId('system-options')).toContainText('Nothing is decided yet');
  await page.goto('/#/integrations?tab=checks');
  await expect(page.getByTestId('reconciliation')).toContainText('All 8 match');
});

test('AC20 previews are marked as previews', async ({ page }) => {
  await open(page, 'later-phases');
  await expect(page.locator('[data-phase]')).toHaveCount(3);
  await page.getByText('See the idea').first().click();
  await expect(page.getByText('Idea only, not built')).toBeVisible();
  await expect(page.getByTestId('patient-preview')).toContainText('Approved by');
  await page.goto('/#/later-phases?view=academy');
  await expect(page.getByTestId('partner-preview')).not.toContainText('PQ-');
});

for (const [route, total] of [['revenue', 1380000], ['mix', 1380000], ['profitability', 1380000], ['outstanding', 1380000], ['referrals', 0], ['staff', 0], ['appointments', 0], ['assessments', 0]] as const) {
  test(`AC21 CSV export: ${route}`, async ({ page }) => {
    await open(page, `reports/${route}`);
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByText('Download CSV', { exact: true }).click()]);
    expect(file.suggestedFilename()).toMatch(/\.csv$/);
    const lines = readFileSync((await file.path())!, 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/);
    expect(lines.length).toBeGreaterThan(1);
    if (total) {
      const col = lines[0].split(',').findIndex(h => /^"?(Billed revenue|Billed)"?$/.test(h));
      const cells = (l: string) => [...l.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map(m => m[1].replace(/"/g, ''));
      expect(lines.slice(1).reduce((a, l) => a + Number(cells(l)[col]), 0)).toBe(total);
    }
  });
}
