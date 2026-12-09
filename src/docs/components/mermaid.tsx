"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useIsDark } from "./theme";

let counter = 0;

/** Client-side Mermaid diagram. The source is shown until (or if) rendering is not possible. */
export function Mermaid({ chart }: { chart: string }) {
  const dark = useIsDark();
  const target = useRef<HTMLDivElement>(null);
  const baseId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { default: mermaid } = await import("mermaid");
        mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: dark ? "dark" : "default" });
        counter += 1;
        const { svg } = await mermaid.render(`mmd${baseId}${counter}`, chart);
        if (cancelled || !target.current) return;
        target.current.innerHTML = svg;
        setState("ready");
      } catch {
        if (!cancelled) setState("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [chart, dark, baseId]);

  return (
    <figure className="not-prose my-6 overflow-x-auto rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div ref={target} role="img" aria-label="Diagram" className="flex justify-center [&_svg]:h-auto [&_svg]:max-w-full" />
      {state !== "ready" && (
        <pre className="whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-400" data-testid="mermaid-source">
          {state === "error" ? `Could not render the diagram. Source:\n${chart}` : chart}
        </pre>
      )}
    </figure>
  );
}
