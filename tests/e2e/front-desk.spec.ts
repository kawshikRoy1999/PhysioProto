import { expect, open, param, test } from './helpers';

test('lead board: add an enquiry, book the assessment, see it on the day board', async ({ page }) => {
  await open(page, 'leads');
  await expect(page.getByTestId('lead-headline')).toHaveText('7 people are waiting for a first reply');
  await page.getByRole('button', { name: 'New enquiry', exact: true }).click();
  await page.getByRole('button', { name: 'Save enquiry' }).click();
  await expect(page.getByText('Enter the person’s name.')).toBeVisible();
  await page.locator('#ef-name input').fill('Test Person');
  await page.locator('#ef-phone input').fill('00000 99999');
  await page.locator('#ef-source').click();
  await page.locator('#ef-source fluent-option', { hasText: 'WhatsApp' }).click();
  await page.getByRole('button', { name: 'Save enquiry' }).click();
  await expect(page.getByTestId('lead-headline')).toHaveText('8 people are waiting for a first reply');

  await page.getByRole('button', { name: 'Book an assessment for Test Person' }).click();
  await expect(page.getByTestId('booking-times').getByRole('button', { name: /9:00/ })).toBeDisabled();
  await page.getByTestId('booking-times').getByRole('button', { name: '11:00' }).click();
  await page.getByRole('button', { name: 'Book', exact: true }).click();
  await expect(page.getByTestId('booking-done')).toContainText('Tue, 1 Dec, 11:00');
  await page.getByRole('button', { name: 'Show on the day board' }).click();
  await expect(page.locator('[data-row="S-PHY-L1"] td[data-hour="11"]')).toContainText('Test Person');

  await page.reload();
  await expect(page.locator('[data-row="S-PHY-L1"] td[data-hour="11"]')).toContainText('Test Person');
  await open(page, 'leads');
  await expect(page.locator('[data-stage="assessment"]')).toContainText('Assessment booked10');
});

test('lead board: a reason is needed for Not now, and reset brings everything back', async ({ page }) => {
  await open(page, 'leads?leadId=ENQ-0007');
  await page.getByRole('button', { name: 'Not now', exact: true }).click();
  await page.getByRole('button', { name: 'Price', exact: true }).click();
  await page.getByRole('button', { name: 'Move to Not now' }).click();
  await expect(page.locator('[data-stage="lost"] [data-lead="ENQ-0007"]')).toContainText('Price');
  await expect(page.getByTestId('lead-headline')).toHaveText('6 people are waiting for a first reply');
  await page.getByRole('button', { name: 'Founder menu' }).click();
  await page.getByRole('menuitem', { name: /Reset demo/ }).click();
  await page.getByText('Reset demo', { exact: true }).last().click();
  await open(page, 'leads');
  await expect(page.getByTestId('lead-headline')).toHaveText('7 people are waiting for a first reply');
});

test('lead board: dragging a lead to another stage', async ({ page }) => {
  await open(page, 'leads');
  await page.locator('[data-lead="ENQ-0001"]').dragTo(page.locator('[data-stage="contacted"] .fd-stage-head'));
  await expect(page.getByTestId('lead-headline')).toHaveText('6 people are waiting for a first reply');
  await page.locator('[data-lead="ENQ-0002"]').dragTo(page.locator('[data-stage="assessment"] .fd-stage-head'));
  await expect(page.getByRole('heading', { name: 'Book assessment' })).toBeVisible();
});

test('appointment board: move the visit that is booked twice, then cancel it', async ({ page }) => {
  await open(page, 'appointments?date=2026-12-04');
  await expect(page.getByTestId('day-summary')).toContainText('1 hour is booked twice.');
  await page.getByTestId('day-grid').getByRole('button', { name: /Demo Patient 206/ }).click();
  await page.getByRole('button', { name: 'Move visit' }).click();
  await page.getByTestId('booking-times').getByRole('button', { name: '10:00' }).click();
  await page.getByRole('button', { name: 'Move visit' }).click();
  await expect(page.getByTestId('booking-done')).toContainText('Fri, 4 Dec, 10:00');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByTestId('day-summary')).not.toContainText('booked twice');
  await page.getByTestId('day-grid').getByRole('button', { name: /Demo Patient 206/ }).click();
  await page.getByRole('button', { name: 'Cancel this visit' }).click();
  await page.getByRole('button', { name: 'Cancel visit', exact: true }).click();
  await expect(page.getByTestId('day-grid')).not.toContainText('Demo Patient 206');
});

test('appointment board: days, rooms and an open hour', async ({ page }) => {
  await open(page, 'appointments?date=2026-11-29');
  await page.getByRole('button', { name: 'Next day' }).click();
  await expect(page.getByText('No clinic hours on Mon, 30 Nov')).toBeVisible();
  await page.getByRole('button', { name: 'Next day' }).click();
  expect(param(page, 'date')).toBe('2026-12-01');
  await page.getByRole('button', { name: 'Room', exact: true }).click();
  await page.getByRole('button', { name: 'Book Physiotherapy room at 11:00' }).first().click();
  await expect(page.getByTestId('booking-times').getByRole('button', { name: '11:00' })).toHaveAttribute('aria-pressed', 'true');
});

test('front desk fits every width', async ({ page }) => {
  for (const [w, h] of [[360, 740], [820, 1100], [1100, 700], [1920, 1000]]) for (const r of ['leads', 'appointments']) {
    await page.setViewportSize({ width: w, height: h });
    await open(page, r);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${r} at ${w}`).toBeLessThanOrEqual(0);
  }
});
