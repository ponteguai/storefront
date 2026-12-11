import { describe, expect, it } from "vitest";
import { memoryStorage } from "@/lib/cart/storage";
import {
  addressDraftKey,
  applyCepAnswer,
  clearDeliveryDraft,
  emptyAddress,
  firstAddressError,
  formatCep,
  loadDeliveryDraft,
  mapAddressApiError,
  maskCep,
  normalizeUf,
  saveDeliveryDraft,
  validateAddress,
  BR_STATES,
} from "./address";

const valid = { recipientName: "Maria Silva", postalCode: "85851-000", street: "Av. Brasil", number: "100", complement: "", neighborhood: "Centro", city: "Foz do Iguaçu", state: "PR" };

describe("maskCep / formatCep", () => {
  it("masks while typing and drops junk", () => {
    expect(maskCep("")).toBe("");
    expect(maskCep("858")).toBe("858");
    expect(maskCep("85851")).toBe("85851");
    expect(maskCep("858510")).toBe("85851-0");
    expect(maskCep("85851000")).toBe("85851-000");
    expect(maskCep("85851-000")).toBe("85851-000");
    expect(maskCep("85.851-000123")).toBe("85851-000");
    expect(maskCep("abc")).toBe("");
  });

  it("formats stored CEPs and leaves odd values alone", () => {
    expect(formatCep("85851000")).toBe("85851-000");
    expect(formatCep("85851-000")).toBe("85851-000");
    expect(formatCep("123")).toBe("123");
  });
});

describe("UF", () => {
  it("lists the 27 units and normalizes input", () => {
    expect(BR_STATES).toHaveLength(27);
    expect(normalizeUf(" pr ")).toBe("PR");
    expect(normalizeUf("XX")).toBeNull();
    expect(normalizeUf("")).toBeNull();
    expect(normalizeUf("PRR")).toBeNull();
  });
});

describe("validateAddress", () => {
  it("normalizes a valid address (CEP digits only, UF uppercase, empty complement -> null)", () => {
    expect(validateAddress({ ...valid, state: "pr", street: "  Av.   Brasil " })).toEqual({
      ok: true,
      value: { recipientName: "Maria Silva", postalCode: "85851000", street: "Av. Brasil", number: "100", complement: null, neighborhood: "Centro", city: "Foz do Iguaçu", state: "PR" },
    });
    const withComplement = validateAddress({ ...valid, complement: " Apto 12 " });
    expect(withComplement.ok && withComplement.value.complement).toBe("Apto 12");
  });

  it("flags every missing field at once", () => {
    const result = validateAddress(emptyAddress());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(["city", "neighborhood", "number", "postalCode", "recipientName", "state", "street"]);
  });

  it("checks CEP length, UF and the API's length limits", () => {
    expect(validateAddress({ ...valid, postalCode: "8585-000" })).toMatchObject({ ok: false, errors: { postalCode: expect.any(String) } });
    expect(validateAddress({ ...valid, state: "ZZ" })).toMatchObject({ ok: false, errors: { state: expect.any(String) } });
    expect(validateAddress({ ...valid, recipientName: "A" })).toMatchObject({ ok: false, errors: { recipientName: expect.any(String) } });
    expect(validateAddress({ ...valid, recipientName: "A".repeat(121) })).toMatchObject({ ok: false, errors: { recipientName: expect.any(String) } });
    expect(validateAddress({ ...valid, street: "x".repeat(161) }).ok).toBe(false);
    expect(validateAddress({ ...valid, number: "1".repeat(21) }).ok).toBe(false);
    expect(validateAddress({ ...valid, neighborhood: "x".repeat(81) }).ok).toBe(false);
    expect(validateAddress({ ...valid, city: "x".repeat(81) }).ok).toBe(false);
    expect(validateAddress({ ...valid, complement: "x".repeat(81) })).toMatchObject({ ok: false, errors: { complement: expect.any(String) } });
    expect(validateAddress({ ...valid, recipientName: "A".repeat(120), street: "x".repeat(160) }).ok).toBe(true);
  });
});

describe("mapAddressApiError", () => {
  it("maps the API's field-naming messages to pt-BR field errors", () => {
    expect(mapAddressApiError("shippingAddress.postalCode must have 8 digits (CEP)")).toEqual({ postalCode: expect.stringMatching(/CEP/) });
    expect(mapAddressApiError("shippingAddress.state must be a Brazilian state code (UF)")).toEqual({ state: expect.stringMatching(/UF/) });
    expect(mapAddressApiError("shippingAddress.recipientName must have between 2 and 120 characters")).toHaveProperty("recipientName");
  });

  it("handles several fields in zod's joined format", () => {
    const errors = mapAddressApiError("shippingAddress.street: Invalid input: expected string, received undefined; shippingAddress.city: Invalid input");
    expect(Object.keys(errors ?? {}).sort()).toEqual(["city", "street"]);
  });

  it("returns null for other errors, and never echoes the English text", () => {
    expect(mapAddressApiError("provide a phone or an email")).toBeNull();
    expect(mapAddressApiError("items[0].quantity must be a positive integer")).toBeNull();
    expect(mapAddressApiError("shippingAddress.hacker must be nice")).toBeNull();
    for (const message of Object.values(mapAddressApiError("shippingAddress.number must have between 1 and 20 characters") ?? {})) expect(message).not.toMatch(/must/);
  });

  it("finds the first field in form order", () => {
    expect(firstAddressError({ state: "x", city: "y" })).toBe("city");
    expect(firstAddressError({})).toBeUndefined();
  });
});

