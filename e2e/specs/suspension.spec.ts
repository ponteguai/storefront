import { ApiClient } from '../harness.js';
import { ADMIN_CLERK_USER_ID } from '../harness.js';
import { placeOrderFor } from '../harness.js';
import { uniqueSuffix, userFor } from '../harness.js';
import { expect, test } from '../fixtures/index.js';
import { addButton, cartLink, fillCheckout } from '../fixtures/storefront.js';

const ITEM = [{ name: 'Fone Premium', priceCents: 10000 }];

test.describe('suspended tenant, seen by buyers', () => {
  // Both the unknown and the suspended store answer 404, which the browser logs
  test.use({ allowedConsoleErrors: /status of (404|400)/ });

  test('a suspended store is indistinguishable from one that never existed: same status, same page, no hint of why', async ({ page, provision, stack }) => {
    const shop = await provision({ products: ITEM, storeName: 'Loja Secreta Ltda' });
    const { placed } = await placeOrderFor(stack, shop);
    const reason = 'Motivo interno confidencial da suspensão';
    await userFor(stack, ADMIN_CLERK_USER_ID).client.post(`/admin/tenants/${shop.tenantId}/suspend`, { reason });
    const unknownSlug = `loja-fantasma-${uniqueSuffix()}`;

    const snapshot = async (slug: string, path: string) => {
      const response = await page.goto(`/${slug}${path}`);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      return {
        status: response?.status(),
        robots: response?.headers()['x-robots-tag'],
        title: await page.title(),
        text: (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim(),
        html: await page.content(),
      };
    };

    const paths = ['', `/produto/${shop.products[0]!.id}`, '/carrinho', '/checkout', '/pedido', `/pedido/${placed.token}`];
    for (const path of paths) {
      const suspended = await snapshot(shop.slug, path);
      const unknown = await snapshot(unknownSlug, path);
      expect(suspended.status, path).toBe(404);
      expect({ status: suspended.status, robots: suspended.robots, title: suspended.title, text: suspended.text }, path).toEqual({
        status: unknown.status,
        robots: unknown.robots,
        title: unknown.title,
        text: unknown.text,
      });
      expect(suspended.text).toContain('Loja não encontrada');
      for (const secret of ['Loja Secreta', 'confidencial', reason, 'tenant_suspended', 'suspended', 'suspensão', 'suspensa']) {
        expect(suspended.html.toLowerCase(), `${path}: ${secret}`).not.toContain(secret.toLowerCase());
      }
    }
    // Neither robots.txt nor the sitemap reveal or list the store
    for (const file of ['robots.txt', 'sitemap.xml']) {
      const response = await page.request.get(`/${shop.slug}/${file}`);
      const unknown = await page.request.get(`/${unknownSlug}/${file}`);
      expect(response.status(), file).toBe(unknown.status());
    }
  });

  test('a buyer who is about to pay when the store is suspended cannot complete the order, and is told so politely', async ({ page, provision, stack }) => {
    const shop = await provision({ products: ITEM });
    await page.goto(`/${shop.slug}`);
    await addButton(page, 'Fone Premium').click();
    await expect(cartLink(page)).toHaveAccessibleName('Carrinho, 1 item');
    await page.goto(`/${shop.slug}/checkout`);
    await expect(page.getByRole('button', { name: 'Confirmar pedido' })).toBeEnabled();
    await fillCheckout(page);

    const admin = userFor(stack, ADMIN_CLERK_USER_ID).client;
    await admin.post(`/admin/tenants/${shop.tenantId}/suspend`, { reason: 'Suspensão durante a compra' });
    await page.getByRole('button', { name: 'Confirmar pedido' }).click();

    // The buyer gets a friendly message (never the reason), stays on the checkout and the button works again
    const alert = page.getByRole('alert').filter({ hasText: /\w/ });
    await expect(alert.first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confirmar pedido' })).toBeEnabled();
    expect(await page.locator('body').innerText()).not.toMatch(/Suspensão durante a compra|suspensa|suspended/i);
    await expect(page).toHaveURL(/\/checkout$/);

    // Nothing was created, and the store is whole again after reinstating
    await admin.post(`/admin/tenants/${shop.tenantId}/unsuspend`, { reason: 'Voltou ao normal' });
    expect(await shop.api.get<unknown[]>('/orders')).toEqual([]);
    expect((await new ApiClient(stack.urls.api).raw('GET', `/public/stores/${shop.slug}`, { anonymous: true })).status).toBe(200);
  });
});
