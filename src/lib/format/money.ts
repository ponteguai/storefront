const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** Integer centavos of BRL -> "R$ 129,90". Anything that is not a safe integer renders as an em dash. */
export function formatBRL(cents: number): string {
  if (!Number.isSafeInteger(cents)) return "—";
  return brl.format(cents / 100);
}

/** Centavos as the decimal string schema.org expects ("129.90"). */
export function centsToDecimal(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** "2026-12-24" -> "24/12/2026" (no Date involved: a date-only value must not shift with the time zone). */
export function formatDateOnly(value: string | null | undefined): string | null {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  return match ? `${match[3]}/${match[2]}/${match[1]}` : null;
}

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

export function formatDateTime(value: string): string | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : dateTime.format(date);
}

export const pluralize = (count: number, singular: string, plural: string): string => (count === 1 ? singular : plural);