describe("delivery draft storage", () => {
  const draft = { method: "ship" as const, address: { ...emptyAddress(), street: "Av. Brasil", postalCode: "85851-000" } };

  it("round-trips per store and clears", () => {
    const storage = memoryStorage();
    expect(saveDeliveryDraft(storage, "acme", draft)).toBe(true);
    expect(loadDeliveryDraft(storage, "acme")).toEqual(draft);
    expect(loadDeliveryDraft(storage, "other")).toBeNull();
    clearDeliveryDraft(storage, "acme");
    expect(loadDeliveryDraft(storage, "acme")).toBeNull();
  });

  it("survives corrupt, tampered or unavailable storage", () => {
    const storage = memoryStorage();
    for (const raw of ["{broken", "null", "42", JSON.stringify({ method: "teleport", address: {} })]) {
      storage.setItem(addressDraftKey("acme"), raw);
      expect(loadDeliveryDraft(storage, "acme")).toBeNull();
    }
    storage.setItem(addressDraftKey("acme"), JSON.stringify({ method: "pickup", address: { street: 42, city: "x".repeat(500), evil: "<script>" } }));
    const loaded = loadDeliveryDraft(storage, "acme");
    expect(loaded?.method).toBe("pickup");
    expect(loaded?.address.street).toBe("");
    expect(loaded?.address.city).toHaveLength(200);
    expect(loaded?.address).not.toHaveProperty("evil");
    expect(loadDeliveryDraft(null, "acme")).toBeNull();
    expect(saveDeliveryDraft(null, "acme", draft)).toBe(false);
  });
});

describe("applyCepAnswer (CEP autofill)", () => {
  const paulista = { street: "Avenida Paulista", neighborhood: "Bela Vista", city: "São Paulo", state: "SP" };
  const cityWide = { street: null, neighborhood: null, city: "Foz do Iguaçu", state: "pr" };

  it("fills the empty fields and asks to focus the number while it is empty", () => {
    const result = applyCepAnswer({ ...emptyAddress(), postalCode: "01310-100" }, paulista);
    expect(result.address).toMatchObject(paulista);
    expect(result.filled).toEqual(["street", "neighborhood", "city", "state"]);
    expect(result.autofill).toEqual(paulista);
    expect(result.focusNumber).toBe(true);
    expect(applyCepAnswer({ ...emptyAddress(), number: "12" }, paulista).focusNumber).toBe(false);
  });

  it("never overwrites what the buyer typed (e.g. a draft)", () => {
    const typed = { ...emptyAddress(), street: "Rua Minha", city: "Cidade Minha" };
    const result = applyCepAnswer(typed, paulista);
    expect(result.address).toMatchObject({ street: "Rua Minha", city: "Cidade Minha", neighborhood: "Bela Vista", state: "SP" });
    expect(result.filled).toEqual(["neighborhood", "state"]);
    expect(result.autofill).toEqual({ neighborhood: "Bela Vista", state: "SP" });
  });

  it("on a new CEP, replaces every autofilled field and clears those the new CEP has no value for", () => {
    const first = applyCepAnswer(emptyAddress(), paulista);
    const second = applyCepAnswer(first.address, cityWide, first.autofill);
    // No "Bela Vista" left next to the new city
    expect(second.address).toMatchObject({ street: "", neighborhood: "", city: "Foz do Iguaçu", state: "PR" });
    expect(second.autofill).toEqual({ city: "Foz do Iguaçu", state: "PR" });
    // Once cleared, the next CEP fills them again
    expect(applyCepAnswer(second.address, paulista, second.autofill).address).toMatchObject(paulista);
  });

  it("keeps an autofilled field the buyer edited afterwards, even when the new CEP has no value for it", () => {
    const first = applyCepAnswer(emptyAddress(), paulista);
    const edited = { ...first.address, neighborhood: "Bela Vista (fundos)" };
    const second = applyCepAnswer(edited, cityWide, first.autofill);
    expect(second.address).toMatchObject({ street: "", neighborhood: "Bela Vista (fundos)", city: "Foz do Iguaçu", state: "PR" });
    expect(second.autofill).not.toHaveProperty("neighborhood");
  });

  it("ignores an invalid UF and trims the answer", () => {
    const result = applyCepAnswer(emptyAddress(), { street: "  Rua A  ", neighborhood: " ", city: " Foz ", state: "XX" });
    expect(result.address).toMatchObject({ street: "Rua A", neighborhood: "", city: "Foz", state: "" });
    expect(result.filled).toEqual(["street", "city"]);
  });
});
