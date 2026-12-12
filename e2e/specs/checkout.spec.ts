import type { Page } from '@playwright/test';
import { enablePayments, getOrder, listOrders } from '../harness.js';
import { expect, pagarmeCalls, test } from '../fixtures/index.js';
import { addButton, ADDRESS_FORM, BUYER, cartLink, fillCheckout } from '../fixtures/storefront.js';

const PRODUCTS = [
  { name: 'Carregador Turbo', priceCents: 8990 },
  { name: 'Cabo USB-C', priceCents: 1990 },
];

async function goToCheckout(page: Page, slug: string, productName = 'Carregador Turbo'): Promise<void> {
  await page.goto(`/${slug}`);
  await addButton(page, productName).click();
  await expect(cartLink(page)).toHaveAccessibleName('Carrinho, 1 item');
  await page.goto(`/${slug}/checkout`);
  await expect(confirm(page)).toBeEnabled();
  // The summary is priced by the store before the order can be confirmed
  await expect(page.getByRole('complementary', { name: 'Resumo do pedido' }).getByRole('definition')).toHaveText('R$ 89,90');
}

// "Pagar R$ …" when the store takes payments online (src/lib/checkout/payment-mode.ts), "Fazer pedido" when it has no payment gateway
function confirm(page: Page) {
  return page.getByRole('button', { name: /^(Fazer pedido|Pagar)/ });
}

test.describe('checkout form validation (in the browser)', () => {
  test('explains every missing field and moves focus to the first one', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    await goToCheckout(page, shop.slug);

    await confirm(page).click();
    await expect(page.getByText('Revise os campos destacados para continuar.')).toBeVisible();
    await expect(page.getByText('Informe seu nome completo.')).toBeVisible();
    await expect(page.getByText('Informe um e-mail ou um telefone para contato.')).toBeVisible();
    await expect(page.getByText('Informe a rua ou avenida.')).toBeVisible();
    await expect(page.getByText('Informe o número (ou S/N).')).toBeVisible();
    await expect(page.getByText('Informe o bairro.')).toBeVisible();
    await expect(page.getByText('Informe a cidade.')).toBeVisible();
    await expect(page.getByText('Escolha o estado (UF).')).toBeVisible();
    await expect(page.getByText('Informe o CEP com 8 dígitos, ex.: 85851-000.')).toBeVisible();
    await expect(page.getByLabel('Nome completo')).toBeFocused();
    await expect(page.getByLabel('Nome completo')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Nome completo')).toHaveAccessibleDescription('Informe seu nome completo.');
    expect(await listOrders(shop.api)).toEqual([]);

    // Fixing a field clears its message
    await page.getByLabel('Nome completo').fill('Maria da Silva');
    await expect(page.getByText('Informe seu nome completo.')).toHaveCount(0);
  });

  test('rejects an invalid e-mail and an invalid phone, and masks the phone and CEP while typing', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    await goToCheckout(page, shop.slug);

    await page.getByLabel('Telefone / WhatsApp').fill('45999990000');
    await expect(page.getByLabel('Telefone / WhatsApp')).toHaveValue('(45) 99999-0000');
    await page.getByLabel('CEP').fill('85851000');
    await expect(page.getByLabel('CEP')).toHaveValue('85851-000');

    await fillCheckout(page, { email: 'isto-nao-e-email', phone: '(11) 1234' });
    await confirm(page).click();
    await expect(page.getByText('Informe um e-mail válido, ex.: nome@exemplo.com.br.')).toBeVisible();
    await expect(page.getByLabel('Telefone / WhatsApp')).toHaveAttribute('aria-invalid', 'true');
    expect(await listOrders(shop.api)).toEqual([]);
  });

  test('pickup does not ask for an address', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    await goToCheckout(page, shop.slug);

    await page.getByRole('radio', { name: /Retirar com a loja/ }).check();
    await expect(page.getByLabel('Rua ou avenida')).toHaveCount(0);
    await expect(page.getByText('A loja vai entrar em contato para combinar a retirada do seu pedido.')).toBeVisible();

    await fillCheckout(page, {}, { skipAddress: true });
    await confirm(page).click();
    await expect(page).toHaveURL(new RegExp(`/${shop.slug}/pedido/[^/?]+\\?aviso=em-verificacao$`));
    await expect(page.getByRole('heading', { level: 2, name: 'Entrega' })).toBeVisible();
    await expect(page.getByText('Retirada com a loja.')).toBeVisible();
    const [order] = await listOrders(shop.api);
    expect((await getOrder(shop.api, order!.id)).shippingAddress).toBeNull();
  });

  test('the delivery draft is kept when the page is reloaded, without the buyer data', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    await goToCheckout(page, shop.slug);
    await page.getByLabel('Rua ou avenida').fill('Rua das Palmeiras');
    await page.getByLabel('Cidade').fill('Curitiba');
    await page.getByLabel('Nome completo').fill('Fulano');

    await page.reload();
    await expect(page.getByLabel('Rua ou avenida')).toHaveValue('Rua das Palmeiras');
    await expect(page.getByLabel('Cidade')).toHaveValue('Curitiba');
    await expect(page.getByLabel('Nome completo')).toHaveValue('');
  });
});

