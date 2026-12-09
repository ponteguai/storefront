import type { Heading } from "@/docs/lib/content";

export function Toc({ headings, title = "On this page", label = "On this page" }: { headings: Heading[]; title?: string; label?: string }) {
  if (headings.length < 2) return null;
  return (
    <nav aria-label={label} className="text-sm">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{title}</h2>
      <ul className="space-y-1.5 border-l border-slate-200 dark:border-slate-800">
        {headings.map((heading) => (
          <li key={heading.id} className={heading.depth === 3 ? "pl-6" : "pl-3"}>
            <a href={`#${heading.id}`} className="text-slate-600 hover:text-sky-700 dark:text-slate-400 dark:hover:text-sky-400">
              {heading.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
