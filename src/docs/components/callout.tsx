import { AlertTriangle, Info, Lightbulb, ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";

const STYLES = {
  note: { icon: Info, box: "border-sky-300 bg-sky-50 dark:border-sky-800 dark:bg-sky-950/40" },
  tip: { icon: Lightbulb, box: "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40" },
  warning: { icon: AlertTriangle, box: "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40" },
  danger: { icon: ShieldAlert, box: "border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/40" },
} as const;

const LABELS = {
  en: { note: "Note", tip: "Tip", warning: "Warning", danger: "Important" },
  "pt-BR": { note: "Observação", tip: "Dica", warning: "Atenção", danger: "Importante" },
} as const;

export type Locale = keyof typeof LABELS;

export function Callout({ type = "note", title, locale = "en", children }: { type?: keyof typeof STYLES; title?: string; locale?: Locale; children: ReactNode }) {
  const { icon: Icon, box } = STYLES[type];
  const label = LABELS[locale][type];
  return (
    <aside className={`not-prose my-5 flex gap-3 rounded-lg border p-4 text-sm leading-6 ${box}`} aria-label={title ?? label}>
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 [&_a]:underline [&_code]:rounded [&_code]:bg-black/5 [&_code]:px-1 [&_code]:dark:bg-white/10 [&_p]:my-1">
        <p className="font-semibold">{title ?? label}</p>
        {children}
      </div>
    </aside>
  );
}
