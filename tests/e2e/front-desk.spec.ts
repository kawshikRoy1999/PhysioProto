import { Page } from '@playwright/test';
import { expect, open, param, test } from './helpers';

/** Fluent buttons keep their role inside the element, so they are found by their text. */
const btn = (page: Page, text: string) => page.locator('fluent-button:visible').getByText(text, { exact: true }).last();

test('lead board: add an enquiry, book the assessment, see it on the day board', async ({ page }) => {
  await open(page, 'leads');
  await expect(page.getByTestId('lead-headline')).toHaveText('7 people are waiting for a first reply');
  await btn(page, 'New enquiry').click();
  await btn(page, 'Save enquiry').click();
  await expect(page.getByText('Enter the person’s name.')).toBeVisible();
  await page.locator('#ef-name input').fill('Test Person');
  await page.locator('#ef-phone input').fill('00000 99999');
  await page.locator('#ef-source').click();
  await page.locator('#ef-source fluent-option', { hasText: 'WhatsApp' }).click();
  await btn(page, 'Save enquiry').click();
  await expect(page.getByTestId('lead-headline')).toHaveText('8 people are waiting for a first reply');

  await page.getByRole('button', { name: 'Book an assessment for Test Person' }).click();
  await expect(page.getByTestId('booking-times').getByRole('button', { name: /^9:00/ })).toBeDisabled(); // it is 9:30
  await page.getByTestId('booking-times').getByRole('button', { name: '10:00' }).click();
  await btn(page, 'Book').click();
  await expect(page.getByTestId('booking-done')).toContainText('Mon, 30 Nov, 10:00');
  await btn(page, 'Show on the day board').click();
  await expect(page.locator('[data-row="S-PHY-L1"] td[data-hour="10"]')).toContainText('Test Person');

  await page.reload();
  await expect(page.locator('[data-row="S-PHY-L1"] td[data-hour="10"]')).toContainText('Test Person');
  await open(page, 'leads');
  await expect(page.locator('[data-stage="assessment"]')).toContainText('Assessment booked10');
});

test('lead board: a reason is needed for Not now, and reset brings everything back', async ({ page }) => {
  await open(page, 'leads?leadId=ENQ-0007');
  await page.getByRole('button', { name: 'Not now', exact: true }).click();
  await page.getByRole('button', { name: 'Price', exact: true }).click();
  await btn(page, 'Move to Not now').click();
  await expect(page.locator('[data-stage="lost"] [data-lead="ENQ-0007"]')).toContainText('Price');
  await expect(page.getByTestId('lead-headline')).toHaveText('6 people are waiting for a first reply');
  await page.getByRole('button', { name: 'Founder menu' }).click();
  await page.getByRole('menuitem', { name: /Reset demo/ }).click();
  await page.getByText('Reset demo', { exact: true }).last().click();
  await open(page, 'leads');
  await expect(page.getByTestId('lead-headline')).toHaveText('7 people are waiting for a first reply');
});

