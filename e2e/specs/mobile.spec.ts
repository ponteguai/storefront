import type { Locator } from '@playwright/test';
import { getOrder, listOrders, placeOrder } from '../harness.js';
import { expect, test } from '../fixtures/index.js';
import { addButton, cartLink, fillCheckout, quantityField } from '../fixtures/storefront.js';

const PRODUCTS = [
  { name: 'Carregador Turbo', priceCents: 8990 },
  { name: 'Cabo USB-C', priceCents: 1990 },
];

// A phone: touch, small viewport
test.use({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });

const expectTouchTarget = async (locator: Locator, name: string) => {
  const box = await locator.boundingBox();
  expect(box, `${name} is rendered`).not.toBeNull();
  expect(box!.height, `${name} height`).toBeGreaterThanOrEqual(44);
  expect(box!.width, `${name} width`).toBeGreaterThanOrEqual(44);
};

test.describe('mobile viewport (375 x 667)', () => {
  test('the catalog fits the screen, with a search field and touch-sized controls', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    await page.goto(`/${shop.slug}`);

    await expect(page.getByRole('searchbox', { name: 'Buscar produtos' })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, 'horizontal scroll').toBeLessThanOrEqual(0);

    await expectTouchTarget(cartLink(page), 'cart link');
    await expectTouchTarget(addButton(page, 'Carregador Turbo'), 'add button');
    await expectTouchTarget(page.getByRole('searchbox', { name: 'Buscar produtos' }), 'search field');

    // Two columns of products on a phone
    const [first, second] = await page.getByRole('main').getByRole('listitem').all();
    const a = await first!.boundingBox();
    const b = await second!.boundingBox();
    expect(Math.abs(a!.y - b!.y)).toBeLessThan(2);
  });

  test('buying works with taps: add, change quantity, check out and see the order', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    await page.goto(`/${shop.slug}`);
    await addButton(page, 'Carregador Turbo').tap();
    await expect(cartLink(page)).toHaveAccessibleName('Carrinho, 1 item');
    await cartLink(page).tap();

    await expectTouchTarget(page.getByRole('button', { name: 'Aumentar quantidade de Carregador Turbo' }), 'plus button');
    await page.getByRole('button', { name: 'Aumentar quantidade de Carregador Turbo' }).tap();
    await expect(quantityField(page, 'Carregador Turbo')).toHaveValue('2');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await expect(page.getByText('Preços confirmados pela loja.')).toBeVisible();
    await page.getByRole('link', { name: 'Finalizar compra' }).tap();

    await expect(page.getByRole('button', { name: 'Confirmar pedido' })).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await fillCheckout(page);
    await page.getByRole('button', { name: 'Confirmar pedido' }).tap();

    await expect(page).toHaveURL(/\/pedido\/[^/?]+\?aviso=sem-pagamento$/);
    await expect(page.getByRole('heading', { level: 1, name: /^Pedido #/ })).toBeVisible();
    await expect(page.getByText('2 × Carregador Turbo')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test('the order page does not overflow with long tracking codes and several parcels', async ({ page, provision, stack }) => {
    const shop = await provision({ products: PRODUCTS });
    const order = await placeOrder(stack, shop.slug, [{ productId: shop.products[0]!.id, quantity: 1 }, { productId: shop.products[1]!.id, quantity: 1 }]);
    const [summary] = await listOrders(shop.api);
    const detail = await getOrder(shop.api, summary!.id);
    await shop.api.post(`/orders/${detail.id}/mark-paid`);
    await shop.api.post(`/orders/${detail.id}/shipments`, { items: [{ orderItemId: detail.items[0]!.id, quantity: 1 }], carrier: 'Transportadora com nome bem comprido Ltda', trackingCode: 'XX1234567890123456789012345678901234567890BR' });
    await shop.api.post(`/orders/${detail.id}/shipments`, { items: [{ orderItemId: detail.items[1]!.id, quantity: 1 }] });

    await page.goto(`/${shop.slug}/pedido/${order.token}`);
    await expect(page.getByText('Envio 1 de 2')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
});
