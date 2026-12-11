const { test, expect } = require('@playwright/test');

test.describe('Volt Shop: happy path', () => {
  test('home page shows 6 products', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.product-card')).toHaveCount(6);
  });

  test('adding a product updates the cart', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('product-1').getByRole('button', { name: 'Add to cart' }).click();
    await expect(page.getByTestId('cart-count')).toHaveText('1');
    await expect(page.getByTestId('total')).toHaveText('$79.99');
  });

  test('a customer can place an order', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('product-3').getByRole('button', { name: 'Add to cart' }).click();
    await page.getByLabel('Full name').fill('Ada Lovelace');
    await page.getByTestId('place-order').click();
    await expect(page.getByTestId('message')).toContainText('Order VLT-');
    await expect(page.getByTestId('message')).toContainText('$39.50');
  });

  test('the demo user can log in', async ({ page }) => {
    await page.goto('/login.html');
    await page.getByLabel('Email').fill('demo@volt.test');
    await page.getByLabel('Password').fill('volt1234');
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page.getByTestId('login-message')).toContainText('Welcome back');
  });

  test('a wrong password shows an error', async ({ page }) => {
    await page.goto('/login.html');
    await page.getByLabel('Email').fill('demo@volt.test');
    await page.getByLabel('Password').fill('nope');
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page.getByTestId('login-message')).toHaveText('Invalid email or password');
  });
});