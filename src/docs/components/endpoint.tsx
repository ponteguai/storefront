import Link from "next/link";
import { findOperation, loadSpec, type ApiName } from "@/docs/lib/specs";
import { MethodBadge } from "./method-badge";

/**
 * `<Endpoint id="checkout" />` prints the method and path of an operation straight from the spec, and fails the build
 * when the operationId does not exist: guides cannot describe an endpoint that is not in the contract.
 */
export function Endpoint({ id, api = "public" }: { id: string; api?: ApiName }) {
  const operation = findOperation(loadSpec(api), id);
  if (!operation) throw new Error(`<Endpoint id="${id}" api="${api}" />: no such operationId in ${api}.json`);
  return (
    <div className="not-prose my-4 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
      <MethodBadge method={operation.method} />
      <code className="break-all text-sm">{operation.path}</code>
      <span className="text-sm text-slate-600 dark:text-slate-400">{operation.summary}</span>
      {api === "public" ? (
        <Link
          href={`/reference/${api}#op-${operation.operationId}`}
          className="ml-auto font-mono text-xs text-sky-700 underline dark:text-sky-400"
          aria-label={`Reference for ${operation.operationId}`}
        >
          {operation.operationId}
        </Link>
      ) : (
        // The dashboard API has no published reference page
        <code className="ml-auto text-xs text-slate-600 dark:text-slate-400">{operation.operationId}</code>
      )}
    </div>
  );
}
