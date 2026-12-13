import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/(docs)/sitemap";
import { Footer } from "@/docs/components/footer";
import { PrivacyDocument, privacySections } from "@/docs/legal/privacy";
import { TermsDocument, termsSections } from "@/docs/legal/terms";
import { DEFAULT_COMPANY_NAME, DEFAULT_JURISDICTION, LEGAL_LAST_UPDATED, formatLegalDate, readLegalConfig, type LegalConfig } from "@/lib/legal/config";
import { platformLegalHref } from "@/lib/legal/links";

const base: LegalConfig = readLegalConfig({});
const full: LegalConfig = readLegalConfig({
  LEGAL_COMPANY_NAME: "Acme Tecnologia Ltda",
  LEGAL_COMPANY_CNPJ: "12.345.678/0001-90",
  LEGAL_COMPANY_ADDRESS: "Rua das Flores, 100, Foz do Iguaçu/PR",
  LEGAL_PRIVACY_EMAIL: "privacidade@acme.com.br",
  LEGAL_JURISDICTION: "foro da comarca de Foz do Iguaçu/PR",
});

describe("readLegalConfig", () => {
  it("defaults to the Ponteguai name and the generic jurisdiction, with every optional field empty", () => {
    expect(base).toEqual({ companyName: DEFAULT_COMPANY_NAME, companyCnpj: null, companyAddress: null, privacyEmail: null, jurisdiction: DEFAULT_JURISDICTION });
    expect(readLegalConfig({ LEGAL_COMPANY_NAME: "  ", LEGAL_PRIVACY_EMAIL: "" })).toEqual(base);
  });

  it("trims values, collapses line breaks and ignores a privacy e-mail that is not an address", () => {
    const config = readLegalConfig({ LEGAL_COMPANY_NAME: "  Acme \n Ltda ", LEGAL_PRIVACY_EMAIL: "isto não é e-mail" });
    expect(config.companyName).toBe("Acme Ltda");
    expect(config.privacyEmail).toBeNull();
    expect(readLegalConfig({ LEGAL_PRIVACY_EMAIL: " DPO@acme.com.br " }).privacyEmail).toBe("DPO@acme.com.br");
  });
});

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
  { name: "privacidade", render: (config: LegalConfig) => renderToStaticMarkup(<PrivacyDocument config={config} />), sections: privacySections },
  { name: "termos", render: (config: LegalConfig) => renderToStaticMarkup(<TermsDocument config={config} />), sections: termsSections },
];

describe.each(documents)("página $name", ({ render, sections }) => {
  it("has a last-updated line, a table of contents and one heading per section, all linked", () => {
    const html = render(base);
    expect(html).toMatch(new RegExp(`Última atualização: <time datetime="${LEGAL_LAST_UPDATED}">${formatLegalDate(LEGAL_LAST_UPDATED)}</time>`, "i"));
    expect(html).toContain('<nav aria-labelledby="indice"');
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    const list = sections(base);
    expect(new Set(list.map((section) => section.id)).size).toBe(list.length);
    for (const section of list) {
      expect(html, section.id).toContain(`<a href="#${section.id}"`);
      expect(html, section.id).toContain(`<h2 id="${section.id}"`);
    }
  });

  it("shows optional company data only when configured", () => {
    const plain = render(base);
    expect(plain).not.toContain("CNPJ");
    expect(plain).not.toContain("mailto:");
    expect(plain).toContain(`<strong>${DEFAULT_COMPANY_NAME}</strong>`);

    const html = render(full);
    expect(html).toContain("Acme Tecnologia Ltda");
    expect(html).toContain("CNPJ sob o nº 12.345.678/0001-90");
    expect(html).toContain("com sede em Rua das Flores, 100, Foz do Iguaçu/PR");
    expect(html).toContain('href="mailto:privacidade@acme.com.br"');
  });

  it("points to the other legal page and to the platform contact when no e-mail is configured", () => {
    const html = render(base);
    expect(html).toMatch(/href="\/(termos|privacidade)"/);
    expect(html).toContain("o canal de contato indicado no painel e no site da Ponteguai");
  });
});

describe("Política de Privacidade", () => {
  const html = renderToStaticMarkup(<PrivacyDocument config={full} />);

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
    const html = renderToStaticMarkup(<TermsDocument config={base} />);
    for (const text of ["taxa sobre vendas", "opt-in", "não é a API oficial do WhatsApp", "podem errar", "SLA", "irreversível", "Limitação de responsabilidade", "Propriedade intelectual"]) {
      expect(html, text).toContain(text);
    }
  });

  it("elects the configured court, or the generic one", () => {
    expect(renderToStaticMarkup(<TermsDocument config={base} />)).toContain(`<strong>${DEFAULT_JURISDICTION}</strong>`);
    expect(renderToStaticMarkup(<TermsDocument config={full} />)).toContain("<strong>foro da comarca de Foz do Iguaçu/PR</strong>");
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
