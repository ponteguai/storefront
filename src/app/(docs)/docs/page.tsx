import type { Metadata } from "next";
import Link from "next/link";
import { docHref, getDoc, loadDocs } from "@/docs/lib/content";
import { NAV } from "@/docs/lib/nav";

export const metadata: Metadata = { title: "Documentation", alternates: { canonical: "/docs" } };

export default function DocsIndex() {
  const docs = loadDocs();
  return (
    <main className="max-w-4xl py-10">
      <h1 className="text-3xl font-bold">Documentation</h1>
      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        {NAV.map((section) => (
          <section key={section.title} aria-label={section.title}>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{section.title}</h2>
            <ul className="space-y-2">
              {section.pages.map((slug) => {
                const doc = getDoc(slug.split("/"), docs);
                if (!doc) return null;
                return (
                  <li key={slug}>
                    <Link href={docHref(doc.slug)} className="font-medium text-sky-700 hover:underline dark:text-sky-400">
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