test.describe('checkout against the API', () => {
  test('without a payment gateway the order is created and tracked at its private link', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    await goToCheckout(page, shop.slug);
    await expect(page.getByRole('button', { name: 'Fazer pedido' })).toBeVisible();
    await fillCheckout(page, { notes: 'Entregar à tarde' });
    await confirm(page).click();

    // No payment step: the order is under review and the store arranges the payment
    await expect(page).toHaveURL(new RegExp(`/${shop.slug}/pedido/[^/?]+\\?aviso=em-verificacao$`));
    await expect(page.getByText('Pedido recebido — em verificação')).toBeVisible();
    await expect(page.getByRole('link', { name: new RegExp(`/${shop.slug}/pedido/[^/?]+$`) })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Pagamento' })).toContainText('Em verificação');
    await expect(page.getByRole('button', { name: 'Pagar agora' })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: /^Pedido #/ })).toBeVisible();
    await expect(page.getByText('1 × Carregador Turbo')).toBeVisible();

    // The cart was emptied and the order really exists with the address typed in the form
    await expect(cartLink(page)).toHaveAccessibleName('Carrinho');
    const orders = await listOrders(shop.api);
    expect(orders).toHaveLength(1);
    const order = await getOrder(shop.api, orders[0]!.id);
    expect(order).toMatchObject({
      status: 'pending_payment',
      totalCents: 8990,
      customer: { name: BUYER.name, email: BUYER.email },
      shippingAddress: { recipientName: BUYER.name, postalCode: '85851000', street: ADDRESS_FORM.street, city: ADDRESS_FORM.city, state: 'PR' },
    });
    expect(order.items).toMatchObject([{ description: 'Carregador Turbo', quantity: 1, unitPriceCents: 8990 }]);
  });

  test('with a payment gateway the buyer is sent to the payment page for exactly this order', async ({ page, provision, stack }) => {
    const shop = await provision({ products: PRODUCTS, paymentsMode: 'live' });
    await goToCheckout(page, shop.slug);
    await expect(page.getByRole('button', { name: /^Pagar/ })).toBeVisible();
    await fillCheckout(page);
    await confirm(page).click();

    await expect(page).toHaveURL(new RegExp(`^${stack.urls.pagarme}/pay/pl_`));
    await expect(page.getByRole('heading', { name: 'Pagamento Pagar.me (fake)' })).toBeVisible();
    await expect(page.getByText('1 x Carregador Turbo')).toBeVisible();

    const [order] = await listOrders(shop.api);
    const calls = (await pagarmeCalls(stack)).filter((call) => call.body.order_code === order!.id);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.body.cart_settings?.items).toEqual([expect.objectContaining({ name: 'Carregador Turbo', amount: 8990, default_quantity: 1 })]);
    expect(calls[0]!.authorization).toBe(`Basic ${Buffer.from(`${stack.pagarme.secretKey}:`).toString('base64')}`);
  });
});

