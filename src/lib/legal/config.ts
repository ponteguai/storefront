/** Who stands behind the platform in the privacy policy and the terms. Read at runtime, never hard-coded. */
export interface LegalConfig {
  companyName: string;
  /** Free text exactly as configured (with or without punctuation). */
  companyCnpj: string | null;
  companyAddress: string | null;
  /** Contact for privacy requests (Encarregado). Null: the pages point to the contact shown in the dashboard and on the site. */
  privacyEmail: string | null;
  /** Court clause of the terms, a phrase that follows "Fica eleito o ...". */
  jurisdiction: string;
}

export const DEFAULT_COMPANY_NAME = "Ponteguai";
export const DEFAULT_JURISDICTION = "foro da comarca da sede da empresa";

/** The date the texts were last reviewed (ISO). Change it together with any edit to the policy or the terms. */
export const LEGAL_LAST_UPDATED = "2026-12-12";

const MAX_LENGTH = 300;
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;

// Whitespace runs (a stray newline in a .env value included) collapse to one space
function clean(value: string | undefined): string | null {
  const text = value?.replace(/\s+/g, " ").trim();
  return text ? text.slice(0, MAX_LENGTH) : null;
}

export function readLegalConfig(env: Record<string, string | undefined> = process.env): LegalConfig {
  const email = clean(env.LEGAL_PRIVACY_EMAIL);
  return {
    companyName: clean(env.LEGAL_COMPANY_NAME) ?? DEFAULT_COMPANY_NAME,
    companyCnpj: clean(env.LEGAL_COMPANY_CNPJ),
    companyAddress: clean(env.LEGAL_COMPANY_ADDRESS),
    // An address that does not look like one is ignored: a broken mailto: in a privacy notice is worse than the fallback
    privacyEmail: email && EMAIL_RE.test(email) ? email : null,
    jurisdiction: clean(env.LEGAL_JURISDICTION) ?? DEFAULT_JURISDICTION,
  };
}

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** `2026-12-12` -> `12 de dezembro de 2026` (fixed, independent of the ICU data of the runtime). */
export function formatLegalDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const name = MONTHS[(month ?? 0) - 1];
  if (!year || !day || !name) return iso;
  return `${day} de ${name} de ${year}`;
}
