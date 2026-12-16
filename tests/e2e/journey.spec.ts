import { expect, open, param, rupees, test } from './helpers';

test('AC24 complete demonstration journey', async ({ page }) => {
  // 1 Business
  await open(page, 'dashboard');
  const summary = page.getByTestId('executive-summary');
  await expect(summary).toContainText('13.80L');

  // 2 Reason: Performance Lab, then Business Lens
  await page.locator('tr', { hasText: 'Performance Lab' }).first().click();
  await expect(page).toHaveURL(/departments\/PER/);
  await expect(page.locator('h1')).toHaveText(/Performance Lab/);
  await expect(page.getByTestId('performance-lab')).toContainText('1,79,380');
  await page.getByRole('button', { name: 'Open Business Lens' }).click();
  await page.locator('[data-question]').first().click();
  const answer = page.getByTestId('lens-answer');
  await expect(answer).toBeVisible();
  await expect(answer.locator('.lens-metrics')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(answer).toBeHidden();

  // 3 Twelve open referrals, then a patient
  await page.getByText('Investigate 12 open referral opportunities').click();
  await expect(page).toHaveURL(/journey/);
  await page.locator('tbody tr', { hasText: 'Rahul Sharma' }).first().click();
  await expect(page).toHaveURL(/patients\/PQ-1001/);
  await expect(page.getByTestId('care-strip')).toContainText('Practitioner approved');

  // 4 Action
  await page.getByText('Assign follow-up', { exact: true }).first().click();
  await expect(page.getByText('Linked to referral REF-0001')).toBeVisible();
  await page.getByText('Create action', { exact: true }).click();
  await expect(page.getByText('saved in this browser', { exact: false }).last()).toBeVisible();
  await page.getByText('View action', { exact: true }).click();
  await expect(page).toHaveURL(/actions/);
  await expect(page.getByTestId('action-state')).toContainText('Open');

  // 5 Growth Planning
  await page.goto('/#/planning?department=PER');
  await expect(page.locator('[data-result=starts]')).toHaveText('6');
  expect(rupees(await page.locator('[data-result=sales]').innerText())).toBe(60000);

  // 6 Opportunity report
  await page.goto('/#/opportunities?department=PER&type=referral');
  await expect(page.locator('[data-category]')).toHaveCount(3);

  // 7 Connected Systems, 8 Today's Priorities
  await page.goto('/#/integrations');
  await expect(page.getByText('Simulated, nothing is connected')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/priorities');
  await expect(page.locator('[data-decision]')).toHaveCount(3);
  await expect(page.getByTestId('priorities-headline')).toContainText('13.80L');
});

test('AC04 filters stay through report, patient and Back', async ({ page }) => {
  await open(page, 'opportunities?location=L4&department=PHY&type=overdue&view=records');
  await page.locator('tbody tr').first().click();
  await page.getByText(/Open .*profile/).first().click();
  await expect(page).toHaveURL(/patients\//);
  await page.goBack();
  expect(param(page, 'location')).toBe('L4');
  expect(param(page, 'department')).toBe('PHY');
  expect(param(page, 'type')).toBe('overdue');
  await page.reload();
  await expect(page.locator('h1')).toBeVisible();
  expect(param(page, 'location')).toBe('L4');
});
