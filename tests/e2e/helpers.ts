import { expect, Page, test as base } from '@playwright/test';

/** Every test fails if the page logs an error, throws, or asks another server for anything. */
export const test = base.extend<{ guard: void }>({
  guard: [async ({ page }, use) => {
    const problems: string[] = [];
    page.on('console', m => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
    page.on('pageerror', e => problems.push(`exception: ${e.message}`));
    page.on('request', r => { const u = r.url(); if (!/^(http:\/\/localhost:8091|data:|blob:)/.test(u)) problems.push(`outside request: ${u}`); });
    await use();
    expect(problems).toEqual([]);
  }, { auto: true }],
});
export { expect };

export const open = async (page: Page, route: string) => { await page.goto('about:blank'); await page.goto(`/#/${route}`); await expect(page.locator('h1')).toBeVisible(); };
export const param = (page: Page, name: string) => new URLSearchParams(page.url().split('?')[1] ?? '').get(name);
export const drawer = (page: Page) => page.locator('fluent-drawer dialog[open], fluent-drawer[open], fluent-dialog[open], dialog[open]').first();
export const rupees = (s: string) => Number(s.replace(/[^\d.-]/g, ''));