/** Moves in small steps, as a hand does. With one jump, a busy Edge sometimes never starts the drag. */
async function drag(page: Page, lead: string, stage: string) {
  const from = (await page.locator(`[data-lead="${lead}"]`).boundingBox())!, to = (await page.locator(`[data-stage="${stage}"] .fd-stage-head`).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 12, from.y + 26, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
}

test('lead board: dragging a lead to another stage', async ({ page }) => {
  await open(page, 'leads');
  await drag(page, 'ENQ-0001', 'contacted');
  await expect(page.getByTestId('lead-headline')).toHaveText('6 people are waiting for a first reply');
  await drag(page, 'ENQ-0002', 'assessment');
  await expect(page.getByRole('heading', { name: 'Book assessment' })).toBeVisible();
});

test('appointment board: move the visit that is booked twice, then cancel it', async ({ page }) => {
  await open(page, 'appointments?date=2026-12-04');
  await expect(page.getByTestId('day-summary')).toContainText('1 hour is booked twice.');
  await page.getByTestId('day-grid').getByRole('button', { name: /Demo Patient 206/ }).click();
  await expect(page.getByTestId('appointment-state')).toContainText('It can be marked as attended on the day.');
  await expect(page.locator('fluent-button:visible').getByText('Mark as attended')).toHaveCount(0);
  await page.getByRole('button', { name: 'Move to another time' }).click();
  await page.getByTestId('booking-times').getByRole('button', { name: '10:00' }).click();
  await btn(page, 'Move visit').click();
  await expect(page.getByTestId('booking-done')).toContainText('Fri, 4 Dec, 10:00');
  await btn(page, 'Show on the day board').click();
  await expect(page.getByTestId('day-summary')).not.toContainText('booked twice');
  await page.getByTestId('day-grid').getByRole('button', { name: /Demo Patient 206/ }).click();
  await page.getByRole('button', { name: 'Cancel this appointment' }).click();
  await btn(page, 'Cancel appointment').click();
  await expect(page.getByTestId('appointment-state')).toContainText('Cancelled');
  await open(page, 'appointments?date=2026-12-04');
  await expect(page.getByTestId('day-grid')).not.toContainText('Demo Patient 206');
});

test('a missed appointment is red, opens the missed list, and can be marked as attended', async ({ page }) => {
  await open(page, 'appointments?date=2026-11-27');
  await expect(page.getByTestId('day-summary')).toContainText('3 missed.');
  const red = page.getByTestId('day-grid').locator('[data-kind="missed"]').first();
  await expect(red).toHaveCSS('background-color', 'rgb(180, 35, 24)');
  await red.click();
  await expect(page.locator('h1')).toHaveText('Missed appointments');
  const total = Number((await page.locator('#ma-h').innerText()).match(/\d+/)![0]);
  await expect(page.getByTestId('picked')).toContainText('missed on Fri, 27 Nov');
  await page.getByRole('button', { name: 'Open this appointment' }).click();
  await btn(page, 'Mark as attended').click();
  await expect(page.locator('#ap-h')).toHaveText('Attended');
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Missed appointments' }).click();
  await expect(page.locator('#ma-h')).toHaveText(`${total - 1} missed, all dates`);
  await open(page, 'appointments?date=2026-11-27');
  await expect(page.getByTestId('day-summary')).toContainText('2 missed.');
});

test('missed appointments: date range', async ({ page }) => {
  await open(page, 'appointments/missed');
  await page.getByRole('button', { name: 'Last 7 days' }).click();
  await expect(page.locator('#ma-h')).toHaveText('15 missed since 23 Nov 2026');
  await page.locator('#ma-to').click();
  await page.locator('[data-iso="2026-11-24"]').click();
  await expect(page.locator('#ma-h')).toHaveText('6 missed from 23 Nov 2026 to 24 Nov 2026');
  await expect(page.locator('pq-data-table tbody tr')).toHaveCount(6);
  await page.locator('pq-data-table tbody tr').first().click(); // the range is kept on the way back
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Missed appointments' }).click();
  await expect(page.locator('#ma-h')).toContainText('from 23 Nov 2026 to 24 Nov 2026');
  await page.getByRole('button', { name: 'All dates', exact: true }).last().click();
  await expect(page.locator('#ma-h')).toContainText('all dates');
});

test('a visit of today is marked as attended, and undone', async ({ page }) => {
  await open(page, 'appointments');
  await expect(page.getByTestId('day-summary')).toContainText('attended so far');
  await page.getByTestId('day-grid').getByRole('button', { name: /, Booked$/ }).first().click();
  await btn(page, 'Mark as attended').click();
  await expect(page.locator('#ap-h')).toHaveText('Attended');
  await btn(page, 'Undo').click();
  await expect(page.locator('#ap-h')).toContainText('Today at');
});

test('appointment board: any past or future day, rooms and an open hour', async ({ page }) => {
  await open(page, 'appointments?date=2024-02-29');
  await expect(page.getByText('No appointments stored for this day')).toBeVisible();
  await page.getByRole('button', { name: 'Previous day' }).click();
  expect(param(page, 'date')).toBe('2024-02-28');
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  expect(param(page, 'date')).toBe('2026-11-30');
  await open(page, 'appointments?date=2027-12-31');
  await page.getByRole('button', { name: 'Next day' }).click();
  expect(param(page, 'date')).toBe('2028-01-01');
  await btn(page, 'Room').click();
  await page.getByTestId('day-grid').getByRole('button', { name: 'Book Physiotherapy room at 11:00' }).first().click();
  await expect(page.getByTestId('booking-times').getByRole('button', { name: '11:00' })).toHaveAttribute('aria-pressed', 'true');
});

test('front desk fits every width', async ({ page }) => {
  for (const [w, h] of [[360, 740], [820, 1100], [1100, 700], [1920, 1000]]) for (const r of ['leads', 'appointments', 'appointments/missed', 'appointments/TDY-0001']) {
    await page.setViewportSize({ width: w, height: h });
    await open(page, r);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${r} at ${w}`).toBeLessThanOrEqual(0);
  }
});

test('long dropdowns can be searched, short ones have no search field', async ({ page }) => {
  await open(page, 'appointments');
  await btn(page, 'New booking').click();
  const patient = page.locator('#bf-patient'), field = patient.getByPlaceholder('Search'), shown = patient.locator('fluent-option:visible');
  await patient.click();
  await expect(field).toBeFocused();
  await field.fill('verma neha'); // words in any order
  await expect(shown).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(patient.locator('[slot="control"]')).toContainText('Neha Verma');
  await expect(page.locator('#bf-name')).toHaveCount(0);

  await page.keyboard.type('PQ-1011'); // straight on the closed dropdown, by patient number
  await expect(field).toHaveValue('PQ-1011');
  await shown.first().click();
  await expect(patient.locator('[slot="control"]')).toContainText('Riya Sen');
  await expect(patient.locator('fluent-option.pq-off')).toHaveCount(0);

  await patient.click();
  await field.fill('nobody');
  await expect(patient.getByText('Nothing matches “nobody”.')).toBeVisible();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Book a visit' })).toBeVisible();
  await expect(patient.locator('[slot="control"]')).toContainText('Riya Sen');
  await expect(page.locator('#bf-staff').locator('.pq-search')).toHaveCount(0);
});

test('the location filter can be searched', async ({ page }) => {
  await open(page, 'dashboard');
  await page.locator('#f-location').click();
  await page.locator('#f-location').getByPlaceholder('Search').fill('nerul');
  await page.keyboard.press('Enter');
  await expect.poll(() => param(page, 'location')).toBe('L5');
});
