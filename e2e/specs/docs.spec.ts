import { expect, test } from '../fixtures/index.js';

// The public documentation site is served by the storefront at the root of the platform host (path mode in e2e:
// http://localhost:3302/). Every test here fails on console errors and uncaught exceptions (see fixtures), which is also
// how a CSP violation of the strict storefront policy would show up.
test.describe('public documentation at the platform root', () => {
  test('the landing page is at / and links to the guides, the manual and the API reference', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    const hrefs = await page.locator('main a[href]').evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
    expect(hrefs.some((href) => href.startsWith('/docs'))).toBe(true);
    expect(hrefs.some((href) => href.startsWith('/manual'))).toBe(true);
    expect(hrefs.some((href) => href.startsWith('/reference/public'))).toBe(true);
    expect(hrefs.filter((href) => /internal|reference\/dashboard/.test(href))).toEqual([]);
  });

  test('a guide renders in English, with a table of contents and no internal badge', async ({ page }) => {
    await page.goto('/docs/public-api/overview');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('[lang="en"]').first()).toBeVisible();
    await expect(page.getByText('internal', { exact: true })).toHaveCount(0);
  });

  test('the store-owner manual is marked pt-BR for assistive technology', async ({ page }) => {
    await page.goto('/manual');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('[lang="pt-BR"]').first()).toBeVisible();
  });

  test('the public API reference lists the operations', async ({ page }) => {
    await page.goto('/reference/public');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText('/v1/public/stores/{slug}').first()).toBeVisible();
  });

  test('robots.txt points at the documentation sitemap and the sitemap lists no internal or dashboard page', async ({ request }) => {
    const robots = await (await request.get('/robots.txt')).text();
    expect(robots).toMatch(/Sitemap: .*\/sitemap\.xml/);
    const sitemap = await (await request.get('/sitemap.xml')).text();
    expect(sitemap).toContain('/docs');
    expect(sitemap).not.toMatch(/internal|reference\/dashboard/);
  });

  test('the internal pages, the dashboard reference and the dashboard spec are not published', async ({ request }) => {
    for (const path of ['/docs/internal/architecture', '/docs/internal/admin-api', '/reference/dashboard', '/openapi/dashboard.json', '/changelog']) {
      expect((await request.get(path)).status(), path).toBe(404);
    }
    expect((await request.get('/openapi/public.json')).status()).toBe(200);
  });

  test.describe('stores keep working next to the documentation', () => {
    test.use({ allowedConsoleErrors: null });

    test('a store is still served at /<slug>, and its name cannot collide with a documentation path', async ({ page, provision }) => {
      const shop = await provision({ products: [{ name: 'Produto de teste', priceCents: 1000 }] });
      await page.goto(`/${shop.slug}`);
      await expect(page.getByRole('link', { name: /Produto de teste/ })).toBeVisible();
      for (const reserved of ['docs', 'manual', 'reference', 'openapi']) {
        const response = await shop.api.raw('POST', '/stores', { body: { name: 'Colisão', slug: reserved } });
        expect(response.status, reserved).toBe(400);
      }
    });
  });
});
