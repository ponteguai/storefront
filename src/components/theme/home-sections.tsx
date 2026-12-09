import { Mail, MessageCircle } from "lucide-react";
import { ProductGrid } from "@/components/store/product-card";
import { buttonClass } from "@/components/ui/button";
import type { HomeSection } from "@/lib/theme/sections";
import type { StoreTheme } from "@/lib/theme/schema";
import type { StoreContext } from "@/lib/tenancy/store-href";
import { CATALOG_ANCHOR } from "./hero";

const SECTION = "mt-[var(--sf-section)]";

/** The theme's home sections, in order. Every text is rendered as plain text (React escapes it). */
export function HomeSections({ sections, ctx, theme }: { sections: HomeSection[]; ctx: StoreContext; theme: StoreTheme }) {
  return (
    <>
      {sections.map((section) => {
        switch (section.key) {
          case "featured":
            return (
              <section key="featured" aria-labelledby="sec-destaques" className={SECTION} data-section="featured">
                <div className="flex items-end justify-between gap-3">
                  <h2 id="sec-destaques" className="font-heading text-2xl font-bold text-gray-950">
                    Destaques
                  </h2>
                  <a href={CATALOG_ANCHOR} className="inline-flex min-h-11 items-center font-medium text-brand-text underline">
                    Ver todos
                  </a>
                </div>
                <ProductGrid products={section.products} ctx={ctx} card={theme.layout.card} grid={theme.layout.grid} />
              </section>
            );
          case "about":
            return (
              <section key="about" aria-labelledby="sec-sobre" className={SECTION} data-section="about">
                <h2 id="sec-sobre" className="font-heading text-2xl font-bold text-gray-950">
                  Sobre a loja
                </h2>
                <p className="mt-3 max-w-prose whitespace-pre-line text-gray-700">{section.text}</p>
              </section>
            );
          case "benefits":
            return (
              <section key="benefits" aria-label="Diferenciais da loja" className={SECTION} data-section="benefits">
                <ul className="grid gap-[var(--sf-gap)] sm:grid-cols-2 lg:grid-cols-4">
                  {section.items.map((item, index) => (
                    <li key={index} className="rounded-xl border border-gray-200 bg-white p-[calc(var(--sf-pad)+0.5rem)]">
                      <h3 className="font-heading text-base font-semibold text-gray-950">{item.title}</h3>
                      {item.text ? <p className="mt-1 text-sm text-gray-700">{item.text}</p> : null}
                    </li>
                  ))}
                </ul>
              </section>
            );
          case "contact":
            return (
              <section key="contact" aria-labelledby="sec-contato" className={SECTION} data-section="contact">
                <h2 id="sec-contato" className="font-heading text-2xl font-bold text-gray-950">
                  Fale com a loja
                </h2>
                <div className="mt-3 flex flex-wrap gap-3">
                  {section.whatsapp ? (
                    <a href={section.whatsapp} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: "primary" })}>
                      <MessageCircle aria-hidden className="size-4" />
                      WhatsApp<span className="sr-only"> (abre em uma nova aba)</span>
                    </a>
                  ) : null}
                  {section.mailto ? (
                    <a href={section.mailto} className={buttonClass({ variant: "secondary" })}>
                      <Mail aria-hidden className="size-4" />
                      {section.email}
                    </a>
                  ) : null}
                </div>
              </section>
            );
        }
      })}
    </>
  );
}
