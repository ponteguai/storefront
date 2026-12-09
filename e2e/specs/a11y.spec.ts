import AxeBuilder from '@axe-core/playwright';
import { makeTheme } from '../harness.js';
import { placeOrder } from '../harness.js';
import { expectNoSeriousViolations } from '../fixtures/axe.js';
import { expect, test } from '../fixtures/index.js';
import { addButton, cartLink, fillCheckout } from '../fixtures/storefront.js';

const PRODUCTS = [
  { name: 'Carregador Turbo', priceCents: 8990, description: 'Carregador rápido de 65W.' },
  { name: 'Cabo USB-C', priceCents: 1990 },
];

const darkTheme = makeTheme({
  palette: { primary: '#7c3aed', accent: '#f59e0b', background: '#0f172a', surface: '#1e293b', text: '#f8fafc', muted: '#cbd5e1' },
  layout: { header: 'centered', hero: 'split', grid: 'grid-3', card: 'overlay', footer: 'columns' },
  sections: ['featured', 'about', 'benefits', 'contact'],
});

test.describe('accessibility (axe, WCAG 2.1 A/AA, no serious or critical violations)', () => {
  test('catalog, search results and product page', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS, settings: { description: 'Importados com garantia', contactEmail: 'contato@exemplo.com.br', contactPhone: '+5545999990000' } });
    await page.goto(`/${shop.slug}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Produtos' })).toBeVisible();
    await expectNoSeriousViolations(page, 'catalog');

    await page.goto(`/${shop.slug}?q=Cabo`);
    await expect(page.getByRole('heading', { level: 1, name: 'Resultados para “Cabo”' })).toBeVisible();
    await expectNoSeriousViolations(page, 'search results');

    await page.goto(`/${shop.slug}`);
    await page.getByRole('link', { name: /Carregador Turbo/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Carregador Turbo' })).toBeVisible();
    await expectNoSeriousViolations(page, 'product page');
  });

  test('cart, checkout (empty and with errors) and order tracking', async ({ page, provision, stack }) => {
    test.slow();
    const shop = await provision({ products: PRODUCTS });
    await page.goto(`/${shop.slug}/carrinho`);
    await expect(page.getByRole('heading', { name: 'Seu carrinho está vazio' })).toBeVisible();
    await expectNoSeriousViolations(page, 'empty cart');

    await page.goto(`/${shop.slug}`);
    await addButton(page, 'Carregador Turbo').click();
    await expect(cartLink(page)).toHaveAccessibleName('Carrinho, 1 item');
    await cartLink(page).click();
    await expect(page.getByText('Preços confirmados pela loja.')).toBeVisible();
    await expectNoSeriousViolations(page, 'cart');

    await page.getByRole('link', { name: 'Finalizar compra' }).click();
    await expect(page.getByRole('button', { name: 'Confirmar pedido' })).toBeEnabled();
    await expectNoSeriousViolations(page, 'checkout form');
    await page.getByRole('button', { name: 'Confirmar pedido' }).click();
    await expect(page.getByText('Informe seu nome completo.')).toBeVisible();
    await expectNoSeriousViolations(page, 'checkout form with errors');

    await fillCheckout(page);
    await page.getByRole('radio', { name: /Retirar com a loja/ }).check();
    await expectNoSeriousViolations(page, 'checkout, pickup');

    const order = await placeOrder(stack, shop.slug, [{ productId: shop.products[0]!.id, quantity: 1 }]);
    await page.goto(`/${shop.slug}/pedido/${order.token}`);
    await expect(page.getByRole('heading', { level: 1, name: `Pedido #${order.reference}` })).toBeVisible();
    await expectNoSeriousViolations(page, 'order tracking');
  });

  test('a dark themed store with hero, sections and footer', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS, settings: { contactEmail: 'contato@exemplo.com.br' } });
    await shop.api.put(`/stores/${shop.store.id}/theme`, { theme: darkTheme });
    await page.goto(`/${shop.slug}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Bem-vindo à nossa vitrine' })).toBeVisible();
    await expectNoSeriousViolations(page, 'dark themed store');
  });

  test('the design preview banner is readable on a dark theme', async ({ page, provision }) => {
    // The banner must not take its text color from the theme (Tailwind's white is re-pointed to the surface color)
    const shop = await provision({ products: PRODUCTS });
    const preview = await shop.api.post<{ token: string }>(`/stores/${shop.store.id}/theme/preview`, { theme: darkTheme });
    await page.goto(`/${shop.slug}?preview=${encodeURIComponent(preview.token)}`);
    await expect(page.getByText('Pré-visualização do design (não salvo)')).toBeVisible();
    const results = await new AxeBuilder({ page }).include('[data-preview-banner]').withRules(['color-contrast']).analyze();
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });

  test.describe('store not found', () => {
    test.use({ allowedConsoleErrors: /status of 404/ });

    test('the page', async ({ page }) => {
      await page.goto('/loja-inexistente-a11y');
      await expect(page.getByRole('heading', { level: 1, name: 'Loja não encontrada' })).toBeVisible();
      await expectNoSeriousViolations(page, 'store not found');
    });
  });

  test('mobile layout of the catalog and the checkout', async ({ page, provision }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    const shop = await provision({ products: PRODUCTS });
    await page.goto(`/${shop.slug}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Produtos' })).toBeVisible();
    await expectNoSeriousViolations(page, 'mobile catalog');
    await addButton(page, 'Cabo USB-C').click();
    await page.goto(`/${shop.slug}/checkout`);
    await expect(page.getByRole('button', { name: 'Confirmar pedido' })).toBeEnabled();
    await expectNoSeriousViolations(page, 'mobile checkout');
  });
});
