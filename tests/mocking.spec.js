const { test, expect } = require('@playwright/test');

// Replace the products API with a fake answer
const mockProducts = (page, status, body) =>
  page.route('**/api/products*', (route) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
  );

test.describe('Mocking API responses', () => {
  test('shows exactly the products the API returns', async ({ page }) => {
    await mockProducts(page, 200, [
      { id: 1, name: 'Desk Lamp', price: 24.5, category: 'home', stock: 5 },
      { id: 2, name: 'Mouse Pad', price: 9.99, category: 'computing', stock: 9 },
    ]);
    await page.goto('/');
    await expect(page.locator('.product-card')).toHaveCount(2);
    await expect(page.getByText('Desk Lamp')).toBeVisible();
  });

  test('shows an error message when the products API fails', async ({ page }) => {
    page.on('pageerror', (err) => console.log('PAGE ERROR:', err.message));
    await mockProducts(page, 500, { error: 'Internal server error' });
    await page.goto('/');
    await expect(page.getByRole('alert')).toContainText('Could not load products');
  });

  test('an out-of-stock product cannot be added to the cart', async ({ page }) => {
    await mockProducts(page, 200, [
      { id: 1, name: 'Desk Lamp', price: 24.5, category: 'home', stock: 5 },
      { id: 2, name: 'Mouse Pad', price: 9.99, category: 'computing', stock: 0 },
    ]);
    await page.goto('/');
    const lamp = page.getByTestId('product-1');
    const pad = page.getByTestId('product-2');
    await expect(pad).toContainText('Out of stock');
    await expect(lamp.getByRole('button', { name: 'Add to cart' })).toBeEnabled();
    await expect(pad.getByRole('button', { name: 'Add to cart' })).toBeDisabled();
  });

  test('a failed payment keeps the cart and shows the server message', async ({ page, request }) => {
    const countBefore = (await (await request.get('/api/orders/count')).json()).count;
    await page.route('**/api/orders', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Payment failed' }),
      })
    );
    await page.goto('/');
    await expect(page.locator('.product-card')).toHaveCount(6);
    await page.getByTestId('product-6').getByRole('button', { name: 'Add to cart' }).click();
    await page.getByLabel('Full name').fill('Ada');
    await page.getByTestId('place-order').click();
    await expect(page.getByTestId('message')).toHaveText('Payment failed');
    await expect(page.getByTestId('cart-count')).toHaveText('1');
    const countAfter = (await (await request.get('/api/orders/count')).json()).count;
    expect(countAfter).toBe(countBefore); // the fake answer never reached the real server
  });
});