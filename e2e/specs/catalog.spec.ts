import type { Page } from '@playwright/test';
import { expect, formatBRL, test } from '../fixtures/index.js';

const cards = (page: Page) => page.getByRole('main').getByRole('listitem').filter({ has: page.getByRole('button', { name: /^Adicionar .* ao carrinho$/ }) });
const pager = (page: Page) => page.getByRole('navigation', { name: 'Paginação' });
const pageLink = (page: Page, number: number) => pager(page).getByRole('link', { name: `Ir para a página ${number}` });
const currentPage = (page: Page) => pager(page).locator('[aria-current="page"]');
const searchBox = (page: Page) => page.getByRole('searchbox', { name: 'Buscar produtos' });

test.describe('catalog (read-only demo store, 30 products = 2 pages)', () => {
  test('lists the first page of products with prices, the total and a numbered pager', async ({ page, stack }) => {
    await page.goto(`/${stack.demo.slug}`);

    await expect(page.getByRole('heading', { level: 1, name: 'Produtos' })).toBeVisible();
    await expect(cards(page)).toHaveCount(24);
    await expect(page.getByRole('link', { name: /Fone Bluetooth Aurora/ })).toContainText(formatBRL(15990));
    await expect(page.getByText('30 produtos · página 1 de 2', { exact: true })).toBeVisible();

    // Page 1: no "Anterior"; the current page is marked; the other page and "Próxima" are links
    await expect(pager(page).getByRole('link', { name: /Anterior/ })).toHaveCount(0);
    await expect(currentPage(page)).toHaveText(/Página 1/);
    await expect(pageLink(page, 2)).toHaveAttribute('href', `/${stack.demo.slug}?pagina=2`);
    await expect(pager(page).getByRole('link', { name: /Próxima/ })).toHaveAttribute('rel', 'next');

    await pager(page).getByRole('link', { name: /Próxima/ }).click();
    await expect(page).toHaveURL(/\?pagina=2$/);
    await expect(page.getByText('30 produtos · página 2 de 2', { exact: true })).toBeVisible();
    await expect(cards(page)).toHaveCount(stack.demo.productNames.length - 24);
    await expect(currentPage(page)).toHaveText(/Página 2/);
    // Last page: no "Próxima"
    await expect(pager(page).getByRole('link', { name: /Próxima/ })).toHaveCount(0);

    await pager(page).getByRole('link', { name: /Anterior/ }).click();
    await expect(page.getByText('30 produtos · página 1 de 2', { exact: true })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/${stack.demo.slug}$`));
  });

  test('searches by name, shows the term and the number of matches', async ({ page, stack }) => {
    await page.goto(`/${stack.demo.slug}`);

    await searchBox(page).fill('Aurora');
    await searchBox(page).press('Enter');
    await expect(page).toHaveURL(/\?q=Aurora$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Resultados para “Aurora”' })).toBeVisible();
    await expect(page.getByText('1 produto', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /Fone Bluetooth Aurora/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Smartwatch Orion/ })).toHaveCount(0);
    // One page only: no pager at all
    await expect(pager(page)).toHaveCount(0);
  });

  test('an empty search says so and "Ver todos os produtos" clears the search term', async ({ page, stack }) => {
    await page.goto(`/${stack.demo.slug}?q=nada-parecido-xyz`);
    await expect(page.getByText('Nenhum produto encontrado.')).toBeVisible();
    await expect(page.getByText('Nenhum produto', { exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Ver todos os produtos' }).click();
    await expect(page).toHaveURL(new RegExp(`/${stack.demo.slug}$`));
    await expect(page.getByRole('heading', { level: 1, name: 'Produtos' })).toBeVisible();
    await expect(page.getByText('30 produtos · página 1 de 2', { exact: true })).toBeVisible();
    await expect(searchBox(page)).toHaveValue('');
  });

  test('an out-of-range page explains where the catalog ends and links to the last page', async ({ page, stack }) => {
    await page.goto(`/${stack.demo.slug}?pagina=9`);
    await expect(page.getByText('Esta página não existe: a última é a 2.')).toBeVisible();
    await expect(page.getByText('30 produtos', { exact: true })).toBeVisible();
    await expect(cards(page)).toHaveCount(0);
    // Every link of the pager points to a page that exists
    await expect(pager(page).getByRole('link', { name: /Próxima/ })).toHaveCount(0);

    await page.getByRole('link', { name: 'Ir para a última página' }).click();
    await expect(page).toHaveURL(/\?pagina=2$/);
    await expect(page.getByText('30 produtos · página 2 de 2', { exact: true })).toBeVisible();
    await expect(cards(page)).toHaveCount(stack.demo.productNames.length - 24);
  });

  test('an empty store says so and shows no pager', async ({ page, provision }) => {
    const shop = await provision();
    await page.goto(`/${shop.slug}`);
    await expect(page.getByText('Esta loja ainda não tem produtos.')).toBeVisible();
    await expect(page.getByText('Nenhum produto', { exact: true })).toBeVisible();
    await expect(pager(page)).toHaveCount(0);
  });

  test('a single page of products has no pager and a plain count', async ({ page, provision }) => {
    const shop = await provision({ products: [{ name: 'Único', priceCents: 1000 }] });
    await page.goto(`/${shop.slug}`);
    await expect(page.getByText('1 produto', { exact: true })).toBeVisible();
    await expect(pager(page)).toHaveCount(0);
  });
});

test.describe('numbered pager (read-only store with 101 products = 5 pages)', () => {
  test('jumps between pages by number, with gaps, and only offers pages that exist', async ({ page, stack }) => {
    const slug = stack.big.slug;
    await page.goto(`/${slug}`);
    await expect(page.getByText('101 produtos · página 1 de 5', { exact: true })).toBeVisible();

    // 1 (current), 2, …, 5
    await expect(pager(page).locator('li')).toHaveText([/^Página 1/, /^2$/, /^…$/, /^5$/, /Próxima/]);
    await expect(currentPage(page)).toHaveText(/Página 1/);

    await pageLink(page, 5).click();
    await expect(page).toHaveURL(new RegExp(`/${slug}\\?pagina=5$`));
    await expect(page.getByText('101 produtos · página 5 de 5', { exact: true })).toBeVisible();
    await expect(cards(page)).toHaveCount(5);
    // 1, …, 4, 5 (current), and no "Próxima"
    await expect(pager(page).locator('li')).toHaveText([/Anterior/, /^1$/, /^…$/, /^4$/, /^Página 5/]);
    await expect(currentPage(page)).toHaveText(/Página 5/);
    await expect(pager(page).getByRole('link', { name: /Próxima/ })).toHaveCount(0);

    await pageLink(page, 4).click();
    await expect(page.getByText('101 produtos · página 4 de 5', { exact: true })).toBeVisible();
    await expect(cards(page)).toHaveCount(24);
    // A middle page: previous, next and its neighbors, all as links
    await expect(pager(page).getByRole('link', { name: /Anterior/ })).toHaveAttribute('href', `/${slug}?pagina=3`);
    await expect(pager(page).getByRole('link', { name: /Próxima/ })).toHaveAttribute('href', `/${slug}?pagina=5`);
    await pageLink(page, 1).click();
    await expect(page).toHaveURL(new RegExp(`/${slug}$`));
  });

  test('the pager keeps the search term and counts only the matches', async ({ page, stack }) => {
    const slug = stack.big.slug;
    // "Item 0" matches Item 001..099
    await page.goto(`/${slug}?q=${encodeURIComponent('Item 0')}`);
    await expect(page.getByText('99 produtos · página 1 de 5', { exact: true })).toBeVisible();

    await pageLink(page, 2).click();
    await expect(page).toHaveURL(/q=Item\+0&pagina=2$|q=Item%200&pagina=2$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Resultados para “Item 0”' })).toBeVisible();
    await pager(page).getByRole('link', { name: /Próxima/ }).click();
    await expect(page).toHaveURL(/q=Item\+0&pagina=3$|q=Item%200&pagina=3$/);
    await expect(page.getByText('99 produtos · página 3 de 5', { exact: true })).toBeVisible();

    // Out of range inside a search goes back to the last page of the same search
    await page.goto(`/${slug}?q=${encodeURIComponent('Item 0')}&pagina=40`);
    await expect(page.getByText('Esta página não existe: a última é a 5.')).toBeVisible();
    await page.getByRole('link', { name: 'Ir para a última página' }).click();
    await expect(page.getByText('99 produtos · página 5 de 5', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Resultados para “Item 0”' })).toBeVisible();
  });
});

test.describe('search engines: titles, canonical, prev/next and noindex', () => {
  const meta = (page: Page, selector: string) => page.locator(selector);

  test('the home page has the store name as its title, a canonical URL and rel=next only', async ({ page, stack }) => {
    await page.goto(`/${stack.demo.slug}`);
    await expect(page).toHaveTitle('Loja Demo');
    await expect(meta(page, 'link[rel="canonical"]')).toHaveAttribute('href', `${stack.urls.storefront}/${stack.demo.slug}`);
    await expect(meta(page, 'link[rel="next"]')).toHaveAttribute('href', `${stack.urls.storefront}/${stack.demo.slug}?pagina=2`);
    await expect(meta(page, 'link[rel="prev"]')).toHaveCount(0);
    // Indexable: no robots meta that says noindex
    await expect(meta(page, 'meta[name="robots"][content*="noindex"]')).toHaveCount(0);
  });

  test('later pages are canonical to themselves, point to their neighbors and extend the title', async ({ page, stack }) => {
    const slug = stack.big.slug;
    await page.goto(`/${slug}?pagina=3`);
    await expect(page).toHaveTitle('Página 3 | Catálogo Grande');
    await expect(meta(page, 'link[rel="canonical"]')).toHaveAttribute('href', `${stack.urls.storefront}/${slug}?pagina=3`);
    await expect(meta(page, 'link[rel="prev"]')).toHaveAttribute('href', `${stack.urls.storefront}/${slug}?pagina=2`);
    await expect(meta(page, 'link[rel="next"]')).toHaveAttribute('href', `${stack.urls.storefront}/${slug}?pagina=4`);
    await expect(meta(page, 'meta[name="robots"][content*="noindex"]')).toHaveCount(0);

    // Page 2 points back to the plain store URL, and the last page has no next
    await page.goto(`/${slug}?pagina=2`);
    await expect(meta(page, 'link[rel="prev"]')).toHaveAttribute('href', `${stack.urls.storefront}/${slug}`);
    await page.goto(`/${slug}?pagina=5`);
    await expect(meta(page, 'link[rel="prev"]')).toHaveAttribute('href', `${stack.urls.storefront}/${slug}?pagina=4`);
    await expect(meta(page, 'link[rel="next"]')).toHaveCount(0);
  });

  test('search results are noindex (but followable) and have their own canonical and title', async ({ page, stack }) => {
    await page.goto(`/${stack.demo.slug}?q=Aurora`);
    await expect(page).toHaveTitle('Busca: Aurora | Loja Demo');
    await expect(meta(page, 'meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(meta(page, 'meta[name="robots"]')).toHaveAttribute('content', /follow/);
    await expect(meta(page, 'link[rel="canonical"]')).toHaveAttribute('href', `${stack.urls.storefront}/${stack.demo.slug}?q=Aurora`);
  });

  test('an out-of-range page is noindex and canonical to the last page', async ({ page, stack }) => {
    await page.goto(`/${stack.demo.slug}?pagina=9`);
    await expect(meta(page, 'meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(meta(page, 'link[rel="canonical"]')).toHaveAttribute('href', `${stack.urls.storefront}/${stack.demo.slug}?pagina=2`);
    await expect(meta(page, 'link[rel="next"]')).toHaveCount(0);
    await expect(meta(page, 'link[rel="prev"]')).toHaveCount(0);
  });
});

test.describe('product page', () => {
  test('shows name, price, code, description and structured data', async ({ page, stack }) => {
    await page.goto(`/${stack.demo.slug}`);
    await page.getByRole('link', { name: /Fone Bluetooth Aurora/ }).click();

    await expect(page).toHaveURL(/\/demo\/produto\/[0-9a-f-]{36}$/);
    await expect(page).toHaveTitle(/Fone Bluetooth Aurora \| Loja Demo/);
    await expect(page.getByRole('heading', { level: 1, name: 'Fone Bluetooth Aurora' })).toBeVisible();
    await expect(page.getByText(/^Código: SKU-/)).toBeVisible();
    await expect(page.getByRole('main').getByText(formatBRL(15990), { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Descrição' })).toBeVisible();
    await expect(page.getByText('Bateria de 30 horas.')).toBeVisible();

    const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? '{}') as {
      '@type': string;
      name: string;
      offers: { price: string; priceCurrency: string };
    };
    expect(jsonLd).toMatchObject({ '@type': 'Product', name: 'Fone Bluetooth Aurora', offers: { price: '159.90', priceCurrency: 'BRL' } });

    await page.getByRole('link', { name: 'Todos os produtos' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Produtos' })).toBeVisible();
  });
});

test.describe('product page, unknown id', () => {
  // The browser logs the 404 status of the document itself as a console error
  test.use({ allowedConsoleErrors: /status of 404/ });

  test('is a 404 page that links back to the store', async ({ page, stack }) => {
    const response = await page.goto(`/${stack.demo.slug}/produto/00000000-0000-4000-8000-000000000000`);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
    await page.getByRole('link', { name: 'Ver produtos' }).click();
    await expect(page).toHaveURL(/\/demo$/);
  });
});
