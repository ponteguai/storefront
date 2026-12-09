import { describe, expect, it, vi } from "vitest";
import { CHECKOUT_ERROR_ID, firstInvalidFieldId, focusById, type FocusTarget } from "./focus";

function fakeDocument(elements: Record<string, Partial<FocusTarget> & { insideDisabledFieldset?: boolean }>) {
  const focus = vi.fn();
  const doc = {
    getElementById: (id: string): FocusTarget | null => {
      const element = elements[id];
      if (!element) return null;
      return {
        disabled: element.disabled,
        closest: (selector: string) => (selector === "fieldset[disabled]" && element.insideDisabledFieldset ? {} : null),
        focus: () => focus(id),
      };
    },
  };
  return { doc, focus };
}

describe("focusById (regression: focus was lost after a server-side checkout error)", () => {
  it("does NOT call focus() on a control inside a disabled fieldset, and reports it so the caller retries later", () => {
    const { doc, focus } = fakeDocument({ "checkout-addr-postalCode": { insideDisabledFieldset: true } });
    expect(focusById("checkout-addr-postalCode", doc)).toBe("disabled");
    expect(focus).not.toHaveBeenCalled();
  });

  it("does not focus a disabled control either", () => {
    const { doc, focus } = fakeDocument({ "checkout-name": { disabled: true } });
    expect(focusById("checkout-name", doc)).toBe("disabled");
    expect(focus).not.toHaveBeenCalled();
  });

  it("focuses once the form is enabled again", () => {
    const elements: Record<string, { insideDisabledFieldset?: boolean }> = { "checkout-addr-postalCode": { insideDisabledFieldset: true } };
    const { doc, focus } = fakeDocument(elements);
    expect(focusById("checkout-addr-postalCode", doc)).toBe("disabled");
    elements["checkout-addr-postalCode"] = { insideDisabledFieldset: false }; // setSubmitting(false) re-enabled the fieldset
    expect(focusById("checkout-addr-postalCode", doc)).toBe("focused");
    expect(focus).toHaveBeenCalledOnce();
    expect(focus).toHaveBeenCalledWith("checkout-addr-postalCode");
  });

  it("reports a missing element instead of throwing", () => {
    expect(focusById("nope", fakeDocument({}).doc)).toBe("missing");
  });
});

describe("firstInvalidFieldId", () => {
  it("follows the order of the form: buyer, contact, address, notes", () => {
    expect(firstInvalidFieldId({ name: "x", email: "y", address: { city: "z" } })).toBe("checkout-name");
    expect(firstInvalidFieldId({ contact: "x", address: { city: "z" } })).toBe("checkout-email");
    expect(firstInvalidFieldId({ email: "x" })).toBe("checkout-email");
    expect(firstInvalidFieldId({ phone: "x", notes: "y" })).toBe("checkout-phone");
    expect(firstInvalidFieldId({ address: { city: "z", street: "w" }, notes: "y" })).toBe("checkout-addr-street");
    expect(firstInvalidFieldId({ notes: "y" })).toBe("checkout-notes");
  });

  it("is null when no field is to blame (the caller falls back to the error summary)", () => {
    expect(firstInvalidFieldId({})).toBeNull();
    expect(CHECKOUT_ERROR_ID).toBe("checkout-form-error");
  });
});
