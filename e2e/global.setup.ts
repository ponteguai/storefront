import { makeTheme, provisionStore, readState, urls } from './harness.js';

async function waitUntil(description: string, check: () => Promise<true | string>, timeoutMs = 180_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last: string = 'not checked yet';
  while (Date.now() < deadline) {
    try {
      const result = await check();
      if (result === true) return;
      last = result;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Timed out waiting for ${description}: ${last}`);
}

/**
 * `next dev` compiles each route on first request: do it now so specs measure the app, not the compiler. The expected
 * status of every route is checked too: a stale dev server can answer 404 for dynamic routes, which must fail the start
 * instead of surfacing as dozens of confusing test failures.
 */
async function warmUp(): Promise<void> {
  const stack = readState();
  const { demo } = stack;
  const routes: [path: string, status: number | number[]][] = [
    ['', 200],
    ['/?q=a', 200],
    ['/?pagina=2', 200],
    ['/carrinho', 200],
    ['/checkout', 200],
    // the status of an unknown order token varies between 200 and 404 (a product quirk)
    [`/pedido/${'a'.repeat(43)}`, [200, 404]],
    [`/produto/${demo.productIds[0]}`, 200],
    ['/produto/not-a-product', 404],
  ];
  for (const [path, expected] of routes) {
    await waitUntil(`warm-up ${path || '/'} (expecting ${[expected].flat().join(' or ')})`, async () => {
      const { status } = await fetch(`${urls.storefront}/${demo.slug}${path}`, { signal: AbortSignal.timeout(120_000) });
      return [expected].flat().includes(status) || `status ${status}`;
    });
  }
  await fetch(`${urls.storefront}/store-that-does-not-exist-warm-up`).catch(() => undefined);

  // The first render of a themed store (hero, sections, footer, `?preview=`) compiles code the plain demo store never loads
  const shop = await provisionStore(stack, {
    label: 'warm-up',
    products: [{ name: 'Produto de aquecimento', priceCents: 1000 }],
    settings: { contactEmail: 'aquecimento@e2e.test', contactPhone: '+5545999990000' },
  });
  const theme = makeTheme({ sections: ['featured', 'about', 'benefits', 'contact'] });
  await shop.api.put(`/stores/${shop.store.id}/theme`, { theme });
  const preview = await shop.api.post<{ token: string }>(`/stores/${shop.store.id}/theme/preview`, { theme });
  for (const path of ['', `?preview=${encodeURIComponent(preview.token)}`, `/produto/${shop.products[0]!.id}`, '/carrinho', '/checkout']) {
    const response = await fetch(`${urls.storefront}/${shop.slug}${path}`, { signal: AbortSignal.timeout(120_000) });
    if (response.status !== 200) throw new Error(`warm-up of the themed store ${path || '/'} answered ${response.status}`);
  }
}

export default warmUp;
