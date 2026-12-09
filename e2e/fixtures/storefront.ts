import { expect, type Page } from '@playwright/test';
import { MEDIA_ORIGIN, mediaToApi } from '../harness.js';
import { formatBRL } from './index.js';

/**
 * Uploaded images are published under an https origin that does not resolve (the storefront renders https images only):
 * answer those requests with the API's local storage. GET serves the stored file; PUT (the browser upload of the dashboard)
 * and the CORS preflight are handled too.
 */
export async function serveMedia(page: Page): Promise<void> {
  await page.route(`${MEDIA_ORIGIN}/**`, async (route) => {
    const request = route.request();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, PUT, OPTIONS', 'access-control-allow-headers': '*' };
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    const upload = request.method() === 'PUT';
    const response = await fetch(mediaToApi(request.url()), {
      method: request.method(),
      headers: upload ? { 'content-type': request.headers()['content-type'] ?? 'application/octet-stream' } : undefined,
      body: upload ? new Uint8Array(request.postDataBuffer() ?? Buffer.alloc(0)) : undefined,
    });
    await route.fulfill({
      status: response.status,
      headers: { ...cors, 'content-type': response.headers.get('content-type') ?? 'application/octet-stream' },
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
}

/** True once the <img> has loaded and decoded a real picture (not a broken image). */
export const imageLoaded = (image: ReturnType<Page['locator']>) => image.evaluate((element) => (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth > 0);

/** Natural width of the loaded <img>. */
export const imageWidth = (image: ReturnType<Page['locator']>) => image.evaluate((element) => (element as HTMLImageElement).naturalWidth);

export const cartLink = (page: Page) => page.getByRole('link', { name: /^Carrinho/ });

export const addButton = (page: Page, productName: string) => page.getByRole('button', { name: `Adicionar ${productName} ao carrinho` });

/** Quantity text field of a cart line (the stepper's input). */
export const quantityField = (page: Page, productName: string) => page.getByRole('textbox', { name: `Quantidade de ${productName}` });

/** The cart summary's total (the "Total" definition list). */
export const cartTotal = (page: Page) => page.getByRole('complementary', { name: 'Resumo' }).getByRole('definition');

export async function expectCartTotal(page: Page, cents: number): Promise<void> {
  await expect(cartTotal(page)).toHaveText(formatBRL(cents));
  await expect(page.getByText('Preços confirmados pela loja.')).toBeVisible();
}

/** Reads the cart straight from the browser, as the storefront stores it (`sf:cart:<slug>`). */
export const storedCart = (page: Page, slug: string) =>
  page.evaluate((key) => JSON.parse(window.localStorage.getItem(key) ?? '[]') as { productId: string; quantity: number }[], `sf:cart:${slug}`);

export const BUYER = {
  name: 'Maria da Silva',
  email: 'maria@exemplo.com.br',
  phone: '(45) 99999-0000',
};

export const ADDRESS_FORM = {
  postalCode: '85851-000',
  street: 'Avenida Brasil',
  number: '1500',
  complement: 'Sala 3',
  neighborhood: 'Centro',
  city: 'Foz do Iguaçu',
  state: 'PR',
};

/** Fills the checkout form (buyer + delivery address). Fields are located by their labels. */
export async function fillCheckout(
  page: Page,
  values: Partial<typeof BUYER & typeof ADDRESS_FORM & { notes: string }> = {},
  options: { skipAddress?: boolean } = {},
): Promise<void> {
  const buyer = { ...BUYER, ...values };
  await page.getByLabel('Nome completo').fill(buyer.name);
  await page.getByLabel('E-mail').fill(buyer.email);
  await page.getByLabel('Telefone / WhatsApp').fill(buyer.phone);
  if (values.notes) await page.getByLabel('Observações (opcional)').fill(values.notes);
  if (options.skipAddress) return;
  const address = { ...ADDRESS_FORM, ...values };
  await page.getByLabel('CEP').fill(address.postalCode);
  await page.getByLabel('Rua ou avenida').fill(address.street);
  await page.getByLabel('Número', { exact: true }).fill(address.number);
  await page.getByLabel('Complemento (opcional)').fill(address.complement);
  await page.getByLabel('Bairro').fill(address.neighborhood);
  await page.getByLabel('Cidade').fill(address.city);
  await page.getByLabel('Estado (UF)').selectOption(address.state);
}
