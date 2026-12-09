import clsx from "clsx";

const METHOD_STYLES: Record<string, string> = {
  GET: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300",
  POST: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-300",
  PUT: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
  PATCH: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
  DELETE: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-300",
};

export function MethodBadge({ method }: { method: string }) {
  return (
    <span className={clsx("inline-block min-w-14 rounded px-1.5 py-0.5 text-center font-mono text-xs font-semibold", METHOD_STYLES[method] ?? "bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-200")}>
      {method}
    </span>
  );
}
