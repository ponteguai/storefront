import type { ShippingAddressInput } from "@/lib/api/schemas";
import { checkBrPhone, isValidEmail } from "@/lib/format/phone";
import { validateAddress, type AddressErrors, type AddressFormValues, type DeliveryMethod } from "./address";

export const MAX_NOTES = 1000;
export const MAX_NAME = 120;

export interface CheckoutFormValues {
  name: string;
  email: string;
  phone: string;
  notes: string;
  delivery: DeliveryMethod;
  /** An empty `recipientName` with `recipientCustom: false` means "same person as the buyer". */
  address: AddressFormValues;
  recipientCustom: boolean;
}

export type CheckoutFormErrors = Partial<Record<"name" | "email" | "phone" | "notes" | "contact", string>> & { address?: AddressErrors };

export interface ValidCheckoutCustomer {
  customer: { name: string; email?: string; phone?: string };
  notes?: string;
  /** Absent for pickup. */
  shippingAddress?: ShippingAddressInput;
}

export function validateCheckoutForm(values: CheckoutFormValues):
  | { ok: true; value: ValidCheckoutCustomer }
  | { ok: false; errors: CheckoutFormErrors } {
  const errors: CheckoutFormErrors = {};
  const name = values.name.trim();
  const email = values.email.trim();
  const phone = values.phone.trim();
  const notes = values.notes.trim();

  if (name.length < 2) errors.name = "Informe seu nome completo.";
  else if (name.length > MAX_NAME) errors.name = `O nome pode ter no máximo ${MAX_NAME} caracteres.`;

  if (!email && !phone) errors.contact = "Informe um e-mail ou um telefone para contato.";

  if (email && !isValidEmail(email)) errors.email = "Informe um e-mail válido, ex.: nome@exemplo.com.br.";

  const phoneCheck = phone ? checkBrPhone(phone) : null;
  if (phoneCheck && !phoneCheck.valid) errors.phone = phoneCheck.reason;

  if (notes.length > MAX_NOTES) errors.notes = `As observações podem ter no máximo ${MAX_NOTES} caracteres.`;

  let shippingAddress: ShippingAddressInput | undefined;
  if (values.delivery === "ship") {
    const address = validateAddress({ ...values.address, recipientName: values.recipientCustom ? values.address.recipientName : name });
    if (address.ok) shippingAddress = address.value;
    else errors.address = address.errors;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      customer: {
        name,
        ...(email ? { email } : {}),
        ...(phoneCheck?.valid ? { phone: phoneCheck.api } : {}),
      },
      ...(notes ? { notes } : {}),
      ...(shippingAddress ? { shippingAddress } : {}),
    },
  };
}
