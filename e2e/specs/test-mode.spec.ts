import type { Page } from '@playwright/test';
import { connectGateway } from '../harness.js';
import { listOrders, placeOrder, type OrderResult, type ProvisionedStore } from '../harness.js';
import type { StackState } from '../harness.js';
import { expectNoSeriousViolations } from '../fixtures/axe.js';
import { expect, test } from '../fixtures/index.js';
import { addButton, cartLink, fillCheckout } from '../fixtures/storefront.js';

// A store whose Pagar.me key starts with `sk_test_` is in test mode. The storefront caches the store profile (~60 s), so every
// test provisions its own store and puts it in the mode it needs BEFORE the first visit: no waiting for the cache.

const PRODUCTS = [
  { name: 'Carregador Turbo', priceCents: 8990, description: 'Carregador rápido de 65W.' },
  { name: 'Cabo USB-C', priceCents: 1990 },
];

const BANNER_TEXT = 'Loja em modo de teste: nenhuma compra aqui é real e nenhum pagamento será cobrado';
const CHECKOUT_NOTE = 'Este é um pedido de teste. Use os dados de pagamento de teste informados pela loja.';
const ORDER_TEXT = 'Este pedido foi feito com a loja em modo de teste: nenhum pagamento real foi cobrado.';

const storeBanner = (page: Page) => page.getByRole('status').filter({ hasText: BANNER_TEXT });
const orderBanner = (page: Page) => page.getByRole('status').filter({ has: page.getByRole('heading', { level: 2, name: 'Pedido de teste' }) });
const robots = (page: Page) => page.locator('meta[name="robots"]');

const orderFor = (stack: StackState, shop: ProvisionedStore): Promise<OrderResult> =>
  placeOrder(stack, shop.slug, [{ productId: shop.products[0]!.id, quantity: 1 }], { name: 'Maria da Silva' });

/** Cart with one item, then the page under test. */
async function withCartItem(page: Page, slug: string): Promise<void> {
  await page.goto(`/${slug}`);
  await addButton(page, 'Carregador Turbo').click();
  await expect(cartLink(page)).toHaveAccessibleName('Carrinho, 1 item');
}

