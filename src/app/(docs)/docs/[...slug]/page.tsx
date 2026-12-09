import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Toc } from "@/docs/components/toc";
import { docHref, extractHeadings, getDoc, loadDocs } from "@/docs/lib/content";
import { MdxBody } from "@/docs/lib/mdx";
import { neighbours, titleOf } from "@/docs/lib/nav";

export const dynamicParams = false;

export function generateStaticParams() {
  return loadDocs().map((doc) => ({ slug: doc.slug }));
}

type Params = { slug: string[] };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const doc = getDoc(slug);
  return doc ? { title: doc.title, description: doc.description, alternates: { canonical: docHref(doc.slug) } } : {};
}

export default async function DocPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const docs = loadDocs();
  const doc = getDoc(slug, docs);
  if (!doc) notFound();
  const { prev, next } = neighbours(doc.slug);
  return (
    <div className="flex gap-10">
      <main className="min-w-0 max-w-3xl flex-1 py-10">
        <article className="prose prose-slate max-w-none dark:prose-invert prose-headings:font-semibold">
          <h1>{doc.title}</h1>
          <p className="lead">{doc.description}</p>
          <MdxBody source={doc.body} />
        </article>
        <nav aria-label="Previous and next pages" className="mt-12 flex justify-between gap-4 border-t border-slate-200 pt-6 text-sm dark:border-slate-800">
          {prev ? (
            <Link href={docHref(prev.split("/"))} rel="prev" className="text-sky-700 hover:underline dark:text-sky-400">
              ← {titleOf(prev, docs)}
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link href={docHref(next.split("/"))} rel="next" className="text-sky-700 hover:underline dark:text-sky-400">
              {titleOf(next, docs)} →
            </Link>
          )}
        </nav>
      </main>
      <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-56 shrink-0 overflow-y-auto py-10 xl:block">
        <Toc headings={extractHeadings(doc.body)} />
      </aside>
    </div>
  );
}
