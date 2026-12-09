import { addressFieldId, firstAddressError } from "./address";
import type { CheckoutFormErrors } from "./validate";

export const CHECKOUT_ERROR_ID = "checkout-form-error";

/** DOM id of the first invalid field, in the order the form shows them (null when no field is to blame). */
export function firstInvalidFieldId(errors: CheckoutFormErrors): string | null {
  if (errors.name) return "checkout-name";
  if (errors.email || errors.contact) return "checkout-email";
  if (errors.phone) return "checkout-phone";
  const address = errors.address ? firstAddressError(errors.address) : undefined;
  if (address) return addressFieldId(address);
  if (errors.notes) return "checkout-notes";
  return null;
}

/** The subset of a DOM element needed to decide whether it can take focus. */
export interface FocusTarget {
  disabled?: boolean;
  closest?(selector: string): unknown;
  focus(): void;
}

export type FocusResult = "focused" | "disabled" | "missing";

/**
 * Focuses an element by id, but never while it is disabled (directly or through a disabled <fieldset>): browsers ignore
 * `focus()` on disabled controls, which silently lost the focus after a server-side error. "disabled" tells the caller to
 * try again once the form is enabled again.
 */
export function focusById(id: string, doc: { getElementById(id: string): FocusTarget | null }): FocusResult {
  const element = doc.getElementById(id);
  if (!element) return "missing";
  if (element.disabled || element.closest?.("fieldset[disabled]")) return "disabled";
  element.focus();
  return "focused";
}
