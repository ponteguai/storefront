import type { OperationInfo } from "@/docs/lib/specs";
import { MethodBadge } from "./method-badge";

/**
 * Server-rendered list of every operation of a spec. It is the entry point to the interactive reference below it, the
 * fallback without JavaScript, and what the export check uses to prove no operation is missing from the page.
 */
export function OperationsTable({ operations }: { operations: OperationInfo[] }) {
  const tags = [...new Set(operations.map((operation) => operation.tag))];
  return (
    <div className="space-y-6">
      {tags.map((tag) => (
        <section key={tag} aria-label={tag}>
          <h3 className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-300">{tag}</h3>
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th scope="col" className="px-3 py-2">Method</th>
                  <th scope="col" className="px-3 py-2">Path</th>
                  <th scope="col" className="px-3 py-2">operationId</th>
                  <th scope="col" className="px-3 py-2">Summary</th>
                  {operations.some((operation) => operation.permission) && <th scope="col" className="px-3 py-2">Permission</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {operations
                  .filter((operation) => operation.tag === tag)
                  .map((operation) => (
                    <tr key={operation.operationId} id={`op-${operation.operationId}`} className="scroll-mt-20 target:bg-sky-50 dark:target:bg-sky-950/40">
                      <td className="px-3 py-2"><MethodBadge method={operation.method} /></td>
                      <td className="px-3 py-2 font-mono text-xs break-all">{operation.path}</td>
                      <td className="px-3 py-2 font-mono text-xs">{operation.operationId}</td>
                      <td className="px-3 py-2">{operation.summary}</td>
                      {operations.some((candidate) => candidate.permission) && (
                        <td className="px-3 py-2 font-mono text-xs">{operation.permission ?? ""}</td>
                      )}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
