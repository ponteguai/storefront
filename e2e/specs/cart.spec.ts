import { expect, test } from '../fixtures/index.js';
import { addButton, cartLink, expectCartTotal, quantityField, storedCart } from '../fixtures/storefront.js';

const PRODUCTS = [
  { name: 'Carregador Turbo', priceCents: 8990 },
  { name: 'Capa Resistente', priceCents: 3490 },
  { name: 'Cabo USB-C', priceCents: 1990 },
];

test.describe('cart', () => {
  test('adds from the catalog and the product page, and prices come from the store', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    await page.goto(`/${shop.slug}`);

    await expect(cartLink(page)).toHaveAccessibleName('Carrinho');
    await addButton(page, 'Carregador Turbo').click();
    await expect(page.getByRole('status').filter({ hasText: 'Carregador Turbo foi adicionado ao carrinho.' })).toBeVisible();
    await expect(cartLink(page)).toHaveAccessibleName('Carrinho, 1 item');
    await addButton(page, 'Carregador Turbo').click();
    await expect(cartLink(page)).toHaveAccessibleName('Carrinho, 2 itens');

    // Product page: choose a quantity, add, follow the "Ver carrinho" link
    await page.getByRole('link', { name: /Capa Resistente/ }).click();
    await page.getByLabel('Quantidade', { exact: true }).fill('3');
    await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click();
    await expect(page.getByText('Capa Resistente foi adicionado ao carrinho.')).toBeVisible();
    await page.getByRole('link', { name: 'Ver carrinho' }).click();

    await expect(page).toHaveURL(new RegExp(`/${shop.slug}/carrinho$`));
    await expect(quantityField(page, 'Carregador Turbo')).toHaveValue('2');
    await expect(quantityField(page, 'Capa Resistente')).toHaveValue('3');
    await expectCartTotal(page, 2 * 8990 + 3 * 3490);
  });

  test('quantity changes are priced again and survive a reload', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    const [charger] = shop.products;
    await page.goto(`/${shop.slug}`);
    await addButton(page, 'Carregador Turbo').click();
    await page.getByRole('link', { name: /^Carrinho/ }).click();
    await expectCartTotal(page, 8990);

    // + button, typed value, - button
    await page.getByRole('button', { name: 'Aumentar quantidade de Carregador Turbo' }).click();
    await expectCartTotal(page, 2 * 8990);
    await quantityField(page, 'Carregador Turbo').fill('7');
    await quantityField(page, 'Carregador Turbo').press('Enter');
    await expectCartTotal(page, 7 * 8990);
    await page.getByRole('button', { name: 'Diminuir quantidade de Carregador Turbo' }).click();
    await expectCartTotal(page, 6 * 8990);

    expect(await storedCart(page, shop.slug)).toEqual([{ productId: charger!.id, quantity: 6 }]);
    await page.reload();
    await expect(quantityField(page, 'Carregador Turbo')).toHaveValue('6');
    await expectCartTotal(page, 6 * 8990);
    await expect(cartLink(page)).toHaveAccessibleName('Carrinho, 6 itens');

    // The same cart is there after leaving the cart page and coming back
    await page.goto(`/${shop.slug}`);
    await expect(cartLink(page)).toHaveAccessibleName('Carrinho, 6 itens');
  });

  test('a quantity above the limit is capped and 1 is the minimum', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS.slice(0, 1) });
    await page.goto(`/${shop.slug}`);
    await addButton(page, 'Carregador Turbo').click();
    await cartLink(page).click();

    await quantityField(page, 'Carregador Turbo').fill('5000');
    await quantityField(page, 'Carregador Turbo').press('Enter');
    await expect(quantityField(page, 'Carregador Turbo')).toHaveValue('1000');
    await expect(page.getByRole('button', { name: 'Aumentar quantidade de Carregador Turbo' })).toBeDisabled();

    await quantityField(page, 'Carregador Turbo').fill('1');
    await quantityField(page, 'Carregador Turbo').press('Enter');
    await expect(page.getByRole('button', { name: 'Diminuir quantidade de Carregador Turbo' })).toBeDisabled();
  });

  test('removes lines and empties the cart', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    await page.goto(`/${shop.slug}`);
    await addButton(page, 'Carregador Turbo').click();
    await addButton(page, 'Capa Resistente').click();
    await expect(cartLink(page)).toHaveAccessibleName('Carrinho, 2 itens');
    await cartLink(page).click();
    await expectCartTotal(page, 8990 + 3490);

    await page.getByRole('button', { name: 'Remover Carregador Turbo do carrinho' }).click();
    await expect(page.getByRole('link', { name: 'Carregador Turbo' })).toHaveCount(0);
    await expectCartTotal(page, 3490);

    await page.getByRole('button', { name: 'Esvaziar carrinho' }).click();
    await page.getByRole('dialog', { name: 'Esvaziar o carrinho?' }).getByRole('button', { name: 'Esvaziar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Seu carrinho está vazio' })).toBeVisible();
    expect(await storedCart(page, shop.slug)).toEqual([]);
    await page.getByRole('link', { name: 'Ver produtos' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Produtos' })).toBeVisible();
  });

  test('each store has its own cart', async ({ page, provision }) => {
    const [first, second] = await Promise.all([provision({ products: PRODUCTS }), provision({ products: PRODUCTS })]);
    await page.goto(`/${first.slug}`);
    await addButton(page, 'Cabo USB-C').click();
    await expect(cartLink(page)).toHaveAccessibleName('Carrinho, 1 item');

    await page.goto(`/${second.slug}/carrinho`);
    await expect(page.getByRole('heading', { name: 'Seu carrinho está vazio' })).toBeVisible();
    await page.goto(`/${first.slug}/carrinho`);
    await expect(quantityField(page, 'Cabo USB-C')).toHaveValue('1');
  });

});

test.describe('cart recovery', () => {
  // Pricing a cart with a vanished product makes the API answer 400/404, which the browser logs; the storefront recovers
  test.use({ allowedConsoleErrors: /status of (400|404)/ });

  test('a price change in the dashboard shows up in the cart; a product taken off the shelf is dropped with a notice', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    const [charger, cover] = shop.products;
    await page.goto(`/${shop.slug}`);
    await addButton(page, 'Carregador Turbo').click();
    await addButton(page, 'Capa Resistente').click();
    await cartLink(page).click();
    await expectCartTotal(page, 8990 + 3490);

    // Staff change the store price and unpublish the other product through the API
    await shop.api.put(`/stores/${shop.store.id}/products/${charger!.id}`, { visible: true, priceCents: 7990, position: 0 });
    await shop.api.delete(`/stores/${shop.store.id}/products/${cover!.id}`);

    await page.reload();
    await expect(page.getByText(/Um item foi removido do carrinho porque não está mais disponível/)).toBeVisible();
    await expectCartTotal(page, 7990);
    expect(await storedCart(page, shop.slug)).toEqual([{ productId: charger!.id, quantity: 1 }]);
  });
});

test.describe('cart storage', () => {
  test('a corrupt cart in the browser storage is ignored instead of breaking the page', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    await page.addInitScript((key) => window.localStorage.setItem(key, '{not json'), `sf:cart:${shop.slug}`);
    await page.goto(`/${shop.slug}/carrinho`);
    await expect(page.getByRole('heading', { name: 'Seu carrinho está vazio' })).toBeVisible();
  });
});
