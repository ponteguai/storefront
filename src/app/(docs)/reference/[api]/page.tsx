import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiReference } from "@/docs/components/api-reference";
import { Callout } from "@/docs/components/callout";
import { OperationsTable } from "@/docs/components/operations-table";
import { siteConfig } from "@/docs/lib/site";
import { API_TITLES, listOperations, loadSpec, type ApiName } from "@/docs/lib/specs";

export const dynamicParams = false;

/** Only the public contract is published; the dashboard spec copy is kept for validating the guides. */
const APIS: ApiName[] = ["public"];

export function generateStaticParams() {
  return APIS.map((api) => ({ api }));
}

type Params = { api: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { api } = await params;
  return APIS.includes(api as ApiName) ? { title: `${API_TITLES[api as ApiName]} reference`, alternates: { canonical: `/reference/${api}` } } : {};
}

export default async function ReferencePage({ params }: { params: Promise<Params> }) {
  const { api: raw } = await params;
  if (!APIS.includes(raw as ApiName)) notFound();
  const api = raw as ApiName;
  const spec = loadSpec(api);
  const operations = listOperations(spec);
  return (
    <main className="mx-auto max-w-[90rem] px-4 py-10">
      <h1 className="text-3xl font-bold">{API_TITLES[api]}</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-400">
        {spec.info.title} · OpenAPI {spec.openapi} · version {spec.info.version} · {operations.length} operations ·{" "}
        <a className="text-sky-700 underline dark:text-sky-400" href={`/openapi/${api}.json`}>
          download {api}.json
        </a>
      </p>
      <Callout type="note" title="Calling it from your browser">
        <p>
          The reference points at <code>{siteConfig.apiBaseUrl}</code>. Browsers may call the API only from a store&apos;s own origins, an allowed
          origin the owner listed, or <code>localhost</code> (see <Link href="/docs/public-api/overview#cors-and-allowed-origins">CORS</Link>), so a request
          sent from this site may be blocked by the browser. Use <code>curl</code> or your local dev server instead.
        </p>
      </Callout>
      <section aria-labelledby="operations-heading" className="mt-8">
        <h2 id="operations-heading" className="mb-4 text-xl font-semibold">
          All operations
        </h2>
        <OperationsTable operations={operations} />
      </section>
      <section aria-labelledby="interactive-heading" className="mt-10">
        <h2 id="interactive-heading" className="mb-4 text-xl font-semibold">
          Interactive reference
        </h2>
        <ApiReference specUrl={`/openapi/${api}.json`} serverUrl={siteConfig.apiBaseUrl} title={API_TITLES[api]} />
      </section>
    </main>
  );
}
