import type { ShippingAddressInput } from "@/lib/api/schemas";
import { safeGet, safeSet, type KeyValueStorage } from "@/lib/cart/storage";

export const BR_STATES: ReadonlyArray<{ uf: string; name: string }> = [
  { uf: "AC", name: "Acre" },
  { uf: "AL", name: "Alagoas" },
  { uf: "AP", name: "Amapá" },
  { uf: "AM", name: "Amazonas" },
  { uf: "BA", name: "Bahia" },
  { uf: "CE", name: "Ceará" },
  { uf: "DF", name: "Distrito Federal" },
  { uf: "ES", name: "Espírito Santo" },
  { uf: "GO", name: "Goiás" },
  { uf: "MA", name: "Maranhão" },
  { uf: "MT", name: "Mato Grosso" },
  { uf: "MS", name: "Mato Grosso do Sul" },
  { uf: "MG", name: "Minas Gerais" },
  { uf: "PA", name: "Pará" },
  { uf: "PB", name: "Paraíba" },
  { uf: "PR", name: "Paraná" },
  { uf: "PE", name: "Pernambuco" },
  { uf: "PI", name: "Piauí" },
  { uf: "RJ", name: "Rio de Janeiro" },
  { uf: "RN", name: "Rio Grande do Norte" },
  { uf: "RS", name: "Rio Grande do Sul" },
  { uf: "RO", name: "Rondônia" },
  { uf: "RR", name: "Roraima" },
  { uf: "SC", name: "Santa Catarina" },
  { uf: "SP", name: "São Paulo" },
  { uf: "SE", name: "Sergipe" },
  { uf: "TO", name: "Tocantins" },
];

const UFS = new Set(BR_STATES.map((state) => state.uf));

export const ADDRESS_FIELDS = ["recipientName", "postalCode", "street", "number", "complement", "neighborhood", "city", "state"] as const;
export type AddressField = (typeof ADDRESS_FIELDS)[number];

export type AddressFormValues = Record<AddressField, string>;
export type AddressErrors = Partial<Record<AddressField, string>>;

export const emptyAddress = (): AddressFormValues => ({
  recipientName: "",
  postalCode: "",
  street: "",
  number: "",
  complement: "",
  neighborhood: "",
  city: "",
  state: "",
});

