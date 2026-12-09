import type { Page } from '@playwright/test';
import { connectGateway, paidOrder, postPagarmeWebhook, requestRefund, settleAtGateway } from '../harness.js';
import { createShipment } from '../harness.js';
import { placeOrderFor } from '../harness.js';
import { expect, test } from '../fixtures/index.js';

const ITEM = [{ name: 'Fone Premium', priceCents: 10000 }];

const banner = (page: Page) => page.locator('[data-refund]');
const orderUrl = (slug: string, token: string) => `/${slug}/pedido/${token}`;
const line = (page: Page, label: string) => banner(page).locator('div', { has: page.getByText(label, { exact: true }) }).last();

test.describe('order tracking: refunds', () => {
  test('a partial refund shows the banner with what came back and the net paid; a full one closes it', async ({ page, provision, stack }) => {
    const shop = await provision({ products: ITEM });
    const access = await connectGateway(stack, shop);
    const paid = await paidOrder(stack, shop, access);
    await page.goto(orderUrl(shop.slug, paid.placed.token));
    await expect(page.getByRole('heading', { level: 1, name: `Pedido #${paid.placed.reference}` })).toBeVisible();
    // Before any refund: no banner
    await expect(banner(page)).toHaveCount(0);

    await requestRefund(shop.api, paid.order.id, { amountCents: 5000 });
    await page.getByRole('button', { name: 'Atualizar' }).click();
    await expect(banner(page)).toHaveAttribute('data-refund', 'partial');
    await expect(banner(page).getByRole('heading', { name: 'Reembolso parcial' })).toBeVisible();
    await expect(banner(page)).toContainText('Devolvemos R$ 50,00 do valor do pedido.');
    await expect(line(page, 'Total do pedido')).toContainText('R$ 200,00');
    await expect(line(page, 'Já devolvido')).toContainText('R$ 50,00');
    await expect(line(page, 'Valor pago, descontado o reembolso')).toContainText('R$ 150,00');
    await expect(banner(page).getByText('Devolução em andamento')).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Pagamento' })).toContainText('Pagamento parcialmente reembolsado');

    await requestRefund(shop.api, paid.order.id, {});
    await page.getByRole('button', { name: 'Atualizar' }).click();
    await expect(banner(page)).toHaveAttribute('data-refund', 'full');
    await expect(banner(page).getByRole('heading', { name: 'Reembolso concluído' })).toBeVisible();
    await expect(banner(page)).toContainText('Devolvemos R$ 200,00 a você.');
    await expect(line(page, 'Valor pago, descontado o reembolso')).toContainText('R$ 0,00');
    await expect(page.getByRole('region', { name: 'Pagamento' })).toContainText('Pagamento reembolsado');
    // The banner is announced politely
    await expect(banner(page)).toHaveAttribute('role', 'status');
  });

  test('a refund the gateway has not confirmed yet is "em andamento", and turns into a partial refund once it is', async ({ page, provision, stack }) => {
    const shop = await provision({ products: ITEM });
    const access = await connectGateway(stack, shop);
    const paid = await paidOrder(stack, shop, access, { method: 'pix', refundMode: 'pending' });
    await requestRefund(shop.api, paid.order.id, { amountCents: 8000 });

    await page.goto(orderUrl(shop.slug, paid.placed.token));
    await expect(banner(page)).toHaveAttribute('data-refund', 'pending');
    await expect(banner(page).getByRole('heading', { name: 'Reembolso em andamento' })).toBeVisible();
    await expect(banner(page)).toContainText('Pedimos a devolução de R$ 80,00');
    await expect(line(page, 'Devolução em andamento')).toContainText('R$ 80,00');
    await expect(banner(page).getByText('Já devolvido')).toHaveCount(0);

    await settleAtGateway(stack, paid.payment.providerOrderId);
    await postPagarmeWebhook(stack, shop, access, 'charge.refunded', { id: paid.payment.chargeId, order: { id: paid.payment.providerOrderId } });
    await page.getByRole('button', { name: 'Atualizar' }).click();
    await expect(banner(page)).toHaveAttribute('data-refund', 'partial');
    await expect(line(page, 'Já devolvido')).toContainText('R$ 80,00');
    await expect(line(page, 'Valor pago, descontado o reembolso')).toContainText('R$ 120,00');
    await expect(banner(page).getByText('Devolução em andamento')).toHaveCount(0);
  });

  test('a refund recorded by hand (boleto) shows too, and a failed attempt shows nothing', async ({ page, provision, stack }) => {
    const shop = await provision({ products: ITEM });
    const access = await connectGateway(stack, shop);
    const paid = await paidOrder(stack, shop, access, { method: 'boleto' });
    const refused = await requestRefund(shop.api, paid.order.id, { amountCents: 3000 });
    expect(refused.status).toBe(422);

    await page.goto(orderUrl(shop.slug, paid.placed.token));
    await expect(banner(page)).toHaveCount(0);

    await requestRefund(shop.api, paid.order.id, { amountCents: 3000, manual: true });
    await page.getByRole('button', { name: 'Atualizar' }).click();
    await expect(banner(page)).toHaveAttribute('data-refund', 'partial');
    await expect(line(page, 'Já devolvido')).toContainText('R$ 30,00');
  });
});

