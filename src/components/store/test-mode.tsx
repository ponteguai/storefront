import { FlaskConical } from "lucide-react";
import {
  CHECKOUT_TEST_NOTE,
  TEST_MODE_BANNER_TEXT,
  TEST_MODE_COLORS,
  TEST_ORDER_TEXT,
  TEST_ORDER_TITLE,
} from "@/lib/test-mode";

/** Store-wide notice of a store in test mode. Not dismissible, not part of the sticky header (it must not eat the viewport on phones). */
export function TestModeBanner() {
  return (
    <div role="status" data-test-mode-banner style={TEST_MODE_COLORS} className="flex items-start justify-center gap-2 px-3 py-2 text-sm font-semibold">
      <FlaskConical aria-hidden className="mt-0.5 size-4 shrink-0" />
      <p className="text-balance text-center">{TEST_MODE_BANNER_TEXT}</p>
    </div>
  );
}

/** Line above the checkout button. Static text: no card data is collected here, payment happens on the gateway's page. */
export function CheckoutTestNote() {
  return (
    <p data-test-mode-note className="rounded-lg border border-amber-400 bg-amber-100 p-3 text-center text-sm font-medium text-amber-950">
      {CHECKOUT_TEST_NOTE}
    </p>
  );
}

/** Prominent notice of the order page for a test order, even when the store has gone live since. */
export function TestOrderBanner() {
  return (
    <section role="status" aria-labelledby="pedido-de-teste" data-test-order style={TEST_MODE_COLORS} className="rounded-xl p-4">
      <h2 id="pedido-de-teste" className="flex items-center gap-2 text-lg font-bold">
        <FlaskConical aria-hidden className="size-5 shrink-0" />
        {TEST_ORDER_TITLE}
      </h2>
      <p className="mt-1 text-sm font-medium">{TEST_ORDER_TEXT}</p>
    </section>
  );
}
