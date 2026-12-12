import { describe, expect, it } from "vitest";
import type { CheckoutInput } from "@/lib/api/schemas";
import { memoryStorage, type KeyValueStorage } from "@/lib/cart/storage";
import { CheckoutAttempt, attemptStorageKey, checkoutFingerprint } from "./attempt";
import { emptyAddress } from "./address";
import { isWellFormedOrderToken, recallOrderToken, rememberOrderToken } from "./order-token";
import { afterCheckout, checkoutCopy } from "./payment-mode";
import { validateCheckoutForm } from "./validate";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const TOKEN = "a".repeat(43);

const input = (overrides: Partial<CheckoutInput> = {}): CheckoutInput => ({
  items: [{ productId: A, quantity: 1 }],
  customer: { name: "Maria Silva", phone: "+55 45 99999-0000" },
  ...overrides,
});

function counter() {
  let n = 0;
  return () => `key-${(n += 1)}-xxxxxxxx`;
}

describe("CheckoutAttempt (Idempotency-Key lifecycle)", () => {
  it("reuses the key for a retry of the same payload", () => {
    const attempt = new CheckoutAttempt("acme", memoryStorage(), counter());
    const first = attempt.keyFor(input());
    expect(attempt.keyFor(input())).toBe(first);
    expect(attempt.keyFor(input({ items: [{ productId: A, quantity: 1 }] }))).toBe(first);
  });

  it("issues a new key when the cart changes", () => {
    const attempt = new CheckoutAttempt("acme", memoryStorage(), counter());
    const first = attempt.keyFor(input());
    const second = attempt.keyFor(input({ items: [{ productId: A, quantity: 2 }] }));
    expect(second).not.toBe(first);
    expect(attempt.keyFor(input({ items: [{ productId: A, quantity: 1 }, { productId: B, quantity: 1 }] }))).not.toBe(second);
  });

  it("issues a new key when contact data or notes change (the API replays the ORIGINAL order for a repeated key)", () => {
    const attempt = new CheckoutAttempt("acme", memoryStorage(), counter());
    const first = attempt.keyFor(input());
    expect(attempt.keyFor(input({ customer: { name: "Maria S.", phone: "+55 45 99999-0000" } }))).not.toBe(first);
    const withNotes = attempt.keyFor(input({ notes: "deixar na portaria" }));
    expect(withNotes).not.toBe(first);
  });

  it("is insensitive to line order", () => {
    const one = input({ items: [{ productId: A, quantity: 1 }, { productId: B, quantity: 2 }] });
    const other = input({ items: [{ productId: B, quantity: 2 }, { productId: A, quantity: 1 }] });
    expect(checkoutFingerprint(one)).toBe(checkoutFingerprint(other));
  });

  it("changes with the delivery address and with pickup vs delivery", () => {
    const address = { recipientName: "Maria Silva", postalCode: "85851000", street: "Av. Brasil", number: "100", complement: null, neighborhood: "Centro", city: "Foz do Iguaçu", state: "PR" };
    const pickup = checkoutFingerprint(input());
    const ship = checkoutFingerprint(input({ shippingAddress: address }));
    expect(ship).not.toBe(pickup);
    expect(checkoutFingerprint(input({ shippingAddress: { ...address, number: "101" } }))).not.toBe(ship);
    expect(checkoutFingerprint(input({ shippingAddress: { ...address, recipientName: "João" } }))).not.toBe(ship);
    expect(checkoutFingerprint(input({ shippingAddress: { ...address, complement: "Apto 2" } }))).not.toBe(ship);
    expect(checkoutFingerprint(input({ shippingAddress: { ...address, postalCode: "85851-000", state: "pr" } }))).toBe(ship);
    const attempt = new CheckoutAttempt("acme", memoryStorage(), counter());
    expect(attempt.keyFor(input({ shippingAddress: address }))).not.toBe(attempt.keyFor(input({ shippingAddress: { ...address, city: "Curitiba" } })));
  });

  it("survives a page reload through sessionStorage, without storing the buyer's data", () => {
    const storage = memoryStorage();
    const key = new CheckoutAttempt("acme", storage, counter()).keyFor(input());
    expect(new CheckoutAttempt("acme", storage, counter()).keyFor(input())).toBe(key);
    const stored = storage.getItem(attemptStorageKey("acme")) ?? "";
    expect(stored).not.toContain("Maria");
    expect(stored).not.toContain("99999");
  });

  it("never reuses a key after a finished checkout, nor across stores", () => {
    const storage = memoryStorage();
    const attempt = new CheckoutAttempt("acme", storage, counter());
    const first = attempt.keyFor(input());
    attempt.reset();
    expect(attempt.keyFor(input())).not.toBe(first);
    expect(new CheckoutAttempt("other", storage, counter()).keyFor(input())).not.toBe(attempt.keyFor(input()));
  });

  it("keeps the key in memory when storage is unavailable, and ignores corrupt entries", () => {
    const attempt = new CheckoutAttempt("acme", null, counter());
    expect(attempt.keyFor(input())).toBe(attempt.keyFor(input()));

    const storage = memoryStorage();
    storage.setItem(attemptStorageKey("acme"), "{broken");
    expect(new CheckoutAttempt("acme", storage, counter()).keyFor(input())).toMatch(/^key-1-/);
    storage.setItem(attemptStorageKey("acme"), JSON.stringify({ key: "x", fingerprint: checkoutFingerprint(input()) }));
    expect(new CheckoutAttempt("acme", storage, counter()).keyFor(input())).toMatch(/^key-1-/);
  });

  it("generates API-valid keys by default (8-100 chars)", () => {
    const key = new CheckoutAttempt("acme", memoryStorage()).keyFor(input());
    expect(key.length).toBeGreaterThanOrEqual(8);
    expect(key.length).toBeLessThanOrEqual(100);
  });
});

