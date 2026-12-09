import { addVerifiedDomain, customHostname, platformApiFor } from '../harness.js';
import { expect, test } from '../fixtures/index.js';

const PRODUCTS = [{ name: 'Carregador Turbo', priceCents: 8990 }];

/**
 * The document up to the first inline script: the rendered page. What follows (a per-request id and the RSC payload, which
 * embeds the requested path) differs between any two requests, even to the same URL.
 */
function renderedPage(html: string): string {
  const end = html.indexOf('<script id="_R_">');
  expect(end, 'the document has the Next bootstrap script').toBeGreaterThan(0);
  return html.slice(0, end);
}

test.describe('multi-tenancy by host and path', () => {
  // The browser logs the 404 status of these documents
  test.use({ allowedConsoleErrors: /status of 404/ });

  test('an unknown store is a 404 page, and so are reserved names', async ({ page }) => {
    const response = await page.goto('/loja-que-nao-existe-e2e');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'Loja não encontrada' })).toBeVisible();
    await expect(page.getByText('Erro 404')).toBeVisible();
    await expect(page).toHaveTitle('Loja não encontrada');

    const reserved = await page.goto('/admin');
    expect(reserved?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'Loja não encontrada' })).toBeVisible();
  });

  test('the bare platform address is the public documentation, not a store', async ({ page }) => {
    const response = await page.goto('/');
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: 'Loja não encontrada' })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('a suspended store disappears from the public site', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    await shop.api.patch(`/stores/${shop.store.id}`, { status: 'suspended' });
    const response = await page.goto(`/${shop.slug}`);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'Loja não encontrada' })).toBeVisible();
  });
});

test.describe('slugs and hosts', () => {
  test.use({ allowedConsoleErrors: /status of 404/ });
  test('a former slug redirects (308) to the current one, keeping the path and the query', async ({ page, provision, request }) => {
    const shop = await provision({ products: PRODUCTS });
    const newSlug = `${shop.slug}-novo`;
    await shop.api.patch(`/stores/${shop.store.id}`, { slug: newSlug });

    const direct = await request.get(`/${shop.slug}/carrinho?x=1`, { maxRedirects: 0 });
    expect(direct.status()).toBe(308);
    expect(new URL(direct.headers().location!, 'http://localhost').pathname + new URL(direct.headers().location!, 'http://localhost').search).toBe(`/${newSlug}/carrinho?x=1`);

    await page.goto(`/${shop.slug}`);
    await expect(page).toHaveURL(new RegExp(`/${newSlug}$`));
    await expect(page.getByRole('link', { name: /Carregador Turbo/ })).toBeVisible();
  });

  test('<slug>.localhost is an unknown host: the 404 page of an unknown store, with nothing of the store in it', async ({ page, provision, request, stack }) => {
    const shop = await provision({ storeName: 'Loja Subdominio Secreta', products: PRODUCTS });
    const port = new URL(stack.urls.storefront).port;
    const host = `${shop.slug}.localhost:${port}`;
    const unknownHtml = renderedPage(await (await request.get('/loja-que-nao-existe-e2e')).text());

    // Control: the store is served by path
    expect((await request.get(`/${shop.slug}`)).status()).toBe(200);

    const response = await page.goto(`http://${host}/`);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'Loja não encontrada' })).toBeVisible();
    await expect(page).toHaveTitle('Loja não encontrada');
    await expect(page.getByText('Loja Subdominio Secreta')).toHaveCount(0);

    // Same page as the unknown path slug (the browser cannot send an arbitrary Host, so the rest goes through the request API)
    for (const path of ['/', '/carrinho', '/checkout', `/produto/${shop.products[0]!.id}`, `/${shop.slug}`]) {
      const hostile = await request.get(path, { headers: { host }, maxRedirects: 0 });
      expect(hostile.status(), path).toBe(404);
      expect(hostile.headers()['x-robots-tag'], path).toBe('noindex');
      const html = await hostile.text();
      expect(renderedPage(html), path).toBe(unknownHtml);
      expect(html, path).not.toContain('Loja Subdominio Secreta');
      expect(html, path).not.toContain('Carregador Turbo');
    }
  });

  test('path mode works end to end: the store is at /<slug>, the cart talks to the API (CORS from the path origin)', async ({ page, provision, stack }) => {
    const shop = await provision({ products: PRODUCTS });
    const base = `${stack.urls.storefront}/${shop.slug}`;

    await page.goto(base);
    await expect(page.getByRole('heading', { level: 1, name: 'Produtos' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Carregador Turbo/ })).toHaveAttribute('href', new RegExp(`^/${shop.slug}/produto/[0-9a-f-]{36}$`));

    await page.getByRole('button', { name: 'Adicionar Carregador Turbo ao carrinho' }).click();
    await page.getByRole('link', { name: /^Carrinho/ }).click();
    await expect(page).toHaveURL(`${base}/carrinho`);
    // Prices come from a browser call to the API (through the e2e edge): it must answer CORS for http://localhost:<port>
    await expect(page.getByText('Preços confirmados pela loja.')).toBeVisible();
    await expect(page.getByText('R$ 89,90').first()).toBeVisible();
  });
});

test.describe('custom domains', () => {
  // The browser cannot resolve arbitrary hosts, so the request carries the custom domain as its Host header: that is what
  // the storefront proxy sees behind the edge (it asks the API `resolve?host=` and serves the store at the root, no slug in URLs)
  test('a verified custom domain serves its store at the root; a pending or unknown one is the unknown-store 404', async ({ provision, request, stack }) => {
    const shop = await provision({ storeName: 'Loja Dominio Propria', products: PRODUCTS });
    const other = await provision({ storeName: 'Loja Vizinha', products: [{ name: 'Produto Vizinho', priceCents: 1500 }] });
    // Verified through the API's own flow (the Vercel adapter against a fake Vercel whose DNS check is flipped): no SQL
    const domain = await addVerifiedDomain(stack, shop);
    const otherDomain = await addVerifiedDomain(stack, other);
    const pending = customHostname('pendente');
    await platformApiFor(stack, shop).post(`/stores/${shop.store.id}/domains`, { hostname: pending });
    const get = (host: string, path = '/') => request.get(path, { headers: { host }, maxRedirects: 0 });
    const unknownHtml = renderedPage(await (await request.get('/loja-que-nao-existe-e2e')).text());

    const home = await get(domain.hostname);
    expect(home.status()).toBe(200);
    const html = await home.text();
    expect(html).toContain('Loja Dominio Propria');
    expect(html).toContain(`href="/produto/${shop.products[0]!.id}"`);
    expect(html).not.toContain(`/${shop.slug}/`);
    expect(html).not.toContain('Loja Vizinha');
    for (const path of ['/carrinho', '/checkout', `/produto/${shop.products[0]!.id}`]) {
      expect((await get(domain.hostname, path)).status(), path).toBe(200);
    }
    // Each domain gets its own store, and a product of another store is not reachable through this host
    expect(await (await get(otherDomain.hostname)).text()).toContain('Loja Vizinha');
    expect((await get(domain.hostname, `/produto/${other.products[0]!.id}`)).status()).toBe(404);

    for (const host of [pending, customHostname('desconhecido')]) {
      const response = await get(host);
      expect(response.status(), host).toBe(404);
      expect(renderedPage(await response.text()), host).toBe(unknownHtml);
    }
  });
});

