const { test, expect } = require('@playwright/test');
const axe = require('@axe-core/playwright');
const AxeBuilder = axe.default || axe.AxeBuilder || axe;

const shopLoaded = async (page) => {
  await page.goto('/');
  await expect(page.locator('.product-card')).toHaveCount(6); // wait for the products first
};

const summarize = (results) =>
  results.violations.map((v) => `${v.id}: ${v.nodes.length} element(s) - ${v.help}`);

test.describe('Accessibility: manual checks', () => {
  test('all images have alt text', async ({ page }) => {
    await shopLoaded(page);
    const images = page.locator('img');
    const count = await images.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const alt = await images.nth(i).getAttribute('alt');
      expect(alt, `Image number ${i + 1} is missing alt text`).toBeTruthy();
    }
  });

  test('all form inputs on the login page have labels', async ({ page }) => {
    await page.goto('/login.html');
    const inputs = page.locator('input:not([type="hidden"]):not([type="submit"])');
    const count = await inputs.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const input = inputs.nth(i);
      const id = await input.getAttribute('id');
      const ariaLabel = await input.getAttribute('aria-label');
      const hasLabel = id ? (await page.locator(`label[for="${id}"]`).count()) > 0 : false;
      expect(hasLabel || Boolean(ariaLabel), `Input "${id}" has no label`).toBe(true);
    }
  });

  test('there is one h1 and no skipped heading levels', async ({ page }) => {
    await shopLoaded(page);
    const levels = await page
      .locator('h1, h2, h3, h4, h5, h6')
      .evaluateAll((els) => els.map((el) => Number(el.tagName[1])));
    expect(levels.filter((l) => l === 1)).toHaveLength(1);
    for (let i = 1; i < levels.length; i++) {
      expect(levels[i] - levels[i - 1], `Heading order ${levels.join(', ')}`).toBeLessThanOrEqual(1);
    }
  });

  test('the cart button has an accessible name', async ({ page }) => {
    await shopLoaded(page);
    await expect(page.getByTestId('cart-button')).toHaveAccessibleName(/cart/i);
  });

  test('Place order can be reached with the Tab key', async ({ page }) => {
    await shopLoaded(page);
    const target = page.getByTestId('place-order');
    let reached = false;
    for (let i = 0; i < 30 && !reached; i++) {
      await page.keyboard.press('Tab');
      reached = await target.evaluate((el) => el === document.activeElement);
    }
    expect(reached, 'Place order was never focused by Tab').toBe(true);
  });
});

test.describe('Accessibility: axe-core scan', () => {
  test('the shop page has no detectable violations', async ({ page }) => {
    await shopLoaded(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(summarize(results), 'axe violations on the shop page').toEqual([]);
  });

  test('the login page has no detectable violations', async ({ page }) => {
    await page.goto('/login.html');
    const results = await new AxeBuilder({ page }).analyze();
    expect(summarize(results), 'axe violations on the login page').toEqual([]);
  });
});