describe("order token storage", () => {
  it("validates the 43-char url-safe format", () => {
    expect(isWellFormedOrderToken(TOKEN)).toBe(true);
    expect(isWellFormedOrderToken("abc_-" + "A".repeat(38))).toBe(true);
    for (const bad of ["", "short", "a".repeat(44), "a".repeat(42) + "!", "a".repeat(42) + "/", null, 12]) expect(isWellFormedOrderToken(bad)).toBe(false);
  });

  it("remembers the token per store", () => {
    const storage = memoryStorage();
    expect(rememberOrderToken(storage, "acme", TOKEN)).toBe(true);
    expect(recallOrderToken(storage, "acme")).toBe(TOKEN);
    expect(recallOrderToken(storage, "other")).toBeNull();
  });

  it("reports failure instead of throwing when storage is broken, and ignores tampered values", () => {
    const broken: KeyValueStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {},
    };
    expect(rememberOrderToken(broken, "acme", TOKEN)).toBe(false);
    expect(rememberOrderToken(null, "acme", TOKEN)).toBe(false);
    expect(recallOrderToken(broken, "acme")).toBeNull();
    expect(rememberOrderToken(memoryStorage(), "acme", "../not-a-token")).toBe(false);
    const tampered = memoryStorage();
    tampered.setItem("sf:order:acme", "<script>");
    expect(recallOrderToken(tampered, "acme")).toBeNull();
  });
});

