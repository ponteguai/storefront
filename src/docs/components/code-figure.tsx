import type { ReactNode } from "react";
import { CopyButton } from "./copy-button";

/** A code block with an optional file name and a copy button. */
export function CodeFigure({ title, locale = "en", children }: { title?: string; locale?: "en" | "pt-BR"; children: ReactNode }) {
  return (
    <figure className="group not-prose relative my-5 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
      {title && (
        <figcaption className="border-b border-slate-200 bg-slate-50 px-4 py-1.5 font-mono text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          {title}
        </figcaption>
      )}
      {children}
      <CopyButton copyLabel={locale === "pt-BR" ? "Copiar código" : undefined} copiedLabel={locale === "pt-BR" ? "Copiado" : undefined} />
    </figure>
  );
}
