import type { Metadata } from "next";
import Link from "next/link";
import { getDoc, loadManual, manualHref } from "@/docs/lib/content";
import { MANUAL_NAV } from "@/docs/lib/nav";

export const metadata: Metadata = {
  title: "Manual do lojista",
  alternates: { canonical: "/manual" },
  description: "Manual em português para donos de loja e suas equipes: catálogo, pedidos, envios, pagamentos, WhatsApp, domínio, equipe e assinatura.",
};

export default function ManualIndex() {
  const docs = loadManual();
  return (
    <main className="max-w-4xl py-10">
      <h1 className="text-3xl font-bold">Manual do lojista</h1>
      <p className="mt-3 max-w-2xl text-lg text-slate-600 dark:text-slate-400">
        Guia passo a passo para quem vende com a Ponteguai e para a equipe da loja. Não é preciso saber programar. Se você é desenvolvedor, veja a{" "}
        <Link lang="en" href="/docs/getting-started" className="text-sky-700 underline dark:text-sky-400">
          documentação para desenvolvedores (inglês)
        </Link>
        .
      </p>
      <p className="mt-4">
        <Link href={manualHref(["primeiros-passos"])} className="inline-block rounded-md bg-sky-700 px-4 py-2 font-medium text-white hover:bg-sky-800">
          Começar pelos primeiros passos
        </Link>{" "}
        <Link href={manualHref(["checklist-de-lancamento"])} className="ml-2 inline-block rounded-md border border-slate-300 px-4 py-2 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
          Checklist de lançamento
        </Link>
      </p>
      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        {MANUAL_NAV.map((section) => (
          <section key={section.title} aria-label={section.title}>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{section.title}</h2>
            <ul className="space-y-2">
              {section.pages.map((slug) => {
                const doc = getDoc(slug.split("/"), docs);
                if (!doc) return null;
                return (
                  <li key={slug}>
                    <Link href={manualHref(doc.slug)} className="font-medium text-sky-700 hover:underline dark:text-sky-400">
                      {doc.title}
                    </Link>
                    <p className="text-sm text-slate-600 dark:text-slate-400">{doc.description}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
