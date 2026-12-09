import type { Page } from '@playwright/test';
import { urls } from '../harness.js';
import { hexToRgb, makeTheme, type StoreTheme } from '../harness.js';
import { expect, test } from '../fixtures/index.js';
import { addButton } from '../fixtures/storefront.js';

const PRODUCTS = [
  { name: 'Fone Bluetooth', priceCents: 15990 },
  { name: 'Carregador Turbo', priceCents: 8990 },
  { name: 'Capa Resistente', priceCents: 3490 },
];

const root = (page: Page) => page.locator('body > div.min-h-dvh').first();
const cssVar = (page: Page, name: string) => root(page).evaluate((element, variable) => element.style.getPropertyValue(variable).trim(), name);
const computed = (page: Page, selector: string, property: string) => page.locator(selector).first().evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);

test.describe('store theme', () => {
  test('without a theme the classic look is used, tinted with the store color', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS, settings: { primaryColor: '#0f766e' } });
    await page.goto(`/${shop.slug}`);

    await expect(page.getByRole('heading', { level: 1, name: 'Produtos' })).toBeVisible();
    await expect(root(page)).not.toHaveClass(/store-themed/);
    await expect(page.locator('header[data-header="left"]')).toBeVisible();
    await expect(page.locator('[data-grid="grid-4"]')).toBeVisible();
    await expect(page.locator('[data-hero]')).toHaveCount(0);
    expect(await cssVar(page, '--brand')).toBe('#0f766e');
    await expect(addButton(page, 'Fone Bluetooth')).toHaveCSS('background-color', hexToRgb('#0f766e'));
  });

  test('a theme saved through the API restyles the store: colors, fonts, radius, layout and home sections', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS, settings: { contactEmail: 'contato@exemplo.com.br' } });
    const theme = makeTheme({
      palette: { primary: '#7c3aed', accent: '#f59e0b', background: '#0f172a', surface: '#1e293b', text: '#f8fafc', muted: '#cbd5e1' },
      fontPair: 'classic-serif',
      radius: 'lg',
      density: 'spacious',
      layout: { header: 'centered', hero: 'banner', grid: 'grid-3', card: 'shadow', footer: 'columns' },
      hero: { headline: 'Vitrine de outono', subheadline: 'Ofertas selecionadas', ctaLabel: 'Ver ofertas' },
      sections: ['benefits', 'about', 'featured', 'contact'],
      about: 'Somos uma loja de importados com envio para todo o Brasil.',
      benefits: [
        { title: 'Envio rastreado', text: 'Acompanhe cada pedido' },
        { title: 'Pague com Pix', text: 'Ou cartão e boleto' },
      ],
    });
    const saved = await shop.api.put<{ theme: StoreTheme }>(`/stores/${shop.store.id}/theme`, { theme });
    expect(saved.theme.palette.primary).toBe('#7c3aed');

    await page.goto(`/${shop.slug}`);

    // Tokens reach the page as CSS variables on the store root...
    await expect(root(page)).toHaveClass(/store-themed/);
    expect(await cssVar(page, '--brand')).toBe('#7c3aed');
    expect(await cssVar(page, '--sf-bg')).toBe('#0f172a');
    expect(await cssVar(page, '--sf-surface')).toBe('#1e293b');
    expect(await cssVar(page, '--sf-accent')).toBe('#f59e0b');
    expect(await cssVar(page, '--sf-radius-card')).toBe('16px');
    expect(await cssVar(page, '--sf-section')).toBe('4rem');
    expect(await cssVar(page, '--sf-font-heading')).toContain('Palatino');

    // ...and are visible in the browser: dark page, brand-colored buttons, serif headings
    await expect(root(page)).toHaveCSS('background-color', hexToRgb('#0f172a'));
    await expect(root(page)).toHaveCSS('color', hexToRgb('#f8fafc'));
    await expect(addButton(page, 'Fone Bluetooth').first()).toHaveCSS('background-color', hexToRgb('#7c3aed'));
    expect(await computed(page, 'h1', 'font-family')).toMatch(/Palatino|Georgia|serif/);

    // Layout presets
    await expect(page.locator('header[data-header="centered"]')).toBeVisible();
    await expect(page.locator('#produtos [data-grid="grid-3"]')).toBeVisible();
    await expect(page.locator('#produtos [data-card="shadow"]')).toHaveCount(3);
    await expect(page.locator('footer[data-footer="columns"]')).toBeVisible();
    await expect(page.locator('[data-hero="banner"]')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Vitrine de outono' })).toBeVisible();
    await expect(page.getByText('Ofertas selecionadas')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver ofertas' })).toHaveAttribute('href', '#produtos');

    // Home sections come in the saved order, with the saved copy
    const sections = await page.locator('[data-section]').evaluateAll((elements) => elements.map((element) => element.getAttribute('data-section')));
    expect(sections).toEqual(['benefits', 'about', 'featured', 'contact']);
    await expect(page.getByRole('region', { name: 'Diferenciais da loja' })).toContainText('Pague com Pix');
    await expect(page.getByText('Somos uma loja de importados com envio para todo o Brasil.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Todos os produtos' })).toBeVisible();

    // Other pages follow the same theme
    await page.getByRole('link', { name: /Fone Bluetooth/ }).first().click();
    await expect(root(page)).toHaveClass(/store-themed/);
    await expect(page.getByRole('button', { name: 'Adicionar ao carrinho' })).toHaveCSS('background-color', hexToRgb('#7c3aed'));
  });

  test('the home sections only appear on the first, unfiltered page', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    await shop.api.put(`/stores/${shop.store.id}/theme`, { theme: makeTheme() });
    await page.goto(`/${shop.slug}`);
    await expect(page.locator('[data-section="about"]')).toBeVisible();

    await page.getByRole('searchbox', { name: 'Buscar produtos' }).fill('Capa');
    await page.getByRole('searchbox', { name: 'Buscar produtos' }).press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'Resultados para “Capa”' })).toBeVisible();
    await expect(page.locator('[data-section]')).toHaveCount(0);
    await expect(page.locator('[data-hero]')).toHaveCount(0);
  });

  test('a minimal header keeps search usable without JavaScript widgets', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    await shop.api.put(`/stores/${shop.store.id}/theme`, { theme: makeTheme({ layout: { header: 'minimal', hero: 'none', grid: 'list', card: 'flat', footer: 'simple' } }) });
    await page.goto(`/${shop.slug}`);
    await expect(page.locator('header[data-header="minimal"]')).toBeVisible();
    await expect(page.locator('#produtos [data-grid="list"]')).toBeVisible();

    await page.locator('summary[aria-label="Buscar produtos"]').click();
    await page.getByRole('searchbox', { name: 'Buscar produtos' }).fill('Carregador');
    await page.getByRole('searchbox', { name: 'Buscar produtos' }).press('Enter');
    await expect(page).toHaveURL(/\?q=Carregador$/);
    await expect(page.getByRole('link', { name: /Carregador Turbo/ })).toBeVisible();
  });

  test('the API refuses markup and unknown fields, so a theme can never inject HTML', async ({ provision }) => {
    const shop = await provision({ products: PRODUCTS });
    const markup = makeTheme({ about: '<script>alert(1)</script>' });
    await expect(shop.api.put(`/stores/${shop.store.id}/theme`, { theme: markup })).rejects.toMatchObject({ status: 400 });
    const withCss = { ...makeTheme(), css: 'body{display:none}' };
    await expect(shop.api.put(`/stores/${shop.store.id}/theme`, { theme: withCss })).rejects.toMatchObject({ status: 400 });
  });

  test('text colors that are hard to read are corrected before they reach the page', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    const unreadable = makeTheme({ palette: { primary: '#0f766e', accent: null, background: '#ffffff', surface: '#ffffff', text: '#eeeeee', muted: '#dddddd' } });
    const saved = await shop.api.put<{ theme: StoreTheme }>(`/stores/${shop.store.id}/theme`, { theme: unreadable });
    expect(saved.theme.palette.text.toLowerCase()).not.toBe('#eeeeee');

    await page.goto(`/${shop.slug}`);
    expect(await cssVar(page, '--sf-text')).toBe(saved.theme.palette.text.toLowerCase());
  });
});

