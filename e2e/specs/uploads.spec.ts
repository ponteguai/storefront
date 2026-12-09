import { solidPng } from '../harness.js';
import { uploadImage } from '../harness.js';
import { expect, test } from '../fixtures/index.js';
import { imageLoaded, imageWidth, serveMedia } from '../fixtures/storefront.js';

const RED = solidPng(64, 64, [200, 30, 60]);
const BLUE = solidPng(32, 32, [0, 120, 200]);

test.describe('uploaded images in the storefront', () => {
  test('an image uploaded through the API ticket and attached to a product renders in the catalog and on the product page', async ({ page, provision }) => {
    await serveMedia(page);
    const shop = await provision({ storeName: 'Loja Fotográfica' });
    const [red, blue] = [await uploadImage(shop.api, shop.store.id, RED), await uploadImage(shop.api, shop.store.id, BLUE)];
    const product = await shop.api.post<{ id: string }>('/products', { sku: `IMG-${Date.now()}`, name: 'Vaso Ilustrado', retailPriceCents: 4590, imageUrls: [red.publicUrl, blue.publicUrl] });
    await shop.api.put(`/stores/${shop.store.id}/products/${product.id}`, { visible: true, position: 0 });

    // Catalog card: the first image
    await page.goto(`/${shop.slug}`);
    const card = page.getByRole('link', { name: /Vaso Ilustrado/ }).first().getByRole('img', { name: 'Vaso Ilustrado' });
    await expect(card).toHaveAttribute('src', red.publicUrl);
    await expect.poll(() => imageWidth(card)).toBe(64);

    // Product page: main image plus the gallery
    await page.getByRole('link', { name: /Vaso Ilustrado/ }).first().click();
    const main = page.getByRole('img', { name: 'Vaso Ilustrado', exact: true });
    await expect(main).toHaveAttribute('src', red.publicUrl);
    await expect.poll(() => imageLoaded(main)).toBe(true);
    const second = page.getByRole('img', { name: 'Vaso Ilustrado, foto 2' });
    await expect(second).toHaveAttribute('src', blue.publicUrl);
    await expect.poll(() => imageWidth(second)).toBe(32);
    // No placeholder when there is a photo
    await expect(page.getByRole('img', { name: 'Vaso Ilustrado (sem foto)' })).toHaveCount(0);
  });

  test('a product without a photo shows the placeholder, and the uploaded logo shows in the header', async ({ page, provision }) => {
    await serveMedia(page);
    const shop = await provision({ products: [{ name: 'Sem foto', priceCents: 1000 }], storeName: 'Loja com Logo' });
    const logo = await uploadImage(shop.api, shop.store.id, RED, { purpose: 'logo' });
    await shop.api.patch(`/stores/${shop.store.id}`, { logoUrl: logo.publicUrl });

    await page.goto(`/${shop.slug}`);
    await expect(page.getByRole('img', { name: 'Sem foto (sem foto)' })).toBeVisible();
    const header = page.getByRole('banner').getByRole('link', { name: 'Loja com Logo: página inicial' });
    await expect(header).toBeVisible();
    const image = header.locator('img');
    await expect(image).toHaveAttribute('src', logo.publicUrl);
    await expect.poll(() => imageLoaded(image)).toBe(true);
  });
});