test.describe('checkout failures', () => {
  // The browser logs every 4xx response; each of these tests provokes one on purpose
  test.use({ allowedConsoleErrors: /status of (400|404|422|429)/ });

  test('"Pagar agora" on the order page creates the payment link once the store enables payments', async ({ page, provision, stack }) => {
    const shop = await provision({ products: PRODUCTS });
    await goToCheckout(page, shop.slug);
    await fillCheckout(page);
    await confirm(page).click();
    await expect(page).toHaveURL(/aviso=em-verificacao$/);
    await expect(page.getByRole('heading', { level: 2, name: 'Pagamento' })).toBeVisible();

    // Without credentials there is nothing to pay online: no button
    await expect(page.getByRole('button', { name: 'Pagar agora' })).toHaveCount(0);

    await enablePayments(shop.api, shop.store.id, stack.pagarme.secretKey);
    await page.getByRole('button', { name: 'Atualizar' }).click();
    await page.getByRole('button', { name: 'Pagar agora' }).click();
    await expect(page).toHaveURL(new RegExp(`^${stack.urls.pagarme}/pay/pl_`));
  });

  test('the server rejecting the address is shown next to the field it names', async ({ page, provision }) => {
    test.info().annotations.push({ type: 'note', description: 'the browser request is altered in flight; the rejection comes from the real API' });
    const shop = await provision({ products: PRODUCTS });
    await goToCheckout(page, shop.slug);
    await fillCheckout(page);

    await page.route('**/v1/public/stores/*/checkout', async (route) => {
      const body = JSON.parse(route.request().postData() ?? '{}') as { shippingAddress: { postalCode: string } };
      body.shippingAddress.postalCode = '123';
      await route.continue({ postData: JSON.stringify(body) });
    });
    await confirm(page).click();

    await expect(page.getByText('Confira o CEP: são 8 dígitos.')).toBeVisible();
    await expect(page.getByText('Confira os campos do endereço destacados.')).toBeVisible();
    await expect(page.getByLabel('CEP')).toHaveAttribute('aria-invalid', 'true');
    // Focus goes to the field the server complained about, and the form can be submitted again
    await expect(page.getByLabel('CEP')).toBeFocused();
    await expect(confirm(page)).toBeEnabled();
    expect(await listOrders(shop.api)).toEqual([]);
  });

  test('a product that left the store during checkout refreshes the cart instead of ordering', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    await goToCheckout(page, shop.slug);
    await fillCheckout(page);
    await shop.api.delete(`/stores/${shop.store.id}/products/${shop.products[0]!.id}`);
    await confirm(page).click();

    await expect(page.getByText('Alguns itens podem não estar mais disponíveis. Atualizamos o carrinho: confira o resumo e tente novamente.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Seu carrinho está vazio' })).toBeVisible();
    expect(await listOrders(shop.api)).toEqual([]);
  });

  test('the checkout rate limit is explained to the buyer in Portuguese', async ({ page, provision, stack }) => {
    // The edge gives this "buyer" a fixed address; ten requests exhaust the API's real per-IP checkout limit
    const clientIp = '10.99.0.7';
    const shop = await provision({ products: PRODUCTS });
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await fetch(`${stack.urls.api}/v1/public/stores/${shop.slug}/checkout`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': clientIp },
        body: '{}',
      });
    }
    await page.route('**/v1/public/**', (route) => route.continue({ headers: { ...route.request().headers(), 'x-e2e-client-ip': clientIp } }));
    await goToCheckout(page, shop.slug);
    await fillCheckout(page);
    await confirm(page).click();

    await expect(page.getByText(/Muitas tentativas em pouco tempo\. Aguarde .+ e tente de novo\./)).toBeVisible();
    await expect(confirm(page)).toBeEnabled();
    expect(await listOrders(shop.api)).toEqual([]);
  });
});

test.describe('idempotent submit', () => {
  test('a double click and a replayed request with the same key create one order', async ({ page, provision, stack }) => {
    const shop = await provision({ products: PRODUCTS });
    await goToCheckout(page, shop.slug);
    await fillCheckout(page);

    let attempt: { key: string | undefined; body: string | null } | null = null;
    let requests = 0;
    await page.route('**/v1/public/stores/*/checkout', async (route) => {
      requests += 1;
      attempt ??= { key: route.request().headers()['idempotency-key'], body: route.request().postData() };
      await route.continue();
    });
    await confirm(page).dblclick();
    await expect(page).toHaveURL(new RegExp(`/${shop.slug}/pedido/`));

    expect(requests).toBe(1);
    const orders = await listOrders(shop.api);
    expect(orders).toHaveLength(1);

    // The same payload with the same Idempotency-Key (a network retry) returns the original order
    expect(attempt).not.toBeNull();
    const { key, body } = attempt as unknown as { key: string; body: string };
    expect(key).toBeTruthy();
    const replay = await fetch(`${stack.urls.api}/v1/public/stores/${shop.slug}/checkout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': key, 'x-forwarded-for': '10.99.0.8' },
      body,
    });
    expect(replay.ok).toBe(true);
    const replayed = (await replay.json()) as { reference: string };
    await expect(page.getByRole('heading', { level: 1, name: `Pedido #${replayed.reference}` })).toBeVisible();
    expect(await listOrders(shop.api)).toHaveLength(1);
  });
});
