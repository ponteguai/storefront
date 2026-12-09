"use client";

import { Check, Copy } from "lucide-react";
import { useRef, useState } from "react";

/** Copies the text of the `<pre>` inside the same figure. */
export function CopyButton({ copyLabel = "Copy code", copiedLabel = "Copied" }: { copyLabel?: string; copiedLabel?: string }) {
  const button = useRef<HTMLButtonElement>(null);
  const [copied, setCopied] = useState(false);

  async function copy() {
    const text = button.current?.closest("figure")?.querySelector("pre")?.textContent ?? "";
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable (insecure context): nothing to do
    }
  }

  return (
    <button
      ref={button}
      type="button"
      onClick={copy}
      className="absolute right-2 top-2 rounded-md border border-slate-200 bg-white/90 p-1.5 text-slate-600 opacity-0 transition hover:bg-slate-100 focus-visible:opacity-100 group-hover:opacity-100 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:bg-slate-800"
      aria-label={copied ? copiedLabel : copyLabel}
    >
      {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
      <span className="sr-only" aria-live="polite">
        {copied ? copiedLabel : ""}
      </span>
    </button>
  );
}