describe("validateCheckoutForm", () => {
  const ok = { name: "Maria Silva", email: "", phone: "(45) 99999-0000", notes: "", delivery: "pickup" as const, address: emptyAddress(), recipientCustom: false };
  const filled = { ...emptyAddress(), postalCode: "85851-000", street: "Av. Brasil", number: "100", neighborhood: "Centro", city: "Foz do Iguaçu", state: "PR" };

  it("accepts phone only and normalizes it for the API (pickup sends no address)", () => {
    expect(validateCheckoutForm(ok)).toEqual({ ok: true, value: { customer: { name: "Maria Silva", phone: "+55 45 99999-0000" } } });
  });

  it("accepts e-mail only, trimming everything", () => {
    expect(validateCheckoutForm({ ...ok, name: "  Maria  ", email: " maria@exemplo.com ", phone: "", notes: "  oi  " })).toEqual({
      ok: true,
      value: { customer: { name: "Maria", email: "maria@exemplo.com" }, notes: "oi" },
    });
  });

  it("ignores a half-filled address when the buyer picks up with the store", () => {
    const result = validateCheckoutForm({ ...ok, address: { ...emptyAddress(), street: "só rua" } });
    expect(result.ok && "shippingAddress" in result.value).toBe(false);
  });

  it("requires the address for delivery and defaults the recipient to the buyer", () => {
    const missing = validateCheckoutForm({ ...ok, delivery: "ship" });
    expect(missing).toMatchObject({ ok: false, errors: { address: { postalCode: expect.any(String), street: expect.any(String), state: expect.any(String) } } });

    const result = validateCheckoutForm({ ...ok, delivery: "ship", address: filled });
    expect(result).toEqual({
      ok: true,
      value: {
        customer: { name: "Maria Silva", phone: "+55 45 99999-0000" },
        shippingAddress: { recipientName: "Maria Silva", postalCode: "85851000", street: "Av. Brasil", number: "100", complement: null, neighborhood: "Centro", city: "Foz do Iguaçu", state: "PR" },
      },
    });
  });

  it("uses another recipient when the buyer typed one, and requires it then", () => {
    const other = validateCheckoutForm({ ...ok, delivery: "ship", recipientCustom: true, address: { ...filled, recipientName: "João Souza" } });
    expect(other.ok && other.value.shippingAddress?.recipientName).toBe("João Souza");
    expect(validateCheckoutForm({ ...ok, delivery: "ship", recipientCustom: true, address: filled })).toMatchObject({ ok: false, errors: { address: { recipientName: expect.any(String) } } });
  });

  it("requires a name and at least one contact", () => {
    const result = validateCheckoutForm({ ...ok, name: "", email: "", phone: "" });
    expect(result).toMatchObject({ ok: false, errors: { name: expect.any(String), contact: expect.any(String) } });
    expect(validateCheckoutForm({ ...ok, name: "A" })).toMatchObject({ ok: false, errors: { name: expect.any(String) } });
  });

  it("validates e-mail and phone formats when given", () => {
    expect(validateCheckoutForm({ ...ok, email: "maria@" })).toMatchObject({ ok: false, errors: { email: expect.any(String) } });
    expect(validateCheckoutForm({ ...ok, phone: "123" })).toMatchObject({ ok: false, errors: { phone: expect.any(String) } });
    expect(validateCheckoutForm({ ...ok, phone: "" }).ok).toBe(false);
  });

  it("limits notes to 1000 characters", () => {
    expect(validateCheckoutForm({ ...ok, notes: "x".repeat(1000) }).ok).toBe(true);
    expect(validateCheckoutForm({ ...ok, notes: "x".repeat(1001) })).toMatchObject({ ok: false, errors: { notes: expect.any(String) } });
  });
});

describe("payment mode (store with or without a payment gateway)", () => {
  const PAY = "https://pagamento.example.com/pay/1";

  it("labels the button 'Fazer pedido' without a gateway and 'Pagar R$ …' (the quoted total) with one", () => {
    expect(checkoutCopy(false, 12_990).submit).toBe("Fazer pedido");
    expect(checkoutCopy(false).footnote).toMatch(/combinar o pagamento/);
    expect(checkoutCopy(true, 12_990).submit).toMatch(/^Pagar R\$\s129,90$/);
    expect(checkoutCopy(true).submit).toBe("Pagar");
    expect(checkoutCopy(true).footnote).toMatch(/ambiente seguro de pagamento/);
  });

  it("never sends the buyer to a payment page without a gateway", () => {
    expect(afterCheckout({ onlinePayments: false, checkoutUrl: null, paymentIssue: "not_available" }, true)).toEqual({ kind: "order", notice: "em-verificacao" });
    expect(afterCheckout({ onlinePayments: false, checkoutUrl: PAY, paymentIssue: null }, true)).toEqual({ kind: "order", notice: "em-verificacao" });
    expect(afterCheckout({ onlinePayments: false, checkoutUrl: null, paymentIssue: "not_available" }, false)).toEqual({ kind: "order", notice: "em-verificacao" });
  });

  it("keeps the online flow with a gateway (and with an older API, where the flag parses as true)", () => {
    expect(afterCheckout({ onlinePayments: true, checkoutUrl: PAY, paymentIssue: null }, true)).toEqual({ kind: "pay", url: PAY });
    expect(afterCheckout({ onlinePayments: true, checkoutUrl: PAY, paymentIssue: null }, false)).toEqual({ kind: "order", notice: "guardar-link" });
    expect(afterCheckout({ onlinePayments: true, checkoutUrl: null, paymentIssue: "not_available" }, true)).toEqual({ kind: "order", notice: "sem-pagamento" });
    expect(afterCheckout({ onlinePayments: true, checkoutUrl: null, paymentIssue: "gateway_error" }, true)).toEqual({ kind: "order", notice: "erro-pagamento" });
    expect(afterCheckout({ onlinePayments: true, checkoutUrl: null, paymentIssue: null }, true)).toEqual({ kind: "order", notice: null });
  });
});
