import { test as base, expect } from '@playwright/test';
import { provisionStore, type ProvisionedStore, type ProvisionOptions } from '../harness.js';
import { readState, type StackState } from '../harness.js';

export { expect };

/** Console messages that are part of `next dev` itself, not of the product. */
const DEV_NOISE = [/\[HMR\]/i, /Download the React DevTools/i, /\[Fast Refresh\]/i];

/**
 * React's Flight client rejects with "Connection closed." when a navigation cancels an RSC stream that is still being
 * read (e.g. submitting the search form right after hydration). It only happens in `next dev` and the user never sees it.
 */
const DEV_NAVIGATION_ERRORS = [/^Connection closed\.?$/];

interface Fixtures {
  stack: StackState;
  /** Creates an isolated tenant + store (and owner) through the API; every test builds its own data. */
  provision: (options?: ProvisionOptions) => Promise<ProvisionedStore>;
  /**
   * Console errors a test knowingly provokes (e.g. the browser's log of an expected 4xx), as one regex. It is a single
   * RegExp, not a list: Playwright reads a two-element array given to `test.use` as a [value, options] tuple.
   */
  allowedConsoleErrors: RegExp | null;
  consoleGuard: void;
}

export const test = base.extend<Fixtures>({
  // eslint-disable-next-line no-empty-pattern
  stack: async ({}, use) => {
    await use(readState());
  },

  provision: async ({ stack }, use) => {
    await use((options) => provisionStore(stack, options));
  },

  allowedConsoleErrors: [null, { option: true }],

  // Every storefront test fails on console errors and uncaught exceptions (the "no console errors" requirement)
  consoleGuard: [
    async ({ page, allowedConsoleErrors }, use) => {
      const problems: string[] = [];
      page.on('console', (message) => {
        if (message.type() !== 'error') return;
        const text = message.text();
        if (DEV_NOISE.some((pattern) => pattern.test(text)) || allowedConsoleErrors?.test(text)) return;
        problems.push(`console.error: ${text} (${message.location().url})`);
      });
      page.on('pageerror', (error) => {
        if (DEV_NAVIGATION_ERRORS.some((pattern) => pattern.test(error.message))) return;
        problems.push(`uncaught: ${error.message}`);
      });
      await use();
      expect(problems, 'the page logged errors').toEqual([]);
    },
    { auto: true },
  ],
});

interface PagarmeCall {
  id: string;
  authorization: string | null;
  body: { order_code?: string; cart_settings?: { items?: { name: string; amount: number; default_quantity: number }[] } };
}

/** What the fake Pagar.me received (payment links created by the API). */
export async function pagarmeCalls(stack: StackState): Promise<PagarmeCall[]> {
  const response = await fetch(`${stack.urls.pagarme}/__requests`);
  return (await response.json()) as PagarmeCall[];
}

/** "R$ 15,99": the non-breaking space Intl emits is turned into a plain one. */
export const formatBRL = (cents: number): string =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100).replace(/\u00a0/g, ' ');
