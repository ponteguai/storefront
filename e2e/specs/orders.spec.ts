import { getOrder, listOrders, placeOrder, type OrderDetail, type ProvisionedStore } from '../harness.js';
import { expect, formatBRL, test } from '../fixtures/index.js';

const PRODUCTS = [
  { name: 'Carregador Turbo', priceCents: 8990 },
  { name: 'Cabo USB-C', priceCents: 1990 },
];

async function orderFor(shop: ProvisionedStore, stackState: Parameters<typeof placeOrder>[0]) {
  const order = await placeOrder(
    stackState,
    shop.slug,
    [
      { productId: shop.products[0]!.id, quantity: 2 },
      { productId: shop.products[1]!.id, quantity: 1 },
    ],
    { name: 'Maria da Silva' },
  );
  const [summary] = await listOrders(shop.api);
  const detail: OrderDetail = await getOrder(shop.api, summary!.id);
  return { ...order, detail };
}

test.describe('order tracking', () => {
  test('shows the order, its timeline, the delivery address and that nothing was shipped yet', async ({ page, provision, stack }) => {
    const shop = await provision({ products: PRODUCTS, storeName: 'Loja do Rastreio' });
    const order = await orderFor(shop, stack);

    const response = await page.goto(`/${shop.slug}/pedido/${order.token}`);
    expect(response?.headers()['referrer-policy']).toBe('no-referrer');
    // `next dev` rewrites Cache-Control to no-cache; production sends no-store (set by the proxy)
    expect(response?.headers()['cache-control']).toMatch(/no-store|no-cache/);
    expect(response?.headers()['x-robots-tag']).toMatch(/noindex/);

    await expect(page.getByRole('heading', { level: 1, name: `Pedido #${order.reference}` })).toBeVisible();
    await expect(page.getByText(/Loja do Rastreio · feito em/)).toBeVisible();

    const timeline = page.getByRole('list', { name: 'Andamento do pedido' });
    await expect(timeline.getByRole('listitem')).toHaveText([/Pedido recebido \(concluído\)/, /Aguardando pagamento \(etapa atual\)/, /Em preparação e envio \(pendente\)/, /Pedido concluído \(pendente\)/]);

    const items = page.getByRole('region', { name: 'Itens do pedido' });
    await expect(items).toContainText('2 × Carregador Turbo');
    await expect(items).toContainText(formatBRL(2 * 8990));
    await expect(items).toContainText('1 × Cabo USB-C');
    await expect(items).toContainText(`Total${formatBRL(2 * 8990 + 1990)}`);

    const delivery = page.getByRole('region', { name: 'Entrega' });
    await expect(delivery).toContainText('Quem recebe: Maria da Silva');
    await expect(delivery).toContainText('Avenida Paulista, 1578 — Apto 42');
    await expect(delivery).toContainText('São Paulo/SP · CEP 01310-100');
    await expect(page.getByText('Ainda não há envios.')).toBeVisible();
  });

  test('picks up what staff do: payment, shipment with tracking code, delivery and cancellation', async ({ page, context, provision, stack }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const shop = await provision({ products: PRODUCTS });
    const order = await orderFor(shop, stack);
    await page.goto(`/${shop.slug}/pedido/${order.token}`);
    await expect(page.getByText('Aguardando pagamento (etapa atual)')).toBeVisible();

    // Staff mark it paid and ship the two items in separate parcels
    await shop.api.post(`/orders/${order.detail.id}/mark-paid`);
    const [charger, cable] = order.detail.items;
    await shop.api.post(`/orders/${order.detail.id}/shipments`, {
      items: [{ orderItemId: charger!.id, quantity: 2 }],
      carrier: 'Correios',
      trackingCode: 'BR123456789XX',
      estimatedDeliveryDate: '2027-01-15',
    });
    await shop.api.post(`/orders/${order.detail.id}/shipments`, { items: [{ orderItemId: cable!.id, quantity: 1 }], carrier: 'Jadlog' });

    await page.getByRole('button', { name: 'Atualizar' }).click();
    await expect(page.getByText('Pagamento confirmado (concluído)')).toBeVisible();
    await expect(page.getByText('Em preparação e envio (etapa atual)')).toBeVisible();

    const shipments = page.getByRole('region', { name: 'Envios' }).getByRole('listitem').filter({ hasText: /^Envio/ });
    await expect(shipments).toHaveCount(2);
    const first = shipments.filter({ hasText: 'Envio 1 de 2' });
    await expect(first).toContainText('Correios');
    await expect(first).toContainText('BR123456789XX');
    await expect(first).toContainText('15/01/2027');
    await expect(first).toContainText('Aguardando envio');
    await expect(first).toContainText('2 × Carregador Turbo');
    const second = shipments.filter({ hasText: 'Envio 2 de 2' });
    await expect(second).toContainText('Jadlog');
    await expect(second).toContainText('Ainda não informado');

    await first.getByRole('button', { name: 'Copiar código de rastreio BR123456789XX' }).click();
    await expect(first.getByText('Copiado!')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('BR123456789XX');

    // The second parcel gets its code later and the first one is delivered
    const [shipmentOne, shipmentTwo] = (await getOrder(shop.api, order.detail.id)).shipments;
    await shop.api.patch(`/orders/${order.detail.id}/shipments/${shipmentTwo!.id}`, { trackingCode: '10001112220001' });
    await shop.api.patch(`/orders/${order.detail.id}/shipments/${shipmentOne!.id}`, { status: 'posted' });
    await shop.api.patch(`/orders/${order.detail.id}/shipments/${shipmentOne!.id}`, { status: 'in_transit' });
    await shop.api.patch(`/orders/${order.detail.id}/shipments/${shipmentOne!.id}`, { status: 'delivered' });
    await page.getByRole('button', { name: 'Atualizar' }).click();
    await expect(second).toContainText('10001112220001');
    await expect(first).toContainText('Entregue');
  });

  test('a cancelled order says so', async ({ page, provision, stack }) => {
    const shop = await provision({ products: PRODUCTS });
    const order = await orderFor(shop, stack);
    await shop.api.post(`/orders/${order.detail.id}/cancel`);
    await page.goto(`/${shop.slug}/pedido/${order.token}`);
    await expect(page.getByText('Este pedido foi cancelado. Em caso de dúvida, fale com a loja.')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Andamento do pedido' })).toHaveCount(0);
  });

  test('"/pedido" opens the last order placed in this browser', async ({ page, provision, stack }) => {
    const shop = await provision({ products: PRODUCTS });
    await page.goto(`/${shop.slug}/pedido`);
    await expect(page.getByRole('heading', { name: 'Nenhum pedido neste aparelho' })).toBeVisible();

    const order = await orderFor(shop, stack);
    await page.evaluate(([key, token]) => window.localStorage.setItem(key!, token!), [`sf:order:${shop.slug}`, order.token]);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: `Pedido #${order.reference}` })).toBeVisible();
  });

  test('the same token does not open the order in another store', async ({ page, provision, stack }) => {
    const [shop, other] = await Promise.all([provision({ products: PRODUCTS }), provision({ products: PRODUCTS, storeName: 'Outra Loja' })]);
    const order = await orderFor(shop, stack);
    await page.goto(`/${other.slug}/pedido/${order.token}`);
    // The token is global, but the order page always shows the store that owns the order
    await expect(page.getByText(/^Loja .* · feito em/)).toBeVisible();
    await expect(page.getByText('Outra Loja · feito em')).toHaveCount(0);
  });
});

test.describe('order tracking, invalid links', () => {
  // The unknown order is a 404 from the API, which the browser logs
  test.use({ allowedConsoleErrors: /status of 404/ });

  test('an unknown token is explained without leaking anything', async ({ page, provision }) => {
    const shop = await provision({ products: PRODUCTS });
    await page.goto(`/${shop.slug}/pedido/${'a'.repeat(43)}`);
    await expect(page.getByRole('heading', { name: 'Pedido não encontrado' })).toBeVisible();
    await page.getByRole('link', { name: 'Ir para a loja' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Produtos' })).toBeVisible();
  });
});
