import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { emptyAddress } from "@/lib/checkout/address";
import { CEP_STATUS_ID, DeliverySection } from "./delivery-section";

const render = (method: "ship" | "pickup") =>
  renderToStaticMarkup(
    createElement(DeliverySection, {
      method,
      address: { ...emptyAddress(), postalCode: "85851-000" },
      recipientCustom: false,
      buyerName: "Maria",
      errors: {},
      onMethod: () => undefined,
      onField: () => undefined,
      onPostalCodeFound: () => undefined,
    }),
  );

describe("DeliverySection: CEP lookup status", () => {
  it("renders an empty polite live region tied to the plain CEP input", () => {
    const html = render("ship");
    expect(html).toContain(`<p id="${CEP_STATUS_ID}" role="status" aria-live="polite" class="sr-only"></p>`);
    expect(html).toMatch(new RegExp(`<input[^>]*aria-describedby="checkout-addr-postalCode-hint ${CEP_STATUS_ID}"[^>]*name="postalCode"`));
    expect(html).toMatch(/<input[^>]*name="street"/);
  });

  it("has no CEP field for pickup", () => {
    expect(render("pickup")).not.toContain(CEP_STATUS_ID);
  });
});
