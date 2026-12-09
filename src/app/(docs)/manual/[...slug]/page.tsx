import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Toc } from "@/docs/components/toc";
import { extractHeadings, getDoc, loadManual, manualHref } from "@/docs/lib/content";
import { MdxBody } from "@/docs/lib/mdx";
import { manualFlatNav, neighbours, titleOf } from "@/docs/lib/nav";

export const dynamicParams = false;

export function generateStaticParams() {
  return loadManual().map((doc) => ({ slug: doc.slug }));
}

type Params = { slug: string[] };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const doc = getDoc(slug, loadManual());
  return doc
    ? { title: `${doc.title} · Manual do lojista`, description: doc.description, alternates: { canonical: manualHref(doc.slug) } }
    : {};
}

export default async function ManualPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const docs = loadManual();
  const doc = getDoc(slug, docs);
  if (!doc) notFound();
  const { prev, next } = neighbours(doc.slug, manualFlatNav());
  return (
    <div className="flex gap-10">
      <main className="min-w-0 max-w-3xl flex-1 py-10">
        <p className="mb-2 text-sm text-slate-500 dark:text-slate-400">
          <Link href="/manual" className="hover:underline">
            Manual do lojista
          </Link>
        </p>
        <article className="prose prose-slate max-w-none dark:prose-invert prose-headings:font-semibold">
          <h1>{doc.title}</h1>
          <p className="lead">{doc.description}</p>
          <MdxBody source={doc.body} locale="pt-BR" />
        </article>
        <nav aria-label="Página anterior e próxima" className="mt-12 flex justify-between gap-4 border-t border-slate-200 pt-6 text-sm dark:border-slate-800">
          {prev ? (
            <Link href={manualHref(prev.split("/"))} rel="prev" className="text-sky-700 hover:underline dark:text-sky-400">
              ← {titleOf(prev, docs)}
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link href={manualHref(next.split("/"))} rel="next" className="text-sky-700 hover:underline dark:text-sky-400">
              {titleOf(next, docs)} →
            </Link>
          )}
        </nav>
      </main>
      <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-56 shrink-0 overflow-y-auto py-10 xl:block">
        <Toc headings={extractHeadings(doc.body)} title="Nesta página" label="Nesta página" />
      </aside>
    </div>
  );
}