/** "12345678" -> "12345-678" while typing; anything but digits is dropped, at most 8 digits are kept. */
export function maskCep(input: string): string {
  const digits = input.replace(/\D/g, "").slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

/** Display form of a stored CEP (8 digits) or the raw value when it does not look like one. */
export function formatCep(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.length === 8 ? maskCep(digits) : value;
}

/** Returns a valid UF (uppercase) or null. */
export function normalizeUf(value: string): string | null {
  const uf = value.trim().toUpperCase();
  return UFS.has(uf) ? uf : null;
}

/** The fields a CEP lookup can fill (the buyer always types the number and the complement). */
export const CEP_FIELDS = ["street", "neighborhood", "city", "state"] as const;
export type CepField = (typeof CEP_FIELDS)[number];
/** What the last lookup wrote into each field, to tell it apart from what the buyer typed. */
export type CepAutofill = Partial<Record<CepField, string>>;

export interface CepAnswer {
  street: string | null;
  neighborhood: string | null;
  city: string;
  state: string;
}

/**
 * Fills street, neighborhood, city and UF from a CEP lookup, but only fields that are empty or still hold what an earlier
 * lookup wrote: anything the buyer typed is kept. `focusNumber` tells whether the number is still to be typed.
 */
export function applyCepAnswer(
  address: AddressFormValues,
  answer: CepAnswer,
  previous: CepAutofill = {},
): { address: AddressFormValues; autofill: CepAutofill; filled: CepField[]; focusNumber: boolean } {
  const next = { ...address };
  const autofill: CepAutofill = {};
  const filled: CepField[] = [];
  const found: Record<CepField, string> = {
    street: answer.street?.trim().slice(0, LIMITS.street[1]) ?? "",
    neighborhood: answer.neighborhood?.trim().slice(0, LIMITS.neighborhood[1]) ?? "",
    city: answer.city.trim().slice(0, LIMITS.city[1]),
    state: normalizeUf(answer.state) ?? "",
  };
  for (const field of CEP_FIELDS) {
    const current = address[field];
    const ours = current !== "" && current === previous[field];
    if (current.trim() !== "" && !ours) continue;
    // A CEP that covers a whole city has no street: clear what an earlier lookup wrote, never what the buyer typed
    next[field] = found[field] || (ours ? "" : current);
    if (found[field]) {
      autofill[field] = found[field];
      filled.push(field);
    }
  }
  return { address: next, autofill, filled, focusNumber: next.number.trim() === "" };
}

/** Limits mirror the platform API (shipping-address.ts). */
const LIMITS = { recipientName: [2, 120], street: [1, 160], number: [1, 20], neighborhood: [1, 80], city: [1, 80] } as const;
const MAX_COMPLEMENT = 80;

const REQUIRED_MESSAGES: Record<Exclude<AddressField, "complement" | "postalCode" | "state">, string> = {
  recipientName: "Informe o nome de quem vai receber.",
  street: "Informe a rua ou avenida.",
  number: "Informe o número (ou S/N).",
  neighborhood: "Informe o bairro.",
  city: "Informe a cidade.",
};

export function validateAddress(values: AddressFormValues): { ok: true; value: ShippingAddressInput } | { ok: false; errors: AddressErrors } {
  const errors: AddressErrors = {};
  const text = (field: keyof typeof LIMITS): string => {
    const value = values[field].trim().replace(/\s+/g, " ");
    const [min, max] = LIMITS[field];
    if (value.length < min) errors[field] = REQUIRED_MESSAGES[field];
    else if (value.length > max) errors[field] = `Use no máximo ${max} caracteres.`;
    return value;
  };

  const recipientName = text("recipientName");
  const street = text("street");
  const number = text("number");
  const neighborhood = text("neighborhood");
  const city = text("city");

  const postalCode = values.postalCode.replace(/\D/g, "");
  if (postalCode.length !== 8) errors.postalCode = "Informe o CEP com 8 dígitos, ex.: 85851-000.";

  const state = normalizeUf(values.state);
  if (!state) errors.state = "Escolha o estado (UF).";

  const complement = values.complement.trim().replace(/\s+/g, " ");
  if (complement.length > MAX_COMPLEMENT) errors.complement = `Use no máximo ${MAX_COMPLEMENT} caracteres.`;

  if (Object.keys(errors).length > 0 || !state) return { ok: false, errors };
  return { ok: true, value: { recipientName, postalCode, street, number, complement: complement || null, neighborhood, city, state } };
}

const API_FIELD_MESSAGES: Record<AddressField, string> = {
  recipientName: "Confira o nome de quem vai receber (2 a 120 caracteres).",
  postalCode: "Confira o CEP: são 8 dígitos.",
  street: "Confira a rua ou avenida.",
  number: "Confira o número.",
  complement: "Confira o complemento (até 80 caracteres).",
  neighborhood: "Confira o bairro.",
  city: "Confira a cidade.",
  state: "Escolha um estado (UF) válido.",
};

/**
 * Turns the API's validation message(s) (`shippingAddress.postalCode must have 8 digits (CEP)`, possibly several joined
 * by "; ") into pt-BR field errors. Null when the message is not about the address.
 */
export function mapAddressApiError(message: string): AddressErrors | null {
  const errors: AddressErrors = {};
  for (const match of message.matchAll(/shippingAddress\.([A-Za-z]+)/g)) {
    const field = match[1] as AddressField | undefined;
    if (field && (ADDRESS_FIELDS as readonly string[]).includes(field)) errors[field] = API_FIELD_MESSAGES[field];
  }
  return Object.keys(errors).length > 0 ? errors : null;
}

/** First field (in form order) that has an error. */
export const firstAddressError = (errors: AddressErrors): AddressField | undefined => ADDRESS_FIELDS.find((field) => errors[field]);

export type DeliveryMethod = "ship" | "pickup";

export interface DeliveryDraft {
  method: DeliveryMethod;
  address: AddressFormValues;
}

export const addressDraftKey = (slug: string): string => `sf:address:${slug}`;

/** DOM id of an address input (also used to move focus to it). */
export const addressFieldId = (field: AddressField): string => `checkout-addr-${field}`;

const MAX_DRAFT_FIELD = 200;

/** Reads the saved draft; corrupt or tampered storage yields null. Values are only ever used as form text. */
export function loadDeliveryDraft(storage: KeyValueStorage | null, slug: string): DeliveryDraft | null {
  const raw = safeGet(storage, addressDraftKey(slug));
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const { method, address } = parsed as Record<string, unknown>;
    if (method !== "ship" && method !== "pickup") return null;
    const source = typeof address === "object" && address !== null ? (address as Record<string, unknown>) : {};
    const values = emptyAddress();
    for (const field of ADDRESS_FIELDS) {
      const value = source[field];
      if (typeof value === "string") values[field] = value.slice(0, MAX_DRAFT_FIELD);
    }
    return { method, address: values };
  } catch {
    return null;
  }
}

export function saveDeliveryDraft(storage: KeyValueStorage | null, slug: string, draft: DeliveryDraft): boolean {
  return safeSet(storage, addressDraftKey(slug), JSON.stringify(draft));
}

export function clearDeliveryDraft(storage: KeyValueStorage | null, slug: string): void {
  safeSet(storage, addressDraftKey(slug), null);
}
