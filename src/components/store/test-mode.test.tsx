import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CheckoutTestNote, TestModeBanner, TestOrderBanner } from "@/components/store/test-mode";
import { CHECKOUT_TEST_NOTE, TEST_MODE_BANNER_TEXT, TEST_MODE_COLORS } from "@/lib/test-mode";

describe("test mode notices", () => {
  it("the store banner is a status region with the exact text, fixed contrast colors and no way to dismiss it", () => {
    const html = renderToStaticMarkup(<TestModeBanner />);
    expect(TEST_MODE_BANNER_TEXT).toBe("Loja em modo de teste: nenhuma compra aqui é real e nenhum pagamento será cobrado");
    expect(html).toContain('role="status"');
    expect(html).toContain(TEST_MODE_BANNER_TEXT);
    expect(html).toContain(`background:${TEST_MODE_COLORS.background}`);
    expect(html).toContain(`color:${TEST_MODE_COLORS.color}`);
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toMatch(/<button|<a |sticky|fixed/);
  });

  it("the checkout note says it is a test order", () => {
    expect(CHECKOUT_TEST_NOTE).toBe("Este é um pedido de teste. Use os dados de pagamento de teste informados pela loja.");
    expect(renderToStaticMarkup(<CheckoutTestNote />)).toContain(CHECKOUT_TEST_NOTE);
  });

  it("the order banner is a labelled status section titled “Pedido de teste”", () => {
    const html = renderToStaticMarkup(<TestOrderBanner />);
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-labelledby="pedido-de-teste"');
    expect(html).toContain(">Pedido de teste<");
    expect(html).toContain("nenhum pagamento real foi cobrado");
  });
});
