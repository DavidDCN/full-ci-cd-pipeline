const { test, expect } = require('@playwright/test');

// Simulate an unpredictable network: the products API answers after 0 to 300 ms
const slowRandomNetwork = (page) =>
  page.route('**/api/products*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, Math.random() * 300));
    await route.continue();
  });

test('BAD: guesses how long to wait', async ({ page }) => {
  await slowRandomNetwork(page);
  await page.goto('/');
  await page.waitForTimeout(150); // "should be enough"
  expect(await page.locator('.product-card').count()).toBe(6);
});

test('GOOD: waits for what it needs', async ({ page }) => {
  await slowRandomNetwork(page);
  await page.goto('/');
  await expect(page.locator('.product-card')).toHaveCount(6);
});