test.describe('order tracking: carrier link and shipment timeline', () => {
  test('the tracking link opens the carrier in a new tab without leaking the page, only for carriers that have one', async ({ page, provision, stack }) => {
    const shop = await provision({ products: [{ name: 'Fone Premium', priceCents: 10000 }] });
    const { order, placed } = await placeOrderFor(stack, shop, { quantity: 2 });
    await createShipment(shop.api, order, { carrierCode: 'correios', trackingCode: 'ab123456789br' });
    await shop.api.post(`/orders/${order.id}/shipments`, { items: [{ orderItemId: order.items[0]!.id, quantity: 1 }], carrier: 'Mercado Livre', trackingCode: 'ML-1234', force: true });

    await page.goto(orderUrl(shop.slug, placed.token));
    const [correios, mercado] = [page.locator('[data-shipment]').nth(0), page.locator('[data-shipment]').nth(1)];
    await expect(correios).toContainText('Envio 1 de 2');
    // The code is shown normalized, and the link is the carrier's own page for it
    await expect(correios).toContainText('AB123456789BR');
    const link = correios.getByRole('link', { name: /Rastrear na transportadora/ });
    await expect(link).toHaveAttribute('href', 'https://rastreamento.correios.com.br/app/index.php?objetos=AB123456789BR');
    await expect(link).toHaveAttribute('target', '_blank');
    const rel = (await link.getAttribute('rel')) ?? '';
    expect(rel.split(/\s+/).sort()).toEqual(expect.arrayContaining(['noopener', 'noreferrer']));
    await expect(link).toContainText('abre em uma nova aba');

    // A carrier without a documented deep link: the code is shown (copyable), but there is no link to a page that would not work
    await expect(mercado).toContainText('ML-1234');
    await expect(mercado.getByRole('link', { name: /Rastrear na transportadora/ })).toHaveCount(0);
    await expect(mercado.getByRole('button', { name: /Copiar código de rastreio ML-1234/ })).toBeVisible();
  });

  test('manual events appear newest first with their status and place; internal notes never do; long timelines fold', async ({ page, provision, stack }) => {
    const shop = await provision({ products: ITEM });
    const { order, placed } = await placeOrderFor(stack, shop);
    const shipmentId = await createShipment(shop.api, order, { carrierCode: 'correios', trackingCode: 'AB123456789BR' });
    const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();
    const note = (body: Record<string, unknown>) => shop.api.post(`/orders/${order.id}/shipments/${shipmentId}/events`, body);

    // Typed out of order on purpose
    await note({ description: 'Objeto em trânsito', location: 'Curitiba/PR', occurredAt: at(300) });
    await note({ description: 'Objeto postado', location: 'Foz do Iguaçu/PR', occurredAt: at(900) });
    await note({ description: 'Chegou ao centro de distribuição', location: 'Londrina/PR', occurredAt: at(200) });
    await note({ description: 'Saiu para entrega ao destinatário', occurredAt: at(60) });
    await note({ description: 'Cliente pediu para segurar a entrega', visibleToBuyer: false, occurredAt: at(120) });
    await note({ description: 'Tentativa de entrega sem sucesso', occurredAt: at(30) });
    await shop.api.patch(`/orders/${order.id}/shipments/${shipmentId}`, { status: 'posted' });

    await page.goto(orderUrl(shop.slug, placed.token));
    const timeline = page.getByRole('list', { name: 'Histórico do envio' });
    const items = timeline.getByRole('listitem');
    // 5 shown, by when things happened: the status change just made, the shipment's creation, then the manual events
    await expect(items).toHaveCount(5);
    await expect(items.nth(0)).toContainText('Postado');
    await expect(items.nth(0)).toContainText('Mais recente');
    await expect(items.nth(1)).toContainText('Remessa criada');
    await expect(items.nth(2)).toContainText('Tentativa de entrega sem sucesso');
    await expect(items.nth(3)).toContainText('Saiu para entrega ao destinatário');
    await expect(items.nth(4)).toContainText('Chegou ao centro de distribuição');
    await expect(items.nth(4)).toContainText('Local: Londrina/PR');
    for (const item of await items.all()) await expect(item.locator('time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}T/);
    await expect(items.nth(1)).not.toContainText('Mais recente');

    // The rest folds into a disclosure that says how many events there are; internal notes are not among them
    const more = page.getByText(/Ver histórico completo \(\d+ eventos\)/);
    await expect(more).toHaveText('Ver histórico completo (7 eventos)');
    await more.click();
    const earlier = page.getByRole('list', { name: 'Eventos anteriores do envio' }).getByRole('listitem');
    await expect(earlier).toHaveText([/Objeto em trânsito/, /Objeto postado/]);
    await expect(page.getByText('Cliente pediu para segurar a entrega')).toHaveCount(0);
  });

  test('the timeline follows the shipment: a status change shows after "Atualizar"', async ({ page, provision, stack }) => {
    const shop = await provision({ products: ITEM });
    const { order, placed } = await placeOrderFor(stack, shop);
    const shipmentId = await createShipment(shop.api, order, { carrier: 'Correios', trackingCode: 'AB123456789BR' });
    await page.goto(orderUrl(shop.slug, placed.token));
    const items = page.getByRole('list', { name: 'Histórico do envio' }).getByRole('listitem');
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText('Remessa criada');

    await shop.api.patch(`/orders/${order.id}/shipments/${shipmentId}`, { status: 'posted' });
    await shop.api.patch(`/orders/${order.id}/shipments/${shipmentId}`, { status: 'in_transit' });
    await page.getByRole('button', { name: 'Atualizar' }).click();
    await expect(items).toHaveCount(3);
    await expect(items.first()).toContainText('Em trânsito');
    await expect(items.first()).toContainText('Mais recente');
  });
});