test.describe('a store in test mode (sandbox Pagar.me key)', () => {
  test('every page says so with one banner: catalog, product, cart, checkout and order', async ({ page, provision, stack }) => {
    const shop = await provision({ products: PRODUCTS, paymentsMode: 'test' });
    const order = await orderFor(stack, shop);

    await page.goto(`/${shop.slug}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Produtos' })).toBeVisible();
    await expect(storeBanner(page)).toBeVisible();
    await expect(storeBanner(page)).toHaveCount(1);

    await page.goto(`/${shop.slug}/produto/${shop.products[0]!.id}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Carregador Turbo' })).toBeVisible();
    await expect(storeBanner(page)).toHaveCount(1);

    await page.goto(`/${shop.slug}/carrinho`);
    await expect(page.getByRole('heading', { name: 'Seu carrinho está vazio' })).toBeVisible();
    await expect(storeBanner(page)).toHaveCount(1);

    await page.goto(`/${shop.slug}/checkout`);
    await expect(storeBanner(page)).toHaveCount(1);

    await page.goto(`/${shop.slug}/pedido/${order.token}`);
    await expect(page.getByRole('heading', { level: 1, name: `Pedido #${order.reference}` })).toBeVisible();
    await expect(storeBanner(page)).toHaveCount(1);
  });

  test('the checkout explains that the order is a test, and the order made there is a test order', async ({ page, provision, stack }) => {
    const shop = await provision({ products: PRODUCTS, paymentsMode: 'test' });
    await withCartItem(page, shop.slug);
    await page.goto(`/${shop.slug}/carrinho`);
    await expect(page.getByText('Preços confirmados pela loja.')).toBeVisible();
    await expect(storeBanner(page)).toHaveCount(1);
    await page.getByRole('link', { name: 'Finalizar compra' }).click();

    const confirm = page.getByRole('button', { name: 'Confirmar pedido' });
    await expect(confirm).toBeEnabled();
    await expect(storeBanner(page)).toHaveCount(1);
    const note = page.getByText(CHECKOUT_NOTE);
    await expect(note).toBeVisible();
    // The note sits right above the button that confirms the order
    const noteBox = (await note.boundingBox())!;
    const confirmBox = (await confirm.boundingBox())!;
    expect(noteBox.y + noteBox.height).toBeLessThanOrEqual(confirmBox.y);

    await fillCheckout(page);
    await confirm.click();
    // The payment page is the (fake) sandbox gateway
    await expect(page).toHaveURL(new RegExp(`^${stack.urls.pagarme}/pay/pl_`));
    const [created] = await listOrders(shop.api);
    expect(created).toMatchObject({ isTest: true, status: 'pending_payment' });
  });

  test('the order page of a test order has its own "Pedido de teste" banner next to the store banner', async ({ page, provision, stack }) => {
    const shop = await provision({ products: PRODUCTS, paymentsMode: 'test' });
    const order = await orderFor(stack, shop);
    await page.goto(`/${shop.slug}/pedido/${order.token}`);

    await expect(page.getByRole('heading', { level: 1, name: `Pedido #${order.reference}` })).toBeVisible();
    await expect(orderBanner(page)).toBeVisible();
    await expect(orderBanner(page)).toContainText(ORDER_TEXT);
    await expect(storeBanner(page)).toHaveCount(1);
    await expect(orderBanner(page)).toHaveCount(1);
  });

  test('search engines are told to stay away: noindex, nofollow on every page, an empty sitemap and no Sitemap line in robots.txt', async ({ page, provision, stack }) => {
    const shop = await provision({ products: PRODUCTS, paymentsMode: 'test' });
    const order = await orderFor(stack, shop);
    for (const path of ['', `/produto/${shop.products[0]!.id}`, '/carrinho', '/checkout', `/pedido/${order.token}`]) {
      await page.goto(`/${shop.slug}${path}`);
      await expect(page.locator('main')).toBeVisible();
      await expect(robots(page), path || 'catalog').toHaveAttribute('content', /noindex/);
      await expect(robots(page), path || 'catalog').toHaveAttribute('content', /nofollow/);
    }
    await page.goto(`/${shop.slug}`);
    await expect(robots(page)).toHaveAttribute('content', 'noindex, nofollow');

    const sitemap = await page.request.get(`/${shop.slug}/sitemap.xml`);
    expect(sitemap.status()).toBe(200);
    expect(sitemap.headers()['content-type']).toMatch(/xml/);
    const xml = await sitemap.text();
    expect(xml).toContain('<urlset');
    expect(xml).not.toContain('<loc>');

    // robots.txt still lets crawlers in (they must fetch a page to see its noindex) but advertises no sitemap
    const robotsTxt = await (await page.request.get(`/${shop.slug}/robots.txt`)).text();
    expect(robotsTxt).toMatch(/Allow: \//);
    expect(robotsTxt).not.toMatch(/Sitemap:/i);
  });

  test('axe finds no serious or critical violations with the banners', async ({ page, provision, stack }) => {
    test.slow();
    const shop = await provision({ products: PRODUCTS, paymentsMode: 'test' });
    const order = await orderFor(stack, shop);

    await page.goto(`/${shop.slug}`);
    await expect(storeBanner(page)).toBeVisible();
    await expectNoSeriousViolations(page, 'test store catalog');

    await page.goto(`/${shop.slug}/checkout`);
    await expect(page.getByText('Seu carrinho está vazio')).toBeVisible();
    await withCartItem(page, shop.slug);
    await page.goto(`/${shop.slug}/checkout`);
    await expect(page.getByText(CHECKOUT_NOTE)).toBeVisible();
    await expectNoSeriousViolations(page, 'test store checkout with the note');

    await page.goto(`/${shop.slug}/pedido/${order.token}`);
    await expect(orderBanner(page)).toBeVisible();
    await expectNoSeriousViolations(page, 'test order page with both banners');
  });

  test.describe('on a phone (375 x 667)', () => {
    test.use({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });

    test('the banner scrolls with the page: it does not cover the header, the search or the checkout button', async ({ page, provision }) => {
      const shop = await provision({ products: PRODUCTS, paymentsMode: 'test' });
      await withCartItem(page, shop.slug);
      const header = page.locator('header[data-header]');

      await expect(storeBanner(page)).toBeVisible();
      const banner = (await storeBanner(page).boundingBox())!;
      const head = (await header.boundingBox())!;
      // Above the header, in the normal flow (not fixed or sticky), and not a big slice of the screen
      expect(banner.y + banner.height).toBeLessThanOrEqual(head.y + 1);
      expect(await storeBanner(page).evaluate((element) => getComputedStyle(element).position)).toBe('static');
      expect(banner.height).toBeLessThan(667 * 0.2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

      const search = page.getByRole('searchbox', { name: 'Buscar produtos' });
      const cart = cartLink(page);
      for (const [name, target] of [['search', search], ['cart link', cart]] as const) {
        const box = (await target.boundingBox())!;
        expect(box.y, `${name} is below the banner`).toBeGreaterThanOrEqual(banner.y + banner.height);
        // What the user would tap is the control itself, not the banner
        expect(await target.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
          return hit !== null && element.contains(hit);
        }), `${name} is not covered`).toBe(true);
      }

      await page.goto(`/${shop.slug}/checkout`);
      const confirm = page.getByRole('button', { name: 'Confirmar pedido' });
      await expect(confirm).toBeEnabled();
      await expect(page.getByText(CHECKOUT_NOTE)).toBeVisible();
      await confirm.scrollIntoViewIfNeeded();
      expect(await confirm.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return hit !== null && element.contains(hit);
      }), 'the confirm button is not covered').toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      // Scrolled away, the sticky header is back at the very top: nothing of the banner stays on screen
      await page.evaluate(() => window.scrollTo(0, 400));
      await expect(storeBanner(page)).not.toBeInViewport();
    });
  });
});

