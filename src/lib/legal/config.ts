/** Who stands behind the platform in the privacy policy and the terms. */
export const LEGAL_COMPANY_NAME = "Ponteguai";

/** Contact for privacy requests (Encarregado) and for the terms. */
export const LEGAL_PRIVACY_EMAIL = "privacidade@ponteguai.com.br";

/** The date the texts were last reviewed (ISO). Change it together with any edit to the policy or the terms. */
export const LEGAL_LAST_UPDATED = "2026-12-14";

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** `2026-12-12` -> `12 de dezembro de 2026` (fixed, independent of the ICU data of the runtime). */
export function formatLegalDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const name = MONTHS[(month ?? 0) - 1];
  if (!year || !day || !name) return iso;
  return `${day} de ${name} de ${year}`;
}
