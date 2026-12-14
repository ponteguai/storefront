import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/(docs)/sitemap";
import { Footer } from "@/docs/components/footer";
import { PrivacyDocument, privacySections } from "@/docs/legal/privacy";
import { TermsDocument, termsSections } from "@/docs/legal/terms";
import { LEGAL_COMPANY_NAME, LEGAL_LAST_UPDATED, LEGAL_PRIVACY_EMAIL, formatLegalDate } from "@/lib/legal/config";
import { platformLegalHref } from "@/lib/legal/links";

describe("formatLegalDate", () => {
  it("writes the date in Portuguese", () => {
    expect(formatLegalDate("2026-12-12")).toBe("12 de dezembro de 2026");
    expect(formatLegalDate("2027-03-01")).toBe("1 de março de 2027");
  });
});

describe("platformLegalHref", () => {
  it("is relative in path mode, where the store shares the platform host", () => {
    expect(platformLegalHref("path", "privacidade", "ponteguai.com.br")).toBe("/privacidade");
    expect(platformLegalHref("path", "termos", null)).toBe("/termos");
  });

  it("is absolute on a custom domain: the platform domain, or the site URL in development", () => {
    expect(platformLegalHref("custom_domain", "privacidade", "ponteguai.com.br")).toBe("https://ponteguai.com.br/privacidade");
    expect(platformLegalHref("custom_domain", "termos", null, "http://localhost:3002")).toBe("http://localhost:3002/termos");
  });
});

const documents = [
  { name: "privacidade", render: () => renderToStaticMarkup(<PrivacyDocument />), sections: privacySections },
  { name: "termos", render: () => renderToStaticMarkup(<TermsDocument />), sections: termsSections },
];

describe.each(documents)("página $name", ({ render, sections }) => {
  it("has a last-updated line, a table of contents and one heading per section, all linked", () => {
    const html = render();
    expect(html).toMatch(new RegExp(`Última atualização: <time datetime="${LEGAL_LAST_UPDATED}">${formatLegalDate(LEGAL_LAST_UPDATED)}</time>`, "i"));
    expect(html).toContain('<nav aria-labelledby="indice"');
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    const list = sections();
    expect(new Set(list.map((section) => section.id)).size).toBe(list.length);
    for (const section of list) {
      expect(html, section.id).toContain(`<a href="#${section.id}"`);
      expect(html, section.id).toContain(`<h2 id="${section.id}"`);
    }
  });

  it("names the company and the privacy contact, and no other company data", () => {
    const html = render();
    expect(html).toContain(`<strong>${LEGAL_COMPANY_NAME}</strong>`);
    expect(html).toContain(`href="mailto:${LEGAL_PRIVACY_EMAIL}"`);
    expect(LEGAL_PRIVACY_EMAIL).toBe("privacidade@ponteguai.com.br");
    expect(html).not.toContain("CNPJ");
    expect(html).not.toContain("com sede em");
  });

  it("points to the other legal page", () => {
    expect(render()).toMatch(/href="\/(termos|privacidade)"/);
  });
});

describe("Política de Privacidade", () => {
  const html = renderToStaticMarkup(<PrivacyDocument />);

  it("covers the required topics", () => {
    for (const text of [
      "controladora",
      "operadora",
      "Clerk",
      "Stripe",
      "Pagar.me",
      "Vercel AI Gateway",
      "não usamos dados de clientes para treinar modelos",
      "Transferência internacional",
      "Registro de atividade",
      "art. 18",
      "Encarregado",
      "ANPD",
      "Crianças",
    ]) {
      expect(html, text).toContain(text);
    }
  });

  it("tells buyers to ask the store and tells the store where the self-service tools are", () => {
    expect(html).toContain("Peça diretamente à <strong>loja</strong>");
    expect(html).toContain("página de cada cliente (menu Clientes)");
  });
});

describe("Termos de Uso", () => {
  it("covers the required topics", () => {
    const html = renderToStaticMarkup(<TermsDocument />);
    for (const text of ["taxa sobre vendas", "opt-in", "não é a API oficial do WhatsApp", "podem errar", "SLA", "irreversível", "Limitação de responsabilidade", "Propriedade intelectual"]) {
      expect(html, text).toContain(text);
    }
  });

  it("names the governing law and does not elect a court", () => {
    const html = renderToStaticMarkup(<TermsDocument />);
    expect(html).toContain("leis da República Federativa do Brasil");
    expect(html).not.toContain("Fica eleito");
  });
});

describe("links to the legal pages", () => {
  it("the documentation footer links both", () => {
    const html = renderToStaticMarkup(<Footer />);
    expect(html).toContain('href="/privacidade"');
    expect(html).toContain('href="/termos"');
  });

  it("the sitemap lists both", () => {
    const urls = sitemap().map((entry) => new URL(entry.url).pathname);
    expect(urls).toEqual(expect.arrayContaining(["/privacidade", "/termos"]));
  });
});
