import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './index.js';

/** WCAG 2 A/AA checks; fails on serious and critical violations (minor and moderate ones are only reported). */
export async function expectNoSeriousViolations(page: Page, name: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    // The Next.js development overlay is not part of the product
    .exclude('nextjs-portal')
    .analyze();
  const blocking = results.violations.filter((violation) => violation.impact === 'serious' || violation.impact === 'critical');
  const summary = blocking.map((violation) => `${violation.id} (${violation.impact}): ${violation.help}\n${violation.nodes.slice(0, 3).map((node) => `   ${node.target.join(' ')}`).join('\n')}`);
  expect(summary, `${name}: accessibility violations`).toEqual([]);
  const others = results.violations.filter((violation) => !blocking.includes(violation)).map((violation) => `${violation.id} (${violation.impact})`);
  if (others.length > 0) test.info().annotations.push({ type: `a11y minor: ${name}`, description: others.join(', ') });
}