test.describe('design preview (?preview=)', () => {
  test('shows an unsaved theme with a banner, keeps it while navigating and never changes the published store', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    const draft = makeTheme({ palette: { primary: '#be123c', accent: null, background: '#fff7ed', surface: '#ffffff', text: '#1c1917', muted: '#57534e' }, hero: { headline: 'Rascunho do design', subheadline: null, ctaLabel: 'Ver' } });
    const preview = await shop.api.post<{ token: string; slug: string }>(`/stores/${shop.store.id}/theme/preview`, { theme: draft });
    expect(preview.slug).toBe(shop.slug);

    const response = await page.goto(`/${shop.slug}?preview=${encodeURIComponent(preview.token)}`);
    await expect(page.getByText('Pré-visualização do design (não salvo)')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Rascunho do design' })).toBeVisible();
    await expect(root(page)).toHaveClass(/store-themed/);
    expect(await cssVar(page, '--brand')).toBe('#be123c');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    // Only preview responses may be embedded (by the dashboard in an iframe)
    // The dashboard origin comes from the same configuration stack:up gives the storefront as DASHBOARD_ORIGINS
    expect(response?.headers()['content-security-policy']).toContain(`frame-ancestors 'self' ${new URL(urls.dashboard).origin}`);
    expect(response?.headers()['x-frame-options']).toBeUndefined();

    // The token follows every link, form and the cart
    await page.getByRole('link', { name: /Capa Resistente/ }).first().click();
    await expect(page).toHaveURL(/\/produto\/[0-9a-f-]+\?preview=/);
    await expect(page.getByText('Pré-visualização do design (não salvo)')).toBeVisible();
    await page.getByRole('link', { name: /^Carrinho/ }).click();
    await expect(page).toHaveURL(/\/carrinho\?preview=/);
    await page.goto(`/${shop.slug}?preview=${encodeURIComponent(preview.token)}`);
    await page.getByRole('searchbox', { name: 'Buscar produtos' }).fill('Capa');
    await page.getByRole('searchbox', { name: 'Buscar produtos' }).press('Enter');
    await expect(page).toHaveURL(/q=Capa/);
    await expect(page).toHaveURL(/preview=/);

    // Nothing was saved: the published store keeps the classic look and can be framed by nobody
    const published = await page.goto(`/${shop.slug}`);
    await expect(root(page)).not.toHaveClass(/store-themed/);
    await expect(page.getByText('Pré-visualização do design (não salvo)')).toHaveCount(0);
    expect(published?.headers()['x-frame-options']).toBe('DENY');
    expect(published?.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  });

  test('an invalid or tampered token falls back to the published store with an explanation', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    const preview = await shop.api.post<{ token: string }>(`/stores/${shop.store.id}/theme/preview`, { theme: makeTheme() });
    const tampered = `${preview.token.slice(0, -4)}AAAA`;

    await page.goto(`/${shop.slug}?preview=${encodeURIComponent(tampered)}`);
    await expect(page.getByText('Link de pré-visualização expirado.')).toBeVisible();
    await expect(root(page)).not.toHaveClass(/store-themed/);
    await expect(page.getByRole('heading', { level: 1, name: 'Produtos' })).toBeVisible();
    await page.getByRole('button', { name: 'Fechar aviso' }).click();
    await expect(page.getByText('Link de pré-visualização expirado.')).toHaveCount(0);
  });

  test('a preview token only works for the store it was issued for', async ({ page, provision }) => {
    const [shop, other] = await Promise.all([provision({ products: PRODUCTS }), provision({ products: PRODUCTS })]);
    const preview = await shop.api.post<{ token: string }>(`/stores/${shop.store.id}/theme/preview`, { theme: makeTheme() });
    await page.goto(`/${other.slug}?preview=${encodeURIComponent(preview.token)}`);
    await expect(page.getByText('Link de pré-visualização expirado.')).toBeVisible();
    await expect(root(page)).not.toHaveClass(/store-themed/);
  });
});

