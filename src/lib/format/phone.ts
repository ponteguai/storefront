/** Digits only, without the country code when it is +55 and the number is long enough to carry it. */
function nationalDigits(input: string): string {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, "");
  const international = trimmed.startsWith("+") || trimmed.startsWith("00");
  if (digits.startsWith("55") && (digits.length > 11 || (international && digits.length >= 2))) return digits.slice(2);
  if (digits.startsWith("0055")) return digits.slice(4);
  return digits;
}

/**
 * Masks a Brazilian phone while typing: "45999990000" -> "(45) 99999-0000"; landlines get 4+4.
 * Accepts a pasted "+55 ..." prefix. Extra digits beyond 11 are dropped.
 */
export function maskBrPhone(input: string): string {
  const digits = nationalDigits(input).slice(0, 11);
  if (digits.length === 0) return "";
  if (digits.length <= 2) return `(${digits}`;
  const ddd = digits.slice(0, 2);
  const rest = digits.slice(2);
  if (rest.length <= 4) return `(${ddd}) ${rest}`;
  if (digits.length <= 10) return `(${ddd}) ${rest.slice(0, 4)}-${rest.slice(4)}`;
  return `(${ddd}) ${rest.slice(0, 5)}-${rest.slice(5)}`;
}

export type PhoneCheck = { valid: true; e164: string; api: string } | { valid: false; reason: string };

/**
 * Validates a Brazilian number: DDD 11-99, then 9 digits starting with 9 (mobile) or 8 digits starting 2-5 (landline).
 * `api` is the format sent to the platform ("+55 45 99999-0000").
 */
export function checkBrPhone(input: string): PhoneCheck {
  const digits = nationalDigits(input);
  if (digits.length !== 10 && digits.length !== 11) {
    return { valid: false, reason: "Informe o telefone com DDD, ex.: (45) 99999-0000." };
  }
  const ddd = digits.slice(0, 2);
  const subscriber = digits.slice(2);
  if (Number(ddd) < 11 || ddd.endsWith("0")) return { valid: false, reason: "DDD inválido." };
  const mobile = subscriber.length === 9;
  if (mobile && subscriber[0] !== "9") return { valid: false, reason: "Celulares começam com 9 depois do DDD." };
  if (!mobile && !/^[2-5]/.test(subscriber)) return { valid: false, reason: "Número de telefone inválido." };
  const split = subscriber.length - 4;
  return {
    valid: true,
    e164: `+55${digits}`,
    api: `+55 ${ddd} ${subscriber.slice(0, split)}-${subscriber.slice(split)}`,
  };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(value: string): boolean {
  const email = value.trim();
  return email.length <= 254 && EMAIL_RE.test(email);
}

const SAFE_MAILTO_RE = /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

/** `mailto:` link for a store's contact e-mail; null for anything that could smuggle extra headers (`?cc=`, spaces, ...). */
export function mailtoLink(email: string | null | undefined): string | null {
  const value = email?.trim();
  return value && value.length <= 254 && SAFE_MAILTO_RE.test(value) ? `mailto:${value}` : null;
}

/**
 * Builds a `https://wa.me/<digits>` link from a store's free-form contact phone.
 * National numbers (10-11 digits) get the Brazilian +55; numbers already in international form are kept.
 * Returns null when there is no plausible number (wa.me needs 8-15 digits).
 */
export function waLink(phone: string | null | undefined, message?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "").replace(/^00/, "");
  if (digits.length < 8 || digits.length > 15) return null;
  const international = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  const base = `https://wa.me/${international}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
