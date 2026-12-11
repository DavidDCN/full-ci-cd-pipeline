const { test, expect } = require('@playwright/test');

const addToCart = (page, id) =>
  page.getByTestId(`product-${id}`).getByRole('button', { name: 'Add to cart' }).click();

const orderCount = async (request) => (await (await request.get('/api/orders/count')).json()).count;

test.describe('Edge cases', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.product-card')).toHaveCount(6);
  });

  test('placing an order with an empty cart shows a message', async ({ page }) => {
    await page.getByLabel('Full name').fill('Ada');
    await page.getByTestId('place-order').click();
    await expect(page.getByTestId('message')).toHaveText('Your cart is empty.');
  });

  test('a name made only of spaces is rejected', async ({ page }) => {
    await addToCart(page, 1);
    await page.getByLabel('Full name').fill('     ');
    await page.getByTestId('place-order').click();
    await expect(page.getByTestId('message')).toHaveText('Please enter your name.');
  });

  test('accents and apostrophes in a name are kept', async ({ page }) => {
    await addToCart(page, 6);
    await page.getByLabel('Full name').fill("Zoë O'Brien-Smith");
    await page.getByTestId('place-order').click();
    await expect(page.getByTestId('message')).toContainText("Zoë O'Brien-Smith");
  });

  test('a negative quantity never gives a negative total', async ({ page }) => {
    await addToCart(page, 1);
    await page.getByLabel('Quantity for Wireless Headphones').fill('-2');
    await expect(page.getByTestId('total')).not.toContainText('-');
  });

  test('HTML typed into the name is shown as plain text', async ({ page }) => {
    await addToCart(page, 6);
    await page.getByLabel('Full name').fill('<b>Ada</b>');
    await page.getByTestId('place-order').click();
    await expect(page.getByTestId('message')).toContainText('<b>Ada</b>');
  });

  test('double-clicking Place order creates only one order', async ({ page, request }) => {
    const before = await orderCount(request);
    await addToCart(page, 6);
    await page.getByLabel('Full name').fill('Ada');
    await page.getByTestId('place-order').dblclick();
    await expect(page.getByTestId('message')).toContainText('Order VLT-');
    expect((await orderCount(request)) - before).toBe(1);
  });

  test('the API rejects a negative quantity', async ({ request }) => {
    const res = await request.post('/api/orders', {
      data: { name: 'Ada', items: [{ id: 1, qty: -1 }] },
    });
    expect(res.status()).toBe(400);
  });
});