test.describe('a live store (live-shaped key, or no gateway at all)', () => {
  test('has no test banner, note, noindex or empty sitemap anywhere', async ({ page, provision, stack }) => {
    const shop = await provision({ products: PRODUCTS, paymentsMode: 'live' });
    const order = await orderFor(stack, shop);
    await withCartItem(page, shop.slug);

    for (const path of ['', `/produto/${shop.products[0]!.id}`, '/carrinho', '/checkout', `/pedido/${order.token}`]) {
      await page.goto(`/${shop.slug}${path}`);
      await expect(page.locator('main')).toBeVisible();
      await expect(page.getByRole('contentinfo')).toBeVisible();
      await expect(storeBanner(page), path || 'catalog').toHaveCount(0);
      await expect(page.getByText(CHECKOUT_NOTE), path || 'catalog').toHaveCount(0);
      await expect(orderBanner(page), path || 'catalog').toHaveCount(0);
      await expect(page.getByText('modo de teste')).toHaveCount(0);
      // Cart, checkout and order pages are noindex on their own (private pages): only the public ones show the difference
      if (path === '' || path.startsWith('/produto')) await expect(page.locator('meta[name="robots"][content*="noindex"]'), path || 'catalog').toHaveCount(0);
    }
    await expect(page.getByText('Pedido de teste')).toHaveCount(0);

    const xml = await (await page.request.get(`/${shop.slug}/sitemap.xml`)).text();
    expect(xml).toContain(`/${shop.slug}`);
    expect(xml).toContain('<loc>');
    expect(await (await page.request.get(`/${shop.slug}/robots.txt`)).text()).toMatch(/Sitemap:/i);
  });

  test('a store without any gateway is not a test store either', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    await page.goto(`/${shop.slug}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Produtos' })).toBeVisible();
    await expect(storeBanner(page)).toHaveCount(0);
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
  });
});

test.describe('the order keeps its own mode when the store changes mode', () => {
  test('a test order keeps the "Pedido de teste" banner after the store switches to a live key; the store banner is gone', async ({ page, provision, stack }) => {
    const shop = await provision({ products: PRODUCTS, paymentsMode: 'test' });
    const order = await orderFor(stack, shop);
    expect(order.isTest).toBe(true);
    await connectGateway(stack, shop, 'live');

    // First visit of this store: the (cached) profile is read after the switch, so the store is live for the storefront
    await page.goto(`/${shop.slug}/pedido/${order.token}`);
    await expect(page.getByRole('heading', { level: 1, name: `Pedido #${order.reference}` })).toBeVisible();
    await expect(orderBanner(page)).toBeVisible();
    await expect(orderBanner(page)).toContainText(ORDER_TEXT);
    await expect(storeBanner(page)).toHaveCount(0);

    await page.goto(`/${shop.slug}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Produtos' })).toBeVisible();
    await expect(storeBanner(page)).toHaveCount(0);
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
  });

  test('a live order gets no "Pedido de teste" banner when the store later goes to test mode (but the store banner shows)', async ({ page, provision, stack }) => {
    const shop = await provision({ products: PRODUCTS, paymentsMode: 'live' });
    const order = await orderFor(stack, shop);
    expect(order.isTest).toBe(false);
    await connectGateway(stack, shop, 'test');

    await page.goto(`/${shop.slug}/pedido/${order.token}`);
    await expect(page.getByRole('heading', { level: 1, name: `Pedido #${order.reference}` })).toBeVisible();
    await expect(storeBanner(page)).toHaveCount(1);
    await expect(orderBanner(page)).toHaveCount(0);
    await expect(page.getByText(ORDER_TEXT)).toHaveCount(0);
  });
});
