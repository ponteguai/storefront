import Link from "next/link";
import type { ReactNode } from "react";
import { LEGAL_PAGES, type LegalPage } from "@/lib/legal/links";
import { LEGAL_COMPANY_NAME, LEGAL_LAST_UPDATED, LEGAL_PRIVACY_EMAIL, formatLegalDate } from "@/lib/legal/config";

export interface LegalSection {
  id: string;
  title: string;
  body: ReactNode;
}

/** The company that operates the platform. */
export function CompanyIdentity() {
  return <strong>{LEGAL_COMPANY_NAME}</strong>;
}

/** The privacy contact, as a mailto: link. */
export function PrivacyContact() {
  return <a href={`mailto:${LEGAL_PRIVACY_EMAIL}`}>{LEGAL_PRIVACY_EMAIL}</a>;
}

/** A table that scrolls sideways on small screens without breaking the page, reachable by keyboard. */
export function DataTable({ caption, head, rows }: { caption: string; head: string[]; rows: ReactNode[][] }) {
  return (
    <div role="region" aria-label={caption} tabIndex={0} className="not-prose my-6 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
      <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-slate-50 dark:bg-slate-900">
          <tr>
            {head.map((label) => (
              <th key={label} scope="col" className="px-3 py-2 font-semibold">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-slate-200 align-top dark:border-slate-800">
              {row.map((cell, column) => (
                <td key={column} className={column === 0 ? "px-3 py-2 font-medium" : "px-3 py-2"}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function LegalDocument({ current, title, lead, sections }: { current: LegalPage; title: string; lead: ReactNode; sections: LegalSection[] }) {
  const other = LEGAL_PAGES.find((entry) => entry.page !== current)!;
  return (
    <div lang="pt-BR" className="mx-auto max-w-3xl px-4">
      <main className="py-10">
        <article className="prose prose-slate max-w-none dark:prose-invert prose-headings:font-semibold">
          <h1>{title}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Última atualização: <time dateTime={LEGAL_LAST_UPDATED}>{formatLegalDate(LEGAL_LAST_UPDATED)}</time>
          </p>
          <p className="lead">{lead}</p>

          <nav aria-labelledby="indice" className="not-prose my-8 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
            <h2 id="indice" className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Índice
            </h2>
            <ol className="mt-3 list-inside list-decimal space-y-1 text-sm marker:text-slate-500">
              {sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`} className="text-sky-700 hover:underline dark:text-sky-400">
                    {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          {sections.map((section, index) => (
            <section key={section.id} aria-labelledby={section.id}>
              <h2 id={section.id}>
                {index + 1}. {section.title}
              </h2>
              {section.body}
            </section>
          ))}
        </article>
        <p className="mt-12 border-t border-slate-200 pt-6 text-sm dark:border-slate-800">
          Leia também:{" "}
          <Link href={`/${other.page}`} className="font-medium text-sky-700 hover:underline dark:text-sky-400">
            {other.title}
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