test.describe('AI design suggestions (fake OpenAI-compatible model)', () => {
  test('each suggestion can be previewed in the real storefront and applied', async ({ page, provision, stack }) => {
    const shop = await provision({ products: PRODUCTS, storeName: 'Loja da IA' });
    await fetch(`${stack.urls.llm}/__reset`, { method: 'POST' });
    const response = await shop.api.post<{ suggestions: { name: string; theme: StoreTheme; previewToken: string }[] }>(`/stores/${shop.store.id}/theme/suggest`, {
      prompt: 'loja de eletrônicos importados, visual moderno',
      count: 3,
    });
    expect(response.suggestions.map((suggestion) => suggestion.name)).toEqual(['Noite elétrica', 'Linho claro', 'Verde vivo']);

    const calls = (await (await fetch(`${stack.urls.llm}/__requests`)).json()) as { authorization: string; body: { messages: { role: string; content: unknown }[] } }[];
    expect(calls).toHaveLength(1);
    expect(calls[0]!.authorization).toBe('Bearer e2e-fake-key');
    expect(JSON.stringify(calls[0]!.body.messages)).toContain('loja de eletrônicos importados, visual moderno');

    const [night, linen] = response.suggestions;
    await page.goto(`/${shop.slug}?preview=${encodeURIComponent(night!.previewToken)}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Eletrônicos importados' })).toBeVisible();
    await expect(root(page)).toHaveCSS('background-color', hexToRgb('#0f172a'));

    await page.goto(`/${shop.slug}?preview=${encodeURIComponent(linen!.previewToken)}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Seleção da semana' })).toBeVisible();
    await expect(root(page)).toHaveCSS('background-color', hexToRgb('#fffaf5'));

    // Applying one stores it exactly as suggested (the storefront shows saved themes after its 60 s profile cache)
    await shop.api.put(`/stores/${shop.store.id}/theme`, { theme: linen!.theme });
    const stored = await shop.api.get<{ theme: StoreTheme }>(`/stores/${shop.store.id}/theme`);
    expect(stored.theme.hero.headline).toBe('Seleção da semana');
    expect(stored.theme.palette.background).toBe('#fffaf5');
  });
});
